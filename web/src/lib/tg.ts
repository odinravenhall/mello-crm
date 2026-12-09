import "server-only";
import type { Me } from "./auth";

const BASE = () => process.env.TG_URL || "http://localhost:4000";

type By = Pick<Me, "id" | "name"> & { models?: number[] | null };

/** En-têtes pour le service Telegram : la clé, qui fait l'action, et les modèles qu'elle voit (x-by-models, absent = toutes). */
export function tgHeaders(me?: By | null, extra?: Record<string, string>) {
  const h: Record<string, string> = { "x-mello-key": process.env.SECRET_KEY || "", ...extra };
  if (me) {
    h["x-by-id"] = String(me.id);
    h["x-by-name"] = encodeURIComponent(me.name);
    if (me.models) h["x-by-models"] = me.models.join(",") || "none";
  }
  return h;
}

// Le service Telegram (conteneur « tg ») : seul le site lui parle, sur le réseau Docker.
export async function tg(path: string, init?: { method?: string; body?: unknown; me?: By | null }) {
  const r = await fetch(BASE() + path, {
    method: init?.method || "GET",
    headers: tgHeaders(init?.me, { "content-type": "application/json" }),
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  return { status: r.status, data: await r.json().catch(() => ({ error: "Réponse illisible du service Telegram" })) };
}

export async function tgRaw(path: string, init: { method?: string; body?: BodyInit | null; headers?: Record<string, string>; me?: By | null; timeout?: number }) {
  return fetch(BASE() + path, {
    method: init.method || "GET",
    headers: tgHeaders(init.me, init.headers),
    body: init.body,
    cache: "no-store",
    signal: AbortSignal.timeout(init.timeout ?? 60_000),
    // @ts-expect-error : requis par Node pour envoyer un corps en flux
    duplex: init.body ? "half" : undefined,
  });
}
