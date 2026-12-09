import { NextResponse, type NextRequest } from "next/server";
import { getMe, seesModel } from "@/lib/auth";
import { tgRaw } from "@/lib/tg";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Envoi d'un fichier dans une conversation : chat/:acc/:fan/file (média gratuit) ou chat/:acc/:fan/ppv (média payant en étoiles).
// Le fichier passe tel quel, en flux, jusqu'au service Telegram.
export async function POST(req: NextRequest, { params }: { params: Promise<{ p: string[] }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  const p = (await params).p;
  const isChat = p.length === 4 && p[0] === "chat" && /^\d+$/.test(p[1]) && /^\d+$/.test(p[2]) && (p[3] === "file" || p[3] === "ppv");
  const isVault = p.length === 3 && p[0] === "vault" && /^\d+$/.test(p[1]) && p[2] === "upload"; // Médias : ajout au coffre
  const isSample = p.length === 3 && p[0] === "voice" && /^\d+$/.test(p[1]) && p[2] === "sample"; // Audio IA : extrait de voix à cloner
  if (!isChat && !isVault && !isSample) return NextResponse.json({ error: "introuvable" }, { status: 404 });
  const need = isSample ? "content.voices" : isVault ? "content.vault.edit" : p[3] === "ppv" ? "chat.ppv" : "chat.media";
  if (!me.rights.includes(need) || !seesModel(me, Number(p[1]))) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  try {
    const r = await tgRaw("/" + p.join("/") + (req.nextUrl.search || ""), {
      method: "POST",
      body: req.body,
      headers: { "content-type": "application/octet-stream" },
      me,
      timeout: 280_000,
    });
    const j = await r.json().catch(() => ({ error: "Réponse illisible" }));
    return NextResponse.json(j, { status: r.status });
  } catch {
    return NextResponse.json({ error: "Le service Telegram ne répond pas." }, { status: 502 });
  }
}
