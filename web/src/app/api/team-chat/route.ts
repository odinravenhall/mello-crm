import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";

export const dynamic = "force-dynamic";
const LEADS = ["admin", "manager", "lead"];

// La bulle « Messagerie de l'équipe » : un fil commun, lu par tout le monde, écrit par ceux qui ont le droit.
export async function GET() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  await ready();
  const rows = await sql<{ id: number; user_id: number; name: string; avatar: string | null; role: string; text: string; created_at: Date }[]>`
    select m.id, m.user_id, u.name, u.avatar, u.role, m.text, m.created_at from team_messages m join users u on u.id = m.user_id
    order by m.id desc limit 80`;
  const [u] = await sql<{ team_read_id: number }[]>`select team_read_id from users where id = ${me.id}`;
  const readId = u?.team_read_id ?? 0;
  return NextResponse.json({ me: me.id, canWrite: LEADS.includes(me.role), unread: rows.filter((r) => r.id > readId && r.user_id !== me.id).length, messages: rows.reverse() });
}

export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { text?: string; read?: boolean };
  await ready();
  if (b.read) {
    await sql`update users set team_read_id = coalesce((select max(id) from team_messages), 0) where id = ${me.id}`;
    return NextResponse.json({ ok: true });
  }
  if (!LEADS.includes(me.role)) return NextResponse.json({ error: "Seuls les responsables écrivent ici" }, { status: 403 });
  const text = String(b.text || "").trim().slice(0, 2000);
  if (!text) return NextResponse.json({ error: "Message vide" }, { status: 400 });
  await sql`insert into team_messages (user_id, text) values (${me.id}, ${text})`;
  await sql`update users set team_read_id = coalesce((select max(id) from team_messages), 0) where id = ${me.id}`;
  return NextResponse.json({ ok: true });
}
