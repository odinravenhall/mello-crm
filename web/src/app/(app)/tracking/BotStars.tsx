"use client";

import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { Bars } from "@/ui/stats";
import { nf, usd } from "@/ui/fmt";

export type WalletMove = { acc: number; kind: "in" | "out" | "refund" | "other"; id: string; stars: number; date: number; user?: number | null; userName?: string | null; chatter?: string | null };

const RANGES = [{ n: 14, l: "14 jours" }, { n: 30, l: "30 jours" }, { n: 90, l: "90 jours" }] as const;

// « Toutes les étoiles des bots » : ce que les bots PPV ont vraiment encaissé (relevé Telegram, IA et ventes hors Mello comprises),
// jour par jour, remboursements déduits ; plus les dernières ventes.
export function BotStars({ moves, models, tz, acc }: { moves: WalletMove[]; models: { id: number; name: string }[]; tz: string; acc: number | null }) {
  const [n, setN] = useState<number>(14);
  const mine = useMemo(() => moves.filter((m) => !acc || m.acc === acc), [moves, acc]);
  const dayOf = (t: number) => new Date(t * 1000).toLocaleDateString("sv-SE", { timeZone: tz });
  const points = useMemo(() => {
    const by = new Map<string, { stars: number; sales: number }>();
    for (const m of mine) {
      if (m.kind !== "in" && m.kind !== "refund") continue;
      const d = dayOf(m.date), o = by.get(d) || { stars: 0, sales: 0 };
      if (m.kind === "in") { o.stars += m.stars; o.sales += 1; } else o.stars -= m.stars;
      by.set(d, o);
    }
    const out: { t: string; stars: number; sales: number }[] = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = dayOf(Date.now() / 1000 - i * 86400);
      const o = by.get(d) || { stars: 0, sales: 0 };
      out.push({ t: d + "T00:00", stars: Math.max(0, o.stars), sales: o.sales });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, n, tz]);
  const total = points.reduce((a, p) => a + p.stars, 0);
  const last = mine.filter((m) => m.kind === "in").slice(0, 6);
  const name = (id: number) => models.find((m) => m.id === id)?.name || "?";
  const at = (t: number) => new Date(t * 1000).toLocaleString("fr-FR", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <section className="sg-card">
        <div className="sg-card-head">
          <div>
            <p className="sg-card-title">Toutes les étoiles des bots</p>
            <p className="sg-card-sub">Relevé Telegram des bots PPV, IA et ventes hors Mello comprises · net, remboursements déduits · {nf(total)} ⭐ {usd(total)}</p>
          </div>
          <select className="sq-field" style={{ width: 120, height: 32, fontSize: 12.5 }} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {RANGES.map((r) => <option key={r.n} value={r.n}>{r.l}</option>)}
          </select>
        </div>
        <Bars points={points} unit="day" />
      </section>
      <section className="sg-card">
        <div className="sg-card-head"><div><p className="sg-card-title">Dernières ventes des bots</p><p className="sg-card-sub">Avec ou sans lien</p></div></div>
        <div className="flex flex-col gap-2.5">
          {last.length ? last.map((m) => (
            <div key={m.acc + ":" + m.id} className="flex items-center gap-3 text-[13px]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: "rgb(245 166 35 / 0.14)", color: "#F5A623" }}><Star className="size-4" fill="currentColor" /></span>
              <span className="min-w-0 flex-1"><b className="block truncate" style={{ color: "var(--sg-hi)" }}>{m.userName || (m.user ? `Fan ${m.user}` : "Fan")}</b>
                <span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{name(m.acc)} · {at(m.date)}{m.chatter ? ` · ${m.chatter}` : ""}</span></span>
              <span className="text-right"><b className="block tabular-nums" style={{ color: "var(--sg-good)" }}>+{nf(m.stars)} ⭐</b>
                <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{usd(m.stars)}</span></span>
            </div>
          )) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente relevée sur les bots.</p>}
        </div>
      </section>
    </div>
  );
}
