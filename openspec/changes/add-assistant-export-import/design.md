# Design

## Context

None of the three providers lets a person read their own chat history through an API, but each offers a free export:

| Provider | How to request it | What's inside (as of late 2026, to confirm with real files) |
|---|---|---|
| ChatGPT | Settings → Data controls → Export data; emailed link | zip with `conversations.json` (or split `conversations-NNN.json`): conversations with `title`, `create_time`, and a `mapping` tree of nodes whose `message.author.role` is `user`, `assistant`, `system` or `tool` |
| claude.ai | Settings → Privacy → Export data; emailed link | zip with `conversations.json`: conversations with `name`, `created_at`, and `chat_messages` whose `sender` is `human` or `assistant`; also `projects.json` and `users.json` |
| Gemini (web and app) | Google Takeout → My Activity → Gemini Apps, format JSON | zip with `Takeout/My Activity/Gemini Apps/MyActivity.json`: one entry per prompt with `time` and the prompt in `title`. Takeout's default for My Activity is HTML, so the docs must say to pick JSON |
| Discord | Settings → Data & Privacy → Request all of my data; emailed link, can take days | zip (`package.zip`) with a `messages/` folder: `index.json` mapping channel ids to names, and one `c<channel-id>/` folder per channel with `channel.json` and the person's own messages (`messages.json`, or `messages.csv` in older packages) with id, timestamp, contents and attachments |

Discord is in this change rather than its own because the live alternative is a poor fit. DiscordChatExporter (actively maintained, release 2.48) signs in with the person's user token, which its own README says is against Discord's terms and can get the account banned, and it exports whole channels, so it would read everyone's messages to find the person's.

The pilot design (`add-ambient-discovery-pilot`) planned DataConnect export connectors for claude.ai and ChatGPT as part of the later Mac app. This change builds the readers in ambient itself so the pilot doesn't wait for that app.

## Goals / Non-Goals

**Goals:**
- One command to add any of the three exports, with the kind detected automatically.
- The same privacy rule as other assistant sources: the person's own prompts and titles only.

**Non-Goals:**
- Fetching exports automatically or signing in to the providers. The person requests and downloads the export.
- Projects, custom GPTs, Gems, shared links, images and files inside the exports.
- Gemini's HTML Takeout format. The add step refuses it and says to request JSON.

## Decisions

- **Remember the path, read in place, each harvest.** `ambient export add` stores the file's absolute path, kind, size and modification time in config. Each harvest re-reads the export for its window. Alternative: import everything once into the store. Rejected because it would keep years of history on disk that no harvest window needs, against the "only what the window needs" spirit of the harvest spec.
- **Accept a zip or an unpacked folder.** Read zips with the system `unzip -l` and `unzip -p` (streaming one member to stdout), so nothing is written to disk. Folders are read directly. Alternative: a zip library. Rejected to avoid a dependency for two read-only calls.
- **Detect by contents, not file name.** ChatGPT: `conversations*.json` with `mapping` nodes. claude.ai: `conversations.json` with `chat_messages`, alongside `users.json`. Gemini: a `My Activity/Gemini Apps/MyActivity.json` member. Names differ between export versions and languages, so contents decide.
- **ChatGPT branches:** walk only the path from the conversation's `current_node` back to the root, so edited-away branches aren't counted as separate prompts.
- **Gemini prompts:** strip the leading "Prompted " (or the localized equivalent seen in the file) from `title`. Entries that aren't prompts (for example "Used an extension") are skipped.
- **Discord:** detect a `messages/index.json` member. Read each channel's messages file, keep rows with text in the window, and ignore `index.json` names and `channel.json` recipients entirely. The conversation id is a salted hash of the channel id, as with iMessage. Rows whose text is empty (attachment only) are skipped, and attachment links are never stored. Mentions like `<@123>` become "@someone", as with Slack.
- **Freshness:** the newest conversation's date and the file's modification time give the "export is N days old, newest conversation on DATE" line in the harvest report.

## Risks / Trade-offs

- [Export formats change without notice] → Task 1.1 collects one real export of each kind as fixtures (with personal content removed). Unknown shapes fail at `export add` with a clear message rather than giving silent zero counts.
- [Large exports (hundreds of MB) are slow to scan every harvest] → Stream-parse the conversations file and skip conversations whose last update is before the window start. If that's still slow, cache a small index of conversation dates keyed by the file's size and modification time.
- [Exports contain other people's words (pasted emails, shared docs) inside the person's prompts] → Same as other sources: redaction, sensitive-topic flags, and review before anything leaves the Mac. Long pasted prompts are cut by the extract word limit.
- [Gemini Takeout defaults to HTML] → `export add` recognizes the HTML version and says exactly which Takeout option to change.

## Open Questions

- Whether participants' ChatGPT exports use the single or split conversations file. Only the fixtures change, not the approach.
- Whether current Discord packages use `messages.json` or `messages.csv`. The reader handles both; the fixture decides which is tested first.
