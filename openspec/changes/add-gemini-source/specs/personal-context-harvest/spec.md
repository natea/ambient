# Spec Delta

## ADDED Requirements

### Requirement: Gemini CLI sessions
The harvester SHALL support Gemini CLI sessions as a source, read from the session history Gemini CLI saves on the person's Mac. It SHALL keep only text the person typed and a title for each session, and SHALL NOT store anything Gemini CLI wrote or injected. The source SHALL be on by default only when saved sessions exist.

Anything Gemini CLI wrote or injected means model replies, thoughts, tool calls, tool output, and memory or environment context added to user turns.

#### Scenario: Only typed text is kept
- **WHEN** a Gemini CLI session in the window holds three typed prompts, two tool calls and three model replies
- **THEN** the harvest stores the three prompts and the session title, and nothing else from that session

#### Scenario: No saved sessions
- **WHEN** Gemini CLI is installed but has saved no sessions
- **THEN** the harvest report lists Gemini CLI as unavailable and says how to turn on session saving

#### Scenario: One extract per session
- **WHEN** a Gemini CLI session in the window has four typed prompts
- **THEN** the packet holds one extract for that session with its date, title, prompt count and the start of the first three prompts
