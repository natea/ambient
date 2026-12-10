# Spec Delta

## Purpose

Combine the approved digests of a small group into a short report that surfaces a few worthwhile, actionable connections without overwhelming anyone, and collect feedback so the group learns what works.

## ADDED Requirements

### Requirement: Synthesis from approved items only
The synthesis SHALL use only items participants have shared and the analysis of sessions they agreed to record, and SHALL name for each finding which participants' items or which transcript passages it draws on.

#### Scenario: Attribution
- **WHEN** the report names a shared interest between two participants
- **THEN** it names those two participants and quotes or paraphrases only their shared items

### Requirement: Capped, ranked output
The report SHALL contain: overlaps, notable differences, unexpected connections, at most 3 ranked opportunities, and exactly one collective opportunity the whole group could act on. Ranking SHALL weigh likely value and signs of willingness to act over topical similarity.

#### Scenario: Many possible matches
- **WHEN** the shared items support 20 possible pairings
- **THEN** the report lists at most 3 opportunities plus 1 collective opportunity

### Requirement: Commitment tests
Each opportunity SHALL carry a small voluntary commitment test: a concrete, low-cost, time-bound step such as agreeing to a meeting, offering fifteen minutes of help, or contributing a nominal amount toward a shared initiative, which each named participant can accept or decline.

#### Scenario: Declines reveal a pattern
- **WHEN** most participants decline a June date for a gathering but accept July
- **THEN** the next report surfaces the shared July preference rather than only the individual declines

### Requirement: Optional focus
A synthesis run MAY be given a focus (for example "uses and activities for the Fractal Clubhouse"), in which case findings SHALL relate to that focus.

#### Scenario: Clubhouse focus
- **WHEN** a synthesis runs with focus "Fractal Clubhouse uses"
- **THEN** every opportunity in the report concerns the clubhouse

### Requirement: Participant feedback
After each report, each participant SHALL be able to rate each finding (useful, not useful, already knew) and add a note. Ratings SHALL be kept with the report and prompt version, so runs can be compared.

#### Scenario: Comparing runs
- **WHEN** two synthesis runs used different prompt versions
- **THEN** the ratings for each are viewable side by side by prompt version

### Requirement: Digests from any producer
The synthesis SHALL accept shared digest items whether a person's assistant, the built-in digest or the manual prompt produced them, as long as they follow the shared schema. Each shared item SHALL keep its producer and prompt version, so ratings can be compared by producer as well as by prompt version.

#### Scenario: Mixed producers
- **WHEN** Nate shares items written by his assistant and Grin shares items from the manual prompt
- **THEN** the synthesis uses both, and the ratings view can be filtered by producer
