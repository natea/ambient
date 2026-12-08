import { type Args, str } from "../args.ts";
import { Store } from "../store.ts";
import { latestDigest, loadItems, type StoredItem } from "../digest.ts";
import { approve, drop, edit, addOwn, sourcePreview, NeedsConfirmation, Sourceless } from "../review.ts";
import { interactive, ask, choose } from "../tty.ts";
import { findLeaks } from "../scrub.ts";

const HELP = `Usage: ambient review [options]

Go through each digest item: approve, edit, drop, or add your own. Nothing is shared until you approve it.

Options:
  --digest ID              Review a specific digest (default: latest)
  --list                   Show items with their status and exit
  --approve id,id          Approve items (ids as shown by --list, e.g. offers.2)
  --confirm-sensitive      Also give the second confirmation for sensitive items in --approve
  --accept-sourceless      Also approve items that have no source in your data
  --drop id,id             Drop items
  --edit id="new text"     Replace an item's text
  --add section="text"     Add an item of your own (sections: projects, interests, offers, needs, open_questions)`;

const short = (it: StoredItem) => it.id.split("/")[1]!;

function show(store: Store, it: StoredItem, withSources = false) {
  const flags = [
    it.sensitive.length ? `SENSITIVE: ${it.sensitive.join(", ")}` : "",
    it.sources.recordKeys.length === 0 ? `NO SOURCE (cites ${it.sources.unknown.join(", ") || "nothing"})` : "",
    findLeaks(it.text).length ? "WILL BE BLOCKED: contains an email, phone, link or id" : "",
  ].filter(Boolean);
  console.log(`\n[${it.status}] ${short(it)}  ${it.text}${flags.length ? `\n  ! ${flags.join("  ! ")}` : ""}`);
  if (withSources) for (const s of sourcePreview(store, it)) console.log(`    from: ${s}`);
}

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const store = new Store();
  const d = str(a, "digest") ? { id: str(a, "digest")! } : latestDigest(store);
  if (!d) throw new Error("No digest yet. Run `ambient handoff` and `ambient import`, or `ambient digest`.");
  const full = (s: string) => (s.includes("/") ? s : `${d.id}/${s}`);
  const csv = (k: string) => (str(a, k) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  let acted = false;

  for (const id of csv("drop")) { drop(store, full(id)); acted = true; }
  const e = str(a, "edit");
  if (e) { const [id, ...rest] = e.split("="); edit(store, full(id!), rest.join("=")); acted = true; }
  const add = str(a, "add");
  if (add) { const [sec, ...rest] = add.split("="); console.log(`Added ${short({ id: addOwn(store, d.id, sec!, rest.join("=")) } as any)}`); acted = true; }
  for (const id of csv("approve")) {
    try { approve(store, full(id), { confirmSensitive: !!a.flags["confirm-sensitive"], acknowledgeSourceless: !!a.flags["accept-sourceless"] }); }
    catch (err) { if (err instanceof NeedsConfirmation || err instanceof Sourceless) console.error(err.message); else throw err; }
    acted = true;
  }

  if (a.flags.list || acted || !interactive()) {
    for (const it of loadItems(store, d.id)) show(store, it);
    store.close();
    return 0;
  }

  for (const it of loadItems(store, d.id).filter((i) => i.status === "unshared")) {
    show(store, it, true);
    for (;;) {
      const c = await choose("This item", { a: "approve", e: "edit", d: "drop", s: "skip", q: "quit" }, "s");
      if (c === "q") { store.close(); return 0; }
      if (c === "s") break;
      if (c === "d") { drop(store, it.id); break; }
      if (c === "e") { const t = await ask("New text: "); if (t) { edit(store, it.id, t); it.text = t; show(store, it); } continue; }
      try {
        const srcless = it.sources.recordKeys.length === 0;
        if (srcless && (await ask("This item has no source in your data. Approve anyway? (y/N) ")).toLowerCase() !== "y") break;
        if (it.sensitive.length && (await ask(`Flagged sensitive (${it.sensitive.join(", ")}). Share it anyway? (y/N) `)).toLowerCase() !== "y") break;
        approve(store, it.id, { confirmSensitive: true, acknowledgeSourceless: srcless });
      } catch (err) { console.error((err as Error).message); }
      break;
    }
  }
  if ((await ask("\nAdd an item of your own? (section=text, or Enter to finish) ")).includes("=")) {
    console.log("Run: ambient review --add section=\"text\"");
  }
  store.close();
  return 0;
}
