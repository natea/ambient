import { test, expect, beforeEach } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setExecImpl, slackdumpArgs, ReadOnlyViolation } from "../src/exec.ts";
import { collectSlack, parseWorkspaceErrors, parseWorkspaceList, readSearchArchive, setMakeTempDir, slackAvailable, slackText } from "../src/adapters/slack.ts";
import { makeWindow } from "../src/window.ts";

const ME = "UME0001";
const OTHER = "UOTHER01";
const win = makeWindow({ since: "2026-12-01", until: "2026-12-09", now: new Date("2026-12-09T12:00:00Z") });
const ts = (i: number) => String(Date.parse("2026-12-05T10:00:00Z") / 1000 + i);

type Hit = { user: string; text: string; channelId: string; channelName: string; ts: string; mpim?: boolean; around?: string };

/** Writes a search archive with Slackdump's table layout (only the columns the adapter reads). */
function writeArchive(path: string, me: string, hits: Hit[]) {
  const db = new Database(path, { create: true });
  db.run(`CREATE TABLE WORKSPACE (ID INTEGER PRIMARY KEY, TEAM TEXT, USERNAME TEXT, TEAM_ID TEXT, USER_ID TEXT, URL TEXT, DATA BLOB)`);
  db.run(`CREATE TABLE SEARCH_MESSAGE (ID INTEGER PRIMARY KEY, CHANNEL_ID TEXT, CHANNEL_NAME TEXT, TS TEXT, TXT TEXT, DATA BLOB)`);
  db.query("INSERT INTO WORKSPACE (TEAM, USERNAME, TEAM_ID, USER_ID, URL, DATA) VALUES (?,?,?,?,?,?)").run("Team", "nate", "T1", me, "https://team.slack.com/", "{}");
  for (const h of hits) {
    const data = { type: "message", user: h.user, username: h.user === me ? "nate" : "nate", ts: h.ts, text: h.text,
      channel: { id: h.channelId, name: h.channelName, is_mpim: !!h.mpim, is_private: true },
      permalink: `https://team.slack.com/archives/${h.channelId}/p${h.ts.replace(".", "")}`,
      // Context Slack returns around each hit: someone else's words, which must never be read.
      previous: { user: OTHER, text: h.around ?? "their context" } };
    db.query("INSERT INTO SEARCH_MESSAGE (CHANNEL_ID, CHANNEL_NAME, TS, TXT, DATA) VALUES (?,?,?,?,?)")
      .run(h.channelId, h.channelName, h.ts, h.text, Buffer.from(JSON.stringify(data)));
  }
  db.close();
}

function tmp() { return mkdtempSync(join(tmpdir(), "ambient-slack-test-")); }

test("Slack DM: 4 mine and 6 theirs yields my 4, matched by user id not display name", () => {
  const dir = tmp();
  const hits: Hit[] = [
    ...[0, 1, 2, 3].map((i) => ({ user: ME, text: `mine ${i}`, channelId: "D1", channelName: OTHER, ts: ts(i) })),
    // The other person also shows the display name "nate"; only the id decides.
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ user: OTHER, text: `theirs ${i}`, channelId: "D1", channelName: OTHER, ts: ts(10 + i) })),
  ];
  writeArchive(join(dir, "a.sqlite"), ME, hits);
  const recs = readSearchArchive(join(dir, "a.sqlite"), "team");
  expect(recs.map((r) => r.text)).toEqual(["mine 0", "mine 1", "mine 2", "mine 3"]);
  expect(recs.every((r) => r.author === "self" && r.source === "slack")).toBe(true);
  expect(recs[0]!.title).toBe("team DM");
  const all = JSON.stringify(recs);
  expect(all).not.toContain("theirs");
  expect(all).not.toContain("their context");
  expect(all).not.toContain(OTHER.replace("D1", "")); // the DM partner's id is not in title or text
});

test("channel posts keep the channel name; group DMs are labeled without ids", () => {
  const dir = tmp();
  writeArchive(join(dir, "a.sqlite"), ME, [
    { user: ME, text: "hello all", channelId: "C1", channelName: "general", ts: ts(1) },
    { user: ME, text: "hi both", channelId: "G1", channelName: "mpdm-nate--a--b-1", ts: ts(2), mpim: true },
  ]);
  const recs = readSearchArchive(join(dir, "a.sqlite"), "team");
  expect(recs.map((r) => r.title)).toEqual(["team #general", "team group DM"]);
});

test("Slack markup becomes plain text and other people's ids are dropped", () => {
  expect(slackText("thanks <@U123ABC> see <https://x.com|the doc> and <#C1|general> &amp; <https://y.com>"))
    .toBe("thanks @someone see the doc (https://x.com) and #general & https://y.com");
});

test("slackdump runs only search messages (from:me) and workspace list", () => {
  expect(slackdumpArgs("workspace.list", [])).toEqual(["workspace", "list"]);
  expect(slackdumpArgs("workspace.list", ["-a"])).toEqual(["workspace", "list", "-a"]);
  expect(() => slackdumpArgs("workspace.list", ["-cache-dir", "/x"])).toThrow(ReadOnlyViolation);
  expect(slackdumpArgs("search.messages", ["-workspace", "w", "from:me after:2026-12-01"])).toEqual(["search", "messages", "-workspace", "w", "from:me after:2026-12-01"]);
  for (const c of ["workspace.new", "workspace.del", "workspace.select", "export", "dump", "archive", "search.all", "search.files"])
    expect(() => slackdumpArgs(c, [])).toThrow(ReadOnlyViolation);
  expect(() => slackdumpArgs("search.messages", ["-workspace", "w", "budget"])).toThrow(ReadOnlyViolation);
});

