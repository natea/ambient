// Records a new revision of the manual prompt after you change it.
// Usage: bun scripts/bump-prompt.ts "What changed, in one plain sentence."
// It adds the next revision with today's date and the hash of the prompt sources.
// If the newest revision's hash is "PENDING", it fills that in instead of adding one.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promptSourceHash } from "../src/manual.ts";

const file = join(import.meta.dir, "..", "prompts", "manual-handoff.revisions.json");
const doc = JSON.parse(readFileSync(file, "utf8"));
const revs = doc.revisions as { revision: number; date: string; changes: string; sha256?: string }[];
const last = revs.at(-1)!;
const hash = promptSourceHash();
const changes = process.argv[2];
if (last.sha256 === hash) { console.log(`Prompt unchanged since revision ${last.revision}.`); process.exit(0); }
if (last.sha256 === "PENDING") { last.sha256 = hash; if (changes) last.changes = changes; }
else {
  if (!changes) { console.error('Say what changed: bun scripts/bump-prompt.ts "What changed."'); process.exit(1); }
  for (const r of revs) delete r.sha256;
  revs.push({ revision: last.revision + 1, date: new Date().toISOString().slice(0, 10), changes, sha256: hash });
}
writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
console.log(`Manual prompt is now revision ${revs.at(-1)!.revision} (${revs.at(-1)!.date}).`);
