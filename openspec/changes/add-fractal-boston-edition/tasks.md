# Tasks

## 1. Edition seam (India only, no behavior change)

- [ ] 1.1 Add `install/edition.ts` (schema, loader, validator) and `editions/edge-india.yaml` holding today's India values. Verify with unit tests: a valid manifest loads, and missing fields or a bad timezone, backend or lifecycle are rejected with the field named.
- [ ] 1.2 Add an `--edition` flag and an `AV_EDITION` variable to `install/install.ts`, defaulting to `edge-india`. Write `$HERMES_HOME/edition.json` and the existing `AV_COMMUNITY_*` values from the manifest; explicit environment variables still win. Verify with a test that a default install matches the current install apart from `edition.json`.
- [ ] 1.3 Replace `INDIA_END_MS` in `skills/index-network/scripts/post-village-policy.ts` with the edition lifecycle (popup end instant, or ongoing), falling back to the constant when `edition.json` is absent. Verify the existing post-village tests pass unchanged, and a new test shows an `ongoing` edition is never gated.
- [ ] 1.4 Make brief weather read the location and unit from `edition.json` (`build-daily-brief-context.ts`). Verify the India fixture still requests Mandrem in Celsius, and a Boston fixture requests 42.39,-71.10 in Fahrenheit.
- [ ] 1.5 Point the six Python timezone fallbacks and `plugins/av-events/_clock.py` at `edition.json` before `Asia/Kolkata`. Replace "IST" in tool descriptions with "community local time". Verify the plugin pytest suite passes.
- [ ] 1.6 Template the community context in `workspace/AGENTS.md`, `workspace/SOUL.md` and the six `skills/index-network/prompts/*.md` preambles from `editions/<id>/community.md`, with persona name and cron prefix from the manifest. Verify the default install renders text identical to today's.
- [ ] 1.7 Make the installed skill list and the knowledge-sync cron come from the manifest instead of `EDGE_SKILL_NAMES` and the hard-coded edge-india cron (`install/paths.ts`, `install/install_index.ts`). Verify a reinstall leaves exactly one of each job.
- [ ] 1.8 Document editions in `docs/deployment.md` (the new-community section) and the README install section. Verify the documented `--edition` command runs.

## 2. Community calendar

- [ ] 2.1 Add a calendar adapter (`list(range)`, `today()`) with an `edgeos` implementation wrapping `skills/edgeos/scripts/events.ts`. Switch the brief context builder to it. Verify the India brief fixtures are unchanged.
- [ ] 2.2 Add the `luma-ics` implementation: fetch, cache (30 min to 12 h), last-good fallback with a staleness flag after 24 h, unfolding, VEVENT parsing, and times in the edition timezone. Verify with tests against a saved sample of the Fractal Boston feed, including an across-DST event.
- [ ] 2.3 Redact addresses in the Luma adapter so only the city or neighborhood and the luma.com link survive. Verify with a fixture event whose description holds a street address and unit: no digits-plus-street pattern appears in the output.
- [ ] 2.4 Add the agent-facing calendar skill text for Luma editions: upcoming events, today, "RSVP happens at the link", and the no-directory reply. Verify with an eval case for each spec scenario in `docs/evals/`.

## 3. Fractal Boston knowledge

- [ ] 3.1 Generalize `skills/edge-india/scripts/refs.ts` and `knowledge-sync.ts` into `skills/community-knowledge/`, configured from `edition.json`. Keep `edge-india` working through it. Verify the existing edge-india refs tests pass.
- [ ] 3.2 Add `scripts/sync-community-references.ts --edition <id>`, which fetches only allow-listed hosts and writes Markdown plus `manifest.json` and `SNAPSHOT.json` with source URLs and retrieval times. Verify with a dry run against fractal.boston that writes the expected files.
- [ ] 3.3 Create `skills/fractal-boston/` (`SKILL.md` with a routing table, plus `references/` from the first sync run, reviewed by hand). Verify `refs.ts search "host an event"` returns the hosting guide with its URL.
- [ ] 3.4 Add `.github/workflows/sync-fractal-boston-references.yml`, which opens a PR from `bot/fractal-boston-refs` and never pushes to main. Verify with a `workflow_dispatch` run on the branch.

## 4. Fractal Boston edition

- [ ] 4.1 Write `editions/fractal-boston.yaml`: America/New_York; Somerville, MA in Fahrenheit; `luma-ics` with `cal-eaCgUf5M0Nu3i1G`; no directory; the `fractal-boston` knowledge skill; audience `agentvillage/fractalboston`; lifecycle `ongoing`; surfaces telegram and cli. Verify the manifest validates.
- [ ] 4.2 Write `editions/fractal-boston/community.md` in the site's voice (do-ocracy, monthly dinners, Fractal Boston University, coworking, how to join). Verify a leakage test finds no "Edge City India", "Mandrem", "Goa" or "IST" in the rendered Fractal install.
- [ ] 4.3 Ask the Fractal Boston founders for consent, create the Fractal Boston Index experiment network, and record its id in the manifest. Verify a signup call returns a key scoped to that network. Blocked on the founders' agreement.

## 5. Integration

- [ ] 5.1 Install locally with `bun install/install.ts --edition fractal-boston --index-api-key <dev key> --dev` on Hermes. Verify `hermes` answers "what's on this week" from Luma, "how do I host" from the snapshot, and that the 08:00 ET brief job exists.
- [ ] 5.2 Run `openspec validate add-fractal-boston-edition --strict` and the full test suite (`bun test`, `pytest`). Verify both pass.

## Workflow follow-up

- A follow-up change for a Discord DM surface (Hermes Discord gateway) for Fractal Boston members.
- A follow-up change for hosted provisioning of Fractal Boston tenants in `agentvillage-controlplane`.
