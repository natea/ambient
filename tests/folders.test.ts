import { test, expect, beforeEach, afterEach } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { collectFolders, folders, realDeps, titleOf, PIN_DOCS } from "../src/adapters/folders.ts";
import { docReaderArgs, ReadOnlyViolation, resetExecImpl } from "../src/exec.ts";
import { harvest, formatReport } from "../src/harvest.ts";
import { Store } from "../src/store.ts";
import { buildExtracts, drafts } from "../src/extract.ts";
import { findLeaks } from "../src/scrub.ts";
import { loadConfig } from "../src/config.ts";
import { run as foldersCmd } from "../src/commands/folders.ts";
import type { Adapter, FolderEntry } from "../src/adapters/types.ts";

const FIX = join(import.meta.dir, "fixtures", "folders");
const NOW = new Date("2026-12-21T12:00:00Z");
const win = { since: new Date("2026-12-07T00:00:00Z"), until: NOW };
const YESTERDAY = new Date("2026-12-20T09:00:00Z");
const LONG_AGO = new Date("2026-09-01T09:00:00Z");
const hasPdf = !!Bun.which("pdftotext");

let tmp: string;
beforeEach(() => {
  resetExecImpl(); // other suites fake collector output; these tests run the real textutil and pdftotext
  tmp = realpathSync(mkdtempSync(join(tmpdir(), "folders-")));
  process.env.AMBIENT_HOME = join(tmp, "home");
  process.env.AMBIENT_NO_INPUT = "1";
});
afterEach(() => { delete process.env.AMBIENT_HOME; delete process.env.AMBIENT_NO_INPUT; });

const touch = (p: string, d: Date) => utimesSync(p, d, d);

