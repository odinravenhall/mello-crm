import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { AudioIA } from "./AudioIA";

export const dynamic = "force-dynamic";

// Chatting → Audio IA : la voix de chaque modèle (ElevenLabs) et les vocaux générés.
export default async function AudioPage() {
  const me = await requireMe();
  if (!me.rights.includes("chat.voice") && !me.rights.includes("content.voices")) redirect("/");
  await ready();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null }[]>`
    select id, name, avatar is not null as has_avatar, stats_at from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []);
  return (
    <AudioIA
      models={models.map((m) => ({ ...m, stats_at: m.stats_at ? m.stats_at.toISOString() : null }))}
      canManage={me.rights.includes("content.voices")}
      canKey={me.rights.includes("admin.integrations")}
    />
  );
}
