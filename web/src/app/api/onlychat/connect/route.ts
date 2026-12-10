import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { OC_AUTH, OC_COOKIE, OC_RESOURCE, base, clientId, pkce, redirectUri } from "@/lib/onlychat";

export const dynamic = "force-dynamic";

// Envoie l'admin sur OnlyChat pour autoriser Mello (Gestion → Comptes → OnlyChat → « Se connecter avec OnlyChat »).
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(base() + "/connexion");
  if (!me.rights.includes("admin.integrations")) return NextResponse.redirect(base() + "/comptes?oc=droit");
  const q = new URL(req.url).searchParams;
  const back = q.get("acc") || "";
  // own=1 : le compte OnlyChat devient celui de cette modèle seulement (sinon celui de l'agence).
  const own = q.get("own") === "1";
  let client: string;
  try { client = await clientId(); } catch (e) { return NextResponse.redirect(base() + "/comptes?oc=erreur&m=" + encodeURIComponent((e as Error).message)); }
  const p = pkce();
  const u = new URL(OC_AUTH + "/oauth/authorize");
  for (const [k, v] of Object.entries({ response_type: "code", client_id: client, redirect_uri: redirectUri(), scope: "onlychat", state: p.state, code_challenge: p.challenge, code_challenge_method: "S256", resource: OC_RESOURCE })) u.searchParams.set(k, v);
  const res = NextResponse.redirect(u.toString());
  res.cookies.set(OC_COOKIE, JSON.stringify({ s: p.state, v: p.verifier, c: client, a: /^\d+$/.test(back) ? back : "", o: own ? 1 : 0 }), { httpOnly: true, secure: true, sameSite: "lax", path: "/api/onlychat", maxAge: 600 });
  return res;
}
