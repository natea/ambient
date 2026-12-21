# AGENTS.md

Instructions for any coding agent working in this repo (Claude Code, Codex, opencode, Gemini CLI and others).

## What this project is

`ambient` is a Bun + TypeScript command-line tool for the ambient discovery pilot. On a person's own Mac it:

1. **harvests** their own recent output (last 14 days by default) from sources they turn on,
2. turns it into short **extracts** they review in the terminal,
3. builds a **packet** they hand to the assistant they already use (`ambient handoff`),
4. **imports** the assistant's JSON digest back (`ambient import`) and validates it,
5. lets them **review** each item, then **share** only what they approve to a private Open Artifacts pilot page,
6. **synthesizes** the shared items across participants (`ambient synthesize`).

The user guide is in `README.md`, `docs/walkthrough.md` and `docs/sources.md`.

## Privacy rules that every change must keep

These come from the `personal-context-harvest` and `share-review` specs. Don't weaken them without a spec change.

- **Own words only.** Store only what the person wrote. Never store other people's messages, assistant or model replies, or tool output.
- **Read-only collectors.** A collector must have no way to send, post, delete or change anything. Every external CLI goes through `src/exec.ts`, which enforces an allow-list per tool. A tool without an enforced read-only mode is not used (that's why iMessage reads `chat.db` directly instead of using `imsg`).
- **Raw data stays on the Mac.** Data lives in `~/Library/Application Support/ambient/` (mode 700). Text leaves only as (a) extracts sent to the LLM the person configured, (b) the packet they approved, (c) items they approved for sharing. Each is logged.
- **No identifiers in extracts.** No file paths, emails, phone numbers, record ids or full URLs. `redact()` and the share scrub check this; tests should too.
- **Output files stay out of git.** Any command that writes a file the person names goes through `guardOutput()` in `src/safe-path.ts`, which refuses a path inside a git repo that git would not ignore.
- **Off by default** for anything personal or paid (messages, social, iMessage). Sources that need a tool or sign-in report what's missing instead of failing the harvest.

## Layout

| Path | What's there |
|---|---|
| `src/cli.ts`, `src/commands/` | One file per subcommand |
| `src/adapters/` | One adapter per source; all registered in `src/adapters/index.ts` |
| `src/exec.ts` | Runs external CLIs (`gog`, `wacli`, Slackdump, Printing Press CLIs) with read-only allow-lists, plus the separate allow-list of sign-in commands `ambient setup` may run |
| `src/safe-path.ts` | Refuses (or asks before) writing a user-chosen output file inside a git repo that would not ignore it |
| `src/tools.ts`, `src/setup.ts`, `tools.json`, `scripts/pin-tool.ts` | `ambient setup`: pinned tool versions with checksums, download and install into ambient's own `bin` folder (used before the PATH) |
| `src/extract.ts` | Turns records into extracts (`drafts()`), condenses long ones, flags sensitive topics |
| `src/packet.ts`, `src/schema.ts`, `src/importer.ts` | Handoff packet, digest schema and caps, import |
| `src/review.ts`, `src/scrub.ts`, `src/share.ts`, `src/oa.ts` | Review, share scrub, Open Artifacts writes |
| `prompts/` | Versioned prompts and the digest JSON Schema |
| `pilot-page/` | The private Open Artifacts pilot page |
| `tests/` | `bun test` suites and `tests/fixtures/` |
| `openspec/` | Specs and change proposals (see below) |

## Working on the code

```sh
bun install
bun test            # must pass before you commit
bun run typecheck
bun run ambient --help
```

- Use Bun and TypeScript. Never npm, yarn or pnpm.
- Collector CLIs come from two places. [Printing Press](https://printingpress.dev) CLIs (`*-pp-cli`; generator at [mvanhorn/cli-printing-press](https://github.com/mvanhorn/cli-printing-press), catalog and releases at [mvanhorn/printing-press-library](https://github.com/mvanhorn/printing-press-library)) and the OpenClaw tools (`gog` from [openclaw/gogcli](https://github.com/openclaw/gogcli), `wacli` from [openclaw/wacli](https://github.com/openclaw/wacli)). Slackdump comes from [rusq/slackdump](https://github.com/rusq/slackdump). Before relying on a new CLI command or output field, check it against the installed version and note the version in `design.md`.
- Tests never touch real data. Point adapters at fixtures with env overrides: `AMBIENT_HOME`, `AMBIENT_CLAUDE_PROJECTS`, and the per-source overrides each new adapter adds (for example `AMBIENT_CODEX_SESSIONS`).
- A new source needs: an adapter in `src/adapters/`, registration in `index.ts`, a branch in `drafts()` if its extract shape is new, fixture tests proving only the person's own words are kept, and a section plus a table row in `docs/sources.md`.
- Docs and user-facing messages: plain words, short sentences, no em dashes.
- After changing the manual prompt (`prompts/manual-handoff.v1.md`, `reduce.v1.md` or the digest schema), run `bun scripts/bump-prompt.ts "What changed."`. `bun test` fails until you do, so people can tell an old copy of the prompt from the newest.

## Specs and changes: OpenSpec

All planned work is written up as an OpenSpec change before it's built. The OpenSpec CLI (`openspec`) is installed globally, and this repo is set up for Claude Code, Codex and opencode.

**Where things are**
- `openspec/changes/<change-name>/` holds an in-progress change: `proposal.md` (why and what), `specs/<capability>/spec.md` (requirement deltas), `design.md` (how), `tasks.md` (checklist).
- `openspec/specs/` holds the main specs once changes are archived. It's empty for now: the core capabilities (`personal-context-harvest`, `intent-digest`, `assistant-handoff`, `share-review`, `group-synthesis`, `discovery-session`) are defined in `add-ambient-discovery-pilot`, which isn't archived yet. New changes add requirements to those capabilities with `## ADDED Requirements`.
- `openspec/config.yaml` holds the schema (`spec-driven`) and any project rules.

**Workflow, by agent**

| Step | Claude Code | Codex | opencode |
|---|---|---|---|
| Propose a change (all four files at once) | `/opsx:propose "idea"` | `$openspec-propose "idea"` | `/opsx-propose "idea"` |
| Think it through first | `/opsx:explore` | `$openspec-explore` | `/opsx-explore` |
| Revise a change | `/opsx:update` | `$openspec-update-change` | `/opsx-update` |
| Implement the tasks | `/opsx:apply` | `$openspec-apply-change` | `/opsx-apply` |
| Archive when done | `/opsx:archive` | `$openspec-archive-change` | `/opsx-archive` |

Any other agent can follow the skill files in `.agents/skills/` or use the CLI directly:

```sh
openspec list                                   # changes and task progress
openspec new change add-something               # scaffold a change
openspec status --change add-something          # which files are ready to write
openspec instructions proposal --change add-something   # template and rules for one file
openspec validate add-something                 # check it before you're done
openspec show add-something
openspec archive add-something                  # after all tasks are done
```

**Rules for changes**
- Name changes `add-…`, `fix-…` or `change-…` in kebab-case.
- Proposing is planning only. Don't write code in the same step; implementation starts with the apply step.
- Specs say what the system must do (observable behavior, privacy constraints, scenarios with WHEN/THEN), not how. Library choices and file names go in `design.md`.
- Every task in `tasks.md` is a checkbox that says how it's verified. Each task group carries its own tests and docs.
- Ground designs in the real data format: inspect the actual files or databases on disk (read-only) and say in `design.md` what you saw and on which version.
- Run `openspec validate <change>` and fix warnings before handing a change back.
- Tick a task (`- [x]`) only when its verification has actually passed.
