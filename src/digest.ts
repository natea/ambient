// Storing a digest (from any producer) and linking its items back to local records.

import type { Store } from "./store.ts";
import { type DigestBody, SECTIONS, validateDigest, extractJson } from "./schema.ts";
import { sensitiveTopics } from "./scrub.ts";
import { loadExtracts } from "./extract.ts";

export interface StoredItem {
  id: string;
  digestId: string;
  section: string;
  text: string;
  /** Local record keys ("source:id") behind the item; empty when sourceless. */
  sources: { packetIds: string[]; recordKeys: string[]; unknown: string[] };
  sensitive: string[];
  status: string;
}

export interface SaveOpts {
  producer: string;
  promptVersion: string;
  harvestId?: string;
  packetId?: string;
  idMap?: Record<string, string>;
}

export function saveDigest(store: Store, body: DigestBody, o: SaveOpts): string {
  const id = `d-${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 6)}`;
  const extractKeys = new Map<string, string[]>();
  if (o.harvestId) for (const x of loadExtracts(store, o.harvestId)) extractKeys.set(x.id, x.recordKeys);

  // Manual path: the assistant's own evidence lines stand in for local records.
  const evidence = new Set((body.evidence ?? []).map((e) => e.id));
  const link = (pids: string[]) => {
    const recordKeys: string[] = [], unknown: string[] = [];
    for (const p of pids) {
      if (!o.idMap && evidence.has(p)) { recordKeys.push(`evidence:${p}`); continue; }
      const xid = o.idMap?.[p];
      if (!xid || !extractKeys.has(xid)) unknown.push(p);
      else recordKeys.push(...extractKeys.get(xid)!);
    }
    return { packetIds: pids, recordKeys: [...new Set(recordKeys)], unknown };
  };

  store.db.transaction(() => {
    store.db.query("INSERT INTO digests (id,created_at,harvest_id,packet_id,producer,prompt_version,body) VALUES (?,?,?,?,?,?,?)")
      .run(id, new Date().toISOString(), o.harvestId ?? null, o.packetId ?? null, o.producer, o.promptVersion, JSON.stringify(body));
    const ins = store.db.prepare("INSERT INTO items (id,digest_id,section,text,original_text,sources,sensitive) VALUES (?,?,?,?,?,?,?)");
    for (const s of SECTIONS)
      body.sections[s].forEach((it, i) => {
        const sens = [...new Set([...sensitiveTopics(it.text), ...(it.sensitive ? ["marked by producer"] : [])])];
        ins.run(`${id}/${s}.${i + 1}`, id, s, it.text, it.text, JSON.stringify(link(it.sources)), JSON.stringify(sens));
      });
    body.provocations.forEach((p, i) => {
      ins.run(`${id}/provocations.${i + 1}`, id, "provocations", p.text, p.text,
        JSON.stringify({ ...link(p.sources), ties_to: p.ties_to, kind: p.kind }), JSON.stringify(sensitiveTopics(p.text)));
    });
  })();
  return id;
}

export function loadItems(store: Store, digestId: string): StoredItem[] {
  return (store.db.query("SELECT * FROM items WHERE digest_id = ? ORDER BY rowid").all(digestId) as any[]).map((r) => ({
    id: r.id, digestId: r.digest_id, section: r.section, text: r.text,
    sources: JSON.parse(r.sources), sensitive: JSON.parse(r.sensitive ?? "[]"), status: r.status,
  }));
}

export function latestDigest(store: Store): { id: string; producer: string; prompt_version: string } | undefined {
  return store.db.query("SELECT id, producer, prompt_version FROM digests ORDER BY created_at DESC LIMIT 1").get() as any;
}

export class InvalidDigest extends Error {
  constructor(public errors: string[]) { super(`The reply doesn't match the digest schema:\n  - ${errors.join("\n  - ")}`); }
}

/** Parse a reply (chatty text with a fenced JSON block, or bare JSON) and check it. */
export function parseReply(reply: string): DigestBody {
  const r = validateDigest(extractJson(reply));
  if (!r.ok) throw new InvalidDigest(r.errors);
  return r.digest;
}
