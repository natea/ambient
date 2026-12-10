# Spec Delta

## Purpose

Lets one AgentVillage codebase serve several communities. Each community is described by a declarative edition, and the installer and runtime read the active edition instead of hard-coded Edge City India values.

## ADDED Requirements

### Requirement: Edition manifest
The system SHALL define each community as an edition manifest. The manifest declares: a stable id; a display name; the agent persona name; the community timezone (IANA); the home location (name, latitude, longitude) and temperature unit; the calendar backend and its settings; whether a directory backend exists; the knowledge skill to install; the audience id and share label; the Index Network MCP endpoint; the chat surfaces; and the lifecycle (`popup` with start and end instants, or `ongoing`).

#### Scenario: Valid manifest loads
- **WHEN** the installer is run with an edition whose manifest has every required field
- **THEN** the install proceeds and every edition-derived setting comes from that manifest

#### Scenario: Invalid manifest is refused
- **WHEN** a manifest is missing a required field or has an unknown timezone, calendar backend or lifecycle
- **THEN** the installer exits non-zero before writing anything, naming the field at fault

### Requirement: Edition selection at install time
The installer SHALL accept an edition id from a command-line flag or environment variable and apply it. When neither is given it SHALL select `edge-india`.

#### Scenario: Fractal Boston selected
- **WHEN** the installer runs with edition `fractal-boston`
- **THEN** the installed agent has timezone America/New_York, the `fractal-boston` knowledge skill, the Luma calendar backend, and the Fractal Boston audience id and share label, and it does not install the `edge-india` knowledge skill

#### Scenario: No edition given
- **WHEN** the installer runs with no edition flag or variable
- **THEN** the result matches the current Edge City India install, file for file, apart from recorded edition metadata

### Requirement: Default edition preserves Edge City India behavior
The `edge-india` edition SHALL reproduce today's behavior: Asia/Kolkata, Mandrem weather in Celsius, the EdgeOS calendar and directory, the `edge-india` knowledge skill, the `agentvillage/edgecityindia2026` audience and the post-event policy tied to 2026-11-01.

#### Scenario: Existing test suites
- **WHEN** the existing installer, plugin and skill tests run against the default edition
- **THEN** they pass without changing their expectations

### Requirement: Edition-neutral agent text
Resident-facing identity text (the workspace persona and community context, and the Index prompt preambles) SHALL take community name, place, dates and links from the active edition. No other community's name, place or dates SHALL appear in an agent's prompts.

#### Scenario: No cross-community leakage
- **WHEN** a Fractal Boston agent's installed workspace files, skills and cron prompts are searched for "Edge City India", "Mandrem", "Goa" or "IST"
- **THEN** there are no matches

### Requirement: Unavailable backends are stated plainly
When an edition declares no directory backend, the agent SHALL tell the resident that a member directory is not available for this community, and SHALL NOT point them to another community's portal or sign-in.

#### Scenario: Directory question in Fractal Boston
- **WHEN** a Fractal Boston resident asks the agent to look someone up in the member directory
- **THEN** the agent says there is no member directory and offers Index-based discovery instead
