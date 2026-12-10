# Design

## Context

See proposal.md for the reasons. The current state that shapes this design:

- **There is no "edition" concept, but a seam has already started.** Community selection is spread across several places:
  - environment variables set by the control plane: `AV_COMMUNITY_TIMEZONE` (`skills/index-network/scripts/community.ts:30`, `install/config.ts:921`), `AV_COMMUNITY_AUDIENCE_ID` / `AV_COMMUNITY_SHARE_LABEL` (turned into `/opt/av-box/community.json` by `box-image/supervisor.py`), `AV_COMMUNITY_JOBS` and `AV_POPUP_ID`
  - the recipe table in `install/post_village_policy.ts:41` (only `mox` today)
  - a second community, Mox (`agentvillage/mox2026`), already wired in through these variables
- **Some India values are still hard-coded:**
  - Mandrem coordinates and Celsius (`build-daily-brief-context.ts:1114,1238`)
  - `INDIA_END_MS` (`post-village-policy.ts:7`)
  - six Python copies of the timezone fallback to `IST`
  - "IST" in tool descriptions
  - India preambles in `workspace/AGENTS.md`, `SOUL.md`, the six Index prompts and several SKILL.md files
  - the fixed skill list `EDGE_SKILL_NAMES` (`install/paths.ts:19`)
  - the edge-india knowledge-sync cron (`install_index.ts:341`)
- **Fractal Boston's real backends:**
  - **Calendar:** a public Luma calendar `cal-eaCgUf5M0Nu3i1G` with a working ICS feed at `https://api.lu.ma/ics/get?entity=calendar&id=cal-eaCgUf5M0Nu3i1G` (262 events, refresh hint 12h). Event descriptions include members' home addresses.
  - **Chat:** a Discord server for members.
  - **Writing:** a Substack.
  - **Courses:** learn.fractal.boston.
  - **No member directory, and no EdgeOS popup.**

## Goals / Non-Goals

**Goals:**
- One manifest per community, read by the installer. It *compiles to* the existing `AV_COMMUNITY_*` variables and files, so the box image and the control plane keep working.
- Remove every hard-coded India value from code paths, moving it into the `edge-india` manifest.
- A self-hosted Fractal Boston agent on Hermes that a member (or Nate) can run today with an Index key.

**Non-Goals:**
- A Discord gateway surface. Members use Telegram or the Hermes CLI in v1. Discord DMs are a follow-up change once the Hermes Discord gateway is evaluated.
- Hosted provisioning for Fractal Boston through `agentvillage-controlplane` or `-landing`. That is a separate repo and needs operator agreement.
- Renaming the "Edge —" cron prefix and the `agents.edgecity.live` allow-lists globally. The persona name and cron prefix become manifest fields, but the web app host stays until a Fractal landing exists. Links to it are omitted for editions that declare no web app.
- Porting the India mini-apps (forkicks, kismet, favorloop, library, dreamstarter, eci-volunteers). They are not granted to Fractal Boston tenants.

## Decisions

1. **Manifest format and location:** one `editions/<id>.yaml` per edition, validated by a TypeScript schema in `install/edition.ts` (the `yaml` dependency already exists).
   - *Alternative:* keep adding environment variables. Rejected: there are already six or more, they are spread across three systems, and there is nothing to validate them as a set.
   - *Alternative:* JSON. Rejected: YAML allows comments, and operators edit these files by hand.

2. **The manifest compiles to the existing seam.** The installer resolves the edition, then writes:
   - `AV_COMMUNITY_TIMEZONE`, the audience variables and the job policy into the tenant `.env` and `community.json`, exactly as the control plane does today
   - an `edition.json` into `$HERMES_HOME` for runtime readers (weather, persona, links)

   Explicit environment variables still win over the manifest, so control-plane tenants are unaffected.
   - *Alternative:* every script reads the YAML directly. Rejected: the Python plugins would need a YAML dependency and their own path discovery.

