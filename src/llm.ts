// The app's own LLM, used only for condensing long extracts, the built-in digest and synthesis.
// The default digest path doesn't use it: the person's own assistant writes the digest.

import type { LlmSettings } from "./config.ts";

export interface Llm { name: string; complete(prompt: string): Promise<string> }

/** Claude Code in headless mode: uses the person's existing Claude sign-in, no API key needed. */
export function claudeCli(model?: string): Llm {
  return {
    name: `claude-cli${model ? `:${model}` : ""}`,
    async complete(prompt) {
      // One harmless built-in tool (some plugins refuse a session with none), no MCP servers,
      // and no saved session, so the packet isn't kept as a transcript.
      const args = ["-p", "--output-format", "text", "--no-session-persistence", "--tools", "TodoWrite",
        "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', ...(model ? ["--model", model] : [])];
      const proc = Bun.spawn(["claude", ...args], { stdin: new Blob([prompt]), stdout: "pipe", stderr: "pipe" });
      const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
      if ((await proc.exited) !== 0) throw new Error(`claude -p failed: ${err.trim().slice(0, 300)}`);
      return out;
    },
  };
}

export function anthropicApi(model = "claude-sonnet-5-5"): Llm {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set");
  return {
    name: `anthropic:${model}`,
    async complete(prompt) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: 4096, messages: [{ role: "user", content: prompt }] }),
      });
      if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j: any = await res.json();
      return j.content.map((c: any) => c.text ?? "").join("");
    },
  };
}

export function llmFrom(s: LlmSettings): Llm | undefined {
  if (s.provider === "none") return undefined;
  if (s.provider === "anthropic") return anthropicApi(s.model);
  return claudeCli(s.model);
}
