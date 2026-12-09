import { NextResponse, type NextRequest } from "next/server";
import { getMe, seesModel } from "@/lib/auth";
import { ready, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// Ventes chatting → « Changer le chatteur de cette vente » (comme Moby) : la vente compte pour un autre membre.
// Ça change les classements et les payes : réservé à qui gère l'équipe.
export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!me.rights.includes("stats.view") || !me.rights.includes("admin.team")) return NextResponse.json({ error: "Il faut le droit « Gérer l’équipe »" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { id?: number; by?: number | null };
  await ready();
  const [p] = await sql<{ account_id: number }[]>`select account_id from tg_ppv where id = ${Number(b.id) || 0}`;
  if (!p || !seesModel(me, p.account_id)) return NextResponse.json({ error: "Vente introuvable" }, { status: 404 });
  if (b.by) {
    const [u] = await sql<{ id: number; name: string }[]>`select id, name from users where id = ${Number(b.by)} and active`;
    if (!u) return NextResponse.json({ error: "Membre introuvable" }, { status: 404 });
    await sql`update tg_ppv set sent_by = ${u.id}, sent_by_name = ${u.name} where id = ${Number(b.id)}`;
  } else {
    await sql`update tg_ppv set sent_by = null, sent_by_name = null where id = ${Number(b.id)}`;
  }
  return NextResponse.json({ ok: true });
}
