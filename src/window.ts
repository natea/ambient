export interface Window {
  since: Date;
  until: Date;
}

/** Default window is the last 14 days, ending now (personal-context-harvest spec). */
export function makeWindow(opts: { days?: number; since?: string; until?: string; now?: Date } = {}): Window {
  const until = opts.until ? endOfDay(new Date(opts.until)) : opts.now ?? new Date();
  const since = opts.since
    ? new Date(opts.since)
    : startOfDay(new Date(until.getTime() - (opts.days ?? 14) * 86_400_000));
  return { since, until };
}

export const inWindow = (w: Window, ts: string | Date): boolean => {
  const t = typeof ts === "string" ? new Date(ts) : ts;
  return !Number.isNaN(t.getTime()) && t >= w.since && t <= w.until;
};

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const endOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
export const daysIn = (w: Window) => Math.max(1, Math.ceil((w.until.getTime() - w.since.getTime()) / 86_400_000));
