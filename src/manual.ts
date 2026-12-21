import { createHash } from "node:crypto";
import { readPrompt, reducePrompt, schemaText, PROMPT_VERSION } from "./prompts.ts";

export interface Revision { revision: number; date: string; changes: string; sha256?: string }

/** Every revision of the manual prompt, oldest first. The digest format stays PROMPT_VERSION. */
export const promptRevisions = (): Revision[] => JSON.parse(readPrompt(`manual-handoff.revisions.json`)).revisions;

/** The current revision, labelled like "v1.4" so people can tell an old copy from the newest one. */
export function currentRevision(): Revision & { label: string } {
  const r = promptRevisions().at(-1)!;
  return { ...r, label: `${PROMPT_VERSION}.${r.revision}` };
}

/** A hash of everything the manual prompt is built from. A change needs a new revision. */
export const promptSourceHash = () => createHash("sha256")
  .update([readPrompt(`manual-handoff.${PROMPT_VERSION}.md`), reducePrompt(), schemaText()].join("\n\u0000\n")).digest("hex");

/** The manual prompt with the shared reduce prompt and schema filled in, so both paths stay identical. */
export function manualPrompt(): string {
  const rev = currentRevision();
  return readPrompt(`manual-handoff.${PROMPT_VERSION}.md`)
    .replaceAll("{{PROMPT_REVISION}}", rev.label)
    .replaceAll("{{PROMPT_DATE}}", rev.date)
    .replace("{{REDUCE_PROMPT}}", () => reducePrompt().trim().replace(/^# .*\n/, ""))
    .replace("{{SCHEMA}}", () => schemaText().trim());
}

/** Only the part meant for the assistant, without the intro and the person's own checklist around it. */
export function promptBody(): string {
  const parts = manualPrompt().split(/\n---\n/);
  if (parts.length !== 3) throw new Error("the manual prompt should be an intro, the prompt and a checklist, split by ---");
  return parts[1]!.trim();
}
