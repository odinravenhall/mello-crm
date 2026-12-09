import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { getAgency } from "@/lib/agency";
import { channelOne, channels, days, links, requests } from "@/lib/tracking";
import { Kpi } from "@/ui/stats";
import { nf } from "@/ui/fmt";
import { AutoSelect, ChannelsTable, CopyBtn, DayBars, Requests, SyncBtn, TrkLink, UnfollowBtn } from "../tracking/TrkUi";

export const dynamic = "force-dynamic";

const RIGHTS: [string, string][] = [["changeInfo", "Modifier les infos"], ["postMessages", "Publier"], ["editMessages", "Modifier les messages"], ["deleteMessages", "Supprimer les messages"], ["inviteUsers", "Inviter des utilisateurs"], ["banUsers", "Restreindre des membres"], ["addAdmins", "Nommer des administrateurs"], ["pinMessages", "Épingler"], ["manageCall", "Gérer les directs"], ["anonymous", "Rester anonyme"]];

// Tracking → Canaux : les canaux suivis (par le compte de la modèle) et qui y entre. ?c=ID : le détail d'un canal.
export default async function ChannelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("tracking.view")) redirect("/");
  const sp = await searchParams;
  const canEdit = me.rights.includes("tracking.edit");
  const { tz } = await getAgency();
  const id = Number(sp.c) || 0;

  if (id) {
    const c = await channelOne(me, id);
    if (!c) redirect("/tracking-canaux");
    const [d, reqs, ls] = await Promise.all([days([id], 14, tz), requests(id), links(me, new Date(Date.now() - 14 * 86400_000), new Date())]);
    const mine = ls.filter((l) => l.channelId === id);
    const joins14 = d.reduce((a, x) => a + x.joins, 0);
    const rights = (c.rights || {}) as Record<string, boolean>;
    const granted = rights.creator ? RIGHTS.length : RIGHTS.filter(([k]) => rights[k]).length;
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
        <Link href="/tracking-canaux" className="flex items-center gap-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}><ChevronLeft className="size-4" /> Canaux</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="sq-eyebrow">{String(c.model)}</p>
            <h1 className="sq-h1 mt-1">{String(c.title || "Canal")}</h1>
            <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>{nf(Number(c.members))} abonnés · identifiant -100{String(c.channel_id)}{c.synced_at ? ` · synchronisé ${new Date(c.synced_at as Date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz })}` : ""}</p>
            {c.about ? <p className="mt-2 max-w-[640px] text-[13px]" style={{ color: "var(--sg-text)" }}>{String(c.about)}</p> : null}
            {c.error ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>Dernière erreur : {String(c.error)}</p> : null}
          </div>
          {canEdit ? <div className="flex flex-wrap gap-2"><SyncBtn id={id} /><UnfollowBtn id={id} title={String(c.title)} /></div> : null}
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi label="En attente" value={nf(Number(c.pending))} sub="demandes à accepter ou refuser" accent />
          <Kpi label="Liens de suivi" value={nf(mine.length)} sub="pour ce canal" />
          <Kpi label="Arrivées sur 14 jours" value={nf(joins14)} sub="tous liens confondus" />
          <Kpi label="Droits du compte" value={`${granted} / ${RIGHTS.length}`} sub={rights.creator ? "propriétaire du canal" : "accordés à la modèle"} />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="sg-card">
            <div className="sg-card-head"><div><p className="sg-card-title">Arrivées et départs</p><p className="sg-card-sub">Par jour, 14 derniers jours</p></div></div>
            <DayBars days={d} />
          </section>
          <section className="sg-card">
            <div className="sg-card-head"><div><p className="sg-card-title">Acceptation automatique</p><p className="sg-card-sub" data-wrap>Accepter les demandes d’abonnement toutes seules, après un délai. Laisse « Non » si Moby ou un autre bot s’en charge déjà.</p></div></div>
            <AutoSelect id={id} value={(c.auto_min as number) ?? null} canEdit={canEdit} />
            <p className="mt-5 text-[11.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>Ce que le compte a le droit de faire dans le canal</p>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
              {RIGHTS.map(([k, l]) => <span key={k} style={{ color: "var(--sg-mute)" }}>{l} : <b style={{ color: rights.creator || rights[k] ? "var(--sg-good)" : "var(--sg-dim)" }}>{rights.creator || rights[k] ? "oui" : "non"}</b></span>)}
            </div>
          </section>
        </div>
        <section className="sg-card">
          <div className="sg-card-head"><div><p className="sg-card-title">Liens de ce canal</p><p className="sg-card-sub">Arrivées sur 14 jours et depuis la création du lien</p></div><TrkLink href="/tracking-liens">Gérer les liens ›</TrkLink></div>
          {mine.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead><tr className="text-left text-[11.5px]" style={{ color: "var(--sg-mute)" }}><th className="pb-2 font-semibold">Lien</th><th className="pb-2 text-right font-semibold">14 jours</th><th className="pb-2 text-right font-semibold">Au total</th><th className="pb-2 text-right font-semibold">En attente</th><th className="pb-2 text-right font-semibold">Statut</th><th /></tr></thead>
                <tbody>{mine.map((l) => (
                  <tr key={l.id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                    <td className="py-2.5"><b style={{ color: "var(--sg-hi)" }}>{l.name}</b><span className="block text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{(l.url || "").replace("https://", "")}</span></td>
                    <td className="text-right tabular-nums">{nf(l.arrivals)}</td><td className="text-right tabular-nums">{nf(l.usage)}</td>
                    <td className="text-right tabular-nums" style={{ color: l.requested ? "var(--sg-warn)" : undefined }}>{nf(l.requested)}</td>
                    <td className="text-right"><span className="sq-wait" data-tone={l.revoked ? undefined : "good"}>{l.revoked ? "Révoqué" : "Actif"}</span></td>
                    <td className="w-8 text-right">{l.url ? <CopyBtn text={l.url} /> : null}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun lien pour ce canal.</p>}
        </section>
        <Requests channel={id} rows={reqs} canEdit={canEdit} />
      </div>
    );
  }

  const chs = await channels(me);
  const members = chs.reduce((a, c) => a + c.members, 0), j7 = chs.reduce((a, c) => a + c.joins7, 0), pend = chs.reduce((a, c) => a + c.pending, 0);
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sq-eyebrow">Tracking</p>
          <h1 className="sq-h1 mt-1">Canaux</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Les canaux que Mello suit, et qui y entre. Pour en ajouter un : Tracking → <Link href="/tracking-modeles" style={{ color: "var(--sg-acc-soft)" }}>Modèles</Link> → « Suivre un canal ».</p>
        </div>
        {canEdit && chs.length ? <SyncBtn label="Tout synchroniser" /> : null}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Abonnés" value={nf(members)} sub={`sur ${chs.length} canal${chs.length > 1 ? "aux" : ""} suivi${chs.length > 1 ? "s" : ""}`} accent />
        <Kpi label="Arrivées sur 7 jours" value={nf(j7)} sub="tous canaux confondus" />
        <Kpi label="Demandes en attente" value={nf(pend)} sub="à accepter ou refuser dans chaque canal" />
      </div>
      <ChannelsTable rows={chs.map((c) => ({ id: c.id, title: c.title, model: c.model, members: c.members, joins7: c.joins7, leaves7: c.leaves7, pending: c.pending, links: c.links, autoMin: c.autoMin, error: c.error, syncedAt: c.syncedAt }))} canEdit={canEdit} />
    </div>
  );
}
