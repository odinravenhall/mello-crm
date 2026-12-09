import { NextResponse, type NextRequest } from "next/server";
import { tgRaw } from "@/lib/tg";

export const dynamic = "force-dynamic";

// Photo de la modèle sur la page de pourboire.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ tok: string }> }) {
  const tok = (await params).tok;
  if (!/^[\w-]{10,40}$/.test(tok)) return new NextResponse(null, { status: 404 });
  const r = await tgRaw(`/tippage/${tok}/avatar`, {});
  if (!r.ok) return new NextResponse(null, { status: 404 });
  return new NextResponse(await r.arrayBuffer(), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
}
