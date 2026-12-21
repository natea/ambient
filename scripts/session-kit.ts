// Builds and checks the discovery session kit in ambient's private folder (not in git).
//
//   bun scripts/session-kit.ts brief <transcript>     write brief.json from public-facts.md, the transcript and shared items
//   bun scripts/session-kit.ts ideas                  write ideas.json (50 provocations) from brief.json
//   bun scripts/session-kit.ts analyze <transcript> [--remove 08:10:06,08:11:16] [--out name]
//   bun scripts/session-kit.ts check [<transcript>]   check every kit file that exists
//
// Uses Claude Code headless (`claude -p`) with the person's own sign-in. SESSION_MODEL overrides the model.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claudeCli } from "../src/llm.ts";
import { extractJson } from "../src/schema.ts";
import {
  analysisPrompt, briefPrompt, categories, checkAnalysis, checkBrief, checkIdeas, checkRunOfShow, ideasPrompt,
  removePassages, runOfShow, sessionDir, transcriptTimes, type Analysis, type Brief, type IdeaSet,
} from "../src/session.ts";

const COMMUNITY = "Fractal Boston";
const dir = sessionDir();
const at = (f: string) => join(dir, f);
const read = (f: string) => readFileSync(f, "utf8");
const llm = claudeCli(process.env.SESSION_MODEL ?? "opus");
const save = (f: string, v: unknown) => { writeFileSync(at(f), JSON.stringify(v, null, 2) + "\n", { mode: 0o600 }); console.log(`wrote ${at(f)}`); };
const report = (what: string, problems: string[]) => {
  console.log(problems.length ? `${what}: ${problems.length} problem(s)\n  ${problems.join("\n  ")}` : `${what}: OK`);
  return problems.length === 0;
};

/** Ask, check, and ask once more with the problems listed if the first reply fails. */
async function generate<T>(prompt: string, check: (v: T) => string[], what: string): Promise<T> {
  let reply = await llm.complete(prompt);
  for (let attempt = 1; ; attempt++) {
    let v: T | undefined, problems: string[];
    try { v = extractJson(reply) as T; problems = check(v); } catch (e) { problems = [(e as Error).message]; }
    if (!problems.length) return v!;
    if (attempt === 2) { report(what, problems); throw new Error(`${what} still fails its checks after a retry`); }
    console.log(`${what}: first reply had ${problems.length} problem(s); asking again`);
    reply = await llm.complete(`${prompt}\n\n## Your previous reply failed these checks. Fix them and reply again with the whole JSON block.\n\n${problems.map((p) => `- ${p}`).join("\n")}\n\nPrevious reply:\n\n${reply}`);
  }
}

const sharedItems = () => (existsSync(at("shared-items.json")) ? read(at("shared-items.json")) : "(none shared yet)");

const [cmd, arg] = process.argv.slice(2);
const flag = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };

if (cmd === "brief") {
  const transcript = read(arg!);
  const times = transcriptTimes(transcript);
  const brief = await generate<Brief>(briefPrompt({ community: COMMUNITY, publicFacts: read(at("public-facts.md")), transcript, digestItems: sharedItems() }), (b) => checkBrief(b, times), "brief");
  save("brief.json", brief);
} else if (cmd === "ideas") {
  const briefText = read(at("brief.json"));
  const cats = categories().categories;
  const set = await generate<IdeaSet>(ideasPrompt({ community: COMMUNITY, brief: briefText }), (s) => checkIdeas(s, cats, briefText), "ideas");
  save("ideas.json", set);
} else if (cmd === "analyze") {
  const removed = (flag("--remove") ?? "").split(",").filter(Boolean);
  const transcript = removePassages(read(arg!), removed);
  for (const t of removed) if (transcript.includes(`[${t}]`)) throw new Error(`passage ${t} is still in the analysis input`);
  const times = transcriptTimes(transcript);
  const ideas = existsSync(at("ideas.json")) ? read(at("ideas.json")) : "(none)";
  const a = await generate<Analysis>(analysisPrompt({ community: COMMUNITY, transcript, ideas }), (x) => checkAnalysis(x, times), "analysis");
  save(flag("--out") ?? "analysis.json", { ...a, removed_passages: removed });
} else if (cmd === "check") {
  const times = arg ? transcriptTimes(read(arg)) : new Set<string>();
  let ok = report("run-of-show", checkRunOfShow(runOfShow()));
  if (existsSync(at("brief.json"))) ok = report("brief", checkBrief(JSON.parse(read(at("brief.json"))), times)) && ok;
  if (existsSync(at("ideas.json"))) ok = report("ideas", checkIdeas(JSON.parse(read(at("ideas.json"))), categories().categories, existsSync(at("brief.json")) ? read(at("brief.json")) : "")) && ok;
  for (const f of ["analysis.json", "analysis-2026-12-08.json"]) if (existsSync(at(f))) ok = report(f, checkAnalysis(JSON.parse(read(at(f))), times)) && ok;
  process.exit(ok ? 0 : 1);
} else {
  console.log(read(import.meta.path).split("\n").slice(0, 8).join("\n"));
  process.exit(cmd ? 1 : 0);
}
