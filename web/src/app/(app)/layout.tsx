import { cookies } from "next/headers";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { DA_COOKIE, MODEL_COOKIE, daOf } from "@/ui/da";
import { fontVars } from "@/ui/font";
import { Shell } from "@/ui/Shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const jar = await cookies();
  const da = daOf(jar.get(DA_COOKIE)?.value);
  await ready();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const onlyA = me.models === null ? sql`` : me.models.length ? sql`and a.id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; online: boolean; creator_id: number | null; creator: string | null }[]>`
    select a.id, a.name, a.avatar is not null as has_avatar, a.status = 'online' as online, a.creator_id, c.name as creator
    from tg_accounts a left join creators c on c.id = a.creator_id where a.session_enc is not null ${onlyA} order by a.created_at`.catch(() =>
    sql<{ id: number; name: string; has_avatar: boolean; online: boolean; creator_id: number | null; creator: string | null }[]>`
    select id, name, avatar is not null as has_avatar, status = 'online' as online, null::int as creator_id, null::text as creator from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []));
  return (
    <div className={`sg ${fontVars} relative flex h-dvh w-full max-w-full flex-col overflow-hidden`} data-da={da} data-amb="nuit" suppressHydrationWarning>
      <Shell me={{ name: me.name, avatar: me.avatar, role: me.role, rights: me.rights }} da={da} models={[...models]} model={Number(jar.get(MODEL_COOKIE)?.value) || null}>{children}</Shell>
    </div>
  );
}
