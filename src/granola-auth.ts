// Sign-in for Granola's MCP server with the OAuth device flow: no local web server, no API key.
// The client registration and tokens live in the private ambient folder (mode 600).

import { join } from "node:path";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { ambientHome } from "./paths.ts";

export const GRANOLA_MCP = "https://mcp.granola.ai/mcp";
const AUTH = "https://mcp-auth.granola.ai";
const SCOPE = "openid offline_access";

interface Saved {
  client_id: string;
  access_token?: string;
  refresh_token?: string;
  /** Epoch ms. */
  expires_at?: number;
}

export class GranolaSignInNeeded extends Error {
  constructor(why = "Granola is not connected.") { super(`${why} Run \`ambient connect granola\`.`); }
}

const file = () => join(ambientHome(), "granola-oauth.json");
export const loadSaved = (): Saved | null => (existsSync(file()) ? JSON.parse(readFileSync(file(), "utf8")) : null);
function save(s: Saved) {
  writeFileSync(file(), JSON.stringify(s, null, 2), { mode: 0o600 });
  chmodSync(file(), 0o600);
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
let http: Fetch = (input, init) => fetch(input, init);
/** Tests swap the network. */
export function setGranolaFetch(f: Fetch) { http = f; }

async function form(url: string, body: Record<string, string>) {
  const r = await http(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams(body) });
  const j: any = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

async function register(): Promise<string> {
  const r = await http(`${AUTH}/oauth2/register`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      client_name: "ambient (local harvester)",
      // Required by Granola's registration even though the device flow never redirects.
      redirect_uris: ["http://127.0.0.1:8976/callback"],
      grant_types: ["urn:ietf:params:oauth:grant-type:device_code", "refresh_token"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.client_id) throw new Error(`Granola refused the client registration (${r.status}): ${JSON.stringify(j).slice(0, 300)}`);
  return j.client_id;
}

function store(client_id: string, t: any, prevRefresh?: string): Saved {
  const s: Saved = {
    client_id,
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? prevRefresh,
    expires_at: Date.now() + Number(t.expires_in ?? 3600) * 1000,
  };
  save(s);
  return s;
}

export interface DevicePrompt { url: string; code: string; expiresIn: number }

/** Run the device flow. `show` tells the person where to approve; resolves once they do. */
export async function connectGranola(show: (p: DevicePrompt) => void | Promise<void>, pollFloorMs = 1000): Promise<void> {
  const client_id = loadSaved()?.client_id ?? (await register());
  save({ client_id });
  const d = await form(`${AUTH}/oauth2/device_authorization`, { client_id, scope: SCOPE, resource: GRANOLA_MCP });
  if (!d.ok) throw new Error(`Granola refused the sign-in request (${d.status}): ${JSON.stringify(d.j).slice(0, 300)}`);
  await show({ url: d.j.verification_uri_complete ?? d.j.verification_uri, code: d.j.user_code, expiresIn: d.j.expires_in });
  const iv = Number(d.j.interval ?? 5);
  let wait = Math.max(pollFloorMs, (Number.isFinite(iv) ? iv : 5) * 1000);
  const deadline = Date.now() + (Number(d.j.expires_in) || 600) * 1000;
  while (Date.now() < deadline) {
    await Bun.sleep(wait);
    const t = await form(`${AUTH}/oauth2/token`, {
      grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: d.j.device_code, client_id, resource: GRANOLA_MCP,
    });
    if (t.ok && t.j.access_token) { store(client_id, t.j); return; }
    if (t.j.error === "authorization_pending") continue;
    if (t.j.error === "slow_down") { wait += 5000; continue; }
    throw new Error(`Granola sign-in failed: ${t.j.error ?? t.status} ${t.j.error_description ?? ""}`.trim());
  }
  throw new Error("The Granola sign-in code expired before it was approved. Run `ambient connect granola` again.");
}

/** A valid access token, refreshed when it's within a minute of expiring. */
export async function granolaToken(): Promise<string> {
  const s = loadSaved();
  if (!s?.access_token) throw new GranolaSignInNeeded();
  if ((s.expires_at ?? 0) - 60_000 > Date.now()) return s.access_token;
  if (!s.refresh_token) throw new GranolaSignInNeeded("The Granola sign-in expired.");
  const t = await form(`${AUTH}/oauth2/token`, { grant_type: "refresh_token", refresh_token: s.refresh_token, client_id: s.client_id, resource: GRANOLA_MCP });
  if (!t.ok || !t.j.access_token) throw new GranolaSignInNeeded("The Granola sign-in expired.");
  return store(s.client_id, t.j, s.refresh_token).access_token!;
}
