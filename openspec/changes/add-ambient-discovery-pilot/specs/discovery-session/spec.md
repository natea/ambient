# Spec Delta

## Purpose

Run a short, playful, recorded group conversation seeded with AI-generated provocations about what a community could do together. Then analyze the transcript to learn whether the method surfaces possibilities that would not otherwise have emerged.

## ADDED Requirements

### Requirement: Community DNA brief
Before a session, the system SHALL produce a brief of the community covering its people (only from approved, shared digest items and public sources), values, interests, strengths, culture, and what has already been tried or discussed, with a source for each point.

#### Scenario: Brief from allowed sources only
- **WHEN** the Fractal Boston brief is generated
- **THEN** it draws only on public Fractal Boston pages, approved shared digest items and transcripts the participants agreed to use, and every point cites one of them

### Requirement: Fifty provocations across fixed categories
The system SHALL generate 50 ideas for what the community could do together, spread across a fixed, versioned category list, and ranging within each category from obvious to absurd. Each idea SHALL be one sentence phrased as "What if <community> ...". The set SHALL record its prompt version, category list version and inputs.

#### Scenario: Shape of the set
- **WHEN** a provocation set is generated
- **THEN** it holds exactly 50 ideas, every category in the list has at least 3, and each category includes at least one idea labelled obvious and one labelled absurd

#### Scenario: Grounded in the community
- **WHEN** the DNA brief mentions the Fractal Clubhouse
- **THEN** at least one idea refers to it

### Requirement: Session run-of-show
The session kit SHALL include a 60 to 75 minute run-of-show with timed segments for remixing selected provocations (discuss, challenge, combine, transform, without seeking consensus) and for an unseeded "imagine new superpowers" segment. It SHALL state that nobody is asked to propose a project, commit, or agree.

#### Scenario: Facilitator uses the kit
- **WHEN** a facilitator opens the kit
- **THEN** it shows the segments with timings that add up to 60 to 75 minutes, the prompts for each, and the no-commitment framing to read at the start

### Requirement: Consent to record
The session SHALL be recorded and transcribed only when every participant has agreed. Participants SHALL be able to ask for parts of the transcript to be removed before analysis.

#### Scenario: Removal request
- **WHEN** a participant asks to remove a passage after the session
- **THEN** the passage is removed from the transcript before any analysis runs

### Requirement: Transcript analysis
After a session, the system SHALL analyze the transcript and report: expressed interests, implied interests, asymmetries (what some want and others could give), ideas that were transformed or combined, and up to 10 candidate opportunities. Each finding SHALL cite the transcript passage it comes from.

#### Scenario: Implied interest
- **WHEN** a participant says they'd "never have time to organize a carpool but would join one"
- **THEN** the analysis lists an implied interest in a carpool, citing that passage

### Requirement: Evidence-based evaluation
The analysis SHALL assess the session on surprise (participants recognized possibilities they hadn't considered), generativity (unexpected ideas, connections or transformations) and actionable curiosity (opportunities participants later wanted to explore), each with cited examples, and SHALL report which activities produced the most interesting results.

#### Scenario: Evidence cited
- **WHEN** the evaluation claims the remix segment was generative
- **THEN** it cites at least one transcript passage where an idea was combined or transformed

### Requirement: Participant experience ratings
Each participant SHALL be asked to rate whether the session felt enjoyable, safe and worth repeating, and the ratings SHALL be stored with the session's prompt and category versions.

#### Scenario: Ratings collected
- **WHEN** the session ends
- **THEN** each participant is asked the three questions and their answers are stored with the session's versions

#### Scenario: Deciding whether to scale
- **WHEN** the evaluation is complete
- **THEN** it ends with a recommendation on whether to try a larger Fractal gathering with several small groups, and what to change
