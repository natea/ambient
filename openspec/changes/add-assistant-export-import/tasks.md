# Tasks

## 1. Fixtures and detection

- [ ] 1.1 Request a real export from each provider (ChatGPT, claude.ai, Google Takeout Gemini Apps in JSON, Discord data package), cut each to a few conversations with personal content replaced, and save them under `tests/fixtures/exports/` as zips. Verify each fixture still has the members and fields listed in design.md, and record anything that differs from design.md there.
- [ ] 1.2 Build `src/exports/detect.ts` that lists a zip's members with `unzip -l` (or reads a folder) and returns the kind or a refusal reason. Verify that each fixture is detected correctly, that a random zip is refused naming the four accepted kinds, and that a Gemini HTML Takeout is refused with the "choose JSON" message.

## 2. Readers

- [ ] 2.1 Build the ChatGPT reader: stream `conversations*.json` with `unzip -p`, walk each conversation's current branch, keep user text and titles in the window. Verify with the fixture that assistant, system and tool text and edited-away branches are never returned.
- [ ] 2.2 Build the claude.ai reader: keep `human` messages and conversation names in the window. Verify with the fixture that assistant messages, attachments and `projects.json` content are never returned.
- [ ] 2.3 Build the Gemini reader: read `MyActivity.json`, keep prompt entries in the window with the "Prompted" prefix removed. Verify with the fixture that non-prompt entries are skipped and prompts are returned exactly.
- [ ] 2.4 Build the Discord reader: read each channel's messages file (JSON or CSV), keep text rows in the window with a salted channel hash, turn mentions into "@someone", and never read `index.json` names or `channel.json` recipients. Verify with the fixture that no server, channel, DM or user name or id, and no attachment link, is returned, and that attachment-only rows are skipped.

## 3. Command, sources and report

- [ ] 3.1 Add `ambient export add <file>`, `ambient export list` and `ambient export remove <kind>`, storing path, kind, size and modification time in config and turning the matching source on. Verify with the fixtures that `add` prints the kind, conversation count and date range, that the export file is not copied into ambient's folder, and that `remove` turns the source off.
- [ ] 3.2 Register the `chatgpt`, `claude-ai`, `gemini-web` and `discord` adapters on top of the readers, remove `claude-ai` from the not-yet-built list, use the shared AI-session extract for the three assistants, and add `discord` to the "you wrote" sources. Verify with a fixture harvest that each assistant conversation in the window gives one extract, each Discord message gives one, and no reply text reaches the packet.
- [ ] 3.3 Add the freshness line and the stale-export warning to the harvest report. Verify with a fixture whose newest conversation is 10 days before the window end that the report warns and suggests a new export.

## 4. Docs and real data

- [ ] 4.1 Add a section to `docs/sources.md` covering how to request each export (including Takeout's JSON setting and Discord's data request), why ambient doesn't use DiscordChatExporter, how long each usually takes, and how to add, list and remove them. Verify each request path against the current provider settings pages.
- [ ] 4.2 Add Nate's own exports and run a 14-day harvest. Verify the per-source counts against a manual count of conversations in the window for one provider, and that a search of stored records finds no assistant reply text.
