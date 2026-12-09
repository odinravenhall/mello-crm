import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { perModel, scopeOf, series } from "@/lib/stats";
import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { channels, days, links, salesWithLink, totals, trend } from "@/lib/tracking";
import { tg } from "@/lib/tg";
import { AutoRefresh, Bars, Filters } from "@/ui/stats";
import { nf, usd } from "@/ui/fmt";
import { DayBars, TrkLink } from "./TrkUi";
import { TrkKpi, vsLabel } from "./TrkKpi";
import { BotStars, type WalletMove } from "./BotStars";

export const dynamic = "force-dynamic";

// Tracking → Vue d'ensemble : d'où viennent les abonnés, et ce qu'ils rapportent.
export default async function TrackingHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("tracking.view")) redirect("/");
  const s = await scopeOf(await searchParams, me);
  const [{ cur, before }, pts, last, models, ls, chs, tr, w] = await Promise.all([totals(s), series(s), salesWithLink(s, 8), perModel(s), links(me, s.from, s.to, s.acc), channels(me, s.acc), trend(s),
    tg("/wallet", { me }).catch(() => ({ status: 502, data: {} }))]);
  const wallet = (w.status === 200 ? w.data : { moves: [], models: [] }) as { moves: WalletMove[]; models: { id: number; name: string }[] };
  const vs = vsLabel(s.key);
  const per = (x: { stars: number; subs: number }) => (x.subs ? Math.round(x.stars / x.subs) : 0);
  const top = ls.filter((l) => l.stars || l.arrivals || l.dms).sort((a, b) => b.stars - a.stars || b.arrivals - a.arrivals).slice(0, 8);
  const perCh = await Promise.all(chs.slice(0, 6).map(async (c) => ({ c, d: await days([c.id], 7, s.tz), top: ls.filter((l) => l.channelId === c.id && l.usage).sort((a, b) => b.usage - a.usage).slice(0, 5) })));
  const viaPct = cur.stars ? Math.round((cur.via / cur.stars) * 100) : 0;

  return (
    <div className="mx-auto flex w-full max-w-[1300px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <AutoRefresh every={60} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sq-eyebrow">Tracking</p>
          <h1 className="sq-h1 mt-1">Vue d’ensemble</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>D’où viennent tes abonnés, et ce qu’ils rapportent · {s.label.toLowerCase()}</p>
        </div>
        {me.rights.includes("tracking.edit") ? <Link href="/tracking-liens?new=1" className="sq-btn"><Plus className="size-4" /> Nouveau lien</Link> : null}
      </div>
      <Filters period={s.key} fromDay={s.fromDay} toDay={s.toDay} models={models.map((m) => ({ id: m.id, name: m.name }))} />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <TrkKpi label="Revenu" value={`${nf(cur.stars)} ⭐`} delta={{ cur: cur.stars, before: before.stars, label: vs }}
          split={{ a: cur.via, b: cur.stars - cur.via, la: `Via un lien ${nf(cur.via)} ⭐`, lb: `Sans lien ${nf(cur.stars - cur.via)} ⭐` }} />
        <TrkKpi label="Nouveaux abonnés" value={nf(cur.subs)} delta={{ cur: cur.subs, before: before.subs, label: vs }} spark={tr.map((x) => x.subs)} />
        <TrkKpi label="Acheteurs" value={nf(cur.buyers)} sub={cur.subs ? `${Math.round((cur.buyers / cur.subs) * 100)} % des nouveaux abonnés` : `${nf(cur.sales)} vente${cur.sales > 1 ? "s" : ""} · ${usd(cur.stars)}`} spark={tr.map((x) => x.buyers)} />
        <TrkKpi label="Revenu par abonné" value={cur.subs ? `${nf(per(cur))} ⭐` : "—"} delta={{ cur: per(cur), before: per(before), label: vs }} spark={tr.map((x) => x.stars)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <section className="sg-card">
          <div className="sg-card-head"><div><p className="sg-card-title">Revenu</p><p className="sg-card-sub">{s.unit === "hour" ? "Par heure" : "Par jour"}, en étoiles · {viaPct} % via un lien</p></div></div>
          <Bars points={pts} unit={s.unit} />
        </section>
        <section className="sg-card">
          <div className="sg-card-head"><div><p className="sg-card-title flex items-center gap-2"><span className="size-1.5 animate-pulse rounded-full" style={{ background: "var(--sg-good)" }} />Dernières ventes</p><p className="sg-card-sub">En direct · {usd(cur.stars)} sur la période</p></div></div>
          <div className="flex flex-col gap-2.5">
            {last.length ? last.map((v) => (
              <div key={v.id} className="flex items-center gap-3 text-[13px]">
                <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: "rgb(245 166 35 / 0.14)", color: "#F5A623" }}><Star className="size-4" fill="currentColor" /></span>
                <span className="min-w-0 flex-1"><b className="block truncate" style={{ color: "var(--sg-hi)" }}>{v.fan || "Fan"}</b>
                  <span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{v.link || "sans lien"} · {v.model}</span></span>
                <span className="text-right"><b className="block tabular-nums" style={{ color: "var(--sg-good)" }}>+{nf(v.stars)} ⭐</b>
                  <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{v.paid_at.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: s.tz })}</span></span>
              </div>
            )) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p>}
          </div>
        </section>
      </div>

      <section className="sg-card">
        <div className="sg-card-head">
          <div><p className="sg-card-title">Tes liens</p><p className="sg-card-sub">{cur.sales ? `${viaPct} % du revenu vient d’un lien` : "Sur la période"}</p></div>
          <TrkLink href="/tracking-liens">Gérer les liens ›</TrkLink>
        </div>
        {top.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="text-left text-[11.5px]" style={{ color: "var(--sg-mute)" }}><th className="pb-2 font-semibold">Lien</th><th className="pb-2 text-right font-semibold">Nouveaux abonnés</th><th className="pb-2 text-right font-semibold">DM reçus</th><th className="pb-2 text-right font-semibold">Acheteurs</th><th className="pb-2 text-right font-semibold">Revenu</th><th className="pb-2 text-right font-semibold">Par abonné</th></tr></thead>
              <tbody>
                {top.map((l) => {
                  const n = l.kind === "dm" ? l.dms : l.arrivals;
                  return (
                    <tr key={l.id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                      <td className="py-2.5"><b style={{ color: "var(--sg-hi)" }}>{l.name}</b><span className="block text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{l.kind === "dm" ? "DM · " + l.model : `${l.channel} · ${l.model}`}</span></td>
                      <td className="text-right tabular-nums">{l.kind === "dm" ? "—" : nf(l.arrivals)}</td>
                      <td className="text-right tabular-nums">{l.kind === "dm" ? nf(l.dms) : "—"}</td>
                      <td className="text-right tabular-nums">{nf(l.buyers)}</td>
                      <td className="text-right font-semibold tabular-nums" style={{ color: l.stars ? "var(--sg-good)" : "var(--sg-dim)" }}>{l.stars ? nf(l.stars) + " ⭐" : "—"}</td>
                      <td className="text-right tabular-nums">{n && l.stars ? nf(Math.round(l.stars / n)) + " ⭐" : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune arrivée ni vente par un lien sur la période.</p>}
      </section>

      <BotStars moves={wallet.moves} models={wallet.models} tz={s.tz} acc={s.acc} />

      <div className="flex items-center justify-between"><p className="sg-card-title">Tes canaux</p><TrkLink href="/tracking-canaux">Tous les canaux ›</TrkLink></div>
      {perCh.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {perCh.map(({ c, d, top: tl }) => {
            const today = d[d.length - 1] || { joins: 0, leaves: 0 };
            const j = d.reduce((a, x) => a + x.joins, 0), lv = d.reduce((a, x) => a + x.leaves, 0);
            const via = tl.reduce((a, x) => a + x.usage, 0);
            return (
              <section key={c.id} className="sg-card">
                <div className="sg-card-head">
                  <div><p className="sg-card-title">{c.title}</p><p className="sg-card-sub">{c.model} · {nf(c.members)} abonnés</p></div>
                  <div className="text-right"><b className="text-[20px] tabular-nums" style={{ color: "var(--sg-good)" }}>+{today.joins}</b> <b className="text-[20px] tabular-nums" style={{ color: "var(--sg-warn)" }}>−{today.leaves}</b>
                    <p className="text-[11px]" style={{ color: "var(--sg-mute)" }}>aujourd’hui · arrivées · départs</p></div>
                </div>
                <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={{ color: "var(--sg-mute)" }}>
                  <span>Arrivées 7 j <b style={{ color: "var(--sg-hi)" }}>{j}</b></span><span>Départs <b style={{ color: "var(--sg-hi)" }}>{lv}</b></span>
                  <span>Solde <b style={{ color: j - lv >= 0 ? "var(--sg-good)" : "var(--sg-warn)" }}>{j - lv >= 0 ? "+" : ""}{j - lv}</b></span>
                  {c.pending ? <span style={{ color: "var(--sg-warn)" }}>{c.pending} en attente</span> : null}
                </div>
                <DayBars days={d} height={90} />
                {tl.length ? (
                  <div className="mt-4 flex flex-col gap-1.5">
                    <p className="text-[11.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>Liens qui amènent le plus · {nf(via)} arrivées</p>
                    {tl.map((l) => (
                      <div key={l.id} className="flex items-center gap-2 text-[12.5px]">
                        <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-text)" }}>{l.name}</span>
                        <span className="tabular-nums" style={{ color: "var(--sg-mute)" }}>{via ? Math.round((l.usage / via) * 100) : 0} %</span>
                        <b className="w-12 text-right tabular-nums" style={{ color: "var(--sg-hi)" }}>{nf(l.usage)}</b>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : <section className="sg-card"><p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun canal suivi. <TrkLink href="/tracking-modeles">Suivre le canal d’une modèle ›</TrkLink></p></section>}
    </div>
  );
}
