import type { Adapter, SourceSettings } from "./adapters/types.ts";
import { ADAPTERS, NOT_YET } from "./adapters/index.ts";
import type { Store } from "./store.ts";
import type { Window } from "./window.ts";
import { isoDate } from "./window.ts";

export type SourceStatus = "ok" | "failed" | "unavailable" | "off";

export interface SourceReport {
  source: string;
  label: string;
  status: SourceStatus;
  records: number;
  /** Claude Code: distinct sessions; others: distinct threads where meaningful. */
  sessions?: number;
  error?: string;
  /** Things the person should know about a source that still worked, e.g. skipped files. */
  notes?: string[];
}

export interface HarvestReport {
  id: string;
  since: string;
  until: string;
  sources: SourceReport[];
}

/**
 * Records whose ts falls outside the window never reach the store (personal-context-harvest spec),
 * except older documents from a pinned folder, which the source vouches for with keepOutsideWindow.
 */
/** Called as each source starts and finishes, so a long harvest is not silent. */
export type Progress = (line: string) => void;

export async function harvest(store: Store, win: Window, settings: Record<string, SourceSettings>, adapters: Adapter[] = ADAPTERS, progress: Progress = () => {}): Promise<HarvestReport> {
  const id = `h-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const report: HarvestReport = { id, since: isoDate(win.since), until: isoDate(win.until), sources: [] };
  for (const a of adapters) {
    const s = settings[a.source] ?? { enabled: a.defaultEnabled };
    const base = { source: a.source, label: a.label, records: 0 };
    if (!s.enabled) { report.sources.push({ ...base, status: "off" }); continue; }
    const t0 = Date.now();
    const secs = () => `${Math.round((Date.now() - t0) / 1000)}s`;
    progress(`  ${a.source}: reading${a.source === "slack" && s.workspaces?.length ? ` ${s.workspaces.join(", ")}` : ""}...`);
    const av = await a.available(s).catch((e) => ({ ok: false, missing: String(e?.message ?? e) }));
    if (!av.ok) { report.sources.push({ ...base, status: "unavailable", error: av.missing }); progress(`  ${a.source}: unavailable (${av.missing})`); continue; }
    try {
      const got = await a.collect(win, s);
      const { records, notes } = Array.isArray(got) ? { records: got, notes: [] } : got;
      const recs = records.filter((r) => {
        const t = new Date(r.ts);
        return (t >= win.since && t <= win.until) || (t < win.since && !!a.keepOutsideWindow?.(r));
      });
      store.putRecords(recs, id);
      const threads = new Set(recs.map((r) => r.thread).filter(Boolean));
      report.sources.push({ ...base, status: "ok", records: recs.length, ...(threads.size ? { sessions: threads.size } : {}), ...(notes?.length ? { notes } : {}) });
      progress(`  ${a.source}: ${recs.length} records (${secs()})`);
    } catch (e: any) {
      const error = String(e?.message ?? e).split("\n")[0]!.slice(0, 300);
      report.sources.push({ ...base, status: "failed", error });
      progress(`  ${a.source}: FAILED after ${secs()}: ${error}`);
    }
  }
  for (const [src, why] of Object.entries(NOT_YET))
    if (settings[src]?.enabled) report.sources.push({ source: src, label: src, status: "unavailable", records: 0, error: why });
  store.db.query("INSERT INTO harvests (id, started_at, since, until, report) VALUES (?,?,?,?,?)")
    .run(id, new Date().toISOString(), report.since, report.until, JSON.stringify(report));
  return report;
}

export function formatReport(r: HarvestReport): string {
  const w = Math.max(...r.sources.map((s) => s.source.length));
  const lines = [`Harvest ${r.id}  window ${r.since} to ${r.until}`, ""];
  for (const s of r.sources) {
    const detail =
      s.status === "ok" ? `${s.records} records${s.sessions !== undefined ? `, ${s.sessions} ${s.source === "claude-code" ? "sessions" : "threads"}` : ""}`
      : s.status === "off" ? "off" : `${s.status.toUpperCase()}: ${s.error}`;
    lines.push(`  ${s.source.padEnd(w)}  ${detail}`);
    for (const n of s.notes ?? []) lines.push(`  ${"".padEnd(w)}  ${n}`);
  }
  const missing = r.sources.filter((s) => s.status === "failed" || s.status === "unavailable").map((s) => s.source);
  if (missing.length) lines.push("", `Missing from this harvest (the digest will say so): ${missing.join(", ")}`);
  return lines.join("\n");
}

export const missingSources = (r: HarvestReport) =>
  r.sources.filter((s) => s.status === "failed" || s.status === "unavailable").map((s) => s.source);
