"use client";

import { useEffect, useState } from "react";
import { Check, Film, Image as ImageIco, Link2, Loader2, Mic, Plus, Trash2, User, Users, Hash, X } from "lucide-react";
import { Thumb, VaultPicker, type VaultItem } from "../medias/vault";
import { Dot, Empty, Err, Head, IconTabs, Loading, Page, PlLink, pl, useAct, usePl, type PlModel, type PlSettings } from "./PlUi";

const TABS = [["profil", "Profil", User], ["canaux", "Canaux", Hash], ["contact", "Contact", Link2], ["media", "Photos et vidéos", ImageIco], ["voice", "Vocaux", Mic], ["round", "Notes vidéo", Film]] as const;
type Tab = (typeof TABS)[number][0];

// Planification → Modèles : une modèle = ses canaux Telegram (suivis dans Tracking), sa ligne contact et sa banque de médias.
export function PlModels({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<{ models: PlModel[]; settings: PlSettings }>("models");
  const [sel, setSel] = useState<number | null>(null);
  const act = useAct();
  if (!data) return <Page><Head title="Modèles" sub="" /><Loading err={err} /></Page>;
  const on = data.models.filter((m) => m.on), off = data.models.filter((m) => !m.on);
  const cur = data.models.find((m) => m.id === sel && m.on) || null;
  return (
    <Page>
      <Head title="Modèles" sub="Chaque modèle a ses canaux, sa galerie et son lien de contact." info="Une modèle, c’est une créatrice avec ses canaux Telegram, sa ligne contact, ses photos, vocaux et notes vidéo. Tout part de son propre compte Telegram, dans les canaux suivis par Tracking qu’on coche ici." />
      <Err text={act.err} />
      {on.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {on.map((m) => (
            <button key={m.id} className="sg-card flex flex-col gap-1.5 text-left" data-on={m.id === sel} style={m.id === sel ? { boxShadow: "0 0 0 2px var(--sg-acc)" } : undefined} onClick={() => setSel(m.id === sel ? null : m.id)}>
              <span className="flex items-center gap-2"><Dot tone={m.tone} /><b className="flex-1 truncate text-[14px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>{m.paused ? <span className="sq-wait" data-tone="warn">en pause</span> : null}</span>
              <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{m.channels.length} canal{m.channels.length > 1 ? "aux" : ""} · {m.bank.media} média{m.bank.media > 1 ? "s" : ""} · {m.bank.voice} vocal{m.bank.voice > 1 ? "s" : ""} · {m.bank.round} note{m.bank.round > 1 ? "s" : ""} vidéo</span>
              {m.problems.length ? <span className="text-[12px]" style={{ color: "var(--sg-warn)" }}>{m.problems.join(" · ")}</span> : null}
            </button>
          ))}
        </div>
      ) : <Empty icon={Users} title="Aucune modèle pour l’instant" text="Choisis un compte Telegram branché ci-dessous pour l’ajouter à la Planification." />}

      {cur ? <Editor key={cur.id} m={cur} canEdit={canEdit} reload={reload} onRemoved={() => { setSel(null); reload(); }} /> : null}

      {off.length && canEdit ? (
        <section className="sg-card">
          <div className="sg-card-head"><div><p className="sg-card-title">Ajouter une modèle</p><p className="sg-card-sub">Les comptes Telegram branchés qui ne sont pas encore dans la Planification</p></div></div>
          <div className="flex flex-col">
            {off.map((m) => (
              <div key={m.id} className="flex items-center gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
                <b className="flex-1 text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{m.name}{m.username ? <span className="ml-2 font-normal" style={{ color: "var(--sg-mute)" }}>@{m.username}</span> : null}</b>
                <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{m.allChannels.length} canal{m.allChannels.length > 1 ? "aux" : ""} suivi{m.allChannels.length > 1 ? "s" : ""}</span>
                <button className="sq-btn" data-kind="ghost" disabled={!!act.busy} onClick={() => act.run("add" + m.id, () => pl(`model/${m.id}`, { channels: m.allChannels.map((c) => c.id) })).then(() => { setSel(m.id); reload(); })}>
                  {act.busy === "add" + m.id ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Ajouter
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </Page>
  );
}

function Editor({ m, canEdit, reload, onRemoved }: { m: PlModel; canEdit: boolean; reload: () => void; onRemoved: () => void }) {
  const [tab, setTab] = useState<Tab>("profil");
  const [f, setF] = useState({ label: m.label, contactLine: m.contactLine || "📩 @" + (m.contactUsername || m.username || "pseudo"), contactUsername: m.contactUsername || m.username || "", contactUrl: m.contactUrl, channels: m.channels });
  const act = useAct();
  const [saved, setSaved] = useState(false);
  const save = (b: Record<string, unknown>) => act.run("save", () => pl(`model/${m.id}`, b)).then((ok) => { if (ok) { setSaved(true); setTimeout(() => setSaved(false), 1500); reload(); } });
  const dis = !canEdit || !!act.busy;
  return (
    <section className="sg-card flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <b className="flex-1 text-[16px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
        {saved ? <span className="sq-wait" data-tone="good"><Check className="mr-1 size-3" />Enregistré</span> : null}
      </div>
      <IconTabs value={tab} onChange={setTab} tabs={TABS.map(([k, l, I]) => ({ k, l, I }))} />

      {tab === "profil" ? (
        <div className="flex flex-col gap-3">
          <label><span className="sq-label">Nom affiché (facultatif)</span><input className="sq-field" value={f.label} disabled={dis} placeholder={m.name} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
          <p className="text-[12px]" style={{ color: "var(--sg-dim)" }}>Le premier mot du nom remplace {"{NOM}"} dans les messages.</p>
          <div className="flex items-center gap-3">
            <button className="sq-switch" data-on={!m.paused} disabled={dis} onClick={() => save({ paused: !m.paused })} />
            <span className="text-[13px]" style={{ color: "var(--sg-text)" }}>{m.paused ? "En pause : pas de tirage ni de publication pour elle" : "Active : tirée chaque jour"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="sq-btn" disabled={dis} onClick={() => save({ label: f.label })}>Enregistrer</button>
            <button className="sq-btn" data-kind="ghost" disabled={dis} onClick={() => window.confirm(`Retirer ${m.name} de la Planification ? Ses posts prévus sont annulés.`) && act.run("rm", () => pl(`model/${m.id}/remove`, {})).then((ok) => ok && onRemoved())}><Trash2 className="size-4" /> Retirer de la Planification</button>
          </div>
        </div>
      ) : null}

      {tab === "canaux" ? (
        <div className="flex flex-col gap-2">
          <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Un post part dans tous les canaux cochés. Seuls les canaux suivis dans Tracking (où son compte est administrateur) apparaissent ici.</p>
          {m.allChannels.length ? m.allChannels.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-[8px] p-2.5" style={{ border: "1px solid var(--sg-line)" }}>
              <input type="checkbox" checked={f.channels.includes(c.id)} disabled={dis} onChange={(e) => setF({ ...f, channels: e.target.checked ? [...f.channels, c.id] : f.channels.filter((x) => x !== c.id) })} />
              <b className="flex-1 text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{c.title}</b>
              <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{c.members.toLocaleString("fr-FR")} abonnés</span>
            </label>
          )) : <p className="text-[13px]" style={{ color: "var(--sg-warn)" }}>Aucun canal suivi pour elle. <PlLink href="/tracking-modeles">Suivre ses canaux dans Tracking ›</PlLink></p>}
          {m.allChannels.length ? <button className="sq-btn self-start" disabled={dis} onClick={() => save({ channels: f.channels })}>Enregistrer</button> : null}
        </div>
      ) : null}

      {tab === "contact" ? (
        <div className="flex flex-col gap-3">
          <label><span className="sq-label">Ligne contact (ajoutée sous chaque message promo)</span><input className="sq-field" value={f.contactLine} disabled={dis} onChange={(e) => setF({ ...f, contactLine: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="sq-label">Pseudo de contact ({"{PSEUDO}"})</span><input className="sq-field" value={f.contactUsername} disabled={dis} placeholder="pseudo" onChange={(e) => setF({ ...f, contactUsername: e.target.value })} /></label>
            <label><span className="sq-label">Lien vers ses messages privés ({"{LIEN}"})</span><input className="sq-field" value={f.contactUrl} disabled={dis} placeholder="https://mellocrm.fun/t/…" onChange={(e) => setF({ ...f, contactUrl: e.target.value })} /></label>
          </div>
          <p className="text-[12px]" style={{ color: "var(--sg-dim)" }}>Astuce : un lien « DM » de Tracking compte qui arrive par la Planification.</p>
          <div>
            <span className="sq-label">Aperçu d’un post promo</span>
            <div className="sq-bubble-me max-w-[360px] whitespace-pre-wrap rounded-[14px] px-3.5 py-2.5 text-[13px]">{`Coucou c’est ${f.label.split(" ")[0] || m.first} 💕 nouveau contenu dispo…\n\n${f.contactLine.replaceAll("{PSEUDO}", "@" + f.contactUsername).replaceAll("{LIEN}", f.contactUrl)}`}</div>
          </div>
          <button className="sq-btn self-start" disabled={dis} onClick={() => save({ contactLine: f.contactLine, contactUsername: f.contactUsername, contactUrl: f.contactUrl })}>Enregistrer</button>
        </div>
      ) : null}

      {tab === "media" || tab === "voice" || tab === "round" ? <Bank acc={m.id} kind={tab} canEdit={canEdit} onChange={reload} /> : null}
      <Err text={act.err} />
    </section>
  );
}

const BANK_TEXT = {
  media: ["Photos et vidéos", "tirées au hasard pour les messages « avec photo ou vidéo »", ["photo", "video"]],
  voice: ["Vocaux", "envoyés comme message vocal dans le canal", ["audio"]],
  round: ["Notes vidéo", "envoyées en vidéo ronde (garde des vidéos carrées et courtes, moins d’une minute)", ["video"]],
} as const;

function Bank({ acc, kind, canEdit, onChange }: { acc: number; kind: "media" | "voice" | "round"; canEdit: boolean; onChange: () => void }) {
  const [items, setItems] = useState<{ id: number; kind: string; vault_id: number; vkind: VaultItem["kind"]; title: string | null; duration: number | null }[] | null>(null);
  const [n, setN] = useState(0);
  const [pick, setPick] = useState(false);
  const act = useAct();
  useEffect(() => { pl<{ items: NonNullable<typeof items> }>(`bank/${acc}`).then((d) => setItems(d.items.filter((i) => i.kind === kind))).catch((e) => act.setErr(e.message)); }, [acc, kind, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const [title, sub, kinds] = BANK_TEXT[kind];
  const change = (b: Record<string, unknown>) => act.run("b", () => pl(`model/${acc}/bank`, { kind, ...b })).then(() => { setN((x) => x + 1); onChange(); });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>{title} de sa banque, {sub}. Ils viennent de ses Médias.</p>
      {items ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
          {items.map((i) => (
            <div key={i.id} className="relative">
              <Thumb acc={acc} it={{ id: i.vault_id, kind: i.vkind, has_thumb: i.vkind !== "audio", duration: i.duration } as VaultItem} />
              {canEdit ? <button className="sg-icon-btn absolute right-1 top-1" style={{ background: "rgb(0 0 0 / 0.6)", color: "#fff" }} title="Retirer de la banque" onClick={() => change({ remove: i.id })}><X className="size-3.5" /></button> : null}
            </div>
          ))}
          {canEdit ? <button className="grid aspect-square place-items-center rounded-[5px]" style={{ border: "1px dashed var(--sg-line2)", color: "var(--sg-mute)" }} onClick={() => setPick(true)}><Plus className="size-5" /></button> : null}
        </div>
      ) : <Loading err={act.err} />}
      <Err text={act.err} />
      {pick ? <VaultPicker acc={acc} title={`Ajouter : ${title}`} kinds={[...kinds]} onClose={() => setPick(false)} onPick={(it) => { setPick(false); change({ add: [it.id] }); }} /> : null}
    </div>
  );
}
