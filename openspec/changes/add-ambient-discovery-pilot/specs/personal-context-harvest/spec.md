# Spec Delta

## Purpose

Collect a person's own recent digital output from sources they choose, on their own Mac, into a local store the digest can read. Raw data never leaves the device.

## ADDED Requirements

### Requirement: Opt-in sources
The harvester SHALL collect only from sources the person has explicitly connected. It SHALL support Claude transcripts (Claude Code sessions and claude.ai exports), Google Calendar, browser history, X/Twitter posts, Reddit posts and comments, LinkedIn posts, Gmail, WhatsApp and Slack (each workspace enabled separately), each as a separately enabled source. A source with no available connector SHALL be shown as unavailable, not silently skipped.

#### Scenario: Only connected sources are read
- **WHEN** a person has connected Claude Code and Google Calendar only
- **THEN** a harvest reads those two sources and no others

#### Scenario: Source without a connector
- **WHEN** a person tries to enable WhatsApp and no WhatsApp connector is installed
- **THEN** the harvester reports WhatsApp as unavailable and names what is missing

### Requirement: Bounded time window
Each harvest SHALL cover a stated time window (default the last 14 days), and records outside it SHALL NOT reach the digest.

#### Scenario: Default window
- **WHEN** a harvest runs with no window given on 2026-12-20
- **THEN** only records dated 2026-12-06 through 2026-12-20 are passed on

### Requirement: Raw data stays local
Harvested records SHALL be stored only on the person's device. The harvester SHALL NOT send raw records to any other participant, shared space or network service. Text MAY leave the device only in two ways: to the LLM provider the person chose, for condensing extracts or the built-in digest, and as a context packet the person approved and handed to their own assistant.

#### Scenario: No raw upload
- **WHEN** a harvest, handoff and digest import complete
- **THEN** the only data that has left the device is the text sent to the person's chosen LLM provider for condensing and the packet the person approved for their assistant

### Requirement: Own words by default
For message sources (Gmail, WhatsApp, Discord, Slack), the harvester SHALL pass on only messages the person wrote, unless the person turns on thread context for that source. Other people's messages SHALL never be included in anything shared.

#### Scenario: Gmail thread
- **WHEN** a Gmail thread holds three messages from the person and five from others, and thread context is off
- **THEN** only the person's three messages reach the digest

#### Scenario: Slack DM
- **WHEN** a Slack DM in the window holds four messages from the person and six from the other person
- **THEN** only the person's four messages reach the digest, matched by the person's user id in that workspace, not by display name

### Requirement: Read-only collectors
The harvester SHALL run every collector in a mode that cannot send, post, delete or change anything in the source account. A collector that has no enforced read-only mode SHALL NOT be used.

#### Scenario: Gmail and Calendar through gog
- **WHEN** the harvester runs `gog`
- **THEN** it passes `--gmail-no-send` and an `--enable-commands` allow-list containing only the read commands it needs (Gmail search and get, Calendar events and freebusy), uses an account authorized with read-only scopes, and any other `gog` command is refused

#### Scenario: WhatsApp through wacli
- **WHEN** the harvester runs `wacli`
- **THEN** it runs with `--read-only` (or `WACLI_READONLY=1`) and only passes on messages selected with `--from-me`

#### Scenario: Slack through Slackdump
- **WHEN** the harvester runs `slackdump`
- **THEN** it runs only `search messages` and `workspace list`, refuses any other subcommand, and never reads or copies Slackdump's stored session

### Requirement: Per-workspace Slack consent
The harvester SHALL enable Slack one workspace at a time. Before enabling a workspace, it SHALL tell the person that Slackdump reads with their own signed-in session and that some workspaces forbid exporting that way, and SHALL ask the person to confirm the workspace allows it.

#### Scenario: Only enabled workspaces are read
- **WHEN** a person is signed into two Slack workspaces in Slackdump and has enabled one
- **THEN** a harvest reads only the enabled workspace

#### Scenario: Enabling needs confirmation
- **WHEN** a person enables a Slack workspace
- **THEN** the harvester shows the workspace-policy note and does not enable the workspace until the person confirms

### Requirement: Coarse availability, not event details
When the harvester collects calendar availability for sharing, it SHALL reduce it to busy or free blocks of at least half a day (for example "busy Tue afternoon"). Event titles, attendees and locations SHALL NOT be part of shareable availability.

#### Scenario: Availability for a group plan
- **WHEN** a person shares availability for the next four weeks
- **THEN** the shared data holds only half-day busy and free blocks with no event details

### Requirement: Harvest report
Each harvest SHALL report, per source, how many records it collected, the window, and any errors.

#### Scenario: One source fails
- **WHEN** the LinkedIn connector fails and the others succeed
- **THEN** the harvest completes, the report shows LinkedIn as failed with its error, and the digest notes LinkedIn is missing
