// Google Calendar via gog: event titles and times for the digest (no attendees, no locations),
// and free/busy reduced to half-day blocks for shareable availability.

import type { AmbientRecord } from "../record.ts";
import { gog, run, parseJson, which } from "../exec.ts";
import { isoDate, type Window } from "../window.ts";
import type { Adapter, SourceSettings } from "./types.ts";

interface GEvent { id: string; summary?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } }
interface Interval { start: string; end: string }

const list = <T>(x: any, ...keys: string[]): T[] => {
  if (Array.isArray(x)) return x;
  for (const k of keys) if (Array.isArray(x?.[k])) return x[k];
  return [];
};

/** Titles and times only. Attendees, locations, descriptions and links are dropped here. */
export function eventRecords(raw: unknown): AmbientRecord[] {
  return list<GEvent>(raw, "events", "items", "results").flatMap((e) => {
    const ts = e.start?.dateTime ?? e.start?.date;
    if (!ts || !e.summary) return [];
    return [{ source: "gcal", id: e.id, ts: new Date(ts).toISOString(), author: "self" as const, kind: "event", title: e.summary, text: e.summary }];
  });
}

export type HalfDay = "morning" | "afternoon";
export interface Block { date: string; half: HalfDay; busy: boolean }

/** Local-time half-day windows: morning 08:00-12:00, afternoon 12:00-20:00. */
const HALVES: Record<HalfDay, [number, number]> = { morning: [8, 12], afternoon: [12, 20] };

/**
 * Reduce busy intervals to half-day busy/free blocks. A half is busy when at least
 * 60 minutes of it are booked. Nothing about the events survives.
 */
export function halfDayBlocks(busy: Interval[], win: Window, minBusyMinutes = 60): Block[] {
  const blocks: Block[] = [];
  const ivs = busy.map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()] as const);
  for (let d = new Date(win.since); d <= win.until; d = new Date(d.getTime() + 86_400_000)) {
    for (const half of ["morning", "afternoon"] as HalfDay[]) {
      const [h0, h1] = HALVES[half];
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h0).getTime();
      const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h1).getTime();
      const booked = ivs.reduce((m, [a, b]) => m + Math.max(0, Math.min(b, e) - Math.max(a, s)), 0);
      blocks.push({ date: localDate(d), half, busy: booked >= minBusyMinutes * 60_000 });
    }
  }
  return blocks;
}

const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function blockRecords(blocks: Block[]): AmbientRecord[] {
  return blocks.map((b) => {
    const wd = WEEKDAY[new Date(`${b.date}T12:00:00`).getDay()];
    return {
      source: "gcal", id: `avail:${b.date}:${b.half}`, ts: `${b.date}T${b.half === "morning" ? "08" : "12"}:00:00`,
      author: "self" as const, kind: "availability", text: `${b.busy ? "busy" : "free"} ${wd} ${b.date} ${b.half}`,
    };
  });
}

export function freebusyIntervals(raw: any): Interval[] {
  const cals = raw?.calendars ?? raw?.result?.calendars;
  if (cals && typeof cals === "object") return Object.values(cals).flatMap((c: any) => list<Interval>(c, "busy"));
  return list<Interval>(raw, "busy");
}

/** The sign-in must carry no write scope for Gmail or Calendar. */
export function readOnlyScopes(scopes: string[]): { ok: boolean; writeScopes: string[] } {
  const writeScopes = scopes.filter((s) =>
    /googleapis\.com\/auth\/(calendar|gmail)/.test(s) && !/\.readonly$|calendar\.freebusy$/.test(s));
  return { ok: writeScopes.length === 0, writeScopes };
}

export async function gogAccountReadOnly(account?: string, source = "gcal"): Promise<{ ok: boolean; missing?: string }> {
  if (!which("gog")) return { ok: false, missing: `gog is not installed: ambient setup --source ${source}` };
  const auth = parseJson<any>("gog", await run("gog", ["auth", "list", "--json"]));
  const accts = list<any>(auth, "accounts").filter((a) => !account || a.email === account);
  if (!accts.length) return { ok: false, missing: `no Google account signed in: ambient setup --source ${source}` };
  const bad = accts.map((a) => readOnlyScopes(a.scopes ?? [])).find((r) => !r.ok);
  if (bad) return {
    ok: false,
    missing: `the Google sign-in has write access (${bad.writeScopes.slice(0, 3).join(", ")}); sign in read-only: ambient setup --source ${source}`,
  };
  return { ok: true };
}

export async function collectGcal(win: Window, s: SourceSettings): Promise<AmbientRecord[]> {
  const acct = s.handle ? ["--account", s.handle] : [];
  const from = isoDate(win.since), to = isoDate(new Date(win.until.getTime() + 86_400_000));
  const events = eventRecords(parseJson("gog", await gog("calendar.events", [...acct, "--from", from, "--to", to, "--all-pages", "--max", "250"])));
  const fb = freebusyIntervals(parseJson("gog", await gog("calendar.freebusy", [...acct, "--from", from, "--to", to])));
  return [...events, ...blockRecords(halfDayBlocks(fb, win))];
}

export const gcal: Adapter = {
  source: "gcal",
  label: "Google Calendar (titles and half-day availability)",
  defaultEnabled: true,
  available: (s) => gogAccountReadOnly(s.handle),
  collect: collectGcal,
};
