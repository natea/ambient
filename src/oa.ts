// Open Artifacts (artifacts.stagehopper.app): the pilot page's data store, reached over its MCP
// endpoint with the person's own access token from ~/.open-artifacts. Only the data tools and the
// publish tools the pilot needs are allowed.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const OA_URL = process.env.AMBIENT_OA_URL ?? "https://artifacts.stagehopper.app/mcp";
const TOKEN_FILE = join(homedir(), ".open-artifacts", "artifacts-stagehopper-app-pat-token");
const ALLOWED = new Set(["artifact_data_set", "artifact_data_delete", "artifact_data_list", "get_artifact",
  "create_folder", "create_upload", "publish_artifact"]);

export type OaCall = (tool: string, args: Record<string, unknown>) => Promise<any>;

export async function oaClient(): Promise<{ call: OaCall; close: () => Promise<void> }> {
  if (!existsSync(TOKEN_FILE)) throw new Error(`No Open Artifacts token at ${TOKEN_FILE}. Create one at https://artifacts.stagehopper.app/settings/connections and save it there.`);
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const client = new Client({ name: "ambient", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(OA_URL), {
    requestInit: { headers: { Authorization: `Bearer ${readFileSync(TOKEN_FILE, "utf8").trim()}` } },
  }));
  const call: OaCall = async (tool, args) => {
    if (!ALLOWED.has(tool)) throw new Error(`Open Artifacts tool ${tool} is not allowed here`);
    const r: any = await client.callTool({ name: tool, arguments: args });
    const text = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    if (r.isError) throw new Error(`Open Artifacts ${tool} failed: ${text.slice(0, 300)}`);
    return r.structuredContent ?? (() => { try { return JSON.parse(text); } catch { return text; } })();
  };
  return { call, close: () => client.close() };
}
