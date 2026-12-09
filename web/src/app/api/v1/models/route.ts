import { NextResponse } from "next/server";
import { apiAuth, keyModels } from "@/lib/apikey";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/v1/models : les modèles que la clé peut lire.
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const only = keyModels(k);
  const rows = await sql`select id, name, username, status, fans, created_at from tg_accounts
    where session_enc is not null ${only ? sql`and id = any(${only}::int[])` : sql``} order by created_at`;
  return NextResponse.json({ models: rows });
}
