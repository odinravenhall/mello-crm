import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { getAgency } from "@/lib/agency";
import { Campaigns } from "./Campaigns";
import { getTiers } from "@/lib/tiers";

export const dynamic = "force-dynamic";

// Chatting → Envoi groupé : un même message (ou média, ou PPV) à tout un groupe de fans d'une modèle.
export default async function EnvoiGroupePage() {
  const me = await requireMe();
  if (!me.rights.includes("fans.mass")) redirect("/");
  await ready();
  const { tz } = await getAgency();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null; status: string; ppv: boolean }[]>`
    select id, name, avatar is not null as has_avatar, stats_at, status, (bot_token_enc is not null and bc_enabled and bc_can_reply) as ppv
    from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []);
  const lists = await sql<{ id: number; name: string }[]>`select id, name from fan_lists order by id`.catch(() => []);
  return (
    <Campaigns
      tz={tz}
      models={models.map((m) => ({ ...m, stats_at: m.stats_at ? m.stats_at.toISOString() : null }))}
      lists={lists}
      canPpv={me.rights.includes("chat.ppv")}
      tiers={await getTiers()}
    />
  );
}
