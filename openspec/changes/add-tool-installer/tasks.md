# Tasks

## 1. Manifest and pinning

- [ ] 1.1 Write `scripts/pin-tool.ts` that reads a GitHub release's `checksums.txt` and prints a manifest entry (version, per-chip URL, file in archive, SHA-256). Verify by running it for `wacli` v0.27.0 and checking one checksum by hand with `shasum -a 256` on the downloaded file.
- [ ] 1.2 Create `tools.json` pinning `gog` 0.30.0, `wacli` 0.27.0, `slackdump` 4.6.0, `chrome-history-pp-cli` 2026.10.1 and `scrape-creators-pp-cli` 2026.9.1, each mapped to the sources that need it. Verify with a unit test that every entry has both Mac chips, a 64-character checksum, and at least one source.

## 2. Download, verify, install

- [ ] 2.1 Build `src/tools.ts`: download with `fetch`, hash with `Bun.CryptoHasher`, unpack archives with `tar` in a temporary folder inside ambient's folder, move only the named binary into `bin`, mark it executable. Verify with a local test server that a good file installs, a file with a wrong checksum is deleted and nothing is installed, and no file is written outside `AMBIENT_HOME`.
- [ ] 2.2 Make `which()` in `src/exec.ts` check ambient's `bin` first, with `AMBIENT_USE_PATH_TOOLS=1` to opt out. Verify with a test that a fake older binary on the PATH is ignored when ambient's copy exists, and used when the variable is set.

## 3. The setup command

- [ ] 3.1 Add `ambient setup` with source picking, the tool plan, install, and a final summary of ready and not-ready sources. Verify with `AMBIENT_HOME` pointing at a temporary folder that choosing Claude Code, Granola and Google Calendar installs only `gog`.
- [ ] 3.2 Add the sign-in steps (gog read-only, wacli QR, Slackdump workspace with the policy note, Granola connect, LinkedIn login when `uvx` exists) and confirm each with the adapter's availability check. Verify on Nate's Mac that skipping a step leaves that source listed as not ready with the step to do.
- [ ] 3.3 Add `--check` (no changes) and `--update` (install newer pinned versions). Verify that `--check` on a Mac with an old `gog` lists it as out of date and that a file listing of ambient's folder is unchanged afterwards.
- [ ] 3.4 Finish setup with a one-day harvest and print per-source counts. Verify on Nate's Mac that the counts match `ambient harvest --days 1`.
- [ ] 3.5 Point each adapter's "missing" message to `ambient setup --source <name>`. Verify with `ambient harvest --sources` on a fresh `AMBIENT_HOME`.

## 4. Docs

- [ ] 4.1 Update `docs/getting-started.md` (Start here) so every step matches the built command's real prompts and output, and remove its "not built yet" note. Verify by following the page on a second Mac user account from a fresh clone.
- [ ] 4.2 Add a "How ambient installs tools" section to `docs/sources.md` (where they go, how to remove them, how to use your own copies). Verify the removal steps leave no ambient-installed tools behind.
