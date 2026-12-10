import { NextResponse, type NextRequest } from "next/server";
import { getMe, seesModel } from "@/lib/auth";
import type { Right } from "@/lib/rights";
import { tg } from "@/lib/tg";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// Quel droit ouvre quel chemin du service Telegram.
function rightFor(method: string, p: string[], body?: Record<string, unknown>): Right[] | null {
  if (method === "GET" && p.length === 1 && p[0] === "accounts") return ["admin.accounts", "model.bot"];
  if (p[0] === "proxies") return ["admin.accounts"];
  if (p[0] === "chat") {
    if (method === "GET" && (p[1] === "list" || p[1] === "payments" || p.length === 3)) return ["chat.view"];
    if (method === "POST" && p[1] === "translate" && p.length === 2) return ["chat.view"];
    if (method === "POST" && p.length === 4) {
      if (p[3] === "send") return ["chat.view"];
      if (p[3] === "delete") return ["chat.delete"];
      if (p[3] === "notes") return ["fans.edit"];
      if (p[3] === "assign") return ["chat.assign"];
      if (p[3] === "flags") return "alias" in (body || {}) || "sheet" in (body || {}) ? ["fans.edit"] : ["chat.view"];
      if (p[3] === "react") return ["chat.view"];
      if (p[3] === "gif") return ["chat.media"];
      if (p[3] === "tip") return body?.stars || body?.usd ? ["chat.ppv"] : ["chat.view"];
      if (p[3] === "vault") return Number(body?.stars) > 0 ? ["chat.ppv"] : ["chat.media"];
      if (p[3] === "lists") return body?.list ? ["fans.edit"] : ["chat.view"];
      if (p[3] === "oc") return ["fans.edit"];
      if (p[3] === "voice") return ["chat.voice"];
      if (p[3] === "scripts") return body?.start || body?.run ? ["content.scripts"] : ["chat.view"];
    }
    return null;
  }
  if (p[0] === "login") return ["admin.accounts"];
  if (p[0] === "vault" && /^\d+$/.test(p[1] || "")) {
    if (method === "GET" && p.length === 2) return ["content.vault", "chat.media", "chat.ppv", "fans.mass", "planning.edit"];
    if (method === "POST" && (p[2] === "category" || ["edit", "remove"].includes(p[3] || ""))) return ["content.vault.edit"];
    return null;
  }
  if (p[0] === "gif" && method === "GET" && p.length === 2) return ["chat.media"];
  if (p[0] === "mass") return ["fans.mass"];
  if (p[0] === "calls") return ["fans.mass"];
  if (p[0] === "trk" && p[1] !== "go") return ["tracking.edit"];
  if (p[0] === "pl") return method === "GET" ? ["planning.view"] : ["planning.edit"];
  if (p[0] === "hooks") return ["admin.api"];
  if (p[0] === "oc") {
    if (p[1] === "key" || p[1] === "oauth" || p[1] === "session") return ["admin.integrations"];
    if (p[1] === "scripts" || p[1] === "import") return ["content.scripts.edit"];
    return ["model.onlychat", "admin.integrations"];
  }
  if (p[0] === "voice") {
    if (p[1] === "key") return ["admin.integrations"];
    if (p[1] === "status") return ["chat.voice", "content.voices", "admin.integrations"];
    if (["generate", "clips"].includes(p[2] || "")) return ["chat.voice", "content.voices"];
    return ["content.voices"];
  }
  if (p[0] === "scripts" && /^\d+$/.test(p[1] || "")) return method === "GET" ? ["content.scripts", "content.scripts.edit"] : ["content.scripts.edit"];
  if (p[0] === "accounts" && /^\d+$/.test(p[1] || "") && method === "POST") {
    if (p[2] === "rename") return ["admin.accounts", "admin.rename"];
    if (p[2] === "bot" || p[2] === "unbot" || p[2] === "tipapp") return ["model.bot"];
    if (["restart", "ip", "remove"].includes(p[2])) return ["admin.accounts"];
    if (p[2] === "sheet") return ["model.sheet", "admin.accounts"];
    if (p[2] === "refresh") return ["model.resync", "admin.accounts"];
  }
  return null;
}

async function handle(req: NextRequest, { params }: { params: Promise<{ p: string[] }> }) {
  const p = (await params).p;
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  }
  const body = req.method === "POST" ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : undefined;
  const need = rightFor(req.method, p, body);
  if (!need || !need.some((r) => me.rights.includes(r))) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  // Une modèle qui n'est pas attribuée à la personne (Gestion → Équipe) reste fermée, même par lien direct.
  if (["chat", "accounts", "vault", "scripts", "voice", "gif"].includes(p[0]) && /^\d+$/.test(p[1] || "") && !seesModel(me, Number(p[1]))) {
    return NextResponse.json({ error: "Cette modèle ne t’est pas attribuée" }, { status: 403 });
  }
  // Une étape de script avec un média demande aussi le droit d'envoyer ce média (gratuit ou payant).
  if (p[0] === "chat" && p[3] === "scripts" && body?.action === "send") {
    const [st] = await sql<{ vault_id: number | null; stars: number }[]>`select st.vault_id, st.stars from script_runs r
      join lateral (select vault_id, stars from script_steps where script_id = r.script_id order by position offset r.step limit 1) st on true
      where r.id = ${Number(body.run) || 0}`.catch(() => []);
    const need2 = st?.vault_id ? (st.stars > 0 ? "chat.ppv" : "chat.media") : null;
    if (need2 && !me.rights.includes(need2)) return NextResponse.json({ error: need2 === "chat.ppv" ? "Tu n’as pas le droit d’envoyer des médias payants" : "Tu n’as pas le droit d’envoyer des médias" }, { status: 403 });
  }
  try {
    const qs = req.nextUrl.search || "";
    const { status, data } = await tg("/" + p.map(encodeURIComponent).join("/") + qs, { method: req.method, body, me });
    return NextResponse.json(data, { status });
  } catch {
    return NextResponse.json({ error: "Le service Telegram ne répond pas." }, { status: 502 });
  }
}

export { handle as GET, handle as POST };
