import { type Args, str } from "../args.ts";
import { loadConfig, saveConfig } from "../config.ts";
import { Store } from "../store.ts";
import { fileSink, oaSink, shareApproved, withdraw, type Sink } from "../share.ts";
import { guardOutput } from "../safe-path.ts";

const HELP = `Usage: ambient share [--to oa:ID|file:PATH] [--as NAME] [--withdraw ID] [--list]

Share every approved item that passes the scrub, and log the exact text that left this Mac.

Options:
  --to oa:ID         The pilot page's data store on Open Artifacts (saved), e.g. oa:Ww2aoyWBx4f2sVTX
  --to file:PATH     A JSON file instead (saved). Refused inside a git repo unless git ignores it
  --allow-repo       Write the file even though it is inside a git repo
  --as NAME          Your participant name on shared rows (saved)
  --withdraw ID      Remove a shared item (item id like offers.2, or a row id) from the shared space
  --list             Show what is currently shared and exit
  --log              Show the local share log and exit`;

export function sinkFrom(spec: string | undefined): Sink {
  if (!spec) throw new Error("No share destination. Pass --to oa:ARTIFACT_ID or --to file:PATH (saved for next time).");
  if (spec.startsWith("file:")) return fileSink(spec.slice(5));
  if (spec.startsWith("oa:")) return oaSink(spec.slice(3));
  throw new Error(`Unknown destination ${spec}. Supported: oa:ARTIFACT_ID (the pilot page), file:PATH`);
}

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const cfg = loadConfig() as any;
  if (str(a, "to")) cfg.shareTo = str(a, "to");
  if (str(a, "as")) cfg.participant = str(a, "as");
  if (str(a, "to") || str(a, "as")) saveConfig(cfg);
  const store = new Store();
  try {
    if (a.flags.log) {
      for (const r of store.db.query("SELECT at, kind, destination, ref, text FROM log ORDER BY id").all() as any[])
        console.log(`${r.at}  ${r.kind.padEnd(8)} ${r.destination}  ${r.ref ?? ""}\n  ${String(r.text).slice(0, 160).replace(/\n/g, " ")}`);
      return 0;
    }
    const sink = sinkFrom(cfg.shareTo);
    if (String(cfg.shareTo).startsWith("file:") && !a.flags.list)
      await guardOutput(String(cfg.shareTo).slice(5), "your shared items", a.flags["allow-repo"] === true);
    const who = cfg.participant;
    if (!who) throw new Error("Set your participant name once with --as NAME.");
    if (a.flags.list) { for (const r of await sink.list()) console.log(`${r.id}  ${r.participant}  ${r.section}: ${r.text}`); return 0; }
    const w = str(a, "withdraw");
    if (w) {
      const latest = (store.db.query("SELECT digest_id FROM items WHERE status='shared' ORDER BY rowid DESC LIMIT 1").get() as any)?.digest_id;
      const id = w.startsWith("r") || w.includes("/") || !latest ? w : `${latest}/${w}`;
      console.log(`Withdrew ${await withdraw(store, sink, who, id)} from ${sink.name}.`);
      return 0;
    }
    const { shared, blocked } = await shareApproved(store, sink, who);
    console.log(`Shared ${shared.length} item(s) to ${sink.name}.`);
    for (const b of blocked) console.log(`Blocked ${b.itemId.split("/")[1]}: ${b.reason}. Fix with: ambient review --edit ${b.itemId.split("/")[1]}="..."`);
    return blocked.length ? 5 : 0;
  } finally {
    store.close();
  }
}
