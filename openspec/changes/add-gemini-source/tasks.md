# Tasks

## 1. Format and adapter

- [ ] 1.1 Build fixtures under `tests/fixtures/gemini-cli/` from the shape of Nate's 2026-12-10 session (Gemini CLI 0.47.0): a `logs.json`, and a chat JSONL with the metadata line, `$set` lines, a `<session_context>` user message, typed prompts, `gemini` lines with thoughts and tool calls, and a text-less `user` line returning a tool result. Use made-up prompts. Verify the fixture parses and note the version in the folder's README.
- [ ] 1.2 Build `src/adapters/gemini-cli.ts` reading every folder under `~/.gemini/tmp/` (`AMBIENT_GEMINI_HOME` overrides it for tests): `logs.json` first, chat files only for sessions it lacks, typed prompts only. Verify with the fixtures that model replies, thoughts, tool results and the `<session_context>` block are never stored, and that no folder or project name is stored.
- [ ] 1.3 Register the adapter (on by default when sessions exist; unavailable otherwise, with the session-saving hint). Verify `ambient harvest --sources` shows the hint on a Mac with `~/.gemini/` but no saved sessions.

## 2. Extracts and docs

- [ ] 2.1 Add a `gemini-cli` branch to `drafts()` in `src/extract.ts`, one extract per session. Verify with a fixture harvest that a four-prompt session gives one extract with date, title, count and three prompt starts.
- [ ] 2.2 Add a Gemini CLI section to `docs/sources.md` and a row to its table, including how to turn session saving on and a pointer to the Takeout route for Gemini on the web. Verify the steps on a Mac with Gemini CLI installed.
