import { type Args, str } from "../args.ts";
import { loadConfig, saveConfig, type Config } from "../config.ts";
import { ADAPTERS } from "../adapters/index.ts";
import type { Adapter } from "../adapters/types.ts";
import { SLACK_POLICY_NOTE, SLACK_SIGNIN_HELP, slackSignInState } from "../adapters/slack.ts";
import { interactive, ask } from "../tty.ts";
import { which, signIn } from "../exec.ts";
import { loadManifest, install, binDir, latestRelease, ChecksumMismatch, type Manifest } from "../tools.ts";
import { toolStatus, usedState, planInstalls, planLine, enabledSources, toolsFor, type ToolStatus } from "../setup.ts";

const HELP = `Usage: ambient setup [options]

Get your sources working: pick which to turn on, install the tools they need (pinned versions,
checked against their checksums, into ambient's own folder), sign in to each, then run a short
test harvest. Nothing is installed system-wide and nothing asks for an admin password.

Options:
  --source NAME     Set up one source only, and turn it on
  --only a,b,c      Turn on exactly these sources (the rest off), without asking
  --check           Report what is on, installed and signed in. Changes nothing
  --update          Also replace ambient's tools that are not at the pinned version
  --yes             Don't ask before installing
  --no-signin       Skip the sign-in steps
  --no-harvest      Skip the test harvest at the end

Sources: ${ADAPTERS.map((a) => a.source).join(", ")}`;

/** What each source needs from the person, beyond a tool. */
const SIGNIN_NOTE: Record<string, string> = {
  gcal: "Sign in to Google with read-only access to Gmail and Calendar",
  gmail: "Sign in to Google with read-only access to Gmail and Calendar",
  whatsapp: "Pair WhatsApp as a linked device (scan a QR code with your phone)",
  slack: "Sign in to a Slack workspace in Slackdump",
  granola: "Approve ambient in Granola (opens your browser)",
  linkedin: "Sign in to LinkedIn once in the browser window it opens",
  x: "Set your X handle and a Scrape Creators API key (paid)",
  reddit: "Set your Reddit username and a Scrape Creators API key (paid)",
  folders: "Add the folders where your own documents live",
};

const yes = async (q: string, dflt: boolean) => {
  const a = (await ask(`${q} ${dflt ? "[Y/n]" : "[y/N]"} `)).toLowerCase();
  return a ? /^y(es)?$/.test(a) : dflt;
};

const avail = async (ad: Adapter, cfg: Config) =>
  ad.available(cfg.sources[ad.source] ?? { enabled: true }).catch((e) => ({ ok: false, missing: String(e?.message ?? e) }));

