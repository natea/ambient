import type { Adapter } from "./types.ts";
import { claudeCode } from "./claude-code.ts";
import { granola } from "./granola.ts";
import { chrome } from "./chrome.ts";
import { gcal } from "./gcal.ts";
import { x, reddit } from "./social.ts";
import { linkedin } from "./linkedin.ts";
import { gmail, whatsapp } from "./messages.ts";
import { slack } from "./slack.ts";
import { folders } from "./folders.ts";

/** Every supported source. A source missing here would be silently skipped, so all are listed. */
export const ADAPTERS: Adapter[] = [claudeCode, granola, chrome, gcal, x, reddit, linkedin, gmail, whatsapp, slack, folders];

/** Sources the spec names that have no v0 adapter yet. They are reported, not hidden. */
export const NOT_YET: Record<string, string> = {
  "claude-ai": "claude.ai export import is not built yet (v1: DataConnect export connector)",
};
