import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { getAgency } from "@/lib/agency";
import { Calls } from "./Calls";

export const dynamic = "force-dynamic";

// Chatting → Appels auto : faire sonner le téléphone du fan quand il fait quelque chose, puis lui écrire.
export default async function CallsPage() {
  const me = await requireMe();
  if (!me.rights.includes("fans.mass")) redirect("/");
  await ready();
  const only = me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string }[]>`select id, name from tg_accounts where session_enc is not null ${only} order by created_at`.catch(() => []);
  const lists = await sql<{ id: number; name: string }[]>`select id, name from fan_lists order by id`.catch(() => []);
  const ag = await getAgency();
  return <Calls models={models} lists={lists} tz={ag.tz} />;
}
