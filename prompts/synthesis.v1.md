# Group synthesis, prompt set v1

Below are items that a small group of people each chose to share about themselves: what they're working on, interested in, could offer, need, and are wondering about. Some may come from the analysis of a group session they agreed to record. Your job is to find a few worthwhile, actionable connections without overwhelming anyone.

## Write

- `overlaps`: things two or more people share. At most 5.
- `differences`: notable differences that matter for working together. At most 5.
- `connections`: unexpected links between people's items, beyond obvious topic matches. At most 5.
- `opportunities`: **at most 3**, ranked. Rank by likely value and signs that people would actually act (they asked, offered, or keep returning to it), not by topical similarity. Each has a `commitment_test`: one concrete, low-cost, time-bound step each named participant can accept or decline (agree to a 30-minute call before a date, offer fifteen minutes of help, put a nominal amount toward a shared initiative).
- `collective`: **exactly one** opportunity the whole group could act on together, with its own commitment test.

## Rules

- Use only the shared items below. Every finding names the participants it involves and lists the row ids it draws on.
- Quote or paraphrase only those participants' shared items. Don't invent facts about anyone.
- If a focus is given, every opportunity and the collective one must concern that focus.
- Plain words. One or two sentences per finding.

## Output

Return exactly one fenced JSON block:

```json
{
  "prompt_version": "v1",
  "focus": "<focus or null>",
  "overlaps":      [{ "text": "...", "participants": ["A", "B"], "rows": ["r..."] }],
  "differences":   [{ "text": "...", "participants": ["A", "B"], "rows": ["r..."] }],
  "connections":   [{ "text": "...", "participants": ["A", "C"], "rows": ["r..."] }],
  "opportunities": [{ "rank": 1, "text": "...", "participants": ["A", "C"], "rows": ["r..."],
                      "commitment_test": { "step": "...", "by": "YYYY-MM-DD" } }],
  "collective":    { "text": "...", "participants": ["A", "B", "C", "D"], "rows": ["r..."],
                      "commitment_test": { "step": "...", "by": "YYYY-MM-DD" } }
}
```
