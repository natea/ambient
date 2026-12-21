// Runs collector CLIs. Every call goes through here so read-only rules are enforced in one place.

import { ownCopy } from "./tools.ts";

export class CollectorMissing extends Error {
  constructor(public bin: string, public hint: string) {
    super(`${bin} is not installed. Run \`ambient setup\` to install it. ${hint}`.trim());
  }
}

export class ReadOnlyViolation extends Error {}

export interface ExecResult { stdout: string; stderr: string; code: number }

/** Test seam: replace to fake collector output. */
export let execImpl = async (bin: string, args: string[], env?: Record<string, string>): Promise<ExecResult> => {
  const proc = Bun.spawn([bin, ...args], {
    stdout: "pipe", stderr: "pipe", env: { ...process.env, ...env },
  });
  const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { stdout, stderr, code: await proc.exited };
};
let faked = false;
const realExecImpl = execImpl;
export function setExecImpl(fn: typeof execImpl) { execImpl = fn; faked = true; }
/** Test seam: back to running real programs. */
export function resetExecImpl() { execImpl = realExecImpl; faked = false; }

/**
 * Where a tool runs from: ambient's own pinned copy first, then the PATH.
 * AMBIENT_USE_PATH_TOOLS=1 skips ambient's copies (use your own installs).
 */
export function which(bin: string): string | null {
  if (process.env.AMBIENT_USE_PATH_TOOLS !== "1") {
    const own = ownCopy(bin);
    if (own) return own;
  }
  return Bun.which(bin, { PATH: process.env.PATH ?? "" });
}

export async function run(bin: string, args: string[], opts: { hint?: string; env?: Record<string, string> } = {}) {
  const path = faked ? bin : which(bin);
  if (!path) throw new CollectorMissing(bin, opts.hint ?? "");
  const r = await execImpl(path, args, opts.env);
  if (r.code !== 0) throw new Error(`${bin} ${args[0] ?? ""} failed (exit ${r.code}): ${(r.stderr || r.stdout).trim().slice(0, 400)}`);
  return r.stdout;
}

export function parseJson<T = unknown>(bin: string, out: string): T {
  try {
    return JSON.parse(out) as T;
  } catch {
    throw new Error(`${bin} did not return JSON: ${out.trim().slice(0, 200)}`);
  }
}

// ---- gog (Gmail + Calendar), read-only by construction ----

/** The only gog commands the harvester may run (design decision 4). */
export const GOG_ALLOWED = ["gmail.messages.search", "gmail.get", "calendar.events", "calendar.freebusy"] as const;

export function gogArgs(command: string, args: string[]): string[] {
  if (!(GOG_ALLOWED as readonly string[]).includes(command))
    throw new ReadOnlyViolation(`gog ${command.replace(".", " ")} is not on the read-only allow-list (${GOG_ALLOWED.join(", ")})`);
  const path = command.split(".");
  return ["--gmail-no-send", `--enable-commands-exact=${GOG_ALLOWED.join(",")}`, "--json", "--no-input",
    ...path, ...args];
}

export async function gog(command: string, args: string[]) {
  return run("gog", gogArgs(command, args), {
    hint: "Then sign in read-only with: ambient setup --source gcal",
  });
}

// ---- wacli (WhatsApp), read-only by construction ----

export const WACLI_ALLOWED = ["messages.list", "auth.status"] as const;

export function wacliArgs(command: string, args: string[]): string[] {
  if (!(WACLI_ALLOWED as readonly string[]).includes(command))
    throw new ReadOnlyViolation(`wacli ${command.replace(".", " ")} is not allowed; the harvester only lists your own messages`);
  if (command === "messages.list" && !args.includes("--from-me")) throw new ReadOnlyViolation("wacli messages list must pass --from-me");
  const path = command.split(".");
  return ["--read-only", "--json", ...path, ...args];
}

export async function wacli(command: string, args: string[]) {
  return run("wacli", wacliArgs(command, args), {
    hint: "Then pair once with: ambient setup --source whatsapp",
    env: { WACLI_READONLY: "1" },
  });
}

// ---- slackdump (Slack), read-only by construction ----

