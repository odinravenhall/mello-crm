"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, RotateCcw, Search } from "lucide-react";
import { nf, usd } from "@/ui/fmt";

export type Move = { acc: number; kind: "in" | "out" | "refund" | "other"; id: string; stars: number; date: number; user?: number | null; userName?: string | null; what?: string | null; chatter?: string | null; type?: string | null };

const KINDS = [
  { k: "all", label: "Tout" },
  { k: "in", label: "Ventes" },
  { k: "refund", label: "Remboursements" },
  { k: "out", label: "Retraits" },
] as const;

const ICON = {
  in: { I: ArrowDownLeft, c: "#10B981" },
  out: { I: ArrowUpRight, c: "#3B82F6" },
  refund: { I: RotateCcw, c: "#EF4444" },
  other: { I: ArrowUpRight, c: "#8E8E93" },
} as const;

// Les mouvements d'étoiles des bots PPV : ventes (avec la date où elles seront retirables), remboursements, retraits.
export function WalletMoves({ moves, models, holdDays, tz }: { moves: Move[]; models: { id: number; name: string }[]; holdDays: number; tz: string }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["k"]>("all");
  const [acc, setAcc] = useState(0);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const name = (id: number) => models.find((m) => m.id === id)?.name || "?";
  const now = Date.now() / 1000;
  const day = (t: number) => new Date(t * 1000).toLocaleDateString("fr-FR", { timeZone: tz, day: "numeric", month: "short" });
  const at = (t: number) => new Date(t * 1000).toLocaleString("fr-FR", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return moves.filter((m) => (kind === "all" || m.kind === kind) && (!acc || m.acc === acc)
      && (!s || [m.userName, m.what, m.chatter, String(m.user ?? "")].some((x) => x?.toLowerCase().includes(s))));
  }, [moves, kind, acc, q]);
  const shown = all ? list : list.slice(0, 12);
  const total = list.reduce((a, m) => a + (m.kind === "in" ? m.stars : 0), 0);

  return (
    <section className="sg-card">
      <div className="sg-card-head flex-wrap gap-3">
        <div>
          <p className="sg-card-title">Derniers mouvements</p>
          <p className="sg-card-sub">{list.length} mouvement{list.length > 1 ? "s" : ""}{total ? ` · ${nf(total)} ⭐ encaissées ${usd(total)}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sq-field flex h-9 items-center gap-2 px-3">
            <Search size={14} style={{ color: "var(--sg-dim)" }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Fan, contenu, chatteur…" className="w-[170px] bg-transparent text-[13px] outline-none" />
          </label>
          {models.length > 1 ? (
            <select value={acc} onChange={(e) => setAcc(Number(e.target.value))} className="sq-field h-9 px-2 text-[13px]">
              <option value={0}>Toutes les modèles</option>
              {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          ) : null}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <button key={k.k} type="button" onClick={() => setKind(k.k)} className="sq-chip" data-on={kind === k.k}>{k.label}</button>
        ))}
      </div>
      {shown.length ? (
        <ul className="flex flex-col">
          {shown.map((m) => {
            const { I, c } = ICON[m.kind];
            const free = m.date + holdDays * 86400;
            const sign = m.kind === "in" ? "+" : "−";
            return (
              <li key={m.acc + ":" + m.id + ":" + m.kind} className="mv-lift flex items-center gap-3 rounded-[12px] px-2 py-2.5" style={{ borderBottom: "1px solid var(--sg-line)" }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: c + "1f", color: c }}><I size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>
                    {m.kind === "in" ? (m.userName || (m.user ? `Fan ${m.user}` : "Fan")) : m.kind === "out" ? "Retrait vers Fragment" : m.kind === "refund" ? `Remboursé à ${m.userName || (m.user ? `fan ${m.user}` : "un fan")}` : (m.what || "Mouvement")}
                    <span className="font-normal" style={{ color: "var(--sg-mute)" }}> · {name(m.acc)}</span>
                  </p>
                  <p className="truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
                    {at(m.date)}{m.what && m.kind === "in" ? ` · ${m.what}` : ""}{m.chatter ? ` · ${m.chatter}` : ""}
                  </p>
                </div>
                {m.kind === "in" && free > now ? (
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: "rgb(245 158 11 / 0.14)", color: "#F59E0B" }} title="Telegram garde les étoiles avant qu’on puisse les retirer">
                    retirable le {day(free)}
                  </span>
                ) : null}
                <span className="shrink-0 text-right">
                  <b className="block font-mono text-[14px]" style={{ color: m.kind === "in" ? "#10B981" : "var(--sg-hi)" }}>{sign}{nf(m.stars)} ⭐</b>
                  <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{usd(m.stars)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : <p className="py-6 text-center text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun mouvement pour l’instant.</p>}
      {list.length > 12 ? (
        <button type="button" onClick={() => setAll(!all)} className="sq-btn mt-3 w-full justify-center" data-kind="ghost">{all ? "Réduire" : `Afficher tout (${list.length})`}</button>
      ) : null}
    </section>
  );
}
