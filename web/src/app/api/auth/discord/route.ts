import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { discordReady, env, redirectUri } from "@/lib/discord";

export const dynamic = "force-dynamic";

// « Se connecter avec Discord » : départ vers Discord, avec un état à usage unique gardé dans un cookie de 10 min.
export async function GET() {
  const e = env();
  if (!discordReady()) return NextResponse.redirect(`${e.publicUrl}/connexion?e=off`);
  const state = randomBytes(18).toString("base64url");
  const url = new URL("https://discord.com/oauth2/authorize");
  url.search = new URLSearchParams({ client_id: e.clientId, response_type: "code", scope: "identify", redirect_uri: redirectUri(), state, prompt: "none" }).toString();
  const res = NextResponse.redirect(url.toString());
  res.cookies.set("mello_oauth", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth", maxAge: 600 });
  return res;
}
