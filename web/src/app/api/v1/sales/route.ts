import { NextResponse } from "next/server";
import { apiAuth, keyModels, keySees, period } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/sales?from&to&model=ID&limit=500 : les PPV payés, du plus récent au plus ancien.
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const u = new URL(req.url);
  const per = period(u);
  if (!per) return NextResponse.json({ error: "Période invalide (from/to en AAAA-MM-JJ, 366 jours au plus)" }, { status: 400 });
  const model = Number(u.searchParams.get("model")) || null;
  if (model && !keySees(k, model)) return NextResponse.json({ error: "Modèle hors de cette clé" }, { status: 403 });
  const only = keyModels(k);
  const limit = Math.min(2000, Math.max(1, Number(u.searchParams.get("limit")) || 500));
  const rows = await sql`select p.id, p.account_id as model_id, a.name as model, p.user_id as fan_id,
      nullif(concat_ws(' ', f.first_name, f.last_name), '') as fan_name, f.username as fan_username,
      p.stars, round(p.stars * 0.013, 2)::float8 as usd_estimate, p.kind, p.sent_by_name as sent_by,
      case when p.campaign_id is not null then 'mass' else 'chat' end as source, p.sent_at, p.paid_at
    from tg_ppv p join tg_accounts a on a.id = p.account_id left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
    where p.paid_at between ${per.from} and ${per.to}
      ${model ? sql`and p.account_id = ${model}` : only ? sql`and p.account_id = any(${only}::int[])` : sql``}
    order by p.paid_at desc limit ${limit}`;
  return NextResponse.json({ from: per.from, to: per.to, sales: rows });
}
