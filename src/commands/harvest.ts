import { type Args, str } from "../args.ts";
import { loadConfig, saveConfig } from "../config.ts";
import { Store } from "../store.ts";
import { makeWindow } from "../window.ts";
import { harvest, formatReport } from "../harvest.ts";
import { ADAPTERS } from "../adapters/index.ts";

const HELP = `Usage: ambient harvest [options]

Collect your own recent output from the sources you have turned on. Everything stays on this Mac.

Options:
  --days N               Window length in days (default 14)
  --since DATE --until DATE
  --enable a,b           Turn sources on (saved)      Sources: ${ADAPTERS.map((a) => a.source).join(", ")}, claude-ai
  --disable a,b          Turn sources off (saved)
  --handle src=value     Set your own handle/account for a source (saved), e.g. --handle x=natea
  --sources              List sources and whether they are on, then exit
  --json                 Print the report as JSON`;

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const cfg = loadConfig();
  let changed = false;
  for (const [flag, on] of [["enable", true], ["disable", false]] as const)
    for (const s of (str(a, flag) ?? "").split(",").filter(Boolean)) {
      cfg.sources[s] = { ...(cfg.sources[s] ?? { enabled: on }), enabled: on };
      changed = true;
    }
  const h = str(a, "handle");
  if (h) {
    const [src, val] = h.split("=");
    if (!src || !val) throw new Error("--handle expects source=value");
    cfg.sources[src] = { ...(cfg.sources[src] ?? { enabled: false }), handle: val };
    changed = true;
  }
  if (changed) saveConfig(cfg);
  if (a.flags.sources) {
    for (const ad of ADAPTERS) {
      const s = cfg.sources[ad.source]!;
      console.log(`${s.enabled ? "on " : "off"}  ${ad.source.padEnd(12)} ${ad.label}${s.handle ? `  (${s.handle})` : ""}`);
    }
    return 0;
  }
  const win = makeWindow({ days: str(a, "days") ? Number(str(a, "days")) : undefined, since: str(a, "since"), until: str(a, "until") });
  const store = new Store();
  const report = await harvest(store, win, cfg.sources);
  store.close();
  console.log(a.flags.json ? JSON.stringify(report, null, 2) : formatReport(report));
  return 0;
}
