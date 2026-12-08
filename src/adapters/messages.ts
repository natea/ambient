// Gmail (gog) and WhatsApp (wacli): only messages the person wrote. Off by default.
// Quoted replies are cut, because quoted text is someone else's words.

import type { AmbientRecord } from "../record.ts";
import { gog, wacli, parseJson, which } from "../exec.ts";
import { isoDate, inWindow, daysIn, type Window } from "../window.ts";
import type { Adapter, SourceSettings } from "./types.ts";
import { gogAccountReadOnly } from "./gcal.ts";

/** Drop quoted history and signatures: everything from the first "On ... wrote:" or ">" block. */
export function ownWords(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^On .+wrote:\s*$/.test(l) || /^-{2,}\s*Original Message/i.test(l) || /^From: .+/.test(l) || /^>/.test(l)) break;
    if (/^--\s*$/.test(l)) break;
    out.push(l);
  }
  return out.join("\n").trim();
}

const arr = (x: any, ...keys: string[]): any[] => {
  if (Array.isArray(x)) return x;
  for (const k of keys) if (Array.isArray(x?.[k])) return x[k];
  return [];
};

const header = (m: any, name: string): string | undefined => {
  if (typeof m?.[name.toLowerCase()] === "string") return m[name.toLowerCase()];
  const hs = m?.payload?.headers ?? m?.headers;
  if (Array.isArray(hs)) return hs.find((h: any) => h?.name?.toLowerCase() === name.toLowerCase())?.value;
  if (hs && typeof hs === "object") return hs[name] ?? hs[name.toLowerCase()];
};

export function gmailRecord(m: any, me: string): AmbientRecord | null {
  const from = header(m, "From") ?? "";
  if (!from.toLowerCase().includes(me.toLowerCase())) return null; // not the person's own message
  const body = ownWords(String(m.body ?? m.text ?? m.plain ?? m.snippet ?? ""));
  if (!body) return null;
  const ts = new Date(Number(m.internalDate) || header(m, "Date") || m.date).toISOString();
  return { source: "gmail", id: String(m.id), ts, author: "self", kind: "sent-message", title: header(m, "Subject"), text: body, thread: m.threadId };
}

export async function collectGmail(win: Window, s: SourceSettings): Promise<AmbientRecord[]> {
  if (!s.handle) throw new Error("gmail: set your own address first (ambient harvest --handle gmail=<you@example.com>)");
  const acct = ["--account", s.handle];
  const found = parseJson<any>("gog", await gog("gmail.search", [...acct, `from:me newer_than:${daysIn(win)}d`, "--all", "--max", "500"]));
  const out: AmbientRecord[] = [];
  for (const hit of arr(found, "messages", "threads", "results")) {
    const id = hit.id ?? hit.messageId;
    if (!id) continue;
    const m = parseJson<any>("gog", await gog("gmail.get", [...acct, String(id), "--format", "full"]));
    const r = gmailRecord(m?.message ?? m, s.handle);
    if (r && inWindow(win, r.ts)) out.push(r);
  }
  return out;
}

export function whatsappRecord(m: any): AmbientRecord | null {
  const fromMe = m.from_me ?? m.fromMe ?? m.FromMe ?? m.is_from_me;
  if (fromMe !== true && fromMe !== 1) return null;
  const text = String(m.text ?? m.body ?? m.Text ?? m.message ?? "").trim();
  const ts = m.timestamp ?? m.ts ?? m.Timestamp ?? m.time;
  if (!text || !ts) return null;
  const iso = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts).toISOString();
  return { source: "whatsapp", id: String(m.id ?? m.ID ?? m.msg_id), ts: iso, author: "self", kind: "sent-message", text, thread: String(m.chat ?? m.chat_jid ?? m.ChatJID ?? "") };
}

export async function collectWhatsapp(win: Window): Promise<AmbientRecord[]> {
  const raw = parseJson<any>("wacli", await wacli("messages.list", ["--from-me", "--after", isoDate(win.since), "--before", isoDate(new Date(win.until.getTime() + 86_400_000)), "--limit", "2000", "--asc"]));
  return arr(raw, "messages", "data", "results").map(whatsappRecord).filter((r): r is AmbientRecord => !!r && inWindow(win, r.ts));
}

export const gmail: Adapter = {
  source: "gmail",
  label: "Gmail (your own sent messages)",
  defaultEnabled: false,
  available: (s) => gogAccountReadOnly(s.handle),
  collect: collectGmail,
};

export const whatsapp: Adapter = {
  source: "whatsapp",
  label: "WhatsApp (your own messages; unofficial linked device)",
  defaultEnabled: false,
  async available() {
    return which("wacli") ? { ok: true } : { ok: false, missing: "wacli is not installed; pair with `wacli auth`, then `wacli sync`" };
  },
  collect: (win) => collectWhatsapp(win),
};
