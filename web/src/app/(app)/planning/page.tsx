import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { Planning } from "./Planning";

export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireMe();
  if (!me.rights.includes("planning.view")) redirect("/");
  return <Planning canEdit={me.rights.includes("planning.edit")} />;
}
