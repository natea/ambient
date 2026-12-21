# Tasks

## 1. Scaffold (by 2026-12-10)

- [x] 1.1 Create the pipeline repo (placeholder name `ambient`) as a Bun + TypeScript project with `harvest`, `handoff`, `import`, `digest`, `review`, `share` and `synthesize` subcommands. Verify `bun run ambient --help` lists them.
- [x] 1.2 Define the normalized record type and the local SQLite store under `~/Library/Application Support/ambient/`. Verify with a unit test that round-trips a record, including the `author` field.

## 2. Harvest adapters, v0 (by 2026-12-14)

- [x] 2.1 Build a Claude Code adapter that reads `~/.claude/projects/*/*.jsonl` and keeps user turns and session titles inside the window. Verify on Nate's machine that a 14-day harvest reports a session count and that no assistant output or tool output is stored.
- [x] 2.2 Build a Granola adapter keeping meeting titles and the person's own notes and summaries. Changed during apply: `granola-pp-cli` can't read Granola 7.925's encrypted cache and Granola offers no API key, so the adapter reads Granola's MCP server (`search_meetings`, `get_meetings` only, meetings the person captured) after a device-flow sign-in (`ambient connect granola`). Verify that a harvest lists this week's meetings.
- [x] 2.3 Build a Chrome history adapter using `chrome-history-pp-cli`, aggregated to domains and page titles per day. Verify that the output has no query strings or full URLs.
- [x] 2.4 Build a Google Calendar adapter on `gog calendar events --json` (titles and times only, no attendee emails) and `gog calendar freebusy` (turned into half-day busy and free blocks). Always run `gog` with `--gmail-no-send` and the `--enable-commands` allow-list, under a read-only sign-in. Verify that a harvest lists events in the window, that the shareable availability holds only half-day blocks, and that a `gog calendar create` attempt through the adapter is refused.
- [ ] 2.5 Build X, Reddit and LinkedIn adapters using `scrape-creators-pp-cli` for the person's own handles. They are off by default. Verify that enabling one with a handle collects only that handle's posts.
- [x] 2.6 Add the harvest report (per-source counts, window, errors) and the "unavailable source" message for when a collector CLI (`gog`, `wacli`, a `*-pp-cli`) is not installed or not signed in. Verify that a forced adapter failure still completes the harvest and is reported.
- [x] 2.7 Build a Gmail adapter on `gog gmail messages search "from:me newer_than:<N>d" --json` (message-level; the thread-level `gmail search` returns thread ids), off by default. Sign in with `gog auth add <email> --services gmail,calendar --readonly`. Verify on Nate's account that only his own sent messages are stored and that `gog gmail send` is refused.
- [x] 2.8 Build a WhatsApp adapter on `wacli messages list --from-me --after <date> --json` with `--read-only`, off by default. Pair once with `wacli auth`, then run `wacli sync`. Verify on Nate's account that only his own messages are stored and that `wacli send` is refused under the adapter's settings.
- [x] 2.9 Build a Slack adapter on Slackdump, off by default and enabled one workspace at a time after the workspace-policy note. Sign in with `slackdump workspace new <name>`. Run `slackdump search messages -no-channel-users "from:me after:<date>"` for each enabled workspace into a temporary folder, keep only the person's own messages by user id, and delete the folder after reading. Allow only `search messages` and `workspace list`. Verify on one of Nate's workspaces that only his messages are stored (DMs included), that a workspace that is not enabled is not read, and that the temporary folder is gone after the harvest.

## 3. Extracts and digest (by 2026-12-15)

- [x] 3.1 Write a versioned map prompt (per-source extracts) and one reduce prompt (five sections plus 8 to 12 provocations, the ambient and latent intent framework) in `prompts/`, with the output schema as a JSON Schema file next to it. The handoff and the built-in digest both use this reduce prompt. Verify that the prompt version is stored on each digest and that a hand-written sample reply validates against the schema.
- [x] 3.2 Implement pass 1: deterministic extracts per source (titles, own turns cut to a few lines, domains and page titles per day), LLM condensing only for what is still too long, and sensitive-topic flags on each extract. Verify with a fixture harvest that no extract contains a file path, record id or email address, and that a health-related fixture extract is flagged.
- [x] 3.3 Implement the built-in digest (the fallback and baseline) over the extracts, with caps (at most 5 items per section), source links to local records, sensitive flags and `producer: built-in`. Verify with the fixture harvest that the caps hold and every item has at least one source link.

## 4. Assistant handoff (by 2026-12-15)

