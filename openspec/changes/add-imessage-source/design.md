# Design

## Context

Messages keeps its history in SQLite at `~/Library/Messages/chat.db`. The `message` table has `is_from_me`, `date` (nanoseconds since 2001-01-01), `text`, `attributedBody`, `associated_message_type` (non-zero for tapbacks), `item_type` (non-zero for group events), `date_retracted` (unsent), and `cache_has_attachments`. `chat_message_join` links messages to `chat` rows. Reading the file needs Full Disk Access for the process's host app.

On recent macOS versions `text` is often empty and the words live in `attributedBody`, a serialized `NSAttributedString` (NSArchiver "typedstream" format).

The harvest spec (`add-ambient-discovery-pilot`, Read-only collectors) says a collector with no enforced read-only mode SHALL NOT be used. Nate's own notes on `imsg` (`~/.local/bin/imsg-query.sh`) record that `imsg` v0.15.1 has no read-only flag, that 23 of its 38 commands change things (send, react and others), and that an `imsg send` succeeded on his Mac when the macOS Automation permission was merely ungranted rather than denied.

## Goals / Non-Goals

**Goals:**
- Read the person's own sent text with no possible path to sending anything.
- Store nothing that identifies the people they wrote to.

**Non-Goals:**
- Other people's messages, even as context. The "thread context" option in the harvest spec is not offered for iMessage.
- Attachments, images and voice notes.

## Decisions

- **Read `chat.db` directly with `bun:sqlite` in read-only mode, not through `imsg`.** A read-only database handle cannot send, react or drive Messages, and the adapter starts no other process. Alternative: `imsg` behind an allow-list wrapper like `imsg-query.sh`. Rejected because the guarantee would rest on an allow-list plus a macOS permission being explicitly denied for every host app, and the spec forbids collectors without an enforced read-only mode. Trade-off: decoding `attributedBody` becomes ambient's job (below).
- **Decode `attributedBody` with a small typedstream reader.** Take the first `NSString` payload after the `NSString` class marker and read its length-prefixed UTF-8 text. That is all the harvest needs; formatting runs and mentions are ignored. Alternative: shell out to a decoder. Rejected to keep the no-subprocess rule.
- **Select in SQL:** `is_from_me = 1`, date in the window, `associated_message_type = 0`, `item_type = 0`, `date_retracted` null or zero. Use the latest edited text when an edit exists.
- **Opaque conversation id.** Store a hash of the `chat.guid` with a per-install salt kept in ambient's private folder. It groups messages by conversation for review without revealing who the conversation is with.
- **Detect missing permission by the open error.** An "authorization denied" or "unable to open" error on `chat.db` maps to the Full Disk Access message in the spec, naming the host app from `TERM_PROGRAM` when set.

## Risks / Trade-offs

- [Full Disk Access opens every file on the Mac to the host app, not just Messages] → The docs and the unavailable message say so plainly, and the source is off by default. The future Mac app (pilot task 9.x) can hold the permission itself, so it isn't granted to a general-purpose terminal.
- [The `attributedBody` format changes in a macOS update] → Fixture tests cover the current format. Messages that fail to decode are counted in the harvest report rather than stored as garbage.
- [The person's own messages still reveal things about others ("tell your mom I said...")] → Same as WhatsApp: sensitive-topic flags, one extract per message, and everything unshared until reviewed.
- [Reading while Messages writes] → `chat.db` uses WAL, so a read-only reader doesn't block Messages or get blocked by it.
