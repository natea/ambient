// Collector tools: the pinned manifest, and download, verify and install into ambient's own folder.
// Nothing here writes outside AMBIENT_HOME, and nothing asks for admin rights.

import { join, basename } from "node:path";
import { chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync, rmdirSync, statSync, lstatSync, accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { ambientHome } from "./paths.ts";

export type Chip = "arm64" | "x64";

export interface Download {
  url: string;
  /** Binary name inside the archive, or "bare" when the download is the binary itself. */
  file: string;
  sha256: string;
}

export interface ToolEntry {
  version: string;
  repo: string;
  tag: string;
  sources: string[];
  versionArgs: string[];
  downloads: Record<Chip, Download>;
}

export interface Manifest { tools: Record<string, ToolEntry> }

export class ChecksumMismatch extends Error {
  constructor(public tool: string, public expected: string, public actual: string) {
    super(`${tool}: the download's checksum does not match the manifest, so nothing was installed.\n  expected ${expected}\n  got      ${actual}`);
  }
}

export const manifestPath = () => process.env.AMBIENT_TOOLS_MANIFEST ?? join(import.meta.dir, "..", "tools.json");

export async function loadManifest(): Promise<Manifest> {
  return (await Bun.file(manifestPath()).json()) as Manifest;
}

export const binDir = () => join(ambientHome(), "bin");

export const thisChip = (): Chip => (process.arch === "arm64" ? "arm64" : "x64");

/** Ambient's own copy of a tool, if installed and executable. Does not create any folder. */
export function ownCopy(tool: string): string | null {
  const home = process.env.AMBIENT_HOME ?? join(homedir(), "Library", "Application Support", "ambient");
  const p = join(home, "bin", tool);
  try {
    if (!statSync(p).isFile()) return null;
    accessSync(p, constants.X_OK);
    return p;
  } catch {
    return null;
  }
}

/** Tools needed by these sources, in manifest order. */
export function toolsFor(sources: string[], m: Manifest): string[] {
  return Object.entries(m.tools).filter(([, t]) => t.sources.some((s) => sources.includes(s))).map(([name]) => name);
}

/** Does a tool's version output name this exact version? */
export function versionMatches(output: string, version: string): boolean {
  const esc = version.replace(/[.]/g, "\\.");
  return new RegExp(`(^|[^0-9.])v?${esc}([^0-9.]|$)`).test(output);
}

/** Run a binary's version command. Returns its output, or null if it would not run. */
export async function versionOutput(path: string, entry: ToolEntry): Promise<string | null> {
  try {
    const p = Bun.spawn([path, ...entry.versionArgs], { stdout: "pipe", stderr: "pipe" });
    const timer = setTimeout(() => p.kill(), 10_000);
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    clearTimeout(timer);
    await p.exited;
    return (out + err).trim().split("\n")[0] ?? "";
  } catch {
    return null;
  }
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const h = new Bun.CryptoHasher("sha256");
  h.update(bytes);
  return h.digest("hex");
}

async function tar(args: string[]): Promise<string> {
  const p = Bun.spawn(["tar", ...args], { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  if ((await p.exited) !== 0) throw new Error(`tar ${args[0]} failed: ${err.trim().slice(0, 300)}`);
  return out;
}

export interface InstallResult { tool: string; path: string; version: string | null }

/**
 * Download one tool, check it against the manifest, and install only its binary into ambient's bin folder.
 * On a checksum mismatch the download is deleted and ChecksumMismatch is thrown.
 */
export async function install(
  tool: string,
  entry: ToolEntry,
  opts: { chip?: Chip; fetchImpl?: typeof fetch } = {},
): Promise<InstallResult> {
  const dl = entry.downloads[opts.chip ?? thisChip()];
  const home = ambientHome();
  const work = join(home, "tmp");
  mkdirSync(work, { recursive: true, mode: 0o700 });
  const tmp = mkdtempSync(join(work, `${tool}-`));
  try {
    const res = await (opts.fetchImpl ?? fetch)(dl.url, { redirect: "follow" });
    if (!res.ok) throw new Error(`${tool}: download failed (HTTP ${res.status}) from ${dl.url}`);
    const bytes = await res.arrayBuffer();
    const actual = await sha256(bytes);
    if (actual !== dl.sha256.toLowerCase()) throw new ChecksumMismatch(tool, dl.sha256, actual);

    const downloaded = join(tmp, "download");
    await Bun.write(downloaded, bytes);

    let binary = downloaded;
    if (dl.file !== "bare") {
      // Extract only the one member we want, never anything with ".." in its path.
      const members = (await tar(["-tzf", downloaded])).split("\n").map((s) => s.trim()).filter(Boolean);
      const member = members.find((m) => basename(m) === dl.file && !m.split("/").includes("..") && !m.startsWith("/"));
      if (!member) throw new Error(`${tool}: ${dl.file} is not in the downloaded archive`);
      const out = join(tmp, "x");
      mkdirSync(out, { mode: 0o700 });
      await tar(["-xzf", downloaded, "-C", out, member]);
      binary = join(out, member);
      if (!lstatSync(binary).isFile()) throw new Error(`${tool}: ${member} in the archive is not a regular file`);
    }

    const bin = binDir();
    mkdirSync(bin, { recursive: true, mode: 0o700 });
    chmodSync(binary, 0o755);
    const dest = join(bin, tool);
    renameSync(binary, dest);
    return { tool, path: dest, version: await versionOutput(dest, entry) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    try { rmdirSync(work); } catch { /* another install is using it */ }
  }
}

/** Latest release tag for a repo, for drift display. Null when unknown or offline. */
export async function latestRelease(repo: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { tag_name?: string }).tag_name?.replace(/^v/, "") ?? null;
  } catch {
    return null;
  }
}
