// The one record shape every adapter emits (design decision 3).

export type Author = "self" | "other";

export interface AmbientRecord {
  /** Source key, e.g. "claude-code", "granola", "chrome", "gcal". */
  source: string;
  /** Stable id within the source. Never leaves the device. */
  id: string;
  /** ISO 8601 timestamp. */
  ts: string;
  author: Author;
  /** Source-specific kind, e.g. "user-turn", "session-title", "event", "page-day". */
  kind: string;
  title?: string;
  text: string;
  url?: string;
  thread?: string;
}

export const SOURCES = [
  "claude-code",
  "claude-ai",
  "granola",
  "chrome",
  "gcal",
  "x",
  "reddit",
  "linkedin",
  "gmail",
  "whatsapp",
  "slack",
  "folders",
] as const;
export type SourceKey = (typeof SOURCES)[number];
