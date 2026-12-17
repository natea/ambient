// Slack through Slackdump: only messages the person wrote, one enabled workspace at a time. Off by default.
// Slackdump keeps the signed-in session in its own cache; ambient never reads it. Each search writes a
// SQLite archive into a temporary folder, which is read and then deleted.

import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AmbientRecord } from "../record.ts";
import { slackdump, which } from "../exec.ts";
import { isoDate, inWindow, type Window } from "../window.ts";
import type { Adapter, Availability, SourceSettings } from "./types.ts";

/** Shown before a workspace is enabled (per-workspace Slack consent). */
export const SLACK_POLICY_NOTE = `Slackdump reads Slack with your own signed-in session, the same way the Slack app does.
Some workspaces (often company ones) forbid exporting messages this way. Only your own messages
from the harvest window are searched, and the search output is deleted once it has been read.
Enable this workspace only if its rules allow it.`;

/** Shown before Slackdump opens its sign-in menu. */
export const SLACK_SIGNIN_HELP = `  Slackdump asks how to sign in. Pick one:
    Interactive   A clean browser window. Works if you sign in to Slack with email and password.
    User Browser  Your own Chrome, so Google sign-in works. Quit Chrome first (Cmd-Q),
                  or it fails with "Opening in existing browser session".
    QR Code       Works with Chrome open. In Slack, click the workspace name, choose
                  "Sign in on mobile", right-click the QR code, choose "Copy Image Address",
                  and paste it into Slackdump.`;

