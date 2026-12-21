// Pass 1: condense harvested records into short extracts, per source.
// Deterministic first; the LLM only condenses what is still too long.

import type { AmbientRecord } from "./record.ts";
import type { Store } from "./store.ts";
import { redact, sensitiveTopics } from "./scrub.ts";
import { mapPrompt } from "./prompts.ts";
import type { Llm } from "./llm.ts";

export interface Extract {
  id: string;
  harvestId: string;
  source: string;
  text: string;
  words: number;
  sensitive: string[];
  recordKeys: string[];
  included: boolean;
}

export const LONG_WORDS = 80;
/** How much of a document goes into its draft. The usual long-extract step condenses or cuts it from there. */
export const DOC_OPENING_WORDS = 150;
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
const cutWords = (t: string, n: number) => {
  const w = t.split(/\s+/).filter(Boolean);
  return w.length <= n ? w.join(" ") : w.slice(0, n).join(" ") + "...";
};
const oneLine = (t: string) => t.replace(/\s+/g, " ").trim();
const key = (r: AmbientRecord) => `${r.source}:${r.id}`;
const day = (ts: string) => ts.slice(0, 10);

interface Draft { source: string; text: string; records: AmbientRecord[] }

function groupBy<T>(xs: T[], f: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = f(x); m.set(k, [...(m.get(k) ?? []), x]); }
  return m;
}

/** Only the person's own words go into extracts. Other people's messages never do. */
export function drafts(records: AmbientRecord[]): Draft[] {
  const own = records.filter((r) => r.author === "self");
  const out: Draft[] = [];
  const bySource = groupBy(own, (r) => r.source);

  // Claude Code: one extract per session, title plus the first few turns.
  for (const [, rs] of groupBy(bySource.get("claude-code") ?? [], (r) => r.thread ?? r.id)) {
    const title = rs.find((r) => r.kind === "session-title")?.title;
    const turns = rs.filter((r) => r.kind === "user-turn").sort((a, b) => a.ts.localeCompare(b.ts));
    if (!turns.length) continue;
    const asks = turns.slice(0, 3).map((t) => `"${cutWords(oneLine(t.text), 18)}"`).join("; ");
    out.push({ source: "claude-code", text: `${day(turns[0]!.ts)} AI coding session${title ? ` "${title}"` : ""}, ${turns.length} messages. You asked: ${asks}`, records: rs });
  }

  // Granola: one extract per meeting.
  for (const [, rs] of groupBy(bySource.get("granola") ?? [], (r) => r.thread ?? r.id)) {
    const title = rs.find((r) => r.kind === "meeting-title")?.title ?? rs[0]!.title ?? "meeting";
    const notes = rs.filter((r) => r.kind !== "meeting-title").map((r) => oneLine(r.text)).join(" ");
    out.push({ source: "granola", text: `${day(rs[0]!.ts)} meeting "${title}"${notes ? `: ${notes}` : ""}`, records: rs });
  }

  // Chrome: one extract per host across the window, for hosts seen on 2+ days or with many pages.
  const hosts = groupBy(bySource.get("chrome") ?? [], (r) => r.title ?? r.id.split(":")[1]!);
  const ranked = [...hosts.entries()]
    .map(([h, rs]) => ({ h, rs, days: new Set(rs.map((r) => day(r.ts))).size }))
    .filter((x) => x.days >= 2)
    .sort((a, b) => b.days - a.days)
    .slice(0, 40);
  for (const { h, rs, days } of ranked) {
    const titles = [...new Set(rs.flatMap((r) => (r.text.split(": ")[1] ?? "").split(" | ").filter(Boolean)))].slice(0, 6);
    out.push({ source: "chrome", text: `Visited ${h} on ${days} days${titles.length ? `. Pages: ${titles.join("; ")}` : ""}`, records: rs });
  }

  // Calendar: one extract per day of event titles. Availability blocks stay out of the packet.
  for (const [d, rs] of groupBy((bySource.get("gcal") ?? []).filter((r) => r.kind === "event"), (r) => day(r.ts))) {
    out.push({ source: "gcal", text: `${d} calendar: ${rs.map((r) => r.title).join("; ")}`, records: rs });
  }

  // Folders: one extract per document. The title comes from the document, never its file name.
  for (const r of bySource.get("folders") ?? []) {
    const body = r.text.split("\n").map((l) => l.trim()).filter(Boolean);
    // Drop the line the title came from, so the opening lines add something.
    const first = body[0]?.replace(/^#{1,6}\s+/, "").replace(/^[*_`>\s-]+|[*_`\s]+$/g, "");
    const rest = first && r.title?.startsWith(first.split(/\s+/).slice(0, 12).join(" ")) ? body.slice(1) : body;
    const opening = cutWords(oneLine(rest.join(" ")), DOC_OPENING_WORDS);
    out.push({ source: "folders", text: `${day(r.ts)} document "${r.title ?? "Untitled"}", ${words(r.text)} words${r.kind === "pinned-document" ? ", from a pinned folder" : ""}${opening ? `: ${opening}` : ""}`, records: [r] });
  }

  // Posts and own messages: one extract each.
  for (const src of ["x", "reddit", "linkedin", "gmail", "whatsapp", "slack"])
    for (const r of bySource.get(src) ?? [])
      out.push({ source: src, text: `${day(r.ts)} ${src === "gmail" || src === "whatsapp" || src === "slack" ? "you wrote" : "you posted"}${r.title && src !== "gmail" ? ` "${r.title}"` : ""}: ${oneLine(r.text)}`, records: [r] });

  return out;
}

/** How many `claude -p` condense calls run at once. */
export const CONDENSE_CONCURRENCY = 4;

export async function buildExtracts(store: Store, harvestId: string, opts: { llm?: Llm; progress?: (line: string) => void } = {}): Promise<Extract[]> {
  const ds = drafts(store.recordsForHarvest(harvestId));
  const texts = ds.map((d) => redact(d.text));
  const long = texts.map((t, i) => (words(t) > LONG_WORDS ? i : -1)).filter((i) => i >= 0);
  const say = opts.progress ?? (() => {});
  if (long.length) {
    if (opts.llm) {
      say(`Condensing ${long.length} long extracts (of ${ds.length}) with your LLM, ${CONDENSE_CONCURRENCY} at a time...`);
      const t0 = Date.now();
      let done = 0, next = 0;
      const worker = async () => {
        while (next < long.length) {
          const i = long[next++]!;
          texts[i] = redact(await condense(opts.llm!, ds[i]!.source, texts[i]!).catch(() => cutWords(texts[i]!, LONG_WORDS)));
          done++;
          if (done === long.length || done % 5 === 0) say(`  condensed ${done}/${long.length} (${Math.round((Date.now() - t0) / 1000)}s)`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONDENSE_CONCURRENCY, long.length) }, worker));
    } else {
      for (const i of long) texts[i] = redact(cutWords(texts[i]!, LONG_WORDS));
    }
  }
  const out: Extract[] = [];
  let n = 0;
  ds.forEach((d, i) => {
    let text = texts[i]!;
    const flagged = text.startsWith("[sensitive]");
    text = text.replace(/^\[sensitive\]\s*/, "");
    const sensitive = [...new Set([...sensitiveTopics(d.records.map((r) => r.text).join(" ") + " " + text, text), ...(flagged ? ["flagged"] : [])])];
    out.push({
      id: `x${++n}`, harvestId, source: d.source, text, words: words(text), sensitive,
      recordKeys: d.records.map(key), included: sensitive.length === 0,
    });
  });
  saveExtracts(store, harvestId, out);
  return out;
}

