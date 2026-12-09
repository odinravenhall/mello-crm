import { NextResponse, type NextRequest } from "next/server";
import { openSession } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { env, exchangeCode, memberStatus } from "@/lib/discord";

export const dynamic = "force-dynamic";

// Retour de Discord : on vérifie l'état, on lit le compte, puis le bot dit si la personne est sur le serveur avec un rôle.
export async function GET(req: NextRequest) {
  const base = env().publicUrl;
  const back = (e: string) => {
    const r = NextResponse.redirect(`${base}/connexion?e=${e}`);
    r.cookies.delete({ name: "mello_oauth", path: "/api/auth" });
    return r;
  };
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return back("cancel");
  const state = req.cookies.get("mello_oauth")?.value;
  const code = q.get("code");
  if (!code || !state || state !== q.get("state")) return back("state");
  try {
    const u = await exchangeCode(code);
    const m = await memberStatus(u.id);
    if (!m) return back("nomember");
    if (!m.role) return back("noaccess");
    await ready();
    const [row] = await sql<{ id: number; active: boolean }[]>`
      insert into users (discord_id, name, username, avatar, role, last_seen)
      values (${u.id}, ${m.name}, ${u.username}, ${m.avatar}, ${m.role}, now())
      on conflict (discord_id) do update set name = excluded.name, username = excluded.username, avatar = excluded.avatar, role = excluded.role, last_seen = now()
      returning id, active`;
    if (!row.active) return back("noaccess");
    await openSession(row.id);
    const r = NextResponse.redirect(`${base}/`);
    r.cookies.delete({ name: "mello_oauth", path: "/api/auth" });
    return r;
  } catch (err) {
    console.error("connexion discord", err);
    return back("discord");
  }
}
