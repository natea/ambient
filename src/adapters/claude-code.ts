// Claude Code: the person's own turns and session titles from ~/.claude/projects/*/*.jsonl.
// Assistant output and tool output are never stored.

import { readdirSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename } from "node:path";
import type { AmbientRecord } from "../record.ts";
import { inWindow, type Window } from "../window.ts";
import type { Adapter } from "./types.ts";

export const projectsDir = () => process.env.AMBIENT_CLAUDE_PROJECTS ?? join(homedir(), ".claude", "projects");

/** Pull the person's typed text out of a user line, or null if it is tool output or harness noise. */
export function userText(line: any): string | null {
  if (line?.type !== "user" || line.isMeta || line.isSidechain) return null;
  const c = line.message?.content;
  let text: string;
  if (typeof c === "string") text = c;
  else if (Array.isArray(c)) {
    if (c.some((p: any) => p?.type === "tool_result")) return null;
    text = c.filter((p: any) => p?.type === "text").map((p: any) => p.text).join("\n");
  } else return null;
  // Slash commands: keep only the arguments the person typed.
  const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/);
  if (/<command-(name|message)>/.test(text)) text = args?.[1] ?? "";
  text = text
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "")
    .replace(/<local-command-[a-z]+>[\s\S]*?<\/local-command-[a-z]+>/g, "")
    .replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, "[pasted content]")
    .replace(/<task-notification>[\s\S]*?<\/task-notification>/g, "")
    .replace(/\[Image[^\]]*\]/g, "[image]")
    .trim();
  if (!text || text.startsWith("[Request interrupted")) return null;
  return text;
}

export async function collectClaudeCode(win: Window, root = projectsDir()): Promise<AmbientRecord[]> {
  if (!existsSync(root)) return [];
  const out: AmbientRecord[] = [];
  for (const project of readdirSync(root)) {
    const pdir = join(root, project);
    let files: string[];
    try { files = readdirSync(pdir).filter((f) => f.endsWith(".jsonl")); } catch { continue; }
    for (const f of files) {
      const path = join(pdir, f);
      if (statSync(path).mtime < win.since) continue; // untouched since the window opened
      const session = basename(f, ".jsonl");
      let title: string | undefined;
      let lastTs: string | undefined;
      let n = 0;
      const text = await Bun.file(path).text();
      for (const raw of text.split("\n")) {
        if (!raw) continue;
        let line: any;
        try { line = JSON.parse(raw); } catch { continue; }
        if (line.type === "custom-title" && line.customTitle) title = line.customTitle;
        if (line.type === "summary" && line.summary && !title) title = line.summary;
        const t = userText(line);
        if (!t || !line.timestamp || !inWindow(win, line.timestamp)) continue;
        lastTs = line.timestamp;
        out.push({
          source: "claude-code", id: line.uuid ?? `${session}:${n}`, ts: line.timestamp,
          author: "self", kind: "user-turn", text: t, thread: session,
        });
        n++;
      }
      if (n > 0 && title)
        out.push({
          source: "claude-code", id: `${session}:title`, ts: lastTs!, author: "self",
          kind: "session-title", title, text: title, thread: session,
        });
    }
  }
  return out;
}

export const claudeCode: Adapter = {
  source: "claude-code",
  label: "Claude Code sessions",
  defaultEnabled: true,
  async available() {
    return existsSync(projectsDir())
      ? { ok: true }
      : { ok: false, missing: `no Claude Code transcripts at ${projectsDir()}` };
  },
  collect: (win) => collectClaudeCode(win),
};
