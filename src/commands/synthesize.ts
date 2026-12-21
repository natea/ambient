import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type Args, str } from "../args.ts";
import { loadConfig, saveConfig } from "../config.ts";
import { llmFrom } from "../llm.ts";
import { synthesize, reportMarkdown } from "../synthesis.ts";
import { sinkFrom } from "./share.ts";
import { Store } from "../store.ts";
import { guardOutput } from "../safe-path.ts";

const HELP = `Usage: ambient synthesize [--from oa:ID|file:PATH] [--focus "TEXT"] [--session FILE] [--out FILE] [--allow-repo]

Group synthesis over the shared rows: overlaps, differences, connections, at most 3
opportunities each with a commitment test, and exactly one collective opportunity.
Withdrawn items are gone from the shared space, so they are never used.
--from is where the shared items are, e.g. oa:Ww2aoyWBx4f2sVTX for the pilot page. It defaults to
where \`ambient share\` sends items, and is saved for next time.
--out is refused inside a git repo unless git ignores the file (or you pass --allow-repo).`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const cfg = loadConfig() as any;
  const llm = llmFrom(cfg.llm);
  if (!llm) throw new Error("Synthesis needs an LLM (llm.provider is none).");
  const from = str(a, "from") ?? str(a, "to") ?? cfg.shareTo;
  if (!from) throw new Error("Where are the shared items? Pass --from oa:ARTIFACT_ID (the pilot page, e.g. oa:Ww2aoyWBx4f2sVTX) or --from file:PATH. It's saved for next time.");
  const out = str(a, "out");
  if (out) {
    await guardOutput(out, "the synthesis", a.flags["allow-repo"] === true);
    mkdirSync(dirname(out), { recursive: true }); // before the LLM runs, so a bad path fails fast
  }
  const rows = await sinkFrom(from).list();
  if (from !== cfg.shareTo) { cfg.shareTo = from; saveConfig(cfg); }
  const focus = str(a, "focus");
  const session = str(a, "session") ? readFileSync(str(a, "session")!, "utf8") : undefined;
  console.error(`Synthesizing ${rows.length} shared items with ${llm.name}${focus ? `, focus "${focus}"` : ""}...`);
  const report = await synthesize(llm, rows, { focus, sessionAnalysis: session });
  const md = reportMarkdown(report, rows);
  const store = new Store();
  store.log({ kind: "llm", destination: llm.name, promptVersion: report.prompt_version, ref: "synthesis", text: rows.map((r) => `${r.id} ${r.text}`).join("\n") });
  store.close();
  if (out) writeFileSync(out, md + "\n\n```json\n" + JSON.stringify(report, null, 2) + "\n```\n");
  console.log(md);
  return 0;
}