export async function run(a: Args): Promise<number> {
  if (a.flags.help) { console.log(HELP); return 0; }
  const manifest = await loadManifest();
  if (a.flags.check) return check(manifest);

  const cfg = loadConfig();
  const tty = interactive();
  const only = str(a, "source");
  if (only && !ADAPTERS.some((ad) => ad.source === only)) { console.error(`Unknown source: ${only}\n\n${HELP}`); return 2; }

  // 1. Pick sources.
  if (only) {
    cfg.sources[only] = { ...(cfg.sources[only] ?? { enabled: true }), enabled: true };
  } else if (str(a, "only")) {
    const want = str(a, "only")!.split(",").filter(Boolean);
    const bad = want.filter((s) => !ADAPTERS.some((ad) => ad.source === s));
    if (bad.length) { console.error(`Unknown source: ${bad.join(", ")}`); return 2; }
    for (const ad of ADAPTERS) cfg.sources[ad.source] = { ...(cfg.sources[ad.source] ?? { enabled: false }), enabled: want.includes(ad.source) };
  } else if (tty) {
    console.log("Which sources should ambient read? Everything it collects stays on this Mac.\n");
    for (const ad of ADAPTERS) {
      const cur = cfg.sources[ad.source]?.enabled ?? ad.defaultEnabled;
      const note = ad.defaultEnabled ? "" : "  (personal or paid, off by default)";
      cfg.sources[ad.source] = { ...(cfg.sources[ad.source] ?? { enabled: cur }), enabled: await yes(`  ${ad.label}${note}?`, cur) };
    }
    console.log();
  }
  saveConfig(cfg);
  const focus = only ? [only] : enabledSources(cfg.sources, ADAPTERS);
  if (!focus.length) { console.log("No sources are on. Run `ambient setup` again to pick some."); return 0; }

  // 2. Tool plan.
  const needed = toolsFor(focus, manifest);
  const statuses = await Promise.all(needed.map((t) => toolStatus(t, manifest.tools[t]!)));
  const toInstall = planInstalls(statuses, a.flags.update === true);
  const failed: string[] = [];
  if (!toInstall.length) {
    console.log(needed.length ? "The tools these sources need are already installed." : "These sources need no extra tools.");
  } else {
    console.log(`Tools to install into ${binDir()}:`);
    for (const t of toInstall) console.log(`  ${planLine(t, manifest, ADAPTERS, focus)}`);
    const go = a.flags.yes === true || !tty || (await yes("Download and install them?", true));
    if (!go) {
      console.log("Skipped installing tools.");
      failed.push(...toInstall);
    } else {
      for (const t of toInstall) {
        process.stdout.write(`  ${t}: downloading and checking... `);
        try {
          const r = await install(t, manifest.tools[t]!);
          if (r.version === null) {
            console.log("installed, but macOS would not run it.");
            console.log(`    Try: xattr -d com.apple.quarantine "${r.path}"`);
            failed.push(t);
          } else console.log(`installed (${r.version})`);
        } catch (e) {
          console.log(e instanceof ChecksumMismatch ? "REFUSED" : "FAILED");
          console.log(`    ${(e as Error).message.split("\n").join("\n    ")}`);
          failed.push(t);
        }
      }
    }
  }
  const stale = statuses.filter((s) => !toInstall.includes(s.tool) && usedState(s) === "outdated");
  for (const s of stale) console.log(`Note: ${s.tool} is not at the pinned ${s.pinned}. Run \`ambient setup --update\` to replace it.`);
  console.log();

  // 3. Sign-ins, source by source.
  if (a.flags["no-signin"] !== true) {
    for (const src of focus) {
      const ad = ADAPTERS.find((x) => x.source === src)!;
      if (!SIGNIN_NOTE[src]) continue;
      const before = await avail(ad, cfg);
      if (before.ok) continue;
      if (!tty) continue;
      if (!(await yes(`${ad.label}: ${SIGNIN_NOTE[src]}. Do it now?`, true))) continue;
      await signInStep(src, cfg);
      const after = await avail(ad, cfg);
      console.log(after.ok ? `  ${src}: ready.\n` : `  ${src}: still not ready (${after.missing}).\n`);
    }
  }

  // 4. Summary.
  const ready: string[] = [];
  console.log("Sources:");
  for (const src of focus) {
    const ad = ADAPTERS.find((x) => x.source === src)!;
    const r = await avail(ad, cfg);
    if (r.ok) ready.push(src);
    console.log(`  ${r.ok ? "ready    " : "not ready"}  ${src.padEnd(12)}${r.ok ? "" : ` ${r.missing}`}`);
  }
  if (failed.length) console.log(`\nTools not installed: ${failed.join(", ")}. See docs/sources.md to install one by hand.`);

  // 5. Test harvest.
  if (a.flags["no-harvest"] !== true && ready.length) {
    console.log("\nTest harvest of the last day:");
    const { Store } = await import("../store.ts");
    const { harvest, formatReport } = await import("../harvest.ts");
    const { makeWindow } = await import("../window.ts");
    const store = new Store();
    const settings = Object.fromEntries(ADAPTERS.map((ad) => [ad.source, { ...(cfg.sources[ad.source] ?? { enabled: false }), enabled: ready.includes(ad.source) }]));
    const report = await harvest(store, makeWindow({ days: 1 }), settings, ADAPTERS, (l) => console.error(l));
    store.close();
    console.log(formatReport({ ...report, sources: report.sources.filter((s) => s.status !== "off") }));
  }
  return 0;
}

/** Sign in to one Slack workspace, then ask Slack whether it worked. Offers another try when it didn't. */
async function slackSignIn(name: string): Promise<boolean> {
  for (;;) {
    console.log(SLACK_SIGNIN_HELP);
    await signIn("slackdump", ["workspace", "new", name]);
    const { missing, refused } = await slackSignInState([name]);
    if (!missing.length && !refused.length) { console.log(`  Signed in to ${name}.`); return true; }
    console.log(`  The sign-in to ${name} didn't work${missing.length ? "" : ": Slack refused it"}.`);
    if (!(await yes("  Try again?", true))) return false;
  }
}

