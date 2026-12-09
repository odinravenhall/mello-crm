import Link from "next/link";
import { redirect } from "next/navigation";
import { DollarSign, Download, Eye, Gift, MessageSquare, Star, Zap } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { chatterRhythm, chatters, perModel, sales, scopeOf, summary, teamList, teamTags, tipsOf } from "@/lib/stats";
import { FilterCard, UrlSwitch } from "@/ui/stats";
import { nf, usd } from "@/ui/fmt";
import { SaleContext } from "./SaleContext";
import { ChatterSwap } from "./ChatterSwap";

export const dynamic = "force-dynamic";

const hm = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);

// Statistiques → Ventes chatting, comme Moby : filtres en cadre, onglets « Ventes (détail) » / « Résumé chatteur », export CSV.
export default async function VentesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("stats.view")) redirect("/");
  const sp = await searchParams;
  const s = await scopeOf(sp, me, { dflt: "month" });
  const all = sp.all === "1";
  const resume = sp.v === "resume";
  const [sum, list, team, rhythm, models, people, tags, tip] = await Promise.all([
    summary(s), resume ? Promise.resolve([]) : sales(s, { all, limit: 500 }), resume ? chatters(s) : Promise.resolve([]), resume ? chatterRhythm(s) : Promise.resolve({}),
    perModel(s), teamList(), teamTags(), tipsOf(s),
  ]);
  const canSwap = me.rights.includes("admin.team");
  const rh = rhythm as Awaited<ReturnType<typeof chatterRhythm>>;
  const qs = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string") q.set(k, v);
    for (const [k, v] of Object.entries(patch)) (v ? q.set(k, v) : q.delete(k));
    return q.size ? "?" + q : "";
  };

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <h1 className="sq-h1">Ventes Chatting</h1>
        <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Ce que chaque chatteur a vendu, vente par vente, et qui vend le mieux · {s.label.toLowerCase()}.</p>
      </div>
      <FilterCard dflt="month" period={s.key} fromDay={s.fromDay} toDay={s.toDay} chatters={resume ? undefined : people} models={models.map((m) => ({ id: m.id, name: m.name }))} tags={tags} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b" style={{ borderColor: "var(--sg-line)" }}>
        <div className="flex gap-1">
          {([["", "Ventes (détail)"], ["resume", "Résumé chatteur"]] as const).map(([k, l]) => {
            const on = (k === "resume") === resume;
            return (
              <Link key={k} href={`/ventes${qs({ v: k || null, c: k ? null : (sp.c as string) || null })}`} className="-mb-px border-b-2 px-3 py-2.5 text-[13.5px] font-semibold"
                style={{ borderColor: on ? "var(--sg-acc)" : "transparent", color: on ? "var(--sg-acc-soft)" : "var(--sg-mute)" }}>{l}</Link>
            );
          })}
        </div>
        <div className="flex items-center gap-2 pb-2">
          {!resume ? <UrlSwitch name="all" label="Montrer les PPV pas payés" dflt={false} /> : null}
          <a href={`/api/stats/ventes${qs({ v: null })}`} className="sq-btn" data-kind="ghost"><Download className="size-3.5" />Exporter CSV</a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Box icon={<MessageSquare className="size-3.5" />} label="Ventes" value={nf(sum.sales)} />
        <Box icon={<Star className="size-3.5" />} label="CA médias privés" value={`${nf(sum.stars)} ⭐`} sub={usd(sum.stars)} color="#8B8CF6" />
        <Box icon={<Gift className="size-3.5" />} label="CA pourboires" value={`${nf(tip.stars)} ⭐`} sub={tip.n ? `${tip.links} lien${tip.links > 1 ? "s" : ""} payé${tip.links > 1 ? "s" : ""} · ${tip.gifts} cadeau${tip.gifts > 1 ? "x" : ""} · ${usd(tip.stars)}` : "liens payés + cadeaux Telegram"} color="#F59E0B" />
        <Box icon={<DollarSign className="size-3.5" />} label="CA total" value={`${nf(sum.stars + tip.stars)} ⭐`} sub={usd(sum.stars + tip.stars)} color="#10B981" />
      </div>

      {resume ? (
        <section className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          {team.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-[13px]">
                <thead>
                  <tr className="text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>
                    {["CHATTEUR", "PRÉSENCE", "RÉACTIVITÉ", "PROPOSÉ", "VENDU", "TAUX CONV.", "CA PPV", "CA TIPS", "CA TOTAL"].map((h) => <th key={h} className="px-4 py-3.5">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {team.map((t) => {
                    const r = rh[t.id];
                    const conv = t.sent ? Math.round((t.sentPaid / t.sent) * 1000) / 10 : 0;
                    return (
                      <tr key={t.id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                        <td className="px-4 py-3.5"><Link href={`/presence?c=${t.id}`} className="font-bold hover:underline" style={{ color: "var(--sg-hi)" }}>{t.name}</Link></td>
                        <td className="px-4 py-3.5">
                          <div className="flex w-[150px] flex-col gap-1 text-center text-[10.5px] font-bold">
                            <span className="rounded-[6px] py-1" style={{ background: "rgb(16 185 129 / 0.12)", color: "#10B981", border: "1px solid rgb(16 185 129 / 0.3)" }}>{hm(r?.minutes ?? 0).toUpperCase()} ACTIF</span>
                            <span className="rounded-[6px] py-1" style={{ background: "rgb(245 158 11 / 0.1)", color: "#F59E0B", border: "1px solid rgb(245 158 11 / 0.3)" }}>{hm(Math.max(0, (r?.connected ?? 0) - (r?.minutes ?? 0))).toUpperCase()} IDLE</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold" style={{ color: r?.resp == null ? "var(--sg-dim)" : r.resp < 120 ? "#10B981" : r.resp < 600 ? "#F59E0B" : "#EF4444" }}>
                          {r?.resp == null ? "—" : <span className="inline-flex items-center gap-1"><Zap className="size-3" />{nf(r.resp)} s</span>}
                        </td>
                        <td className="px-4 py-3.5"><span className="rounded-[6px] px-2 py-1 font-mono font-bold" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}>{nf(t.sent)}</span></td>
                        <td className="px-4 py-3.5"><span className="rounded-[6px] px-2 py-1 font-mono font-bold" style={{ background: "rgb(16 185 129 / 0.12)", color: "#10B981" }}>{nf(t.sentPaid)}</span></td>
                        <td className="px-4 py-3.5"><span className="sq-tag">↗ {conv.toLocaleString("fr-FR")} %</span></td>
                        <td className="px-4 py-3.5 font-mono font-bold" style={{ color: "#8B8CF6" }}>{nf(t.stars)} ⭐</td>
                        <td className="px-4 py-3.5 font-mono" style={{ color: "#F59E0B" }}>—</td>
                        <td className="px-4 py-3.5 font-mono font-bold" style={{ color: "var(--sg-hi)" }}>{nf(t.stars)} ⭐<p className="text-[11px] font-normal" style={{ color: "var(--sg-mute)" }}>{usd(t.stars)}</p></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="p-6 text-[13px]" style={{ color: "var(--sg-mute)" }}>Rien sur la période.</p>}
          <p className="border-t px-4 py-3 text-[11.5px]" style={{ borderColor: "var(--sg-line)", color: "var(--sg-dim)" }}>Présence : actif = minutes avec Mello ouvert sur la messagerie ; idle = le reste des shifts. Réactivité : temps moyen pour répondre au dernier message du fan. Proposé = PPV envoyés sur la période, vendu = ceux qui ont été payés.</p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          {list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-[13px]">
                <thead>
                  <tr className="text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>
                    {["CRÉATRICE", "CHATTEUR", "FAN", "MONTANT", "TYPE", all ? "ENVOYÉ" : "DATE", all ? "STATUT" : "", "CONTEXTE"].map((h, i) => <th key={i} className="px-4 py-3.5">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {list.map((v) => {
                    const d = new Date(all ? v.sentAt : v.paidAt!);
                    return (
                      <tr key={v.id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                        <td className="px-4 py-3 font-bold" style={{ color: "var(--sg-hi)" }}>{v.model}</td>
                        <td className="px-4 py-3"><ChatterSwap id={v.id} chatter={v.chatter} people={people} canEdit={canSwap} /></td>
                        <td className="max-w-[240px] truncate px-4 py-3" style={{ color: "var(--sg-text)" }}>{v.fan}</td>
                        <td className="whitespace-nowrap px-4 py-3"><b className="font-mono" style={{ color: "var(--sg-hi)" }}>{nf(v.stars)} ⭐</b> <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{usd(v.stars)}</span></td>
                        <td className="px-4 py-3"><span className="rounded-[6px] px-2 py-1 text-[11.5px] font-semibold" style={{ background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.35)" }} title={v.caption || undefined}>Média privé · {v.kind === "video" ? "vidéo" : "photo"}</span></td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: s.tz })}</td>
                        <td className="px-4 py-3">{all ? (v.paidAt ? <span className="sq-tag" style={{ color: "#10B981", background: "rgb(16 185 129 / 0.12)" }}>Payé</span> : <span className="sq-tag">Pas payé</span>) : null}</td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-1">
                            <SaleContext acc={v.accountId} user={v.userId} msg={v.msgId} fan={v.fan} tz={s.tz} />
                            <Link href={`/conversations?c=${v.accountId}:${v.userId}`} title="Ouvrir la conversation" className="grid size-8 place-items-center rounded-[9px] hover:opacity-80" style={{ color: "var(--sg-mute)" }}><Eye className="size-4" /></Link>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="p-6 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p>}
        </section>
      )}
    </div>
  );
}

function Box({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="rounded-[14px] px-4 py-3.5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>{icon}{label.toUpperCase()}</p>
      <p className="mt-1 text-[22px] font-bold" style={{ color: color || "var(--sg-hi)" }}>{value}</p>
      {sub ? <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p> : null}
    </div>
  );
}
