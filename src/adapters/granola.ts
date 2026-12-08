// Granola: meeting titles, the person's own typed notes, and the meeting summary, via granola-pp-cli.

import type { AmbientRecord } from "../record.ts";
import { run, parseJson, which } from "../exec.ts";
import { inWindow, isoDate, type Window } from "../window.ts";
import type { Adapter } from "./types.ts";

const BIN = "granola-pp-cli";
const HINT = "Sign into the Granola desktop app and allow Keychain access, then run `granola-pp-cli sync`.";
const G = ["--no-input", "--no-color"];

interface Meeting { id: string; title: string; started_at: string }

/** Flatten a panel payload of unknown shape into plain text. */
function panelText(p: unknown): string {
  if (p == null) return "";
  if (typeof p === "string") return p;
  if (Array.isArray(p)) return p.map(panelText).filter(Boolean).join("\n");
  if (typeof p === "object") {
    const o = p as Record<string, unknown>;
    for (const k of ["markdown", "content_markdown", "text", "content", "summary"])
      if (typeof o[k] === "string" && (o[k] as string).trim()) return o[k] as string;
    return Object.values(o).map(panelText).filter(Boolean).join("\n");
  }
  return "";
}

export async function collectGranola(win: Window): Promise<AmbientRecord[]> {
  await run(BIN, ["sync", ...G], { hint: HINT });
  const list = parseJson<Meeting[] | null>(BIN,
    await run(BIN, ["meetings", "list", "--since", isoDate(win.since), "--until", isoDate(win.until), "--json", ...G], { hint: HINT }),
  ) ?? [];
  const out: AmbientRecord[] = [];
  for (const m of list) {
    if (!inWindow(win, m.started_at)) continue;
    out.push({ source: "granola", id: `${m.id}:title`, ts: m.started_at, author: "self", kind: "meeting-title", title: m.title, text: m.title, thread: m.id });
    const notes = (await run(BIN, ["notes-show", m.id, ...G]).catch(() => "")).trim();
    if (notes) out.push({ source: "granola", id: `${m.id}:notes`, ts: m.started_at, author: "self", kind: "meeting-notes", title: m.title, text: notes, thread: m.id });
    const panel = await run(BIN, ["panel", "get", m.id, "--json", ...G]).then((s) => panelText(JSON.parse(s))).catch(() => "");
    if (panel.trim()) out.push({ source: "granola", id: `${m.id}:summary`, ts: m.started_at, author: "self", kind: "meeting-summary", title: m.title, text: panel.trim(), thread: m.id });
  }
  return out;
}

export const granola: Adapter = {
  source: "granola",
  label: "Granola meetings",
  defaultEnabled: true,
  async available() {
    return which(BIN) ? { ok: true } : { ok: false, missing: `${BIN} is not installed` };
  },
  collect: (win) => collectGranola(win),
};
