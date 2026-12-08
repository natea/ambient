import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildExtracts } from "../src/extract.ts";
import { buildPacket, recordHandoff } from "../src/handoff.ts";
import { importReply } from "../src/importer.ts";
import { approve, drop, edit, addOwn, NeedsConfirmation, Sourceless } from "../src/review.ts";
import { fileSink, shareApproved, withdraw, rowId } from "../src/share.ts";
import { fixtureStore } from "./fixtures/records.ts";

const sample = readFileSync(join(import.meta.dir, "fixtures", "sample-reply.md"), "utf8");

async function setup() {
  const { store, harvestId } = fixtureStore();
  const xs = (await buildExtracts(store, harvestId)).map((x) => ({ ...x, included: true }));
  recordHandoff(store, harvestId, buildPacket(xs), "Claude", "clipboard");
  const r = importReply(store, sample);
  const sink = fileSink(join(mkdtempSync(join(tmpdir(), "s-")), "rows.json"));
  return { store, r, sink };
}

test("an unreviewed digest shares nothing", async () => {
  const { store, sink } = await setup();
  const { shared } = await shareApproved(store, sink, "Nate");
  expect(shared).toEqual([]);
  expect(await sink.list()).toEqual([]);
});

test("edited text replaces the original in what is shared; the original stays local", async () => {
  const { store, r, sink } = await setup();
  const it = r.items.find((i) => i.section === "projects")!;
  edit(store, it.id, "You're building a local digest tool.");
  approve(store, it.id);
  const { shared } = await shareApproved(store, sink, "Nate");
  expect(shared.map((s) => s.text)).toEqual(["You're building a local digest tool."]);
  const row = store.db.query("SELECT original_text FROM items WHERE id=?").get(it.id) as any;
  expect(row.original_text).toContain("turns your own week");
});

test("sensitive items need a second confirmation", async () => {
  const { store, r } = await setup();
  const it = r.items.find((i) => i.section === "offers")!;
  edit(store, it.id, "You could help a friend prepare for a doctor visit.");
  store.db.query("UPDATE items SET sensitive='[\"health\"]' WHERE id=?").run(it.id);
  expect(() => approve(store, it.id)).toThrow(NeedsConfirmation);
  approve(store, it.id, { confirmSensitive: true });
});

test("sourceless items can't be approved without acknowledging it", async () => {
  const { store, r } = await setup();
  const need = r.items.find((i) => i.section === "needs")!; // cites e5, not in the fixture packet
  expect(() => approve(store, need.id)).toThrow(Sourceless);
  approve(store, need.id, { acknowledgeSourceless: true });
});

test("the share scrub blocks an email and asks for an edit", async () => {
  const { store, r, sink } = await setup();
  const it = r.items.find((i) => i.section === "interests")!;
  edit(store, it.id, "Reach me at nate@example.com about community discovery.");
  approve(store, it.id);
  const { shared, blocked } = await shareApproved(store, sink, "Nate");
  expect(shared).toEqual([]);
  expect(blocked[0]!.reason).toContain("email address");
});

test("the log holds the exact shared text, and withdraw removes the row", async () => {
  const { store, r, sink } = await setup();
  const it = r.items.find((i) => i.section === "projects")!;
  approve(store, it.id);
  const { shared } = await shareApproved(store, sink, "Nate");
  const log = store.db.query("SELECT text FROM log WHERE kind='share'").get() as any;
  expect(log.text).toBe(shared[0]!.text);
  expect(shared[0]!.id).toBe(rowId(it.id, "Nate"));
  expect(JSON.stringify(shared)).not.toContain(it.id); // local ids don't leave
  await withdraw(store, sink, "Nate", it.id);
  expect(await sink.list()).toEqual([]);
  expect((store.db.query("SELECT status FROM items WHERE id=?").get(it.id) as any).status).toBe("withdrawn");
});

test("dropped items never share; own typed items can", async () => {
  const { store, r, sink } = await setup();
  drop(store, r.items[0]!.id);
  const own = addOwn(store, r.digestId, "offers", "You can lend a projector for the clubhouse.");
  approve(store, own);
  const { shared } = await shareApproved(store, sink, "Nate");
  expect(shared.map((s) => s.text)).toEqual(["You can lend a projector for the clubhouse."]);
});

test("pilot page sink writes, lists and deletes rows in the items collection", async () => {
  const { oaSink } = await import("../src/share.ts");
  const docs = new Map<string, any>();
  const calls: string[] = [];
  const fake = async () => ({
    call: async (tool: string, a: any) => {
      calls.push(tool);
      expect(a.id).toBe("PAGE");
      expect(a.collection).toBe("items");
      if (tool === "artifact_data_set") docs.set(a.docId, a.data);
      if (tool === "artifact_data_delete") docs.delete(a.docId);
      if (tool === "artifact_data_list") return { items: [...docs].map(([id, data]) => ({ id, data })) };
      return {};
    },
    close: async () => {},
  });
  const sink = oaSink("PAGE", fake as any);
  const row = { id: "rabc", participant: "Nate", section: "offers", text: "x", prompt_version: "v1", producer: "Claude", shared_at: "2026-12-08T00:00:00Z" };
  await sink.put([row]);
  expect(docs.get("rabc")).toEqual({ participant: "Nate", section: "offers", text: "x", prompt_version: "v1", producer: "Claude", shared_at: "2026-12-08T00:00:00Z" });
  expect(await sink.list()).toEqual([row]);
  await sink.remove("rabc");
  expect(await sink.list()).toEqual([]);
});
