"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { nf } from "./fmt";

// Pièces communes des écrans de statistiques (Dashboard, Revenus, Ventes, Présence, Messages envoyés).


// Les périodes de Moby, dans son ordre.
const PERIODS: [string, string][] = [
  ["all", "Tout"],
  ["today", "Aujourd’hui"],
  ["yesterday", "Hier"],
  ["week", "Cette semaine"],
  ["month", "Ce mois-ci"],
];
const OTHER: Record<string, string> = { "7d": "7 jours", "30d": "30 jours" };

/** « mar. 8 déc. » pour une date « AAAA-MM-JJ… ». */
export function dayLabel(t: string) {
  const [y, m, d] = t.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
/** L'infobulle des graphiques, comme Moby : « mar. 8 déc. · 10 h – 11 h ». */
export function tipLabel(t: string, unit: "hour" | "day") {
  if (unit !== "hour") return dayLabel(t);
  const h = Number(t.slice(11, 13));
  return `${dayLabel(t)} · ${h} h – ${(h + 1) % 24} h`;
}

/** Une rangée de filtres au-dessus des chiffres : période, dates, modèle, chatteur. Tout passe par l'adresse (?p=&m=&c=). */
export function Filters({ period, fromDay, toDay, models, chatters, extra, lead, periods: given = PERIODS, dflt = "today" }: {
  dflt?: string;
  lead?: React.ReactNode;
  periods?: [string, string][];
  period: string;
  fromDay: string;
  toDay: string;
  models?: { id: number; name: string }[];
  chatters?: { id: number; name: string }[] | null;
  extra?: React.ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [from, setFrom] = useState(fromDay);
  const [to, setTo] = useState(toDay);
  useEffect(() => { setFrom(fromDay); setTo(toDay); }, [fromDay, toDay]);

  function go(patch: Record<string, string | null>) {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v ? q.set(k, v) : q.delete(k));
    q.delete("page");
    router.push(`${path}${q.size ? "?" + q : ""}`);
  }

  const [dates, setDates] = useState(period === "custom");
  // Une page qui part d'une autre période (ex. 7 jours) la garde en tête de liste.
  const periods = given.some(([k]) => k === dflt) || !OTHER[dflt] ? given : [[dflt, OTHER[dflt]] as [string, string], ...given];
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {lead}
      {models && models.length > 1 ? (
        <label className="sg-filter-pill">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>
          <select value={sp.get("m") || ""} onChange={(e) => go({ m: e.target.value || null })} aria-label="Modèle">
            <option value="">Toutes les modèles</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      ) : null}
      {chatters && chatters.length ? (
        <label className="sg-filter-pill">
          <select value={sp.get("c") || ""} onChange={(e) => go({ c: e.target.value || null })} aria-label="Chatteur">
            <option value="">Toute l’équipe</option>
            {chatters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      ) : null}
      <div className="sq-segbar">
        {periods.map(([k, l]) => (
          <button key={k} className="sq-seg" data-on={period === k && !dates} onClick={() => { setDates(false); go({ p: k === dflt ? null : k, from: null, to: null }); }}>{l}</button>
        ))}
        <button className="sq-seg" data-on={dates || period === "custom"} onClick={() => setDates(!dates)}>
          <svg viewBox="0 0 24 24" className="mr-1 inline size-3.5" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>Personnalisé
        </button>
      </div>
      {dates || period === "custom" ? (
        <div className="flex items-center gap-1.5">
          <input type="date" className="sq-field font-mono" style={{ width: 142, height: 34, fontSize: 12.5 }} value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="Du" />
          <span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>→</span>
          <input type="date" className="sq-field font-mono" style={{ width: 142, height: 34, fontSize: 12.5 }} value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="Au" />
          {from !== fromDay || to !== toDay ? (
            <button className="sq-btn" style={{ height: 34 }} disabled={!from || !to} onClick={() => go({ p: null, from, to })}>OK</button>
          ) : null}
        </div>
      ) : null}
      {extra}
    </div>
  );
}

/** Un chiffre clé. */
export function Kpi({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="sg-kpi rounded-[8px] border px-4 py-3.5" data-accent={accent || undefined} style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
      <p className="font-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>{label}</p>
      <p className="mt-1.5 font-mono text-[24px] font-bold leading-none tracking-tight" style={{ color: accent ? "var(--sg-acc)" : "var(--sg-hi)" }}>{value}</p>
      {sub ? <p className="mt-1.5 truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p> : null}
    </div>
  );
}

/** Gains dans le temps : une seule série (le titre de la carte la nomme), barres fines, infobulle au survol. */
export function Bars({ points, unit }: { points: { t: string; stars: number; sales: number }[]; unit: "hour" | "day" }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.stars));
  const nice = niceMax(max);
  const W = 100 / Math.max(1, points.length);
  const label = (t: string) => {
    const [d, h] = t.split("T");
    if (unit === "hour") return h.slice(0, 2) + " h";
    const [y, m, day] = d.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  };
  const every = Math.ceil(points.length / 8);
  const total = points.reduce((s, p) => s + p.stars, 0);
  return (
    <div className="relative">
      <div className="flex h-[190px] gap-2">
        {/* Axe : 0, moitié, haut, en couleur discrète */}
        <div className="flex w-10 shrink-0 flex-col justify-between pb-5 text-right font-mono text-[10px]" style={{ color: "var(--sg-dim)" }}>
          <span>{nf(nice)}</span>
          <span>{nf(nice / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 h-[170px]">
            {[0, 0.5, 1].map((f) => (
              <div key={f} className="absolute inset-x-0 border-t" style={{ top: `${f * 100}%`, borderColor: f === 1 ? "var(--sg-line2)" : "var(--sg-line)", borderStyle: f === 1 ? "solid" : "dashed" }} />
            ))}
            {points.map((p, i) => (
              <div
                key={p.t}
                className="absolute inset-y-0 flex items-end justify-center"
                style={{ left: `${i * W}%`, width: `${W}%` }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                {hover === i ? <div className="absolute inset-y-0 inset-x-px rounded-[4px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.09)" }} /> : null}
                <div
                  className="relative"
                  style={{
                    width: "calc(100% - 2px)",
                    maxWidth: 28,
                    height: p.stars ? `max(3px, ${(p.stars / nice) * 100}%)` : 0,
                    background: "var(--sg-acc)",
                    opacity: hover === null || hover === i ? 1 : 0.55,
                    borderRadius: "4px 4px 0 0",
                  }}
                />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 top-[176px] h-4">
            {points.map((p, i) => (i % every === 0 ? (
              <span key={p.t} className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px]" style={{ left: `${(i + 0.5) * W}%`, color: "var(--sg-dim)" }}>{label(p.t)}</span>
            ) : null))}
          </div>
          {hover !== null ? (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-[5px] border px-2.5 py-1.5 text-[12px] shadow-lg"
              style={{ left: `${Math.min(88, Math.max(12, (hover + 0.5) * W))}%`, top: 0, background: "var(--sg-s2)", borderColor: "var(--sg-line2)" }}
            >
              <p className="whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--sg-mute)" }}>{tipLabel(points[hover].t, unit)}</p>
              <p className="font-mono font-bold" style={{ color: "var(--sg-hi)" }}>{nf(points[hover].stars)} ⭐</p>
              <p style={{ color: "var(--sg-mute)" }}>{points[hover].sales} vente{points[hover].sales > 1 ? "s" : ""}</p>
            </div>
          ) : null}
        </div>
      </div>
      {!total ? <p className="pointer-events-none absolute inset-x-0 top-[70px] text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p> : null}
    </div>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Rafraîchit la page (données serveur) toutes les N secondes : ventes en direct. */
export function AutoRefresh({ every = 30 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}


/** Recherche dans l'adresse (?q=), validée à l'entrée. */
export function SearchBox({ placeholder, width = 220 }: { placeholder: string; width?: number }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") || "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p = new URLSearchParams(sp.toString());
        (q.trim() ? p.set("q", q.trim()) : p.delete("q"));
        p.delete("page");
        router.push(`${path}${p.size ? "?" + p : ""}`);
      }}
    >
      <label className="sg-filter-pill" style={{ width, fontWeight: 400 }}>
        <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "var(--sg-dim)" }}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
    </form>
  );
}


