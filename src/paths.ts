import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, chmodSync } from "node:fs";

/** Local data home. AMBIENT_HOME overrides it (tests, other machines). */
export function ambientHome(): string {
  const dir =
    process.env.AMBIENT_HOME ??
    join(homedir(), "Library", "Application Support", "ambient");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700); // private data: owner only
  return dir;
}

export const dbPath = () => join(ambientHome(), "ambient.db");
export const configPath = () => join(ambientHome(), "config.json");
