import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectClaudeCode, userText } from "../src/adapters/claude-code.ts";
import { makeWindow } from "../src/window.ts";

const L = (o: object) => JSON.stringify(o);

test("keeps user turns and session titles, drops assistant and tool output", async () => {
  const root = mkdtempSync(join(tmpdir(), "cc-"));
  mkdirSync(join(root, "proj"));
  writeFileSync(join(root, "proj", "s1.jsonl"), [
    L({ type: "custom-title", customTitle: "Plan the pilot" }),
    L({ type: "user", uuid: "u1", timestamp: "2026-12-07T10:00:00Z", message: { content: "draft the proposal" } }),
    L({ type: "assistant", uuid: "a1", timestamp: "2026-12-07T10:00:05Z", message: { content: [{ type: "text", text: "SECRET ASSISTANT" }] } }),
    L({ type: "user", uuid: "u2", timestamp: "2026-12-07T10:00:06Z", message: { content: [{ type: "tool_result", content: "SECRET TOOL" }] } }),
    L({ type: "user", uuid: "u3", timestamp: "2026-11-01T10:00:00Z", message: { content: "too old" } }),
    L({ type: "user", uuid: "u4", timestamp: "2026-12-07T11:00:00Z", isMeta: true, message: { content: "meta" } }),
  ].join("\n"));
  const rs = await collectClaudeCode(makeWindow({ now: new Date("2026-12-08T00:00:00Z") }), root);
  expect(rs.map((r) => r.kind).sort()).toEqual(["session-title", "user-turn"]);
  expect(JSON.stringify(rs)).not.toContain("SECRET");
  expect(JSON.stringify(rs)).not.toContain("too old");
  expect(rs.every((r) => r.author === "self")).toBe(true);
});

test("slash commands keep only typed arguments; reminders are stripped", () => {
  expect(userText({ type: "user", message: { content: "<command-name>/x</command-name><command-args>do it</command-args>" } })).toBe("do it");
  expect(userText({ type: "user", message: { content: "hi <system-reminder>noise</system-reminder>" } })).toBe("hi");
});
