# Spec Delta

## ADDED Requirements

### Requirement: Codex CLI sessions
The harvester SHALL support Codex CLI sessions as a source, read from Codex's local session logs. It SHALL keep only text the person typed and a session title, and SHALL NOT store replies, reasoning, tool calls or output, developer messages, or context Codex injects into user turns. It SHALL be on by default only when the logs exist.

#### Scenario: Only typed text is kept
- **WHEN** a Codex session in the window holds two messages the person typed, an injected environment block, three tool calls and four assistant replies
- **THEN** the harvest stores the two typed messages and the session title, and nothing else from that session

#### Scenario: Session outside the window
- **WHEN** a Codex session's messages are all dated before the harvest window
- **THEN** none of its messages are stored

#### Scenario: Codex not installed
- **WHEN** the person has never run Codex and `~/.codex/sessions/` does not exist
- **THEN** the harvest report lists Codex as unavailable and the harvest completes

#### Scenario: One extract per session
- **WHEN** a Codex session in the window has five typed messages
- **THEN** the packet holds one extract for that session with its date, title, message count and the start of the first three messages
