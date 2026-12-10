import { test, expect, beforeEach, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, existsSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadManifest, toolsFor, install, ChecksumMismatch, versionMatches, type ToolEntry } from "../src/tools.ts";
import { which } from "../src/exec.ts";
import { parseChecksums, entryFor } from "../scripts/pin-tool.ts";

const roots: string[] = [];
const fresh = (p: string) => { const d = mkdtempSync(join(tmpdir(), p)); roots.push(d); return d; };
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

let home: string;
beforeEach(() => {
  home = fresh("ambient-tools-");
  process.env.AMBIENT_HOME = home;
  delete process.env.AMBIENT_USE_PATH_TOOLS;
});

// ---- 1.2 the manifest ----

test("every manifest entry has both Mac chips, a 64-character checksum and at least one source", async () => {
  const m = await loadManifest();
  expect(Object.keys(m.tools).sort()).toEqual(["chrome-history-pp-cli", "gog", "scrape-creators-pp-cli", "slackdump", "wacli"]);
  for (const [name, t] of Object.entries(m.tools)) {
    expect(t.sources.length, name).toBeGreaterThan(0);
    expect(t.versionArgs.length, name).toBeGreaterThan(0);
    for (const chip of ["arm64", "x64"] as const) {
      const d = t.downloads[chip];
      expect(d, `${name} ${chip}`).toBeDefined();
      expect(d.sha256, `${name} ${chip}`).toMatch(/^[0-9a-f]{64}$/);
      expect(d.url, `${name} ${chip}`).toStartWith(`https://github.com/${t.repo}/releases/download/`);
    }
  }
  expect(m.tools.gog!.version).toBe("0.30.0");
  expect(m.tools.wacli!.version).toBe("0.27.0");
  expect(m.tools.slackdump!.version).toBe("4.6.0");
});

test("calendar-only sources need gog and nothing else", async () => {
  expect(toolsFor(["claude-code", "granola", "gcal"], await loadManifest())).toEqual(["gog"]);
  expect(toolsFor(["claude-code", "granola"], await loadManifest())).toEqual([]);
});

test("pin-tool copies checksums for both chips and refuses a missing asset", () => {
  const sums = parseChecksums([
    `${"a".repeat(64)}  wacli_0.27.0_darwin_arm64.tar.gz`,
    `${"b".repeat(64)}  wacli_0.27.0_darwin_amd64.tar.gz`,
  ].join("\n"));
  const e = entryFor("wacli", "0.27.0", sums);
  expect(e.downloads.arm64.sha256).toBe("a".repeat(64));
  expect(e.downloads.x64.sha256).toBe("b".repeat(64));
  expect(() => entryFor("wacli", "0.28.0", sums)).toThrow(/not in openclaw\/wacli v0.28.0/);
});

test("version matching is exact", () => {
  expect(versionMatches("v0.30.0 (48db48b4 2026-06-22)", "0.30.0")).toBe(true);
  expect(versionMatches("wacli 0.27.0", "0.27.0")).toBe(true);
  expect(versionMatches("Slackdump 4.6.0 (commit: c723fd7c)", "4.6.0")).toBe(true);
  expect(versionMatches("0.1.0", "2026.10.1")).toBe(false);
  expect(versionMatches("v0.30.01", "0.30.0")).toBe(false);
  expect(versionMatches("v10.30.0", "0.30.0")).toBe(false);
});

// ---- 2.1 install ----

/** A tar.gz holding a fake tool that prints its version, plus a README that must not be installed. */
async function fakeArchive(name: string, version: string): Promise<{ bytes: Uint8Array; sha: string }> {
  const src = fresh("ambient-src-");
  writeFileSync(join(src, name), `#!/bin/sh\necho "${name} ${version}"\n`);
  chmodSync(join(src, name), 0o755);
  writeFileSync(join(src, "README.md"), "readme");
  const out = join(fresh("ambient-tar-"), "a.tar.gz");
  const p = Bun.spawn(["tar", "-czf", out, "-C", src, "./README.md", `./${name}`]);
  expect(await p.exited).toBe(0);
  const bytes = new Uint8Array(await Bun.file(out).arrayBuffer());
  const h = new Bun.CryptoHasher("sha256"); h.update(bytes);
  return { bytes, sha: h.digest("hex") };
}

function serve(files: Record<string, Uint8Array>) {
  return Bun.serve({ port: 0, fetch: (req) => {
    const f = files[new URL(req.url).pathname];
    return f ? new Response(new Blob([f as BlobPart])) : new Response("no", { status: 404 });
  } });
}

const entry = (url: string, sha: string, file = "faketool"): ToolEntry => ({
  version: "1.2.3", repo: "example/faketool", tag: "v1.2.3", sources: ["x"], versionArgs: ["--version"],
  downloads: { arm64: { url, file, sha256: sha }, x64: { url, file, sha256: sha } },
});

test("a good download installs only the named binary into ambient's bin, and nothing else is written", async () => {
  const { bytes, sha } = await fakeArchive("faketool", "1.2.3");
  const server = serve({ "/faketool.tar.gz": bytes });
  // Watch the places a careless installer might write: the temp dir and the working directory.
  const watchTmp = fresh("ambient-watch-tmp-"), watchCwd = fresh("ambient-watch-cwd-");
  const oldTmp = process.env.TMPDIR, oldCwd = process.cwd();
  process.env.TMPDIR = watchTmp; process.chdir(watchCwd);
  try {
    const r = await install("faketool", entry(`${server.url}faketool.tar.gz`, sha));
    expect(r.path).toBe(join(home, "bin", "faketool"));
    expect(r.version).toBe("faketool 1.2.3");
  } finally {
    process.env.TMPDIR = oldTmp; process.chdir(oldCwd); server.stop(true);
  }
  expect(readdirSync(join(home, "bin"))).toEqual(["faketool"]);
  expect(existsSync(join(home, "tmp"))).toBe(false);
  expect(readdirSync(watchTmp)).toEqual([]);
  expect(readdirSync(watchCwd)).toEqual([]);
});

