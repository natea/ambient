import { homedir } from "node:os";
import { resolve } from "node:path";
import { realpathSync, statSync } from "node:fs";
import type { Args } from "../args.ts";
import { loadConfig, saveConfig, type Config } from "../config.ts";
import type { FolderEntry } from "../adapters/types.ts";
import { interactive, ask } from "../tty.ts";

const HELP = `Usage: ambient folders <add|list|remove> [options]

Read documents from folders where your own work lives, like a project folder of plans and notes.
Everything stays on this Mac. Extracts never include a file name or a path.

  ambient folders add <folder> [--pin] [--exclude <glob>[,<glob>]] [--yes]
      Add a folder, and turn the folders source on. You confirm it holds your own documents
      (--yes confirms without asking). Documents changed in the harvest window are read.
      --pin      Read this folder's newest documents whatever their date (at most 20 documents
                 and 20,000 words), for a project brief that is older than the window.
      --exclude  Leave out matching files or folders, e.g. --exclude "Archive/**,*.draft.md"
  ambient folders list
      Show the folders you added, and whether each can be opened.
  ambient folders remove <folder>
      Stop reading a folder. With none left, the source turns off.

Reads Markdown, text, Word (.doc, .docx), RTF, OpenDocument, HTML and web archives (with macOS's
textutil), and PDFs (with pdftotext: brew install poppler). Leave out shared folders that hold
other people's documents.`;

export const OWN_DOCS_NOTE =
  "Only add a folder of your own documents. Leave out shared folders, client files and anything other people wrote.";

const expand = (p: string) => resolve(p.startsWith("~/") || p === "~" ? homedir() + p.slice(1) : p);

export class FolderRefused extends Error {}

/** Checks a folder and returns its entry. Refuses a non-folder, the whole disk and the whole home folder. */
export function folderEntry(path: string, opts: { pin?: boolean; exclude?: string[] } = {}): FolderEntry {
  const abs = expand(path);
  let real: string;
  try { real = realpathSync(abs); } catch { throw new FolderRefused(`Can't find ${abs}.`); }
  if (!statSync(real).isDirectory()) throw new FolderRefused(`${abs} isn't a folder.`);
  if (real === "/" || real === realpathSync(homedir())) throw new FolderRefused(`${abs} is too broad. Add the folders where your work lives instead.`);
  return { path: real, ...(opts.pin ? { pinned: true } : {}), ...(opts.exclude?.length ? { exclude: opts.exclude } : {}) };
}

/** Adds or updates a folder, turns the source on, and saves. */
export function addFolder(cfg: Config, e: FolderEntry): "added" | "updated" {
  const cur = cfg.sources.folders ?? { enabled: false };
  const list = (cur.folders ?? []).filter((f) => f.path !== e.path);
  const had = list.length !== (cur.folders ?? []).length;
  cfg.sources.folders = { ...cur, enabled: true, folders: [...list, e] };
  saveConfig(cfg);
  return had ? "updated" : "added";
}

export function removeFolder(cfg: Config, path: string): boolean {
  const cur = cfg.sources.folders ?? { enabled: false };
  const abs = expand(path);
  let real = abs;
  try { real = realpathSync(abs); } catch {}
  const left = (cur.folders ?? []).filter((f) => f.path !== real && f.path !== abs);
  if (left.length === (cur.folders ?? []).length) return false;
  cfg.sources.folders = { ...cur, folders: left, enabled: cur.enabled && left.length > 0 };
  saveConfig(cfg);
  return true;
}

export const confirmOwn = async (path: string) =>
  /^y(es)?$/i.test(await ask(`Does ${path} hold only your own documents? Type yes to add it: `));

export async function run(a: Args): Promise<number> {
  const [sub, path] = a._;
  if (a.flags.help || !sub) { console.log(HELP); return a.flags.help ? 0 : 2; }
  const cfg = loadConfig();

  if (sub === "list") {
    const fs = cfg.sources.folders?.folders ?? [];
    if (!fs.length) { console.log("No folders added. Add one with: ambient folders add <folder>"); return 0; }
    console.log(`Folders (source ${cfg.sources.folders?.enabled ? "on" : "off"}):`);
    for (const f of fs) {
      let open = false;
      try { open = statSync(f.path).isDirectory(); } catch {}
      console.log(`  ${f.path}${f.pinned ? "  (pinned)" : ""}${f.exclude?.length ? `  (leaving out ${f.exclude.join(", ")})` : ""}${open ? "" : "  CAN'T OPEN"}`);
    }
    return 0;
  }

  if (sub === "remove") {
    if (!path) { console.error("Which folder? ambient folders remove <folder>"); return 2; }
    if (!removeFolder(cfg, path)) { console.error(`${expand(path)} isn't one of your folders. See them with: ambient folders list`); return 1; }
    console.log(`Removed. Nothing more will be read from ${expand(path)}.`);
    return 0;
  }

  if (sub === "add") {
    if (!path) { console.error("Which folder? ambient folders add <folder>"); return 2; }
    const exclude = typeof a.flags.exclude === "string" ? a.flags.exclude.split(",").map((s) => s.trim()).filter(Boolean) : [];
    let e: FolderEntry;
    try { e = folderEntry(path, { pin: a.flags.pin === true, exclude }); }
    catch (err) { if (err instanceof FolderRefused) { console.error(err.message); return 1; } throw err; }
    console.log(OWN_DOCS_NOTE);
    const ok = a.flags.yes === true || (interactive() && (await confirmOwn(e.path)));
    if (!ok) { console.error(`Not added: ${e.path}.${interactive() ? "" : " Pass --yes to confirm it holds only your own documents."}`); return 3; }
    const r = addFolder(cfg, e);
    console.log(`${r === "added" ? "Added" : "Updated"} ${e.path}${e.pinned ? " (pinned)" : ""}. The folders source is on. Run \`ambient harvest\` to read it.`);
    return 0;
  }

  console.error(`Unknown: ambient folders ${sub}\n\n${HELP}`);
  return 2;
}
