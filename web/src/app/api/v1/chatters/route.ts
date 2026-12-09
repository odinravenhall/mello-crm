import { NextResponse } from "next/server";
import { apiAuth, keyModels, period } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/chatters?from&to : les mêmes chiffres, chatteur par chatteur (messages, PPV envoyés, vendus, étoiles).
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const per = period(new URL(req.url));
  if (!per) return NextResponse.json({ error: "Période invalide (from/to en AAAA-MM-JJ, 366 jours au plus)" }, { status: 400 });
  const only = keyModels(k);
  const acc = only ? sql`and account_id = any(${only}::int[])` : sql``;
  const rows = await sql<{ id: number; name: string | null; messages_sent: number; ppv_sent: number; ppv_sold: number; revenue_stars: number }[]>`
    with m as (select sent_by as id, count(*) filter (where coalesce(kind, '') <> 'paid')::int as messages_sent, count(*) filter (where kind = 'paid')::int as ppv_sent
      from tg_messages where out and sent_by is not null and campaign_id is null and date between ${per.from} and ${per.to} ${acc} group by 1),
    p as (select sent_by as id, count(*)::int as ppv_sold, sum(stars)::int as revenue_stars from tg_ppv where sent_by is not null and paid_at between ${per.from} and ${per.to} ${acc} group by 1),
    ids as (select id from m union select id from p)
    select ids.id, u.name, coalesce(m.messages_sent, 0) as messages_sent, coalesce(m.ppv_sent, 0) as ppv_sent, coalesce(p.ppv_sold, 0) as ppv_sold, coalesce(p.revenue_stars, 0) as revenue_stars
    from ids left join m using (id) left join p using (id) left join users u on u.id = ids.id order by revenue_stars desc, messages_sent desc`;
  return NextResponse.json({
    from: per.from, to: per.to,
    chatters: rows.map((r) => ({ ...r, conversion: r.ppv_sent ? Math.round((r.ppv_sold / r.ppv_sent) * 1000) / 10 : 0, revenue_usd_estimate: Math.round(r.revenue_stars * 0.013 * 100) / 100 })),
  });
}
