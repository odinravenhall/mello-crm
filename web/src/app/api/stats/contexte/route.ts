import { NextResponse, type NextRequest } from "next/server";
import { getMe, seesModel } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// Contexte d'une vente (Ventes chatting) : les derniers messages de la conversation jusqu'au PPV vendu. Lecture seule.
export async function GET(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  if (!me.rights.includes("stats.view")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const acc = Number(p.get("a")), user = p.get("u") || "", msg = p.get("msg") || "";
  if (!acc || !/^\d+$/.test(user) || !/^\d+$/.test(msg) || !seesModel(me, acc)) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const rows = await sql<{ msg_id: string; out: boolean; text: string | null; kind: string | null; stars: number | null; date: Date; by: string | null }[]>`
    select msg_id::text, out, text, kind, stars, date, sent_by_name as by from tg_messages
    where account_id = ${acc} and user_id = ${user} and msg_id <= ${msg}::bigint order by msg_id desc limit 12`;
  return NextResponse.json({ messages: rows.reverse().map((r) => ({ id: r.msg_id, out: r.out, text: r.text, kind: r.kind, stars: r.stars, date: r.date.toISOString(), by: r.by, sale: r.msg_id === msg })) });
}
