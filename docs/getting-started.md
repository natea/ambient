# Start here

This page gets you from nothing to your first harvest. It takes about 15 minutes, plus waiting for any sign-ins.

You need a Mac. Everything ambient collects stays on it.

## 1. Install Bun

Ambient runs on [Bun](https://bun.sh). If `bun --version` already prints a version, skip this step.

```bash
curl -fsSL https://bun.sh/install | bash
```

Open a new terminal window afterwards so `bun` is on your PATH.

## 2. Get ambient

```bash
git clone https://github.com/natea/ambient.git
cd ambient
bun install
```

Optional, but it saves typing: make `ambient` a command you can run from any folder.

```bash
bun link
```

This puts `ambient` in `~/.bun/bin`. It runs the code in this folder, so `git pull` updates it. The rest of this page writes `ambient ...`. If you skipped `bun link`, type `bun run ambient ...` from the `ambient` folder instead.

Check it works:

```bash
ambient --help
```

## 3. Run setup

```bash
ambient setup
```

Setup asks a few questions and does the rest. Press Enter to take the answer in capitals.

**1. Pick your sources.** Setup goes through every source and asks whether to turn it on:

```text
Which sources should ambient read? Everything it collects stays on this Mac.

  Claude Code sessions? [Y/n]
  Granola meetings? [Y/n]
  Chrome history (hosts and page titles per day)? [Y/n]
  Google Calendar (titles and half-day availability)? [Y/n]
  X/Twitter posts (your handle)  (personal or paid, off by default)? [y/N]
  ...
```

Claude Code, Granola, Chrome history and Google Calendar start on. Messages (Gmail, WhatsApp, Slack), social posts and folders of your documents start off. Turn on only what you're comfortable with. You can run setup again any time to change this.

**2. See the tool plan.** Some sources need a small helper tool, for example `gog` for Google Calendar and Gmail, or `wacli` for WhatsApp. Setup lists the tools it will install and why, and installs nothing for sources you left off:

```text
Tools to install into /Users/you/Library/Application Support/ambient/bin:
  gog 0.30.0, for Google Calendar
Download and install them? [Y/n]
```

**3. Install the tools.** Setup downloads the exact version ambient was tested with from each tool's GitHub releases, and checks each download against a checksum stored in ambient:

```text
  gog: downloading and checking... installed (v0.30.0 (48db48b4 2026-06-22T00:21:15Z))
```

If a download doesn't match its checksum, setup says `REFUSED`, deletes it, installs nothing for that tool, and carries on with the rest. Tools go only into ambient's own folder. Setup never asks for your password and never changes anything outside that folder.

**4. Sign in, one source at a time.** For each source that still needs a sign-in, setup asks first:

```text
Google Calendar (titles and half-day availability): Sign in to Google with read-only access to Gmail and Calendar. Do it now? [Y/n]
```

Each sign-in uses the tool's own flow:

- **Google Calendar and Gmail:** setup asks for your Google email, then opens a Google sign-in in your browser with read-only access. Afterwards it checks that the access really is read-only.
- **Granola:** an approval page opens in your browser.
- **WhatsApp:** a QR code you scan from WhatsApp on your phone (Settings, then Linked devices).
- **Folders:** setup asks for the folders where your own documents live, one at a time, and whether to pin each. See [Folders](sources.md#folders-of-your-own-documents).
- **Slack:** setup shows a note about workspace policies, asks for a short name for the workspace, and asks whether the workspace's policy allows this. Only then does Slackdump open its sign-in. Setup lists Slackdump's three ways to sign in first. If you sign in to Slack with Google, pick **User Browser** and quit Chrome (Cmd-Q) before you do, or pick **QR Code**, which works with Chrome open. Afterwards setup asks Slack whether the sign-in worked, and offers another try if it didn't.
- **LinkedIn:** a LinkedIn sign-in in a browser window. This needs `uv`. If you don't have it, setup prints the one-line install.
- **X and Reddit:** setup asks for your handle. These use a paid API key you add to your shell profile.

Answer `n` to skip any sign-in. That source stays "not ready" until you come back with `ambient setup --source <name>`.

**5. Summary and test harvest.** Setup lists each source as ready or not ready, with what's left to do, then collects one day from the ready ones:

```text
Sources:
  ready      claude-code
  not ready  granola      Granola is not connected: ambient setup --source granola
  ready      gcal

Test harvest of the last day:
  claude-code  152 records, 22 sessions
  gcal         31 records
```

Nothing leaves your Mac during this step.

### Later

See where things stand, without changing anything:

```bash
ambient setup --check
```

Set up one source, for example after skipping it:

```bash
ambient setup --source whatsapp
```

When ambient moves to newer tested versions of its tools, `git pull` and then:

```bash
ambient setup --update
```

Other options: `--yes` (don't ask before installing), `--no-signin`, `--no-harvest`, and `--only a,b,c` (turn on exactly these sources without asking). `ambient setup --help` lists them all.

## 4. Your first harvest

```bash
ambient harvest
```

This collects the last 14 days from your ready sources into ambient's private folder on your Mac. The report at the end shows the count per source, and anything that's missing.

## 5. What next

Follow the [Walkthrough](walkthrough.md): review your extracts, hand the packet to your own assistant, import its reply, review each item, and share only what you approve.

[Your data](data.md) explains where everything is kept and what leaves your Mac.

## If something goes wrong

- **A source says it's unavailable.** Run `ambient harvest --sources` or `ambient setup --check` to see what's missing for each one. Fix it with `ambient setup --source <name>`, or see that source in [Setting up sources](sources.md).
- **macOS blocks a tool the first time it runs.** Setup prints the fix, which clears macOS's quarantine flag, for example `xattr -d com.apple.quarantine ~/Library/Application\ Support/ambient/bin/slackdump`.
- **A tool download is refused or fails.** Setup keeps going with the other tools. You can install that one by hand from [Setting up sources](sources.md).
- **You want to remove everything.** Run `bun unlink` in the `ambient` folder, then delete `~/Library/Application Support/ambient/`. That removes your harvested data, settings, sign-in tokens ambient keeps, and any tools setup installed. See [Your data](data.md#deleting-it).
