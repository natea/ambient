# Proposal

## Why

Some pilot participants do their AI-assisted work in OpenAI's Codex CLI, not Claude Code. Their sessions show what they are building and asking about, which is the same signal the Claude Code source gives today. Without a Codex source, their digests miss that work.

## What Changes

- Add a `codex` source that reads Codex CLI session logs in `~/.codex/sessions/` and keeps only what the person typed and each session's title or first request.
- Drop everything Codex itself writes or injects: assistant replies, reasoning, tool calls and their output, developer messages, and the environment and `AGENTS.md` context Codex adds to user turns.
- Turn each session into one extract, in the same shape as a Claude Code session ("AI coding session ..., N messages. You asked: ...").
- On by default when `~/.codex/sessions/` exists, like Claude Code, since it needs no sign-in and reads only local files.
- Document it in `docs/sources.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds Codex CLI sessions as a supported source. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New adapter `src/adapters/codex.ts`, registered in `src/adapters/index.ts`.
- `src/extract.ts` gains a `codex` branch beside `claude-code`.
- New source key `codex` in config and the `--enable`/`--disable` list.
- No new dependencies. Reads local files only; nothing leaves the Mac at harvest time.
