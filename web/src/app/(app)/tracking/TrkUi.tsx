"use client";

// Pièces communes des écrans Tracking (étape 7) : fenêtre 7/30/90 j, création de lien, tableau des liens,
// tableau des canaux, demandes d'abonnement, suivi des canaux d'une modèle.
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Clock, Filter, Send, ChevronDown, ChevronRight, Copy, Link2, Loader2, MessageCircle, MoreHorizontal, Pause, Play, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { Modal } from "../comptes/Tiles";

export async function trk(path: string, body: Record<string, unknown> = {}) {
  const r = await fetch("/api/tg/trk/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j;
}
const nf = (n: number) => n.toLocaleString("fr-FR");
export const starsUsd = (s: number) => (s ? `${nf(s)} ⭐` : "—");
const dt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function useQuery() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v ? q.set(k, v) : q.delete(k));
    router.push(`${path}${q.size ? "?" + q : ""}`);
  };
}

/** Fenêtre de calcul des liens : 7, 30 ou 90 jours. */
export function WindowSeg({ days }: { days: number }) {
  const go = useQuery();
  return (
    <div className="sq-segbar">
      <span className="grid place-items-center px-1.5" style={{ color: "var(--sg-dim)" }}><Clock className="size-3.5" /></span>
      {[1, 7, 30, 90].map((d) => <button key={d} className="sq-seg" data-on={days === d} onClick={() => go({ j: d === 30 ? null : String(d) })}>{d === 1 ? "Aujourd’hui" : `${d} j`}</button>)}
    </div>
  );
}

/** Copier un texte, avec un petit « copié ». */
export function CopyBtn({ text, label }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button className={label ? "sq-tool" : "sg-icon-btn"} title="Copier le lien" onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1400); }}>
      {ok ? <Check className="size-4" style={{ color: "var(--sg-good)" }} /> : <Copy className="size-4" />}{label ? (ok ? "Copié" : label) : null}
    </button>
  );
}

/** Arrivées et départs par jour : deux séries, légende au-dessus, infobulle au survol. */
export function DayBars({ days, height = 120 }: { days: { d: string; joins: number; leaves: number; requests?: number }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => Math.max(d.joins, d.leaves)));
  const lab = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  return (
    <div>
      <div className="mb-2 flex items-center gap-3 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
        <span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full" style={{ background: "var(--sg-acc)" }} />Arrivées</span>
        <span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full" style={{ background: "var(--sg-warn)" }} />Départs</span>
      </div>
      <div className="relative flex items-end gap-[3px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => (
          <div key={d.d} className="flex h-full flex-1 items-end justify-center gap-[2px]" onMouseEnter={() => setHover(i)}>
            <div className="w-full max-w-[10px] rounded-t-[3px]" style={{ height: `${(d.joins / max) * 100}%`, minHeight: d.joins ? 2 : 0, background: "var(--sg-acc)", opacity: hover === null || hover === i ? 1 : 0.45 }} />
            <div className="w-full max-w-[10px] rounded-t-[3px]" style={{ height: `${(d.leaves / max) * 100}%`, minHeight: d.leaves ? 2 : 0, background: "var(--sg-warn)", opacity: hover === null || hover === i ? 1 : 0.45 }} />
          </div>
        ))}
        {hover !== null ? (
          <div className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[5px] px-2.5 py-1.5 text-[11.5px]"
            style={{ left: `${((hover + 0.5) / days.length) * 100}%`, background: "var(--sg-s3)", border: "1px solid var(--sg-line2)", color: "var(--sg-text)" }}>
            <b>{lab(days[hover].d)}</b> · {days[hover].joins} arrivée{days[hover].joins > 1 ? "s" : ""} · {days[hover].leaves} départ{days[hover].leaves > 1 ? "s" : ""}
            {days[hover].requests ? ` · ${days[hover].requests} demande${days[hover].requests! > 1 ? "s" : ""}` : ""}
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px]" style={{ color: "var(--sg-dim)" }}>
        <span>{lab(days[0]?.d || "")}</span><span>{lab(days[days.length - 1]?.d || "")}</span>
      </div>
    </div>
  );
}

// ---------- Création d'un lien ----------
const SOURCES: [string, string, string][] = [["tiktok", "TikTok", "#f43f5e"], ["threads", "Threads", "#9ca3af"], ["twitter", "Twitter", "#3b82f6"], ["instagram", "Instagram", "#a855f7"], ["telegram", "Telegram", "#8b5cf6"]];
type Ch = { id: number; title: string; model: string };
type Md = { id: number; name: string; username: string | null };