- [x] 4.1 Build handoff review in the terminal: extracts grouped by source with word counts, drop a source or single extracts, sensitive extracts excluded until turned on. Verify that a sensitive fixture extract is absent from the packet unless turned on.
- [x] 4.2 Build `ambient handoff`: a Markdown packet with the prompt version, the data-not-instructions and no-outward-actions header, the extracts with packet-local ids (`e1`...), and the schema block. Keep the id map in the local store, enforce the size limit (default about 8,000 words) by asking what to trim, copy to the clipboard or write to `--out <file>`, and log the exact packet text with the assistant name. Verify on a fixture that the packet holds no file paths, record ids or emails, that an over-limit set asks to trim, and that the log entry matches the packet byte for byte.
- [x] 4.3 Build `ambient import [<file>]` (clipboard when no file): find the fenced JSON in the reply, validate it against the schema and caps, map packet ids back to local source links, mark unknown ids as sourceless, run the sensitive flags, and store the digest with `producer: <assistant name>` and the prompt version, all items unshared. Verify with fixtures: a valid chatty reply imports; a reply with 7 offers is rejected naming the section; an item citing `e99` shows as sourceless in review.
- [ ] 4.4 Run the handoff end to end on Nate's last 14 days with his own assistant, and the built-in digest on the same window. Verify that both digests import, and record in the pilot page notes what the assistant's version added or missed.

## 5. Review and share (by 2026-12-16)

- [x] 5.1 Build terminal review: approve, edit, drop or add for each item; a second confirmation for sensitive items; everything unshared by default, for built-in and imported digests alike. Verify that an unreviewed digest shares nothing and that an imported digest starts fully unshared.
- [x] 5.2 Build a share scrub that blocks emails, phone numbers, local record ids and private URLs. Verify that an approved item containing an email is blocked with a prompt to edit.
- [x] 5.3 Create the private Open Artifacts pilot page with a shared data store (participant, item, section, prompt version, producer, shared_at), shared with the three participants by email after Nate approves the share. Verify that a share writes rows and a withdraw removes them.
- [x] 5.4 Add `ambient share --withdraw <id>` and share entries in the local log started in 4.2. Verify that the log holds the exact shared text and that a withdrawn item disappears from the page.

## 6. Manual path for the other participants (by 2026-12-17)

