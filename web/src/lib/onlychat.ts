import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getSetting, setSetting } from "./db";

// « Se connecter avec OnlyChat » : la connexion OAuth officielle d'OnlyChat (la même que ChatGPT ou Codex).
// On arrive sur app.only-chat.ai, on choisit l'organisation, « Authorize » : OnlyChat donne un accès révocable
// (Account › API Keys). Aucun mot de passe ne passe par Mello. Client public (PKCE), enregistré une fois.
export const OC_AUTH = "https://api.app.only-chat.ai";
export const OC_RESOURCE = "https://mcp.only-chat.ai/mcp";
export const OC_COOKIE = "mello_oc";

const b64u = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const base = () => (process.env.PUBLIC_URL || "https://mellocrm.fun").replace(/\/$/, "");
export const redirectUri = () => base() + "/api/onlychat/callback";

/** Le client OAuth de Mello chez OnlyChat (créé une fois, gardé dans settings). */
export async function clientId(): Promise<string> {
  const saved = await getSetting<{ id?: string; redirect?: string }>("onlychat_client", {});
  if (saved.id && saved.redirect === redirectUri()) return saved.id;
  const r = await fetch(OC_AUTH + "/oauth/register", {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ client_name: "Mello CRM", redirect_uris: [redirectUri()], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "onlychat" }),
  });
  const j = (await r.json().catch(() => ({}))) as { client_id?: string; error_description?: string; error?: string };
  if (!r.ok || !j.client_id) throw new Error("OnlyChat refuse l’enregistrement de Mello : " + (j.error_description || j.error || r.status));
  await setSetting("onlychat_client", { id: j.client_id, redirect: redirectUri() });
  return j.client_id;
}

export function pkce() {
  const verifier = b64u(randomBytes(32));
  return { verifier, challenge: b64u(createHash("sha256").update(verifier).digest()), state: b64u(randomBytes(16)) };
}

export async function exchange(code: string, verifier: string, client: string) {
  const r = await fetch(OC_AUTH + "/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, signal: AbortSignal.timeout(20_000),
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), client_id: client, code_verifier: verifier, resource: OC_RESOURCE }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || "OnlyChat répond " + r.status);
  return j;
}
