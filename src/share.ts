// Sharing approved items to the pilot's shared space, with a scrub that blocks, a log of
// the exact text that left the device, and withdrawal.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Store } from "./store.ts";
import { findLeaks, type Leak } from "./scrub.ts";

export interface SharedRow {
  /** Opaque row id: a hash, so no local record or item id leaves the device. */
  id: string;
  participant: string;
  section: string;
  text: string;
  prompt_version: string;
  producer: string;
  shared_at: string;
}

/** Where shared rows go. The pilot page's data store is one sink; a file is another. */
export interface Sink {
  name: string;
  put(rows: SharedRow[]): Promise<void>;
  remove(id: string): Promise<void>;
  list(): Promise<SharedRow[]>;
}

/** A JSON file, e.g. in a folder the participants share. Also the test sink. */
export function fileSink(path: string): Sink {
  const read = (): SharedRow[] => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : []);
  const write = (rows: SharedRow[]) => writeFileSync(path, JSON.stringify(rows, null, 2) + "\n");
  return {
    name: `file ${path}`,
    async put(rows) { const cur = read().filter((r) => !rows.some((n) => n.id === r.id)); write([...cur, ...rows]); },
    async remove(id) { write(read().filter((r) => r.id !== id)); },
    async list() { return read(); },
  };
}

/** The pilot page's data store on Open Artifacts: one document per row in the "items" collection. */
export function oaSink(artifactId: string, client = async () => (await import("./oa.ts")).oaClient()): Sink {
  const COLLECTION = "items";
  const withOa = async <T>(f: (call: import("./oa.ts").OaCall) => Promise<T>): Promise<T> => {
    const oa = await client();
    try { return await f(oa.call); } finally { await oa.close(); }
  };
  return {
    name: `the pilot page (${artifactId})`,
    put: (rows) => withOa(async (call) => {
      for (const r of rows) {
        const { id, ...data } = r;
        await call("artifact_data_set", { id: artifactId, collection: COLLECTION, docId: id, data, activity: "Sharing approved pilot items" });
      }
    }),
    remove: (id) => withOa(async (call) => { await call("artifact_data_delete", { id: artifactId, collection: COLLECTION, docId: id, activity: "Withdrawing a pilot item" }); }),
    list: () => withOa(async (call) => {
      const out: SharedRow[] = [];
      let cursor: string | undefined;
      do {
        const page = await call("artifact_data_list", { id: artifactId, collection: COLLECTION, limit: 500, ...(cursor ? { cursor } : {}) });
        for (const d of page.items ?? page.documents ?? []) out.push({ id: d.id ?? d.docId, ...(d.data ?? {}) });
        cursor = page.cursor ?? page.nextCursor ?? undefined;
      } while (cursor);
      return out;
    }),
  };
}

export const rowId = (itemId: string, participant: string) =>
  "r" + createHash("sha256").update(`${participant}\n${itemId}`).digest("hex").slice(0, 16);

export interface Blocked { itemId: string; reason: string; leaks?: Leak[] }

/** Share every approved item that passes the scrub. Blocked items stay approved, unshared. */
export async function shareApproved(store: Store, sink: Sink, participant: string): Promise<{ shared: SharedRow[]; blocked: Blocked[] }> {
  const items = store.db.query(`
    SELECT i.id, i.section, i.text, i.sensitive, i.sensitive_confirmed, d.prompt_version, d.producer
    FROM items i JOIN digests d ON d.id = i.digest_id WHERE i.status = 'approved' ORDER BY i.rowid`).all() as any[];
  const shared: SharedRow[] = [], blocked: Blocked[] = [];
  for (const it of items) {
    const leaks = findLeaks(it.text);
    if (leaks.length) { blocked.push({ itemId: it.id, reason: `contains ${[...new Set(leaks.map((l) => l.kind))].join(", ")}; edit it first`, leaks }); continue; }
    if (JSON.parse(it.sensitive ?? "[]").length && !it.sensitive_confirmed) { blocked.push({ itemId: it.id, reason: "sensitive and not confirmed" }); continue; }
    shared.push({ id: rowId(it.id, participant), participant, section: it.section, text: it.text,
      prompt_version: it.prompt_version, producer: it.producer, shared_at: new Date().toISOString() });
  }
  if (shared.length) {
    await sink.put(shared);
    const byRow = new Map(shared.map((r) => [r.id, r]));
    for (const it of items) {
      const r = byRow.get(rowId(it.id, participant));
      if (!r) continue;
      store.db.query("UPDATE items SET status='shared' WHERE id=?").run(it.id);
      store.log({ kind: "share", destination: sink.name, promptVersion: r.prompt_version, ref: `${it.id} -> ${r.id}`, text: r.text });
    }
  }
  return { shared, blocked };
}

/** Withdraw by local item id or by row id: removes it from the shared space and marks it withdrawn. */
export async function withdraw(store: Store, sink: Sink, participant: string, id: string): Promise<string> {
  const item = (store.db.query("SELECT id FROM items WHERE id=? AND status='shared'").get(id) as any)
    ?? (store.db.query("SELECT id FROM items WHERE status='shared'").all() as any[]).find((r) => rowId(r.id, participant) === id);
  if (!item) throw new Error(`no shared item ${id}`);
  const rid = rowId(item.id, participant);
  await sink.remove(rid);
  store.db.query("UPDATE items SET status='withdrawn' WHERE id=?").run(item.id);
  store.log({ kind: "withdraw", destination: sink.name, ref: `${item.id} -> ${rid}`, text: "" });
  return rid;
}
