import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// Gestion → Comptes → Fusionner : une créatrice regroupe les comptes Telegram d'une même personne.
export async function GET() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  await ready();
  const creators = await sql`select c.id, c.name, coalesce(array_agg(a.id order by a.created_at) filter (where a.id is not null), '{}') as accounts
    from creators c left join tg_accounts a on a.creator_id = c.id group by c.id order by c.created_at`.catch(() => []);
  return NextResponse.json({ creators });
}

export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!me.rights.includes("admin.accounts")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  await ready();
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: number; name?: string; accounts?: number[] };
  const name = String(b.name ?? "").trim().slice(0, 40);
  const ids = [...new Set((Array.isArray(b.accounts) ? b.accounts : []).map(Number).filter((x) => x > 0))];
  if (b.action === "create" || b.action === "edit") {
    if (!name) return NextResponse.json({ error: "Donne son nom" }, { status: 400 });
    if (ids.length < 2) return NextResponse.json({ error: "Coche au moins 2 comptes" }, { status: 400 });
    const found = await sql`select id from tg_accounts where id = any(${ids}::int[])`;
    if (found.length !== ids.length) return NextResponse.json({ error: "Compte introuvable" }, { status: 400 });
    const id = await sql.begin(async (tx) => {
      let cid = Number(b.id) || 0;
      if (b.action === "create") [{ id: cid }] = await tx`insert into creators (name) values (${name}) returning id`;
      else await tx`update creators set name = ${name} where id = ${cid}`;
      await tx`update tg_accounts set creator_id = null where creator_id = ${cid} and not (id = any(${ids}::int[]))`;
      await tx`update tg_accounts set creator_id = ${cid} where id = any(${ids}::int[])`;
      // Une créatrice qui n'a plus qu'un compte n'a plus de raison d'être.
      await tx`delete from creators c where (select count(*) from tg_accounts a where a.creator_id = c.id) < 2`;
      return cid;
    });
    return NextResponse.json({ ok: true, id });
  }
  if (b.action === "remove") {
    await sql`delete from creators where id = ${Number(b.id) || 0}`;
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
