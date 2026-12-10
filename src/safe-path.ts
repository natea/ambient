// Guard for files ambient writes where the person points it (a packet, shared rows, a synthesis).
// Writing one inside a git repo, where git would not ignore it, risks committing private text by accident.

import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { interactive, ask } from "./tty.ts";

export class OutputInRepo extends Error {}

/** The git repo folder that would hold this path, or null. */
export function repoFor(path: string): string | null {
  let dir = dirname(resolve(path));
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** Does git ignore this path? Unknown (no git) counts as not ignored. */
export async function gitIgnores(repo: string, path: string): Promise<boolean> {
  const git = Bun.which("git", { PATH: process.env.PATH ?? "" });
  if (!git) return false;
  const p = Bun.spawn([git, "-C", repo, "check-ignore", "-q", "--no-index", "--", resolve(path)], { stdout: "ignore", stderr: "ignore" });
  return (await p.exited) === 0;
}

/**
 * Refuse (or, in a terminal, ask before) writing a private file into a git repo where git would track it.
 * `allow` is the --allow-repo flag.
 */
export async function guardOutput(path: string, what: string, allow = false): Promise<void> {
  const repo = repoFor(path);
  if (!repo || allow || (await gitIgnores(repo, path))) return;
  const msg = `${path} is inside the git repo at ${repo}, and git would not ignore it, so ${what} could be committed by accident.`;
  if (interactive()) {
    const a = (await ask(`${msg}\nWrite it there anyway? [y/N] `)).toLowerCase();
    if (/^y(es)?$/.test(a)) return;
  }
  throw new OutputInRepo(`${msg}\nWrite it outside the repo (for example in your home folder), or pass --allow-repo.`);
}
