import { readFileSync } from "node:fs";
import { type Args, str } from "../args.ts";
import { Store } from "../store.ts";
import { importReply } from "../importer.ts";
import { InvalidDigest } from "../digest.ts";
import { readClipboard } from "../tty.ts";

const HELP = `Usage: ambient import [FILE] [--assistant NAME] [--packet ID] [--manual]

  --manual   The reply came from the manual prompt (no packet); items cite the assistant's own evidence.

Import your assistant's reply (from FILE, or the clipboard when no file is given).
The reply is checked against the digest schema and caps, each item is linked to its
local sources, and everything starts unshared. Then run \`ambient review\`.`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const file = a._[0];
  const reply = file ? readFileSync(file, "utf8") : await readClipboard();
  if (!reply.trim()) throw new Error("The reply is empty. Copy your assistant's whole reply, or pass a file.");
  const store = new Store();
  try {
    const r = importReply(store, reply, { packetId: str(a, "packet"), assistant: str(a, "assistant"), manual: !!a.flags.manual });
    const sourceless = r.items.filter((i) => i.sources.unknown.length);
    console.log(`Imported digest ${r.digestId} from ${r.producer} (prompt ${r.promptVersion}): ${r.items.length} items, all unshared.`);
    if (sourceless.length)
      console.log(`${sourceless.length} item(s) cite ids that weren't in the packet (${[...new Set(sourceless.flatMap((i) => i.sources.unknown))].join(", ")}); review marks them as having no source.`);
    console.log("Next: ambient review");
    return 0;
  } catch (e) {
    if (e instanceof InvalidDigest) {
      console.error(`${e.message}\n\nNothing was stored. Ask your assistant to fix these and reply with the JSON block again.`);
      return 4;
    }
    throw e;
  } finally {
    store.close();
  }
}
