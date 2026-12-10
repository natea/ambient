# Tasks

## 1. Adapter

- [ ] 1.1 Build a fixture database under `tests/fixtures/opencode/` with the current `session`, `message` and `part` schema, holding a main session (typed text, a file part, tool parts, assistant replies, one synthetic text part) and a subagent session. Verify the fixture opens with `bun:sqlite` and matches the columns listed in design.md.
- [ ] 1.2 Build `src/adapters/opencode.ts` opening `~/.local/share/opencode/opencode.db` read-only (`AMBIENT_OPENCODE_DB` overrides it for tests) and keeping typed text and session titles in the window. Verify with the fixture that only the typed, non-synthetic text and the main session's title are stored, and the subagent session is skipped.
- [ ] 1.3 Check the schema before reading and report an unsupported version instead of failing; register the adapter (on by default when the database exists). Verify with a fixture missing the `part` table that the harvest completes and the report names the problem.

## 2. Extracts and docs

- [ ] 2.1 Add an `opencode` branch to `drafts()` in `src/extract.ts`, one extract per session. Verify with a fixture harvest that each main session gives one extract in the shared coding-session format.
- [ ] 2.2 Add an opencode section to `docs/sources.md` and a row to its table. Verify `ambient harvest --sources` shows opencode on Nate's Mac.

## 3. Check on real data

- [ ] 3.1 Run a harvest on Nate's Mac over a window that includes his opencode sessions (they end in October 2026, so use `--since 2026-10-01`). Verify the session count matches a direct count of main sessions in that range and no assistant or tool text is stored.
