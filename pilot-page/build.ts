// Builds pilot-page/dist/index.html: the template with the manual prompt filled in, so the page
// and `ambient manual-prompt` always carry the same prompt version.
import { currentRevision, manualPrompt } from "../src/manual.ts";
import { changesHtml } from "../scripts/build-prompt-page.ts";
import { PROMPT_VERSION } from "../src/prompts.ts";
import { mkdirSync } from "node:fs";
import { kitSection, loadKit } from "./kit.ts";
import { sessionDir } from "../src/session.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tpl = await Bun.file(new URL("./template.html", import.meta.url)).text();
const kit = loadKit(sessionDir());
const html = tpl.replaceAll("{{PROMPT_VERSION}}", PROMPT_VERSION).replace("{{MANUAL_PROMPT}}", () => esc(manualPrompt()))
  .replace("{{SESSION_KIT}}", () => kitSection(kit))
  .replaceAll("{{PROMPT_REVISION}}", () => currentRevision().label).replaceAll("{{PROMPT_DATE}}", () => currentRevision().date)
  .replace("{{PROMPT_CHANGES}}", () => changesHtml());
if (html.includes("{{")) throw new Error("unfilled placeholder in the pilot page");
mkdirSync(new URL("./dist/", import.meta.url), { recursive: true });
await Bun.write(new URL("./dist/index.html", import.meta.url), html);
console.log(`pilot-page/dist/index.html (${html.length} bytes, prompt ${currentRevision().label}, kit: brief ${kit.brief ? "yes" : "no"}, ideas ${kit.ideas ? kit.ideas.ideas.length : "no"})`);
