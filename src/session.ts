// The discovery session kit: the community brief, the provocation set, the run-of-show and the
// transcript analysis. Each is JSON written by a versioned prompt (or by hand) and checked here.
// The kit's contents come from a private call, so they live in ambient's own folder, not in git.

import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { ambientHome } from "./paths.ts";
import { readPrompt } from "./prompts.ts";

export const SESSION_PROMPT_VERSION = "v1";
export const sessionDir = () => { const d = join(ambientHome(), "session"); mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };

// ---- transcript ---------------------------------------------------------------------------

/** Clock times ("08:15:19") of the transcript's blocks. Findings cite these. */
export function transcriptTimes(transcript: string): Set<string> {
  return new Set([...transcript.matchAll(/^\[(\d{2}:\d{2}:\d{2})\]/gm)].map((m) => m[1]!));
}

/** Drop the blocks a participant asked to remove (by clock time) before any analysis. */
export function removePassages(transcript: string, times: string[]): string {
  const drop = new Set(times);
  return transcript.split(/\n\n/).filter((b) => !drop.has(b.match(/^\[(\d{2}:\d{2}:\d{2})\]/)?.[1] ?? "")).join("\n\n");
}

// ---- brief --------------------------------------------------------------------------------

export interface BriefSource { id: string; label: string; url?: string; kind: "public" | "transcript" | "digest" }
export interface BriefPoint { text: string; cites: string[] }
export interface Brief { version: string; community: string; sources: BriefSource[]; sections: { heading: string; points: BriefPoint[] }[] }

export const BRIEF_SECTIONS = ["People", "Values", "Interests", "Strengths", "Culture", "Already tried or discussed"] as const;

/** A cite is a source id, plus "@HH:MM:SS" for a transcript source. */
export function checkBrief(b: Brief, times: Set<string>): string[] {
  const out: string[] = [];
  const src = new Map(b.sources.map((s) => [s.id, s]));
  for (const h of BRIEF_SECTIONS) if (!b.sections.some((s) => s.heading === h)) out.push(`brief: missing section "${h}"`);
  b.sections.forEach((s) => s.points.forEach((p, i) => {
    const where = `brief: ${s.heading} point ${i + 1}`;
    if (!p.cites?.length) out.push(`${where} cites no source`);
    for (const c of p.cites ?? []) {
      const [id, at] = c.split("@");
      const s2 = src.get(id!);
      if (!s2) out.push(`${where} cites unknown source "${id}"`);
      else if (s2.kind === "transcript" && (!at || !times.has(at))) out.push(`${where} cites "${c}", which is not a time in the transcript`);
    }
    if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(p.text) || /https?:\/\//.test(p.text)) out.push(`${where} contains an email address or link`);
  }));
  return out;
}

// ---- provocations -------------------------------------------------------------------------

export const LEVELS = ["obvious", "stretch", "bold", "absurd"] as const;
export interface Category { id: string; name: string; hint: string }
export interface Idea { category: string; level: (typeof LEVELS)[number]; text: string }
export interface IdeaSet { prompt_version: string; categories_version: string; community: string; inputs: string[]; ideas: Idea[] }

export const categories = (): { version: string; categories: Category[] } => JSON.parse(readPrompt(`session-categories.${SESSION_PROMPT_VERSION}.json`));

export function checkIdeas(set: IdeaSet, cats: Category[], briefText = ""): string[] {
  const out: string[] = [];
  if (set.ideas.length !== 50) out.push(`ideas: ${set.ideas.length} ideas, not exactly 50`);
  for (const c of cats) {
    const mine = set.ideas.filter((i) => i.category === c.id);
    if (mine.length < 3) out.push(`ideas: category "${c.id}" has ${mine.length}, fewer than 3`);
    if (!mine.some((i) => i.level === "obvious")) out.push(`ideas: category "${c.id}" has no obvious idea`);
    if (!mine.some((i) => i.level === "absurd")) out.push(`ideas: category "${c.id}" has no absurd idea`);
  }
  const ids = new Set(cats.map((c) => c.id));
  set.ideas.forEach((i, n) => {
    const where = `ideas: #${n + 1}`;
    if (!ids.has(i.category)) out.push(`${where} has unknown category "${i.category}"`);
    if (!(LEVELS as readonly string[]).includes(i.level)) out.push(`${where} has unknown level "${i.level}"`);
    if (!i.text.startsWith(`What if ${set.community}`)) out.push(`${where} doesn't start with "What if ${set.community}"`);
    if (!/\?$/.test(i.text.trim()) || /[.!?]\s+\S/.test(i.text.trim().slice(0, -1))) out.push(`${where} is not one sentence ending in "?"`);
  });
  if (/clubhouse/i.test(briefText) && !set.ideas.some((i) => /clubhouse/i.test(i.text))) out.push("ideas: the brief mentions the Clubhouse but no idea does");
  return out;
}

