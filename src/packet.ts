// The context packet: one Markdown document, the same text for the handoff and the built-in digest.

import type { Extract } from "./extract.ts";
import { PROMPT_VERSION, handoffHeader, reducePrompt, schemaText } from "./prompts.ts";
import { findLeaks } from "./scrub.ts";

export const DEFAULT_PACKET_WORDS = 8000;

const SOURCE_NAMES: Record<string, string> = {
  "claude-code": "AI coding sessions", "claude-ai": "AI chats", granola: "Meetings", chrome: "Browsing",
  gcal: "Calendar", x: "X posts", reddit: "Reddit", linkedin: "LinkedIn", gmail: "Email I sent", whatsapp: "WhatsApp messages I sent", slack: "Slack messages I sent",
  folders: "My documents",
};

export interface Packet {
  text: string;
  promptVersion: string;
  /** Packet id (e1...) -> local extract id (x12). Stays on the device. */
  idMap: Record<string, string>;
  words: number;
}

export const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

export class PacketTooLarge extends Error {
  constructor(public words: number, public limit: number, public perSource: Record<string, number>) {
    super(`The packet would be ${words} words (prompt included); the limit is ${limit}. Words per source: ` +
      Object.entries(perSource).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(", "));
  }
}

/** Repeats the hard rules after the extracts, where a long packet would otherwise bury them. */
export const FINAL_CHECK = [
  "## Before you reply",
  "",
  "The import rejects the whole reply if any of these fail, so check each one:",
  "",
  `- \`prompt_version\` is "${PROMPT_VERSION}".`,
  "- Each section has at most 5 items, and each item is one or two sentences. An open question is one question, not a list of them.",
  "- There are 8 to 12 provocations, each exactly one sentence, each with `kind` and `ties_to`.",
  "- Every item and provocation cites extract ids from above, like `[\"e3\"]`.",
  "- The digest is one ```json block that follows the schema.",
].join("\n");

export function perSourceWords(xs: Extract[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const x of xs) m[x.source] = (m[x.source] ?? 0) + x.words;
  return m;
}

/** Build the packet from included extracts only. Throws PacketTooLarge rather than cutting silently. */
export function buildPacket(extracts: Extract[], opts: { limit?: number; missing?: string[]; window?: string } = {}): Packet {
  const xs = extracts.filter((x) => x.included);
  const limit = opts.limit ?? DEFAULT_PACKET_WORDS;

  const idMap: Record<string, string> = {};
  const bySource = new Map<string, string[]>();
  xs.forEach((x, i) => {
    const pid = `e${i + 1}`;
    idMap[pid] = x.id;
    bySource.set(x.source, [...(bySource.get(x.source) ?? []), `- **${pid}** ${x.text}`]);
  });

  const parts = [
    handoffHeader().trim(),
    "",
    `Prompt version: ${PROMPT_VERSION}${opts.window ? `. Window: ${opts.window}` : ""}.`,
    ...(opts.missing?.length ? [`Sources missing from this packet: ${opts.missing.join(", ")}.`] : []),
    "",
    reducePrompt().trim(),
    "",
    "## Schema",
    "",
    "```json",
    schemaText().trim(),
    "```",
    "",
    "## Extracts",
    "",
    ...[...bySource.entries()].flatMap(([src, lines]) => [`### ${SOURCE_NAMES[src] ?? src}`, "", ...lines, ""]),
    FINAL_CHECK,
  ];
  const text = parts.join("\n");
  const total = wordCount(text);
  if (total > limit) throw new PacketTooLarge(total, limit, perSourceWords(xs));
  const leaks = findLeaks(xs.map((x) => x.text).join("\n"));
  if (leaks.length) throw new Error(`refusing to build a packet: extracts contain ${leaks.map((l) => l.kind).join(", ")}`);
  return { text, promptVersion: PROMPT_VERSION, idMap, words: total };
}
