# Design

## Context

Confirmed on Nate's Mac with Gemini CLI 0.47.0 (2026-12-10), from one real session:

- Per-project folder `~/.gemini/tmp/<project-name>/` (older versions used a hash as the folder name), with a `.project_root` file holding the project path.
- `logs.json`: a JSON array of the person's typed prompts only, each with `sessionId`, `messageId`, `type: "user"`, `message` and `timestamp`. No model output.
- `chats/session-<start-time>-<id>.jsonl`: line 1 is session metadata (`sessionId`, `projectHash`, `startTime`, `lastUpdated`, `kind: "main"`). Then message lines with `id`, `timestamp`, `type` (`user`, `gemini` or `info`) and `content` (a list of parts); `gemini` lines also carry `model`, `thoughts`, `tokens` and `toolCalls`. Lines of the form `{"$set": {...}}` update session fields; the first one seeds `messages` with a `user` message holding a `<session_context>` block (date, OS, folder tree) that Gemini CLI wrote, not the person.
- Some `type: "user"` lines carry no text parts: they return tool results to the model.

So the person's words are exactly: `logs.json` entries, or `user` lines in the chat file with text parts, minus any `<session_context>` block. There is no session title; the first prompt serves as one.

The Claude Code and Codex adapters set the pattern: typed text and titles only, one extract per session.

## Goals / Non-Goals

**Goals:**
- The same privacy rules and extract shape as the other coding-assistant sources.

**Non-Goals:**
- Gemini in the browser and the Gemini mobile app. Their history is only reachable through Google Takeout (`add-assistant-export-import`).
- Antigravity, Google's IDE, which also writes under `~/.gemini/`. It can be its own source later if a participant uses it.

## Decisions

- **Read `logs.json` first; use chat files only for sessions it doesn't cover.** `logs.json` holds only what the person typed, grouped by `sessionId` with timestamps, which is everything the extract needs and carries no risk of model or tool text. Chat files are the fallback for sessions missing from it, and there the adapter keeps only `user` lines with text parts and strips `<session_context>` blocks. Alternative: read chat files first. Rejected because they mix in model output, thoughts, tool results and injected context, so every rule is one more way to leak.
- **Use file times to skip work.** Only files modified on or after the window start are opened.
- **Unavailable message names the setting.** When no sessions are found, the report says how to turn on session saving in Gemini CLI, so a participant knows why the source is empty.

## Risks / Trade-offs

- [The saved-session format differs between Gemini CLI versions] → Fixtures are taken from 0.47.0. Unknown shapes are skipped and counted in the harvest report. Folder names are not trusted to be hashes or names; the adapter walks every folder under `tmp/`.
- [Folder names are project names, which can reveal what someone is working on] → They are never stored; extracts carry no project names.
