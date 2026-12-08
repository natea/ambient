import { test, expect, beforeEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSearch, parseMeetings, collectGranola, type GranolaCall } from "../src/adapters/granola.ts";
import { connectGranola, granolaToken, setGranolaFetch, loadSaved, GranolaSignInNeeded } from "../src/granola-auth.ts";
import { makeWindow } from "../src/window.ts";

const SEARCH = `<pagination has_more="false" total_count="2" />
<upcoming_meetings count="1"><upcoming_meeting id="evt_x" title="Later" meeting_at="2026-12-08T15:00:00-05:00"></upcoming_meeting></upcoming_meetings>
<meetings_data count="2">
<meeting id="not_a" title="Plan &amp; scope" meeting_at="2026-12-07T09:00:00-05:00" created_at="2026-12-07T09:02:00-05:00">
<note_headers>One</note_headers></meeting>
<meeting id="not_old" title="Old" meeting_at="2026-10-01T09:00:00-05:00"></meeting>
</meetings_data>`;
const DETAIL = `<meetings_data count="1">
<meeting id="not_a" title="Plan &amp; scope" meeting_at="2026-12-07T09:00:00-05:00">
<known_participants total="2" omitted="2" />
<private_notes>my own notes</private_notes>
<summary>### Heading
- a point</summary>
<transcript available="true">hint</transcript>
</meeting></meetings_data>`;

test("search parsing skips upcoming meetings and unescapes titles", () => {
  const r = parseSearch(SEARCH);
  expect(r.meetings.map((m) => m.id)).toEqual(["not_a", "not_old"]);
  expect(r.meetings[0]!.title).toBe("Plan & scope");
  expect(r.next).toBeUndefined();
  expect(parseSearch(`<pagination has_more="true" next_cursor="c1" /><meetings_data></meetings_data>`).next).toBe("c1");
});

test("meeting parsing reads own notes and summary; empty notes stay empty", () => {
  const m = parseMeetings(DETAIL).meetings[0]!;
  expect(m.notes).toBe("my own notes");
  expect(m.summary).toContain("- a point");
  expect(parseMeetings(DETAIL.replace("<private_notes>my own notes</private_notes>", '<private_notes status="empty" />')).meetings[0]!.notes).toBe("");
});

test("collect asks only for your own meetings in the window, with read tools only", async () => {
  const calls: [string, any][] = [];
  const call: GranolaCall = async (tool, args) => { calls.push([tool, args]); return tool === "search_meetings" ? SEARCH : DETAIL; };
  const win = makeWindow({ days: 14, now: new Date("2026-12-08T18:00:00Z") });
  const recs = await collectGranola(win, call);
  expect(calls[0]![1].captured_by_me_only).toBe(true);
  expect(calls[1]![1].meeting_ids).toEqual(["not_a"]); // the October meeting is outside the window
  expect(recs.map((r) => r.kind)).toEqual(["meeting-title", "meeting-notes", "meeting-summary"]);
  expect(recs.every((r) => r.author === "self" && r.source === "granola")).toBe(true);
});

test("omitted meetings are fetched again in a later call", async () => {
  const seen: string[][] = [];
  const two = SEARCH.replace('id="not_old" title="Old" meeting_at="2026-10-01', 'id="not_b" title="B" meeting_at="2026-12-06');
  const call: GranolaCall = async (tool, args: any) => {
    if (tool === "search_meetings") return two;
    seen.push(args.meeting_ids);
    return args.meeting_ids.includes("not_b") && args.meeting_ids.length > 1
      ? DETAIL.replace("</meetings_data>", "</meetings_data><omitted_meetings>not_b</omitted_meetings>")
      : DETAIL.replaceAll("not_a", "not_b");
  };
  await collectGranola(makeWindow({ days: 14, now: new Date("2026-12-08T18:00:00Z") }), call);
  expect(seen).toEqual([["not_a", "not_b"], ["not_b"]]);
});

beforeEach(() => { process.env.AMBIENT_HOME = mkdtempSync(join(tmpdir(), "ambient-granola-")); });

test("device sign-in stores tokens and refreshes them when expired", async () => {
  let tokenCalls = 0;
  setGranolaFetch(async (url, init) => {
    const body = Object.fromEntries(new URLSearchParams(String(init?.body ?? "")));
    const json = (j: any, status = 200) => new Response(JSON.stringify(j), { status });
    if (url.endsWith("/register")) return json({ client_id: "cid" }, 201);
    if (url.endsWith("/device_authorization")) return json({ device_code: "dc", user_code: "ABCD", verification_uri_complete: "https://x/device?c=ABCD", expires_in: 60, interval: 0 });
    tokenCalls++;
    if (body.grant_type?.endsWith("device_code")) return tokenCalls === 1 ? json({ error: "authorization_pending" }, 400) : json({ access_token: "a1", refresh_token: "r1", expires_in: 0 });
    if (body.grant_type === "refresh_token" && body.refresh_token === "r1") return json({ access_token: "a2", expires_in: 3600 });
    return json({ error: "invalid_grant" }, 400);
  });
  let shown = "";
  await connectGranola((p) => { shown = p.url; }, 1);
  expect(shown).toBe("https://x/device?c=ABCD");
  expect(loadSaved()!.refresh_token).toBe("r1");
  expect(await granolaToken()).toBe("a2"); // first token had expires_in 0, so it refreshes
  expect(loadSaved()!.refresh_token).toBe("r1"); // kept when the refresh reply omits it
});

test("no sign-in means a clear next step", async () => {
  await expect(granolaToken()).rejects.toBeInstanceOf(GranolaSignInNeeded);
});
