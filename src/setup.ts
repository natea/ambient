// The parts of `ambient setup` that decide things: tool status, the install plan, and readiness.
// Kept apart from the prompts so tests and a future Mac app can drive the same steps.

import type { Adapter, SourceSettings } from "./adapters/types.ts";
import { type Manifest, type ToolEntry, ownCopy, toolsFor, versionMatches, versionOutput } from "./tools.ts";

export type VersionState = "pinned" | "outdated" | "unknown" | "missing";

export interface ToolStatus {
  tool: string;
  pinned: string;
  /** Ambient's own copy in its bin folder. */
  own: { path: string | null; state: VersionState; output: string | null };
  /** A copy on the PATH, if any. */
  path: { path: string | null; state: VersionState; output: string | null };
  /** The copy harvests will run. */
  uses: "own" | "path" | null;
}

const usePath = () => process.env.AMBIENT_USE_PATH_TOOLS === "1";

async function stateOf(path: string | null, entry: ToolEntry) {
  if (!path) return { path, state: "missing" as VersionState, output: null };
  const output = await versionOutput(path, entry);
  const state: VersionState = output === null ? "unknown" : versionMatches(output, entry.version) ? "pinned" : "outdated";
  return { path, state, output };
}

export async function toolStatus(tool: string, entry: ToolEntry): Promise<ToolStatus> {
  const own = await stateOf(ownCopy(tool), entry);
  const path = await stateOf(Bun.which(tool, { PATH: process.env.PATH ?? "" }), entry);
  const uses = !usePath() && own.path ? "own" : path.path ? "path" : own.path ? "own" : null;
  return { tool, pinned: entry.version, own, path, uses };
}

/** The state of the copy harvests will actually run. */
export const usedState = (s: ToolStatus): VersionState => (s.uses === "own" ? s.own.state : s.uses === "path" ? s.path.state : "missing");

/**
 * Which tools to install. A tool with no copy of ambient's own is installed (unless the person
 * chose their own PATH copies and has one). With update, an own copy at another version is replaced.
 */
export function planInstalls(statuses: ToolStatus[], update: boolean): string[] {
  return statuses.filter((s) => {
    if (usePath() && s.path.path) return false;
    if (!s.own.path) return true;
    return update && s.own.state !== "pinned";
  }).map((s) => s.tool);
}

/** "gog 0.30.0, for Google Calendar, Gmail" */
export function planLine(tool: string, m: Manifest, adapters: Adapter[], sources: string[]): string {
  const t = m.tools[tool]!;
  const why = adapters.filter((a) => t.sources.includes(a.source) && sources.includes(a.source)).map((a) => a.label.split(" (")[0]);
  return `${tool} ${t.version}, for ${why.join(", ")}`;
}

export const enabledSources = (cfg: Record<string, SourceSettings>, adapters: Adapter[]) =>
  adapters.filter((a) => cfg[a.source]?.enabled).map((a) => a.source);

export { toolsFor };
