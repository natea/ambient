// Chrome history via chrome-history-pp-cli, aggregated to host and page titles per day.
// Full URLs and query strings are never stored.

import type { AmbientRecord } from "../record.ts";
import { run, parseJson, which } from "../exec.ts";
import { isoDate, type Window } from "../window.ts";
import type { Adapter } from "./types.ts";

const BIN = "chrome-history-pp-cli";
const MAX_TITLES = 12;
/** Mail and chat hosts: page titles carry other people's subjects and names, so keep only the host. */
const TITLELESS_HOSTS = /(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|web\.whatsapp\.com|messages\.google\.com|app\.slack\.com|discord\.com|linkedin\.com\/messaging|mail\.proton\.me|superhuman\.com|app\.fastmail\.com)$/;

/** A title worth keeping: not empty, not itself a URL or query string. */
export function cleanTitle(t: string | undefined): string | null {
  const s = (t ?? "").trim();
  if (!s || /^[a-z]+:\/\//i.test(s) || /https?:\/\/\S+/i.test(s) || /[?&][\w.-]+=/.test(s)) return null;
  return s.length > 120 ? s.slice(0, 117) + "..." : s;
}

interface Visit { last_visit: string; title: string; url: string; visits: number }

export function host(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.hostname === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return null;
    return u.hostname.replace(/^www\./, "");
  } catch { return null; }
}

/** Group one day's visits into one record per host, holding distinct page titles. */
export function aggregateDay(day: string, visits: Visit[]): AmbientRecord[] {
  const by = new Map<string, { titles: Set<string>; pages: number }>();
  for (const v of visits) {
    const h = host(v.url);
    if (!h) continue;
    const g = by.get(h) ?? { titles: new Set<string>(), pages: 0 };
    g.pages += 1;
    const t = TITLELESS_HOSTS.test(h) ? null : cleanTitle(v.title);
    if (t && g.titles.size < MAX_TITLES) g.titles.add(t);
    by.set(h, g);
  }
  return [...by.entries()]
    .sort((a, b) => b[1].pages - a[1].pages)
    .map(([h, g]) => ({
      source: "chrome", id: `${day}:${h}`, ts: `${day}T12:00:00Z`, author: "self" as const,
      kind: "host-day", title: h,
      text: `${h} (${g.pages} pages)${g.titles.size ? ": " + [...g.titles].join(" | ") : ""}`,
    }));
}

export async function collectChrome(win: Window): Promise<AmbientRecord[]> {
  await run(BIN, ["sync"]);
  const out: AmbientRecord[] = [];
  for (let d = new Date(win.since); d <= win.until; d = new Date(d.getTime() + 86_400_000)) {
    const day = isoDate(d);
    const next = isoDate(new Date(d.getTime() + 86_400_000));
    const visits = parseJson<Visit[] | null>(BIN,
      await run(BIN, ["list", "--since", day, "--until", next, "--limit", "5000", "--json"]).catch((e) => {
        if (/no activity/.test(String(e))) return "[]";
        throw e;
      }),
    ) ?? [];
    out.push(...aggregateDay(day, visits.filter((v) => v.last_visit?.startsWith(day))));
  }
  return out;
}

export const chrome: Adapter = {
  source: "chrome",
  label: "Chrome history (hosts and page titles per day)",
  defaultEnabled: true,
  async available() {
    return which(BIN) ? { ok: true } : { ok: false, missing: `${BIN} is not installed: ambient setup --source chrome` };
  },
  collect: (win) => collectChrome(win),
};