/** The only slackdump commands the harvester may run. Sign-in (`workspace new`) is the person's own step. */
export const SLACKDUMP_ALLOWED = ["search.messages", "workspace.list"] as const;

export function slackdumpArgs(command: string, args: string[]): string[] {
  if (!(SLACKDUMP_ALLOWED as readonly string[]).includes(command))
    throw new ReadOnlyViolation(`slackdump ${command.replace(".", " ")} is not allowed; the harvester only searches your own messages (${SLACKDUMP_ALLOWED.join(", ")})`);
  // `workspace list -a` asks Slack who each saved sign-in belongs to: read-only, and how expiry shows up.
  if (command === "workspace.list" && !(args.length === 0 || (args.length === 1 && args[0] === "-a")))
    throw new ReadOnlyViolation("slackdump workspace list takes no options except -a");
  if (command === "search.messages" && !/(^|\s)from:me(\s|$)/.test(args.at(-1) ?? ""))
    throw new ReadOnlyViolation("slackdump search messages must search from:me");
  return [...command.split("."), ...args];
}

export async function slackdump(command: string, args: string[]) {
  return run("slackdump", slackdumpArgs(command, args), {
    hint: "Then sign in with: ambient setup --source slack",
  });
}

// ---- textutil and pdftotext (folders of documents), read-only by construction ----

/**
 * The only document readers the folders source may run. Each writes plain text to stdout and never
 * changes the file. The file is the only free argument, and must be an absolute path.
 */
export function docReaderArgs(bin: string, args: string[]): string[] {
  const file = (f: string | undefined) => !!f && f.startsWith("/") && !f.includes("\0");
  const ok =
    bin === "textutil" ? args.length === 4 && args[0] === "-convert" && args[1] === "txt" && args[2] === "-stdout" && file(args[3])
    : bin === "pdftotext" ? args.length === 3 && args[0] === "-layout" && file(args[1]) && args[2] === "-"
    : false;
  if (!ok) throw new ReadOnlyViolation(`${bin} ${args.join(" ")} is not allowed; ambient only runs \`textutil -convert txt -stdout <file>\` and \`pdftotext -layout <file> -\``);
  return args;
}

/** Plain text of a document through textutil (.rtf, .doc, .docx, .odt, .html, .webarchive). */
export async function textutil(file: string) {
  return run("textutil", docReaderArgs("textutil", ["-convert", "txt", "-stdout", file]));
}

/** Plain text of a PDF through pdftotext. */
export async function pdftotext(file: string) {
  return run("pdftotext", docReaderArgs("pdftotext", ["-layout", file, "-"]), { hint: "Install it with: brew install poppler" });
}

// ---- sign-ins run by `ambient setup`, with the person's terminal attached ----

/**
 * The only sign-in commands setup may run. Each is the tool's own sign-in flow, read-only where the
 * tool offers it. Collectors never call these.
 */
export function signInAllowed(bin: string, args: string[]): boolean {
  const is = (want: string[]) => args.length === want.length && want.every((w, i) => args[i] === w);
  switch (bin) {
    case "gog": // gog auth add <email> --services gmail,calendar --readonly
      return args.length === 6 && args[0] === "auth" && args[1] === "add" && /^[^\s@]+@[^\s@]+$/.test(args[2] ?? "")
        && args[3] === "--services" && args[4] === "gmail,calendar" && args[5] === "--readonly";
    case "wacli": return is(["auth"]); // QR pairing, then its first sync
    case "slackdump": return args.length === 3 && args[0] === "workspace" && args[1] === "new" && /^[\w.-]+$/.test(args[2] ?? "");
    case "uvx": return is(["linkedin-scraper-mcp@latest", "--login"]);
    default: return false;
  }
}

/** Run a sign-in with the terminal attached. Returns the exit code. */
export async function signIn(bin: string, args: string[]): Promise<number> {
  if (!signInAllowed(bin, args)) throw new ReadOnlyViolation(`${bin} ${args.join(" ")} is not an allowed sign-in command`);
  const path = which(bin);
  if (!path) throw new CollectorMissing(bin, "");
  const p = Bun.spawn([path, ...args], { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
  return p.exited;
}
