import type { Args } from "../args.ts";
import { connectGranola } from "../granola-auth.ts";
import { interactive } from "../tty.ts";

const HELP = `Usage: ambient connect granola

Sign in to Granola's MCP server (read-only use: the harvester only lists and reads your own meetings).
Opens Granola's approval page in your browser; approve it there and this command finishes by itself.`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help || a._[0] !== "granola") { console.log(HELP); return a.flags.help ? 0 : 2; }
  await connectGranola(async ({ url, code }) => {
    console.log(`Approve ambient in Granola: ${url}\nCode: ${code}\nWaiting for approval...`);
    if (interactive()) Bun.spawn(["open", url]);
  });
  console.log("Granola connected. Run `ambient harvest` to collect your meetings.");
  return 0;
}
