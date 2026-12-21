import { describe, expect, test } from "bun:test";
import {
  analysisPrompt, briefPrompt, categories, checkAnalysis, checkBrief, checkIdeas, checkRunOfShow, ideasPrompt,
  removePassages, runOfShow, transcriptTimes, type Analysis, type Brief, type IdeaSet,
} from "../src/session.ts";

const transcript = [
  "[08:00:01] Speaker A: Hello, everyone.",
  "[08:00:10] Speaker B: I'd never have time to organize a carpool, but I'd join one.",
  "[08:00:30] Speaker C: Please leave this part out.",
].join("\n\n");
const times = transcriptTimes(transcript);

const cats = categories().categories;
const LEVELS_5 = ["obvious", "stretch", "stretch", "bold", "absurd"] as const;
const goodSet = (): IdeaSet => ({
  prompt_version: "provocations.v1", categories_version: "categories.v1", community: "Fractal Boston", inputs: ["dna-brief.v1"],
  ideas: cats.flatMap((c) => LEVELS_5.map((level, i) => ({ category: c.id, level, text: `What if Fractal Boston tried idea ${i}${c.id === "clubhouse" ? " at the Clubhouse" : ""}?` }))),
});

describe("session kit checks", () => {
  test("categories v1: 10 categories", () => {
    expect(categories().version).toBe("categories.v1");
    expect(cats).toHaveLength(10);
  });

  test("run-of-show v1 adds up to 60 to 75 minutes and has the required parts", () => {
    const r = runOfShow();
    const total = r.segments.reduce((n, s) => n + s.minutes, 0);
    expect(total).toBeGreaterThanOrEqual(60);
    expect(total).toBeLessThanOrEqual(75);
    expect(checkRunOfShow(r)).toEqual([]);
    expect(checkRunOfShow({ ...r, segments: r.segments.slice(0, 3) })[0]).toContain("not 60 to 75");
  });

  test("a well-formed set of 50 passes", () => {
    expect(checkIdeas(goodSet(), cats, "the Fractal Clubhouse")).toEqual([]);
  });

  test("the set must be exactly 50, with obvious and absurd ideas in every category, one sentence each", () => {
    const s = goodSet();
    s.ideas = s.ideas.filter((i) => !(i.category === "play" && i.level === "absurd"));
    s.ideas[0]!.text = "What if Fractal Boston met. Then talked?";
    s.ideas[1]!.text = "Members could swap books.";
    const p = checkIdeas(s, cats);
    expect(p).toContain("ideas: 49 ideas, not exactly 50");
    expect(p).toContain('ideas: category "play" has no absurd idea');
    expect(p.some((x) => x.includes("#1 is not one sentence"))).toBe(true);
    expect(p.some((x) => x.includes('#2 doesn\'t start with "What if Fractal Boston"'))).toBe(true);
  });

  test("if the brief mentions the Clubhouse, an idea must too", () => {
    const s = goodSet();
    s.ideas = s.ideas.map((i) => ({ ...i, text: i.text.replace(" at the Clubhouse", "") }));
    expect(checkIdeas(s, cats, "We talked about the Clubhouse.")).toContain("ideas: the brief mentions the Clubhouse but no idea does");
  });

  test("brief points must cite a known source, and transcript cites must be real times", () => {
    const b: Brief = {
      version: "dna-brief.v1", community: "Fractal Boston",
      sources: [{ id: "web:values", label: "Values", url: "https://fractal.boston/values", kind: "public" }, { id: "call", label: "Call", kind: "transcript" }],
      sections: ["People", "Values", "Interests", "Strengths", "Culture", "Already tried or discussed"].map((heading) => ({ heading, points: [{ text: "A point.", cites: ["web:values"] }] })),
    };
    expect(checkBrief(b, times)).toEqual([]);
    b.sections[0]!.points.push({ text: "No cite.", cites: [] }, { text: "Bad time.", cites: ["call@09:99:99"] }, { text: "Mail me at a@b.co", cites: ["call@08:00:10"] }, { text: "Unknown.", cites: ["web:nope"] });
    const p = checkBrief(b, times);
    expect(p).toContain("brief: People point 2 cites no source");
    expect(p.some((x) => x.includes("point 3") && x.includes("not a time in the transcript"))).toBe(true);
    expect(p).toContain("brief: People point 4 contains an email address or link");
    expect(p).toContain('brief: People point 5 cites unknown source "web:nope"');
  });

  test("analysis: every finding cites a real passage, at most 10 opportunities", () => {
    const f = { text: "Speaker B would join a carpool but wouldn't organize one.", cites: ["08:00:10"] };
    const a: Analysis = {
      prompt_version: "session-analysis.v1", expressed_interests: [f], implied_interests: [f], asymmetries: [], transformed_ideas: [], opportunities: [f],
      evaluation: { surprise: [], generativity: [f], actionable_curiosity: [], best_activities: [f] }, recommendation: "Try it with two small groups.",
    };
    expect(checkAnalysis(a, times)).toEqual([]);
    a.opportunities = Array.from({ length: 11 }, () => f);
    a.implied_interests = [{ text: "Made up.", cites: [] }, { text: "Wrong time.", cites: ["07:00:00"] }];
    const p = checkAnalysis(a, times);
    expect(p).toContain("analysis: 11 opportunities, more than 10");
    expect(p).toContain("analysis: implied_interests[0] cites no passage");
    expect(p).toContain('analysis: implied_interests[1] cites "07:00:00", which is not a time in the transcript');
  });

  test("a removed passage is absent from the analysis input", () => {
    const cut = removePassages(transcript, ["08:00:30"]);
    expect(cut).not.toContain("leave this part out");
    expect(cut).toContain("[08:00:10]");
    expect(analysisPrompt({ community: "Fractal Boston", transcript: cut, ideas: "(none)" })).not.toContain("leave this part out");
  });

  test("the prompts fill every placeholder", () => {
    const b = briefPrompt({ community: "Fractal Boston", publicFacts: "facts", transcript, digestItems: "(none)" });
    const i = ideasPrompt({ community: "Fractal Boston", brief: "{}" });
    for (const p of [b, i, analysisPrompt({ community: "Fractal Boston", transcript, ideas: "(none)" })]) expect(p).not.toMatch(/\{\{\w+\}\}/);
    expect(i).toContain("`clubhouse`: The Clubhouse");
    expect(i).toContain("categories.v1");
  });
});
