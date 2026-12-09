"use client";

import { Fragment, useState } from "react";
import { ChevronRight, Hash, Link2Off } from "lucide-react";
import { nf, usd } from "@/ui/fmt";

type Row = { id: number; name: string; channels: number; members: number; subs: number; stars: number };
type Ch = { id: number; accountId: number; title: string; members: number; subs: number; stars: number };

const per = (stars: number, subs: number) => (subs ? nf(Math.round(stars / subs)) + " ⭐" : "—");

// Valeur d'un abonné, par modèle, dépliable comme chez Moby : modèle → ses canaux suivis → « Non rattaché à un canal ».
export function ValueTable({ rows, chans }: { rows: Row[]; chans: Ch[] }) {
  const [open, setOpen] = useState<Set<number>>(() => new Set(rows.length === 1 ? [rows[0].id] : []));
  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const head = "grid grid-cols-[1fr_140px_110px_130px_90px] items-center gap-2";
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[620px]">
        <div className={head + " pb-2 text-[11.5px] font-semibold"} style={{ color: "var(--sg-mute)" }}>
          <span>Modèle</span><span className="text-right">Nouveaux abonnés</span><span className="text-right">Revenu</span><span className="text-right">Par nouvel abonné</span><span className="text-right">Sur tous</span>
        </div>
        {rows.map((r) => {
          const mine = chans.filter((c) => c.accountId === r.id);
          const viaCh = mine.reduce((a, c) => a + c.stars, 0);
          const isOpen = open.has(r.id);
          return (
            <Fragment key={r.id}>
              <button type="button" onClick={() => toggle(r.id)} className={head + " w-full border-t py-3 text-left text-[13px] transition-colors hover:bg-[rgb(var(--sg-acc-rgb)/0.05)]"} style={{ borderColor: "var(--sg-line)" }}>
                <span className="flex min-w-0 items-center gap-2">
                  <ChevronRight className="size-4 shrink-0 transition-transform" style={{ color: "var(--sg-dim)", transform: isOpen ? "rotate(90deg)" : undefined }} />
                  <b className="truncate" style={{ color: "var(--sg-hi)" }}>{r.name}</b>
                  <span className="truncate text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{r.channels ? `${r.channels} canal${r.channels > 1 ? "aux" : ""}` : "aucun canal suivi"}</span>
                </span>
                <span className="text-right tabular-nums">{r.channels ? nf(r.subs) : "—"}</span>
                <span className="text-right font-semibold tabular-nums" style={{ color: r.stars ? "var(--sg-good)" : "var(--sg-dim)" }}>{r.stars ? nf(r.stars) + " ⭐" : "—"}</span>
                <span className="text-right tabular-nums"><span className="sq-tag" style={{ color: "var(--sg-acc-soft)" }}>{per(r.stars, r.subs)}</span></span>
                <span className="text-right tabular-nums" style={{ color: "var(--sg-mute)" }}>{r.members ? (r.stars / r.members).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " ⭐" : "—"}</span>
              </button>
              {isOpen ? (
                <div className="mv-fade pb-2">
                  {mine.map((c) => (
                    <div key={c.id} className={head + " py-2 pl-7 text-[12.5px]"}>
                      <span className="flex min-w-0 items-center gap-2"><Hash className="size-3.5 shrink-0" style={{ color: "var(--sg-acc-soft)" }} /><span className="truncate" style={{ color: "var(--sg-text)" }}>{c.title}</span><span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{nf(c.members)} abonnés</span></span>
                      <span className="text-right tabular-nums">{nf(c.subs)}</span>
                      <span className="text-right tabular-nums" style={{ color: c.stars ? "var(--sg-good)" : "var(--sg-dim)" }}>{c.stars ? nf(c.stars) + " ⭐" : "—"}</span>
                      <span className="text-right tabular-nums" style={{ color: "var(--sg-mute)" }}>{per(c.stars, c.subs)}</span>
                      <span className="text-right tabular-nums" style={{ color: "var(--sg-dim)" }}>{c.members ? (c.stars / c.members).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " ⭐" : "—"}</span>
                    </div>
                  ))}
                  <div className={head + " py-2 pl-7 text-[12.5px]"}>
                    <span className="flex items-center gap-2" style={{ color: "var(--sg-mute)" }}><Link2Off className="size-3.5" /> Non rattaché à un canal</span>
                    <span className="text-right" style={{ color: "var(--sg-dim)" }}>—</span>
                    <span className="text-right tabular-nums" style={{ color: "var(--sg-mute)" }}>{r.stars - viaCh > 0 ? nf(r.stars - viaCh) + " ⭐" : "—"}</span>
                    <span className="text-right text-[11px]" style={{ color: "var(--sg-dim)" }}>{r.stars - viaCh > 0 ? usd(r.stars - viaCh) : ""}</span>
                    <span />
                  </div>
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
