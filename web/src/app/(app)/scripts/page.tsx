import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { Scripts } from "./Scripts";

export const dynamic = "force-dynamic";

// Chatting → Scripts : les conversations prêtes à dérouler étape par étape dans le chat, rangées par modèle.
export default async function ScriptsPage() {
  const me = await requireMe();
  if (!me.rights.includes("content.scripts") && !me.rights.includes("content.scripts.edit")) redirect("/");
  await ready();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null }[]>`
    select id, name, avatar is not null as has_avatar, stats_at from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []);
  return (
    <Scripts
      models={models.map((m) => ({ ...m, stats_at: m.stats_at ? m.stats_at.toISOString() : null }))}
      canEdit={me.rights.includes("content.scripts.edit")}
      canVault={me.rights.includes("content.vault") || me.rights.includes("chat.media") || me.rights.includes("chat.ppv")}
    />
  );
}