/** Workspace names from `slackdump workspace list` (the current one is marked "=>"). */
export function parseWorkspaceList(out: string): string[] {
  const names: string[] = [];
  for (const l of out.split("\n")) {
    const m = l.match(/^\s*(?:=>\s*)?(\S+)\s+\(file:/);
    if (m) names.push(m[1]!);
  }
  return names;
}

/**
 * Sign-in problems from `slackdump workspace list -a`, by workspace name. That table has an
 * "error" column, filled when Slack refuses the saved sign-in (for example when it has expired).
 */
export function parseWorkspaceErrors(out: string): Map<string, string> {
  const lines = out.split("\n");
  const h = lines.findIndex((l) => /^C\s+name\s+filename/.test(l));
  const errors = new Map<string, string>();
  if (h < 0) return errors;
  const col = lines[h]!.indexOf("error");
  for (const l of lines.slice(h + 2)) {
    const m = l.match(/^[*\s]\s+(\S+)\s+\S+\.bin\b/);
    if (!m) continue;
    const err = col >= 0 ? l.slice(col).trim() : "";
    if (err) errors.set(m[1]!, err);
  }
  return errors;
}

/** Slack markup to plain text. Mentions of other people become "@someone" so their ids don't travel. */
export function slackText(t: string): string {
  return t
    .replace(/<@[UW][A-Z0-9]+(\|[^>]*)?>/g, "@someone")
    .replace(/<#C[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<!(here|channel|everyone)[^>]*>/g, "@$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2 ($1)")
    .replace(/<(https?:[^>]+)>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .trim();
}

export interface SlackHit {
  user?: string;
  ts: string;
  text?: string;
  channelId: string;
  channelName?: string;
  isPrivate?: boolean;
  isMpim?: boolean;
  permalink?: string;
}

/** A search hit becomes a record only when its author is the person, matched by user id, never by name. */
export function slackRecord(h: SlackHit, workspace: string, me: string): AmbientRecord | null {
  if (!me || h.user !== me) return null;
  const text = slackText(String(h.text ?? ""));
  if (!text) return null;
  const sec = Number(h.ts);
  if (!Number.isFinite(sec)) return null;
  // DMs and group DMs are named after user ids; label them without the ids.
  const isDm = /^[UW][A-Z0-9]+$/.test(h.channelName ?? "") || !h.channelName;
  const title = h.isMpim ? "group DM" : isDm ? "DM" : `#${h.channelName}`;
  return {
    source: "slack", id: `${workspace}:${h.channelId}:${h.ts}`, ts: new Date(sec * 1000).toISOString(),
    author: "self", kind: "sent-message", title: `${workspace} ${title}`, text, url: h.permalink,
    thread: `${workspace}:${h.channelId}`,
  };
}

/**
 * Reads the search archive Slackdump wrote. Only each hit's own fields are read: the archive also holds
 * the messages around every hit (previous/next), which are often other people's, and those are never touched.
 */
export function readSearchArchive(path: string, workspace: string): AmbientRecord[] {
  // Slackdump leaves the archive in WAL mode, which SQLite cannot open read-only without its -shm file.
  // This is ambient's own temporary copy (deleted right after), so it is opened normally; nothing is written.
  const db = new Database(path, { readwrite: true, create: false });
  try {
    const me = db.query("SELECT USER_ID FROM WORKSPACE ORDER BY ID DESC LIMIT 1").get() as { USER_ID: string } | null;
    if (!me?.USER_ID) throw new Error(`slack ${workspace}: Slackdump's archive does not say which user is signed in`);
    const rows = db.query(`SELECT CHANNEL_ID AS channelId, CHANNEL_NAME AS channelName, TS AS ts,
        json_extract(DATA, '$.user') AS user, json_extract(DATA, '$.text') AS text,
        json_extract(DATA, '$.permalink') AS permalink, json_extract(DATA, '$.channel.is_private') AS isPrivate,
        json_extract(DATA, '$.channel.is_mpim') AS isMpim
      FROM SEARCH_MESSAGE`).all() as SlackHit[];
    const seen = new Set<string>();
    const out: AmbientRecord[] = [];
    for (const h of rows) {
      const r = slackRecord({ ...h, isMpim: !!h.isMpim, isPrivate: !!h.isPrivate }, workspace, me.USER_ID);
      if (r && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
    }
    return out;
  } finally {
    db.close();
  }
}

/** Slack's after:/before: are exclusive, so widen by a day each side; the window filter trims afterwards. */
export function slackQuery(win: Window): string {
  const day = 86_400_000;
  return `from:me after:${isoDate(new Date(win.since.getTime() - day))} before:${isoDate(new Date(win.until.getTime() + day))}`;
}

/** Test seam: where search output goes. Each call gets a fresh folder. */
export let makeTempDir = () => mkdtempSync(join(tmpdir(), "ambient-slack-"));
export function setMakeTempDir(f: () => string) { makeTempDir = f; }

export async function collectWorkspace(win: Window, workspace: string): Promise<AmbientRecord[]> {
  const dir = makeTempDir();
  try {
    await slackdump("search.messages", ["-workspace", workspace, "-no-channel-users", "-files=false", "-y", "-o", join(dir, "out"), slackQuery(win)]);
    return readSearchArchive(join(dir, "out", "slackdump.sqlite"), workspace).filter((r) => inWindow(win, r.ts));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function collectSlack(win: Window, s: SourceSettings): Promise<AmbientRecord[]> {
  const out: AmbientRecord[] = [];
  // Only workspaces the person enabled. Any other signed-in workspace is never searched.
  for (const w of s.workspaces ?? []) out.push(...(await collectWorkspace(win, w)));
  return out;
}

/**
 * Which of these workspaces have a working Slackdump sign-in. Missing means never signed in (or the
 * sign-in was replaced and the new one failed); an error means Slack refused the saved sign-in.
 */
export async function slackSignInState(want: string[]): Promise<{ missing: string[]; refused: string[] }> {
  let have: string[] = [];
  try {
    have = parseWorkspaceList(await slackdump("workspace.list", []));
  } catch (e) {
    // Slackdump exits with an error when no workspace is saved at all.
    if (!/no authenticated workspaces/i.test(String(e))) throw e;
  }
  const missing = want.filter((w) => !have.includes(w));
  // A saved sign-in can still be expired. Ask Slack; if that check itself can't run, let the harvest report it.
  let errors = new Map<string, string>();
  if (missing.length < want.length) try { errors = parseWorkspaceErrors(await slackdump("workspace.list", ["-a"])); } catch {}
  return { missing, refused: want.filter((w) => errors.has(w)) };
}

export async function slackAvailable(s: SourceSettings): Promise<Availability> {
  if (!which("slackdump")) return { ok: false, missing: "Slackdump is not installed: ambient setup --source slack" };
  const want = s.workspaces ?? [];
  if (!want.length) return { ok: false, missing: "no Slack workspace enabled yet: ambient setup --source slack" };
  const { missing, refused } = await slackSignInState(want);
  if (missing.length) return { ok: false, missing: `not signed in to ${missing.join(", ")} in Slackdump: ambient setup --source slack` };
  if (refused.length) return { ok: false, missing: `Slack sign-in for ${refused.join(", ")} has expired or was refused: ambient setup --source slack` };
  return { ok: true };
}

export const slack: Adapter = {
  source: "slack",
  label: "Slack (your own messages, per enabled workspace)",
  defaultEnabled: false,
  available: slackAvailable,
  collect: collectSlack,
};
