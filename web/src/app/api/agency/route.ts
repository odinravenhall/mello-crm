import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, setSetting, sql } from "@/lib/db";
import { getAgency, getKeywords, validTz } from "@/lib/agency";
import { tg } from "@/lib/tg";

export const dynamic = "force-dynamic";

const WEBHOOK = /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;

function words(v: unknown) {
  if (!Array.isArray(v)) return [];
  const out = new Set<string>();
  for (const w of v) {
    const s = String(w ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (s) out.add(s.toLowerCase());
  }
  return [...out].slice(0, 300);
}

// Gestion → Agence (droit « Réglages de l'agence ») et Mots-clés (droit « Mots-clés »).
export async function POST(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(process.env.PUBLIC_URL || req.url).origin) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const need = b.action === "agency" || b.action === "unpause" ? "admin.agency" : "admin.keywords";
  if (!me.rights.includes(need)) return NextResponse.json({ error: "Pas le droit" }, { status: 403 });
  await ready();

  if (b.action === "agency") {
    const cur = await getAgency();
    const v = (b.value ?? {}) as { name?: unknown; tz?: unknown; pace?: Record<string, unknown>; watermark?: Record<string, unknown> };
    const pace = v.pace ?? {};
    const wm = v.watermark ?? {};
    const name = typeof v.name === "string" ? v.name.trim().replace(/\s+/g, " ").slice(0, 40) : "";
    const next = {
      name: name || cur.name,
      tz: typeof v.tz === "string" && validTz(v.tz) ? v.tz : cur.tz,
      pace: {
        enabled: typeof pace.enabled === "boolean" ? pace.enabled : cur.pace.enabled,
        perMin: Math.min(60, Math.max(1, Math.round(Number(pace.perMin ?? cur.pace.perMin)) || 8)),
        mode: pace.mode === "alert" ? "alert" : pace.mode === "pause" ? "pause" : cur.pace.mode,
      },
      watermark: {
        enabled: typeof wm.enabled === "boolean" ? wm.enabled : cur.watermark.enabled,
        style: wm.style === "tile" ? "tile" : wm.style === "corner" ? "corner" : cur.watermark.style,
      },
    };
    await setSetting("agency", next);
    await tg("/rules/reload", { method: "POST" }).catch(() => null);
    return NextResponse.json({ ok: true, value: next });
  }

  if (b.action === "unpause") {
    const r = await tg("/rules/unpause", { method: "POST", body: { id: Number(b.id) } });
    return NextResponse.json(r.data, { status: r.status });
  }

  if (b.action === "keywords") {
    const cur = await getKeywords();
    const v = (b.value ?? {}) as Record<string, unknown>;
    const webhook = typeof v.webhook === "string" ? v.webhook.trim() : cur.webhook;
    if (webhook && !WEBHOOK.test(webhook)) return NextResponse.json({ error: "Ce n’est pas un lien de webhook Discord (https://discord.com/api/webhooks/…)." }, { status: 400 });
    const next = {
      forbidden: "forbidden" in v ? words(v.forbidden) : cur.forbidden,
      alerts: "alerts" in v ? words(v.alerts) : cur.alerts,
      webhook,
    };
    await setSetting("keywords", next);
    await tg("/rules/reload", { method: "POST" }).catch(() => null);
    return NextResponse.json({ ok: true, value: next });
  }

  if (b.action === "test-hook") {
    const url = typeof b.url === "string" ? b.url.trim() : "";
    if (!WEBHOOK.test(url)) return NextResponse.json({ error: "Ce n’est pas un lien de webhook Discord." }, { status: 400 });
    const r = await tg("/rules/test-hook", { method: "POST", body: { url } });
    return NextResponse.json(r.data, { status: r.status });
  }

  if (b.action === "seen") {
    await sql`update tg_alerts set seen = true where not seen`;
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
