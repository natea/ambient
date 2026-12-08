import { readFileSync } from "node:fs";
import { join } from "node:path";

/** One version id for the whole prompt set, stored on every digest and packet. */
export const PROMPT_VERSION = "v1";

const dir = join(import.meta.dir, "..", "prompts");
export const readPrompt = (name: string) => readFileSync(join(dir, name), "utf8");

export const reducePrompt = () => readPrompt(`reduce.${PROMPT_VERSION}.md`);
export const mapPrompt = () => readPrompt(`map.${PROMPT_VERSION}.md`);
export const handoffHeader = () => readPrompt(`handoff-header.${PROMPT_VERSION}.md`);
export const schemaText = () => readPrompt(`digest.schema.${PROMPT_VERSION}.json`);
