# Spec Delta

## ADDED Requirements

### Requirement: iMessage, own messages only
The harvester SHALL support iMessage and SMS as a source that is off by default. It SHALL read only messages the person sent within the harvest window, and SHALL NOT read the text of messages other people sent. Reactions, unsent messages, attachments and conversation-event rows SHALL be skipped.

#### Scenario: A one-to-one conversation
- **WHEN** a conversation in the window holds four messages the person sent and six from the other person
- **THEN** only the person's four messages are stored

#### Scenario: A tapback
- **WHEN** the person reacted to a message with a tapback
- **THEN** the reaction is not stored as a message

#### Scenario: Off until turned on
- **WHEN** a person who has not enabled iMessage runs a harvest
- **THEN** the Messages database is not opened

### Requirement: iMessage is read without any way to send
The harvester SHALL read iMessage by opening the Messages database read-only. It SHALL NOT use any tool that can send messages, react, or drive the Messages app, and SHALL NOT change the database.

#### Scenario: No sending path
- **WHEN** the iMessage adapter runs
- **THEN** it opens the database read-only and starts no other process

#### Scenario: Messages app is open
- **WHEN** a harvest reads iMessage while the Messages app is running
- **THEN** the harvest completes and the Messages database is unchanged

### Requirement: No contact identifiers from iMessage
The harvester SHALL NOT store phone numbers, email addresses, contact names or group names from iMessage. A conversation SHALL be identified only by an opaque id that is stable on this Mac.

#### Scenario: Stored record
- **WHEN** a sent message to a phone number is harvested
- **THEN** the stored record holds the message text, its time and an opaque conversation id, and no phone number

### Requirement: Clear permission prompt for iMessage
When iMessage is enabled but the database cannot be read, the harvest report SHALL say that Full Disk Access is needed, for which app, and that it gives that app access to every file on the Mac, not just Messages.

#### Scenario: No Full Disk Access
- **WHEN** iMessage is enabled and the terminal running `ambient` lacks Full Disk Access
- **THEN** the harvest completes, and the report lists iMessage as unavailable with the Full Disk Access explanation