export function CreateLink({ channels, models, base }: { channels: Ch[]; models: Md[]; base: string }) {
  const sp = useSearchParams();
  const [menu, setMenu] = useState(sp.get("new") === "1");
  const [kind, setKind] = useState<"channel" | "dm" | null>(null);
  return (
    <div className="relative">
      <button className="sq-btn" onClick={() => setMenu((v) => !v)}><Plus className="size-4" /> Créer un lien <ChevronDown className="size-4" /></button>
      {menu ? (
        <div className="absolute right-0 z-30 mt-2 w-[290px] rounded-[8px] p-1.5" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line2)", boxShadow: "0 20px 50px -20px rgb(0 0 0 / 0.8)" }}>
          {([["channel", Link2, "Vers un canal", "Le fan rejoint ton canal Telegram par ce lien."], ["dm", MessageCircle, "Vers le DM", "Le fan arrive dans la conversation avec un message déjà écrit."]] as const).map(([k, I, t, d]) => (
            <button key={k} className="flex w-full items-start gap-3 rounded-[6px] p-2.5 text-left hover:bg-[var(--sg-s3)]" onClick={() => { setMenu(false); setKind(k); }}>
              <span className="sq-ico size-8"><I className="size-4" /></span>
              <span><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{t}</b><span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{d}</span></span>
            </button>
          ))}
        </div>
      ) : null}
      {kind ? <LinkForm kind={kind} channels={channels} models={models} base={base} onClose={() => setKind(null)} /> : null}
    </div>
  );
}

