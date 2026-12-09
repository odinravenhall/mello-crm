import Link from "next/link";
import { redirect } from "next/navigation";
import { Bot, Mic } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { sql } from "@/lib/db";
import { before, chatters, perModel, recentSales, scopeOf, series, seriesByModel, summary, tipsOf, voiceStats } from "@/lib/stats";
import { AutoRefresh, Filters } from "@/ui/stats";
import { ModelsChart, Trend } from "@/ui/charts";
import { nf, usd } from "@/ui/fmt";
import { MelloLogo } from "@/ui/brand";
import { Avatar } from "../conversations/shared";
import { Hero, NewConvs, PpvOrTips, RecentSales, Tile } from "./parts";

export const dynamic = "force-dynamic";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const pctS = (a: number, b: number) => (b ? pct(a, b).toLocaleString("fr-FR") + " %" : "0 %");

// Statistiques → Revenus, comme Moby : revenu consolidé, bloc Mello, bloc OnlyChat, Audio IA, évolution par modèle, performance de l'équipe.
export default async function RevenusPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("stats.view")) redirect("/");
  const sp = await searchParams;
  const s = await scopeOf(sp, me);
  const cmp = sp.cmp === "1";
  const prev = before(s);
  const [sum, pts, models, team, voice, prevModels, psum] = await Promise.all([summary(s), series(s), perModel(s), chatters(s), voiceStats(s), perModel(prev), summary(prev)]);
  const [tip, recent] = await Promise.all([tipsOf(s), recentSales(s, 12)]);
  const byModel = await seriesByModel(s, models.filter((m) => !s.acc || m.id === s.acc));
  const ocLinked = await sql<{ n: number }[]>`select count(*)::int as n from tg_accounts where oc_creator_id is not null and session_enc is not null`.then((r) => r[0].n > 0).catch(() => false);
  const newFans = models.reduce((a, m) => a + m.newFans, 0);
  const best = team[0]?.stars ? team[0] : null;
  const q = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "cmp" && typeof v === "string") as [string, string][]);
  const cmpHref = `/revenus?${new URLSearchParams([...q, ...(cmp ? [] : [["cmp", "1"]])])}`;
  const vs = (a: number, b: number) => (cmp ? <span style={{ color: a >= b ? "#10B981" : "#EF4444" }}>{a >= b ? "↑" : "↓"} {b ? Math.abs(Math.round(((a - b) / b) * 100)) : a ? 100 : 0} % vs avant</span> : undefined);
  const topStars = Math.max(1, ...team.map((t) => t.stars));

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <AutoRefresh every={30} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[460px]">
          <h1 className="sq-h1">Revenus</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Ce que rapportent tes modèles, jour après jour : les ventes des chatteurs et celles de l’IA OnlyChat.</p>
        </div>
        <Filters period={s.key} fromDay={s.fromDay} toDay={s.toDay} models={models.map((m) => ({ id: m.id, name: m.name }))} />
      </div>

      <Hero
        left={
          <>
            <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}><i className="size-2 rounded-full" style={{ background: "#10B981" }} />REVENU CONSOLIDÉ</p>
            <p className="mt-3 text-[52px] font-bold leading-none tracking-tight" style={{ color: "var(--sg-hi)" }}>{nf(sum.stars)} <span className="text-[32px]">⭐</span></p>
            <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{s.label} · {s.acc ? models.find((m) => m.id === s.acc)?.name : "Toutes les modèles"} · {usd(sum.stars)}</p>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full" style={{ background: "#10B981" }} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)", background: "rgb(var(--sg-ink) / 0.03)" }}>
                <MelloLogo size={30} />
                <span className="flex-1"><span className="block text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Mello</span><b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(sum.stars)} ⭐</b></span>
                <span className="sq-tag">100%</span>
              </div>
              <div className="flex items-center gap-3 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)", background: "rgb(var(--sg-ink) / 0.03)" }}>
                <span className="grid size-[30px] place-items-center rounded-[9px] text-white" style={{ background: "#EF4444" }}><Bot className="size-4" /></span>
                <span className="flex-1"><span className="block text-[11.5px]" style={{ color: "var(--sg-mute)" }}>OnlyChat</span><b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>{ocLinked ? "—" : "Pas relié"}</b></span>
                <span className="sq-tag">0%</span>
              </div>
            </div>
          </>
        }
        right={
          <div className="flex h-full flex-col rounded-[16px] p-4" style={{ border: "1px solid var(--sg-line)", background: "rgb(var(--sg-ink) / 0.02)" }}>
            <p className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Tendance du revenu</p>
            <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{s.unit === "hour" ? "Heure par heure" : "Jour par jour"}</p>
            <div className="mt-auto"><Trend points={pts} /></div>
          </div>
        }
      />

      <div className="flex justify-end">
        <Link href={cmpHref} className="flex items-center gap-2.5 text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>
          Comparer <span className="sq-switch" data-on={cmp} aria-hidden />
        </Link>
      </div>

      <section className="rounded-[22px] p-4" style={{ border: "1px solid rgb(16 185 129 / 0.25)", background: "linear-gradient(180deg, rgb(16 185 129 / 0.05), transparent 40%), var(--sg-s1)" }}>
        <div className="mb-3 flex items-center gap-3 px-1">
          <MelloLogo size={34} />
          <div>
            <p className="flex items-center gap-2 text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>Mello <span className="rounded-[6px] px-1.5 py-0.5 text-[10.5px]" style={{ background: "rgb(16 185 129 / 0.18)", color: "#10B981" }}>Principal</span></p>
            <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{s.label} · {s.acc ? models.find((m) => m.id === s.acc)?.name : "Toutes les modèles"}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile icon="trend" tone="#10B981" label="Conversion" ring={pct(sum.sentPaid, sum.sent)} value="" sub={<>Médias payants vendus sur envoyés{cmp ? <> · {vs(pct(sum.sentPaid, sum.sent), pct(psum.sentPaid, psum.sent))}</> : null}</>} />
          <Tile icon="spark" tone="#10B981" label="Golden ratio" value={pctS(sum.sales, sum.messages)} sub={sum.sales ? `1 PPV tous les ${nf(Math.round(sum.messages / sum.sales))} messages` : "1 PPV tous les N messages"} />
          <Tile icon="bag" tone="#F59E0B" label="Médias vendus" value={nf(sum.sentPaid)} badge={pctS(sum.sentPaid, sum.sent)} sub={vs(sum.sentPaid, psum.sentPaid)} />
          <Tile icon="users" tone="#3B82F6" label="Nouvelles convos" value={nf(newFans)} sub={vs(newFans, prevModels.reduce((a, m) => a + m.newFans, 0))} />
          <Tile icon="msg" tone="#14B8A6" label="Messages envoyés" value={nf(sum.messages)} sub={<>dont <b>{nf(voice.sent)}</b> vocaux IA{cmp ? <> · {vs(sum.messages, psum.messages)}</> : null}</>} />
          <Tile icon="send" tone="#8B5CF6" label="Médias envoyés" value={nf(sum.sent)} sub={vs(sum.sent, psum.sent)} />
          <Tile icon="star" tone="#F59E0B" label="Panier moyen" value={sum.sales ? `${nf(Math.round(sum.stars / sum.sales))} ⭐` : "—"} sub="par média vendu" />
          <Tile icon="trophy" tone="#EC4899" label="Meilleur chatteur" value={best ? <span className="truncate text-[18px]">{best.name}</span> : "—"} sub={best ? `${nf(best.stars)} ⭐` : undefined} />
        </div>
      </section>

      <section className="rounded-[22px] p-4" style={{ border: "1px solid rgb(168 85 247 / 0.25)", background: "linear-gradient(180deg, rgb(168 85 247 / 0.05), transparent 40%), var(--sg-s1)" }}>
        <div className="mb-3 flex items-center gap-3 px-1">
          <span className="grid size-[34px] place-items-center rounded-[10px] text-white" style={{ background: "#EF4444" }}><Bot className="size-5" /></span>
          <div>
            <p className="flex items-center gap-2 text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>OnlyChat <span className="rounded-[6px] px-1.5 py-0.5 text-[10.5px]" style={{ background: "rgb(168 85 247 / 0.2)", color: "#C084FC" }}>IA</span></p>
            <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{ocLinked ? "Chiffres d’OnlyChat pas encore remontés dans Mello" : "Relie OnlyChat dans Gestion → Comptes pour voir ses chiffres ici"}</p>
          </div>
        </div>
        <div className="grid gap-3 opacity-60 sm:grid-cols-2 xl:grid-cols-4">
          <Tile icon="trend" tone="#A855F7" label="Taux de déblocage" ring={0} value="" sub="Médias payants débloqués" />
          <Tile icon="star" tone="#F59E0B" label="Chiffre d’affaires" value="—" />
          <Tile icon="spark" tone="#A855F7" label="CA généré par l’IA" value="—" />
          <Tile icon="msg" tone="#3B82F6" label="Nouvelles convos" value="—" />
          <Tile icon="users" tone="#10B981" label="Convos payantes" value="—" />
          <Tile icon="bag" tone="#F59E0B" label="Panier moyen" value="—" />
          <Tile icon="money" tone="#EC4899" label="Ventes IA" value="—" />
          <Tile icon="image" tone="#14B8A6" label="Meilleur script" value="—" />
        </div>
      </section>

      <section className="sg-card">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid size-[34px] place-items-center rounded-[10px] text-white" style={{ background: "#3B82F6" }}><Mic className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>Audio IA</p>
            <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Vocaux créés avec la voix des modèles, et envoyés aux fans</p>
          </div>
          <div className="text-right"><p className="text-[28px] font-bold leading-none" style={{ color: "var(--sg-hi)" }}>{nf(voice.generations)}</p><p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>générations</p></div>
          <div className="border-l pl-4 text-right" style={{ borderColor: "var(--sg-line)" }}><p className="text-[28px] font-bold leading-none" style={{ color: "#3B82F6" }}>{nf(voice.sent)}</p><p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>vocaux envoyés aux fans</p></div>
        </div>
      </section>

      <PpvOrTips ppv={{ stars: sum.stars, n: sum.sales, sent: sum.sent, paid: sum.sentPaid }} tip={{ stars: tip.stars, n: tip.n, sent: tip.sent, paid: tip.sentPaid, gifts: tip.gifts }} />

      <ModelsChart series={byModel} unit={s.unit} />
      <NewConvs models={models} prev={prevModels} label={s.label} />

      <section className="sg-card">
        <div className="sg-card-head">
          <div>
            <p className="sg-card-title">Team Performance</p>
            <p className="sg-card-sub">Résultats individuels sur la période sélectionnée</p>
          </div>
          <span className="sq-tag">{team.length} membre{team.length > 1 ? "s" : ""}</span>
        </div>
        {team.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>
                  <th className="py-2 pr-3">Membre</th>
                  <th className="py-2 pr-3 text-center">Messages</th>
                  <th className="py-2 pr-3 text-center">PPV envoyés</th>
                  <th className="py-2 pr-3 text-center">Vendus</th>
                  <th className="py-2 pr-3 text-center">Conversion</th>
                  <th className="py-2 pr-3 text-center">Golden ratio</th>
                  <th className="py-2 pr-3 text-center">Audio</th>
                  <th className="py-2 text-right">Revenu</th>
                </tr>
              </thead>
              <tbody>
                {team.map((t, i) => (
                  <tr key={t.id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                    <td className="py-3 pr-3">
                      <span className="flex items-center gap-3">
                        <span className="grid size-6 place-items-center rounded-[6px] text-[11px] font-bold" style={{ background: i < 3 ? ["#F59E0B33", "#3B82F633", "#F9731633"][i] : "rgb(var(--sg-ink) / 0.06)", color: i < 3 ? ["#F59E0B", "#3B82F6", "#F97316"][i] : "var(--sg-dim)" }}>{i + 1}</span>
                        <Avatar name={t.name} src={null} size={30} />
                        <b style={{ color: "var(--sg-hi)" }}>{t.name}</b>
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-center font-mono">{nf(t.messages)}</td>
                    <td className="py-3 pr-3 text-center font-mono">{nf(t.sent)}</td>
                    <td className="py-3 pr-3 text-center font-mono">{nf(t.sales)}</td>
                    <td className="py-3 pr-3 text-center"><span className="rounded-[6px] px-2 py-0.5 font-mono text-[12px]" style={{ background: "rgb(var(--sg-ink) / 0.06)" }}>{pctS(t.sentPaid, t.sent)}</span></td>
                    <td className="py-3 pr-3 text-center"><span className="rounded-[6px] px-2 py-0.5 font-mono text-[12px]" style={{ background: "rgb(var(--sg-ink) / 0.06)" }}>{pctS(t.sales, t.messages)}</span></td>
                    <td className="py-3 pr-3 text-center font-mono" style={{ color: "var(--sg-mute)" }}>{voice.byChatter[t.id] ?? 0}</td>
                    <td className="py-3 text-right">
                      <b className="font-mono" style={{ color: "#10B981" }}>{nf(t.stars)} ⭐</b>
                      <div className="ml-auto mt-1 h-1 w-16 overflow-hidden rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}><div className="h-full rounded-full" style={{ width: `${(t.stars / topStars) * 100}%`, background: "linear-gradient(90deg, #10B981, #3B82F6)" }} /></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Personne n’a encore envoyé de message depuis Mello sur la période.</p>}
      </section>

      <RecentSales rows={recent} tz={s.tz} />
    </div>
  );
}
