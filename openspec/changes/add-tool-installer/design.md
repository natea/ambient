# Design

## Context

Collector tools and where they come from (checked 2026-12-10):

| Tool | Source | Release assets for macOS | Version ambient is tested with | Latest |
|---|---|---|---|---|
| `gog` | github.com/openclaw/gogcli | `gogcli_<v>_darwin_{arm64,amd64}.tar.gz`, `checksums.txt` | 0.30.0 | 0.49.0 |
| `wacli` | github.com/openclaw/wacli | `wacli_<v>_darwin_{arm64,amd64}.tar.gz`, `checksums.txt` | 0.27.0 | 0.28.0 |
| `slackdump` | github.com/rusq/slackdump | `slackdump_macOS_{arm64,x86_64}.tar.gz`, `checksums.txt` | 4.6.0 | 4.6.0 |
| `chrome-history-pp-cli` | github.com/mvanhorn/printing-press-library, tag `chrome-history-current` | `chrome-history-pp-cli-darwin-{arm64,amd64}` (bare binary), `checksums.txt` | 2026.10.1 | 2026.10.1 |
| `scrape-creators-pp-cli` | same library, tag `scrape-creators-current` | same pattern | 2026.9.1 | 2026.9.1 |
| `uvx` (LinkedIn scraper) | astral.sh/uv | not managed; setup points to uv's own installer | | |

Sources that need no tool: Claude Code, Granola (OAuth through `ambient connect granola`), and the planned Codex, Gemini CLI, opencode, iMessage and export sources.

Printing Press `-current` tags are moved to each new release, so the tag alone doesn't pin a build. The checksum does.

`src/exec.ts` already runs every collector through one place with per-tool allow-lists, so changing where a binary is found touches one function.

## Goals / Non-Goals

**Goals:**
- A participant with only ambient installed can reach a working first harvest by answering prompts.
- Exactly the tool versions ambient was tested with, verified.

**Non-Goals:**
- Installing Bun or ambient itself (covered by the Start here page).
- Installing `uv`. LinkedIn is off by default and its setup step links to uv's installer.
- Auto-updating tools in the background. Updates happen only on `--update`.
- Windows and Linux. The manifest format allows them later.

## Decisions

- **A manifest in the repo, with checksums copied in at pin time.** `tools.json` lists, per tool: version, per-chip download URL, the file name inside the archive (or "bare"), and SHA-256. Ambient compares against these values, not against a `checksums.txt` fetched at install time, so a tampered or replaced release can't vouch for itself. Alternative: trust the release's `checksums.txt`. Rejected for that reason. A small script (`scripts/pin-tool.ts`) fetches a release's `checksums.txt` once and writes the entry, so pinning a new version is one command plus a code review.
- **Install into `~/Library/Application Support/ambient/bin`.** Already owner-only (mode 700), needs no admin rights, and is removed with the rest of ambient's data. Alternative: Homebrew. Rejected because Homebrew's Slackdump is too old, Printing Press CLIs aren't in Homebrew, and a formula can't pin to ambient's tested versions per participant.
- **Ambient's copies first.** `which()` in `src/exec.ts` checks ambient's `bin` folder before `Bun.which()`. A person who wants their own copy can set `AMBIENT_USE_PATH_TOOLS=1`.
- **Downloads by `fetch`, not a browser.** Files fetched this way don't get macOS's quarantine flag, so Gatekeeper doesn't block the first run. Archives are unpacked with the system `tar` into a temporary folder inside ambient's folder, and only the named binary is moved into `bin`.
- **Sign-ins reuse each tool's own flow.** Setup runs `gog auth add <email> --services gmail,calendar --readonly`, `wacli auth` (QR), `slackdump workspace new <name>` and `ambient connect granola`, with the person's terminal attached, then checks the result the same way each adapter's availability check does (for `gog`, that the scopes are read-only). Alternative: ambient's own sign-in screens. Rejected; it would duplicate every tool's auth and its edge cases.
- **Order:** pick sources (with what each reads, and which are off by default), show the tool plan, download and verify, sign in source by source, then `ambient harvest --days 1` as a smoke test with the per-source counts.
- **Moving tested versions forward is a code change.** Bumping `wacli` to 0.28.0 means updating the manifest and re-running the adapter's fixture tests against its output, in one reviewed commit.

## Risks / Trade-offs

- [A tool release is deleted or renamed] → Setup reports which tool failed and keeps going with the rest. The Start here page explains the manual install from `docs/sources.md` as a fallback.
- [Pinned versions fall behind and miss fixes] → `--check` shows the latest release next to the pinned one, so drift is visible. Bumps stay deliberate.
- [macOS later quarantines unsigned binaries regardless] → Setup runs each tool's `--version` after installing. If macOS blocks it, setup prints the one-line `xattr` fix already in `docs/sources.md`.
- [A person runs setup without a terminal (the future Mac app)] → The steps are split so the app can drive the same functions. The QR and browser sign-ins already open outside the terminal.
