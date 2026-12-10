# Proposal

## Why

ChatGPT, claude.ai and Gemini on the web keep a person's chat history on the provider's servers, with no API to read your own history. For participants who think out loud in one of these apps, it's the richest record of what they're curious about, and the pilot can't read it today. Each provider does offer a free data export. The pilot spec already promises claude.ai exports, and `ambient harvest --sources` lists `claude-ai` as "not built yet".

Discord has the same problem. The live route (DiscordChatExporter) signs in with the person's own token, which Discord's terms forbid, and exports whole channels including everyone else's messages. Discord's official data package holds only the person's own messages, so it fits this same export route.

## What Changes

- Add `ambient export add <file>`: point ambient at a downloaded export (ChatGPT data export, claude.ai data export, Google Takeout with Gemini Apps activity, or a Discord data package). Ambient detects which kind it is, checks it, and remembers its location. The file is not copied.
- Add four sources fed by those exports: `chatgpt`, `claude-ai`, `gemini-web` and `discord`, each off until an export for it is added.
- Each harvest reads the remembered exports in place and keeps only what the person typed and conversation titles in the window. Model replies, uploaded files, images, and any custom instructions or memory are never stored.
- For Discord, keep only the person's own messages, never server, channel or DM names (they name other people), and no attachments. Do not use DiscordChatExporter or any tool that signs in with a user token.
- One extract per conversation for the three assistants, in the shared AI-session format. One extract per message for Discord, like the other message sources.
- Exports are snapshots, so the harvest report says how old each one is and the date of its newest conversation, so a stale export is obvious.
- Add `ambient export list` and `ambient export remove <kind>`.
- Document how to request each export and add it, in `docs/sources.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds export-fed sources for ChatGPT, claude.ai, Gemini on the web and Discord, and the export staleness note in the harvest report. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New `src/exports/` with one reader per provider and a format detector.
- New `ambient export` command (`src/commands/export.ts`).
- Four adapters registered in `src/adapters/index.ts`; `claude-ai` leaves the not-yet-built list.
- `src/extract.ts` uses the shared AI-session extract for the three assistant sources and adds `discord` to the "you wrote" message sources.
- Reads zip files with the system `unzip` (read-only, list and extract to stdout). No new packages.
