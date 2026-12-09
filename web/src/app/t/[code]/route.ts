import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { tg } from "@/lib/tg";

export const dynamic = "force-dynamic";

// Lien DM du Tracking (page publique) : compte le clic, puis ouvre la conversation de la modèle avec le message déjà écrit.
// Le visiteur n'est gardé que sous forme d'empreinte (IP + navigateur + jour), pour compter les personnes différentes.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code;
  if (!/^[a-z0-9]{6,16}$/i.test(code)) return new NextResponse("Lien introuvable", { status: 404 });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash("sha256").update(`${ip}|${req.headers.get("user-agent") || ""}|${day}|${process.env.SECRET_KEY || ""}`).digest("hex").slice(0, 24);
  try {
    const { status, data } = await tg(`/trk/go/${encodeURIComponent(code)}?v=${visitor}`);
    if (status === 200 && typeof data.to === "string") return NextResponse.redirect(data.to, 302);
  } catch {}
  return new NextResponse("Lien introuvable", { status: 404 });
}
