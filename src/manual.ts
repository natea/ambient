import { readPrompt, reducePrompt, schemaText, PROMPT_VERSION } from "./prompts.ts";

/** The manual prompt with the shared reduce prompt and schema filled in, so both paths stay identical. */
export function manualPrompt(): string {
  return readPrompt(`manual-handoff.${PROMPT_VERSION}.md`)
    .replace("{{REDUCE_PROMPT}}", reducePrompt().trim().replace(/^# .*\n/, ""))
    .replace("{{SCHEMA}}", schemaText().trim());
}
