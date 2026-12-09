import type { AmbientRecord, SourceKey } from "../record.ts";
import type { Window } from "../window.ts";

export interface SourceSettings {
  enabled: boolean;
  /** Own handle for social sources. */
  handle?: string;
  /** Message sources only: include other people's messages as thread context (never shared). */
  threadContext?: boolean;
  /** Slack only: workspaces the person enabled after the policy note. Others are never read. */
  workspaces?: string[];
}

export interface Availability {
  ok: boolean;
  /** What is missing when not ok, e.g. "wacli is not installed". */
  missing?: string;
}

export interface Adapter {
  source: SourceKey;
  label: string;
  /** Off unless the person turns it on. */
  defaultEnabled: boolean;
  available(settings: SourceSettings): Promise<Availability>;
  collect(win: Window, settings: SourceSettings): Promise<AmbientRecord[]>;
}
