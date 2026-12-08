import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../../src/store.ts";
import type { AmbientRecord } from "../../src/record.ts";

export const R = (o: Partial<AmbientRecord> & { source: string; id: string; text: string }): AmbientRecord =>
  ({ ts: "2026-12-07T10:00:00Z", author: "self", kind: "user-turn", ...o });

export const FIXTURE: AmbientRecord[] = [
  R({ source: "claude-code", id: "u1", thread: "s1", text: "fix the parser in /Users/nate/code/app/parse.ts and email bob@example.com" }),
  R({ source: "claude-code", id: "t1", thread: "s1", kind: "session-title", title: "Parser fixes", text: "Parser fixes" }),
  R({ source: "claude-code", id: "u2", thread: "s2", text: "summarize my notes from the doctor about the MRI results" }),
  R({ source: "claude-code", id: "u3", thread: "s3", text: "session 7f3e2a10-1b2c-4d5e-8f90-123456789abc see https://example.com/x?q=1" }),
  R({ source: "chrome", id: "2026-12-06:example.org", ts: "2026-12-06T12:00:00Z", kind: "host-day", title: "example.org", text: "example.org (3 pages): Docs | Pricing" }),
  R({ source: "chrome", id: "2026-12-07:example.org", kind: "host-day", title: "example.org", text: "example.org (2 pages): Blog" }),
  R({ source: "gmail", id: "m9", author: "other", kind: "message", text: "THEIR PRIVATE WORDS" }),
];

export function fixtureStore(): { store: Store; harvestId: string } {
  const store = new Store(join(mkdtempSync(join(tmpdir(), "x-")), "t.db"));
  store.putRecords(FIXTURE, "h1");
  return { store, harvestId: "h1" };
}
