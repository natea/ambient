import { writeFileSync } from "node:fs";
import { guardOutput } from "../safe-path.ts";
import { type Args, str } from "../args.ts";
import { loadConfig } from "../config.ts";
import { Store } from "../store.ts";
import { llmFrom } from "../llm.ts";
import { buildExtracts, loadExtracts, type Extract } from "../extract.ts";
import { PacketTooLarge, DEFAULT_PACKET_WORDS } from "../packet.ts";
import { applyReview, groupSummary, recordHandoff, buildPacket } from "../handoff.ts";
import { missingSources, type HarvestReport } from "../harvest.ts";
import { interactive, ask, choose, copyToClipboard } from "../tty.ts";

const HELP = `Usage: ambient handoff [options]

Review the condensed extracts, then build a context packet for your own assistant
(Claude, Hermes, OpenClaw, Grok or any other). Paste it in, then run \`ambient import\` on the reply.

Options:
  --assistant NAME       Which assistant you're giving it to (recorded with the digest)
  --out FILE             Write the packet to FILE instead of the clipboard. Refused inside a git repo
                         unless git ignores FILE
  --allow-repo           Write --out FILE even though it is inside a git repo
  --drop-source a,b      Leave whole sources out
  --drop x3,x9           Leave single extracts out
  --include x4           Put back an extract that starts excluded (sensitive)
  --words N              Size limit in words (default ${DEFAULT_PACKET_WORDS})
  --list                 Show the extracts and exit
  --yes                  Skip the interactive review
  --harvest ID           Use a specific harvest (default: latest)`;

const csv = (a: Args, k: string) => (str(a, k) ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/** Wrap text to the terminal width, indenting every line. */
export function wrap(text: string, indent: string, width = process.stdout.columns || 100): string {
  const max = Math.max(40, width - indent.length);
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + w.length > max) { lines.push(line); line = w; }
    else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  return lines.map((l) => indent + l).join("\n");
}

function printExtracts(xs: Extract[]) {
  for (const g of groupSummary(xs)) {
    console.log(`\n== ${g.source}: ${g.included} in (${g.words} words), ${g.excluded} out${g.sensitiveExcluded ? `, ${g.sensitiveExcluded} of them sensitive` : ""}`);
    for (const x of xs.filter((y) => y.source === g.source)) {
      console.log(`\n  ${x.included ? "[in] " : "[out]"} ${x.id}  (${x.words} words)${x.sensitive.length ? `  sensitive: ${x.sensitive.join(", ")}` : ""}`);
      console.log(wrap(x.text, "        "));
    }
  }
}

async function reviewLoop(store: Store, harvestId: string, xs: Extract[]): Promise<Extract[]> {
  for (;;) {
    console.log("\nWhat goes to your assistant:");
    for (const g of groupSummary(xs))
      console.log(`  ${g.source.padEnd(12)} ${String(g.included).padStart(3)} extracts in, ${String(g.words).padStart(5)} words   ${g.excluded} out${g.sensitiveExcluded ? ` (${g.sensitiveExcluded} sensitive)` : ""}`);
    const c = await choose("Next", { s: "show extracts", d: "drop a source", x: "drop extracts", i: "put back extracts", b: "build packet", q: "quit" }, "b");
    if (c === "q") process.exit(0);
    if (c === "b") return xs;
    if (c === "s") { printExtracts(xs); continue; }
    const ids = (await ask(c === "d" ? "Source(s) to drop: " : "Extract ids (e.g. x3,x9): ")).split(",").map((s) => s.trim()).filter(Boolean);
    xs = applyReview(store, harvestId, xs, c === "d" ? { dropSources: ids } : c === "x" ? { drop: ids } : { include: ids });
  }
}

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  // Check before the review, so a refusal doesn't waste it.
  if (str(a, "out")) await guardOutput(str(a, "out")!, "your packet", a.flags["allow-repo"] === true);
  const store = new Store();
  const harvestId = str(a, "harvest") ?? store.latestHarvestId();
  if (!harvestId) throw new Error("No harvest yet. Run `ambient harvest` first.");
  let xs = loadExtracts(store, harvestId);
  if (!xs.length) xs = await buildExtracts(store, harvestId, { llm: llmFrom(loadConfig().llm), progress: (l) => console.error(l) });
  xs = applyReview(store, harvestId, xs, { dropSources: csv(a, "drop-source"), drop: csv(a, "drop"), include: csv(a, "include") });
  if (a.flags.list) { printExtracts(xs); return 0; }
  if (interactive() && !a.flags.yes) xs = await reviewLoop(store, harvestId, xs);

  const rep = JSON.parse((store.db.query("SELECT report FROM harvests WHERE id=?").get(harvestId) as any).report) as HarvestReport;
  let limit = str(a, "words") ? Number(str(a, "words")) : undefined;
  let packet;
  for (;;) {
    try {
      packet = buildPacket(xs, { limit, missing: missingSources(rep), window: `${rep.since} to ${rep.until}` });
      break;
    } catch (e) {
      if (!(e instanceof PacketTooLarge)) throw e;
      console.error(`\n${e.message}`);
      if (!interactive() || a.flags.yes) { console.error("Trim with --drop-source or --drop, or raise the limit with --words N, then run again."); return 3; }
      const c = await choose("Trim or raise the limit?", { d: "drop a source", r: "review extracts", w: `raise the limit to ${e.words}` }, "r");
      if (c === "w") { limit = e.words; continue; }
      if (c === "d") { const src = await ask("Source to drop: "); if (src) xs = applyReview(store, harvestId, xs, { dropSources: [src] }); continue; }
      xs = await reviewLoop(store, harvestId, xs);
    }
  }

  const assistant = str(a, "assistant") ?? (interactive() ? (await ask("Which assistant are you giving this to? ")) || "unnamed" : "unnamed");
  const out = str(a, "out");
  const id = recordHandoff(store, harvestId, packet, assistant, out ? `file ${out}` : "clipboard");
  if (out) writeFileSync(out, packet.text, { mode: 0o600 });
  else if (!(await copyToClipboard(packet.text))) { console.log(packet.text); }
  console.log(`\nPacket ${id}: ${Object.keys(packet.idMap).length} extracts, ${packet.words} words, prompt ${packet.promptVersion}, for ${assistant}.`);
  console.log(out ? `Written to ${out}.` : "Copied to the clipboard. Paste it into your assistant.");
  console.log("When it replies, copy the whole reply and run: ambient import");
  store.close();
  return 0;
}
