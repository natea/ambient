# Spec Delta

## Purpose

Each edition ships a source-linked, locally cached snapshot of its community's public pages, so the agent answers questions about the community from verified text with links rather than guessing or fetching live during a turn.

## ADDED Requirements

### Requirement: Fractal Boston knowledge snapshot
The `fractal-boston` knowledge skill SHALL hold a snapshot of the public Fractal Boston sources named in its manifest: the fractal.boston pages (home, about, activities, values, join, new-member guide, calendar how-to, event hosting guide), the Fractal Boston Substack, and the learn.fractal.boston course catalog. Each document SHALL record its source URL and retrieval time.

#### Scenario: Community question answered from snapshot
- **WHEN** a resident asks how to host a Fractal Boston event
- **THEN** the agent answers from the hosting guide in the snapshot and cites the fractal.boston URL

#### Scenario: Question the snapshot does not cover
- **WHEN** a resident asks about something not in any snapshot document
- **THEN** the agent says it does not have that information and points to the most relevant public page, without inventing an answer

### Requirement: No live fetch during a resident's turn
The agent SHALL read community knowledge only from the local snapshot during a resident's turn.

#### Scenario: Turn-time read
- **WHEN** the agent answers a community question
- **THEN** no network request is made to the source sites during that turn

### Requirement: Snapshot sync
A scheduled sync SHALL refresh the snapshot from the published copy in this repository, and an upstream job SHALL propose source changes as a pull request for review, never committing to the default branch directly. Only hosts on the edition's allow-list SHALL be fetched.

#### Scenario: Source page changes
- **WHEN** fractal.boston/values changes
- **THEN** a pull request updating the snapshot is opened, and boxes pick up the new text only after it is merged

#### Scenario: Host not allow-listed
- **WHEN** a source document links to a host outside the allow-list
- **THEN** the sync does not fetch it
