// Print (or write) a tools.json entry for one collector tool.
//
//   bun scripts/pin-tool.ts wacli 0.27.0            # print the entry
//   bun scripts/pin-tool.ts wacli 0.27.0 --write    # also update tools.json
//
// It reads the release's checksums.txt once, at pin time, and copies the
// SHA-256 for each Mac chip into the manifest. Setup then checks downloads
// against these copied values, never against a checksums.txt fetched at
// install time, so a replaced release can't vouch for itself.

import { join } from "node:path";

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
  /** Sources that need this tool. */
  sources: string[];
  /** Arguments that print the version, e.g. ["--version"]. */
  versionArgs: string[];
  downloads: Record<Chip, Download>;
}

interface Preset {
  repo: string;
  tag: (v: string) => string;
  asset: Record<Chip, (v: string) => string>;
  /** Name of the binary inside the archive, or "bare". */
  file: string;
  sources: string[];
  versionArgs?: string[];
}

const PP = "mvanhorn/printing-press-library";

export const PRESETS: Record<string, Preset> = {
  gog: {
    repo: "openclaw/gogcli",
    tag: (v) => `v${v}`,
    asset: { arm64: (v) => `gogcli_${v}_darwin_arm64.tar.gz`, x64: (v) => `gogcli_${v}_darwin_amd64.tar.gz` },
    file: "gog",
    sources: ["gcal", "gmail"],
  },
  wacli: {
    repo: "openclaw/wacli",
    tag: (v) => `v${v}`,
    asset: { arm64: (v) => `wacli_${v}_darwin_arm64.tar.gz`, x64: (v) => `wacli_${v}_darwin_amd64.tar.gz` },
    file: "wacli",
    sources: ["whatsapp"],
  },
  slackdump: {
    repo: "rusq/slackdump",
    tag: (v) => `v${v}`,
    asset: { arm64: () => "slackdump_macOS_arm64.tar.gz", x64: () => "slackdump_macOS_x86_64.tar.gz" },
    file: "slackdump",
    sources: ["slack"],
    versionArgs: ["version"],
  },
  // Printing Press publishes only a moving "-current" tag. The checksum is what pins the build.
  "chrome-history-pp-cli": {
    repo: PP,
    tag: () => "chrome-history-current",
    asset: { arm64: () => "chrome-history-pp-cli-darwin-arm64", x64: () => "chrome-history-pp-cli-darwin-amd64" },
    file: "bare",
    sources: ["chrome"],
  },
  "scrape-creators-pp-cli": {
    repo: PP,
    tag: () => "scrape-creators-current",
    asset: { arm64: () => "scrape-creators-pp-cli-darwin-arm64", x64: () => "scrape-creators-pp-cli-darwin-amd64" },
    file: "bare",
    sources: ["x", "reddit"],
  },
};

/** Parse a checksums.txt ("<sha256>  <name>" per line). */
export function parseChecksums(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = line.trim().match(/^([0-9a-f]{64})\s+\*?(\S+)$/i);
    if (m) out.set(m[2]!, m[1]!.toLowerCase());
  }
  return out;
}

export function entryFor(tool: string, version: string, checksums: Map<string, string>): ToolEntry {
  const p = PRESETS[tool];
  if (!p) throw new Error(`unknown tool ${tool}; known: ${Object.keys(PRESETS).join(", ")}`);
  const tag = p.tag(version);
  const downloads = {} as Record<Chip, Download>;
  for (const chip of ["arm64", "x64"] as const) {
    const asset = p.asset[chip](version);
    const sha256 = checksums.get(asset);
    if (!sha256) throw new Error(`${asset} is not in ${p.repo} ${tag} checksums.txt`);
    downloads[chip] = { url: `https://github.com/${p.repo}/releases/download/${tag}/${asset}`, file: p.file, sha256 };
  }
  return { version, repo: p.repo, tag, sources: p.sources, versionArgs: p.versionArgs ?? ["--version"], downloads };
}

if (import.meta.main) {
  const [tool, version] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!tool || !version) {
    console.error("usage: bun scripts/pin-tool.ts <tool> <version> [--write]");
    process.exit(2);
  }
  const p = PRESETS[tool];
  if (!p) { console.error(`unknown tool ${tool}; known: ${Object.keys(PRESETS).join(", ")}`); process.exit(2); }
  const url = `https://github.com/${p.repo}/releases/download/${p.tag(version)}/checksums.txt`;
  const res = await fetch(url);
  if (!res.ok) { console.error(`could not fetch ${url} (HTTP ${res.status})`); process.exit(1); }
  const entry = entryFor(tool, version, parseChecksums(await res.text()));
  console.log(JSON.stringify({ [tool]: entry }, null, 2));
  if (process.argv.includes("--write")) {
    const path = join(import.meta.dir, "..", "tools.json");
    const file = Bun.file(path);
    const manifest = (await file.exists()) ? await file.json() : { tools: {} };
    manifest.tools[tool] = entry;
    await Bun.write(path, JSON.stringify(manifest, null, 2) + "\n");
    console.error(`wrote ${tool} ${version} to tools.json`);
  }
}