/** ~/Clients/Acme/ with one document of each kind, plus everything that must be skipped. */
function clientFolder(): string {
  const root = join(tmp, "Clients", "Acme");
  mkdirSync(root, { recursive: true });
  for (const f of ["plan.md", "health.md", "plan-for-jane.docx", "circle.rtf", "drawings-final.pdf"]) {
    copyFileSync(join(FIX, f), join(root, f));
    touch(join(root, f), YESTERDAY);
  }
  writeFileSync(join(root, "old-ideas.md"), "# Old ideas\n\nA plan from the summer about a podcast.\n");
  touch(join(root, "old-ideas.md"), LONG_AGO);
  writeFileSync(join(root, ".secret.md"), "# Hidden\n\nHIDDEN TEXT\n");
  mkdirSync(join(root, ".git"));
  writeFileSync(join(root, ".git", "notes.md"), "GIT TEXT");
  mkdirSync(join(root, "node_modules"));
  writeFileSync(join(root, "node_modules", "readme.md"), "MODULE TEXT");
  writeFileSync(join(root, "huge.md"), "");
  truncateSync(join(root, "huge.md"), 6 * 1024 * 1024);
  const outside = join(tmp, "Outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "theirs.md"), "# Not mine\n\nOUTSIDE TEXT\n");
  touch(join(outside, "theirs.md"), YESTERDAY);
  symlinkSync(outside, join(root, "linked"));
  writeFileSync(join(root, "photo.png"), "not really a png");
  touch(join(root, "photo.png"), YESTERDAY);
  return root;
}

/** Contents and modification time of every file under a folder, links not followed. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const visit = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) visit(p);
      else if (e.isFile()) out[relative(root, p)] = `${statSync(p).mtimeMs}:${Bun.hash(readFileSync(p)).toString()}`;
    }
  };
  visit(root);
  return out;
}

// ---- 1.1 the allow-list ----

test("textutil and pdftotext run only in their read-only shapes", () => {
  expect(docReaderArgs("textutil", ["-convert", "txt", "-stdout", "/a/b.docx"])).toEqual(["-convert", "txt", "-stdout", "/a/b.docx"]);
  expect(docReaderArgs("pdftotext", ["-layout", "/a/b.pdf", "-"])).toEqual(["-layout", "/a/b.pdf", "-"]);
  const refused = [
    ["textutil", ["-convert", "txt", "-output", "/a/b.txt", "/a/b.docx"]],
    ["textutil", ["-convert", "html", "-stdout", "/a/b.docx"]],
    ["textutil", ["-convert", "txt", "-stdout", "b.docx"]],
    ["textutil", ["-convert", "txt", "-stdout", "/a/b.docx", "/a/c.docx"]],
    ["textutil", ["-cat", "txt", "-stdout", "/a/b.docx"]],
    ["pdftotext", ["/a/b.pdf", "-"]],
    ["pdftotext", ["-layout", "/a/b.pdf", "/a/b.txt"]],
    ["pdftotext", ["-layout", "-opw", "x", "/a/b.pdf", "-"]],
    ["cat", ["/a/b.md"]],
  ] as const;
  for (const [bin, args] of refused) expect(() => docReaderArgs(bin, [...args])).toThrow(ReadOnlyViolation);
});

// ---- 1.2 / 1.3 reading folders ----

test("reads only documents changed in the window, skips the rest, and changes nothing", async () => {
  const root = clientFolder();
  const before = snapshot(root);
  const r = await collectFolders(win, [{ path: root }], { ...realDeps, canReadPdf: () => hasPdf });
  const titles = r.records.map((x) => x.title).sort();
  expect(titles).toEqual(["Garden club launch plan", "Q1 plan", "Reading circle notes", "Training notes", ...(hasPdf ? ["Studio sketchbook"] : [])].sort());
  const all = JSON.stringify(r.records);
  for (const bad of ["Old ideas", "HIDDEN", "GIT TEXT", "MODULE TEXT", "OUTSIDE TEXT", "owner: someone"]) expect(all).not.toContain(bad);
  // hidden file, .git, node_modules, the 6 MB file and the link
  expect(r.notes).toContain("5 files or folders skipped: hidden, links, .git or node_modules, or over 5 MB.");
  expect(r.notes!.some((n) => n.startsWith("1 file in formats ambient doesn't read"))).toBe(true);
  expect(r.records.every((x) => x.author === "self" && x.kind === "document" && !x.url && !x.thread)).toBe(true);
  expect(snapshot(root)).toEqual(before);
});

test("no stored field holds a path, folder name or file name", async () => {
  const root = clientFolder();
  const r = await collectFolders(win, [{ path: root }], { ...realDeps, canReadPdf: () => hasPdf });
  const stored = JSON.stringify(r.records.map(({ id, title, text, ts }) => ({ id, title, text, ts })));
  for (const bad of [tmp, "Clients", "Acme", "jane", "plan-for-jane", "docx", "circle.rtf", "drawings-final", "plan.md"])
    expect(stored.toLowerCase()).not.toContain(bad.toLowerCase());
  const q1 = r.records.find((x) => x.title === "Q1 plan")!;
  expect(q1.id).toMatch(/^[0-9a-f]{32}$/);
  // The same file gets the same id on the next harvest, so source links keep working.
  const again = await collectFolders(win, [{ path: root }], { ...realDeps, canReadPdf: () => hasPdf });
  expect(again.records.find((x) => x.title === "Q1 plan")!.id).toBe(q1.id);
});

test("excluded files are left out", async () => {
  const root = clientFolder();
  const r = await collectFolders(win, [{ path: root, exclude: ["health.md", "*.rtf"] }], { ...realDeps, canReadPdf: () => false });
  expect(r.records.map((x) => x.title).sort()).toEqual(["Garden club launch plan", "Q1 plan"]);
});

test("titles come from the first heading or line, cut and without identifiers", () => {
  expect(titleOf("Intro line\n# Real heading\n\nbody")).toBe("Real heading");
  expect(titleOf("**Budget for spring**\n\nbody")).toBe("Budget for spring");
  expect(titleOf("one two three four five six seven eight nine ten eleven twelve thirteen")).toBe("one two three four five six seven eight nine ten eleven twelve...");
  expect(titleOf("Notes for jane@example.com")).toBe("Notes for [email address]");
  expect(titleOf("")).toBe("Untitled");
});

// ---- 1.4 a missing pdftotext ----

test("a harvest without pdftotext completes and says how to read PDFs", async () => {
  const root = clientFolder();
  const noPdf: Adapter = { ...folders, collect: (w, s) => collectFolders(w, s.folders ?? [], { ...realDeps, canReadPdf: () => false }) };
  const st = new Store(join(tmp, "t.db"));
  const r = await harvest(st, win, { folders: { enabled: true, folders: [{ path: root }] } }, [noPdf]);
  expect(r.sources[0]).toMatchObject({ source: "folders", status: "ok", records: 4 });
  const text = formatReport(r);
  expect(text).toContain("1 PDF skipped because pdftotext isn't installed. Install it with: brew install poppler");
  expect(text).not.toContain(root);
});

// ---- pinned folders ----

test("a pinned folder's older documents are read with their real date", async () => {
  const root = join(tmp, "Project");
  mkdirSync(root);
  writeFileSync(join(root, "brief.md"), "# Project brief\n\nWe are building a tool library for the block.\n");
  touch(join(root, "brief.md"), LONG_AGO);
  const st = new Store(join(tmp, "t.db"));
  const entry: FolderEntry = { path: root, pinned: true };
  const r = await harvest(st, win, { folders: { enabled: true, folders: [entry] } }, [folders]);
  expect(r.sources[0]).toMatchObject({ status: "ok", records: 1 });
  const rec = st.recordsForHarvest(r.id)[0]!;
  expect(rec.kind).toBe("pinned-document");
  expect(rec.ts).toBe(LONG_AGO.toISOString());
  const d = drafts([rec])[0]!;
  expect(d.text.startsWith(`2026-09-01 document "Project brief"`)).toBe(true);
  expect(d.text).toContain("from a pinned folder");
  // Not pinned, the same folder gives nothing for this window.
  const r2 = await harvest(st, win, { folders: { enabled: true, folders: [{ path: root }] } }, [folders]);
  expect(r2.sources[0]!.records).toBe(0);
});

test("a pinned folder over the cap reads the newest 20 and says how many were left out", async () => {
  const root = join(tmp, "Big");
  mkdirSync(root);
  for (let i = 0; i < 60; i++) {
    const p = join(root, `doc-${i}.md`);
    writeFileSync(p, `# Doc ${i}\n\nShort note number ${i}.\n`);
    touch(p, new Date(LONG_AGO.getTime() + i * 86_400_000));
  }
  const r = await collectFolders(win, [{ path: root, pinned: true }], { ...realDeps, canReadPdf: () => false });
  expect(r.records.length).toBe(PIN_DOCS);
  expect(r.records.map((x) => x.title)).toContain("Doc 59");
  expect(r.records.map((x) => x.title)).not.toContain("Doc 39");
  expect(r.notes!.some((n) => n.startsWith("40 documents in pinned folders left out"))).toBe(true);
});

// ---- 2.2 extracts ----

test("one extract per document, with no path or file name, and health flagged sensitive", async () => {
  const root = clientFolder();
  const st = new Store(join(tmp, "t.db"));
  const noPdf: Adapter = { ...folders, collect: (w, s) => collectFolders(w, s.folders ?? [], { ...realDeps, canReadPdf: () => false }) };
  const r = await harvest(st, win, { folders: { enabled: true, folders: [{ path: root }] } }, [noPdf]);
  const xs = await buildExtracts(st, r.id);
  expect(xs.length).toBe(4);
  expect(xs.every((x) => x.source === "folders")).toBe(true);
  for (const x of xs) {
    expect(findLeaks(x.text)).toEqual([]);
    for (const bad of ["Acme", "Clients", "jane", ".docx", ".md", ".rtf"]) expect(x.text).not.toContain(bad);
  }
  const q1 = xs.find((x) => x.text.includes('"Q1 plan"'))!;
  expect(q1.text).toMatch(/^2026-12-20 document "Q1 plan", \d+ words: I am building a neighborhood repair cafe/);
  const health = xs.find((x) => x.text.includes("Training notes"))!;
  expect(health.sensitive).toContain("health");
  expect(health.included).toBe(false);
  expect(xs.find((x) => x.text.includes("Garden club"))!.included).toBe(true);
});

// ---- 2.1 commands ----

test("folders add, list and remove change the config", async () => {
  const root = clientFolder();
  const log: string[] = [];
  const orig = console.log, origErr = console.error;
  console.log = (...a: unknown[]) => log.push(a.join(" "));
  console.error = (...a: unknown[]) => log.push(a.join(" "));
  try {
    // Without a terminal, adding needs --yes to confirm the folder is the person's own.
    expect(await foldersCmd({ _: ["add", root], flags: {} })).toBe(3);
    expect(loadConfig().sources.folders?.folders ?? []).toEqual([]);
    expect(await foldersCmd({ _: ["add", root], flags: { yes: true, pin: true, exclude: "Archive/**,*.tmp" } })).toBe(0);
    let c = loadConfig().sources.folders!;
    expect(c.enabled).toBe(true);
    expect(c.folders).toEqual([{ path: root, pinned: true, exclude: ["Archive/**", "*.tmp"] }]);
    expect(await foldersCmd({ _: ["list"], flags: {} })).toBe(0);
    expect(log.join("\n")).toContain(`${root}  (pinned)  (leaving out Archive/**, *.tmp)`);
    // A file, a missing path and the whole home folder are refused.
    expect(await foldersCmd({ _: ["add", join(root, "plan.md")], flags: { yes: true } })).toBe(1);
    expect(await foldersCmd({ _: ["add", join(tmp, "nope")], flags: { yes: true } })).toBe(1);
    expect(await foldersCmd({ _: ["add", "~"], flags: { yes: true } })).toBe(1);
    expect(loadConfig().sources.folders!.folders!.length).toBe(1);
    expect(await foldersCmd({ _: ["remove", root], flags: {} })).toBe(0);
    c = loadConfig().sources.folders!;
    expect(c.folders).toEqual([]);
    expect(c.enabled).toBe(false);
    expect(await foldersCmd({ _: ["remove", root], flags: {} })).toBe(1);
  } finally { console.log = orig; console.error = origErr; }
});

test("the source is off by default and says what's missing", async () => {
  expect(folders.defaultEnabled).toBe(false);
  expect(await folders.available({ enabled: true })).toEqual({ ok: false, missing: "no folders added yet: ambient folders add <folder>" });
  expect((await folders.available({ enabled: true, folders: [{ path: join(tmp, "gone") }] })).ok).toBe(false);
});
