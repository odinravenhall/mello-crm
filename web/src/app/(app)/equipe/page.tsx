import { redirect } from "next/navigation";
import { requireMe, roleRights } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { ROLES } from "@/lib/rights";
import { Team, type Member, type ModelLite } from "./Team";

export const dynamic = "force-dynamic";

export default async function EquipePage() {
  const me = await requireMe();
  if (!me.rights.includes("admin.team")) redirect("/");
  await ready();
  const users = await sql<{ id: number; name: string; avatar: string | null; role: string; tag: string | null; all_models: boolean; active: boolean; last_seen: Date | null; created_at: Date }[]>`
    select id, name, avatar, role, tag, all_models, active, last_seen, created_at from users order by active desc, (role = 'admin') desc, name`;
  const links = await sql<{ user_id: number; account_id: number }[]>`select user_id, account_id from user_models`;
  // Les comptes des modèles vivent dans la même base (tables du service Telegram).
  const models = await sql<ModelLite[]>`
    select id, name, avatar is not null as has_avatar, stats_at from tg_accounts where session_enc is not null order by created_at`.catch(() => [] as ModelLite[]);
  const members: Member[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    avatar: u.avatar,
    role: u.role,
    tag: u.tag,
    all: u.all_models,
    active: u.active,
    models: links.filter((l) => l.user_id === u.id).map((l) => l.account_id),
    lastSeen: (u.last_seen ?? u.created_at).toISOString(),
  }));
  const rights: Record<string, string[]> = {};
  for (const r of ROLES) rights[r.k] = await roleRights(r.k);
  return (
    <Team
      me={{ id: me.id, role: me.role }}
      members={members}
      models={models.map((m) => ({ ...m, stats_at: m.stats_at ? String(m.stats_at) : null }))}
      rights={rights}
      canRoles={me.role === "admin"}
    />
  );
}
