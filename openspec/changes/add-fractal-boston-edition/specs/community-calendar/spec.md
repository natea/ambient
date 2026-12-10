# Spec Delta

## Purpose

Read-only access to a community's events from the backend its edition configures: EdgeOS for Edge City editions, or a public Luma ICS feed for communities like Fractal Boston.

## ADDED Requirements

### Requirement: Luma ICS calendar backend
The system SHALL read events from a public Luma calendar ICS feed named in the edition. For each event it SHALL give the title, start and end in the community timezone, the public event URL, and the host name.

#### Scenario: Upcoming events
- **WHEN** a Fractal Boston resident asks what is happening this week
- **THEN** the agent lists events from the Fractal Boston Luma feed that start within the next 7 days in America/New_York, each with its luma.com link

#### Scenario: Today's events for the brief
- **WHEN** the morning brief gathers facts
- **THEN** it includes the events whose start falls on the current local date, and no other events

### Requirement: Event location privacy
The system SHALL NOT pass street addresses or unit numbers from event descriptions or location fields to the model or to the resident. It SHALL give at most a neighborhood or city (for example "Somerville") and the event link, where registered guests can see the full address.

#### Scenario: Member-hosted event at a home
- **WHEN** an ICS event description contains a street address and unit number
- **THEN** the agent's facts and replies contain only the city or neighborhood and the luma.com link, never the street address

### Requirement: Calendar freshness and failure
The system SHALL cache the feed locally and refresh it at most every 30 minutes and at least every 12 hours. If a refresh fails it SHALL use the last good copy, and it SHALL say the schedule may be out of date when that copy is older than 24 hours.

#### Scenario: Feed unreachable
- **WHEN** the feed cannot be fetched and the cached copy is 30 hours old
- **THEN** the agent answers from the cache and says the schedule may be out of date

#### Scenario: No cache and no feed
- **WHEN** the feed cannot be fetched and there is no cached copy
- **THEN** the agent says it cannot reach the calendar right now and gives the community's public calendar URL

### Requirement: Read-only calendar
The Luma backend SHALL NOT register, RSVP or change events. Requests to RSVP SHALL be answered with the event link.

#### Scenario: RSVP request
- **WHEN** a resident asks the agent to sign them up for a Fractal Boston event
- **THEN** the agent gives the event's luma.com link and says registration happens there
