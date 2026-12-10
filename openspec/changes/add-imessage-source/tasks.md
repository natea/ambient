# Tasks

## 1. Reading the database

- [ ] 1.1 Build a fixture `chat.db` under `tests/fixtures/imessage/` with the real column names: sent and received messages, a tapback, an unsent message, a group-event row, an attachment-only message, and sent messages whose text is only in `attributedBody`. Verify the fixture opens with `bun:sqlite`.
- [ ] 1.2 Write the `attributedBody` decoder (first `NSString` payload, length-prefixed UTF-8). Verify with fixture blobs, including a non-ASCII message and an emoji, that it returns the exact text, and that a malformed blob returns nothing instead of throwing.
- [ ] 1.3 Build `src/adapters/imessage.ts`: open `~/Library/Messages/chat.db` read-only (`AMBIENT_IMESSAGE_DB` overrides it for tests), select only sent, non-reaction, non-event, non-retracted messages in the window, and store text, time and a salted conversation hash. Verify with the fixture that no received message, phone number, email address or chat name is stored, and that a check of the adapter's source finds no `Bun.spawn` or other process call.

## 2. Permission and registration

- [ ] 2.1 Map a permission error on opening the database to the Full Disk Access message (naming the host app and that it opens every file). Verify by pointing the adapter at an unreadable file that the harvest completes and the report shows the message.
- [ ] 2.2 Register the adapter, off by default, and add `imessage` to the "you wrote" sources in `src/extract.ts`. Verify that a harvest without `--enable imessage` never opens the database, and that with it each sent message becomes one extract.

## 3. Docs and real data

- [ ] 3.1 Add an iMessage section to `docs/sources.md` and a row to its table: how to grant Full Disk Access, what that permission covers, and how to remove it again. Verify each step on Nate's Mac.
- [ ] 3.2 Run a 14-day harvest on Nate's Mac with iMessage enabled. Verify the stored count equals a direct count of sent, non-reaction messages in the window, and that a search of stored records finds no phone numbers or email addresses.
