import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { getAgency } from "@/lib/agency";
import { tg } from "@/lib/tg";
import { AgencyForm, type Paused } from "./AgencyForm";

export const dynamic = "force-dynamic";

export default async function AgencePage() {
  const me = await requireMe();
  if (!me.rights.includes("admin.agency")) redirect("/");
  const agency = await getAgency();
  const r = await tg("/rules/pacing").catch(() => null);
  const paused: Paused[] = r?.status === 200 ? r.data.paused : [];
  return <AgencyForm initial={agency} paused={paused} />;
}
