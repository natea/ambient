// Folders: documents in folders the person added and vouched for as their own.
// Read-only: the walk only lists, stats and reads. Word, RTF and similar go through textutil, PDFs
// through pdftotext, both via src/exec.ts. Paths and file names never reach a record: each document
// is keyed by a salted hash of its path, and its title comes from its own first heading or line.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import type { AmbientRecord } from "../record.ts";
import { inWindow, type Window } from "../window.ts";
import type { Adapter, CollectResult, FolderEntry, SourceSettings } from "./types.ts";
import { pdftotext, textutil, which } from "../exec.ts";
import { ambientHome } from "../paths.ts";
import { redact } from "../scrub.ts";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_WALK = 2000;
/** Pinned folders: newest documents first, up to this many, and this many words in total. */
export const PIN_DOCS = 20;
export const PIN_WORDS = 20_000;
/** Unpinned folders: at most this many documents changed in the window, newest first. */
export const MAX_DOCS = 200;
/** No single document stores more than this many words. */
export const DOC_WORDS = 20_000;

const DIRECT = new Set([".md", ".markdown", ".txt"]);
const TEXTUTIL = new Set([".rtf", ".doc", ".docx", ".odt", ".html", ".htm", ".webarchive"]);
const PDF = ".pdf";
/** Folder-like names never walked. */
const SKIP_DIRS = new Set(["node_modules"]);
/** Files the Finder or Office leave behind. Ignored without counting. */
const NOISE = (name: string) => name === ".DS_Store" || name.startsWith("._") || name.startsWith("~$") || name === "Icon\r";

export type DocKind = "direct" | "textutil" | "pdf";
export const kindOf = (name: string): DocKind | undefined => {
  const e = extname(name).toLowerCase();
  return DIRECT.has(e) ? "direct" : TEXTUTIL.has(e) ? "textutil" : e === PDF ? "pdf" : undefined;
};

interface FileRef { abs: string; mtime: Date; kind: DocKind }

export interface WalkResult {
  files: FileRef[];
  /** Hidden files and folders, .git and node_modules, links, files over the size limit. */
  skipped: number;
  /** Files in formats ambient doesn't read. */
  unsupported: number;
  /** True when the walk stopped at MAX_WALK files. */
  stopped: boolean;
}

/** Lists readable documents under a folder. Never follows links: one pointing outside would leave the folder. */
export function walk(root: string, exclude: string[] = []): WalkResult {
  const globs = exclude.map((p) => new Bun.Glob(p));
  const excluded = (rel: string, name: string) => globs.some((g) => g.match(rel) || g.match(name));
  const out: WalkResult = { files: [], skipped: 0, unsupported: 0, stopped: false };
  let seen = 0;
  const visit = (dir: string) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { out.skipped++; return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (out.stopped) return;
      const abs = join(dir, e.name);
      const rel = relative(root, abs);
      if (NOISE(e.name)) continue;
      if (excluded(rel, e.name)) continue;
      if (e.name.startsWith(".") || e.isSymbolicLink() || (e.isDirectory() && SKIP_DIRS.has(e.name))) { out.skipped++; continue; }
      if (e.isDirectory()) { visit(abs); continue; }
      if (!e.isFile()) continue;
      if (++seen > MAX_WALK) { out.stopped = true; return; }
      const kind = kindOf(e.name);
      if (!kind) { out.unsupported++; continue; }
      let st;
      try { st = statSync(abs); } catch { out.skipped++; continue; }
      if (st.size > MAX_FILE_BYTES) { out.skipped++; continue; }
      out.files.push({ abs, mtime: st.mtime, kind });
    }
  };
  visit(root);
  return out;
}

const countWords = (t: string) => t.split(/\s+/).filter(Boolean).length;
const firstWords = (t: string, n: number) => {
  // Keep line breaks, so the title and opening lines still read as lines.
  let count = 0;
  const out: string[] = [];
  for (const line of t.split("\n")) {
    const w = line.split(/\s+/).filter(Boolean);
    if (count + w.length > n) { out.push(w.slice(0, n - count).join(" ")); break; }
    out.push(line);
    count += w.length;
  }
  return out.join("\n");
};

