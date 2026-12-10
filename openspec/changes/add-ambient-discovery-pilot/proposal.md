# Proposal: Ambient discovery pilot (four people, then Fractal Boston)

## Why

On 2026-12-08, Nate, Andrew Cann, Keith Hopper and Grin agreed to run a small, fast experiment in **ambient intent** and **latent intent**:

- **Ambient intent:** things a person already wants or could offer but never acts on.
- **Latent intent:** possibilities a person doesn't know they want until someone surfaces them.

Keith's deck, "Discovering Latent Intent", sets the central question: *did we discover something that wouldn't otherwise have emerged?* Simply asking people what they want won't reveal either kind of intent. Instead the pilot shows people surprising possibilities and watches what they spark:

- 50 AI-generated provocations about what the **community** could do together, ranging from obvious to absurd. Examples are pooled purchasing, skill sharing, a shared venue, international retreats, and collective civic action.
- One playful, recorded group conversation of 60 to 75 minutes that remixes those provocations.
- AI analysis of the transcript afterward.

The value of a provocation is often what it reveals, such as asymmetries in what people want or could give, not whether anyone adopts it. The deck rules out proving the idea works or building a platform in the first experiment.

The call also surfaced a complementary idea that drew interest: each person runs an opt-in summary over their own existing digital output, reviews it, and shares only what they approve. In this change, that personal digest **feeds** the session. It is the "community DNA" input and grounds the provocations in what members are actually doing, rather than standing alone.

Three lessons shape the design:

- **Keith:** raw context dumps give poor results.
- **Andrew:** communities have little spare capacity, and too many suggestions overwhelm people.
- **Edge Esmeralda:** residents felt buried in suggested introductions.

A fourth lesson came after the call: **don't rebuild the personal assistant.** Participants already use assistants such as Claude, Hermes, OpenClaw or Grok, which have their memory, their tools and the ability to act. A digest generator, an LLM provider setting and an "act on it" step inside our app would copy what those assistants already do, and do it worse. What no assistant does is gather the person's scattered output, condense it, let them redact it, and line it up with what other people approved. So the app becomes a **context broker**: it prepares a reviewed context packet plus a versioned prompt, hands both to the assistant the person already uses, and takes the structured result back for review and sharing.

So provocations are plentiful but framed as play, not obligations. What follows the session must be a few high-value items with small voluntary commitments, not a list of introductions. The next meeting is **2026-12-22, 08:00 ET**. The session kit and at least Nate's personal digest should exist by then.

## What Changes

- A **discovery session kit**, the centerpiece of the change. It follows the deck's five steps:
  1. A community DNA brief: Fractal Boston's people, values, interests, strengths, culture, and what has already been tried or discussed.
  2. A versioned prompt that generates 50 tailored ideas across fixed categories, from obvious to absurd, using the DNA brief and a meeting transcript.
  3. A run-of-show for the remix activity.
  4. A run-of-show for the "imagine new superpowers" activity, with open prompts and no seed ideas.
  5. A transcript-analysis prompt that finds expressed and implied interests, asymmetries and candidate opportunities, and scores the session on the deck's evidence: **surprise**, **generativity** and **actionable curiosity**. It also records whether the session felt enjoyable, safe and worth repeating.
- A **local harvester on each person's Mac**.
  - It reads the person's own recent output from sources they connect: Claude transcripts (Claude Code and claude.ai), Google Calendar, browser history, X/Twitter, Reddit and LinkedIn posts, Gmail, WhatsApp, and Slack (each workspace separately).
  - It reuses tools Nate already runs instead of new scrapers: the **PDPP** local collector and the DataConnect Personal Server (pdpp.dev), **Printing Press** CLIs (printingpress.dev), `gog` for Gmail and Calendar, `wacli` for WhatsApp, and Slackdump for Slack.
  - Everything stays on the device.
- A **digest** step.
  - It turns a bounded window, for example the last 14 days, into a short structured summary: current projects, interests, offers, needs and open questions. These are the ambient intents.
  - It also gives about 10 "provocations". These are generated possibilities for the person to sift, reject or build on: the latent intents.
  - It works from selected, transformed context, not a raw dump.
  - **By default the person's own assistant writes the digest** from a handoff packet (see below). A built-in digest stays as a fallback for people with no assistant and as a baseline to compare against.
- An **assistant handoff**, new in this revision.
  - The app condenses the harvest into short extracts, the person reviews which extracts go out, and the app builds a **context packet**: the approved extracts, a versioned prompt and a fixed output schema.
  - It hands the packet over by the simplest channel that works: copy to the clipboard and paste, or a file the assistant reads. A local MCP server comes later, only if the pilot continues.
  - The assistant returns a digest in the fixed schema. The app checks the schema and links each item back to its local sources. The result then enters the same review gate as any digest, unshared.
  - The prompt treats the packet as data, asks the assistant not to contact anyone or share anything on the person's behalf, and lets it suggest private next steps the person can choose to take with it.
  - For participants with no harvester, the same prompt asks their assistant to work from what it already knows about the last 14 days. This is Grin's manual flow, made consistent.
