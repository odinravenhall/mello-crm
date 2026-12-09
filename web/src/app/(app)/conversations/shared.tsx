"use client";

export type Can = { media: boolean; ppv: boolean; del: boolean; assign: boolean; notes: boolean; scripts?: boolean; voice?: boolean };
export type Sheet = Partial<Record<"firstName" | "age" | "city" | "story" | "likes" | "never" | "tone" | "notes", string>>;
export type Model = { id: number; name: string; has_avatar: boolean; status: string; todo: number; sheet: Sheet; stats_at: string | null; oc_linked?: boolean; has_voice?: boolean };
export type Conv = {
  alertWord?: string | null;
  ocAi?: boolean | null;
  ocSpentUsd?: number | null;
  src?: { name: string; kind: string; source: string | null; channel: string | null; at: string | null } | null;
  accountId: number;
  userId: string;
  name: string;
  realName?: string;
  alias?: string | null;
  sheet?: Partial<Record<"job" | "payday" | "salary" | "firstName" | "age" | "city" | "hobbies" | "sport", string>>;
  pinned?: boolean;
  archived?: boolean;
  markedUnread?: boolean;
  online?: boolean;
  isNew?: boolean;
  username: string | null;
  phone: string | null;
  premium: boolean;
  lastAt: string | null;
  lastText: string | null;
  lastOut: boolean;
  unread: number;
  waitingSince: string | null;
  spent: number;
  ppvPaid: number;
  tier: string | null;
  notes: string | null;
  assignedTo: number | null;
  assignedName: string | null;
  since: string;
  model: string;
  busy: string[];
};
export type Msg = {
  id: string;
  out: boolean;
  text: string | null;
  kind: string | null;
  stars: number | null;
  date: string;
  sent_by_name: string | null;
  deleted: boolean;
  ppv_id: number | null;
  paid_at: string | null;
  ppv_kind: string | null;
  seen: boolean;
  /** Lien de pourboire envoyé dans ce message (« page » = page de pourboire en dollars). */
  tip_kind?: "link" | "page" | null;
  tip_usd?: number | null;
  tip_stars?: number | null;
  tip_paid_at?: string | null;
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

export function ago(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "maintenant";
  if (s < 3600) return Math.floor(s / 60) + " min";
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (s < 6 * 86400) return d.toLocaleDateString("fr-FR", { weekday: "short" });
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function waitLabel(since: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60000));
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " h";
  return Math.floor(h / 24) + " j";
}

// Avatars des fans : cases carrées aux coins à peine arrondis, teintes sourdes de la DA « Signal ».
const PALETTE = ["#2e4a3a", "#3a3a52", "#4a3a2e", "#2e3e4a", "#47304a", "#3d4a2e", "#4a2e36", "#2e4a47"];
export function Avatar({ name, src, size }: { name: string; src: string | null; size: number }) {
  const r = Math.round(size * 0.22);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className="shrink-0 object-cover" style={{ width: size, height: size, borderRadius: r }} />;
  }
  const h = [...(name || "?")].reduce((s, c) => s + c.charCodeAt(0), 0);
  return (
    <span className="grid shrink-0 place-items-center font-bold" style={{ width: size, height: size, borderRadius: r, fontSize: size * 0.4, color: "#eaf2ec", background: PALETTE[h % PALETTE.length] }}>
      {(name || "?").replace(/^@/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}
