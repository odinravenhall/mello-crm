"use client";

import { useState } from "react";
import { Activity, Check, Hash, ImageIcon, MessageCircle, UserCheck, Users, X } from "lucide-react";
import { VaultPicker } from "../medias/vault";
import { Dot, Empty, Err, Head, IconTabs, Loading, Page, PlLink, VarBar, pl, useAct, usePl, type PlModel } from "./PlUi";

type Log = { account_id: number; user_id: string; status: "sent" | "failed" | "skipped"; error: string | null; at: string; first_name: string | null; username: string | null; channel: string | null };
const TABS = [["dm", "Message privé", MessageCircle], ["accept", "Demandes d’adhésion", UserCheck], ["canal", "Dans le canal", Hash], ["log", "Activité", Activity]] as const;

// Planification → Bienvenue : un message privé à chaque nouvel abonné, depuis le compte de la modèle.
export function PlWelcome({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<{ log: Log[]; models: PlModel[] }>("welcome");
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("dm");
  if (!data) return <Page><Head title="Bienvenue" sub="" /><Loading err={err} /></Page>;
  const models = data.models.filter((m) => m.on);
  return (
    <Page>
      <Head title="Bienvenue" sub="Un message privé à chaque nouvel abonné." info="Mello repère les arrivées dans les canaux suivis par Tracking (toutes les 3 minutes) et la modèle écrit elle-même au fan, depuis son compte." />
      <IconTabs value={tab} onChange={setTab} tabs={TABS.map(([k, l, I]) => ({ k, l, I }))} />
      {!models.length && tab !== "log" ? <Empty icon={Users} title="Aucune modèle" text="Ajoute d’abord une modèle dans la Planification." action={{ label: "Aller aux modèles", href: "/planning-modeles" }} /> : null}
      {tab === "dm" ? models.map((m) => <DmCard key={m.id} m={m} canEdit={canEdit} reload={reload} />) : null}
      {tab === "accept" ? (
        <>
          <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Accepte toutes seules les demandes en attente sur ses canaux suivis (liens « avec demande »). Le message privé part ensuite comme pour une arrivée normale. <b style={{ color: "var(--sg-warn)" }}>Coupé par défaut</b> : si Moby accepte déjà les demandes, laisse-le coupé.</p>
          {models.map((m) => <AcceptRow key={m.id} m={m} canEdit={canEdit} reload={reload} />)}
        </>
      ) : null}
      {tab === "canal" ? (
        <Empty icon={Hash} title="Pas possible avec le compte de la modèle" text="Un message que seul l’arrivant voit dans le canal demande un bot Telegram administrateur du canal. Mello passe par le compte de la modèle, sans bot : utilise le message privé à la place." />
      ) : null}
      {tab === "log" ? (
        data.log.length ? (
          <section className="sg-card flex flex-col">
            {data.log.map((l) => (
              <div key={l.account_id + "-" + l.user_id} className="flex flex-wrap items-center gap-3 border-t py-2 text-[13px] first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
                <span className="sq-wait" data-tone={l.status === "sent" ? "good" : l.status === "failed" ? "bad" : "warn"}>{l.status === "sent" ? "Envoyé" : l.status === "failed" ? "Échec" : "Passé"}</span>
                <b style={{ color: "var(--sg-hi)" }}>{l.first_name || l.username || l.user_id}</b>
                <span style={{ color: "var(--sg-mute)" }}>{models.find((m) => m.id === l.account_id)?.name} · {l.channel || "canal"}</span>
                <span className="flex-1 text-right text-[12px]" style={{ color: "var(--sg-dim)" }}>{l.error ? l.error + " · " : ""}{new Date(l.at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
              </div>
            ))}
          </section>
        ) : <Empty icon={Activity} title="Aucune activité" text="Les messages de bienvenue envoyés apparaîtront ici." />
      ) : null}
    </Page>
  );
}

function DmCard({ m, canEdit, reload }: { m: PlModel; canEdit: boolean; reload: () => void }) {
  const w = m.welcome || {};
  const [f, setF] = useState({ text: w.text || "Coucou {FAN} 💕 merci de m’avoir rejointe, c’est {NOM} ! Écris-moi ici quand tu veux 😘", delayMin: w.delayMin ?? 2, vaultId: w.vaultId ?? null });
  const [pick, setPick] = useState(false);
  const [ok, setOk] = useState(false);
  const act = useAct();
  const save = (patch: Record<string, unknown>) => act.run("s", () => pl(`model/${m.id}`, { welcome: { ...w, ...f, ...patch } })).then((r) => { if (r) { setOk(true); setTimeout(() => setOk(false), 1500); reload(); } });
  const dis = !canEdit || !!act.busy;
  return (
    <section className="sg-card flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Dot tone={m.tone} /><b className="flex-1 text-[14px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
        {ok ? <span className="sq-wait" data-tone="good"><Check className="mr-1 size-3" />Enregistré</span> : null}
        <button className="sq-switch" data-on={!!w.dm} disabled={dis || !m.channels.length && !w.dm}
          onClick={() => { if (!w.dm && !window.confirm(`Allumer la bienvenue pour ${m.name} ?\n\nChaque nouvel abonné de ses canaux suivis recevra ce message en privé, depuis son compte.`)) return; save({ dm: !w.dm }); }} />
      </div>
      {!m.allChannels.length ? <p className="text-[12.5px]" style={{ color: "var(--sg-warn)" }}>Aucun canal suivi : <PlLink href="/tracking-modeles">suivre ses canaux dans Tracking ›</PlLink></p> : null}
      <label>
        <span className="sq-label">Message</span>
        <textarea className="sq-field" style={{ height: 90, padding: "9px 12px", resize: "vertical" }} value={f.text} disabled={dis} onChange={(e) => setF({ ...f, text: e.target.value })} />
        <div className="flex flex-wrap items-center gap-1"><VarBar onAdd={(v) => setF({ ...f, text: f.text + v })} /><button type="button" className="sq-tag mt-1.5" onClick={() => setF({ ...f, text: f.text + "{FAN}" })}>+ Prénom du fan</button></div>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="w-[170px]"><span className="sq-label">Attendre (minutes)</span><input type="number" min={0} max={1440} className="sq-field" value={f.delayMin} disabled={dis} onChange={(e) => setF({ ...f, delayMin: Number(e.target.value) })} /></label>
        <div className="flex items-center gap-2">
          {f.vaultId ? <span className="sq-tag">Photo jointe <button onClick={() => setF({ ...f, vaultId: null })}><X className="size-3" /></button></span> : null}
          {canEdit ? <button className="sq-tool" onClick={() => setPick(true)}><ImageIcon className="size-4" /> {f.vaultId ? "Changer le média" : "Joindre un média"}</button> : null}
        </div>
        <button className="sq-btn ml-auto" disabled={dis} onClick={() => save({})}>Enregistrer</button>
      </div>
      <p className="text-[12px]" style={{ color: "var(--sg-dim)" }}>Seuls les abonnés arrivés après l’ajout de la modèle à la Planification sont visés, un message par fan au plus, avec une pause entre deux envois (Réglages).</p>
      <Err text={act.err} />
      {pick ? <VaultPicker acc={m.id} kinds={["photo", "video"]} onClose={() => setPick(false)} onPick={(it) => { setPick(false); setF({ ...f, vaultId: it.id }); }} /> : null}
    </section>
  );
}

function AcceptRow({ m, canEdit, reload }: { m: PlModel; canEdit: boolean; reload: () => void }) {
  const act = useAct();
  const on = !!m.welcome?.accept;
  return (
    <section className="sg-card flex items-center gap-3">
      <Dot tone={m.tone} /><b className="flex-1 text-[14px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
      <Err text={act.err} />
      <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{on ? "Accepte les demandes" : "Coupé"}</span>
      <button className="sq-switch" data-on={on} disabled={!canEdit || !!act.busy}
        onClick={() => { if (!on && !window.confirm(`Accepter automatiquement toutes les demandes en attente des canaux de ${m.name} ?`)) return; act.run("a", () => pl(`model/${m.id}`, { welcome: { ...m.welcome, accept: !on } })).then(reload); }} />
    </section>
  );
}
