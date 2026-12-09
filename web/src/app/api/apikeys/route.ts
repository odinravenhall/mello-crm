import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { getSetting, ready, setSetting, sql } from "@/lib/db";
import { newKey } from "@/lib/apikey";

export const dynamic = "force-dynamic";

type Hook = { id: string; url: string; secret: string; created_at: string };

// Gestion → API : créer / révoquer une clé, ajouter / retirer un webhook des ventes.
export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!me.rights.includes("admin.api")) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  await ready();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.action === "create") {
    const name = String(b.name || "").trim().slice(0, 60);
    if (!name) return NextResponse.json({ error: "Donne un nom à la clé (ex. Site de suivi)" }, { status: 400 });
    const scope = b.scope === "write" ? "write" : "read";
    const models = Array.isArray(b.models) ? (b.models as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    const k = newKey();
    await sql`insert into api_keys (name, prefix, hash, scope, models, created_by_name) values (${name}, ${k.prefix}, ${k.hash}, ${scope}, ${models.length ? models : null}, ${me.name})`;
    return NextResponse.json({ ok: true, key: k.key });
  }
  if (b.action === "revoke") {
    await sql`update api_keys set revoked_at = now() where id = ${Number(b.id)} and revoked_at is null`;
    return NextResponse.json({ ok: true });
  }
  const api = await getSetting<{ webhooks?: Hook[] }>("api", {});
  const hooks = api.webhooks || [];
  if (b.action === "hook-add") {
    const url = String(b.url || "").trim();
    let ok = false;
    try { const u = new URL(url); ok = u.protocol === "https:" && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname); } catch {}
    if (!ok) return NextResponse.json({ error: "Une adresse https publique, ex. https://monsite.fr/webhook" }, { status: 400 });
    if (hooks.length >= 5) return NextResponse.json({ error: "5 webhooks au plus" }, { status: 400 });
    hooks.push({ id: randomBytes(6).toString("hex"), url, secret: randomBytes(24).toString("base64url"), created_at: new Date().toISOString() });
    await setSetting("api", { ...api, webhooks: hooks });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "hook-remove") {
    await setSetting("api", { ...api, webhooks: hooks.filter((h) => h.id !== b.id) });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
