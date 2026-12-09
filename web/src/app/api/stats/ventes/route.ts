import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { sales, scopeOf } from "@/lib/stats";

export const dynamic = "force-dynamic";

// Export CSV des ventes (mêmes filtres que l'écran Ventes chatting). Séparateur « ; » et BOM : s'ouvre tel quel dans Excel.
export async function GET(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  if (!me.rights.includes("stats.view")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const s = await scopeOf(sp, me);
  const list = await sales(s, { all: sp.all === "1", limit: 50_000 });
  const local = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: s.tz }) : "");
  const cell = (v: unknown) => {
    const t = String(v ?? "");
    return /[";\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t;
  };
  const head = ["Envoyé le", "Payé le", "Modèle", "Fan", "ID fan", "Chatteur", "Média", "Légende", "Prix (étoiles)", "≈ dollars"];
  const lines = list.map((v) => [local(v.sentAt), local(v.paidAt), v.model, v.fan, v.userId, v.chatter, v.kind === "video" ? "vidéo" : "photo", v.caption, v.stars, (v.stars * 0.013).toFixed(2).replace(".", ",")].map(cell).join(";"));
  const body = "\uFEFF" + [head.join(";"), ...lines].join("\r\n");
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="mello-ventes-${s.fromDay}_${s.toDay}.csv"`,
      "cache-control": "no-store",
    },
  });
}