test("workspace list output is parsed", () => {
  const out = `Workspaces in "/x/slackdump":\n\n=> jazkarta (file: jazkarta.bin, last modified: 2026-12-09 16:38:35)\n   other (file: other.bin, last modified: 2026-12-01 10:00:00)\n\nCurrent workspace is marked with ' => '.`;
  expect(parseWorkspaceList(out)).toEqual(["jazkarta", "other"]);
});

// Slackdump 4.6.0's `workspace list -a`: an expired sign-in fills the error column.
const LIST_ALL = `Slackdump 4.6.0
C name     filename     modified            team      user  error
- ----     --------     --------            ----      ----  -----
* one      one.bin      2026-12-09 16:38:35 Team One  nate
  two      two.bin      2026-12-01 10:00:00                 authentication error: slack server error: 403 Forbidden
`;

test("workspace list -a: expired sign-ins are found by name", () => {
  expect([...parseWorkspaceErrors(LIST_ALL)]).toEqual([["two", "authentication error: slack server error: 403 Forbidden"]]);
  expect(parseWorkspaceErrors("no table here").size).toBe(0);
});

let calls: string[][] = [];
let lastDir = "";
beforeEach(() => {
  calls = [];
  setMakeTempDir(() => (lastDir = tmp()));
  setExecImpl(async (bin, args) => {
    // Only Slackdump is faked. Any other tool (for example gog, when `--sources` checks every source) fails.
    if (bin !== "slackdump") return { stdout: "", stderr: `${bin} is not faked in this test`, code: 1 };
    calls.push([bin, ...args]);
    if (args[0] === "workspace" && args[2] === "-a") return { stdout: LIST_ALL, stderr: "", code: 0 };
    if (args[0] === "workspace") return { stdout: "=> one (file: one.bin, last modified: x)\n   two (file: two.bin, last modified: x)\n", stderr: "", code: 0 };
    const out = args[args.indexOf("-o") + 1]!;
    mkdirSync(out, { recursive: true });
    const ws = args[args.indexOf("-workspace") + 1]!;
    writeArchive(join(out, "slackdump.sqlite"), ME, [{ user: ME, text: `from ${ws}`, channelId: "C1", channelName: "general", ts: ts(1) }]);
    return { stdout: "", stderr: "", code: 0 };
  });
});

test("only enabled workspaces are read, and the temporary folder is gone afterwards", async () => {
  const recs = await collectSlack(win, { enabled: true, workspaces: ["one"] });
  expect(recs.map((r) => r.text)).toEqual(["from one"]);
  const searched = calls.filter((c) => c[1] === "search").map((c) => c[c.indexOf("-workspace") + 1]);
  expect(searched).toEqual(["one"]);
  expect(calls.flat().join(" ")).not.toContain("two");
  expect(existsSync(lastDir)).toBe(false);
});

test("the temporary folder is removed even when the search fails", async () => {
  setExecImpl(async () => ({ stdout: "", stderr: "boom", code: 1 }));
  await expect(collectSlack(win, { enabled: true, workspaces: ["one"] })).rejects.toThrow(/boom/);
  expect(existsSync(lastDir)).toBe(false);
});

test("availability: no workspace enabled, or enabled but not signed in", async () => {
  expect((await slackAvailable({ enabled: true })).ok).toBe(false);
  expect((await slackAvailable({ enabled: true, workspaces: ["one"] })).ok).toBe(true);
  const r = await slackAvailable({ enabled: true, workspaces: ["three"] });
  expect(r.ok).toBe(false);
  expect(r.missing).toContain("three");
});

test("availability: a saved but expired sign-in is not ready, and says how to fix it", async () => {
  const r = await slackAvailable({ enabled: true, workspaces: ["one", "two"] });
  expect(r.ok).toBe(false);
  expect(r.missing).toContain("two");
  expect(r.missing).not.toContain("one,");
  expect(r.missing).toContain("ambient setup --source slack");
});

test("availability: no saved sign-in at all (Slackdump exits 9) says to sign in, not a raw error", async () => {
  setExecImpl(async () => ({ stdout: "", stderr: 'ERROR 009 (User Error): no authenticated workspaces, please run "slackdump workspace new".', code: 9 }));
  const r = await slackAvailable({ enabled: true, workspaces: ["one"] });
  expect(r.ok).toBe(false);
  expect(r.missing).toBe("not signed in to one in Slackdump: ambient setup --source slack");
});

test("enabling a workspace needs confirmation of the policy note", async () => {
  const home = tmp();
  process.env.AMBIENT_HOME = home;
  process.env.AMBIENT_NO_INPUT = "1";
  const { run } = await import("../src/commands/harvest.ts");
  const { parseArgs } = await import("../src/args.ts");
  expect(await run(parseArgs(["--slack-workspace", "one", "--sources"]))).toBe(3);
  expect(existsSync(join(home, "config.json"))).toBe(false);
  expect(await run(parseArgs(["--slack-workspace", "one", "--confirm-policy", "--sources"]))).toBe(0);
  const cfg = JSON.parse(readFileSync(join(home, "config.json"), "utf8"));
  expect(cfg.sources.slack).toEqual({ enabled: true, workspaces: ["one"] });
  expect(await run(parseArgs(["--slack-remove", "one", "--sources"]))).toBe(0);
  expect(JSON.parse(readFileSync(join(home, "config.json"), "utf8")).sources.slack).toEqual({ enabled: false, workspaces: [] });
  delete process.env.AMBIENT_HOME;
  delete process.env.AMBIENT_NO_INPUT;
});
