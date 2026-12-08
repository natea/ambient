// Builds pilot-page/dist/index.html: the template with the manual prompt filled in, so the page
// and `ambient manual-prompt` always carry the same prompt version.
import { manualPrompt } from "../src/manual.ts";
import { PROMPT_VERSION } from "../src/prompts.ts";
import { mkdirSync } from "node:fs";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tpl = await Bun.file(new URL("./template.html", import.meta.url)).text();
const html = tpl.replaceAll("{{PROMPT_VERSION}}", PROMPT_VERSION).replace("{{MANUAL_PROMPT}}", esc(manualPrompt()));
if (html.includes("{{")) throw new Error("unfilled placeholder in the pilot page");
mkdirSync(new URL("./dist/", import.meta.url), { recursive: true });
await Bun.write(new URL("./dist/index.html", import.meta.url), html);
console.log(`pilot-page/dist/index.html (${html.length} bytes, prompt ${PROMPT_VERSION})`);
