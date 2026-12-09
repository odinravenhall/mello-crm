import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { ready, sql } from "./db";

// Clés API de Mello : « mello_ » + 32 octets ; on ne garde que l'empreinte (sha256) et les 10 premiers caractères pour les reconnaître.
export type ApiKey = { id: number; name: string; scope: "read" | "write"; models: number[] | null };

export function newKey() {
  const key = "mello_" + randomBytes(32).toString("base64url");
  return { key, prefix: key.slice(0, 12), hash: createHash("sha256").update(key).digest("hex") };
}

/** La clé de la requête (en-tête Authorization: Bearer …), ou une réponse d'erreur prête à renvoyer. */
export async function apiAuth(req: Request, need: "read" | "write" = "read"): Promise<ApiKey | NextResponse> {
  const raw = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!raw.startsWith("mello_")) return NextResponse.json({ error: "Clé API manquante (en-tête Authorization: Bearer mello_…)" }, { status: 401 });
  await ready();
  const [k] = await sql<ApiKey[]>`update api_keys set last_used_at = now() where hash = ${createHash("sha256").update(raw).digest("hex")} and revoked_at is null
    returning id, name, scope, models`;
  if (!k) return NextResponse.json({ error: "Clé API inconnue ou révoquée" }, { status: 401 });
  if (need === "write" && k.scope !== "write") return NextResponse.json({ error: "Cette clé est en lecture seule" }, { status: 403 });
  return k;
}

export const keyModels = (k: ApiKey) => (k.models && k.models.length ? k.models : null);
export const keySees = (k: ApiKey, acc: number) => !keyModels(k) || k.models!.includes(acc);

/** Période ?from=AAAA-MM-JJ&to=AAAA-MM-JJ (30 derniers jours par défaut, 366 jours au plus). */
export function period(u: URL) {
  const to = u.searchParams.get("to") ? new Date(u.searchParams.get("to") + "T23:59:59.999Z") : new Date();
  const from = u.searchParams.get("from") ? new Date(u.searchParams.get("from") + "T00:00:00Z") : new Date(to.getTime() - 30 * 86400e3);
  if (Number.isNaN(+from) || Number.isNaN(+to) || to < from) return null;
  if (to.getTime() - from.getTime() > 366 * 86400e3) return null;
  return { from, to };
}
