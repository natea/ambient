import { test, expect, beforeEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/store.ts";
import type { AmbientRecord } from "../src/record.ts";

let store: Store;
beforeEach(() => {
  store = new Store(join(mkdtempSync(join(tmpdir(), "ambient-")), "t.db"));
});

test("round-trips a record including author", () => {
  const rec: AmbientRecord = {
    source: "gmail", id: "m1", ts: "2026-12-07T10:00:00Z", author: "other",
    kind: "message", title: "Re: plan", text: "hello", thread: "t1",
  };
  store.putRecords([rec]);
  expect(store.getRecord("gmail", "m1")).toEqual(rec);
});

test("rejects an author outside self/other", () => {
  expect(() =>
    store.putRecords([{ source: "x", id: "1", ts: "2026-12-07", author: "bot" as any, kind: "k", text: "t" }]),
  ).toThrow();
});
