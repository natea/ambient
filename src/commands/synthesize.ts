import { readFileSync, writeFileSync } from "node:fs";
import { type Args, str } from "../args.ts";
import { loadConfig } from "../config.ts";
import { llmFrom } from "../llm.ts";
import { synthesize, reportMarkdown } from "../synthesis.ts";
import { sinkFrom } from "./share.ts";
import { Store } from "../store.ts";
import { guardOutput } from "../safe-path.ts";

const HELP = `Usage: ambient synthesize [--focus "TEXT"] [--session FILE] [--out FILE] [--allow-repo]

Group synthesis over the shared rows: overlaps, differences, connections, at most 3
opportunities each with a commitment test, and exactly one collective opportunity.
Withdrawn items are gone from the shared space, so they are never used.
--out is refused inside a git repo unless git ignores the file (or you pass --allow-repo).`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const cfg = loadConfig() as any;
  const llm = llmFrom(cfg.llm);
  if (!llm) throw new Error("Synthesis needs an LLM (llm.provider is none).");
  if (str(a, "out")) await guardOutput(str(a, "out")!, "the synthesis", a.flags["allow-repo"] === true);
  const rows = await sinkFrom(str(a, "from") ?? cfg.shareTo).list();
  const focus = str(a, "focus");
  const session = str(a, "session") ? readFileSync(str(a, "session")!, "utf8") : undefined;
  console.error(`Synthesizing ${rows.length} shared items with ${llm.name}${focus ? `, focus "${focus}"` : ""}...`);
  const report = await synthesize(llm, rows, { focus, sessionAnalysis: session });
  const md = reportMarkdown(report, rows);
  const store = new Store();
  store.log({ kind: "llm", destination: llm.name, promptVersion: report.prompt_version, ref: "synthesis", text: rows.map((r) => `${r.id} ${r.text}`).join("\n") });
  store.close();
  if (str(a, "out")) writeFileSync(str(a, "out")!, md + "\n\n```json\n" + JSON.stringify(report, null, 2) + "\n```\n");
  console.log(md);
  return 0;
}
