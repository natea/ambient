import { createInterface } from "node:readline/promises";

export const interactive = () => !!process.stdin.isTTY && !process.env.AMBIENT_NO_INPUT;

export async function ask(q: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(q)).trim(); } finally { rl.close(); }
}

export async function choose<K extends Record<string, string>>(q: string, keys: K, dflt: keyof K & string): Promise<keyof K & string> {
  const legend = Object.entries(keys).map(([k, v]) => `${k}=${v}`).join(", ");
  for (;;) {
    const a = (await ask(`${q} [${legend}] (${dflt}): `)).toLowerCase() || dflt;
    if (a in keys) return a as keyof K & string;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!Bun.which("pbcopy")) return false;
  const p = Bun.spawn(["pbcopy"], { stdin: new Blob([text]) });
  return (await p.exited) === 0;
}

export async function readClipboard(): Promise<string> {
  if (!Bun.which("pbpaste")) throw new Error("no clipboard reader (pbpaste); pass a file instead");
  const p = Bun.spawn(["pbpaste"], { stdout: "pipe" });
  return new Response(p.stdout).text();
}
