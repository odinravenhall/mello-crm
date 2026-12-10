import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getMe } from "@/lib/auth";
import { tg } from "@/lib/tg";
import { OC_COOKIE, base, exchange } from "@/lib/onlychat";

export const dynamic = "force-dynamic";

// Retour d'OnlyChat : on vérifie l'état, on échange le code contre l'accès, le service le garde chiffré.
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(base() + "/connexion");
  const q = new URL(req.url).searchParams;
  const jar = await cookies();
  let c: { s?: string; v?: string; c?: string; a?: string; o?: number } = {};
  try { c = JSON.parse(jar.get(OC_COOKIE)?.value || "{}"); } catch {}
  const back = (k: string, m?: string) => {
    const r = NextResponse.redirect(`${base()}/comptes?oc=${k}${c.a ? "&m_acc=" + c.a : ""}${m ? "&m=" + encodeURIComponent(m.slice(0, 160)) : ""}`);
    r.cookies.set(OC_COOKIE, "", { path: "/api/onlychat", maxAge: 0 });
    return r;
  };
  if (!me.rights.includes("admin.integrations")) return back("droit");
  if (q.get("error")) return back("refus", q.get("error_description") || q.get("error") || "");
  if (!c.s || !c.v || !c.c || q.get("state") !== c.s || !q.get("code")) return back("erreur", "Connexion expirée, recommence.");
  try {
    const t = await exchange(q.get("code")!, c.v, c.c);
    const r = await tg("/oc/oauth", { method: "POST", me, body: { access: t.access_token, refresh: t.refresh_token || null, expiresIn: t.expires_in || null, clientId: c.c, acc: c.o && c.a ? Number(c.a) : null } });
    if (r.status !== 200) return back("erreur", String((r.data as { error?: string }).error || "Le service Telegram refuse l’accès"));
    return back("ok");
  } catch (e) {
    return back("erreur", (e as Error).message);
  }
}
