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
  /** Folders only: the folders the person added. */
  folders?: FolderEntry[];
}

export interface FolderEntry {
  /** Absolute path. Kept in the local config only, never in a record or an extract. */
  path: string;
  /** Read whatever the date, newest first, up to a cap. */
  pinned?: boolean;
  /** Glob patterns, matched against paths inside the folder and against names. */
  exclude?: string[];
}

/** What a source can return besides its records: notes for the harvest report. */
export interface CollectResult {
  records: AmbientRecord[];
  /** Plain sentences for the report, e.g. "3 files were skipped". */
  notes?: string[];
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
  collect(win: Window, settings: SourceSettings): Promise<AmbientRecord[] | CollectResult>;
  /** Records this returns true for are kept even when dated before the window (pinned folders). */
  keepOutsideWindow?(r: AmbientRecord): boolean;
}
