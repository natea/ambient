# Spec Delta

## Purpose

Turn a person's harvested context into a short, reviewable, source-linked digest of what they are doing, want and could offer (ambient intent), plus generated possibilities they may not know they want (latent intent).

## ADDED Requirements

### Requirement: Structured personal digest
The digest SHALL hold short items in these sections: current projects, interests, offers (things the person could give or teach), needs (things they want or are looking for) and open questions. Each section SHALL have at most 5 items, and each item SHALL be one or two sentences.

#### Scenario: Digest shape
- **WHEN** a digest is produced
- **THEN** it has the five sections, none with more than 5 items

### Requirement: Two ways to produce a digest
A digest SHALL be produced either by the person's own assistant from a handoff packet (the default, see assistant-handoff) or by the built-in digest (a fallback for people with no assistant, and a baseline for comparison). Both SHALL meet every requirement in this spec. Each digest SHALL record which way produced it and, for an assistant, the name the person gives.

#### Scenario: Recorded producer
- **WHEN** Nate imports a digest written by his assistant and also runs the built-in digest on the same window
- **THEN** both are stored, each with its producer and prompt version, and he can review either

### Requirement: Source links for every item
Each digest item SHALL link to the local records it was drawn from, so the person can check why it is there. These links SHALL be visible only on the person's device.

#### Scenario: Checking an item
- **WHEN** the person opens a digest item during review
- **THEN** they can see the source records (for example two Claude sessions and a calendar event) behind it

### Requirement: Provocations
The digest SHALL include about 10 provocations: specific possibilities the person might act on, collaborate on or offer, framed as suggestions to sift rather than recommendations. At least half SHALL go beyond matching a stated need with a stated offer.

#### Scenario: Provocation set
- **WHEN** a digest is produced
- **THEN** it holds between 8 and 12 provocations, each one sentence, each tied to at least one digest item

### Requirement: Selected context, not a dump
The digest step, whichever way it is produced, SHALL work from extracted, condensed context per source (for example session titles and summaries, posts the person wrote, event titles) rather than full raw transcripts, and the prompt and framework used SHALL be versioned so results can be compared across runs.

#### Scenario: Prompt version recorded
- **WHEN** two digests are produced with different prompt versions
- **THEN** each digest records the prompt version it used

### Requirement: Sensitive material flagged
The system SHALL flag items, including items in an imported digest, that mention health, finances, legal matters, relationships, other named people, or employer-confidential work, so the review gate shows them as sensitive.

#### Scenario: Health mention
- **WHEN** an item is drawn from a session about a medical issue
- **THEN** the item is marked sensitive in review