/** Plain text, with YAML front matter dropped and runs of blank lines squeezed. */
export function cleanText(t: string): string {
  return t.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

/** The document's first heading (within its first lines) or first line, cut to 12 words, with identifiers removed. */
export function titleOf(text: string): string {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const heading = lines.slice(0, 5).find((l) => /^#{1,6}\s+\S/.test(l));
  const raw = (heading ?? lines[0] ?? "").replace(/^#{1,6}\s+/, "").replace(/^[*_`>\s-]+|[*_`\s]+$/g, "");
  const words = raw.split(/\s+/).filter(Boolean);
  const cut = words.length > 12 ? words.slice(0, 12).join(" ") + "..." : words.join(" ");
  return redact(cut) || "Untitled";
}

/** A per-Mac random salt, so a path hash can't be matched against a guessed path elsewhere. */
export function folderSalt(): string {
  const p = join(ambientHome(), "folders.salt");
  if (existsSync(p)) return readFileSync(p, "utf8").trim();
  const s = randomBytes(32).toString("hex");
  writeFileSync(p, s + "\n", { mode: 0o600 });
  return s;
}

export const pathId = (salt: string, abs: string) => createHash("sha256").update(`${salt}\0${abs}`).digest("hex").slice(0, 32);

export interface ReadDeps {
  /** Plain text of one document. */
  read: (abs: string, kind: DocKind) => Promise<string>;
  /** Whether PDFs can be read on this Mac. */
  canReadPdf: () => boolean;
  salt: () => string;
}

export const realDeps: ReadDeps = {
  read: async (abs, kind) => kind === "direct" ? readFileSync(abs, "utf8") : kind === "pdf" ? pdftotext(abs) : textutil(abs),
  canReadPdf: () => !!which("pdftotext"),
  salt: folderSalt,
};

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export async function collectFolders(win: Window, folders: FolderEntry[], deps: ReadDeps = realDeps): Promise<CollectResult> {
  const salt = deps.salt();
  const pdfOk = deps.canReadPdf();
  const byId = new Map<string, AmbientRecord>();
  let skipped = 0, unsupported = 0, noPdf = 0, unreadable = 0, leftOut = 0, gone = 0, stopped = 0, overMax = 0;

  for (const f of folders) {
    let root: string;
    try { root = realpathSync(f.path); if (!statSync(root).isDirectory()) throw new Error(); } catch { gone++; continue; }
    const w = walk(root, f.exclude);
    skipped += w.skipped; unsupported += w.unsupported; if (w.stopped) stopped++;
    let files = w.files.filter((x) => {
      if (x.kind === "pdf" && !pdfOk) { noPdf++; return false; }
      return true;
    }).sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
    if (!f.pinned) {
      files = files.filter((x) => inWindow(win, x.mtime));
      if (files.length > MAX_DOCS) { overMax += files.length - MAX_DOCS; files = files.slice(0, MAX_DOCS); }
    }
    let docs = 0, words = 0;
    for (const [i, x] of files.entries()) {
      if (f.pinned && (docs >= PIN_DOCS || words >= PIN_WORDS)) { leftOut += files.length - i; break; }
      let text: string;
      try { text = cleanText(await deps.read(x.abs, x.kind)); } catch { unreadable++; continue; }
      if (!text) continue;
      const budget = f.pinned ? Math.min(DOC_WORDS, PIN_WORDS - words) : DOC_WORDS;
      if (countWords(text) > budget) text = firstWords(text, budget);
      docs++; words += countWords(text);
      const id = pathId(salt, x.abs);
      const pinned = !!f.pinned;
      const prev = byId.get(id);
      // A document in two added folders appears once; pinned wins so it isn't dropped by the window.
      if (!prev || (pinned && prev.kind !== "pinned-document"))
        byId.set(id, { source: "folders", id, ts: x.mtime.toISOString(), author: "self", kind: pinned ? "pinned-document" : "document", title: titleOf(text), text });
    }
  }

  const notes: string[] = [];
  if (gone) notes.push(`${plural(gone, "folder")} you added can't be opened. See which with: ambient folders list`);
  if (skipped) notes.push(`${plural(skipped, "file or folder", "files or folders")} skipped: hidden, links, .git or node_modules, or over 5 MB.`);
  if (unsupported) notes.push(`${plural(unsupported, "file")} in formats ambient doesn't read (it reads Markdown, text, Word, RTF, OpenDocument, HTML and PDF).`);
  if (noPdf) notes.push(`${plural(noPdf, "PDF")} skipped because pdftotext isn't installed. Install it with: brew install poppler`);
  if (unreadable) notes.push(`${plural(unreadable, "document")} couldn't be read.`);
  if (leftOut) notes.push(`${plural(leftOut, "document")} in pinned folders left out (the cap is ${PIN_DOCS} documents and ${PIN_WORDS.toLocaleString("en-US")} words per folder, newest first).`);
  if (overMax) notes.push(`${plural(overMax, "older document")} left out (at most ${MAX_DOCS} per folder).`);
  if (stopped) notes.push(`Stopped after ${MAX_WALK.toLocaleString("en-US")} files in ${plural(stopped, "folder")}. Add a smaller folder, or leave parts out with --exclude.`);
  return { records: [...byId.values()], notes };
}

export const folders: Adapter = {
  source: "folders",
  label: "Folders of your own documents",
  defaultEnabled: false,
  async available(s: SourceSettings) {
    const fs = s.folders ?? [];
    if (!fs.length) return { ok: false, missing: "no folders added yet: ambient folders add <folder>" };
    const open = fs.filter((f) => { try { return statSync(f.path).isDirectory(); } catch { return false; } });
    return open.length ? { ok: true } : { ok: false, missing: "none of the folders you added can be opened: ambient folders list" };
  },
  collect: (win, s) => collectFolders(win, s.folders ?? []),
  keepOutsideWindow: (r) => r.kind === "pinned-document",
};
