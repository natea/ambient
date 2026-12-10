# ambient

Harvest your own recent output on your own Mac, hand a reviewed context packet to the assistant you already use, review what comes back, and share only what you approve.

Part of the ambient discovery pilot (OpenSpec change `add-ambient-discovery-pilot` in [openspec/changes](openspec/changes)). Agents: see [AGENTS.md](AGENTS.md).

```sh
bun install
bun run ambient setup              # pick sources, install their tools, sign in, test harvest
bun run ambient harvest            # last 14 days from the sources you turn on
bun run ambient handoff            # review extracts, copy the packet for your assistant
bun run ambient import             # paste your assistant's reply back (from the clipboard)
bun run ambient review             # approve, edit, drop, or add items
bun run ambient share --as NAME --to file:PATH
bun run ambient digest             # optional: built-in digest via `claude -p` (fallback and baseline)
bun test
```

Optional: run `bun link` once in this folder to get a global `ambient` command that works from any folder (it lives in `~/.bun/bin`, which must be on your PATH). After that, `bun run ambient harvest` becomes `ambient harvest`. It runs this checkout's code, so `git pull` updates it. Undo with `bun unlink` in this folder.

Start here: [docs/getting-started.md](docs/getting-started.md). Step by step: [docs/walkthrough.md](docs/walkthrough.md). Setting up sources: [docs/sources.md](docs/sources.md). Your data: [docs/data.md](docs/data.md).

Data lives in `~/Library/Application Support/ambient/` (owner-only), outside this repo. Files you ask for with `handoff --out`, `share --to file:` or `synthesize --out` are refused inside a git repo unless git ignores them (`--allow-repo` overrides). Nothing leaves the Mac except the packet you hand to your assistant, text sent to the LLM you configured, and items you approve for sharing; each is logged (`ambient share --log`).
