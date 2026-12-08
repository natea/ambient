import { test, expect } from "bun:test";
import { eventRecords, halfDayBlocks, blockRecords, readOnlyScopes } from "../src/adapters/gcal.ts";
import { gogArgs, ReadOnlyViolation } from "../src/exec.ts";

test("events keep titles and times only", () => {
  const rs = eventRecords({ events: [{
    id: "e1", summary: "Fractal planning", start: { dateTime: "2026-12-09T15:00:00-05:00" },
    attendees: [{ email: "someone@example.com" }], location: "123 Main St", description: "secret agenda",
  }] });
  expect(rs).toHaveLength(1);
  const s = JSON.stringify(rs);
  expect(s).toContain("Fractal planning");
  for (const leak of ["someone@example.com", "123 Main", "secret agenda"]) expect(s).not.toContain(leak);
});

test("availability is half-day blocks with no event details", () => {
  const win = { since: new Date(2026, 11, 8), until: new Date(2026, 11, 8, 23) };
  const busy = [{ start: new Date(2026, 11, 8, 14).toISOString(), end: new Date(2026, 11, 8, 16).toISOString() }];
  const blocks = halfDayBlocks(busy, win);
  expect(blocks).toEqual([
    { date: "2026-12-08", half: "morning", busy: false },
    { date: "2026-12-08", half: "afternoon", busy: true },
  ]);
  const recs = blockRecords(blocks);
  expect(recs.map((r) => r.text)).toEqual(["free Tue 2026-12-08 morning", "busy Tue 2026-12-08 afternoon"]);
});

test("a 30 minute meeting does not make a half day busy", () => {
  const win = { since: new Date(2026, 11, 8), until: new Date(2026, 11, 8, 23) };
  const busy = [{ start: new Date(2026, 11, 8, 9).toISOString(), end: new Date(2026, 11, 8, 9, 30).toISOString() }];
  expect(halfDayBlocks(busy, win)[0]!.busy).toBe(false);
});

test("gog runs read-only: send guard, exact allow-list, and create is refused", () => {
  const a = gogArgs("calendar.events", ["--from", "2026-12-01"]);
  expect(a).toContain("--gmail-no-send");
  expect(a.find((x) => x.startsWith("--enable-commands-exact="))).toBe(
    "--enable-commands-exact=gmail.messages.search,gmail.get,calendar.events,calendar.freebusy");
  expect(() => gogArgs("calendar.create", [])).toThrow(ReadOnlyViolation);
  expect(() => gogArgs("gmail.send", [])).toThrow(ReadOnlyViolation);
});

test("a sign-in with write scopes is not read-only", () => {
  expect(readOnlyScopes(["https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/gmail.readonly"]).ok).toBe(true);
  expect(readOnlyScopes(["https://www.googleapis.com/auth/calendar", "https://www.googleapis.com/auth/gmail.compose"]).ok).toBe(false);
});
