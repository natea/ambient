# Proposal: Add a Fractal Boston edition of AgentVillage

## Why

Fractal Boston (https://fractal.boston) is an ongoing social community in Cambridge and Somerville, run as a do-ocracy. Members host dinners, coworking, walks and a member-taught "university". It wants the same personal community agent that Edge City residents had. Right now AgentVillage is hard-wired to one time-boxed popup: Edge City India (Mandrem weather, Asia/Kolkata day boundaries, EdgeOS calendar and directory, `edge-india` knowledge, post-event shutdown policy). So a second community can only be served by forking. Fractal Boston is a good first non-Edge edition because its calendar is already public (Luma ICS) and it has no fixed end date. That forces the "edition" seam to exist instead of another hard-coded village.

## What Changes

- Introduce an **edition manifest**: one declarative file per community. It names the community, its timezone and home location, which calendar and directory backends it uses, which knowledge skill it ships, its chat surfaces, its Index network, and whether it is a time-boxed popup or an ongoing community. The installer and the scheduled-job scripts read the active edition instead of hard-coded India values. The manifest compiles to the existing `AV_COMMUNITY_*` variables that Mox already uses, so the control plane and the box image keep working.
- Ship the existing Edge City India behavior as the `edge-india` edition so current residents see no change. The India hard-codes become that edition's values.
- Add a **Luma calendar backend** that reads a community's public Luma ICS feed (Fractal Boston: `cal-eaCgUf5M0Nu3i1G`, about 260 events) and answers "what's on" questions and brief calendar facts. It never exposes private addresses.
- Add a **`fractal-boston` knowledge skill**. It holds a verified snapshot of fractal.boston (about, activities, values, join, new-member guide, hosting and calendar guides), the Substack and the learn.fractal.boston course catalog, with source links and a sync job like `edge-india`'s.
- Add Fractal Boston **identity and voice** to the workspace: warm, low-key, do-ocracy. Membership comes from showing up and contributing back, not from status.
- Make the **morning brief** and other scheduled jobs edition-aware: local timezone (America/New_York), local weather (Somerville, MA), and delivery windows in local time.
- Make the **post-event lifecycle policy** apply only to popup editions. An ongoing edition never auto-pauses its jobs.
- Provision a **Fractal Boston Index Network** (separate from Edge City) for member discovery and introductions.
- **Not in v1:** a Discord surface, a member directory (Fractal Boston has none), EdgeOS integration, hosted provisioning through the Edge City control plane, and Fractal-specific mini-apps. See design.md.

## Capabilities

### New Capabilities

- `edition-config`: Declaring a community edition and selecting it at install time. Covers identity, timezone, location, backends, knowledge, surfaces, Index network and lifecycle, plus the guarantee that the default edition preserves Edge City India behavior.
- `community-calendar`: Read-only access to a community's event calendar from a configured backend (EdgeOS or a public Luma ICS feed). Covers listing upcoming events, today's events for the brief, freshness, and privacy of event locations.
- `community-knowledge`: A per-edition, source-linked, locally cached snapshot of a community's public pages. The agent answers community questions from it, and a sync job keeps it fresh without live fetches during a resident's turn.
- `scheduled-jobs`: The proactive jobs (morning brief, memory curation, token audit, Index drops) run in the edition's timezone and location and follow the edition's lifecycle (popup versus ongoing).

### Modified Capabilities

None. The repo has no OpenSpec specs yet. Existing Edge City behavior is captured as the default edition under `edition-config`.

## Impact

- **Code:** `install/install.ts`, `install/install_index.ts`, `install/install_edgeos.ts`, `install/post_village_policy.ts`, `install/jobs.ts` and the cron prompts and scripts under `skills/index-network/` (the brief's weather and timezone). Also a new `editions/` directory, a new `skills/fractal-boston/` and a new calendar backend skill or plugin for Luma ICS.
- **Workspace:** `workspace/` identity and community files become per-edition, or get an edition overlay.
- **CI:** a new sync workflow for Fractal Boston references, modeled on `.github/workflows/sync-edge-india-references.yml`.
- **External:** a new Index Network experiment network and master key for Fractal Boston. The founders (Grin and Ben) must agree before any member data goes into Index. The Luma ICS feed is public and read-only.
- **Residents of Edge City India:** none. The default edition must reproduce current behavior, and the existing tests must pass unchanged.
