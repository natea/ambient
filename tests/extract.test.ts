import { test, expect } from "bun:test";
import { buildExtracts } from "../src/extract.ts";
import { findLeaks, sensitiveTopics } from "../src/scrub.ts";
import { R, fixtureStore } from "./fixtures/records.ts";

test("extracts hold no file paths, record ids, emails or URLs, and never other people's words", async () => {
  const { store, harvestId } = fixtureStore();
  const xs = await buildExtracts(store, harvestId);
  const all = xs.map((x) => x.text).join("\n");
  expect(findLeaks(all)).toEqual([]);
  expect(all).not.toContain("THEIR PRIVATE WORDS");
  expect(xs.map((x) => x.source).sort()).toEqual(["chrome", "claude-code", "claude-code", "claude-code"]);
});

test("a health-related extract is flagged and starts excluded", async () => {
  const { store, harvestId } = fixtureStore();
  const xs = await buildExtracts(store, harvestId);
  const mri = xs.find((x) => x.text.includes("MRI"))!;
  expect(mri.sensitive).toContain("health");
  expect(mri.included).toBe(false);
});

test("sensitive topics", () => {
  expect(sensitiveTopics("refinancing the mortgage")).toEqual(["finances"]);
  expect(sensitiveTopics("refactor the parser")).toEqual([]);
});

test("named people: verbs plus a name, or an @handle; products are not people", () => {
  expect(sensitiveTopics("lunch with Priya about the venue")).toContain("named people");
  expect(sensitiveTopics("ask @jdoe for the deck")).toContain("named people");
  expect(sensitiveTopics("pair with Claude on the parser")).not.toContain("named people");
  expect(sensitiveTopics("deploy to Vercel")).not.toContain("named people");
});

test("image refs are not leaked", () => {
  expect(findLeaks("see ref=image_0d91a486-77d6-41a2-8328-395213580535").length).toBeGreaterThan(0);
});

test("only over-long extracts go to the LLM, and its output is scrubbed again", async () => {
  const { store, harvestId } = fixtureStore();
  store.putRecords([R({ source: "granola", id: "g1", thread: "m1", kind: "meeting-notes", title: "Planning",
    text: Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ") })], harvestId);
  const calls: string[] = [];
  const llm = { name: "fake", complete: async (p: string) => { calls.push(p); return "- Planned the venue; mail me at x@y.com"; } };
  const xs = await buildExtracts(store, harvestId, { llm });
  expect(calls).toHaveLength(1);
  const g = xs.find((x) => x.source === "granola")!;
  expect(g.text).toBe("Planned the venue; mail me at [email address]");
});
