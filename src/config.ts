import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { configPath } from "./paths.ts";
import type { SourceSettings } from "./adapters/types.ts";
import { ADAPTERS } from "./adapters/index.ts";

export interface LlmSettings {
  /** "claude-cli" (Claude Code headless, default), "anthropic" (API key), "none" (deterministic only). */
  provider: "claude-cli" | "anthropic" | "none";
  model?: string;
}

export interface Config {
  sources: Record<string, SourceSettings>;
  llm: LlmSettings;
  /** Name you give the pilot page rows, e.g. your first name. */
  participant?: string;
}

export function defaultConfig(): Config {
  return {
    sources: Object.fromEntries(ADAPTERS.map((a) => [a.source, { enabled: a.defaultEnabled }])),
    llm: { provider: "claude-cli" },
  };
}

export function loadConfig(): Config {
  const base = defaultConfig();
  if (!existsSync(configPath())) return base;
  const c = JSON.parse(readFileSync(configPath(), "utf8")) as Partial<Config>;
  return { ...base, ...c, sources: { ...base.sources, ...(c.sources ?? {}) }, llm: { ...base.llm, ...(c.llm ?? {}) } };
}

export function saveConfig(c: Config) {
  writeFileSync(configPath(), JSON.stringify(c, null, 2) + "\n", { mode: 0o600 });
}