test("a download with the wrong checksum is deleted and nothing is installed", async () => {
  const { bytes, sha } = await fakeArchive("faketool", "1.2.3");
  const server = serve({ "/faketool.tar.gz": bytes });
  const wrong = "0".repeat(64);
  let err: unknown;
  try { await install("faketool", entry(`${server.url}faketool.tar.gz`, wrong)); } catch (e) { err = e; }
  finally { server.stop(true); }
  expect(err).toBeInstanceOf(ChecksumMismatch);
  expect((err as Error).message).toContain(wrong);
  expect((err as Error).message).toContain(sha);
  expect((err as Error).message).toContain("faketool");
  expect(existsSync(join(home, "bin"))).toBe(false);
  expect(existsSync(join(home, "tmp"))).toBe(false);
});

test("a bare binary download installs as the tool name", async () => {
  const bytes = new TextEncoder().encode(`#!/bin/sh\necho "2026.10.1"\n`);
  const h = new Bun.CryptoHasher("sha256"); h.update(bytes);
  const server = serve({ "/bare": bytes });
  try {
    const r = await install("fake-pp-cli", entry(`${server.url}bare`, h.digest("hex"), "bare"));
    expect(r.version).toBe("2026.10.1");
  } finally { server.stop(true); }
  expect(readdirSync(join(home, "bin"))).toEqual(["fake-pp-cli"]);
});

// ---- 2.2 which() prefers ambient's copy ----

test("ambient's own copy wins over an older one on the PATH, unless AMBIENT_USE_PATH_TOOLS=1", () => {
  const pathDir = fresh("ambient-path-");
  writeFileSync(join(pathDir, "faketool"), "#!/bin/sh\necho old\n"); chmodSync(join(pathDir, "faketool"), 0o755);
  const oldPath = process.env.PATH;
  process.env.PATH = `${pathDir}:${oldPath}`;
  try {
    expect(which("faketool")).toBe(join(pathDir, "faketool")); // nothing installed by ambient yet
    mkdirSync(join(home, "bin"), { recursive: true });
    writeFileSync(join(home, "bin", "faketool"), "#!/bin/sh\necho pinned\n"); chmodSync(join(home, "bin", "faketool"), 0o755);
    expect(which("faketool")).toBe(join(home, "bin", "faketool"));
    process.env.AMBIENT_USE_PATH_TOOLS = "1";
    expect(which("faketool")).toBe(join(pathDir, "faketool"));
  } finally {
    process.env.PATH = oldPath;
    delete process.env.AMBIENT_USE_PATH_TOOLS;
  }
});

// ---- setup: sign-in allow-list and the install plan ----

import { signInAllowed, signIn, ReadOnlyViolation } from "../src/exec.ts";
import { planInstalls, type ToolStatus } from "../src/setup.ts";

test("setup may only run each tool's own sign-in, read-only where offered", async () => {
  expect(signInAllowed("gog", ["auth", "add", "me@example.com", "--services", "gmail,calendar", "--readonly"])).toBe(true);
  expect(signInAllowed("gog", ["auth", "add", "me@example.com", "--services", "gmail,calendar"])).toBe(false); // not read-only
  expect(signInAllowed("gog", ["auth", "add", "me@example.com", "--services", "all", "--readonly"])).toBe(false);
  expect(signInAllowed("gog", ["gmail", "send", "--to", "x@example.com"])).toBe(false);
  expect(signInAllowed("wacli", ["auth"])).toBe(true);
  expect(signInAllowed("wacli", ["auth", "logout"])).toBe(false);
  expect(signInAllowed("wacli", ["send", "text"])).toBe(false);
  expect(signInAllowed("slackdump", ["workspace", "new", "my-team"])).toBe(true);
  expect(signInAllowed("slackdump", ["workspace", "new", "a;rm -rf"])).toBe(false);
  expect(signInAllowed("uvx", ["linkedin-scraper-mcp@latest", "--login"])).toBe(true);
  expect(signInAllowed("uvx", ["anything-else"])).toBe(false);
  expect(signInAllowed("sudo", ["anything"])).toBe(false);
  await expect(signIn("wacli", ["send", "text"])).rejects.toBeInstanceOf(ReadOnlyViolation);
});

const st = (tool: string, own: ToolStatus["own"]["state"], path: ToolStatus["path"]["state"]): ToolStatus => ({
  tool, pinned: "1.0.0",
  own: { path: own === "missing" ? null : `/a/${tool}`, state: own, output: null },
  path: { path: path === "missing" ? null : `/p/${tool}`, state: path, output: null },
  uses: own !== "missing" ? "own" : path !== "missing" ? "path" : null,
});

test("the plan installs missing tools, and replaces old ones of ambient's only with --update", () => {
  const s = [st("a", "missing", "missing"), st("b", "missing", "outdated"), st("c", "outdated", "missing"), st("d", "pinned", "missing")];
  expect(planInstalls(s, false)).toEqual(["a", "b"]);
  expect(planInstalls(s, true)).toEqual(["a", "b", "c"]);
  process.env.AMBIENT_USE_PATH_TOOLS = "1";
  try { expect(planInstalls(s, false)).toEqual(["a"]); } finally { delete process.env.AMBIENT_USE_PATH_TOOLS; }
});
