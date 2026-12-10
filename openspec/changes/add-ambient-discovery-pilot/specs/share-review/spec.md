# Spec Delta

## Purpose

Make sure nothing private leaves a person's device by accident. Every extract handed to the person's assistant and every item shared to the group passes an explicit approval.

## ADDED Requirements

### Requirement: Review before handoff
Before a context packet goes to the person's assistant, the person SHALL see the condensed extracts grouped by source, with sensitive ones flagged, and SHALL be able to drop a whole source or single extracts. Extracts flagged sensitive SHALL start excluded. The share log SHALL record each handoff: when, which assistant the person named, the prompt version and the exact packet text.

#### Scenario: Sensitive extract
- **WHEN** an extract about a medical appointment is flagged sensitive
- **THEN** it starts excluded from the packet, and goes in only if the person turns it on

#### Scenario: Handoff logged
- **WHEN** the person copies a packet to the clipboard
- **THEN** the share log holds an entry with the time, the assistant name, the prompt version and the packet text

### Requirement: Nothing shared by default
Every digest item and provocation SHALL start as not shared. Only items the person approves SHALL be shared.

#### Scenario: Unreviewed digest
- **WHEN** a person produces a digest and does not review it
- **THEN** nothing from it is shared

#### Scenario: Digest from an assistant
- **WHEN** a person imports a digest their assistant wrote
- **THEN** every item starts unshared and goes through the same review as a built-in digest

### Requirement: Per-item approve, edit or drop
The review step SHALL let the person approve, edit, or drop each item, and add free-text items of their own. Edited text SHALL replace the original in what is shared.

#### Scenario: Edit before sharing
- **WHEN** the person edits an item to remove a client name and approves it
- **THEN** the shared item contains the edited text and not the original

### Requirement: Sensitive items need a second confirmation
Items flagged sensitive SHALL require a separate confirmation before they are shared.

#### Scenario: Approving a sensitive item
- **WHEN** the person approves an item flagged sensitive
- **THEN** they are asked once more to confirm before it is shared

### Requirement: No source links leave the device
Shared items SHALL NOT include local source links, record ids, email addresses, phone numbers or URLs of private pages.

#### Scenario: Scrub on share
- **WHEN** an approved item's text contains an email address
- **THEN** the share step blocks it and asks the person to edit it

### Requirement: Share log
The system SHALL keep a local log of every share: when, where to, and the exact text that left the device. The person SHALL be able to withdraw a shared item, which removes it from the shared space and from future syntheses.

#### Scenario: Withdraw
- **WHEN** the person withdraws an item they shared yesterday
- **THEN** it is removed from the shared space, and the next synthesis does not use it
