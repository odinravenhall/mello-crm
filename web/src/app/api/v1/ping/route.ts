import { NextResponse } from "next/server";
import { apiAuth, keyModels } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/ping : vérifier qu'une clé marche (nom, droits, nombre de modèles lisibles).
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const only = keyModels(k);
  const [c] = await sql<{ n: number }[]>`select count(*)::int as n from tg_accounts where session_enc is not null ${only ? sql`and id = any(${only}::int[])` : sql``}`;
  return NextResponse.json({ ok: true, key: k.name, scope: k.scope === "write" ? "read+actions" : "read", accounts_count: c.n });
}
