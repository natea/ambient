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

!!! note "Not built yet"
    `ambient setup` is planned in the OpenSpec change `add-tool-installer`. Until it ships, follow [Setting up sources](sources.md) to install and sign in to each source by hand. The steps below describe what setup will do.

```bash
ambient setup
```

Setup asks you a few questions and does the rest:

1. **Pick your sources.** It lists every source, what it reads, and whether it's on by default. Claude Code, Granola, Chrome history and Google Calendar start on. Messages (Gmail, WhatsApp, Slack, iMessage) and social posts start off. Turn on only what you're comfortable with. You can change this any time.
2. **See the tool plan.** Some sources need a small helper tool, for example `gog` for Google Calendar and Gmail, or `wacli` for WhatsApp. Setup shows which tools it will install and why, and installs nothing for sources you left off.
3. **Install the tools.** Setup downloads the exact versions ambient was tested with from each tool's GitHub releases and checks each download against a checksum stored in ambient. Tools go into ambient's own folder (`~/Library/Application Support/ambient/bin`). It never asks for your password and never changes anything outside that folder.
4. **Sign in, one source at a time.** Each sign-in uses the tool's own flow:
    - **Google Calendar and Gmail:** a Google sign-in in your browser, with read-only access. Setup checks afterwards that the access really is read-only.
    - **Granola:** an approval page in your browser.
    - **WhatsApp:** a QR code you scan from WhatsApp on your phone (Settings, then Linked devices).
    - **Slack:** a sign-in for each workspace, after a note about whether your workspace allows exporting your messages.
    - **LinkedIn:** a LinkedIn sign-in in a browser window.

    You can skip any sign-in. That source just stays "not ready" until you come back.
5. **Test harvest.** Setup collects one day from each ready source and shows how many items it found per source. Nothing leaves your Mac during this step.

To see where things stand later, without changing anything:

```bash
ambient setup --check
```

When ambient moves to newer tested versions of its tools, `git pull` and then:

```bash
ambient setup --update
```

## 4. Your first harvest

```bash
ambient harvest
```

This collects the last 14 days from your ready sources into ambient's private folder on your Mac. The report at the end shows the count per source, and anything that's missing.

## 5. What next

Follow the [Walkthrough](walkthrough.md): review your extracts, hand the packet to your own assistant, import its reply, review each item, and share only what you approve.

## If something goes wrong

- **A source says it's unavailable.** Run `ambient harvest --sources` to see what's missing for each one, then see that source in [Setting up sources](sources.md).
- **macOS blocks a tool the first time it runs.** Clear the quarantine flag, for example `xattr -d com.apple.quarantine ~/.local/bin/slackdump`.
- **You want to remove everything.** Run `bun unlink` in the `ambient` folder, then delete `~/Library/Application Support/ambient/`. That removes your harvested data, settings, sign-in tokens ambient keeps, and any tools setup installed.
