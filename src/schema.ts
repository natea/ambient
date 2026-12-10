// Checks a digest against prompts/digest.schema.v1.json plus the rules JSON Schema can't express.
// Used by `ambient import` (assistant replies) and the built-in digest alike.

import { PROMPT_VERSION } from "./prompts.ts";

export const SECTIONS = ["projects", "interests", "offers", "needs", "open_questions"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_CAP = 5;
export const PROVOCATIONS_MIN = 8;
export const PROVOCATIONS_MAX = 12;

export interface DigestItem { text: string; sources: string[]; sensitive?: boolean }
export interface Provocation { text: string; kind: "match" | "beyond"; ties_to: string[]; sources: string[] }
export interface Evidence { id: string; text: string }
export interface DigestBody {
  prompt_version: string;
  /** Manual path only: the assistant's own evidence lines, cited as e1, e2, ... */
  evidence?: Evidence[];
  sections: Record<Section, DigestItem[]>;
  provocations: Provocation[];
}

const isStrArr = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === "string");
const SRC = /^e[0-9]+$/;
const ITEM_REF = /^(projects|interests|offers|needs|open_questions)\.([1-5])$/;

/** Rough sentence count: terminal punctuation followed by space and a capital or end. */
const ABBREV = /\b(?:e\.g|i\.e|etc|vs|approx|Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|U\.S|a\.m|p\.m)\./gi;
export const sentences = (t: string) => (t.trim().replace(ABBREV, "ABBR").match(/[.!?](\s+(?=[A-Z"'“(])|$)/g) ?? []).length || 1;

export function validateDigest(x: unknown): { ok: true; digest: DigestBody } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const d = x as any;
  if (!d || typeof d !== "object") return { ok: false, errors: ["reply is not a JSON object"] };
  if (d.prompt_version !== PROMPT_VERSION) errors.push(`prompt_version must be "${PROMPT_VERSION}" (got ${JSON.stringify(d.prompt_version)})`);
  for (const k of Object.keys(d)) if (!["prompt_version", "sections", "provocations", "evidence"].includes(k)) errors.push(`unexpected top-level field "${k}"`);
  if (d.evidence !== undefined) {
    if (!Array.isArray(d.evidence)) errors.push("evidence must be a list");
    else d.evidence.forEach((ev: any, i: number) => {
      if (typeof ev?.id !== "string" || !SRC.test(ev.id)) errors.push(`evidence ${i + 1}: id must look like e1`);
      if (typeof ev?.text !== "string" || !ev.text.trim()) errors.push(`evidence ${i + 1}: text is missing`);
    });
  }
  const secs = d.sections;
  if (!secs || typeof secs !== "object") errors.push("missing sections");
  else {
    for (const k of Object.keys(secs)) if (!(SECTIONS as readonly string[]).includes(k)) errors.push(`unknown section "${k}"`);
    for (const s of SECTIONS) {
      const items = secs[s];
      if (!Array.isArray(items)) { errors.push(`section "${s}" is missing or not a list`); continue; }
      if (items.length > SECTION_CAP) errors.push(`section "${s}" has ${items.length} items; the cap is ${SECTION_CAP}`);
      items.forEach((it: any, i: number) => {
        const at = `${s}.${i + 1}`;
        if (typeof it?.text !== "string" || !it.text.trim()) errors.push(`${at}: text is missing`);
        else {
          if (it.text.length > 400) errors.push(`${at}: text is longer than 400 characters`);
          if (sentences(it.text) > 2) errors.push(`${at}: text has more than two sentences`);
        }
        if (!isStrArr(it?.sources) || it.sources.length === 0) errors.push(`${at}: sources must list at least one extract id`);
        else for (const id of it.sources) if (!SRC.test(id)) errors.push(`${at}: "${id}" is not an extract id like e12`);
        if (it?.sensitive !== undefined && typeof it.sensitive !== "boolean") errors.push(`${at}: sensitive must be true or false`);
      });
    }
  }
  const pv = d.provocations;
  if (!Array.isArray(pv)) errors.push("missing provocations");
  else {
    if (pv.length < PROVOCATIONS_MIN || pv.length > PROVOCATIONS_MAX)
      errors.push(`provocations: ${pv.length} given; need ${PROVOCATIONS_MIN} to ${PROVOCATIONS_MAX}`);
    pv.forEach((p: any, i: number) => {
      const at = `provocation ${i + 1}`;
      if (typeof p?.text !== "string" || !p.text.trim()) errors.push(`${at}: text is missing`);
      else if (sentences(p.text) > 1) errors.push(`${at}: must be one sentence`);
      if (p?.kind !== "match" && p?.kind !== "beyond") errors.push(`${at}: kind must be "match" or "beyond"`);
      if (!isStrArr(p?.ties_to) || p.ties_to.length === 0) errors.push(`${at}: ties_to must name at least one item, like offers.2`);
      else for (const ref of p.ties_to) {
        const m = ref.match(ITEM_REF);
        if (!m) errors.push(`${at}: "${ref}" is not an item reference like offers.2`);
        else if (Array.isArray(secs?.[m[1]!]) && Number(m[2]) > secs[m[1]!].length) errors.push(`${at}: ties to ${ref}, which doesn't exist`);
      }
      if (!isStrArr(p?.sources) || p.sources.length === 0) errors.push(`${at}: sources must list at least one extract id`);
    });
    const beyond = pv.filter((p: any) => p?.kind === "beyond").length;
    if (pv.length && beyond * 2 < pv.length) errors.push(`provocations: only ${beyond} of ${pv.length} go beyond need-offer matching; at least half must`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, digest: d as DigestBody };
}

/** Find the JSON block in a chatty assistant reply: the last ```json fence, else the last bare fence, else the whole text. */
export function extractJson(reply: string): unknown {
  const fences = [...reply.matchAll(/```(?:json)?\s*\n([\s\S]*?)\n```/g)].map((m) => m[1]!);
  const candidates = fences.length ? fences.reverse() : [reply.trim()];
  let lastErr: unknown;
  for (const c of candidates) {
    try { return JSON.parse(c); } catch (e) { lastErr = e; }
  }
  throw new Error(`no valid JSON block found in the reply (${(lastErr as Error)?.message ?? "no fence"})`);
}
