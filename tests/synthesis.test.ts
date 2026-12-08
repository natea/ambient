import { test, expect } from "bun:test";
import { synthesize, validateReport, synthesisPrompt, reportMarkdown } from "../src/synthesis.ts";
import type { SharedRow } from "../src/share.ts";

// Four people, five items each: plenty of possible pairings (well over 20).
const people = ["Ana", "Ben", "Cy", "Dee"];
const rows: SharedRow[] = people.flatMap((p, i) =>
  ["projects", "interests", "offers", "needs", "open_questions"].map((s, j) => ({
    id: `r${i}${j}`, participant: p, section: s, text: `${p} ${s} item`, prompt_version: "v1", producer: "Claude", shared_at: "2026-12-10T00:00:00Z",
  })));

const opp = (n: number, a: string, b: string, ra: string, rb: string) =>
  ({ rank: n, text: `Opportunity ${n}`, participants: [a, b], rows: [ra, rb], commitment_test: { step: "Agree to a 30-minute call", by: "2026-12-30" } });

const good = {
  prompt_version: "v1", focus: "Fractal Clubhouse uses",
  overlaps: [{ text: "Both like venues", participants: ["Ana", "Ben"], rows: ["r01", "r11"] }],
  differences: [], connections: [],
  opportunities: [opp(1, "Ana", "Cy", "r02", "r23"), opp(2, "Ben", "Dee", "r12", "r33"), opp(3, "Ana", "Dee", "r03", "r32")],
  collective: { text: "Monthly build night", participants: people, rows: ["r03", "r13", "r23", "r33"], commitment_test: { step: "Put $10 toward snacks", by: "2027-01-15" } },
};

test("many possible pairings still yield at most 3 opportunities plus exactly 1 collective, with sources", async () => {
  const tooMany = { ...good, opportunities: [1, 2, 3, 4, 5].map((n) => opp(n, "Ana", "Ben", "r00", "r10")) };
  const v = validateReport(tooMany, rows, "Fractal Clubhouse uses");
  expect(v.ok).toBe(false);
  if (!v.ok) expect(v.errors).toContain("opportunities: 5 given; at most 3");

  const replies = ["```json\n" + JSON.stringify(tooMany) + "\n```", "```json\n" + JSON.stringify(good) + "\n```"];
  const llm = { name: "fake", complete: async () => replies.shift()! };
  const r = await synthesize(llm, rows, { focus: "Fractal Clubhouse uses" });
  expect(r.opportunities.length).toBeLessThanOrEqual(3);
  expect(r.collective.participants).toEqual(people);
  expect(r.opportunities.every((o) => o.rows.length > 0 && o.commitment_test.by)).toBe(true);
  expect(reportMarkdown(r, rows)).toContain("Commitment test: Agree to a 30-minute call By 2026-12-30.");
});

test("attribution: a finding can't cite a withdrawn row or someone not named", () => {
  const bad = { ...good, overlaps: [{ text: "x", participants: ["Ana"], rows: ["r11", "r99"] }] };
  const v = validateReport(bad, rows, "Fractal Clubhouse uses");
  expect(v.ok).toBe(false);
  if (!v.ok) {
    expect(v.errors).toContain("overlaps 1: row r11 belongs to Ben, who isn't named");
    expect(v.errors).toContain("overlaps 1: row r99 doesn't exist (withdrawn or invented)");
  }
});

test("the prompt carries the focus, rows, and caps", () => {
  const p = synthesisPrompt(rows, "Fractal Clubhouse uses");
  expect(p).toContain("Focus: Fractal Clubhouse uses");
  expect(p).toContain("**r00** (Ana, projects)");
  expect(p).toContain("at most 3");
});