3. **Lifecycle replaces `INDIA_END_MS`:** `lifecycle: {kind: popup, ends_at: ...}` or `{kind: ongoing}`. `post-village-policy.ts` reads the end instant from `edition.json`, falling back to today's constant when the file is absent. That keeps India boxes byte-identical in behavior during rollout.

4. **Calendar backend interface:** a small `calendar` adapter with `list(range)` and `today()`, with two implementations:
   - `edgeos`: wraps the existing `skills/edgeos/scripts/events.ts`
   - `luma-ics`: new; fetch, cache and parse ICS

   The brief context builder and the agent's events skill call the adapter, not EdgeOS directly. The ICS parser lives in TypeScript under `skills/community-calendar/`. No new runtime dependency: ICS line-unfolding and VEVENT parsing are small. If a parsing library is needed, check it with Context7 first.

   **Address redaction happens in the adapter**, before any text reaches the model. The adapter keeps title, times, URL, host and a locality derived from the `LOCATION` city or the description's city line. It drops `DESCRIPTION` except for the first non-address paragraph, truncated.

5. **Knowledge skill:**
   - Generalize `skills/edge-india/scripts/refs.ts` and `knowledge-sync.ts` into a shared `skills/community-knowledge/` reader. Its configuration (source hosts, mirror base, knowledge dir, env prefix) comes from `edition.json`.
   - `skills/fractal-boston/` is then just `SKILL.md` plus `references/`.
   - The upstream fetch is a new `scripts/sync-community-references.ts --edition fractal-boston` run by a GitHub workflow that opens a PR, mirroring `sync-edge-india-references.yml`. There is no `p2p-lanes` indexer for Fractal, so the script scrapes the allow-listed pages itself and converts them to Markdown.

6. **Identity text:**
   - `workspace/AGENTS.md` and `SOUL.md` get a `{{community_context}}` block, filled from `editions/<id>/community.md` at install time. `install/profile.ts` already splices `constitution.md` this way.
   - The Index prompt preambles get the same treatment.
   - The Fractal Boston community text follows the site's voice: warm, low-key, do-ocracy, "membership is a mindset".

7. **Index Network:** Fractal Boston gets its own Index experiment network. No code change is needed, because network membership follows the key (`index-mcp.ts:463`). The manifest records the network id for documentation and for the operator's signup calls.

8. **Python timezone fallback:** the six copies read `AV_COMMUNITY_TIMEZONE` and, when it is absent, `edition.json`, before falling back to `Asia/Kolkata`. "IST" in tool descriptions becomes "community local time".

## Risks / Trade-offs

- [Home addresses in Luma descriptions leak through the agent] → Redact in the adapter, with a test fixture built from a real feed sample that contains a street address. The spec forbids street addresses in replies.
- [Refactoring India code paths breaks live residents] → The default edition must pass the existing suites unchanged. Roll out with the existing Roll workflow behind a tag, and add a test that diffs the default-edition install against current `main`.
- [Scraping fractal.boston breaks when the site changes] → Changes arrive as PRs a human reviews, and boxes keep the last merged snapshot.
- [Members expect Discord, not Telegram] → Out of scope for v1. Recorded as the first follow-up so it isn't lost.
- [Fractal founders have not agreed to member data in Index] → Treated as a gate on the Index task group. Calendar and knowledge work proceeds without it.

## Migration Plan

1. Land the edition seam with only `editions/edge-india.yaml`. Verify India boxes are unchanged with the default-edition diff test and a canary Roll.
2. Add the Luma adapter, the community-knowledge generalization and `editions/fractal-boston.yaml`.
3. Install a Fractal Boston agent locally on Hermes with `--edition fractal-boston` and a dev Index key, and run the evals.
4. Rollback: `editions/` is additive. Reverting the tag restores today's hard-coded paths, and India boxes never read a Fractal file.

## Open Questions

- Should the persona be named something other than "Edge" for Fractal? This defaults to a manifest field, so the answer only changes a value.
- Is the Substack full-text public, or only previews? This affects how much of it the snapshot can hold, not the design.
