import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { getKeywords } from "@/lib/agency";
import { sql } from "@/lib/db";
import { KeywordsForm, type AlertRow } from "./KeywordsForm";

export const dynamic = "force-dynamic";

export default async function MotsClesPage() {
  const me = await requireMe();
  if (!me.rights.includes("admin.keywords")) redirect("/");
  const kw = await getKeywords();
  const only = me.models === null ? sql`` : me.models.length ? sql`and (al.account_id is null or al.account_id = any(${me.models}::int[]))` : sql`and al.account_id is null`;
  // Les alertes sont écrites par le service Telegram (tg/rules.js) dans la même base.
  const rows = await sql<{ id: number; kind: string; account_id: number | null; user_id: string | null; word: string | null; text: string | null; by_name: string | null; created_at: Date; seen: boolean; model: string | null; fan: string | null }[]>`
    select al.id, al.kind, al.account_id, al.user_id, al.word, al.text, al.by_name, al.created_at, al.seen, a.name as model,
      coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan
    from tg_alerts al
    left join tg_accounts a on a.id = al.account_id
    left join tg_fans f on f.account_id = al.account_id and f.user_id = al.user_id
    where true ${only}
    order by al.created_at desc limit 200`.catch(() => []);
  const alerts: AlertRow[] = rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() }));
  return <KeywordsForm initial={kw} alerts={alerts} />;
}
