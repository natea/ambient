// Per-item review (share-review spec). Everything starts unshared; only approved items can be shared.

import type { Store } from "./store.ts";
import type { StoredItem } from "./digest.ts";
import { loadItems } from "./digest.ts";

export type Status = "unshared" | "approved" | "dropped" | "shared" | "withdrawn";

export class NeedsConfirmation extends Error {}
export class Sourceless extends Error {}

function get(store: Store, id: string): StoredItem & { sensitive_confirmed: number } {
  const r = store.db.query("SELECT * FROM items WHERE id = ?").get(id) as any;
  if (!r) throw new Error(`no item ${id}`);
  return { id: r.id, digestId: r.digest_id, section: r.section, text: r.text, sources: JSON.parse(r.sources),
    sensitive: JSON.parse(r.sensitive ?? "[]"), status: r.status, sensitive_confirmed: r.sensitive_confirmed };
}

/**
 * Approve an item. Sensitive items need confirmSensitive (the second confirmation).
 * Items with no source need acknowledgeSourceless, so the person has seen that before approving.
 */
export function approve(store: Store, id: string, o: { confirmSensitive?: boolean; acknowledgeSourceless?: boolean } = {}) {
  const it = get(store, id);
  if (it.sources.recordKeys.length === 0 && !o.acknowledgeSourceless)
    throw new Sourceless(`${id} has no source in your data (it cites ${it.sources.unknown.join(", ") || "nothing"}); approve it anyway only if you know where it came from`);
  if (it.sensitive.length && !o.confirmSensitive)
    throw new NeedsConfirmation(`${id} is flagged sensitive (${it.sensitive.join(", ")}); confirm once more to approve it`);
  store.db.query("UPDATE items SET status='approved', sensitive_confirmed=? WHERE id=?").run(it.sensitive.length ? 1 : 0, id);
}

export function drop(store: Store, id: string) {
  store.db.query("UPDATE items SET status='dropped' WHERE id=? AND status IN ('unshared','approved')").run(id);
}

/** Edit replaces the text that would be shared; the original stays local. Editing resets approval. */
export function edit(store: Store, id: string, text: string) {
  if (!text.trim()) throw new Error("edited text is empty");
  store.db.query("UPDATE items SET text=?, status=CASE WHEN status='approved' THEN 'unshared' ELSE status END, sensitive_confirmed=0 WHERE id=?").run(text.trim(), id);
}

/** A free-text item of the person's own. It has no source records, by design. */
export function addOwn(store: Store, digestId: string, section: string, text: string): string {
  const n = (store.db.query("SELECT count(*) n FROM items WHERE digest_id=? AND id LIKE ?").get(digestId, `${digestId}/own.%`) as any).n;
  const id = `${digestId}/own.${n + 1}`;
  store.db.query("INSERT INTO items (id,digest_id,section,text,original_text,sources,sensitive) VALUES (?,?,?,?,?,?,?)")
    .run(id, digestId, section, text, text, JSON.stringify({ packetIds: [], recordKeys: ["own:typed"], unknown: [] }), "[]");
  return id;
}

export function sourcePreview(store: Store, it: StoredItem, max = 4): string[] {
  let evidence: Map<string, string> | undefined;
  return it.sources.recordKeys.slice(0, max).map((k) => {
    if (k === "own:typed") return "you typed this item";
    if (k.startsWith("evidence:")) {
      evidence ??= new Map(((JSON.parse((store.db.query("SELECT body FROM digests WHERE id=?").get(it.digestId) as any)?.body ?? "{}").evidence ?? []) as any[]).map((e) => [e.id, e.text]));
      return `assistant's evidence ${k.slice(9)}: ${evidence.get(k.slice(9)) ?? "(missing)"}`;
    }
    const i = k.indexOf(":");
    const r = store.getRecord(k.slice(0, i), k.slice(i + 1));
    return r ? `${r.source} ${r.ts.slice(0, 10)} ${r.kind}: ${(r.title ?? r.text).replace(/\s+/g, " ").slice(0, 90)}` : k;
  });
}

export { loadItems };
