import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { PlMessages } from "../planning/Messages";

export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireMe();
  if (!me.rights.includes("planning.view")) redirect("/");
  return <PlMessages canEdit={me.rights.includes("planning.edit")} />;
}
