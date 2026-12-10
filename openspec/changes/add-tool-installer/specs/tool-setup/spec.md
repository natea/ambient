# Spec Delta

## Purpose

Get the external tools that ambient's collectors depend on installed at known-good versions, and guide a person through each source's sign-in, so a first harvest works without manual installs.

## ADDED Requirements

### Requirement: Pinned, verified tools
Ambient SHALL install each collector tool at the exact version pinned in its tools manifest, and SHALL verify each download against the manifest's SHA-256 checksum before installing it. A download that does not match SHALL be discarded and reported, and nothing SHALL be installed from it.

#### Scenario: Checksum matches
- **WHEN** setup downloads the pinned `wacli` for Apple Silicon and its checksum matches the manifest
- **THEN** `wacli` is installed and setup reports its version

#### Scenario: Checksum mismatch
- **WHEN** a downloaded file's checksum differs from the manifest
- **THEN** setup deletes the download, installs nothing for that tool, and names the tool and both checksums

### Requirement: Installed only where ambient owns
Ambient SHALL install tools only into its own data folder, SHALL NOT ask for administrator rights, and SHALL NOT change files outside its own folder. When running a collector, ambient SHALL use its own installed copy in preference to any copy on the PATH.

#### Scenario: Another version on the PATH
- **WHEN** Homebrew's older Slackdump is on the PATH and setup has installed the pinned Slackdump
- **THEN** harvests run the pinned Slackdump

#### Scenario: No admin rights
- **WHEN** setup installs every tool in the manifest
- **THEN** it never runs `sudo` and writes only inside ambient's data folder

### Requirement: Only what enabled sources need
Setup SHALL install only the tools required by sources the person has turned on, and SHALL list, before downloading, which tools it will install and why.

#### Scenario: Calendar only
- **WHEN** the only sources on are Claude Code, Granola and Google Calendar
- **THEN** setup installs `gog` and nothing else

### Requirement: Guided sign-ins
For each enabled source that needs a sign-in, setup SHALL run or explain that sign-in, using read-only access wherever the source offers it, and SHALL confirm the sign-in works before moving on. A source whose sign-in is skipped SHALL stay listed as not ready.

#### Scenario: Gmail and Calendar
- **WHEN** setup reaches Google Calendar
- **THEN** it starts the `gog` sign-in with read-only Gmail and Calendar access, and afterwards confirms the account has no write access

#### Scenario: Skipped sign-in
- **WHEN** the person skips the WhatsApp pairing
- **THEN** setup finishes, and its summary lists WhatsApp as not ready with the step still to do

### Requirement: Check without changing anything
`ambient setup --check` SHALL report, for each source, whether it is on, whether its tool is installed at the pinned version, and whether it is signed in, and SHALL NOT download, install or sign in anything.

#### Scenario: Out-of-date tool
- **WHEN** `gog` is installed at an older version than the manifest pins
- **THEN** `--check` lists it as out of date and suggests `ambient setup --update`
