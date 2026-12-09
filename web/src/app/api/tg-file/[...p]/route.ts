import { getMe, seesModel } from "@/lib/auth";
import { tgRaw } from "@/lib/tg";

export const dynamic = "force-dynamic";

// Fichiers venant du service Telegram : photo d'un compte (avatar/:id) ou média d'un message (chat/:acc/:fan/media/:msg).
export async function GET(req: Request, { params }: { params: Promise<{ p: string[] }> }) {
  const me = await getMe();
  if (!me) return new Response(null, { status: 401 });
  const p = (await params).p;
  const ok =
    (p.length === 2 && p[0] === "avatar" && /^\d+$/.test(p[1])) ||
    (p.length === 5 && p[0] === "chat" && p[3] === "media" && [p[1], p[2], p[4]].every((x) => /^\d+$/.test(x)) && me.rights.includes("chat.view")) ||
    // Médias : vignette ou fichier d'un élément du coffre.
    (p.length === 4 && p[0] === "vault" && /^\d+$/.test(p[1]) && /^\d+$/.test(p[2]) && (p[3] === "thumb" || p[3] === "file") &&
      ["content.vault", "chat.media", "chat.ppv", "fans.mass", "planning.view"].some((r) => me.rights.includes(r as never))) ||
    // GIF (tendances ou enregistrés) : vignette.
    (p.length === 3 && p[0] === "gif" && /^\d+$/.test(p[1]) && /^[0-9a-f]{16}$/.test(p[2]) && me.rights.includes("chat.media")) ||
    // Audio IA : un vocal généré.
    (p.length === 4 && p[0] === "voice" && /^\d+$/.test(p[1]) && p[2] === "clip" && /^\d+$/.test(p[3]) && (me.rights.includes("chat.voice") || me.rights.includes("content.voices")));
  if (!ok || !seesModel(me, Number(p[1]))) return new Response(null, { status: 404 });
  const range = req.headers.get("range");
  const r = await tgRaw("/" + p.join("/"), { headers: range ? { range } : {} }).catch(() => null);
  if (!r?.ok || !r.body) return new Response(null, { status: 404 });
  const h: Record<string, string> = { "content-type": r.headers.get("content-type") || "application/octet-stream", "cache-control": "private, max-age=86400" };
  for (const k of ["content-length", "content-range", "accept-ranges"]) { const v = r.headers.get(k); if (v) h[k] = v; }
  return new Response(r.body, { status: r.status, headers: h });
}
