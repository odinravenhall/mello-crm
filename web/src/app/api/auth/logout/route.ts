import { NextResponse, type NextRequest } from "next/server";
import { closeSession } from "@/lib/auth";
import { env } from "@/lib/discord";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Une requête qui écrit doit venir de Mello.
  const origin = req.headers.get("origin");
  if (origin && origin !== env().publicUrl && !origin.startsWith("http://localhost")) return new NextResponse(null, { status: 403 });
  await closeSession();
  return NextResponse.json({ ok: true });
}
