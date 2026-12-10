# Proposal

## Why

opencode is another terminal coding assistant some participants use, often with non-Anthropic models. Its sessions carry the same signal as Claude Code, Codex and Gemini CLI sessions, and the digest misses it today.

## What Changes

- Add an `opencode` source that reads opencode's local SQLite database (`~/.local/share/opencode/opencode.db`) read-only, keeping only text the person typed and each session's title.
- Drop assistant messages, reasoning, tool calls and output, patches, file attachments and any text opencode adds itself.
- One extract per session, in the same shape as the other coding-assistant sources.
- On by default when the database exists, otherwise reported as unavailable.
- Document it in `docs/sources.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds opencode sessions as a supported source. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New adapter `src/adapters/opencode.ts`, registered in `src/adapters/index.ts`.
- `src/extract.ts` gains an `opencode` branch.
- New source key `opencode` in config.
- Uses `bun:sqlite`, already a dependency. Local files only.
