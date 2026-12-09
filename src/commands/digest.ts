import { type Args, str } from "../args.ts";
import { loadConfig } from "../config.ts";
import { Store } from "../store.ts";
import { llmFrom } from "../llm.ts";
import { buildExtracts, loadExtracts } from "../extract.ts";
import { buildPacket } from "../packet.ts";
import { parseReply, saveDigest, loadItems, InvalidDigest } from "../digest.ts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ambientHome } from "../paths.ts";
import { missingSources, type HarvestReport } from "../harvest.ts";

const HELP = `Usage: ambient digest [--harvest <id>] [--words N]

Built-in digest: the fallback for people with no assistant, and a baseline to compare against.
Runs the same prompt and packet as \`ambient handoff\` through the configured LLM (default: claude -p).`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const cfg = loadConfig();
  const llm = llmFrom(cfg.llm);
  if (!llm) throw new Error("No LLM configured (llm.provider is none). Use `ambient handoff` with your own assistant instead.");
  const store = new Store();
  const harvestId = str(a, "harvest") ?? store.latestHarvestId();
  if (!harvestId) throw new Error("No harvest yet. Run `ambient harvest` first.");
  let xs = loadExtracts(store, harvestId);
  if (!xs.length) xs = await buildExtracts(store, harvestId, { llm, progress: (l) => console.error(l) });
  const rep = JSON.parse((store.db.query("SELECT report FROM harvests WHERE id=?").get(harvestId) as any).report) as HarvestReport;
  const packet = buildPacket(xs, { limit: str(a, "words") ? Number(str(a, "words")) : undefined, missing: missingSources(rep), window: `${rep.since} to ${rep.until}` });
  console.error(`Running the built-in digest with ${llm.name} over ${Object.keys(packet.idMap).length} extracts...`);
  // Log before sending: the packet leaves the device even if the reply is unusable.
  store.log({ kind: "llm", destination: llm.name, promptVersion: packet.promptVersion, ref: harvestId, text: packet.text });
  let reply = await llm.complete(packet.text);
  let body;
  try {
    body = parseReply(reply);
  } catch (e) {
    if (!(e instanceof InvalidDigest)) throw e;
    writeFileSync(join(ambientHome(), "last-invalid-reply.md"), reply, { mode: 0o600 });
    console.error(`The reply broke the schema (${e.errors.length} problems); asking once for a corrected version...`);
    reply = await llm.complete(`${packet.text}\n\n## Your previous reply\n\n${reply}\n\n## Fix these problems and return the corrected JSON block only\n\n- ${e.errors.join("\n- ")}`);
    body = parseReply(reply);
  }
  const id = saveDigest(store, body, { producer: "built-in", promptVersion: packet.promptVersion, harvestId, idMap: packet.idMap });
  const items = loadItems(store, id);
  console.log(`Digest ${id} (producer built-in, prompt ${packet.promptVersion}): ${items.length} items, all unshared. Run \`ambient review\`.`);
  store.close();
  return 0;
}
