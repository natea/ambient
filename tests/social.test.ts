import { test, expect } from "bun:test";
import { tweetRecords, redditRecords } from "../src/adapters/social.ts";
import { x } from "../src/adapters/social.ts";

const win = { since: new Date("2026-12-01T00:00:00Z"), until: new Date("2026-12-08T23:59:59Z") };

test("X keeps only the handle's own tweets, no retweets", () => {
  const rs = tweetRecords({ tweets: [
    { id: "1", full_text: "my post", created_at: "2026-12-05T10:00:00Z", author: { screen_name: "Natea" } },
    { id: "2", full_text: "RT @other: their words", created_at: "2026-12-05T11:00:00Z", author: { screen_name: "natea" } },
    { id: "3", full_text: "someone else", created_at: "2026-12-05T12:00:00Z", author: { screen_name: "other" } },
    { id: "4", full_text: "old", created_at: "2026-10-01T12:00:00Z", author: { screen_name: "natea" } },
  ] }, "@natea", win);
  expect(rs.map((r) => r.text)).toEqual(["my post"]);
});

test("Reddit search results are filtered to the author", () => {
  const rs = redditRecords({ posts: [
    { id: "a", author: "natea", title: "Clubhouse ideas", selftext: "body", created_utc: Date.parse("2026-12-05T10:00:00Z") / 1000, subreddit: "boston" },
    { id: "b", author: "someoneelse", title: "not mine", created_utc: Date.parse("2026-12-05T10:00:00Z") / 1000 },
  ] }, "u/natea", win);
  expect(rs.map((r) => r.id)).toEqual(["a"]);
});

test("off by default and unavailable without the paid key", async () => {
  expect(x.defaultEnabled).toBe(false);
  const prev = process.env.SCRAPE_CREATORS_API_KEY_AUTH;
  delete process.env.SCRAPE_CREATORS_API_KEY_AUTH;
  expect((await x.available({ enabled: true, handle: "natea" })).missing).toContain("SCRAPE_CREATORS_API_KEY_AUTH");
  if (prev) process.env.SCRAPE_CREATORS_API_KEY_AUTH = prev;
});
