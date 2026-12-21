# Setting up sources

Ambient only ever reads things you wrote yourself. Four sources are on by default. The rest stay off until you turn them on.

The easy way to set up any source is `ambient setup` (see [Start here](getting-started.md)). It installs the tools a source needs and walks you through its sign-in. The sections below explain each source, and how to do the same steps by hand.

| Source | On by default | What goes into extracts | Needs |
|---|---|---|---|
| [Claude Code](#claude-code) | Yes | Session titles and your first few messages per session | Nothing |
| [Granola](#granola) | Yes | Meeting titles, your notes and the summary | `ambient connect granola` |
| [Chrome history](#chrome-history) | Yes | Sites you visited on 2 or more days, with page titles | `chrome-history-pp-cli` |
| [Google Calendar](#google-calendar) | Yes | Event titles per day | `gog`, signed in read-only |
| [Gmail](#gmail) | No | Messages you sent | `gog`, signed in read-only |
| [WhatsApp](#whatsapp) | No | Messages you sent | `wacli`, paired as a linked device |
| [LinkedIn](#linkedin) | No | Your own posts | `uvx`, plus a LinkedIn sign-in |
| [Slack](#slack-works-today) | No | Messages you sent, per workspace | Slackdump |
| [Folders](#folders-of-your-own-documents) | No | Each document's own title, date and opening lines | `ambient folders add`; `pdftotext` for PDFs |
| [Reddit](#reddit-not-connected-yet) | No | Not connected yet | |
| [X / Twitter](#x-twitter-not-connected-yet) | No | Not connected yet | |

Check what's on and what's missing:

```bash
bun run ambient harvest --sources
```

Turn sources on or off (the setting is saved):

```bash
bun run ambient harvest --enable gmail,whatsapp
bun run ambient harvest --disable chrome
```

If a source is on but its tool isn't installed or signed in, the harvest still finishes and the report says what's missing.

## How ambient installs tools

`ambient setup` installs a tool only for sources you turned on. Each tool comes from its own GitHub releases, at the exact version ambient was tested with:

| Tool | Version | For |
|---|---|---|
| `gog` | 0.30.0 | Google Calendar, Gmail |
| `wacli` | 0.27.0 | WhatsApp |
| `slackdump` | 4.6.0 | Slack |
| `chrome-history-pp-cli` | 2026.10.1 | Chrome history |
| `scrape-creators-pp-cli` | 2026.9.1 | X, Reddit |

The versions and their SHA-256 checksums live in `tools.json` in the ambient folder. Setup checks every download against that checksum and refuses one that doesn't match.

**Where they go.** Into ambient's own folder: `~/Library/Application Support/ambient/bin`. Setup never uses `sudo`, never asks for your password, and doesn't touch Homebrew or anything else on your Mac.

**Which copy runs.** When ambient runs a tool, it uses its own copy first, then one on your PATH. So an older Homebrew copy can't break a harvest.

**Using your own copies instead.** Set this in your shell profile, and ambient will use whatever is on your PATH and skip installing tools you already have:

```bash
export AMBIENT_USE_PATH_TOOLS=1
```

**Checking and updating.** `ambient setup --check` shows each tool's version, where it runs from, and the newest release, without changing anything. After a `git pull` that moves a tool to a newer tested version, `ambient setup --update` installs it.

**Removing them.** To remove one tool, delete its file. To remove every tool ambient installed:

```bash
rm ~/Library/Application\ Support/ambient/bin/gog     # one tool
rm -r ~/Library/Application\ Support/ambient/bin      # all of them
```

This removes only what setup installed. Sign-ins are kept by each tool in its own folder (for example `gog` in your Keychain), so remove those with the tool's own logout command if you want them gone too.

## Claude Code

Nothing to set up. Ambient reads the transcripts Claude Code already keeps in `~/.claude/projects`.

What ambient does with it:
- It keeps only what you typed and each session's title. Claude's replies and tool output are never stored.
- For a slash command, it keeps only the arguments you typed.
- Each session becomes one extract: its title, how many messages you sent, and the start of your first three.

## Granola

Sign in once:

```bash
bun run ambient connect granola
```

This opens Granola's approval page in your browser. Approve it there and the command finishes by itself. The sign-in is saved in ambient's private folder and refreshed when it expires.

What ambient does with it:
- It uses only two read-only Granola tools, to list your meetings and read them.
- It reads only meetings you recorded yourself, not ones others shared with you.
- It keeps each meeting's title, your own typed notes and Granola's summary. It does not read transcripts.

## Chrome history

Needs `chrome-history-pp-cli` on your PATH. It's a [Printing Press](https://printingpress.dev) CLI. Install it with:

```bash
bunx @mvanhorn/printing-press-library install chrome-history --cli-only
```

Or download `chrome-history-pp-cli-darwin-arm64` (Apple Silicon) or `-darwin-amd64` (Intel) from [its release page](https://github.com/mvanhorn/printing-press-library/releases/tag/chrome-history-current), rename it to `chrome-history-pp-cli`, and put it somewhere on your PATH, for example `~/.local/bin`.

What ambient does with it:
- It keeps only the site name and page titles for each day. Full web addresses and search terms are never stored.
- Page titles that look like a web address or a search are dropped.
- For mail and chat sites (Gmail, Outlook, WhatsApp Web, Slack, Discord, LinkedIn messages and similar), only the site name is kept, because those page titles show other people's names and subjects.
- Only sites you visited on 2 or more days make it into extracts, up to 40.

## Google Calendar

Needs [`gog`](https://github.com/openclaw/gogcli) (0.30 or later) signed in **read-only**:

```bash
gog auth add you@example.com --services gmail,calendar --readonly
```

This one sign-in also covers Gmail. If your `gog` sign-in has write access, ambient refuses to use it and tells you to sign in again read-only. Ambient also blocks every `gog` command except the few read commands it needs, so it can't create events or send mail.

What ambient does with it:
- It keeps event titles and times. Attendees, locations, descriptions and links are dropped.
- Each day's event titles become one extract.
- Your busy and free times are reduced to half-day blocks. These are kept for sharing your availability and never go into the packet.

## Gmail

Uses the same read-only `gog` sign-in as Google Calendar above. Then turn it on:

```bash
bun run ambient harvest --enable gmail
```

If you have more than one `gog` account, choose one with `--handle gmail=you@example.com`.

What ambient does with it:
- It searches only messages you sent (`from:me`) in the harvest window.
- Quoted replies, forwarded messages and signatures are cut, because quoted text is someone else's words.
- Each sent message becomes one extract.

## WhatsApp

Needs [`wacli`](https://wacli.sh) (0.27 or later). `wacli` connects as a linked device, the same way WhatsApp Web does. It is not an official WhatsApp app.

1. Pair once: run `wacli auth` and scan the QR code with WhatsApp on your phone (Settings → Linked devices → Link a device).
2. Download your messages: `wacli sync`. Ambient reads `wacli`'s local copy, so run `wacli sync` again before a harvest to pick up new messages.
3. Turn it on:
   ```bash
   bun run ambient harvest --enable whatsapp
   ```

What ambient does with it:
- It lists only messages you sent (`--from-me`). Other people's messages are never read.
- It runs `wacli` in read-only mode and allows only the command that lists messages, so it can't send anything.
- Each sent message becomes one extract.

## LinkedIn

Needs `uvx`, which comes with [uv](https://docs.astral.sh/uv/). Sign in to LinkedIn once:

```bash
uvx linkedin-scraper-mcp@latest --login
```

This opens a browser where you sign in to LinkedIn. The session is kept in `~/.linkedin-mcp/profile`. Then turn it on:

```bash
bun run ambient harvest --enable linkedin
```

What ambient does with it:
- It makes one read-only call per harvest, reading the posts on your own profile.
- Reposts and quoted posts by other people are dropped.

## Slack (works today)

Ambient reads Slack through [Slackdump](https://github.com/rusq/slackdump), signed in as you. You don't need a Slack app or an admin.

1. **Install Slackdump 4.6.0 or later from its GitHub releases page**, not from Homebrew. Homebrew's 4.4.2 can't sign in: it fails its own check that the workspace exists and reports "workspace not found" for a workspace that does exist.
   - Download `slackdump_macOS_arm64.tar.gz` (Apple Silicon) or `slackdump_macOS_x86_64.tar.gz` (Intel) from https://github.com/rusq/slackdump/releases.
   - Unpack it and move `slackdump` somewhere on your PATH, for example `~/.local/bin`.
   - If macOS blocks it the first time you run it, clear the quarantine flag: `xattr -d com.apple.quarantine ~/.local/bin/slackdump`.
   - Check it: `slackdump version` should say 4.6.0 or later.
2. **Sign in to one workspace.** Use the workspace name, for example `my-team` for my-team.slack.com:
   ```bash
   slackdump workspace new my-team
   ```
   - In the login menu, pick **User Browser**, then pick your browser from "Detected browsers". This opens your own browser profile, where you are usually already signed in.
   - **Quit that browser first.** If it is already running you get "Opening in existing browser session" and the sign-in fails.
   - **Interactive** also works, but it picks the first browser it finds, which may be Brave rather than Chrome.
   - **QR Code** works too, and opens no browser at all.
   - Slackdump keeps the sign-in in its own cache. Ambient never reads that cache.
3. **Turn the workspace on in ambient:**
   ```bash
   bun run ambient harvest --slack-workspace my-team
   ```
   Ambient shows a note first: some workspaces, often company ones, forbid exporting messages this way. Type `yes` only if this workspace's rules allow it. Repeat for each workspace you want. Turn one off again with `--slack-remove my-team`.

What ambient does with it:
- It searches only your own messages (`from:me`) in the harvest window, then keeps only the messages that carry your Slack user ID.
- Slack also returns the messages around each search hit, often other people's. Ambient never reads those.
- Mentions of other people become "@someone", so their IDs aren't stored.
- The search output goes to a temporary folder, which is deleted right after it is read.

Slack's own "Export data" (workspace settings) is admin-only and exports the whole workspace, so ambient doesn't use it.

## Folders of your own documents

Point ambient at the folders where your work lives, like a project folder of plans, briefs and notes. Add a folder:

```bash
bun run ambient folders add ~/Documents/Bloom
```

Ambient asks you to confirm the folder holds only your own documents. Leave out shared folders, client files and anything other people wrote. Adding a folder turns this source on.

Pin a folder for a current project whose brief is older than the harvest window:

```bash
bun run ambient folders add ~/Documents/Bloom --pin
```

A pinned folder is read whatever the dates, newest documents first, up to 20 documents and 20,000 words. Other folders give only documents changed in the window.

Leave parts of a folder out with patterns, separated by commas:

```bash
bun run ambient folders add ~/Documents/Bloom --exclude "Archive/**,*.draft.md"
```

See your folders, or stop reading one:

```bash
bun run ambient folders list
bun run ambient folders remove ~/Documents/Bloom
```

Running `ambient folders add` again on the same folder replaces its settings. `ambient setup --source folders` asks for folders too.

**Formats.** Markdown and plain text are read directly. Word (`.doc`, `.docx`), RTF, OpenDocument, HTML and web archives go through macOS's own `textutil`. PDFs need `pdftotext`:

```bash
brew install poppler
```

Without it, PDFs are skipped and the harvest report says how many. Pages, Keynote and spreadsheets aren't read.

What ambient does with it:
- It only lists and reads. It never changes, moves or creates a file in your folders. `textutil` and `pdftotext` can only run in their read-only forms.
- It skips hidden files and folders, `.git` and `node_modules`, links, and files over 5 MB. It stops after 2,000 files in one folder. The harvest report counts what it skipped.
- File names and paths never reach an extract. A document's title is its own first heading or first line, and it is stored under a scrambled key instead of its path.
- Each document becomes one extract: its title, the date it was last changed, its length and its opening lines. Long ones are condensed or cut like other extracts.
- A document can quote other people, like pasted feedback or an email. You review each document's extract before anything is handed off, so drop anything that isn't yours.

## Reddit (not connected yet)

**The live route needs Reddit's approval.** Reddit's API requires an approved developer app. The Reddit CLI (`reddit-pp-cli`) has the right commands for your own posts and comments, but signing in needs an app from reddit.com/prefs/apps. Under Reddit's current Responsible Builder Policy, new apps need approved Data API access. In practice, creating one fails with **"Max clients have been reached"**, and the alternative is a slow approval request with no guarantee. Reddit's public JSON feeds also return 403 without signing in, so there is no anonymous route either.

- **If you already have a Reddit app** (listed under "developed applications" at reddit.com/prefs/apps), you can reuse it. Edit it, set the redirect URI to `http://localhost:8765/callback`, and keep its client ID.

**The route that works: request your Reddit data archive.** It's free, needs no approval, and covers your full post and comment history.

1. Go to https://www.reddit.com/settings/data-request.
2. Request your data, choosing your full history.
3. Reddit emails you a download link when the archive is ready. Download the zip and keep it.

Ambient does not have an importer for this archive yet. Tell Nate once you have the zip and one will be built (reading only your own posts and comments).

## X (Twitter, not connected yet)

There are three routes, and the cheapest that works is the archive.

| Route | Cost | What you get | Setup |
|---|---|---|---|
| **X data archive** (recommended) | Free | All your posts | Request it in settings, then wait for it to be ready |
| `scrape-creators-pp-cli` (Scrape Creators API) | Paid per request | Only about your 100 most recent public posts | An API key, plus your handle |
| `x-twitter-pp-cli` (official X API) | Paid per request (X bills reads per use) | Your posts via the official API | An app in X's developer console, attached to a Project, plus API credits |

**To request your X archive:**
1. On x.com, go to **Settings and privacy → Your account → Download an archive of your data**.
2. Confirm your password and the code X sends you, then click **Request archive**.
3. X notifies you when it's ready, usually after a day or more. Download the zip and keep it.

Ambient does not have an X archive importer yet. Ambient's current X adapter uses Scrape Creators and stays off unless `SCRAPE_CREATORS_API_KEY_AUTH` is set and your handle is set with `--handle x=<you>`.
