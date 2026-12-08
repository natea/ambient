// Handoff review and packet logging (assistant-handoff and share-review specs).

import type { Store } from "./store.ts";
import { type Extract, setIncluded } from "./extract.ts";
import { buildPacket, type Packet } from "./packet.ts";

export interface ReviewChanges {
  dropSources?: string[];
  drop?: string[];
  /** Turn on extracts that start excluded (sensitive). */
  include?: string[];
}

/** Apply review choices to the stored extracts and return the updated list. */
export function applyReview(store: Store, harvestId: string, xs: Extract[], c: ReviewChanges): Extract[] {
  const dropSet = new Set([...(c.drop ?? []), ...xs.filter((x) => c.dropSources?.includes(x.source)).map((x) => x.id)]);
  const incSet = new Set(c.include ?? []);
  const next = xs.map((x) => ({ ...x, included: dropSet.has(x.id) ? false : incSet.has(x.id) ? true : x.included }));
  setIncluded(store, harvestId, [...dropSet], false);
  setIncluded(store, harvestId, [...incSet].filter((id) => !dropSet.has(id)), true);
  return next;
}

export function groupSummary(xs: Extract[]): { source: string; included: number; excluded: number; words: number; sensitiveExcluded: number }[] {
  const m = new Map<string, { source: string; included: number; excluded: number; words: number; sensitiveExcluded: number }>();
  for (const x of xs) {
    const g = m.get(x.source) ?? { source: x.source, included: 0, excluded: 0, words: 0, sensitiveExcluded: 0 };
    if (x.included) { g.included++; g.words += x.words; } else { g.excluded++; if (x.sensitive.length) g.sensitiveExcluded++; }
    m.set(x.source, g);
  }
  return [...m.values()];
}

/** Save the packet and log the exact text before it leaves the device. */
export function recordHandoff(store: Store, harvestId: string, packet: Packet, assistant: string, destination: string): string {
  const id = `p-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  store.db.query("INSERT INTO packets (id,created_at,harvest_id,prompt_version,assistant,text,id_map) VALUES (?,?,?,?,?,?,?)")
    .run(id, new Date().toISOString(), harvestId, packet.promptVersion, assistant, packet.text, JSON.stringify(packet.idMap));
  store.log({ kind: "handoff", destination: `${assistant} via ${destination}`, promptVersion: packet.promptVersion, ref: id, text: packet.text });
  return id;
}

export function latestPacket(store: Store): { id: string; harvest_id: string; prompt_version: string; assistant: string; id_map: string } | undefined {
  return store.db.query("SELECT id, harvest_id, prompt_version, assistant, id_map FROM packets ORDER BY created_at DESC LIMIT 1").get() as any;
}

export { buildPacket };
