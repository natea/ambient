import { test, expect } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/store.ts";
import { harvest, formatReport, missingSources } from "../src/harvest.ts";
import type { Adapter } from "../src/adapters/types.ts";

const win = { since: new Date("2026-12-06T00:00:00Z"), until: new Date("2026-12-20T23:59:59Z") };
const store = () => new Store(join(mkdtempSync(join(tmpdir(), "h-")), "t.db"));

const ok: Adapter = {
  source: "claude-code", label: "ok", defaultEnabled: true,
  available: async () => ({ ok: true }),
  collect: async () => [
    { source: "claude-code", id: "1", ts: "2026-12-10T00:00:00Z", author: "self", kind: "user-turn", text: "in", thread: "s1" },
    { source: "claude-code", id: "2", ts: "2026-11-01T00:00:00Z", author: "self", kind: "user-turn", text: "out", thread: "s2" },
  ],
};
const broken: Adapter = { source: "linkedin", label: "broken", defaultEnabled: true, available: async () => ({ ok: true }), collect: async () => { throw new Error("HTTP 500 from provider"); } };
const missing: Adapter = { source: "whatsapp", label: "missing", defaultEnabled: true, available: async () => ({ ok: false, missing: "wacli is not installed" }), collect: async () => [] };
const off: Adapter = { source: "gmail", label: "off", defaultEnabled: false, available: async () => ({ ok: true }), collect: async () => { throw new Error("should not run"); } };

test("a failing source does not stop the harvest and is reported", async () => {
  const st = store();
  const r = await harvest(st, win, { "claude-code": { enabled: true }, linkedin: { enabled: true }, whatsapp: { enabled: true }, gmail: { enabled: false } }, [ok, broken, missing, off]);
  expect(r.sources.map((s) => [s.source, s.status])).toEqual([
    ["claude-code", "ok"], ["linkedin", "failed"], ["whatsapp", "unavailable"], ["gmail", "off"],
  ]);
  expect(r.sources[0]).toMatchObject({ records: 1, sessions: 1 });
  expect(missingSources(r)).toEqual(["linkedin", "whatsapp"]);
  const text = formatReport(r);
  expect(text).toContain("FAILED: HTTP 500");
  expect(text).toContain("UNAVAILABLE: wacli is not installed");
  expect(text).toContain("1 records, 1 sessions");
});

test("only connected sources are read and out-of-window records never reach the store", async () => {
  const st = store();
  const r = await harvest(st, win, { "claude-code": { enabled: true } }, [ok, off]);
  expect(st.recordsForHarvest(r.id).map((x) => x.text)).toEqual(["in"]);
});
