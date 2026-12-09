import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { ALL_RIGHTS } from "@/lib/rights";

export const dynamic = "force-dynamic";

const EDITABLE_ROLES = ["manager", "lead", "chatter"]; // l'admin garde toujours tout

// Gestion → Équipe : le tag et les modèles d'un membre (droit « Gérer l'équipe »), les droits d'un rôle (admin seulement).
export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!me.rights.includes("admin.team")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  await ready();

  if (b.action === "member") {
    const id = Number(b.id);
    const [u] = await sql<{ role: string }[]>`select role from users where id = ${id}`;
    if (!u) return NextResponse.json({ error: "Membre introuvable" }, { status: 404 });
    // Désactiver = plus d'accès à Mello (il est déconnecté tout de suite), sans rien effacer. Réactiver lui rend tout.
    if (typeof b.active === "boolean") {
      if (id === me.id) return NextResponse.json({ error: "Tu ne peux pas te désactiver toi-même." }, { status: 400 });
      if (u.role === "admin" && me.role !== "admin") return NextResponse.json({ error: "Seul un admin peut désactiver un admin." }, { status: 403 });
      await sql`update users set active = ${b.active} where id = ${id}`;
      return NextResponse.json({ ok: true });
    }
    if (typeof b.tag === "string" || b.tag === null) {
      const tag = typeof b.tag === "string" ? b.tag.trim().slice(0, 40) || null : null;
      await sql`update users set tag = ${tag} where id = ${id}`;
    }
    if (typeof b.all === "boolean" || Array.isArray(b.models)) {
      if (u.role === "admin" || u.role === "manager") return NextResponse.json({ error: "Admin et Manager voient toujours toutes les modèles." }, { status: 400 });
      if (typeof b.all === "boolean") await sql`update users set all_models = ${b.all} where id = ${id}`;
      if (Array.isArray(b.models)) {
        const ids = [...new Set(b.models.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        await sql.begin(async (tx) => {
          await tx`delete from user_models where user_id = ${id}`;
          for (const a of ids) await tx`insert into user_models (user_id, account_id) values (${id}, ${a})`;
        });
      }
    }
    return NextResponse.json({ ok: true });
  }

  if (b.action === "role") {
    if (me.role !== "admin") return NextResponse.json({ error: "Seul un admin change les droits des rôles." }, { status: 403 });
    const role = String(b.role);
    if (!EDITABLE_ROLES.includes(role)) return NextResponse.json({ error: "Rôle inconnu" }, { status: 400 });
    if (b.reset) {
      await sql`delete from role_rights where role = ${role}`;
      return NextResponse.json({ ok: true });
    }
    if (!Array.isArray(b.rights)) return NextResponse.json({ error: "Droits manquants" }, { status: 400 });
    const rights = [...new Set(b.rights.map(String))].filter((r) => (ALL_RIGHTS as string[]).includes(r));
    await sql`insert into role_rights (role, rights, updated_by) values (${role}, ${rights}, ${me.name})
      on conflict (role) do update set rights = excluded.rights, updated_at = now(), updated_by = excluded.updated_by`;
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
