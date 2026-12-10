# Spec Delta

## Purpose

Proactive jobs (morning brief, Index drops and summaries, memory curation, token audit, knowledge sync) run on the edition's local clock and location, and follow the edition's lifecycle.

## ADDED Requirements

### Requirement: Local time for schedules and windows
Cron times, delivery windows and quiet hours SHALL be interpreted in the edition's timezone.

#### Scenario: Boston morning brief
- **WHEN** the Fractal Boston edition is installed with default job settings
- **THEN** the morning brief runs at 08:00 America/New_York and is delivered only between 05:00 and 11:00 America/New_York, including across daylight-saving changes

### Requirement: Local weather in the brief
The brief SHALL use the edition's home location and temperature unit for weather.

#### Scenario: Somerville weather
- **WHEN** the Fractal Boston brief is built
- **THEN** its weather facts are for the edition's Somerville, MA coordinates in Fahrenheit

### Requirement: Lifecycle-aware job policy
For a `popup` edition, the post-event job policy SHALL apply after the edition's end instant, as it does for India today. For an `ongoing` edition, the post-event policy SHALL never pause or gate jobs.

#### Scenario: Ongoing community after any date
- **WHEN** a Fractal Boston agent runs its jobs on any date
- **THEN** no job is paused or skipped for post-event reasons

#### Scenario: India unchanged
- **WHEN** an `edge-india` agent runs after 2026-11-01T18:30Z
- **THEN** covered jobs stay gated exactly as they are today

### Requirement: Edition-named jobs
Installed cron job names SHALL use the edition's display prefix, and an upgrade SHALL replace a box's existing jobs without leaving duplicates.

#### Scenario: Reinstall
- **WHEN** the Fractal Boston installer runs twice on the same box
- **THEN** each job exists exactly once
