import { NextResponse } from "next/server";
import { apiAuth, keySees } from "@/lib/apikey";
import { tg } from "@/lib/tg";

export const dynamic = "force-dynamic";

// POST /api/v1/messages {model, fan, text} : envoie un texte à un fan depuis le compte de la modèle (clé « lecture + actions » seulement).
// Les mots interdits (Gestion → Mots-clés) s'appliquent comme dans le chat.
export async function POST(req: Request) {
  const k = await apiAuth(req, "write");
  if (k instanceof NextResponse) return k;
  const b = (await req.json().catch(() => ({}))) as { model?: number; fan?: string | number; text?: string };
  const model = Number(b.model), fan = String(b.fan ?? "");
  if (!model || !/^\d+$/.test(fan) || !String(b.text || "").trim()) return NextResponse.json({ error: "model, fan et text sont requis" }, { status: 400 });
  if (!keySees(k, model)) return NextResponse.json({ error: "Modèle hors de cette clé" }, { status: 403 });
  try {
    const { status, data } = await tg(`/chat/${model}/${fan}/send`, { method: "POST", body: { text: b.text }, me: { id: 0, name: "API · " + k.name } });
    return NextResponse.json(data, { status });
  } catch {
    return NextResponse.json({ error: "Le service Telegram ne répond pas." }, { status: 502 });
  }
}
