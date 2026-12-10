# Design

## Context

Codex CLI writes one JSONL file per session under `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<id>.jsonl`. Each line has a `type` and a `payload`. On Nate's Mac (December 2026) the line types seen are `session_meta`, `response_item` (payload types `message`, `reasoning`, `function_call`, `function_call_output`), `event_msg`, `token_usage_record` and `world_state`. Messages the person typed are `response_item` lines with `payload.type: "message"` and `payload.role: "user"`. Codex also sends `role: "user"` messages that it wrote itself, such as the environment context and `AGENTS.md` instructions.

The Claude Code adapter (`src/adapters/claude-code.ts`) solves the same problem for Claude Code and is the model to follow.

## Goals / Non-Goals

**Goals:**
- Match the Claude Code source's privacy rules and extract shape, so a reviewer sees the two the same way.

**Non-Goals:**
- Reading the Codex desktop or cloud app's history. Only the CLI's local logs.
- Keeping file paths or project names. The extract stage already redacts paths.

## Decisions

- **Walk only files in the window.** The date is in the folder path, so the adapter lists only `YYYY/MM/DD` folders that overlap the window (plus one day either side for time zones) instead of opening every file. Alternative: read `session_meta` from every file. Rejected because the folder date is enough and much cheaper.
- **Detect injected context by its markers, not by position.** Drop user-role text that starts with `<environment_context>`, `<user_instructions>`, `# AGENTS.md instructions` or similar tags, and strip any such block from a mixed message. Alternative: drop the first user message of each session. Rejected because the first typed request is the most useful line in the session.
- **Title:** use the session's title if `session_meta` carries one; otherwise the first typed message, cut to 12 words.
- **Parse defensively.** The log format is not a published API and has changed between Codex versions. Unknown line types are skipped, and a file that fails to parse is reported in the harvest report, not fatal.

## Risks / Trade-offs

- [Codex changes its log format] → Fixture tests pin the current format. A parse failure shows in the harvest report with the file count, so a format change is noticed rather than silently giving zero records.
- [New injected-context tags not on the list leak into extracts] → Extracts are reviewed before the packet is built, and the tag list is covered by a test that fails on any unknown `<...>`-wrapped block at the start of a user message.