async function condense(llm: Llm, source: string, text: string): Promise<string> {
  const reply = await llm.complete(`${mapPrompt()}\n\nSource: ${source}\n\n${text}`);
  const lines = reply.split("\n").map((l) => l.replace(/^-\s*/, "").trim()).filter(Boolean);
  return lines.join(" ");
}

export function saveExtracts(store: Store, harvestId: string, xs: Extract[]) {
  store.db.query("DELETE FROM extracts WHERE harvest_id = ?").run(harvestId);
  const st = store.db.prepare("INSERT INTO extracts (id,harvest_id,source,text,words,sensitive,record_keys,included) VALUES (?,?,?,?,?,?,?,?)");
  store.db.transaction(() => {
    for (const x of xs) st.run(`${harvestId}/${x.id}`, harvestId, x.source, x.text, x.words, JSON.stringify(x.sensitive), JSON.stringify(x.recordKeys), x.included ? 1 : 0);
  })();
}

export function loadExtracts(store: Store, harvestId: string): Extract[] {
  return (store.db.query("SELECT * FROM extracts WHERE harvest_id = ? ORDER BY rowid").all(harvestId) as any[]).map((r) => ({
    id: String(r.id).split("/")[1]!, harvestId, source: r.source, text: r.text, words: r.words,
    sensitive: JSON.parse(r.sensitive ?? "[]"), recordKeys: JSON.parse(r.record_keys), included: !!r.included,
  }));
}

export function setIncluded(store: Store, harvestId: string, ids: string[], included: boolean) {
  const st = store.db.prepare("UPDATE extracts SET included = ? WHERE id = ?");
  for (const id of ids) st.run(included ? 1 : 0, `${harvestId}/${id}`);
}
