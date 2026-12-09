import { NextResponse, type NextRequest } from "next/server";
import { tg } from "@/lib/tg";

export const dynamic = "force-dynamic";

// Le fan a choisi son montant en dollars : le service crée le lien de paiement en étoiles de ce montant.
export async function POST(req: NextRequest, { params }: { params: Promise<{ tok: string }> }) {
  const tok = (await params).tok;
  if (!/^[\w-]{10,40}$/.test(tok)) return NextResponse.json({ error: "Ce lien n’existe plus" }, { status: 404 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { usd?: number };
  const { status, data } = await tg(`/tippage/${tok}/pay`, { method: "POST", body: { usd: Number(b.usd) } });
  return NextResponse.json(data, { status });
}
