import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { Messaging } from "./Messaging";

export const dynamic = "force-dynamic";

export default async function Conversations() {
  const me = await requireMe();
  if (!me.rights.includes("chat.view")) redirect("/");
  const can = (r: (typeof me.rights)[number]) => me.rights.includes(r);
  return (
    <Messaging
      me={{ id: me.id, name: me.name }}
      noModel={me.models !== null && me.models.length === 0}
      can={{ media: can("chat.media"), ppv: can("chat.ppv"), del: can("chat.delete"), assign: can("chat.assign"), notes: can("fans.edit"), scripts: can("content.scripts"), voice: can("chat.voice") }}
    />
  );
}
