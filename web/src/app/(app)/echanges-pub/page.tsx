import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { PlSwaps } from "../planning/Swaps";

export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireMe();
  if (!me.rights.includes("planning.view")) redirect("/");
  return <PlSwaps canEdit={me.rights.includes("planning.edit")} />;
}
