import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// The pilot page is one HTML file with inline script. Pull out the list parser and run it here.
const html = readFileSync(new URL("../pilot-page/template.html", import.meta.url), "utf8");
const src = html.slice(html.indexOf("// parse-list:start"), html.indexOf("// parse-list:end"));
const parseList = new Function(`${src}; return parseList;`)() as (t: string, leak: (s: string) => string[]) => { section?: string; text: string; problems: string[] }[];
const leakOf = (t: string) => (/@|https?:\/\//.test(t) ? ["an email address or link"] : []);

describe("pilot page: paste a list", () => {
  test("labels map to sections, and bullets, numbers and bold labels are tolerated", () => {
    const rows = parseList([
      "Offer: I could teach a beginner class on home networking.",
      "- Need: I'm looking for a co-host for a monthly dinner.",
      "2. **Idea:** What if we ran a tool library out of the clubhouse?",
      "Question: How do people here split costs for shared things?",
      "",
      "Interests: Community gardens and composting.",
      "Project: A small app that turns meeting notes into tasks.",
    ].join("\n"), leakOf);
    expect(rows.map((r) => r.section)).toEqual(["offers", "needs", "provocations", "open_questions", "interests", "projects"]);
    expect(rows[2]!.text).toBe("What if we ran a tool library out of the clubhouse?");
    expect(rows.every((r) => r.problems.length === 0)).toBe(true);
  });

  test("a line without a label, a leak or an overlong item is flagged, not added", () => {
    const rows = parseList(["I like bikes.", "Offer: email me at someone@example.com", "Need: " + "x".repeat(401)].join("\n"), leakOf);
    expect(rows[0]!.section).toBeUndefined();
    expect(rows[0]!.problems[0]).toContain("no label");
    expect(rows[1]!.problems).toContain("contains an email address or link");
    expect(rows[2]!.problems).toContain("is longer than 400 characters");
  });

  test("a label on its own line applies to the lines under it", () => {
    const rows = parseList(["## Offers", "- I could run a soldering night.", "**What I need:**", "1. A second host for it.", "Idea: What if we met at the clubhouse?"].join("\n"), leakOf);
    expect(rows.map((r) => [r.section, r.text])).toEqual([["offers", "I could run a soldering night."], ["needs", "A second host for it."], ["provocations", "What if we met at the clubhouse?"]]);
    expect(rows.every((r) => r.problems.length === 0)).toBe(true);
  });

  test("only the first 12 lines can be added", () => {
    const rows = parseList(Array.from({ length: 14 }, (_, i) => `Interest: thing ${i}`).join("\n"), leakOf);
    expect(rows.filter((r) => !r.problems.length)).toHaveLength(12);
  });
});
