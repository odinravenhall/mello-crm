import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { Comptes } from "./Comptes";

export const dynamic = "force-dynamic";

export default async function ComptesPage() {
  const me = await requireMe();
  const can = (r: (typeof me.rights)[number]) => me.rights.includes(r);
  if (!can("admin.accounts") && !can("model.bot")) redirect("/");
  await ready();
  // L'équipe et les modèles de chacun (Gestion → Équipe).
  const team = await sql<{ id: number; name: string; avatar: string | null; role: string; all_models: boolean; models: number[] | null }[]>`
    select u.id, u.name, u.avatar, u.role, u.all_models,
      (select array_agg(account_id) from user_models m where m.user_id = u.id) as models
    from users u where u.active order by u.name`;
  return (
    <Comptes
      rights={{
        manage: can("admin.accounts"),
        bot: can("model.bot"),
        rename: can("admin.accounts") || can("admin.rename"),
        sheet: can("model.sheet") || can("admin.accounts"),
        resync: can("model.resync") || can("admin.accounts"),
        onlychat: can("model.onlychat") || can("admin.integrations"),
        ocKey: can("admin.integrations"),
        scriptsEdit: can("content.scripts.edit"),
      }}
      team={team.map((t) => ({ id: t.id, name: t.name, avatar: t.avatar, role: t.role, models: t.role === "admin" || t.role === "manager" || t.all_models ? null : (t.models ?? []) }))}
    />
  );
}
