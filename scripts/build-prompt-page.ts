// Builds the public prompt page (https://natea.github.io/ambient/prompt/) from the same manual prompt
// that `ambient manual-prompt` and the pilot page use.
// Usage: bun scripts/build-prompt-page.ts _site/prompt/index.html
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { currentRevision, promptBody, promptRevisions } from "../src/manual.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Newest first: "v1.4 (2026-12-21): what changed". */
export const changesHtml = () => promptRevisions().slice().reverse()
  .map((r) => `<li><strong>v1.${r.revision}</strong> (${r.date}): ${esc(r.changes)}</li>`).join("");

export function promptPage(): string {
  // Function replacements, so a "$" in the prompt is never read as a replacement pattern.
  const html = readFileSync(join(import.meta.dir, "prompt-page.html"), "utf8")
    .replace("{{PROMPT}}", () => esc(promptBody()))
    .replaceAll("{{PROMPT_REVISION}}", () => currentRevision().label)
    .replaceAll("{{PROMPT_DATE}}", () => currentRevision().date)
    .replace("{{PROMPT_CHANGES}}", () => changesHtml());
  if (html.includes("{{")) throw new Error("unfilled placeholder in the prompt page");
  return html;
}

if (import.meta.main) {
  const out = process.argv[2];
  if (!out) throw new Error("Usage: bun scripts/build-prompt-page.ts OUTPUT.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, promptPage());
  console.log(out);
}
