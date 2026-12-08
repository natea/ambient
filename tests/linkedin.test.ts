import { test, expect } from "bun:test";
import { parsePosts, linkedinRecords, relTs } from "../src/adapters/linkedin.ts";
import { makeWindow } from "../src/window.ts";

// Made-up activity text in the shape the scraper returns.
const ACTIVITY = `Pat Example

All activity
Posts

Feed post

Pat Example

 
 • You

Builder of things

5d • 

Co-organizing the meetup on Monday with a great lineup.

Thanks to our sponsors!
… more

Sam Other

 
 • 1st

Product Leader

5d • 

Their own announcement that I quoted.

18
​
4

872 impressions

View analytics

Feed post

Pat Example reposted this

Gabe Someone

 
 • 1st

3d • 

Someone else's event.

Feed post

Pat Example

 
 • You

Builder of things

1w • Edited • 

A short post.

9
6
​

473 impressions

View analytics

Boost

Feed post

Pat Example

 
 • You

Builder of things

2mo • 

An old post.
`;

test("relative dates", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  expect(relTs("5d", now)).toBe("2026-12-03T12:00:00.000Z");
  expect(relTs("1w", now)).toBe("2026-12-01T12:00:00.000Z");
  expect(relTs("2mo", now)).toBe("2026-10-09T12:00:00.000Z");
  expect(relTs("soon", now)).toBeNull();
});

test("keeps only your own words: no reposts, no quoted posts, no counters", () => {
  const p = parsePosts(ACTIVITY);
  expect(p.map((x) => x.rel)).toEqual(["5d", "1w", "2mo"]);
  expect(p[0]!.text).toBe("Co-organizing the meetup on Monday with a great lineup.\n\nThanks to our sponsors!");
  expect(p.map((x) => x.text).join(" ")).not.toContain("Someone else");
  expect(p.map((x) => x.text).join(" ")).not.toContain("quoted");
  expect(p[1]!.text).toBe("A short post.");
});

test("records stay inside the window and have stable ids", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const win = makeWindow({ days: 14, now });
  const a = linkedinRecords(ACTIVITY, win, now);
  expect(a.map((r) => r.text)).toEqual(["Co-organizing the meetup on Monday with a great lineup.\n\nThanks to our sponsors!", "A short post."]);
  expect(a.every((r) => r.author === "self" && r.kind === "post")).toBe(true);
  expect(linkedinRecords(ACTIVITY, win, now).map((r) => r.id)).toEqual(a.map((r) => r.id));
});