/** Interrupteur relié à l'adresse (?key=0 quand coupé, rien quand allumé si on=par défaut). */
export function UrlSwitch({ name, label, dflt = true }: { name: string; label: string; dflt?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const raw = sp.get(name);
  const on = raw === null ? dflt : raw === "1";
  return (
    <button
      className="sg-filter-pill"
      style={on ? { borderColor: "rgb(var(--sg-acc-rgb) / 0.5)", background: "rgb(var(--sg-acc-rgb) / 0.12)" } : undefined}
      onClick={() => {
        const q = new URLSearchParams(sp.toString());
        const next = !on;
        (next === dflt ? q.delete(name) : q.set(name, next ? "1" : "0"));
        q.delete("page");
        router.push(`${path}${q.size ? "?" + q : ""}`);
      }}
    >
      <span className="relative inline-block h-[18px] w-[30px] rounded-full transition-colors" style={{ background: on ? "var(--sg-acc)" : "rgb(var(--sg-ink) / 0.18)" }}>
        <i className="absolute top-[2px] size-[14px] rounded-full bg-white transition-all" style={{ left: on ? 14 : 2 }} />
      </span>
      {label}
    </button>
  );
}

const CARD_PERIODS: [string, string][] = [["today", "Aujourd’hui"], ["yesterday", "Hier"], ["week", "Cette semaine"], ["month", "Ce mois"]];

/** Le cadre de filtres de Moby (Ventes, Présence) : libellés au-dessus, période en boutons, « Réinitialiser ». */
export function FilterCard({ period, fromDay, toDay, models, chatters, tags, dflt, needChatter }: {
  period: string; fromDay: string; toDay: string; dflt: string;
  models?: { id: number; name: string }[]; chatters?: { id: number; name: string }[]; tags?: string[]; needChatter?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [from, setFrom] = useState(fromDay);
  const [to, setTo] = useState(toDay);
  const [dates, setDates] = useState(period === "custom");
  useEffect(() => { setFrom(fromDay); setTo(toDay); }, [fromDay, toDay]);
  function go(patch: Record<string, string | null>) {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v ? q.set(k, v) : q.delete(k));
    q.delete("page");
    router.push(`${path}${q.size ? "?" + q : ""}`);
  }
  const Lbl = ({ children, req }: { children: React.ReactNode; req?: boolean }) => (
    <p className="mb-1.5 text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>{children}{req ? <span style={{ color: "#EF4444" }}> *</span> : null}</p>
  );
  const dirty = ["c", "m", "t", "p", "from", "to"].some((k) => sp.get(k));
  return (
    <section className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      {chatters ? (
        <div>
          <Lbl req={needChatter}>CHATTEUR</Lbl>
          <label className="sg-filter-pill">
            <select value={sp.get("c") || ""} onChange={(e) => go({ c: e.target.value || null })} aria-label="Chatteur">
              <option value="">{needChatter ? "Choisir un chatteur…" : "Tous les chatteurs"}</option>
              {chatters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      {models && models.length ? (
        <div>
          <Lbl>{needChatter ? "CRÉATRICE" : "MODÈLE"}</Lbl>
          <label className="sg-filter-pill">
            <select value={sp.get("m") || ""} onChange={(e) => go({ m: e.target.value || null })} aria-label="Modèle">
              <option value="">{needChatter ? "Toutes les créatrices" : "Toutes les modèles"}</option>
              {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      {tags ? (
        <div>
          <Lbl>TAGS</Lbl>
          <label className="sg-filter-pill">
            <select value={sp.get("t") || ""} onChange={(e) => go({ t: e.target.value || null, c: null })} aria-label="Tag" disabled={!tags.length}>
              <option value="">{tags.length ? "Tous les tags" : "Aucun tag"}</option>
              {tags.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      <div>
        <Lbl>PÉRIODE</Lbl>
        <div className="flex flex-wrap items-center gap-2">
          <div className="sq-segbar">
            {CARD_PERIODS.map(([k, l]) => (
              <button key={k} className="sq-seg" data-on={period === k && !dates} onClick={() => { setDates(false); go({ p: k === dflt ? null : k, from: null, to: null }); }}>{l}</button>
            ))}
            <button className="sq-seg" data-on={dates || period === "custom"} onClick={() => setDates(!dates)}>
              <svg viewBox="0 0 24 24" className="mr-1 inline size-3.5" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>Personnalisée
            </button>
          </div>
          {dates || period === "custom" ? (
            <div className="flex items-center gap-1.5">
              <input type="date" className="sq-field font-mono" style={{ width: 142, height: 34, fontSize: 12.5 }} value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="Du" />
              <span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>→</span>
              <input type="date" className="sq-field font-mono" style={{ width: 142, height: 34, fontSize: 12.5 }} value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="Au" />
              {from !== fromDay || to !== toDay ? <button className="sq-btn" style={{ height: 34 }} disabled={!from || !to} onClick={() => go({ p: null, from, to })}>OK</button> : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="ml-auto">
        <button className="sq-btn" data-kind="ghost" disabled={!dirty} onClick={() => router.push(path)}>
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>Réinitialiser
        </button>
      </div>
    </section>
  );
}
