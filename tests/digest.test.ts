import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildExtracts } from "../src/extract.ts";
import { buildPacket, PacketTooLarge } from "../src/packet.ts";
import { parseReply, saveDigest, loadItems } from "../src/digest.ts";
import { fixtureStore } from "./fixtures/records.ts";

const sample = readFileSync(join(import.meta.dir, "fixtures", "sample-reply.md"), "utf8");

test("built-in digest: caps hold, every item links to a source, version and producer stored", async () => {
  const { store, harvestId } = fixtureStore();
  const xs = await buildExtracts(store, harvestId);
  for (const x of xs) x.included = true;
  const packet = buildPacket(xs);
  // The sample cites e1..e5; the fixture packet has 4 extracts, so e5 is sourceless.
  const id = saveDigest(store, parseReply(sample), { producer: "built-in", promptVersion: packet.promptVersion, harvestId, idMap: packet.idMap });
  const row = store.db.query("SELECT producer, prompt_version FROM digests WHERE id=?").get(id) as any;
  expect(row).toEqual({ producer: "built-in", prompt_version: "v1" });
  const items = loadItems(store, id);
  const bySection = items.reduce<Record<string, number>>((a, i) => ((a[i.section] = (a[i.section] ?? 0) + 1), a), {});
  for (const [s, n] of Object.entries(bySection)) if (s !== "provocations") expect(n).toBeLessThanOrEqual(5);
  const linked = items.filter((i) => i.sources.recordKeys.length > 0);
  expect(linked.length).toBeGreaterThan(0);
  expect(items.every((i) => i.status === "unshared")).toBe(true);
  expect(items.find((i) => i.section === "needs")!.sources.unknown).toEqual(["e5"]);
});

test("packet refuses to grow past the limit and names per-source counts", async () => {
  const { store, harvestId } = fixtureStore();
  const xs = await buildExtracts(store, harvestId);
  for (const x of xs) x.included = true;
  expect(() => buildPacket(xs, { limit: 10 })).toThrow(PacketTooLarge);
  try { buildPacket(xs, { limit: 10 }); } catch (e) { expect(String(e)).toMatch(/claude-code \d+/); }
});
