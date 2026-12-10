import { test, expect, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guardOutput, repoFor, OutputInRepo } from "../src/safe-path.ts";

let root: string, repo: string, outside: string;
beforeAll(async () => {
  process.env.AMBIENT_NO_INPUT = "1"; // no terminal: refuse instead of asking
  root = mkdtempSync(join(tmpdir(), "ambient-safe-"));
  repo = join(root, "repo"); outside = join(root, "elsewhere");
  mkdirSync(join(repo, "sub"), { recursive: true }); mkdirSync(outside);
  expect(await Bun.spawn(["git", "init", "-q", repo]).exited).toBe(0);
  writeFileSync(join(repo, ".gitignore"), "digests/\n*.private.md\n");
});
afterAll(() => { rmSync(root, { recursive: true, force: true }); delete process.env.AMBIENT_NO_INPUT; });

test("finds the repo that would hold a path, including files that don't exist yet", () => {
  expect(repoFor(join(repo, "sub", "packet.md"))).toBe(repo);
  expect(repoFor(join(outside, "packet.md"))).toBeNull();
});

test("a tracked path inside a repo is refused, and the message says why and what to do", async () => {
  const p = join(repo, "sub", "packet.md");
  const err = await guardOutput(p, "your packet").catch((e) => e);
  expect(err).toBeInstanceOf(OutputInRepo);
  expect(err.message).toContain(repo);
  expect(err.message).toContain("could be committed by accident");
  expect(err.message).toContain("--allow-repo");
});

test("allowed outside a repo, where git ignores the file, or with --allow-repo", async () => {
  await guardOutput(join(outside, "packet.md"), "your packet");
  await guardOutput(join(repo, "digests", "reply.json"), "your packet");
  await guardOutput(join(repo, "notes.private.md"), "your packet");
  await guardOutput(join(repo, "sub", "packet.md"), "your packet", true);
});

test("handoff --out into a repo is refused before anything else happens", async () => {
  process.env.AMBIENT_HOME = mkdtempSync(join(root, "home-"));
  const { run } = await import("../src/commands/handoff.ts");
  const { parseArgs } = await import("../src/args.ts");
  await expect(run(parseArgs(["--out", join(repo, "packet.md"), "--yes"]))).rejects.toBeInstanceOf(OutputInRepo);
  delete process.env.AMBIENT_HOME;
});
