# Proposal

## Why

Getting a participant from "I installed ambient" to "my first harvest works" takes a page of manual steps: find and install `gog`, `wacli`, Slackdump and Printing Press CLIs from four different places, pick versions that match what ambient was tested with (Homebrew's Slackdump is too old, and `wacli` changed its output between 0.26 and 0.27), put them on the PATH, then sign each one in, some of them read-only. Each step is a place a non-developer participant gets stuck, and a wrong version fails quietly with zero records.

All of these tools publish ready-made macOS downloads with checksums on GitHub, so ambient can do this work itself.

## What Changes

- Add `ambient setup`, an interactive command that walks a person through turning on sources and getting each one working: it installs the tools those sources need, then runs or explains each sign-in, then runs a short test harvest.
- Add a tools manifest in the repo (`tools.json`) that pins each collector tool to an exact version, with the download for each Mac chip and its SHA-256 checksum.
- Install tools into ambient's own folder (`~/Library/Application Support/ambient/bin`), never system-wide and never with `sudo`. Ambient prefers its own copies over anything on the PATH, so a different version installed elsewhere can't break a harvest.
- Install only the tools needed by sources the person turned on.
- Refuse a download whose checksum doesn't match the manifest.
- Add `ambient setup --check` (report only, change nothing) and `ambient setup --update` (move to the versions in a newer manifest).
- Add a "Start here" page (`docs/getting-started.md`) that walks through installing ambient and running `ambient setup`.

## Capabilities

### New Capabilities

- `tool-setup`: installing, pinning and checking the external tools ambient's collectors use, and guiding the person through each source's sign-in.

### Modified Capabilities

(none)

## Impact

- New `src/commands/setup.ts`, `src/tools.ts` (manifest, download, verify, install) and `tools.json`.
- `src/exec.ts` resolves a tool from ambient's `bin` folder first, then the PATH.
- Adapters' "missing" messages point to `ambient setup --source <name>`.
- Downloads from GitHub releases (openclaw/gogcli, openclaw/wacli, rusq/slackdump, mvanhorn/printing-press-library) at setup time only. No new packages: `fetch`, `Bun.CryptoHasher` and the system `tar`.
- Docs: `docs/getting-started.md`, and `docs/sources.md` points to it.