- A **review gate**. The person approves, edits or drops each digest item. Nothing leaves the Mac without approval, and every approved item is logged. The gate now has two points: before the packet goes to the assistant, and before anything goes to the group.
- A **group synthesis** over the approved digests and the session analysis.
  - It produces a short follow-up report: overlaps, differences, unexpected connections, and at most three opportunities, each with a small voluntary commitment (agree to a meeting, offer 15 minutes of help, or put in a nominal amount toward a shared initiative).
  - It also gives one collective opportunity with enough group energy.
  - An optional **focus**, such as uses of the Fractal Clubhouse or a participant's family gathering, narrows the report.
- A **Mac app** (Tauri 2, built so Windows, Linux and a mobile review client can follow): a menu-bar app for connecting sources, reviewing extracts, handing the packet to the person's assistant, importing the result, reviewing and sharing. It needs no LLM setting on the default path. It ships *after* a CLI version of the same pipeline has been tried by the four participants. See design.md, Migration Plan.
- **Not in this change:**
  - a trusted agent-to-agent "clean room" (deferred until discovery proves useful)
  - pushing digests into Index Network (not every participant is comfortable loading their history there yet)
  - automatic introductions
  - our own chat assistant, memory or action-taking agent (the person's existing assistant does that)
  - agents negotiating with each other on members' behalf (the deck's at-scale follow-on flow; a natural later fit for Index Network and Agent Village)
  - the Fractal Boston rollout (see `add-fractal-boston-edition`, which becomes the later phase)

## Capabilities

### New Capabilities

- `personal-context-harvest`: Connecting a person's own sources on their Mac, collecting a bounded time window into a local store, and keeping raw data on the device.
- `discovery-session`: The group discovery session: community DNA brief, the 50-provocation set in fixed categories, the remix and superpowers activities, transcript analysis, and evaluation against surprise, generativity and actionable curiosity.
- `intent-digest`: Turning harvested context into a short, source-linked personal digest of ambient intents plus a set of latent-intent provocations, whether the person's assistant or the built-in fallback writes it.
- `assistant-handoff`: Building a reviewed context packet with a versioned prompt and output schema, handing it to the person's own assistant, and importing and checking the digest it returns.
- `share-review`: The per-item approval gate between a person's private data and anything that leaves the device, both the packet handed to their assistant and items shared with the group, with redaction and an audit log.
- `group-synthesis`: Combining approved digests and session analysis into a capped follow-up report with commitment tests, an optional focus, and participant feedback used to evaluate the pilot.

### Modified Capabilities

None.

## Impact

- **New code:** a TypeScript (Bun) pipeline (harvest adapters, digest, review, share, synthesis) and later a macOS menu-bar app. This proposal assumes the pipeline lives in a new repo. Only the synthesis agent and the later Fractal Boston hookup touch AgentVillage. See design.md.
- **Dependencies:**
  - the PDPP local collector `@pdpp/local-collector` (Claude Code connector) and the DataConnect Personal Server with its connectors (Gmail, LinkedIn, ChatGPT/Claude export)
  - Printing Press CLIs already installed: `chrome-history-pp-cli`, `granola-pp-cli`, `discord-pp-cli`, `scrape-creators-pp-cli`
  - Slackdump (`rusq/slackdump` v4.6.0 or later, from its GitHub releases; Homebrew's 4.4.2 fails its own workspace check) for Slack. It signs in with the person's own browser session, one workspace at a time, and needs no Slack app or admin.
  - the person's own assistant for the digest (any assistant that accepts a pasted prompt or reads a file)
  - an LLM for condensing extracts and for the group synthesis (Claude via the API, or a local model); the built-in digest fallback uses the same setting
- **Coverage of the sources:**
  - Claude Code transcripts: PDPP local collector, or the local session files directly.
  - claude.ai: DataConnect `claude-export-playwright`.
  - Gmail and Google Calendar, including free/busy: `gog` (gogcli v0.30.0). Its commands are `gog gmail search`, `gog calendar events`, `gog calendar freebusy` and `gog calendar conflicts`. It needs a read-only sign-in that includes Gmail.
  - WhatsApp: `wacli` (v0.17.1). It is linked as a WhatsApp device by QR code and keeps a local database. `wacli messages list --from-me` gives the person's own messages.
  - Browser history: `chrome-history-pp-cli`.
  - Slack: `slackdump search messages "from:me after:<date>"` for each workspace the person turns on.
  - X/Twitter, Reddit, LinkedIn posts: `scrape-creators-pp-cli` (`twitter`, `reddit` and `linkedin` commands, which read public posts by handle), or DataConnect `linkedin-playwright`.
  - Every source now has a collector. None needs a new connector.
- **Session:** one recorded 60 to 75 minute video call with the four participants. Everyone must agree to the recording. The transcript is captured with Granola (`granola-pp-cli`) or the call's own transcript.
- **People:** four participants, each running it on their own machine. Every participant has to agree to each source they connect.
