# Walkthrough: from your data to the pilot page

Five steps after `ambient harvest`. Run everything from the `ambient` folder. Nothing is shared until step 5, and only items you approved in step 4.

| Step | Command | What you get |
|---|---|---|
| 1. Build the packet | `bun run ambient handoff` | A context packet on your clipboard |
| 2. Ask your assistant | paste into Claude (or any assistant) | A reply with a JSON digest |
| 3. Import the reply | `bun run ambient import --assistant claude` | Digest items linked to your data, all unshared |
| 4. Review | `bun run ambient review` | Items you approved |
| 5. Share | `bun run ambient share --to oa:Ww2aoyWBx4f2sVTX --as Nate` | Approved items on the pilot page |

## 1. Build the packet

```sh
bun run ambient handoff --assistant claude
```

Handoff turns the latest harvest into short extracts. Long ones are condensed by your LLM (`claude -p`), 4 at a time, with progress lines. Then you choose:

- **s** show extracts, **d** drop a whole source, **x** drop single extracts, **i** put back an extract that starts excluded (sensitive), **b** build the packet, **q** quit.

To look first without building anything:

```sh
bun run ambient handoff --list
```

Each extract shows its id (like `x12`), whether it is in or out, its word count and any sensitive flag.

**If the packet is too big** (default limit 8000 words), handoff asks you to drop a source, review extracts, or **w** raise the limit. Claude handles 24,000 words fine, so you can also start with:

```sh
bun run ambient handoff --assistant claude --words 24000
```

Other options: `--drop-source whatsapp,gmail`, `--drop x3,x9`, `--include x4`, `--out ~/packet.md` (write a file instead of the clipboard), `--yes` (skip the review). Ambient won't write that file inside a git repo unless git ignores it, so your packet can't be committed by accident. Pass `--allow-repo` if you really mean it.

## 2. Ask your assistant

Start a new chat in Claude and paste the packet. It already contains the instructions and the JSON format, so you don't need to add anything. Claude replies with a digest: up to 5 items each for projects, interests, offers, needs and open questions, plus 8 to 12 provocations, all inside a ```json block.

Copy the whole reply. The text around the JSON is fine.

## 3. Import the reply

```sh
bun run ambient import --assistant claude
```

This reads the clipboard. To use a saved file instead: `bun run ambient import reply.md --assistant claude`.

Import finds the last ```json block, checks it against the format and caps, and lists every problem if something is off. Nothing is stored then, and a fix request listing the problems is put on your clipboard. Paste it into the same chat, copy the new reply, and import again. The packet ends with a short checklist of these rules, so this should be rare. Each item is linked to the extracts it cites, and text that touches a sensitive topic is flagged. Everything starts unshared.

## 4. Review

```sh
bun run ambient review
```

For each item: **a** approve, **e** edit, **d** drop, **s** skip, **q** quit. Two extra questions can come up:

- **Sensitive** items ask "Share it anyway?" before they are approved.
- Items with **no source in your data** ask before they are approved.

To see where things stand: `bun run ambient review --list` (shows ids like `offers.2`).

Without the prompts:

```sh
bun run ambient review --approve offers.1,needs.2
bun run ambient review --edit offers.1="Shorter, clearer text"
bun run ambient review --drop projects.3
bun run ambient review --add needs="Something the digest missed"
```

Add `--confirm-sensitive` to `--approve` for sensitive items.

## 5. Share

```sh
bun run ambient share --to oa:Ww2aoyWBx4f2sVTX --as Nate
```

The page and name are saved, so next time `bun run ambient share` is enough. Each approved item is checked once more for email addresses, phone numbers, URLs, file paths and record ids. An item that fails stays approved but unshared, with the reason; edit it in review and share again. Every item that leaves your Mac is logged with its exact text.

- `bun run ambient share --list` shows what is shared now.
- `bun run ambient share --log` shows the local log.
- `bun run ambient share --withdraw offers.2` takes one back.

To write the shared items to a file instead, use `--to file:~/shared.json`. Like `handoff --out`, a file inside a git repo is refused unless git ignores it, so your words can't be committed by accident. See [Your data](data.md#files-you-write-yourself).

## Optional: the built-in digest

```sh
bun run ambient digest
```

Runs the same packet and prompt through `claude -p` and imports the result directly. Use it if you have no assistant, or to compare against the digest from step 2.
