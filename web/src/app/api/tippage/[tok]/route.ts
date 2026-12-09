import { NextResponse, type NextRequest } from "next/server";
import { tg } from "@/lib/tg";

export const dynamic = "force-dynamic";

// Page publique de pourboire (/p) : ce que le fan a le droit de voir, seulement par le jeton du lien.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ tok: string }> }) {
  const tok = (await params).tok;
  if (!/^[\w-]{10,40}$/.test(tok)) return NextResponse.json({ error: "Ce lien n’existe plus" }, { status: 404 });
  const { status, data } = await tg(`/tippage/${tok}`);
  return NextResponse.json(data, { status });
}
