# Design

## Context

opencode 2.x keeps its state in SQLite at `~/.local/share/opencode/opencode.db` (WAL mode). On Nate's Mac (opencode v2.4.5, December 2026) the relevant tables are:

- `session`: `id`, `parent_id` (set for subagent sessions), `title`, `time_created`, `time_archived`.
- `message`: `session_id`, `time_created`, and `data` JSON whose `role` is `user` or `assistant`.
- `part`: `message_id`, `session_id`, `time_created`, and `data` JSON whose `type` is `text`, `tool`, `reasoning`, `patch`, `file`, `step-start`, `step-finish` or `compaction`.

The person's words are `text` parts belonging to `user` messages. Older opencode versions kept JSON files under `~/.local/share/opencode/storage/` instead.

## Goals / Non-Goals

**Goals:**
- The same privacy rules and extract shape as the other coding-assistant sources.

**Non-Goals:**
- The pre-2.0 JSON file storage. Participants are expected to be on a current version; an older layout is reported as unavailable with the reason.

## Decisions

- **Read SQLite directly, read-only.** Open the database with `bun:sqlite` in read-only mode and query only the three tables above. Alternative: an opencode CLI export command. Rejected because opencode has no stable export of past sessions, and a read-only database handle cannot change anything.
- **Skip synthetic and subagent text.** Drop `text` parts flagged as synthetic in their JSON, and skip sessions with a `parent_id`, since a subagent's "user" turns were written by the main agent.
- **Filter by time in SQL.** Select only messages whose `time_created` falls in the window, so large databases stay fast.

## Risks / Trade-offs

- [opencode changes its schema] → The adapter checks for the expected tables and columns first and reports "unsupported opencode database version" instead of failing the harvest. Fixture tests use a small database built from the current schema.
- [Reading while opencode writes] → WAL mode allows concurrent readers; the read-only handle never takes a write lock.
