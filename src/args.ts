export interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

/** Minimal flag parser: --key value, --key=value, --flag, positionals. */
export function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq > 0) out.flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--")) out.flags[a.slice(2)] = argv[++i]!;
      else out.flags[a.slice(2)] = true;
    } else out._.push(a);
  }
  return out;
}

export const str = (a: Args, k: string): string | undefined =>
  typeof a.flags[k] === "string" ? (a.flags[k] as string) : undefined;
