"use client";

import { useMemo, useState } from "react";
import { BarChart3, LineChart } from "lucide-react";
import { Bars, tipLabel } from "./stats";
import { nf } from "./fmt";

type Pt = { t: string; stars: number; sales: number };

/** Regroupe les points par jour ou par mois (les points arrivent par heure ou par jour). */
function group(points: Pt[], by: "day" | "month"): Pt[] {
  const m = new Map<string, Pt>();
  for (const p of points) {
    const k = by === "day" ? p.t.slice(0, 10) + "T00:00" : p.t.slice(0, 7) + "-01T00:00";
    const x = m.get(k) ?? { t: k, stars: 0, sales: 0 };
    x.stars += p.stars;
    x.sales += p.sales;
    m.set(k, x);
  }
  return [...m.values()];
}

/** « Évolution des gains » comme Moby : Heure / Jour / Mois, barres ou courbe. */
export function EvoChart({ points, unit, sub }: { points: Pt[]; unit: "hour" | "day"; sub: string }) {
  const [by, setBy] = useState<"hour" | "day" | "month">(unit);
  const [kind, setKind] = useState<"bars" | "line">("bars");
  const pts = useMemo(() => (by === "hour" ? points : group(points, by === "day" ? "day" : "month")), [points, by]);
  const u = by === "hour" ? "hour" : "day";
  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div>
          <p className="sg-card-title">Évolution des gains</p>
          <p className="sg-card-sub">{sub} · {by === "hour" ? "heure par heure" : by === "day" ? "jour par jour" : "mois par mois"}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="sq-segbar">
            {([["hour", "Heure"], ["day", "Jour"], ["month", "Mois"]] as const).map(([k, l]) => (
              <button key={k} className="sq-seg" data-on={by === k} disabled={k === "hour" && unit !== "hour"} onClick={() => setBy(k)}>{l}</button>
            ))}
          </div>
          <div className="sq-segbar">
            <button className="sq-seg" data-on={kind === "line"} onClick={() => setKind("line")} title="Courbe"><LineChart className="size-4" /></button>
            <button className="sq-seg" data-on={kind === "bars"} onClick={() => setKind("bars")} title="Barres"><BarChart3 className="size-4" /></button>
          </div>
        </div>
      </div>
      {kind === "bars" ? <Bars points={pts} unit={u} /> : <Lines series={[{ id: 0, name: "Gains", color: "var(--sg-acc)", points: pts }]} unit={u} />}
    </section>
  );
}

const COLORS = ["#3B82F6", "#F97316", "#10B981", "#A855F7", "#EC4899", "#EAB308", "#06B6D4", "#64748B"];

/** « Évolution des revenus » : une courbe par modèle, cliquer la légende pour masquer. */
export function ModelsChart({ series, unit }: { series: { id: number; name: string; points: Pt[] }[]; unit: "hour" | "day" }) {
  const [off, setOff] = useState<number[]>([]);
  const colored = series.map((s, i) => ({ ...s, color: COLORS[i % COLORS.length] }));
  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="sg-card-title">Évolution des revenus</p>
            <p className="sg-card-sub">Clique sur une modèle pour l’afficher ou la masquer</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {colored.map((s) => (
              <button key={s.id} className="sq-tag" style={{ opacity: off.includes(s.id) ? 0.4 : 1 }} onClick={() => setOff(off.includes(s.id) ? off.filter((x) => x !== s.id) : [...off, s.id])}>
                <i className="size-2 rounded-full" style={{ background: s.color }} />{s.name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <Lines series={colored.filter((s) => !off.includes(s.id))} unit={unit} />
    </section>
  );
}

function Lines({ series, unit }: { series: { id: number; name: string; color: string; points: Pt[] }[]; unit: "hour" | "day" }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(1, ...series.map((s) => s.points.length));
  const max = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.stars)));
  const H = 190, W = 1000;
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * (H - 12) - 2;
  const ref = series[0]?.points ?? [];
  const label = (t: string) => unit === "hour" ? t.slice(11, 13) + " h" : new Date(t.slice(0, 10) + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  const every = Math.ceil(n / 8);
  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="flex h-[190px] w-10 shrink-0 flex-col justify-between text-right font-mono text-[10px]" style={{ color: "var(--sg-dim)" }}>
          <span>{nf(max)}</span><span>{(max / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</span><span>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[190px] w-full" onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.round(((e.clientX - r.left) / r.width) * (n - 1))); }}>
            {[0, 0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--sg-line)" strokeDasharray={f ? "4 4" : undefined} vectorEffect="non-scaling-stroke" />)}
            {series.map((s) => (
              <polyline key={s.id} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
                points={s.points.map((p, i) => `${x(i)},${y(p.stars)}`).join(" ")} />
            ))}
            {hover !== null ? <rect x={x(hover) - W / Math.max(2, n) / 2} width={W / Math.max(2, n)} y={0} height={H} fill="rgb(var(--sg-acc-rgb) / 0.09)" /> : null}
            {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="var(--sg-line2)" vectorEffect="non-scaling-stroke" /> : null}
          </svg>
          <div className="relative h-5">
            {ref.map((p, i) => (i % every === 0 ? <span key={p.t} className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px]" style={{ left: `${(x(i) / W) * 100}%`, color: "var(--sg-dim)" }}>{label(p.t)}</span> : null))}
          </div>
          {hover !== null && ref[hover] ? (
            <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-[8px] border px-2.5 py-1.5 text-[12px] shadow-lg"
              style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%`, background: "var(--sg-s2)", borderColor: "var(--sg-line2)" }}>
              <p className="whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--sg-mute)" }}>{tipLabel(ref[hover].t, unit)}</p>
              {series.map((s) => <p key={s.id} className="flex items-center gap-1.5 font-mono"><i className="size-2 rounded-full" style={{ background: s.color }} /><span style={{ color: "var(--sg-mute)" }}>{s.name}</span> <b style={{ color: "var(--sg-hi)" }}>{nf(s.points[hover]?.stars ?? 0)} ⭐</b></p>)}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Petite courbe de tendance (encart « Tendance du revenu »). */
export function Trend({ points }: { points: Pt[] }) {
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.stars));
  const W = 300, H = 110;
  const pts = points.map((p, i) => `${n === 1 ? W / 2 : (i / (n - 1)) * W},${H - (p.stars / max) * (H - 10) - 4}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[120px] w-full">
      <defs><linearGradient id="trend-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--sg-acc)" stopOpacity="0.35" /><stop offset="100%" stopColor="var(--sg-acc)" stopOpacity="0" /></linearGradient></defs>
      {n > 1 ? <polygon points={`0,${H} ${pts.join(" ")} ${W},${H}`} fill="url(#trend-g)" /> : null}
      <polyline points={pts.join(" ")} fill="none" stroke="var(--sg-acc)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
