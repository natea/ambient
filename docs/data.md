# Your data

Everything ambient collects stays on your Mac. This page says where it is, what leaves, and how to keep it out of git.

## Where it lives

One folder, readable only by you:

```text
~/Library/Application Support/ambient/
  ambient.db           your harvested records, extracts, digest items and the share log
  config.json          which sources are on, and your settings
  granola-oauth.json   Granola sign-in, if you connected it
  bin/                 tools that ambient setup installed
```

This folder is outside the `ambient` code folder, so a `git commit` there can't pick it up.

To use another folder, for example for a test run, set `AMBIENT_HOME`:

```bash
AMBIENT_HOME=~/ambient-test ambient harvest
```

## What leaves your Mac

Only three things, and each one is logged:

- **Extracts sent to an LLM**, only if you configured one for condensing or for `ambient digest`.
- **The packet** you approve in `ambient handoff` and paste into your own assistant.
- **Items you approve** in `ambient review` and send with `ambient share`.

`ambient share --log` shows the exact text of everything you shared.

## Files you write yourself

Three commands can write a file where you choose:

| Command | Writes |
|---|---|
| `ambient handoff --out FILE` | your packet |
| `ambient share --to file:FILE` | your shared items |
| `ambient synthesize --out FILE` | the group synthesis |

These files hold your own words, so keep them out of any git repo. Ambient checks for you. If the file would land inside a git repo, and git would not ignore it, ambient stops:

```text
/Users/you/code/ambient/notes.md is inside the git repo at /Users/you/code/ambient,
and git would not ignore it, so your packet could be committed by accident.
Write it outside the repo (for example in your home folder), or pass --allow-repo.
```

In a terminal it asks "Write it there anyway?" first, and the answer defaults to no. `handoff` and `synthesize` check before doing any work, so you don't lose a review to a bad path.

The easy fix is a path in your home folder, for example `--out ~/packet.md`.

The `ambient` repo also ignores the usual names, in case one slips in: `packet*.md`, `*.packet.md`, `shared*.json`, `synthesis*.md` and an `ambient-out/` folder.

Pass `--allow-repo` only when the file really belongs there, for example in a private repo you keep for this.

## Tools and their sign-ins

The tools in `bin/` are separate copies that only ambient runs. They aren't on your PATH, so typing `gog` in a terminal still runs your own copy, if you have one.

Sign-ins are different. Each tool keeps its sign-in in its own folder, and both copies use the same one:

| Tool | Sign-in kept in |
|---|---|
| `gog` | `~/Library/Application Support/gogcli` and your Keychain |
| `wacli` | `~/.wacli` |
| `slackdump` | `~/Library/Caches/slackdump` |
| `chrome-history-pp-cli` | `~/.cache/chrome-history` |

So signing in once works for both. If your own copy is a different version from ambient's, `ambient setup --check` shows it. To have ambient use your copies instead, see [How ambient installs tools](sources.md#how-ambient-installs-tools).

## Deleting it

- **Everything:** delete `~/Library/Application Support/ambient/`. That removes your harvested data, settings, Granola sign-in and the installed tools.
- **Only the tools:** `rm -r ~/Library/Application\ Support/ambient/bin`.
- **One shared item:** `ambient share --withdraw offers.2` takes it off the pilot page.

Deleting the folder doesn't sign you out of the tools above. Use each tool's own logout if you want that too.
