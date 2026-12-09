import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { channels, lastSalesByModel, modelsFollow } from "@/lib/tracking";
import { getAgency } from "@/lib/agency";
import { TrkLink } from "../tracking/TrkUi";
import { ModelsList } from "./ModelsList";

export const dynamic = "force-dynamic";

// Tracking → Modèles : relier chaque modèle une fois (suivre ses canaux) ; ses ventes sont rattachées au lien qui a amené l'acheteur.
export default async function TrkModels() {
  const me = await requireMe();
  if (!me.rights.includes("tracking.view")) redirect("/");
  const [models, chs, sales, { tz }] = await Promise.all([modelsFollow(me), channels(me), lastSalesByModel(me), getAgency()]);
  const ready = models.filter((m) => m.channels > 0).length;
  const canEdit = me.rights.includes("tracking.edit");
  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <p className="sq-eyebrow">Tracking</p>
        <h1 className="sq-h1 mt-1">Modèles</h1>
        <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Relie chaque modèle une fois : Mello suit ses canaux par son propre compte Telegram (pas de bot à ajouter), et ses ventes sont rattachées au lien qui a amené l’acheteur.</p>
      </div>
      <section className="sg-card">
        <div className="sg-card-head"><div><p className="sg-card-title">Tes modèles</p><p className="sg-card-sub">{models.length} modèle{models.length > 1 ? "s" : ""} · {ready} prête{ready > 1 ? "s" : ""}</p></div></div>
        {models.length ? (
          <ModelsList canEdit={canEdit} tz={tz}
            models={models.map((m) => ({ id: m.id, name: m.name, username: m.username, status: m.status, bot: m.bot, sales: m.sales, links: m.links,
              avatar: m.has_avatar ? `/api/tg-file/avatar/${m.id}?v=${encodeURIComponent(m.stats_at?.toISOString() || "")}` : null,
              channels: chs.filter((c) => c.accountId === m.id).map((c) => ({ id: c.id, title: c.title, members: c.members })) }))}
            sales={sales.map((v) => ({ id: v.id, acc: v.account_id, stars: v.stars, at: v.paid_at.toISOString(), fan: v.fan, link: v.link }))} />
        ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle branchée. <TrkLink href="/comptes">Brancher un compte ›</TrkLink></p>}
      </section>
      <section className="sg-card">
        <div className="sg-card-head"><div><p className="sg-card-title">Comment ça marche</p></div></div>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px]" style={{ color: "var(--sg-text)" }}>
          <li>« Suivre un canal » : Mello lit les canaux dont la modèle est administratrice et reprend leurs liens d’invitation (ceux de Moby compris, sans les toucher).</li>
          <li>Toutes les 3 minutes, Mello relève les arrivées par lien, les départs et les demandes en attente.</li>
          <li>Un fan qui écrit ensuite à la modèle est rattaché au lien qui l’a fait entrer : ses achats comptent pour ce lien.</li>
          <li>Les liens « DM » ouvrent directement la conversation de la modèle avec un message déjà écrit.</li>
        </ol>
      </section>
    </div>
  );
}
