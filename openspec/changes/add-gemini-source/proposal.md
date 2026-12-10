# Proposal

## Why

Some participants work in Google's Gemini CLI instead of Claude Code or Codex. Their sessions carry the same signal about what they are building and asking, and the digest misses it today.

## What Changes

- Add a `gemini-cli` source that reads the session history Gemini CLI saves on the Mac under `~/.gemini/`, keeping only what the person typed and a title for each session.
- Drop model replies, tool calls and their output, and any context Gemini CLI injects (`GEMINI.md` memory, environment details).
- One extract per session, in the same shape as Claude Code and Codex sessions.
- On by default when saved Gemini CLI sessions exist, otherwise reported as unavailable with how to turn session saving on.
- Gemini in the browser or the Gemini app is not covered here. Its history comes through Google Takeout, which `add-assistant-export-import` handles.
- Document it in `docs/sources.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds Gemini CLI sessions as a supported source. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New adapter `src/adapters/gemini-cli.ts`, registered in `src/adapters/index.ts`.
- `src/extract.ts` gains a `gemini-cli` branch.
- New source key `gemini-cli` in config.
- No new dependencies. Local files only.
