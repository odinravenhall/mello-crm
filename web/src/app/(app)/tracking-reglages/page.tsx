import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { TrkSettings } from "./TrkSettings";

export const dynamic = "force-dynamic";

// Tracking → Réglages : ce qui se règle une fois pour toute l'agence.
export default async function TrackingSettings() {
  const me = await requireMe();
  if (!me.rights.includes("tracking.edit")) redirect("/");
  return <TrkSettings canApi={me.rights.includes("admin.api")} />;
}