async function signInStep(src: string, cfg: Config) {
  switch (src) {
    case "gcal":
    case "gmail": {
      if (!which("gog")) { console.log("  gog is not installed yet."); return; }
      const email = await ask("  Your Google account email: ");
      if (!email) return;
      await signIn("gog", ["auth", "add", email, "--services", "gmail,calendar", "--readonly"]);
      return;
    }
    case "whatsapp":
      if (!which("wacli")) { console.log("  wacli is not installed yet."); return; }
      console.log("  ambient links as a WhatsApp device and only reads your own messages. Scan the QR code with your phone.");
      await signIn("wacli", ["auth"]);
      return;
    case "slack": {
      if (!which("slackdump")) { console.log("  Slackdump is not installed yet."); return; }
      // Workspaces already enabled: their policy was confirmed before, so a fresh sign-in only needs a yes.
      const enabled = cfg.sources.slack?.workspaces ?? [];
      for (const w of enabled) {
        if (await yes(`  Sign in to ${w} again (Slackdump asks to replace the old sign-in)?`, true))
          if (!(await slackSignIn(w))) return;
      }
      if (enabled.length && !(await yes("  Add another workspace?", false))) return;
      const name = await ask("  A short name for the workspace (letters, numbers, dashes): ");
      if (!/^[\w.-]+$/.test(name)) { console.log("  Skipped: that name has characters Slackdump can't use."); return; }
      if (enabled.includes(name)) { await slackSignIn(name); return; }
      console.log(`\n${SLACK_POLICY_NOTE}\n`);
      if (!(await yes(`  Does ${name}'s policy allow this?`, false))) { console.log(`  Not enabled: ${name}. Nothing from it will be read.`); return; }
      if (await slackSignIn(name)) {
        cfg.sources.slack = { ...(cfg.sources.slack ?? { enabled: true }), enabled: true, workspaces: [...enabled, name] };
        saveConfig(cfg);
      }
      return;
    }
    case "granola": {
      const { run: connect } = await import("./connect.ts");
      await connect({ _: ["granola"], flags: {} });
      return;
    }
    case "linkedin":
      if (!which("uvx")) {
        console.log("  LinkedIn needs uv. Install it with: curl -LsSf https://astral.sh/uv/install.sh | sh");
        console.log("  Then run: ambient setup --source linkedin");
        return;
      }
      await signIn("uvx", ["linkedin-scraper-mcp@latest", "--login"]);
      return;
    case "folders": {
      const { OWN_DOCS_NOTE, folderEntry, addFolder, confirmOwn, FolderRefused } = await import("./folders.ts");
      console.log(`  ${OWN_DOCS_NOTE}`);
      for (;;) {
        const path = await ask("  A folder to add (press Return when done): ");
        if (!path) return;
        const pin = await yes("  Pin it (read its newest documents even when older than the window)?", false);
        try {
          const e = folderEntry(path, { pin });
          if (!(await confirmOwn(e.path))) { console.log("  Not added."); continue; }
          addFolder(cfg, e);
          console.log(`  Added ${e.path}.`);
        } catch (err) {
          if (!(err instanceof FolderRefused)) throw err;
          console.log(`  ${err.message}`);
        }
      }
    }
    case "x":
    case "reddit": {
      const handle = await ask(`  Your ${src === "x" ? "X handle" : "Reddit username"}: `);
      if (handle) { cfg.sources[src] = { ...(cfg.sources[src] ?? { enabled: true }), handle }; saveConfig(cfg); }
      if (!process.env.SCRAPE_CREATORS_API_KEY_AUTH)
        console.log("  Add your Scrape Creators key to your shell profile: export SCRAPE_CREATORS_API_KEY_AUTH=...  (paid API)");
      return;
    }
  }
}

/** --check: report only. Downloads nothing, installs nothing, signs in nothing, writes nothing. */
async function check(manifest: Manifest): Promise<number> {
  const cfg = loadConfig();
  const tools = Object.keys(manifest.tools);
  const statuses = new Map<string, ToolStatus>(
    await Promise.all(tools.map(async (t) => [t, await toolStatus(t, manifest.tools[t]!)] as const)));
  const latest = new Map(await Promise.all(tools.map(async (t) => {
    const e = manifest.tools[t]!;
    return [t, e.tag.endsWith("-current") ? null : await latestRelease(e.repo)] as const;
  })));

  console.log("Tools:");
  const needed = toolsFor(enabledSources(cfg.sources, ADAPTERS), manifest);
  let ownOld = false, pathOld = false;
  for (const t of tools) {
    const s = statuses.get(t)!;
    const st = usedState(s);
    if (st === "outdated" && needed.includes(t)) s.uses === "own" ? (ownOld = true) : (pathOld = true);
    const where = s.uses === "own" ? "ambient's copy" : s.uses === "path" ? s.path.path : "";
    const word = st === "pinned" ? "ok" : st === "outdated" ? "OUT OF DATE" : st === "missing" ? "not installed" : "won't run";
    const ver = st === "missing" ? "" : ` (${(s.uses === "own" ? s.own.output : s.path.output) ?? "?"})`;
    const lat = latest.get(t);
    const newer = lat && lat !== s.pinned ? `, newest release ${lat}` : "";
    console.log(`  ${t.padEnd(24)} pinned ${s.pinned.padEnd(10)} ${word}${ver}${where ? ` from ${where}` : ""}${newer}`);
  }

  console.log("\nSources:");
  for (const ad of ADAPTERS) {
    const s = cfg.sources[ad.source];
    if (!s?.enabled) { console.log(`  off        ${ad.source}`); continue; }
    const r = await avail(ad, cfg);
    console.log(`  ${r.ok ? "ready    " : "not ready"}  ${ad.source.padEnd(12)}${r.ok ? "" : ` ${r.missing}`}`);
  }
  if (ownOld) console.log("\nSome of ambient's tools are not at the pinned version. Run `ambient setup --update` to replace them.");
  if (pathOld) console.log("\nSome sources would run a copy from your PATH that is not the pinned version. Run `ambient setup` to install the pinned one into ambient's folder.");
  return 0;
}
