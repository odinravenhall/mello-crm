import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, setSetting, sql } from "@/lib/db";
import { cleanTiers } from "@/lib/tiers";

export const dynamic = "force-dynamic";

const COLORS = ["#B6F36A", "#6AC8F3", "#FFB547", "#FF8A65", "#FFD23F", "#C59BFF", "#FF6B6B", "#8E9A94"];

// Chatting → Listes : créer, renommer, supprimer une liste perso (les membres s'ajoutent depuis la fiche du fan).
export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!me.rights.includes("fans.lists")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  await ready();
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 40) : "";
  const color = typeof b.color === "string" && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : null;
  const min = b.auto ? Math.max(0, Math.round(Number(b.min) || 0)) : null;
  const max = b.auto && Number(b.max) > 0 ? Math.round(Number(b.max)) : null;
  if (min !== null && max !== null && max < min) return NextResponse.json({ error: "« Jusqu’à » doit être plus grand que « À partir de »" }, { status: 400 });
  if (b.action === "tiers") {
    const t = cleanTiers(b.tiers);
    if (typeof t === "string") return NextResponse.json({ error: t }, { status: 400 });
    await setSetting("tiers", t);
    return NextResponse.json({ ok: true, tiers: t });
  }
  const acc = Number(b.account) > 0 ? Number(b.account) : null;
  if (acc && me.models !== null && !me.models.includes(acc)) return NextResponse.json({ error: "Modèle non attribuée" }, { status: 403 });
  if (b.action === "create") {
    if (!name) return NextResponse.json({ error: "Donne un nom à la liste" }, { status: 400 });
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from fan_lists`;
    const [l] = await sql<{ id: number }[]>`insert into fan_lists (name, color, created_by_name, auto_min, auto_max, account_id) values (${name}, ${color ?? COLORS[n % COLORS.length]}, ${me.name}, ${min}, ${max}, ${acc}) returning id`;
    return NextResponse.json({ ok: true, id: l.id });
  }
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: "Liste introuvable" }, { status: 404 });
  if (b.action === "rename" || b.action === "edit") {
    if (!name) return NextResponse.json({ error: "Donne un nom à la liste" }, { status: 400 });
    if (b.action === "edit") await sql`update fan_lists set name = ${name}, color = coalesce(${color}, color), auto_min = ${id === 1 ? null : min}, auto_max = ${id === 1 ? null : max}, account_id = ${acc} where id = ${id}`;
    else await sql`update fan_lists set name = ${name}, color = coalesce(${color}, color) where id = ${id}`;
    return NextResponse.json({ ok: true });
  }
  if (b.action === "delete") {
    if (id === 1) return NextResponse.json({ error: "Les Favoris restent." }, { status: 400 });
    await sql`delete from fan_lists where id = ${id}`;
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