function LinkForm({ kind, channels, models, base, onClose }: { kind: "channel" | "dm"; channels: Ch[]; models: Md[]; base: string; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ channel: channels[0]?.id ?? 0, acc: models[0]?.id ?? 0, name: "", source: "", color: "#8b5cf6", custom: "", publisher: "", message: "", request: true, expire: "0", limit: "" });
  const [opts, setOpts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function go() {
    setBusy(true); setErr(null);
    try {
      const source = f.source === "custom" ? f.custom.trim() : f.source;
      if (kind === "channel") {
        const r = await trk("link/channel", { channel: f.channel, name: f.name, source, color: f.color, publisher: f.publisher, request: f.request, expire_days: Number(f.expire), limit: Number(f.limit) || null });
        setMade(r.url);
      } else {
        const r = await trk("link/dm", { acc: f.acc, name: f.name, message: f.message, source, color: f.color });
        setMade(`${base}/t/${r.code}`);
      }
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  if (made) return (
    <Modal title="Lien créé" onClose={onClose}>
      <p className="mt-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>Partage ce lien à la place de celui de ton canal : chaque arrivée, puis chaque vente, sera comptée pour cette campagne.</p>
      <div className="mt-3 flex items-center gap-2 rounded-[5px] p-3" style={{ background: "var(--sg-bg)", border: "1px solid var(--sg-line2)" }}>
        <code className="min-w-0 flex-1 break-all text-[13px]" style={{ color: "var(--sg-acc)" }}>{made}</code><CopyBtn text={made} />
      </div>
      <div className="mt-5 flex justify-end"><button className="sq-btn" onClick={onClose}>Terminé</button></div>
    </Modal>
  );
  const usable = kind === "channel" ? channels.length > 0 : models.length > 0;
  return (
    <Modal title={kind === "channel" ? "Nouveau lien" : "Nouveau lien vers le DM"} onClose={onClose}>
      <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>
        {kind === "channel" ? "Un lien par campagne. Tu le partages à la place du lien de ton canal : chaque personne qui arrive, puis chaque vente, est comptée pour cette campagne." : "Le lien ouvre la conversation de la modèle avec ton message déjà écrit. Le fan n’a plus qu’à appuyer sur Envoyer."}
      </p>
      {!usable ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-warn)" }}>{kind === "channel" ? "Aucun canal suivi pour l’instant : va dans Tracking → Modèles et clique « Suivre » sur un canal." : "Aucune modèle branchée."}</p> : (
        <>
          {kind === "channel" ? (
            <label className="mt-4 block"><span className="sq-label">Pour quel canal ?</span>
              <select className="sq-field" value={f.channel} onChange={(e) => set({ channel: Number(e.target.value) })}>{channels.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.model}</option>)}</select>
            </label>
          ) : null}
          <label className="mt-4 block"><span className="sq-label">Nom de la campagne</span>
            <input className="sq-field" maxLength={kind === "channel" ? 32 : 60} placeholder={kind === "channel" ? "Ex. TikTok Léa · septembre" : "Ex. TikTok Léa · bio"} value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
            <span className="mt-1 block text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Pour toi seulement : les fans ne le voient pas.</span>
          </label>
          {kind === "dm" ? (
            <>
              <label className="mt-4 block"><span className="sq-label">Vers quelle modèle ?</span>
                <select className="sq-field" value={f.acc} onChange={(e) => set({ acc: Number(e.target.value) })}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.username ? " · @" + m.username : ""}</option>)}</select>
              </label>
              <label className="mt-4 block"><span className="mb-1.5 flex justify-between text-[12px] font-semibold" style={{ color: "var(--sg-mute)" }}><span>Message déjà écrit</span><span>{f.message.length}/180</span></span>
                <textarea className="sq-field h-auto py-2" rows={3} maxLength={180} placeholder="Ex. Coucou, je viens de ton TikTok 😊" value={f.message} onChange={(e) => set({ message: e.target.value })} />
                <span className="mt-1 block text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Un message différent par lien sur une même modèle. Un fan qui le modifie avant d’envoyer n’est pas compté.</span>
              </label>
            </>
          ) : null}
          <p className="sq-label mt-4">Où tu le publies</p>
          <div className="flex flex-wrap gap-1.5">
            {SOURCES.map(([k, l, c]) => (
              <button key={k} className="sq-chip" data-on={f.source === k} onClick={() => set({ source: f.source === k ? "" : k, color: c })}><i className="inline-block size-2 rounded-full" style={{ background: c }} />{l}</button>
            ))}
            <button className="sq-chip" data-on={f.source === "custom"} onClick={() => set({ source: f.source === "custom" ? "" : "custom" })}>Autre…</button>
          </div>
          {f.source === "custom" ? (
            <div className="mt-2 flex gap-2">
              <input type="color" className="h-[38px] w-11 shrink-0 cursor-pointer rounded-[4px] border-0 bg-transparent" value={f.color} onChange={(e) => set({ color: e.target.value })} aria-label="Couleur" />
              <input className="sq-field" placeholder="Ex. Reddit" maxLength={30} value={f.custom} onChange={(e) => set({ custom: e.target.value })} />
            </div>
          ) : null}
          {kind === "channel" ? (
            <div className="mt-4 rounded-[6px]" style={{ border: "1px solid var(--sg-line2)" }}>
              <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={() => setOpts((v) => !v)}>
                <b className="text-[13px]" style={{ color: "var(--sg-hi)" }}>Options</b><span className="flex-1 text-[12px]" style={{ color: "var(--sg-mute)" }}>validation des arrivées</span>
                <ChevronDown className="size-4" style={{ transform: opts ? "rotate(180deg)" : undefined }} />
              </button>
              {opts ? (
                <div className="flex flex-col gap-3 border-t px-3 py-3" style={{ borderColor: "var(--sg-line2)" }}>
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input type="checkbox" className="mt-1" checked={f.request} onChange={(e) => set({ request: e.target.checked })} />
                    <span><b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>Valider chaque arrivée</b>
                      <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>La personne demande à rejoindre, puis elle est acceptée (automatiquement ou par toi). Recommandé : c’est ce qui permet de savoir exactement qui arrive par ce lien.</span></span>
                  </label>
                  <label className="block"><span className="sq-label">Compte qui publie (facultatif)</span>
                    <input className="sq-field" placeholder="@compte" value={f.publisher} onChange={(e) => set({ publisher: e.target.value })} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block"><span className="sq-label">Expiration</span>
                      <select className="sq-field" value={f.expire} onChange={(e) => set({ expire: e.target.value })}>
                        {[["0", "Jamais"], ["1", "1 jour"], ["7", "7 jours"], ["30", "30 jours"], ["90", "90 jours"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </label>
                    <label className="block"><span className="sq-label">Nombre max. d’arrivées</span>
                      <input className="sq-field" type="number" min={1} disabled={f.request} placeholder="—" value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
                      {f.request ? <span className="mt-1 block text-[11px]" style={{ color: "var(--sg-dim)" }}>Impossible avec la validation des arrivées (règle Telegram).</span> : null}
                    </label>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        <button className="sq-btn" data-kind="ghost" onClick={onClose}>Annuler</button>
        <button className="sq-btn" disabled={busy || !usable || !f.name.trim() || (kind === "dm" && !f.message.trim())} onClick={go}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Créer le lien</button>
      </div>
    </Modal>
  );
}

// ---------- Tableau des liens ----------
export type LinkView = {
  id: number; kind: "channel" | "dm"; name: string; source: string | null; color: string | null; publisher: string | null; href: string; message: string | null;
  model: string; modelId: number; channelId: number | null; channel: string | null; ours: boolean; revoked: boolean; paused: boolean; usage: number; requested: number; createdAt: string; createdBy: string | null;
  clicks: number; opens: number; arrivals: number; dms: number; stars: number; sales: number;
};

const PLATFORMS: { k: string; re: RegExp; l: string; g: string; c: string }[] = [
  { k: "x", re: /(^|\b)(x|twitter)(\b|$)/i, l: "X", g: "𝕏", c: "#e7e9ea" },
  { k: "tiktok", re: /tik ?tok/i, l: "TikTok", g: "♪", c: "#25F4EE" },
  { k: "instagram", re: /insta/i, l: "Instagram", g: "◎", c: "#E1306C" },
  { k: "reddit", re: /reddit/i, l: "Reddit", g: "r/", c: "#FF4500" },
  { k: "telegram", re: /telegram/i, l: "Telegram", g: "✈", c: "#2AABEE" },
];
/** La plateforme d'un lien, devinée par sa source ou son nom (X, TikTok…). */
const platformOf = (l: LinkView) => PLATFORMS.find((p) => p.re.test(l.source || "") || p.re.test(l.name)) ?? null;

/** Petit anneau de conversion, comme Moby. */
function Ring({ pct }: { pct: number | null }) {
  const r = 14, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct ?? 0));
  return (
    <span className="relative inline-grid size-[34px] place-items-center">
      <svg viewBox="0 0 34 34" className="absolute inset-0 -rotate-90"><circle cx="17" cy="17" r={r} fill="none" stroke="var(--sg-line2)" strokeWidth="2.5" />
        {pct !== null ? <circle cx="17" cy="17" r={r} fill="none" stroke="var(--sg-acc)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} /> : null}</svg>
      <span className="text-[10px] font-semibold tabular-nums" style={{ color: "var(--sg-text)" }}>{pct === null ? "—" : pct + " %"}</span>
    </span>
  );
}

export function LinksTable({ rows, days, canEdit, models = [], channels = [] }: { rows: LinkView[]; days: number; canEdit: boolean; models?: { id: number; name: string }[]; channels?: { id: number; title: string }[] }) {
  const router = useRouter();
  const [filters, setFilters] = useState(false);
  const [fModel, setFModel] = useState(0);
  const [fChan, setFChan] = useState(0);
  const [fPlat, setFPlat] = useState("");
  const [fState, setFState] = useState("");
  const [tab, setTab] = useState<"all" | "channel" | "dm">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [open, setOpen] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const state = (l: LinkView) => (l.revoked ? "revoked" : l.paused ? "paused" : "active");
    const r = rows.filter((l) => (tab === "all" || l.kind === tab) && (!t || [l.name, l.href, l.channel, l.model, l.message, l.source].some((x) => x?.toLowerCase().includes(t)))
      && (!fModel || l.modelId === fModel) && (!fChan || l.channelId === fChan) && (!fPlat || (fPlat === "other" ? !platformOf(l) : platformOf(l)?.k === fPlat)) && (!fState || state(l) === fState));
    const arr = (l: LinkView) => (l.kind === "dm" ? l.dms : l.usage);
    if (sort === "arrivals") r.sort((a, b) => arr(b) - arr(a));
    else if (sort === "revenue") r.sort((a, b) => b.stars - a.stars);
    else if (sort === "pending") r.sort((a, b) => b.requested - a.requested);
    else if (sort === "name") r.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return r;
  }, [rows, tab, q, sort, fModel, fChan, fPlat, fState]);
  const nFilters = [fModel, fChan, fPlat, fState].filter(Boolean).length;
  async function act(fn: () => Promise<unknown>) {
    setErr(null); setMenu(null);
    try { await fn(); router.refresh(); } catch (e) { setErr((e as Error).message); }
  }
  const n = (k: "channel" | "dm") => rows.filter((l) => l.kind === k).length;
  return (
    <section className="sg-card" style={{ padding: 0 }}>
      <div className="flex flex-wrap items-center gap-2 p-4">
        <div className="sq-segbar">
          {([["all", "Tous", rows.length], ["channel", "Canal", n("channel")], ["dm", "DM", n("dm")]] as const).map(([k, l, c]) => (
            <button key={k} className="sq-seg" data-on={tab === k} onClick={() => setTab(k)}>{l} <span style={{ opacity: 0.6 }}>{c}</span></button>
          ))}
        </div>
        <span className="flex-1" />
        <label className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--sg-dim)" }} />
          <input className="sq-field" style={{ width: 230, height: 34, paddingLeft: 34, fontSize: 12.5 }} placeholder="Lien, canal, message…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="sq-field" style={{ width: 160, height: 34, fontSize: 12.5 }} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Plus récents</option><option value="arrivals">Plus d’arrivées</option><option value="revenue">Plus de revenu</option><option value="pending">Plus en attente</option><option value="name">Nom (A→Z)</option>
        </select>
        <button className="sq-tool" data-on={filters || nFilters > 0} style={filters || nFilters ? { color: "var(--sg-acc)" } : undefined} onClick={() => setFilters((v) => !v)}>
          <Filter className="size-4" /> Filtres{nFilters ? ` · ${nFilters}` : ""}
        </button>
      </div>
      {filters ? (
        <div className="mv-fade mx-4 mb-4 grid gap-3 rounded-[10px] p-3 sm:grid-cols-2 lg:grid-cols-4" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)" }}>
          {([
            ["Modèle", fModel, (v: string) => setFModel(Number(v)), [["0", "Toutes les modèles"], ...models.map((m) => [String(m.id), m.name])]],
            ["Canal", fChan, (v: string) => setFChan(Number(v)), [["0", "Tous les canaux"], ...channels.map((c) => [String(c.id), c.title])]],
            ["Plateforme", fPlat, setFPlat, [["", "Toutes les plateformes"], ...PLATFORMS.map((p) => [p.k, p.l]), ["other", "Autre"]]],
            ["Statut", fState, setFState, [["", "Tous"], ["active", "Actifs"], ["paused", "En pause"], ["revoked", "Révoqués"]]],
          ] as [string, string | number, (v: string) => void, string[][]][]).map(([label, val, set, opts]) => (
            <label key={label} className="flex flex-col gap-1.5 text-[11.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>
              {label}
              <select className="sq-field" style={{ height: 36, fontSize: 13 }} value={String(val)} onChange={(e) => set(e.target.value)}>
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          {nFilters ? <button className="sq-tool justify-self-start" onClick={() => { setFModel(0); setFChan(0); setFPlat(""); setFState(""); }}><X className="size-4" /> Effacer les filtres</button> : null}
        </div>
      ) : null}
      {err ? <p className="px-4 pb-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="grid grid-cols-[1fr_70px_80px_64px_110px_60px] items-center gap-2 border-y px-4 py-2 text-[11.5px] font-semibold" style={{ borderColor: "var(--sg-line)", color: "var(--sg-mute)" }}>
        <span>Lien</span><span className="text-right">Clics</span><span className="text-right">Arrivées</span><span className="text-center">Conv.</span><span className="text-right">Revenu · {days === 1 ? "24 h" : days + " j"}</span><span />
      </div>
      {list.length ? list.map((l) => {
        const arrivals = l.kind === "dm" ? l.dms : l.usage;
        const conv = l.kind === "dm" && l.clicks ? Math.round((l.dms / l.clicks) * 100) : null;
        return (
          <div key={l.id} className="border-b last:border-b-0" style={{ borderColor: "var(--sg-line)", opacity: l.revoked || l.paused ? 0.55 : 1 }}>
            <div className="grid cursor-pointer grid-cols-[1fr_70px_80px_64px_110px_60px] items-center gap-2 px-4 py-3" onClick={() => setOpen(open === l.id ? null : l.id)}>
              <div className="flex min-w-0 items-center gap-3">
                {(() => { const p = platformOf(l); return (
                  <span className="grid size-9 shrink-0 place-items-center rounded-[8px] text-[15px] font-bold" title={p?.l} style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line)", color: p?.c || l.color || "var(--sg-mute)" }}>
                    {p ? p.g : l.kind === "dm" ? <MessageCircle className="size-4" /> : <Link2 className="size-4" />}
                  </span>); })()}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>
                    <span className="truncate">{l.name}</span>
                    <span className="sq-tag" style={{ color: l.kind === "dm" ? "var(--sg-good)" : "var(--sg-acc-soft)" }}>{l.kind === "dm" ? "DM" : "Canal"}</span>
                    {l.requested ? <span className="sq-tag" style={{ color: "var(--sg-warn)" }}>{l.requested} en attente</span> : null}
                    {l.source ? <span className="sq-tag"><i className="inline-block size-1.5 rounded-full" style={{ background: l.color || "var(--sg-mute)" }} />{l.source}</span> : null}
                    {l.revoked ? <span className="sq-tag">révoqué</span> : l.paused ? <span className="sq-tag">en pause</span> : null}
                    {!l.ours ? <span className="sq-tag" title="Créé hors de Mello (Moby, à la main) : Mello ne le révoque jamais">repris</span> : null}
                  </p>
                  <p className="truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{l.href.replace(/^https?:\/\//, "")} · {l.kind === "dm" ? l.model : `${l.channel ?? "canal"} · ${l.model}`}</p>
                </div>
              </div>
              <span className="text-right text-[14px] font-semibold tabular-nums" style={{ color: "var(--sg-hi)" }}>{l.kind === "dm" ? nf(l.clicks) : "—"}</span>
              <span className="text-right text-[14px] font-semibold tabular-nums" style={{ color: "var(--sg-hi)" }}>{nf(arrivals)}</span>
              <span className="grid place-items-center"><Ring pct={conv} /></span>
              <span className="text-right text-[13.5px] font-semibold tabular-nums" style={{ color: l.stars ? "var(--sg-good)" : "var(--sg-dim)" }}>{starsUsd(l.stars)}</span>
              <span className="relative flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                <button className="sg-icon-btn" title="Plus" onClick={() => setMenu(menu === l.id ? null : l.id)}><MoreHorizontal className="size-4" /></button>
                <button className="sg-icon-btn" title="Afficher le détail" onClick={() => setOpen(open === l.id ? null : l.id)}><ChevronDown className="size-4" style={{ transform: open === l.id ? "rotate(180deg)" : undefined }} /></button>
                {menu === l.id ? (
                  <div className="absolute right-0 top-8 z-30 w-[190px] rounded-[8px] p-1" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line2)", boxShadow: "0 20px 50px -20px rgb(0 0 0 / 0.8)" }}>
                    <button className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--sg-s3)]" onClick={() => { navigator.clipboard.writeText(l.href); setMenu(null); }}><Copy className="size-4" /> Copier le lien</button>
                    {canEdit && l.kind === "dm" ? (
                      <button className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--sg-s3)]" onClick={() => act(() => trk(`link/${l.id}/edit`, { paused: !l.paused }))}>{l.paused ? <Play className="size-4" /> : <Pause className="size-4" />} {l.paused ? "Reprendre" : "Mettre en pause"}</button>
                    ) : null}
                    {canEdit ? (
                      <button className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--sg-s3)]" style={{ color: "var(--sg-neg)" }}
                        onClick={() => confirm(l.kind === "channel" && l.ours && !l.revoked ? `Supprimer « ${l.name} » ? Le lien sera aussi révoqué sur Telegram : plus personne ne pourra entrer par lui.` : `Retirer « ${l.name} » de Mello ?${!l.ours ? " Le lien reste valable sur Telegram." : ""}`) && act(() => trk(`link/${l.id}/remove`))}>
                        <Trash2 className="size-4" /> Supprimer
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </span>
            </div>
            {open === l.id ? (
              <div className="grid gap-3 px-4 pb-4 md:grid-cols-2">
                <div className="rounded-[6px] p-3.5" style={{ background: "var(--sg-s2)" }}>
                  <p className="text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{l.kind === "dm" ? "Ce que voit le fan" : "Le lien"}</p>
                  {l.kind === "dm" ? (
                    <>
                      <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Conversation de {l.model}, message déjà écrit</p>
                      <div className="mt-2 flex items-center gap-2 rounded-[999px] py-1.5 pl-3.5 pr-1.5 text-[13px]" style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line)", color: "var(--sg-text)" }}>
                        <span className="min-w-0 flex-1 truncate">{l.message || "—"}</span>
                        <span className="grid size-7 shrink-0 place-items-center rounded-full" style={{ background: "var(--sg-acc)", color: "#fff" }}><Send className="size-3.5" /></span>
                      </div>
                    </>
                  ) : (
                    <p className="mt-1.5 break-all text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{l.href}{l.publisher ? ` · publié par ${l.publisher}` : ""}</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <CopyBtn text={l.href} label="Copier le lien" />
                    {canEdit && l.kind === "dm" ? <button className="sq-tool" onClick={() => act(() => trk(`link/${l.id}/edit`, { paused: !l.paused }))}>{l.paused ? <Play className="size-4" /> : <Pause className="size-4" />}{l.paused ? "Reprendre" : "Mettre en pause"}</button> : null}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 rounded-[6px] p-3.5 text-[12px]" style={{ background: "var(--sg-s2)", color: "var(--sg-mute)" }}>
                  <p>Ventes · {days} j<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(l.sales)}</b></p>
                  <p>Revenu · {days} j<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{starsUsd(l.stars)}</b></p>
                  {l.kind === "dm" ? <p>Ouvertures<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(l.opens)}</b></p> : <p>Arrivées · {days} j<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(l.arrivals)}</b></p>}
                  <p>{l.kind === "dm" ? "DM reçus" : "Au total"}<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(arrivals)}</b></p>
                  <p>Créé le<b className="mt-0.5 block text-[14px]" style={{ color: "var(--sg-hi)" }}>{dt(l.createdAt)}</b></p>
                  <p>Par<b className="mt-0.5 block truncate text-[14px]" style={{ color: "var(--sg-hi)" }}>{l.createdBy || "—"}</b></p>
                </div>
              </div>
            ) : null}
          </div>
        );
      }) : <p className="px-4 py-10 text-center text-[13px]" style={{ color: "var(--sg-mute)" }}>{rows.length ? "Aucun lien ne correspond." : "Aucun lien pour l’instant. Suis un canal dans Tracking → Modèles : ses liens existants sont repris tout seuls."}</p>}
    </section>
  );
}

