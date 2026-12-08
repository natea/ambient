// X, Reddit and LinkedIn: the person's own public posts, by their own handle, via scrape-creators-pp-cli.
// Off by default (paid API). Anything not authored by the handle is dropped.
//
// Coverage differs by network:
//   X:        twitter list-usertweets --handle (the user's own timeline)
//   Reddit:   reddit list-search "author:<handle>" (no per-user endpoint; results are filtered to the author)
//   LinkedIn: linkedin list-profile --url; uses recent posts only if the profile payload includes them

import type { AmbientRecord, SourceKey } from "../record.ts";
import { run, parseJson, which } from "../exec.ts";
import { inWindow, type Window } from "../window.ts";
import type { Adapter, SourceSettings } from "./types.ts";

const BIN = "scrape-creators-pp-cli";
const G = ["--json", "--no-input", "--no-color"];
const HINT = "Set SCRAPE_CREATORS_API_KEY_AUTH (paid) to collect your own public posts.";

const norm = (h: string) => h.replace(/^@/, "").replace(/^u\//, "").toLowerCase();

function arr(x: any, ...keys: string[]): any[] {
  if (Array.isArray(x)) return x;
  for (const k of keys) {
    const v = k.split(".").reduce((o, p) => o?.[p], x);
    if (Array.isArray(v)) return v;
  }
  return [];
}

function toTs(v: unknown): string | null {
  if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v).toISOString();
  if (typeof v === "string") { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); }
  return null;
}

export function tweetRecords(raw: unknown, handle: string, win: Window): AmbientRecord[] {
  const h = norm(handle);
  return arr(raw, "tweets", "data", "results").flatMap((t: any) => {
    const author = norm(t.author?.screen_name ?? t.user?.screen_name ?? t.core?.user_results?.result?.legacy?.screen_name ?? t.screen_name ?? handle);
    const text = t.full_text ?? t.legacy?.full_text ?? t.text;
    const ts = toTs(t.created_at ?? t.legacy?.created_at);
    if (author !== h || !text || !ts || !inWindow(win, ts)) return [];
    const isRetweet = /^RT @/.test(text) || t.retweeted_status;
    if (isRetweet) return []; // someone else's words
    return [{ source: "x", id: String(t.rest_id ?? t.id_str ?? t.id), ts, author: "self" as const, kind: "post", text }];
  });
}

export function redditRecords(raw: unknown, handle: string, win: Window): AmbientRecord[] {
  const h = norm(handle);
  return arr(raw, "posts", "data.children", "results").flatMap((p: any) => {
    const d = p.data ?? p;
    const ts = toTs(d.created_utc ?? d.created);
    if (norm(d.author ?? "") !== h || !ts || !inWindow(win, ts)) return [];
    const text = [d.title, d.selftext ?? d.body].filter(Boolean).join("\n\n");
    if (!text) return [];
    return [{ source: "reddit", id: String(d.id ?? d.name), ts, author: "self" as const, kind: d.title ? "post" : "comment", title: d.title, text, thread: d.subreddit }];
  });
}

export function linkedinRecords(raw: any, win: Window): AmbientRecord[] {
  return arr(raw, "recentPosts", "posts", "activity", "data.posts").flatMap((p: any) => {
    const ts = toTs(p.datePublished ?? p.date ?? p.postedAt ?? p.created_at);
    const text = p.text ?? p.description ?? p.commentary ?? p.title;
    if (!ts || !text || !inWindow(win, ts) || p.isRepost || p.reshared) return [];
    return [{ source: "linkedin", id: String(p.id ?? p.url ?? ts), ts, author: "self" as const, kind: "post", text }];
  });
}

async function collect(source: SourceKey, win: Window, s: SourceSettings): Promise<AmbientRecord[]> {
  if (!s.handle) throw new Error(`${source}: set your own handle first (ambient harvest --handle ${source}=<you>)`);
  if (source === "x")
    return tweetRecords(parseJson(BIN, await run(BIN, ["twitter", "list-usertweets", "--handle", norm(s.handle), ...G], { hint: HINT })), s.handle, win);
  if (source === "reddit")
    return redditRecords(parseJson(BIN, await run(BIN, ["reddit", "list-search", "--query", `author:${norm(s.handle)}`, "--sort", "new", "--timeframe", "month", ...G], { hint: HINT })), s.handle, win);
  const url = s.handle.startsWith("http") ? s.handle : `https://www.linkedin.com/in/${norm(s.handle)}`;
  const recs = linkedinRecords(parseJson(BIN, await run(BIN, ["linkedin", "list-profile", "--url", url, ...G], { hint: HINT })), win);
  return recs;
}

const make = (source: SourceKey, label: string): Adapter => ({
  source, label, defaultEnabled: false,
  async available(s) {
    if (!which(BIN)) return { ok: false, missing: `${BIN} is not installed` };
    if (!process.env.SCRAPE_CREATORS_API_KEY_AUTH) return { ok: false, missing: "SCRAPE_CREATORS_API_KEY_AUTH is not set (paid API)" };
    if (!s.handle) return { ok: false, missing: `no handle set for ${source}` };
    return { ok: true };
  },
  collect: (win, s) => collect(source, win, s),
});

export const x = make("x", "X/Twitter posts (your handle)");
export const reddit = make("reddit", "Reddit posts and comments (your handle)");
export const linkedin = make("linkedin", "LinkedIn posts (your profile)");
