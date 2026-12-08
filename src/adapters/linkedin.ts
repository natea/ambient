// LinkedIn: the person's own posts, read from their own signed-in LinkedIn session through
// linkedin-scraper-mcp (the same scraper contact-goat-pp-cli uses). One read-only call per harvest:
// get_my_profile with the "posts" section. Reposts and quoted posts by other people are dropped.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AmbientRecord } from "../record.ts";
import { which } from "../exec.ts";
import { inWindow, daysIn, type Window } from "../window.ts";
import type { Adapter } from "./types.ts";

const PROFILE_DIR = join(homedir(), ".linkedin-mcp", "profile");
/** The only scraper tool the harvester may call. */
export const LINKEDIN_READ_TOOL = "get_my_profile";

const UNIT_MS: Record<string, number> = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 7 * 864e5, mo: 30 * 864e5, yr: 365 * 864e5, y: 365 * 864e5 };
/** "5d", "1w", "2mo", "now" -> an approximate timestamp before `now`. */
export function relTs(rel: string, now: Date): string | null {
  if (/^now$/i.test(rel)) return now.toISOString();
  const m = rel.match(/^(\d+)\s*(mo|yr|s|m|h|d|w|y)$/);
  return m ? new Date(now.getTime() - Number(m[1]) * UNIT_MS[m[2]!]!).toISOString() : null;
}

const DATE_LINE = /^(\d+\s*(?:mo|yr|s|m|h|d|w|y)|now)\s*•/;
const OTHER_AUTHOR = /^\s*•\s*(1st|2nd|3rd\+?|Following)\b/; // the line after another person's name
/** The post's text ends where LinkedIn's counters and buttons begin. */
const STOP = /^(… more|\.\.\. more|\d[\d,]*|\d[\d,]* impressions?|View analytics|Boost|Like|Comment|Repost|Send)$/;

export interface LinkedInPost { rel: string; text: string; index: number }

/** Your own posts from the activity text: blocks headed by your name and "• You". */
export function parsePosts(activity: string): LinkedInPost[] {
  return activity.split(/^Feed post\s*$/m).slice(1).flatMap((block, index) => {
    const lines = block.split("\n").map((l) => l.replace(/\u200b/g, "").trim());
    const nonEmpty = lines.filter(Boolean);
    if (/reposted this$/.test(nonEmpty[0] ?? "")) return []; // someone else's words
    if (!nonEmpty.slice(0, 3).some((l) => /^•\s*You$/.test(l))) return [];
    const d = lines.findIndex((l) => DATE_LINE.test(l));
    if (d < 0) return [];
    const rel = lines[d]!.match(DATE_LINE)![1]!.replace(/\s+/g, "");
    const body: string[] = [];
    for (let i = d + 1; i < lines.length; i++) {
      const l = lines[i]!;
      const next = lines.slice(i + 1).find((x) => x !== "");
      if (l && next !== undefined && OTHER_AUTHOR.test(next)) break; // a quoted post by someone else starts here
      if (STOP.test(l)) break;
      body.push(l);
    }
    const text = body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    return text ? [{ rel, text, index }] : [];
  });
}

export function linkedinRecords(activity: string, win: Window, now = new Date()): AmbientRecord[] {
  return parsePosts(activity).flatMap((p) => {
    const ts = relTs(p.rel, now);
    if (!ts || !inWindow(win, ts)) return [];
    // LinkedIn shows no stable id in this view; the text hash keeps repeat harvests from duplicating.
    const id = new Bun.CryptoHasher("sha256").update(p.text).digest("hex").slice(0, 16);
    return [{ source: "linkedin" as const, id, ts, author: "self" as const, kind: "post", text: p.text }];
  });
}

async function readActivity(maxScrolls: number): Promise<string> {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "ambient", version: "0.1.0" });
  await client.connect(new StdioClientTransport({ command: "uvx", args: ["linkedin-scraper-mcp@latest"], stderr: "ignore" }));
  try {
    // The scraper downloads its browser on first use and asks callers to retry meanwhile.
    for (let attempt = 0; attempt < 20; attempt++) {
      const r: any = await client.callTool({ name: LINKEDIN_READ_TOOL, arguments: { sections: "posts", max_scrolls: maxScrolls } }, undefined, { timeout: 300_000 });
      const text = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
      if (r._meta?.["linkedin.dev/error"]?.code === "browser_unavailable") { await Bun.sleep(20_000); continue; }
      if (r.isError) throw new Error(`LinkedIn read failed: ${text.slice(0, 300)}`);
      const posts = JSON.parse(text)?.sections?.posts;
      if (typeof posts !== "string") throw new Error("LinkedIn returned no posts section; is the session still signed in? Run `contact-goat-pp-cli linkedin get-person <you>` to check.");
      return posts;
    }
    throw new Error("LinkedIn's scraper browser is still installing; try the harvest again in a few minutes.");
  } finally {
    await client.close();
  }
}

export const linkedin: Adapter = {
  source: "linkedin",
  label: "LinkedIn posts (your own, via your signed-in session)",
  defaultEnabled: false,
  async available() {
    if (!which("uvx")) return { ok: false, missing: "uvx is not installed (needed to run linkedin-scraper-mcp)" };
    if (!existsSync(PROFILE_DIR)) return { ok: false, missing: "no LinkedIn session; sign in once with `uvx linkedin-scraper-mcp@latest --login`" };
    return { ok: true };
  },
  // Two weeks of posts fit in a few scrolls of the activity page.
  collect: async (win) => linkedinRecords(await readActivity(Math.min(10, Math.max(3, Math.ceil(daysIn(win) / 5)))), win),
};
