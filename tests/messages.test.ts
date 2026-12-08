import { test, expect } from "bun:test";
import { gmailRecord, whatsappRecord, ownWords } from "../src/adapters/messages.ts";
import { wacliArgs, gogArgs, ReadOnlyViolation } from "../src/exec.ts";

const me = "nate@example.com";

test("gmail keeps only the person's own messages, without quoted replies", () => {
  const mine = gmailRecord({ id: "m1", threadId: "t1", internalDate: String(Date.parse("2026-12-05T10:00:00Z")),
    payload: { headers: [{ name: "From", value: `Nate <${me}>` }, { name: "Subject", value: "Clubhouse" }] },
    body: "Happy to host Thursday.\n\nOn Tue, Dec 1, 2026 at 9:00 AM Alice <alice@x.com> wrote:\n> Can anyone host?\n> Alice" }, me);
  expect(mine?.text).toBe("Happy to host Thursday.");
  expect(JSON.stringify(mine)).not.toContain("alice@x.com");
  const theirs = gmailRecord({ id: "m2", payload: { headers: [{ name: "From", value: "Alice <alice@x.com>" }] }, body: "hi" }, me);
  expect(theirs).toBeNull();
});

test("a thread of 3 mine and 5 theirs yields only my 3", () => {
  const msgs = [
    ...[1, 2, 3].map((i) => ({ id: `me${i}`, internalDate: "1796000000000", payload: { headers: [{ name: "From", value: me }] }, body: `mine ${i}` })),
    ...[1, 2, 3, 4, 5].map((i) => ({ id: `o${i}`, internalDate: "1796000000000", payload: { headers: [{ name: "From", value: "o@x.com" }] }, body: `theirs ${i}` })),
  ];
  expect(msgs.map((m) => gmailRecord(m, me)).filter(Boolean)).toHaveLength(3);
});

test("whatsapp keeps from-me messages only", () => {
  expect(whatsappRecord({ id: "w1", from_me: true, text: "on my way", timestamp: 1796000000, chat: "123@s.whatsapp.net" })?.text).toBe("on my way");
  expect(whatsappRecord({ id: "w2", from_me: false, text: "theirs", timestamp: 1796000000 })).toBeNull();
});

test("wacli runs read-only, from-me only; send is refused", () => {
  expect(wacliArgs("messages.list", ["--from-me"])).toEqual(["--read-only", "--json", "messages", "list", "--from-me"]);
  expect(() => wacliArgs("send.text", [])).toThrow(ReadOnlyViolation);
  expect(() => wacliArgs("messages.list", [])).toThrow(ReadOnlyViolation);
});

test("gog gmail send is refused", () => {
  expect(() => gogArgs("gmail.send", ["--to", "x@y.com"])).toThrow(ReadOnlyViolation);
});

test("signatures and forwarded headers are cut", () => {
  expect(ownWords("Sounds good\n--\nNate Aune\nCEO")).toBe("Sounds good");
});

test("HTML replies keep only your own words", async () => {
  const { ownWords } = await import("../src/adapters/messages.ts");
  const html = `<div class="sh-color">Got it, thanks! We&#39;ll join by Zoom.</div><br><br><div class='gmail_quote sh-color'>On Tue, Dec 08 Someone &lt;a@b.c&gt; wrote:<blockquote>their text</blockquote></div>`;
  expect(ownWords(html)).toBe("Got it, thanks! We'll join by Zoom.");
  expect(ownWords("nice! On Thu, Dec 3, 2026 at 2:11 PM Pat <p@x.com> wrote: their words")).toBe("nice!");
});

test("wacli 0.27 output shape: own messages with text only", async () => {
  const { whatsappRecord } = await import("../src/adapters/messages.ts");
  const mine = { ChatJID: "1@s.whatsapp.net", MsgID: "A1", Timestamp: "2026-12-08T18:35:50Z", FromMe: true, Text: "see you there" };
  expect(whatsappRecord(mine)!.id).toBe("A1");
  expect(whatsappRecord({ ...mine, Text: "" })).toBeNull();
  expect(whatsappRecord({ ...mine, FromMe: false })).toBeNull();
});
