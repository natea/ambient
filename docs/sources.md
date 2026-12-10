# Setting up sources: Slack, Reddit and X

Ambient only ever reads things you wrote yourself. Each source below is off until you turn it on.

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

## Reddit (not connected yet)

**The live route needs Reddit's approval.** Reddit's API requires an approved developer app. The Reddit CLI (`reddit-pp-cli`) has the right commands for your own posts and comments, but signing in needs an app from reddit.com/prefs/apps. Under Reddit's current Responsible Builder Policy, new apps need approved Data API access. In practice, creating one fails with **"Max clients have been reached"**, and the alternative is a slow approval request with no guarantee. Reddit's public JSON feeds also return 403 without signing in, so there is no anonymous route either.

- **If you already have a Reddit app** (listed under "developed applications" at reddit.com/prefs/apps), you can reuse it. Edit it, set the redirect URI to `http://localhost:8765/callback`, and keep its client ID.

**The route that works: request your Reddit data archive.** It's free, needs no approval, and covers your full post and comment history.

1. Go to https://www.reddit.com/settings/data-request.
2. Request your data, choosing your full history.
3. Reddit emails you a download link when the archive is ready. Download the zip and keep it.

Ambient does not have an importer for this archive yet. Tell Nate once you have the zip and one will be built (reading only your own posts and comments).

## X / Twitter (not connected yet)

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
