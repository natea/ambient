import { test, expect } from "bun:test";
import { aggregateDay } from "../src/adapters/chrome.ts";

test("aggregates to host and titles, with no URLs, queries or mail subjects", () => {
  const rs = aggregateDay("2026-12-07", [
    { last_visit: "2026-12-07T10:00:00Z", title: "Pricing - Example", url: "https://www.example.com/pricing?ref=abc&utm=1", visits: 3 },
    { last_visit: "2026-12-07T11:00:00Z", title: "https://example.com/raw?q=secret", url: "https://example.com/raw?q=secret", visits: 1 },
    { last_visit: "2026-12-07T12:00:00Z", title: "Re: salary offer - someone@x.com - Gmail", url: "https://mail.google.com/mail/u/0/#inbox/123", visits: 1 },
    { last_visit: "2026-12-07T12:00:00Z", title: "dev", url: "http://localhost:3000/", visits: 1 },
    { last_visit: "2026-12-07T12:00:00Z", title: "settings", url: "chrome://settings", visits: 1 },
  ]);
  const text = JSON.stringify(rs);
  expect(rs.map((r) => r.title).sort()).toEqual(["example.com", "mail.google.com"]);
  expect(text).not.toMatch(/https?:\/\//);
  expect(text).not.toContain("?ref=");
  expect(text).not.toContain("secret");
  expect(text).not.toContain("salary");
  expect(text).not.toContain("localhost");
});
