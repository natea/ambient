// Runs collector CLIs. Every call goes through here so read-only rules are enforced in one place.

export class CollectorMissing extends Error {
  constructor(public bin: string, public hint: string) {
    super(`${bin} is not installed or not on PATH. ${hint}`);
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
export function setExecImpl(fn: typeof execImpl) { execImpl = fn; faked = true; }

export function which(bin: string): string | null {
  return Bun.which(bin);
}

export async function run(bin: string, args: string[], opts: { hint?: string; env?: Record<string, string> } = {}) {
  if (!faked && !which(bin)) throw new CollectorMissing(bin, opts.hint ?? "");
  const r = await execImpl(bin, args, opts.env);
  if (r.code !== 0) throw new Error(`${bin} ${args[0] ?? ""} failed (exit ${r.code}): ${(r.stderr || r.stdout).trim().slice(0, 400)}`);
  return r.stdout;
}

export function parseJson<T = unknown>(bin: string, out: string): T {
  try {
    return JSON.parse(out) as T;
  } catch {
    throw new Error(`${bin} did not return JSON: ${out.slice(0, 200)}`);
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
    hint: "Install gogcli and sign in read-only: gog auth add <email> --services gmail,calendar --readonly",
  });
}

// ---- wacli (WhatsApp), read-only by construction ----

export const WACLI_ALLOWED = ["messages.list"] as const;

export function wacliArgs(command: string, args: string[]): string[] {
  if (!(WACLI_ALLOWED as readonly string[]).includes(command))
    throw new ReadOnlyViolation(`wacli ${command.replace(".", " ")} is not allowed; the harvester only lists your own messages`);
  if (!args.includes("--from-me")) throw new ReadOnlyViolation("wacli messages list must pass --from-me");
  const path = command.split(".");
  return ["--read-only", "--json", ...path, ...args];
}

export async function wacli(command: string, args: string[]) {
  return run("wacli", wacliArgs(command, args), {
    hint: "Install wacli, pair once with `wacli auth`, then `wacli sync`.",
    env: { WACLI_READONLY: "1" },
  });
}

// ---- slackdump (Slack), read-only by construction ----

/** The only slackdump commands the harvester may run. Sign-in (`workspace new`) is the person's own step. */
export const SLACKDUMP_ALLOWED = ["search.messages", "workspace.list"] as const;

export function slackdumpArgs(command: string, args: string[]): string[] {
  if (!(SLACKDUMP_ALLOWED as readonly string[]).includes(command))
    throw new ReadOnlyViolation(`slackdump ${command.replace(".", " ")} is not allowed; the harvester only searches your own messages (${SLACKDUMP_ALLOWED.join(", ")})`);
  if (command === "search.messages" && !/(^|\s)from:me(\s|$)/.test(args.at(-1) ?? ""))
    throw new ReadOnlyViolation("slackdump search messages must search from:me");
  return [...command.split("."), ...args];
}

export async function slackdump(command: string, args: string[]) {
  return run("slackdump", slackdumpArgs(command, args), {
    hint: "Install Slackdump (https://github.com/rusq/slackdump/releases) and sign in with `slackdump workspace new <name>`.",
  });
}
