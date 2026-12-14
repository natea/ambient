import { readPrompt, reducePrompt, schemaText, PROMPT_VERSION } from "./prompts.ts";

/** The manual prompt with the shared reduce prompt and schema filled in, so both paths stay identical. */
export function manualPrompt(): string {
  return readPrompt(`manual-handoff.${PROMPT_VERSION}.md`)
    .replace("{{REDUCE_PROMPT}}", reducePrompt().trim().replace(/^# .*\n/, ""))
    .replace("{{SCHEMA}}", schemaText().trim());
}

/** Only the part meant for the assistant, without the intro and the person's own checklist around it. */
export function promptBody(): string {
  const parts = manualPrompt().split(/\n---\n/);
  if (parts.length !== 3) throw new Error("the manual prompt should be an intro, the prompt and a checklist, split by ---");
  return parts[1]!.trim();
}
