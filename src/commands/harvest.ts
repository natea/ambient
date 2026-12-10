import { type Args, str } from "../args.ts";
import { loadConfig, saveConfig } from "../config.ts";
import { Store } from "../store.ts";
import { makeWindow } from "../window.ts";
import { harvest, formatReport } from "../harvest.ts";
import { ADAPTERS } from "../adapters/index.ts";
import { SLACK_POLICY_NOTE } from "../adapters/slack.ts";
import { interactive, ask } from "../tty.ts";

const HELP = `Usage: ambient harvest [options]

Collect your own recent output from the sources you have turned on. Everything stays on this Mac.

Options:
  --days N               Window length in days (default 14)
  --since DATE --until DATE
  --enable a,b           Turn sources on (saved)      Sources: ${ADAPTERS.map((a) => a.source).join(", ")}, claude-ai
  --disable a,b          Turn sources off (saved)
  --handle src=value     Set your own handle/account for a source (saved), e.g. --handle x=natea
  --slack-workspace NAME Enable one Slack workspace (saved). Shows the workspace-policy note and asks you
                         to confirm; without a terminal, pass --confirm-policy to confirm. Sign in first
                         with: slackdump workspace new NAME
  --slack-remove NAME    Stop reading a Slack workspace (saved)
  --sources              List sources, whether they are on, and what an on source still needs, then exit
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
  const addWs = str(a, "slack-workspace");
  if (addWs) {
    const cur = cfg.sources.slack ?? { enabled: false };
    if (!(cur.workspaces ?? []).includes(addWs)) {
      console.log(`${SLACK_POLICY_NOTE}\n`);
      const ok = a.flags["confirm-policy"] === true
        || (interactive() && /^y(es)?$/i.test(await ask(`Does ${addWs}'s policy allow this? Type yes to enable it: `)));
      if (!ok) { console.error(`Not enabled: ${addWs}. Nothing from it will be read.`); return 3; }
      cfg.sources.slack = { ...cur, enabled: true, workspaces: [...(cur.workspaces ?? []), addWs] };
      changed = true;
      console.log(`Enabled Slack workspace ${addWs}.`);
    }
  }
  const rmWs = str(a, "slack-remove");
  if (rmWs) {
    const cur = cfg.sources.slack ?? { enabled: false };
    const left = (cur.workspaces ?? []).filter((w) => w !== rmWs);
    cfg.sources.slack = { ...cur, workspaces: left, enabled: cur.enabled && left.length > 0 };
    changed = true;
    console.log(`Slack workspace ${rmWs} will not be read.`);
  }
  if (changed) saveConfig(cfg);
  if (a.flags.sources) {
    for (const ad of ADAPTERS) {
      const s = cfg.sources[ad.source]!;
      console.log(`${s.enabled ? "on " : "off"}  ${ad.source.padEnd(12)} ${ad.label}${s.handle ? `  (${s.handle})` : ""}${s.workspaces?.length ? `  (${s.workspaces.join(", ")})` : ""}`);
      if (s.enabled) {
        const av = await ad.available(s).catch((e) => ({ ok: false, missing: String(e?.message ?? e) }));
        if (!av.ok) console.log(`     ${"".padEnd(12)} not ready: ${av.missing}`);
      }
    }
    return 0;
  }
  const win = makeWindow({ days: str(a, "days") ? Number(str(a, "days")) : undefined, since: str(a, "since"), until: str(a, "until") });
  const store = new Store();
  const on = ADAPTERS.filter((ad) => cfg.sources[ad.source]?.enabled).map((ad) => ad.source);
  console.error(`Harvesting ${on.length} sources (${on.join(", ")}), window ${win.since.toISOString().slice(0, 10)} to ${win.until.toISOString().slice(0, 10)}. This can take a few minutes.`);
  const report = await harvest(store, win, cfg.sources, ADAPTERS, (l) => console.error(l));
  store.close();
  console.log(a.flags.json ? JSON.stringify(report, null, 2) : formatReport(report));
  return 0;
}
