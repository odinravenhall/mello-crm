import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { Medias } from "./Medias";

export const dynamic = "force-dynamic";

// Chatting → Médias : le coffre de chaque modèle.
export default async function MediasPage() {
  const me = await requireMe();
  if (!me.rights.includes("content.vault")) redirect("/");
  await ready();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null }[]>`
    select id, name, avatar is not null as has_avatar, stats_at from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []);
  return <Medias models={models.map((m) => ({ ...m, stats_at: m.stats_at ? m.stats_at.toISOString() : null }))} canEdit={me.rights.includes("content.vault.edit")} />;
}
