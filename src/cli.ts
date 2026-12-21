#!/usr/bin/env bun
// ambient: harvest your own output, hand a reviewed packet to your own assistant,
// review what comes back, and share only what you approve.

import { parseArgs } from "./args.ts";

const COMMANDS: Record<string, { summary: string; run: (argv: string[]) => Promise<number> }> = {
  setup: {
    summary: "Turn on sources, install the tools they need, and sign in to each",
    run: async (a) => (await import("./commands/setup.ts")).run(parseArgs(a)),
  },
  connect: {
    summary: "Connect a source that needs a sign-in (granola)",
    run: async (a) => (await import("./commands/connect.ts")).run(parseArgs(a)),
  },
  folders: {
    summary: "Add, list or remove folders of your own documents to read",
    run: async (a) => (await import("./commands/folders.ts")).run(parseArgs(a)),
  },
  harvest: {
    summary: "Collect your own recent output from connected sources into the local store",
    run: async (a) => (await import("./commands/harvest.ts")).run(parseArgs(a)),
  },
  handoff: {
    summary: "Review extracts, then build a context packet for your own assistant",
    run: async (a) => (await import("./commands/handoff.ts")).run(parseArgs(a)),
  },
  import: {
    summary: "Import your assistant's reply, check it, and link items to local sources",
    run: async (a) => (await import("./commands/import.ts")).run(parseArgs(a)),
  },
  digest: {
    summary: "Built-in digest (fallback and baseline) using the configured LLM",
    run: async (a) => (await import("./commands/digest.ts")).run(parseArgs(a)),
  },
  review: {
    summary: "Approve, edit, drop or add digest items. Nothing is shared by default",
    run: async (a) => (await import("./commands/review.ts")).run(parseArgs(a)),
  },
  share: {
    summary: "Share approved items to the pilot page, or withdraw one",
    run: async (a) => (await import("./commands/share.ts")).run(parseArgs(a)),
  },
  "manual-prompt": {
    summary: "Print the manual prompt for people without the harvester",
    run: async () => { console.log((await import("./manual.ts")).manualPrompt()); return 0; },
  },
  synthesize: {
    summary: "Group synthesis over shared rows (capped, with commitment tests)",
    run: async (a) => (await import("./commands/synthesize.ts")).run(parseArgs(a)),
  },
};

function help(): string {
  const w = Math.max(...Object.keys(COMMANDS).map((k) => k.length));
  return [
    "Usage: ambient <command> [options]",
    "",
    "Commands:",
    ...Object.entries(COMMANDS).map(([k, c]) => `  ${k.padEnd(w)}  ${c.summary}`),
    "",
    "Run `ambient <command> --help` for options.",
  ].join("\n");
}

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    console.log(help());
    return 0;
  }
  const c = COMMANDS[cmd];
  if (!c) {
    console.error(`Unknown command: ${cmd}\n\n${help()}`);
    return 2;
  }
  return c.run(rest);
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    },
  );
}