// ---- run-of-show --------------------------------------------------------------------------

export interface Segment { title: string; minutes: number; purpose: string; prompts: string[]; read_aloud?: string }
export interface RunOfShow { version: string; segments: Segment[] }

export const runOfShow = (): RunOfShow => JSON.parse(readPrompt(`run-of-show.${SESSION_PROMPT_VERSION}.json`));

export function checkRunOfShow(r: RunOfShow): string[] {
  const out: string[] = [];
  const total = r.segments.reduce((n, s) => n + s.minutes, 0);
  if (total < 60 || total > 75) out.push(`run-of-show: ${total} minutes, not 60 to 75`);
  r.segments.forEach((s) => { if (!s.prompts.length) out.push(`run-of-show: "${s.title}" has no prompts`); });
  const all = JSON.stringify(r).toLowerCase();
  for (const need of ["remix", "superpower"]) if (!all.includes(need)) out.push(`run-of-show: no ${need} segment`);
  if (!r.segments[0]?.read_aloud || !/commit/i.test(r.segments[0].read_aloud)) out.push("run-of-show: the opener has no no-commitment framing to read aloud");
  if (!/enjoyable/i.test(all) || !/safe/i.test(all) || !/worth repeating/i.test(all)) out.push("run-of-show: the close doesn't ask the three ratings");
  return out;
}

// ---- analysis -----------------------------------------------------------------------------

export interface Finding { text: string; cites: string[] }
export interface Analysis {
  prompt_version: string;
  expressed_interests: Finding[];
  implied_interests: Finding[];
  asymmetries: Finding[];
  transformed_ideas: Finding[];
  opportunities: Finding[];
  evaluation: { surprise: Finding[]; generativity: Finding[]; actionable_curiosity: Finding[]; best_activities: Finding[] };
  recommendation: string;
}

export function checkAnalysis(a: Analysis, times: Set<string>): string[] {
  const out: string[] = [];
  const lists: [string, Finding[]][] = [
    ["expressed_interests", a.expressed_interests], ["implied_interests", a.implied_interests], ["asymmetries", a.asymmetries],
    ["transformed_ideas", a.transformed_ideas], ["opportunities", a.opportunities],
    ...Object.entries(a.evaluation ?? {}).map(([k, v]) => [`evaluation.${k}`, v] as [string, Finding[]]),
  ];
  for (const k of ["surprise", "generativity", "actionable_curiosity", "best_activities"]) if (!(a.evaluation as any)?.[k]) out.push(`analysis: evaluation.${k} is missing`);
  for (const [k, v] of lists) {
    if (!Array.isArray(v)) { out.push(`analysis: ${k} is missing`); continue; }
    v.forEach((f, i) => {
      if (!f.cites?.length) out.push(`analysis: ${k}[${i}] cites no passage`);
      for (const c of f.cites ?? []) if (!times.has(c)) out.push(`analysis: ${k}[${i}] cites "${c}", which is not a time in the transcript`);
    });
  }
  if ((a.opportunities?.length ?? 0) > 10) out.push(`analysis: ${a.opportunities.length} opportunities, more than 10`);
  if (!a.recommendation?.trim()) out.push("analysis: no recommendation on whether to scale");
  return out;
}

// ---- prompts ------------------------------------------------------------------------------

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`no value for {{${k}}}`);
  return vars[k]!;
});

export const briefPrompt = (v: { community: string; publicFacts: string; transcript: string; digestItems: string }) =>
  fill(readPrompt(`dna-brief.${SESSION_PROMPT_VERSION}.md`), { COMMUNITY: v.community, PUBLIC_FACTS: v.publicFacts, TRANSCRIPT: v.transcript, DIGEST_ITEMS: v.digestItems });

export const ideasPrompt = (v: { community: string; brief: string }) => {
  const c = categories();
  const list = c.categories.map((x) => `- \`${x.id}\`: ${x.name}. ${x.hint}`).join("\n");
  return fill(readPrompt(`provocations.${SESSION_PROMPT_VERSION}.md`), { COMMUNITY: v.community, BRIEF: v.brief, CATEGORIES: list, CATEGORIES_VERSION: c.version, PROMPT_VERSION: `provocations.${SESSION_PROMPT_VERSION}` });
};

export const analysisPrompt = (v: { community: string; transcript: string; ideas: string }) =>
  fill(readPrompt(`session-analysis.${SESSION_PROMPT_VERSION}.md`), { COMMUNITY: v.community, TRANSCRIPT: v.transcript, IDEAS: v.ideas, PROMPT_VERSION: `session-analysis.${SESSION_PROMPT_VERSION}` });
