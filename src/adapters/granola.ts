// Granola: meeting titles, the person's own typed notes, and the meeting summary, read from
// Granola's MCP server with two read-only tools (search_meetings, get_meetings).
// Only meetings the person captured themselves are read.

import type { AmbientRecord } from "../record.ts";
import { inWindow, type Window } from "../window.ts";
import type { Adapter } from "./types.ts";
import { GRANOLA_MCP, granolaToken, loadSaved } from "../granola-auth.ts";

/** The only Granola tools the harvester may call. */
export const GRANOLA_READ_TOOLS = ["search_meetings", "get_meetings"] as const;
export type GranolaCall = (tool: (typeof GRANOLA_READ_TOOLS)[number], args: Record<string, unknown>) => Promise<string>;

const unescape = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? unescape(m[1]!) : undefined;
};

export interface MeetingRef { id: string; title: string; at: string }

/** Past meetings from a search_meetings page (upcoming meetings are skipped), plus the next cursor. */
export function parseSearch(text: string): { meetings: MeetingRef[]; next?: string } {
  const data = text.match(/<meetings_data[\s\S]*?(<\/meetings_data>|$)/)?.[0] ?? "";
  const meetings = [...data.matchAll(/<meeting\s[^>]*>/g)].map((m) => ({
    id: attr(m[0], "id")!, title: attr(m[0], "title") ?? "", at: attr(m[0], "meeting_at") ?? attr(m[0], "created_at")!,
  })).filter((m) => m.id && m.at);
  const pg = text.match(/<pagination\s[^>]*>/)?.[0];
  return { meetings, next: pg && attr(pg, "has_more") === "true" ? attr(pg, "next_cursor") : undefined };
}

export interface MeetingDetail extends MeetingRef { notes: string; summary: string }

/** Meetings from a get_meetings reply, and the ids it left out for a later call. */
export function parseMeetings(text: string): { meetings: MeetingDetail[]; omitted: string[] } {
  const meetings = [...text.matchAll(/<meeting\s[^>]*>[\s\S]*?<\/meeting>/g)].map((m) => {
    const open = m[0].match(/<meeting\s[^>]*>/)![0];
    const body = (tag: string) => unescape(m[0].match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1]?.trim() ?? "");
    return { id: attr(open, "id")!, title: attr(open, "title") ?? "", at: attr(open, "meeting_at") ?? attr(open, "created_at")!, notes: body("private_notes"), summary: body("summary") };
  });
  const om = text.match(/<omitted_meetings[\s\S]*?<\/omitted_meetings>|<omitted_meetings[^>]*\/>/)?.[0] ?? "";
  const omitted = [...new Set([...om.matchAll(/\b(not_[A-Za-z0-9]+|[0-9a-f]{8}-[0-9a-f-]{27})\b/g)].map((x) => x[1]!))];
  return { meetings, omitted };
}

export async function collectGranola(win: Window, call: GranolaCall): Promise<AmbientRecord[]> {
  const refs: MeetingRef[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const r = parseSearch(await call("search_meetings", {
      from_date: win.since.toISOString(), to_date: win.until.toISOString(),
      captured_by_me_only: true, max_participants: 0, limit: 100, ...(cursor ? { cursor } : {}),
      intent: "Collecting my own recent meeting notes into a private local store for a personal digest.",
    }));
    refs.push(...r.meetings);
    if (!(cursor = r.next)) break;
  }
  let queue = [...new Map(refs.filter((m) => inWindow(win, m.at)).map((m) => [m.id, m])).keys()];
  const out: AmbientRecord[] = [];
  for (let guard = 0; queue.length && guard < 200; guard++) {
    const batch = queue.slice(0, 5);
    const r = parseMeetings(await call("get_meetings", {
      meeting_ids: batch, attachments: "none", max_participants: 0,
      intent: "Collecting my own recent meeting notes into a private local store for a personal digest.",
    }));
    const got = new Set(r.meetings.map((m) => m.id));
    // Anything the reply left out goes back on the queue; ids that never come back are dropped after one retry.
    queue = [...queue.slice(batch.length), ...batch.filter((id) => !got.has(id) && r.omitted.includes(id))];
    for (const m of r.meetings) {
      if (!inWindow(win, m.at)) continue;
      const base = { source: "granola" as const, ts: m.at, author: "self" as const, title: m.title, thread: m.id };
      out.push({ ...base, id: `${m.id}:title`, kind: "meeting-title", text: m.title });
      if (m.notes) out.push({ ...base, id: `${m.id}:notes`, kind: "meeting-notes", text: m.notes });
      if (m.summary) out.push({ ...base, id: `${m.id}:summary`, kind: "meeting-summary", text: m.summary });
    }
  }
  return out;
}

/** A read-only connection to Granola's MCP server. Call close() when done. */
export async function granolaMcp(): Promise<{ call: GranolaCall; close: () => Promise<void> }> {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const token = await granolaToken();
  const client = new Client({ name: "ambient", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(GRANOLA_MCP), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  let conversation: string | undefined;
  const call: GranolaCall = async (tool, args) => {
    if (!(GRANOLA_READ_TOOLS as readonly string[]).includes(tool)) throw new Error(`Granola tool ${tool} is not allowed`);
    const r: any = await client.callTool({ name: tool, arguments: { ...args, ...(conversation ? { conversation_id: conversation } : {}) } });
    const text = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    if (r.isError) throw new Error(`Granola ${tool} failed: ${text.slice(0, 300)}`);
    conversation ??= text.match(/"conversation_id"\s*:\s*"([^"]+)"/)?.[1];
    return text;
  };
  return { call, close: () => client.close() };
}

export const granola: Adapter = {
  source: "granola",
  label: "Granola meetings",
  defaultEnabled: true,
  async available() {
    return loadSaved()?.refresh_token || loadSaved()?.access_token ? { ok: true } : { ok: false, missing: "Granola is not connected: ambient setup --source granola" };
  },
  async collect(win) {
    const g = await granolaMcp();
    try { return await collectGranola(win, g.call); } finally { await g.close(); }
  },
};