// ---------- Canaux ----------
export type ChannelView = { id: number; title: string; model: string; members: number; joins7: number; leaves7: number; pending: number; links: number; autoMin: number | null; error: string | null; syncedAt: string | null };
const AUTO: [string, string][] = [["", "Non (à la main)"], ["0", "Tout de suite"], ["5", "Après 5 min"], ["15", "Après 15 min"], ["30", "Après 30 min"], ["60", "Après 1 h"], ["180", "Après 3 h"], ["360", "Après 6 h"], ["720", "Après 12 h"], ["1440", "Après 24 h"]];

export function AutoSelect({ id, value, canEdit }: { id: number; value: number | null; canEdit: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(value === null ? "" : String(value));
  return (
    <select className="sq-field" style={{ width: 160, height: 32, fontSize: 12.5 }} disabled={!canEdit} value={v} onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        const nv = e.target.value;
        if (nv !== "" && !confirm("Mello acceptera lui-même les demandes de ce canal. Si Moby (ou un autre bot) les accepte déjà, ce n’est pas utile. Continuer ?")) return;
        setV(nv);
        await trk(`channel/${id}/auto`, { min: nv === "" ? null : Number(nv) }).catch((er) => alert((er as Error).message));
        router.refresh();
      }}>
      {AUTO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

export function ChannelsTable({ rows, canEdit }: { rows: ChannelView[]; canEdit: boolean }) {
  const go = useQuery();
  return (
    <section className="sg-card" style={{ padding: 0 }}>
      <div className="p-4"><p className="sg-card-title">Tes canaux</p><p className="sg-card-sub">Clique un canal pour voir ses arrivées et ses demandes.</p></div>
      <div className="grid grid-cols-[1fr_90px_70px_80px_60px_170px_24px] items-center gap-2 border-y px-4 py-2 text-[11.5px] font-semibold" style={{ borderColor: "var(--sg-line)", color: "var(--sg-mute)" }}>
        <span>Canal</span><span className="text-right">Abonnés</span><span className="text-right">7 jours</span><span className="text-right">En attente</span><span className="text-right">Liens</span><span>Acceptation auto</span><span />
      </div>
      {rows.length ? rows.map((c) => (
        <div key={c.id} className="grid cursor-pointer grid-cols-[1fr_90px_70px_80px_60px_170px_24px] items-center gap-2 border-b px-4 py-3 last:border-b-0 hover:bg-[var(--sg-s2)]" style={{ borderColor: "var(--sg-line)" }} onClick={() => go({ c: String(c.id) })}>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>{c.title}</p>
            <p className="truncate text-[12px]" style={{ color: c.error ? "var(--sg-neg)" : "var(--sg-mute)" }}>{c.error ? "Erreur : " + c.error : c.model}</p>
          </div>
          <span className="text-right text-[14px] font-semibold tabular-nums" style={{ color: "var(--sg-hi)" }}>{nf(c.members)}</span>
          <span className="text-right text-[13px] font-semibold tabular-nums" style={{ color: c.joins7 - c.leaves7 >= 0 ? "var(--sg-good)" : "var(--sg-warn)" }}>{c.joins7 - c.leaves7 >= 0 ? "+" : ""}{c.joins7 - c.leaves7}</span>
          <span className="text-right"><span className="sq-wait" data-tone={c.pending ? "warn" : undefined}>{c.pending}</span></span>
          <span className="text-right text-[13px] tabular-nums" style={{ color: "var(--sg-mute)" }}>{c.links}</span>
          <span onClick={(e) => e.stopPropagation()}><AutoSelect id={c.id} value={c.autoMin} canEdit={canEdit} /></span>
          <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
        </div>
      )) : <p className="px-4 py-10 text-center text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun canal suivi. Va dans Tracking → Modèles et clique « Suivre » sur un canal de la modèle.</p>}
    </section>
  );
}

export function SyncBtn({ id, label = "Synchroniser" }: { id?: number; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      {err ? <span className="text-[12px]" style={{ color: "var(--sg-neg)" }}>{err}</span> : null}
      <button className="sq-btn" data-kind="ghost" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { const r = await trk(id ? `channel/${id}/sync` : "sync-all"); if (r.errors?.length) setErr(r.errors.join(" · ")); router.refresh(); } catch (e) { setErr((e as Error).message); }
        setBusy(false);
      }}>{busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} {label}</button>
    </span>
  );
}

export function UnfollowBtn({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  return (
    <button className="sq-btn" data-kind="ghost" style={{ color: "var(--sg-neg)" }} onClick={async () => {
      if (!confirm(`Ne plus suivre « ${title} » ? Ses chiffres et ses liens disparaissent de Mello (rien n’est touché sur Telegram).`)) return;
      await trk(`channel/${id}/unfollow`).catch((e) => alert((e as Error).message));
      router.push("/tracking-canaux");
      router.refresh();
    }}><Trash2 className="size-4" /> Ne plus suivre</button>
  );
}

export type ReqView = { userId: string; name: string; username: string | null; link: string | null; at: string; status: string };
export function Requests({ channel, rows, canEdit }: { channel: number; rows: ReqView[]; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const LABEL: Record<string, [string, string]> = { pending: ["En attente", "warn"], approved: ["Acceptée", "good"], declined: ["Refusée", "bad"], gone: ["Retirée", ""] };
  return (
    <section className="sg-card">
      <div className="sg-card-head"><div><p className="sg-card-title">Dernières demandes d’abonnement</p><p className="sg-card-sub">Les plus récentes · accepte ou refuse celles en attente</p></div></div>
      {err ? <p className="mb-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {rows.length ? (
        <div className="flex flex-col">
          {rows.map((r) => (
            <div key={r.userId + r.at} className="flex flex-wrap items-center gap-3 border-t py-2.5 text-[13px] first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
              <span className="min-w-[160px] flex-1"><b style={{ color: "var(--sg-hi)" }}>{r.name}</b>{r.username ? <span className="ml-1.5 text-[12px]" style={{ color: "var(--sg-dim)" }}>@{r.username}</span> : null}</span>
              <span className="w-[160px] truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{r.link || "—"}</span>
              <span className="w-[110px] text-[12px]" style={{ color: "var(--sg-mute)" }}>{dt(r.at)}</span>
              {r.status === "pending" && canEdit ? (
                <span className="flex gap-1.5">
                  {[true, false].map((ok) => (
                    <button key={String(ok)} className="sq-tool" disabled={busy !== null} style={{ color: ok ? "var(--sg-good)" : "var(--sg-neg)" }}
                      onClick={async () => { setBusy(r.userId); setErr(null); try { await trk(`channel/${channel}/decide`, { uid: r.userId, approved: ok }); router.refresh(); } catch (e) { setErr((e as Error).message); } setBusy(null); }}>
                      {busy === r.userId ? <Loader2 className="size-4 animate-spin" /> : ok ? <Check className="size-4" /> : <X className="size-4" />}{ok ? "Accepter" : "Refuser"}
                    </button>
                  ))}
                </span>
              ) : <span className="sq-wait" data-tone={LABEL[r.status]?.[1] || undefined}>{LABEL[r.status]?.[0] || r.status}</span>}
            </div>
          ))}
        </div>
      ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune demande vue pour l’instant (Mello ne voit que celles faites par un lien « Valider chaque arrivée »).</p>}
    </section>
  );
}

// ---------- Modèles : suivre leurs canaux ----------
type Cand = { id: string; title: string; username: string | null; members: number | null; creator: boolean; followed: boolean };
export function FollowModel({ acc, name, canEdit }: { acc: number; name: string; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Cand[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function load() {
    setOpen(true); setErr(null); setList(null);
    try {
      const r = await fetch(`/api/tg/trk/candidates/${acc}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Erreur");
      setList(j.channels);
    } catch (e) { setErr((e as Error).message); setList([]); }
  }
  return (
    <>
      <button className="sq-btn" data-kind="ghost" disabled={!canEdit} onClick={load}><Plus className="size-4" /> Suivre un canal</button>
      {open ? (
        <Modal title={`Canaux de ${name}`} onClose={() => setOpen(false)}>
          <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>Les canaux que {name} administre avec le droit d’inviter. Suivre un canal reprend ses liens d’invitation existants (Moby compris) et commence à compter les arrivées. Rien n’est changé sur Telegram.</p>
          {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          <div className="mt-4 flex flex-col gap-2">
            {list === null ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Lecture des conversations…</p>
              : list.length ? list.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-[6px] px-3 py-2.5" style={{ background: "var(--sg-s2)" }}>
                  <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{c.title}</b>
                    <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{c.members != null ? nf(c.members) + " abonnés · " : ""}{c.creator ? "propriétaire" : "administratrice"}{c.username ? " · @" + c.username : ""}</span></span>
                  {c.followed ? <span className="sq-wait" data-tone="good">Suivi</span> : (
                    <button className="sq-btn" disabled={busy !== null} onClick={async () => {
                      setBusy(c.id); setErr(null);
                      try { await trk("follow", { acc, channel: c.id }); setList((l) => l?.map((x) => (x.id === c.id ? { ...x, followed: true } : x)) ?? null); router.refresh(); } catch (e) { setErr((e as Error).message); }
                      setBusy(null);
                    }}>{busy === c.id ? <Loader2 className="size-4 animate-spin" /> : null} Suivre</button>
                  )}
                </div>
              )) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun canal administré par ce compte.</p>}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function TrkLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="text-[12.5px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>{children}</Link>;
}
