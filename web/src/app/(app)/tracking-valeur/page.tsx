import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { scopeOf } from "@/lib/stats";
import { Info } from "lucide-react";
import { valuePerChannel, valuePerModel } from "@/lib/tracking";
import { Filters, Kpi } from "@/ui/stats";
import { ValueTable } from "./ValueTable";
import { nf, usd } from "@/ui/fmt";

export const dynamic = "force-dynamic";

// Tracking → Valeur d'un abonné : ce que rapporte en moyenne un nouvel abonné, donc ce qu'on peut dépenser pour en faire venir un.
export default async function ValuePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("tracking.view")) redirect("/");
  const sp = await searchParams;
  const s = await scopeOf({ ...sp, p: sp.p || (sp.from ? undefined : "7d") }, me);
  const [rows, chans] = await Promise.all([valuePerModel(s), valuePerChannel(s)]);
  const viaCh = chans.reduce((a, c) => a + c.stars, 0);
  const subs = rows.reduce((a, r) => a + r.subs, 0), stars = rows.reduce((a, r) => a + r.stars, 0), members = rows.reduce((a, r) => a + r.members, 0);
  const tracked = rows.filter((r) => r.channels > 0);
  const per = subs ? Math.round(stars / subs) : 0;
  // Repères en étoiles (≈ 1,50 $ et ≈ 0,50 $ par nouvel abonné), comme le badge « Excellent » de Moby.
  const grade = !subs ? null : per >= 115 ? { l: "Excellent", d: "au-dessus de 1,50 $", c: "var(--sg-good)" } : per >= 40 ? { l: "Correct", d: "entre 0,50 $ et 1,50 $", c: "var(--sg-warn)" } : { l: "À travailler", d: "sous 0,50 $", c: "var(--sg-neg)" };
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <p className="sq-eyebrow">Tracking</p>
        <h1 className="sq-h1 mt-1 flex items-center gap-2">Valeur d’un abonné
          <span className="grid size-6 cursor-help place-items-center rounded-full" title="Tout ce qu’une modèle a vendu sur la période, divisé par les abonnés arrivés dans ses canaux suivis. C’est ce que tu peux dépenser au maximum pour faire venir un abonné." style={{ color: "var(--sg-dim)", border: "1px solid var(--sg-line2)" }}><Info className="size-3.5" /></span>
        </h1>
        <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Ce que rapporte en moyenne un nouvel abonné : ce que tu peux dépenser pour en faire venir un · {s.label.toLowerCase()}</p>
      </div>
      <Filters dflt="7d" period={s.key} fromDay={s.fromDay} toDay={s.toDay} models={rows.map((r) => ({ id: r.id, name: r.name }))} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="sg-kpi rounded-[8px] border px-4 py-3.5" data-accent style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
          <p className="font-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Par nouvel abonné</p>
          <p className="mt-1.5 font-mono text-[24px] font-bold leading-none tracking-tight" style={{ color: "var(--sg-acc)" }}>{subs ? `${nf(per)} ⭐` : "—"}</p>
          <p className="mt-1.5 truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{subs ? usd(per) : "aucun nouvel abonné sur un canal suivi"}</p>
          {grade ? <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: grade.c, background: "color-mix(in srgb, currentColor 14%, transparent)" }}><i className="size-1.5 rounded-full" style={{ background: grade.c }} />{grade.l} · {grade.d}</span> : null}
        </div>
        <Kpi label="Sur tous les abonnés" value={members ? `${(stars / members).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ⭐` : "—"} sub={`${nf(members)} abonnés en tout, anciens compris`} />
        <Kpi label="Nouveaux abonnés" value={nf(subs)} sub="sur les canaux suivis" />
        <div className="sg-kpi rounded-[8px] border px-4 py-3.5" style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
          <p className="font-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Revenu</p>
          <p className="mt-1.5 font-mono text-[24px] font-bold leading-none tracking-tight" style={{ color: "var(--sg-hi)" }}>{nf(stars)} ⭐</p>
          <div className="mt-2.5 flex h-[5px] gap-[2px] overflow-hidden rounded-full" style={{ background: "var(--sg-s3)" }}>
            {stars ? <><span style={{ width: `${(Math.min(viaCh, stars) / stars) * 100}%`, background: "#F5A623", borderRadius: 4 }} /><span style={{ flex: 1, background: "var(--sg-acc)", borderRadius: 4 }} /></> : null}
          </div>
          <p className="mt-1.5 flex gap-3 truncate text-[11px]" style={{ color: "var(--sg-mute)" }}><span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full" style={{ background: "#F5A623" }} />Par un canal {nf(Math.min(viaCh, stars))} ⭐</span><span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full" style={{ background: "var(--sg-acc)" }} />Autre {nf(Math.max(0, stars - viaCh))} ⭐</span></p>
        </div>
      </div>
      <section className="sg-card">
        <div className="sg-card-head"><div><p className="sg-card-title">Par modèle</p><p className="sg-card-sub">Clique une modèle pour voir ses canaux</p></div></div>
        <ValueTable rows={rows} chans={chans} />
        {!tracked.length ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-warn)" }}>Aucun canal suivi : les nouveaux abonnés ne peuvent pas être comptés. Tracking → Modèles → « Suivre un canal ».</p> : null}
      </section>
    </div>
  );
}
