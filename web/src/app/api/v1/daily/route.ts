import { NextResponse } from "next/server";
import { apiAuth, keyModels, keySees, period } from "@/lib/apikey";
import { sql } from "@/lib/db";
import { getAgency } from "@/lib/agency";

export const dynamic = "force-dynamic";

// GET /api/v1/daily?date=AAAA-MM-JJ | from&to [&model=ID] : une ligne par jour et par modèle (jours à l'heure de l'agence).
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const u = new URL(req.url);
  const date = u.searchParams.get("date");
  if (date) { u.searchParams.set("from", date); u.searchParams.set("to", date); }
  const per = period(u);
  if (!per) return NextResponse.json({ error: "Période invalide (date ou from/to en AAAA-MM-JJ, 366 jours au plus)" }, { status: 400 });
  const model = Number(u.searchParams.get("model")) || null;
  if (model && !keySees(k, model)) return NextResponse.json({ error: "Modèle hors de cette clé" }, { status: 403 });
  const only = keyModels(k);
  const { tz } = await getAgency();
  const fromDay = per.from.toISOString().slice(0, 10), toDay = per.to.toISOString().slice(0, 10);
  const acc = model ? sql`and account_id = ${model}` : only ? sql`and account_id = any(${only}::int[])` : sql``;
  const rows = await sql<{ date: string; account_id: number; creator_name: string; messages_sent: number; media_sent: number; ppv_sent: number; ppv_sold: number; revenue_stars: number; new_fans: number }[]>`
    with b as (select (${fromDay}::date::timestamp at time zone ${tz}) as f, ((${toDay}::date + 1)::timestamp at time zone ${tz}) as t),
    m as (select to_char(date at time zone ${tz}, 'YYYY-MM-DD') as d, account_id,
        count(*) filter (where coalesce(kind, '') not in ('paid'))::int as messages_sent,
        count(*) filter (where kind in ('photo','video','round','voice','audio','file','gif'))::int as media_sent,
        count(*) filter (where kind = 'paid')::int as ppv_sent
      from tg_messages, b where out and sent_by is not null and campaign_id is null and date >= b.f and date < b.t ${acc} group by 1, 2),
    p as (select to_char(paid_at at time zone ${tz}, 'YYYY-MM-DD') as d, account_id, count(*)::int as ppv_sold, sum(stars)::int as revenue_stars
      from tg_ppv, b where paid_at >= b.f and paid_at < b.t ${acc} group by 1, 2),
    n as (select to_char(created_at at time zone ${tz}, 'YYYY-MM-DD') as d, account_id, count(*)::int as new_fans
      from tg_fans, b where created_at >= b.f and created_at < b.t ${acc} group by 1, 2),
    k as (select d, account_id from m union select d, account_id from p union select d, account_id from n)
    select k.d as date, k.account_id, a.name as creator_name, coalesce(m.messages_sent, 0) as messages_sent, coalesce(m.media_sent, 0) as media_sent,
      coalesce(m.ppv_sent, 0) as ppv_sent, coalesce(p.ppv_sold, 0) as ppv_sold, coalesce(p.revenue_stars, 0) as revenue_stars, coalesce(n.new_fans, 0) as new_fans
    from k join tg_accounts a on a.id = k.account_id
    left join m using (d, account_id) left join p using (d, account_id) left join n using (d, account_id)
    order by k.d, a.created_at`;
  return NextResponse.json({
    from: fromDay, to: toDay, timezone: tz,
    rows: rows.map((r) => ({ ...r, revenue_usd_estimate: Math.round(r.revenue_stars * 0.013 * 100) / 100 })),
  });
}
