# Tasks

## 1. Adapter

- [ ] 1.1 Build `src/adapters/codex.ts` reading `~/.codex/sessions/YYYY/MM/DD/*.jsonl` for the days in the window (`AMBIENT_CODEX_SESSIONS` overrides the folder for tests), keeping only typed user messages and a session title. Verify with a fixture session holding typed messages, an injected environment block, tool calls and assistant replies that only the typed text and title are stored.
- [ ] 1.2 Strip injected context (environment, user instructions, `AGENTS.md` blocks) from user-role messages, and drop messages left empty. Verify with a test that a user message wrapped in an unknown `<tag>` block fails the test until the tag is handled, and that a mixed message keeps only the typed part.
- [ ] 1.3 Register the adapter (on by default, unavailable when the folder is missing) and report unparseable files in the harvest report. Verify that `ambient harvest --sources` lists `codex` and that a harvest with a corrupt fixture file still completes and names the file count in the report.

## 2. Extracts and docs

- [ ] 2.1 Add a `codex` branch to `drafts()` in `src/extract.ts` producing one extract per session in the Claude Code format. Verify with a fixture harvest that a five-message session gives one extract with its date, title, count and the start of three messages.
- [ ] 2.2 Add a Codex section to `docs/sources.md` and a row to its table. Verify the documented check (`ambient harvest --sources`) shows Codex on a Mac with Codex sessions.

## 3. Check on real data

- [ ] 3.1 Run a 14-day harvest on Nate's Mac with Codex enabled. Verify the report gives a session count and that a search of the stored `codex` records finds no assistant text, tool output or `AGENTS.md` content.
