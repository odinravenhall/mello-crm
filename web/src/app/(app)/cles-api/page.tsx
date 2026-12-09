import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { getSetting, ready, sql } from "@/lib/db";
import { ApiScreen } from "./ApiScreen";

export const dynamic = "force-dynamic";

// Gestion → API : clés pour lire les chiffres de Mello depuis un autre outil, et webhook des ventes.
export default async function ApiPage() {
  const me = await requireMe();
  if (!me.rights.includes("admin.api")) redirect("/");
  await ready();
  const keys = await sql<{ id: number; name: string; prefix: string; scope: string; models: number[] | null; created_by_name: string | null; created_at: Date; last_used_at: Date | null; revoked_at: Date | null }[]>`
    select id, name, prefix, scope, models, created_by_name, created_at, last_used_at, revoked_at from api_keys order by revoked_at nulls first, created_at desc`;
  const models = await sql<{ id: number; name: string }[]>`select id, name from tg_accounts where session_enc is not null order by created_at`.catch(() => []);
  const api = await getSetting<{ webhooks?: { id: string; url: string; secret: string; created_at: string }[] }>("api", {});
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return (
    <ApiScreen
      origin={process.env.PUBLIC_URL || "https://mellocrm.fun"}
      keys={keys.map((k) => ({ ...k, created_at: k.created_at.toISOString(), last_used_at: iso(k.last_used_at), revoked_at: iso(k.revoked_at) }))}
      models={models}
      hooks={api.webhooks || []}
    />
  );
}
