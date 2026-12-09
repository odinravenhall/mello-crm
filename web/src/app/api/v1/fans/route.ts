import { NextResponse } from "next/server";
import { apiAuth, keySees } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/fans?model=ID&min_stars=0&limit=500 : les fans d'une modèle, les plus dépensiers d'abord.
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const u = new URL(req.url);
  const model = Number(u.searchParams.get("model"));
  if (!model) return NextResponse.json({ error: "Paramètre model requis (voir /api/v1/models)" }, { status: 400 });
  if (!keySees(k, model)) return NextResponse.json({ error: "Modèle hors de cette clé" }, { status: 403 });
  const min = Math.max(0, Number(u.searchParams.get("min_stars")) || 0);
  const limit = Math.min(5000, Math.max(1, Number(u.searchParams.get("limit")) || 500));
  const rows = await sql`select user_id as id, nullif(concat_ws(' ', first_name, last_name), '') as name, username, premium,
      spent_stars, ppv_paid, last_at, created_at as since
    from tg_fans where account_id = ${model} and spent_stars >= ${min} order by spent_stars desc, last_at desc nulls last limit ${limit}`;
  return NextResponse.json({ model, fans: rows });
}
