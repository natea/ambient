import type { Store } from "./store.ts";
import { parseReply, saveDigest, loadItems, type StoredItem } from "./digest.ts";
import { latestPacket } from "./handoff.ts";

export interface ImportResult { digestId: string; items: StoredItem[]; producer: string; promptVersion: string }

/** Check an assistant's reply against the schema, link it to the packet it answers, and store it unshared. */
export function importReply(store: Store, reply: string, opts: { packetId?: string; assistant?: string; manual?: boolean } = {}): ImportResult {
  if (opts.manual) {
    // No packet: items cite the assistant's own evidence lines, which stay with the digest body.
    const body = parseReply(reply);
    const producer = opts.assistant ?? "unnamed";
    const digestId = saveDigest(store, body, { producer: `${producer} (manual)`, promptVersion: body.prompt_version });
    return { digestId, items: loadItems(store, digestId), producer: `${producer} (manual)`, promptVersion: body.prompt_version };
  }
  const p = opts.packetId
    ? (store.db.query("SELECT id, harvest_id, prompt_version, assistant, id_map FROM packets WHERE id=?").get(opts.packetId) as any)
    : latestPacket(store);
  if (!p) throw new Error("No handoff packet found. Run `ambient handoff` first.");
  const body = parseReply(reply); // throws InvalidDigest with every problem listed
  if (body.prompt_version !== p.prompt_version)
    throw new Error(`The reply uses prompt ${body.prompt_version}, but the packet used ${p.prompt_version}.`);
  const producer = opts.assistant ?? p.assistant ?? "unnamed";
  const digestId = saveDigest(store, body, {
    producer, promptVersion: p.prompt_version, harvestId: p.harvest_id, packetId: p.id, idMap: JSON.parse(p.id_map),
  });
  return { digestId, items: loadItems(store, digestId), producer, promptVersion: p.prompt_version };
}
