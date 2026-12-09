"use client";

import { useMemo, useState } from "react";
import { Activity, Coffee } from "lucide-react";

type P = { t: string; n: number };
type Pause = { from: string; to: string; min: number };

const hm = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);

/** « Activité par minute » : messages par minute (barres), tendance lissée (courbe), pauses de 3 min ou plus (zones orangées). */
export function ActivityChart({ points, pauses, tz }: { points: P[]; pauses: Pause[]; tz: string }) {
  const [hide, setHide] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.n));
  const smooth = useMemo(() => points.map((_, i) => {
    let a = 0, c = 0;
    for (let j = Math.max(0, i - 7); j <= Math.min(n - 1, i + 7); j++) { a += points[j].n; c++; }
    return a / c;
  }), [points, n]);
  if (!n) return null;
  const W = 1000, H = 170;
  const t0 = new Date(points[0].t).getTime();
  const x = (ms: number) => (n === 1 ? W / 2 : ((ms - t0) / 60_000 / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * (H - 8);
  const bw = Math.min(10, Math.max(0.6, W / n - 0.4));
  const longest = pauses.reduce((a, p) => Math.max(a, p.min), 0);
  const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: tz });
  const ticks = Array.from({ length: Math.min(n, 9) }, (_, i) => Math.round((i / Math.max(1, Math.min(n, 9) - 1)) * (n - 1)));
  return (
    <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.25)" }}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-bold" style={{ color: "var(--sg-hi)" }}><Activity className="size-4" style={{ color: "var(--sg-acc-soft)" }} />Activité par minute</p>
          <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Messages envoyés dans le temps · pause dès 3 min sans message</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
          <span className="rounded-[8px] px-2.5 py-1.5" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}>↗ Pic {max} msg / minute</span>
          <span className="flex items-center gap-1 rounded-[8px] px-2.5 py-1.5" style={{ background: "rgb(245 158 11 / 0.14)", color: "#F59E0B" }}><Coffee className="size-3.5" />{pauses.length} pause{pauses.length > 1 ? "s" : ""}</span>
          {longest ? <span className="rounded-[8px] px-2.5 py-1.5" style={{ background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-mute)" }}>Plus longue : {hm(longest)}</span> : null}
          <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={() => setHide(!hide)}>{hide ? "Montrer les pauses" : "Masquer les pauses"}</button>
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex h-[170px] w-6 shrink-0 flex-col justify-between text-right font-mono text-[10px]" style={{ color: "var(--sg-dim)" }}>
          <span>{max}</span><span>{max > 1 ? Math.round(max / 2) : ""}</span><span>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[170px] w-full" onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))); }}>
            {!hide ? pauses.map((p) => (
              <rect key={p.from} x={x(new Date(p.from).getTime())} width={Math.max(1, x(new Date(p.to).getTime()) - x(new Date(p.from).getTime()))} y={0} height={H} fill="rgb(245 158 11 / 0.08)" />
            )) : null}
            <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--sg-line)" vectorEffect="non-scaling-stroke" />
            {points.map((p, i) => (p.n ? <rect key={i} x={x(new Date(p.t).getTime()) - bw / 2} width={bw} y={y(p.n)} height={H - y(p.n)} fill="rgb(var(--sg-acc-rgb) / 0.75)" /> : null))}
            <polyline fill="none" stroke="#10B981" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={smooth.map((v, i) => `${x(new Date(points[i].t).getTime())},${y(v)}`).join(" ")} />
            {hover !== null ? <line x1={x(new Date(points[hover].t).getTime())} x2={x(new Date(points[hover].t).getTime())} y1={0} y2={H} stroke="var(--sg-line2)" vectorEffect="non-scaling-stroke" /> : null}
          </svg>
          <div className="relative h-5">
            {ticks.map((i) => <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px]" style={{ left: `${(i / Math.max(1, n - 1)) * 100}%`, color: "var(--sg-dim)" }}>{fmt(points[i].t)}</span>)}
          </div>
          {hover !== null ? (
            <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-[8px] border px-2.5 py-1.5 text-[12px] shadow-lg"
              style={{ left: `${Math.min(88, Math.max(12, (hover / Math.max(1, n - 1)) * 100))}%`, background: "var(--sg-s2)", borderColor: "var(--sg-line2)" }}>
              <p className="font-mono text-[10.5px]" style={{ color: "var(--sg-mute)" }}>{fmt(points[hover].t)}</p>
              <p style={{ color: "var(--sg-hi)" }}><b>{points[hover].n}</b> message{points[hover].n > 1 ? "s" : ""}</p>
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-4 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
        <span className="flex items-center gap-1.5"><i className="h-[3px] w-3 rounded-full" style={{ background: "var(--sg-acc)" }} />Messages</span>
        <span className="flex items-center gap-1.5"><i className="h-[3px] w-3 rounded-full" style={{ background: "#10B981" }} />Tendance lissée</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: "rgb(245 158 11 / 0.4)" }} />Pause</span>
      </div>
    </section>
  );
}
