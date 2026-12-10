# Spec Delta

## ADDED Requirements

### Requirement: Assistant history from data exports
The harvester SHALL support ChatGPT, claude.ai, Gemini web and Discord history as four sources fed by data export files the person downloaded and added. Adding an export SHALL detect which provider it is from and reject a file it does not recognize. The export file SHALL be read in place and SHALL NOT be copied into ambient's store.

#### Scenario: Adding a ChatGPT export
- **WHEN** the person runs `ambient export add` with a ChatGPT data export zip
- **THEN** ambient reports it as a ChatGPT export with its conversation count and date range, and turns the `chatgpt` source on

#### Scenario: Unrecognized file
- **WHEN** the person adds a zip that is not a known export
- **THEN** ambient refuses it, names the four kinds it accepts, and changes no settings

#### Scenario: Export not copied
- **WHEN** an export is added and a harvest runs
- **THEN** ambient's folder holds only the export's location and the harvested records, not the export file

### Requirement: Only the person's prompts from exports
From an export, the harvester SHALL keep only text the person typed and conversation titles within the harvest window. It SHALL NOT store model replies, uploaded files, images, custom instructions or saved memory.

#### Scenario: A claude.ai conversation
- **WHEN** a claude.ai conversation in the window holds three messages from the person and three replies
- **THEN** only the person's three messages and the conversation title are stored

#### Scenario: Outside the window
- **WHEN** an export holds two years of ChatGPT history and the window is the last 14 days
- **THEN** only messages from those 14 days are stored

### Requirement: Discord from the data package only
The harvester SHALL support Discord as an export-fed source read from Discord's official data package. It SHALL keep only messages the person sent in the window, and SHALL NOT store server, channel or direct-message names, other people's names or ids, or attachments. It SHALL NOT read Discord through any tool that signs in with the person's account token.

#### Scenario: A direct message channel
- **WHEN** the data package holds a DM channel named after the other person, with five messages the person sent in the window
- **THEN** the five messages are stored with an opaque conversation id, and the other person's name is not stored

#### Scenario: Attachment-only message
- **WHEN** a message the person sent holds only an attachment and no text
- **THEN** it is not stored

### Requirement: Export freshness in the harvest report
For each export-fed source, the harvest report SHALL state the export's age and the date of its newest conversation, and SHALL warn when the export ends before the harvest window does.

#### Scenario: Stale export
- **WHEN** the ChatGPT export's newest conversation is 10 days before the end of a 14-day window
- **THEN** the report warns that ChatGPT history after that date is missing and suggests requesting a new export
