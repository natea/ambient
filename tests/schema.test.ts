import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateDigest, extractJson, sentences } from "../src/schema.ts";
import { PROMPT_VERSION, reducePrompt, mapPrompt, handoffHeader, schemaText } from "../src/prompts.ts";

const sample = readFileSync(join(import.meta.dir, "fixtures", "sample-reply.md"), "utf8");

test("prompts are versioned and present", () => {
  expect(PROMPT_VERSION).toBe("v1");
  for (const p of [reducePrompt(), mapPrompt(), handoffHeader()]) expect(p.length).toBeGreaterThan(200);
  expect(JSON.parse(schemaText()).properties.prompt_version.const).toBe(PROMPT_VERSION);
});

test("a hand-written sample reply validates", () => {
  const r = validateDigest(extractJson(sample));
  expect(r.ok ? [] : r.errors).toEqual([]);
});

test("caps and rules are enforced", () => {
  const d = extractJson(sample) as any;
  d.sections.offers = Array.from({ length: 7 }, () => ({ text: "x.", sources: ["e1"] }));
  d.provocations = d.provocations.map((p: any) => ({ ...p, kind: "match" }));
  const r = validateDigest(d);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.errors).toContain('section "offers" has 7 items; the cap is 5');
    expect(r.errors.some((e) => e.includes("go beyond need-offer matching"))).toBe(true);
  }
});

test("sentence count ignores common abbreviations but still counts real sentences", () => {
  expect(sentences("Ask Dr. Lee about it, e.g. at the Jan. meeting.")).toBe(1);
  expect(sentences("Is it worth it? Or should you wait? Who decides?")).toBe(3);
  expect(sentences("You build tools. You share them.")).toBe(2);
});