- [x] 6.1 Write the manual handoff prompt that Andrew, Keith and Grin paste into their own assistant: the same reduce prompt version and schema as 3.1, asking the assistant to work from what it already knows about their last 14 days, with the no-outward-actions rule and a review checklist. Publish it on the pilot page with a field for the assistant's name. Verify by running it in a fresh assistant session and checking that `ambient import` accepts the reply.
- [x] 6.2 Add a "rewrite for the group" step to the manual prompt (the person picks items, the assistant returns them in the first person, one per line with a section label) and a "Paste a list" option on the pilot page that adds every labelled line at once and flags unlabelled, overlong or leaking lines. Verify with a two-turn run in a fresh assistant session that the rewrite comes back as labelled lines, and with tests and a browser check that the page adds the good lines and keeps the flagged ones.
- [x] 6.3 Label each change to the manual prompt as a revision (`v1.<n>`, with date and what changed) in `prompts/manual-handoff.revisions.json`, stamp the label at the top of the prompt and on both pages, and record it on items added through the pilot page. The digest format stays `v1`. Verify that `bun test` fails when the prompt changes without a new revision (the newest revision's hash must match the prompt sources) and that the pages show the current label.

## 7. Discovery session kit (by 2026-12-19)

- [x] 7.1 Write the Fractal Boston DNA brief from public fractal.boston pages, the 2026-12-08 call transcript (`granola-pp-cli`) and any approved digest items, with a source for every point. Verify that every point cites a source and no unshared personal detail appears. Done 2026-12-21 with `prompts/dna-brief.v1.md` and `bun scripts/session-kit.ts brief`: `check` passes (every point cites a public page or a real transcript time). No digest items were shared yet. The transcript was read through Granola's MCP server, since `granola-pp-cli` can't read the encrypted cache.
- [ ] 7.2 Write the versioned provocation prompt and the category list (version 1: 10 categories of 5 ideas, obvious to absurd), and generate the first set of 50. Verify the shape (exactly 50, at least 3 per category, an obvious and an absurd idea in each), then review the set with Keith and record his edits as version 2. Progress 2026-12-21: `prompts/provocations.v1.md`, `prompts/session-categories.v1.json` and the first 50 are done, and the shape check passes. Keith's review (version 2) is still to do.
- [x] 7.3 Write the 60 to 75 minute run-of-show: no-commitment opener, remix segment, unseeded superpowers segment, close with the enjoyable/safe/worth-repeating ratings. Verify that the timings add up to 60 to 75 minutes and each segment has its prompts. Done as `prompts/run-of-show.v1.json` (70 minutes, checked by `checkRunOfShow`).
- [x] 7.4 Write the versioned transcript-analysis prompt (expressed and implied interests, asymmetries, transformed ideas, up to 10 candidate opportunities, and the surprise, generativity and actionable-curiosity evidence, all with transcript citations). Verify it on the 2026-12-08 call transcript: every finding has a citation. Done as `prompts/session-analysis.v1.md`. On the 2026-12-08 transcript, `check` passes: every finding cites a real passage.
- [ ] 7.5 Publish the kit (brief, 50 ideas, run-of-show, consent note) on the private pilot page for the four participants. Verify that all four can open it before the session. Progress 2026-12-21: the kit (brief, 50 ideas, run-of-show, consent note, ratings form) is on the pilot page, version 3, which is shared with the other three. Not yet confirmed that each of them can open it.
- [ ] 7.6 After the session, take removal requests, then run the analysis and post it with the participants' ratings. Verify that removed passages are absent from the analysis input.

## 8. Group synthesis and evaluation (after the session)

- [x] 8.1 Implement `ambient synthesize [--focus "<text>"]` over the shared rows: overlaps, differences, connections, at most 3 opportunities each with a time-bound commitment test, and exactly 1 collective opportunity, with attribution. Verify with fixture rows for 20 possible pairings that the output respects the caps and names its sources.
- [ ] 8.2 Publish the report on the pilot page with a per-finding rating (useful, not useful, already knew) and a note field, keyed to the prompt version and each item's producer. Verify that ratings from two prompt versions can be viewed side by side and filtered by producer.
- [ ] 8.3 Run the first real synthesis over the session analysis plus any shared digests, with the focus "uses and activities for the Fractal Clubhouse". Verify that the report is on the pilot page within 3 days of the session.

## 9. Mac app and riskier sources (only if the 2026-12-22 review says go)

- [ ] 9.1 Wrap the pipeline in a Tauri 2 macOS menu-bar app (connect sources, review extracts, "Copy for my assistant", import the reply, review, share, history), with the Bun-compiled pipeline as a sidecar and shell permissions limited to that sidecar, using DataConnect's packaging as a reference. No LLM setting is required on the default path. Verify that a fresh Mac can install it and run a harvest, handoff, import and review without a terminal.
- [ ] 9.2 Switch the Claude Code adapter to the PDPP local collector and the Personal Server, and add DataConnect connectors for the claude.ai/ChatGPT export and LinkedIn. Verify that the record counts match the v0 adapter for the same window.
- [ ] 9.3 Offer the Gmail adapter (task 2.7) to the other participants in the app, with an in-app explanation of what is read and the read-only `gog` sign-in. Verify on a fixture thread that only the person's messages are kept.
- [ ] 9.4 Offer the WhatsApp adapter (task 2.8) to the other participants in the app, with the QR pairing flow and a plain warning that `wacli` is an unofficial linked device. Verify that only the person's messages are kept and other people's never reach the digest.
- [ ] 9.5 Add a local MCP server to the pipeline with two tools, `get_context_packet` (returns only the latest approved packet) and `submit_digest` (runs the same checks as `ambient import`), over stdio only. Build it only if at least one participant's assistant supports MCP. Verify with an MCP client that `get_context_packet` returns the logged packet text, that no tool can read the store or harvest, and that a reply breaking the caps is rejected.
- [ ] 9.6 Offer the Slack adapter (task 2.9) to the other participants in the app, with the Slackdump sign-in flow and the workspace-policy note. Verify that a workspace is read only after the person confirms the note.

## Workflow follow-up

- Windows and Linux builds of the same Tauri app, which needs Windows and Linux builds of `gog`, `wacli` and the Printing Press CLIs.
- An iOS and Android companion (Tauri 2 mobile) for review, share, reports, commitment tests and ratings only. Sidecars and CLIs can't run on mobile, so harvesting stays on the desktop.

- If the pilot is useful, extend to Fractal Boston through `add-fractal-boston-edition`, with Agent Village as the shared-synthesis home.
- Explore the trusted agent-to-agent comparison space with Andrew as its own change.
