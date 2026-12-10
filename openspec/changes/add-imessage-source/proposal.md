# Proposal

## Why

For many people, iMessage is where most of their day-to-day writing happens: plans with friends, side projects, what they're excited about. The pilot already reads WhatsApp under strict rules. iMessage is the same kind of source and is missing for participants who don't use WhatsApp.

It is also the most personal source so far, with family, partners, health and money. So it stays off by default, reads only what the person wrote, and has a stronger read-only guarantee than the other message sources.

## What Changes

- Add an `imessage` source, off by default, that reads the person's own sent iMessages and SMS from the Messages database on their Mac (`~/Library/Messages/chat.db`).
- Read the database directly and read-only. Do not use the `imsg` CLI, because it can send messages and has no read-only mode, which the harvest spec does not allow (see design.md).
- Keep only messages the person sent, in the window. Skip tapbacks, edits-history, unsent messages, attachments and group-event rows.
- Never store phone numbers, email addresses or contact names. A conversation is identified only by an opaque local id.
- One extract per sent message, like WhatsApp, so each can be dropped in review. Sensitive-topic flags apply as for every source.
- Explain the Full Disk Access permission plainly in `docs/sources.md`, including what else it opens up, so participants can decide to skip this source.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds iMessage as a supported, off-by-default source. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New adapter `src/adapters/imessage.ts`, registered in `src/adapters/index.ts`.
- `src/extract.ts`: `imessage` joins the "you wrote" message sources.
- A small decoder for the `attributedBody` column, where recent macOS versions keep message text.
- Requires Full Disk Access for the app that runs `ambient` (Terminal, iTerm, or later the Mac app).
- No new dependencies. Nothing leaves the Mac at harvest time.
