// Gmail (gog) and WhatsApp (wacli): only messages the person wrote. Off by default.
// Quoted replies are cut, because quoted text is someone else's words.

import type { AmbientRecord } from "../record.ts";
import { gog, wacli, parseJson, which } from "../exec.ts";
import { isoDate, inWindow, daysIn, type Window } from "../window.ts";
import type { Adapter, SourceSettings } from "./types.ts";
import { gogAccountReadOnly } from "./gcal.ts";

/** Drop quoted history and signatures: everything from the first "On ... wrote:" or ">" block. */
/** HTML mail bodies: drop the quoted part (Gmail, Superhuman, Outlook markers), then keep plain text. */
export function htmlToText(html: string): string {
  const cut = html.search(/<(div|blockquote)[^>]*class=["'][^"']*(gmail_quote|gmail_attr)|<blockquote|<div[^>]*id=["']?(appendonsend|divRplyFwdMsg)/i);
  return (cut >= 0 ? html.slice(0, cut) : html)
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(div|p|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

export function ownWords(body: string): string {
  if (/<(div|p|br|span|html)\b/i.test(body)) body = htmlToText(body);
  // A reply header can sit mid-line when the client wrapped it; cut there too.
  const inline = body.search(/\bOn [^\n]{5,200}? wrote:|-{5,} ?Forwarded message|-{2,} ?Original Message/i);
  if (inline >= 0) body = body.slice(0, inline);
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

/** Google's API returns the odd 5xx or rate limit; try a call up to three times before giving up. */
async function withRetry<T>(f: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      if (i >= tries || !/\b(5\d\d|429)\b|circuit breaker|rateLimit/i.test(String((e as Error)?.message ?? e))) throw e;
      await Bun.sleep(2000 * i);
    }
  }
}

export async function collectGmail(win: Window, s: SourceSettings): Promise<AmbientRecord[]> {
  if (!s.handle) throw new Error("gmail: set your own address first (ambient harvest --handle gmail=<you@example.com>)");
  const acct = ["--account", s.handle];
  const found = parseJson<any>("gog", await withRetry(() => gog("gmail.messages.search", [...acct, `from:me newer_than:${daysIn(win)}d`, "--all", "--max", "500"])));
  const out: AmbientRecord[] = [];
  for (const hit of arr(found, "messages", "threads", "results")) {
    const id = hit.id ?? hit.messageId;
    if (!id) continue;
    // A message can vanish between search and read (deleted draft, undone send): skip it, don't fail the source.
    const got = await withRetry(() => gog("gmail.get", [...acct, String(id), "--format", "full"])).catch((e) => {
      if (/404|notFound|not found/i.test(String(e?.message ?? e))) return null;
      throw e;
    });
    if (got === null) continue;
    const m = parseJson<any>("gog", got);
    // gog returns { message, headers, body }: the decoded body and headers sit beside the raw message.
    const r = gmailRecord(m?.message ? { ...m.message, ...(m.headers ?? {}), body: m.body } : m, s.handle);
    if (r && inWindow(win, r.ts)) out.push(r);
  }
  return out;
}

export function whatsappRecord(m: any): AmbientRecord | null {
  const fromMe = m.from_me ?? m.fromMe ?? m.FromMe ?? m.is_from_me;
  if (fromMe !== true && fromMe !== 1) return null;
  const text = String(m.text ?? m.body ?? m.Text ?? m.message ?? m.MediaCaption ?? "").trim();
  const ts = m.timestamp ?? m.ts ?? m.Timestamp ?? m.time;
  if (!text || !ts) return null;
  const iso = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts).toISOString();
  return { source: "whatsapp", id: String(m.id ?? m.ID ?? m.MsgID ?? m.msg_id), ts: iso, author: "self", kind: "sent-message", text, thread: String(m.chat ?? m.chat_jid ?? m.ChatJID ?? "") };
}

export async function collectWhatsapp(win: Window): Promise<AmbientRecord[]> {
  const raw = parseJson<any>("wacli", await wacli("messages.list", ["--from-me", "--after", isoDate(win.since), "--before", isoDate(new Date(win.until.getTime() + 86_400_000)), "--limit", "2000", "--asc"]));
  // wacli 0.27 wraps results as { success, data: { messages } }.
  return arr(raw?.data ?? raw, "messages", "data", "results").map(whatsappRecord).filter((r): r is AmbientRecord => !!r && inWindow(win, r.ts));
}

export const gmail: Adapter = {
  source: "gmail",
  label: "Gmail (your own sent messages)",
  defaultEnabled: false,
  available: (s) => gogAccountReadOnly(s.handle, "gmail"),
  collect: collectGmail,
};

export const whatsapp: Adapter = {
  source: "whatsapp",
  label: "WhatsApp (your own messages; unofficial linked device)",
  defaultEnabled: false,
  async available() {
    if (!which("wacli")) return { ok: false, missing: "wacli is not installed: ambient setup --source whatsapp" };
    const st = parseJson<any>("wacli", await wacli("auth.status", []).catch(() => "{}"));
    return st?.data?.authenticated
      ? { ok: true }
      : { ok: false, missing: "WhatsApp is not paired: ambient setup --source whatsapp" };
  },
  collect: (win) => collectWhatsapp(win),
};
