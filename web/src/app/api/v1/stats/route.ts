import { NextResponse } from "next/server";
import { apiAuth, keyModels, period } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/stats?from=AAAA-MM-JJ&to=AAAA-MM-JJ : par modèle, ventes (PPV payés), étoiles, estimation en $, PPV envoyés, messages de l'équipe.
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const per = period(new URL(req.url));
  if (!per) return NextResponse.json({ error: "Période invalide (from/to en AAAA-MM-JJ, 366 jours au plus)" }, { status: 400 });
  const only = keyModels(k);
  const rows = await sql<{ id: number; name: string; sales: number; stars: number; ppv_sent: number; team_messages: number; new_fans: number }[]>`
    select a.id, a.name,
      (select count(*)::int from tg_ppv p where p.account_id = a.id and p.paid_at between ${per.from} and ${per.to}) as sales,
      (select coalesce(sum(stars), 0)::int from tg_ppv p where p.account_id = a.id and p.paid_at between ${per.from} and ${per.to}) as stars,
      (select count(*)::int from tg_ppv p where p.account_id = a.id and p.msg_id is not null and p.sent_at between ${per.from} and ${per.to}) as ppv_sent,
      (select count(*)::int from tg_messages m where m.account_id = a.id and m.out and m.sent_by is not null and m.campaign_id is null and m.date between ${per.from} and ${per.to}) as team_messages,
      (select count(*)::int from tg_fans f where f.account_id = a.id and f.created_at between ${per.from} and ${per.to}) as new_fans
    from tg_accounts a where a.session_enc is not null ${only ? sql`and a.id = any(${only}::int[])` : sql``} order by a.created_at`;
  const models = rows.map((r) => ({ ...r, usd_estimate: Math.round(r.stars * 0.013 * 100) / 100 }));
  const total = models.reduce((t, m) => ({ sales: t.sales + m.sales, stars: t.stars + m.stars, usd_estimate: Math.round((t.usd_estimate + m.usd_estimate) * 100) / 100 }), { sales: 0, stars: 0, usd_estimate: 0 });
  return NextResponse.json({ from: per.from, to: per.to, rate_usd_per_star: 0.013, total, models });
}
