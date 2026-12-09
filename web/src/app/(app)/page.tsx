import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { before, chatters, perModel, sales, scopeOf, series, summary } from "@/lib/stats";
import { AutoRefresh, Filters } from "@/ui/stats";
import { EvoChart } from "@/ui/charts";
import { nf, usd, when } from "@/ui/fmt";
import { Avatar } from "./conversations/shared";
import { NewConvs, MiniStat, Hero } from "./revenus/parts";

export const dynamic = "force-dynamic";

const pct1 = (a: number, b: number) => (b ? (Math.round((a / b) * 1000) / 10).toLocaleString("fr-FR") + " %" : "—");

// Le Dashboard, comme Moby : avec le droit « Statistiques », les chiffres de l'agence ; sinon, ceux de la personne.
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  const all = me.rights.includes("stats.view");
  const s = await scopeOf(await searchParams, me, all ? undefined : { by: me.id });
  const prev = before(s);
  const [sum, pts, team, last, models, prevModels] = await Promise.all([
    summary(s), series(s), all ? chatters(s) : Promise.resolve([]), sales(s, { limit: 10 }), perModel(s), perModel(prev),
  ]);
  const topStars = Math.max(1, ...team.map((t) => t.stars));

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <AutoRefresh every={30} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="sq-h1">Dashboard</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>{all ? "Les ventes de l’agence, en direct." : "Tes ventes, en direct."}</p>
        </div>
        <Filters period={s.key} fromDay={s.fromDay} toDay={s.toDay} models={models.map((m) => ({ id: m.id, name: m.name }))} />
      </div>

      <Hero
        left={
          <>
            <p className="text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}>TOTAL DES GAINS · {s.label.toUpperCase()}</p>
            <p className="mt-3 text-[56px] font-bold leading-none tracking-tight" style={{ color: "var(--sg-hi)" }}>{nf(sum.stars)} <span className="text-[34px]">⭐</span></p>
            <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{usd(sum.stars)} au retrait · <b style={{ color: "var(--sg-hi)" }}>{nf(sum.sales)}</b> vente{sum.sales > 1 ? "s" : ""} · <b style={{ color: "var(--sg-hi)" }}>{nf(sum.buyers)}</b> acheteur{sum.buyers > 1 ? "s" : ""}</p>
          </>
        }
        right={
          <div className="grid grid-cols-2 gap-3">
            <MiniStat icon="bag" tone="#10B981" label="Médias achetés" value={nf(sum.sentPaid)} sub={`/ ${nf(sum.sent)} envoyés`} />
            <MiniStat icon="star" tone="#EF4444" label="Panier moyen" value={sum.sales ? `${nf(Math.round(sum.stars / sum.sales))} ⭐` : "—"} />
            <MiniStat icon="trend" tone="#F59E0B" label="Taux de conversion" value={pct1(sum.sentPaid, sum.sent)} />
            <MiniStat icon="spark" tone="#A855F7" label="Golden ratio" value={pct1(sum.sales, sum.messages)} sub={sum.sales ? `1 vente / ${nf(Math.round(sum.messages / sum.sales))} msg` : undefined} />
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.9fr_1fr]">
        <EvoChart points={pts} unit={s.unit} sub={s.label} />
        <section className="sg-card self-start">
          <div className="sg-card-head">
            <p className="sg-card-title">Classement</p>
            <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{s.label}</span>
          </div>
          {all ? (
            team.filter((t) => t.stars || t.sales).length ? (
              <div className="flex flex-col gap-3">
                {team.filter((t) => t.stars || t.sales).slice(0, 8).map((t, i) => (
                  <div key={t.id} className="flex items-center gap-3">
                    <span className="w-4 text-center font-mono text-[12px]" style={{ color: i === 0 ? "var(--sg-acc-soft)" : "var(--sg-dim)" }}>{i + 1}</span>
                    <Avatar name={t.name} src={null} size={30} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <b className="truncate text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{t.name}</b>
                        <b className="font-mono text-[13px]" style={{ color: "var(--sg-hi)" }}>{nf(t.stars)} ⭐</b>
                      </div>
                      <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{t.sales} vente{t.sales > 1 ? "s" : ""} · {pct1(t.sentPaid, t.sent)} conv.</p>
                      <div className="mt-1 h-[3px] rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}><div className="h-full rounded-full" style={{ width: `${Math.max(2, (t.stars / topStars) * 100)}%`, background: "var(--sg-acc)" }} /></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p>
          ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Le classement est visible avec le droit Statistiques.</p>}
          {all ? <Link href="/ventes" className="mt-3 inline-block text-[12.5px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>Voir Ventes Chatting →</Link> : null}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="sg-card">
          <div className="sg-card-head">
            <div>
              <p className="sg-card-title">Dernières ventes</p>
              <p className="sg-card-sub">En direct — les 10 dernières</p>
            </div>
            {all ? <Link href="/revenus" className="flex items-center gap-2 text-[12.5px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}><i className="size-2 animate-pulse rounded-full" style={{ background: "#10B981" }} /> Toutes les statistiques →</Link> : null}
          </div>
          {last.length ? (
            <div className="flex flex-col">
              {last.map((v) => (
                <Link key={v.id} href={`/conversations?c=${v.accountId}:${v.userId}`} className="flex items-center gap-3 border-t py-2.5 first:border-t-0 first:pt-0 hover:opacity-85" style={{ borderColor: "var(--sg-line)" }}>
                  <Avatar name={v.fan} src={null} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{v.fan}</p>
                    <p className="truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{v.chatter ? `par ${v.chatter} · ` : ""}{v.model} · {when(v.paidAt!, s.tz)}</p>
                  </div>
                  <p className="font-mono text-[13px] font-bold" style={{ color: "#10B981" }}>+{nf(v.stars)} ⭐</p>
                </Link>
              ))}
            </div>
          ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p>}
        </section>
        <NewConvs models={models} prev={prevModels} label={s.label} />
      </div>
    </div>
  );
}
