# Spec Delta

## ADDED Requirements

### Requirement: opencode sessions
The harvester SHALL support opencode sessions as a source, read from opencode's local database on the person's Mac without changing it. It SHALL keep only text the person typed and each session's title, and SHALL NOT store anything opencode or the model wrote. The source SHALL be on by default only when the database exists.

Anything opencode or the model wrote means assistant messages, reasoning, tool calls, tool output, patches, file attachments, and text opencode adds to a user message itself.

#### Scenario: Only typed text is kept
- **WHEN** an opencode session in the window holds two typed messages, one attached file, five tool calls and four assistant replies
- **THEN** the harvest stores the two typed messages and the session title, and nothing else from that session

#### Scenario: Database is never changed
- **WHEN** a harvest reads opencode while opencode is running
- **THEN** the harvest opens the database read-only, and opencode's data is unchanged afterwards

#### Scenario: Subagent sessions
- **WHEN** an opencode session started a subagent session of its own
- **THEN** the subagent session is skipped, because its user turns were written by the model, not the person
