"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";

export type Account = {
  id: number;
  name: string;
  phone: string | null;
  tg_id: string | null;
  username: string | null;
  first_name: string | null;
  premium: boolean;
  sent_1h?: number;
  status: "online" | "offline" | "logged_out" | "pending";
  error: string | null;
  bot_username: string | null;
  bot_name: string | null;
  bot_business: boolean;
  bc_id: string | null;
  bc_enabled: boolean;
  bc_can_reply: boolean;
  /** Mini App du bot activée dans BotFather (page de pourboire ouverte dans Telegram). */
  tip_app?: boolean;
  proxy_id: number | null;
  proxy_country: string | null;
  proxy_label: string | null;
  fans: number | null;
  unread: number | null;
  stars: number | null;
  stats_at: string | null;
  has_avatar: boolean;
  sheet: Sheet;
  oc_creator_id?: string | null;
  oc_creator_name?: string | null;
  oc_state?: OcState | null;
};
export type OcState = { at: string | null; error: string | null; fans?: number; matched?: number; ai?: boolean | null; sync?: string | null; stats?: Record<string, number> | null; statsError?: string };

export type Sheet = Partial<Record<"firstName" | "age" | "city" | "story" | "likes" | "never" | "tone" | "notes", string>>;
/** models : les modèles du membre ; null = toutes (Admin, Manager ou « Toutes » coché dans Équipe). */
export type Member = { id: number; name: string; avatar: string | null; role: string; models: number[] | null };
export type Rights = { manage: boolean; bot: boolean; rename: boolean; sheet: boolean; resync: boolean; onlychat?: boolean; ocKey?: boolean; scriptsEdit?: boolean };

export const fmt = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("fr-FR").format(n));

export type Proxy = {
  id: number;
  country: string;
  label: string;
  exit_ip: string | null;
  ok: boolean;
  error: string | null;
  tested_at: string | null;
  account_id: number | null;
  account_name: string | null;
};

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const r = await fetch("/api/tg/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j as T;
}

const REGION = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["fr"], { type: "region" }) : null;
export const countryName = (c: string | null | undefined) => {
  if (!c) return "—";
  try {
    return REGION?.of(c) ?? c;
  } catch {
    return c;
  }
};

export function Notice({ tone, children }: { tone: "bad" | "warn" | "good" | "info"; children: React.ReactNode }) {
  const c = { bad: "var(--sg-neg)", warn: "var(--sg-warn)", good: "var(--sg-good)", info: "var(--sg-acc)" }[tone];
  const Ico = tone === "good" ? CheckCircle2 : AlertTriangle;
  return (
    <div
      className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px] leading-relaxed"
      style={{ background: `color-mix(in srgb, ${c} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${c} 25%, transparent)`, color: "var(--sg-hi)" }}
    >
      <Ico className="mt-0.5 size-4 shrink-0" style={{ color: c }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Le code pays en grosses lettres, comme sur Moby (pas de drapeau emoji : Windows ne les affiche pas). */
export function CountryCode({ c, size = 11 }: { c: string; size?: number }) {
  return (
    <span className="inline-grid place-items-center rounded-md font-bold tracking-wide" style={{ fontSize: size, minWidth: size * 2.3, height: size * 1.9, color: "var(--sg-hi)", background: "rgb(var(--sg-ink) / 0.08)" }}>
      {c}
    </span>
  );
}
