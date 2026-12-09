"use client";

import { useState } from "react";
import { Activity, ImageIcon, Loader2, MessageSquare, Plus, RefreshCw, Rocket, Trash2, Users, X } from "lucide-react";
import { Modal } from "../comptes/Tiles";
import { VaultPicker } from "../medias/vault";
import { Empty, Err, Head, IconTabs, Loading, Page, pl, useAct, usePl, type PlModel } from "./PlUi";

type Promo = { id: number; account_id: number; text: string; vault_id: number | null };
type Swap = { id: number; a: number; b: number; at: string; delete_hours: number; status: string; error: string | null; created_by_name: string | null; posts: { poster: number; star: number; channel: number; id: number; link: number }[] };
type Stat = { poster: number; star: number; channelTitle: string; views: number | null; joins: number };
const ST: Record<string, [string, "good" | "warn" | "bad" | undefined]> = { planned: ["Prévu", undefined], sending: ["En cours", "warn"], sent: ["En ligne", "good"], done: ["Terminé", undefined], failed: ["Échec", "bad"], cancelled: ["Annulé", undefined] };

// Planification → Échanges de pub : deux modèles se font de la pub sur leurs canaux.
export function PlSwaps({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<{ promos: Promo[]; swaps: Swap[]; models: PlModel[] }>("swaps");
  const [tab, setTab] = useState<"messages" | "lancer" | "suivi">("messages");
  const [edit, setEdit] = useState<Partial<Promo> | null>(null);
  if (!data) return <Page><Head title="Échanges de pub" sub="" /><Loading err={err} /></Page>;
  const models = data.models.filter((m) => m.on);
  const nm = (id: number) => data.models.find((m) => m.id === id)?.name || "?";
  return (
    <Page>
      <Head title="Échanges de pub" sub="Deux modèles se font de la pub sur leurs canaux." info="Deux modèles se font de la pub sur leurs canaux : chacune publie le message de présentation de l’autre, avec un lien de suivi Tracking pour compter les arrivées.">
        {canEdit && tab === "messages" ? <button className="sq-btn" onClick={() => setEdit({ account_id: models[0]?.id })} disabled={!models.length}><Plus className="size-4" /> Nouveau message</button> : null}
        {canEdit && tab !== "lancer" ? <button className="sq-btn" data-kind="ghost" onClick={() => setTab("lancer")}><Rocket className="size-4" /> Lancer un échange</button> : null}
      </Head>
      <IconTabs value={tab} onChange={setTab} tabs={[{ k: "messages", l: "Messages", I: MessageSquare }, { k: "lancer", l: "Lancer", I: Rocket }, { k: "suivi", l: "Suivi", I: Activity, n: data.swaps.length }]} />

      {tab === "messages" ? (
        data.promos.length ? (
          <div className="flex flex-col gap-2">
            {data.promos.map((p) => (
              <button key={p.id} className="sg-card flex flex-col gap-1.5 text-left" onClick={() => canEdit && setEdit(p)}>
                <span className="flex gap-1.5"><span className="sq-tag">{nm(p.account_id)}</span>{p.vault_id ? <span className="sq-tag">avec média</span> : null}</span>
                <span className="line-clamp-3 whitespace-pre-wrap text-[13.5px]" style={{ color: "var(--sg-text)" }}>{p.text}</span>
              </button>
            ))}
          </div>
        ) : <Empty icon={MessageSquare} title="Aucun message de présentation" text="Le message qu’une autre modèle publiera pour présenter celle-ci. Le lien de suivi est ajouté dessous tout seul." />
      ) : null}
      {tab === "lancer" ? (models.length < 2 ? <Empty icon={Users} title="Il faut au moins deux modèles" text="Un échange de pub se fait entre deux modèles : ajoute-les d’abord dans la page Modèles." action={{ label: "Aller aux modèles", href: "/planning-modeles" }} /> : <Launch models={models} onDone={() => { setTab("suivi"); reload(); }} />) : null}
      {tab === "suivi" ? (data.swaps.length ? data.swaps.map((s) => <SwapCard key={s.id} s={s} nm={nm} canEdit={canEdit} reload={reload} />) : <Empty icon={Activity} title="Aucun échange pour l’instant" text="Lance un échange : tu suivras ici quand il part, ses vues et ses arrivées." action={{ label: "Lancer un échange", onClick: () => setTab("lancer") }} />) : null}
      {edit ? <PromoEditor p={edit} models={models} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} /> : null}
    </Page>
  );
}

function PromoEditor({ p, models, onClose, onDone }: { p: Partial<Promo>; models: PlModel[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ acc: p.account_id ?? models[0]?.id, text: p.text || "", vaultId: p.vault_id ?? null });
  const [pick, setPick] = useState(false);
  const act = useAct();
  return (
    <Modal title={p.id ? "Modifier la présentation" : "Nouveau message de présentation"} onClose={onClose} wide>
      <div className="mt-4 flex flex-col gap-3">
        {!p.id ? <label><span className="sq-label">Modèle présentée</span><select className="sq-field" value={f.acc} onChange={(e) => setF({ ...f, acc: Number(e.target.value), vaultId: null })}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label> : null}
        <label><span className="sq-label">Texte publié par l’autre modèle</span><textarea className="sq-field" style={{ height: 120, padding: "9px 12px", resize: "vertical" }} value={f.text} placeholder="Allez voir ma copine, elle est trop canon 😍👇" onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
        <div className="flex items-center gap-2">
          {f.vaultId ? <span className="sq-tag">Média joint <button onClick={() => setF({ ...f, vaultId: null })}><X className="size-3" /></button></span> : null}
          <button className="sq-tool" onClick={() => setPick(true)}><ImageIcon className="size-4" /> {f.vaultId ? "Changer le média" : "Joindre une photo ou vidéo"}</button>
        </div>
        <Err text={act.err} />
        <div className="flex justify-end gap-2">
          {p.id ? <button className="sq-btn" data-kind="ghost" onClick={() => act.run("rm", () => pl("promo", { id: p.id, remove: true })).then((ok) => ok && onDone())}><Trash2 className="size-4" /> Supprimer</button> : null}
          <button className="sq-btn" disabled={!!act.busy} onClick={() => act.run("s", () => pl("promo", { id: p.id, acc: f.acc, text: f.text, vaultId: f.vaultId })).then((ok) => ok && onDone())}>Enregistrer</button>
        </div>
      </div>
      {pick && f.acc ? <VaultPicker acc={f.acc} kinds={["photo", "video"]} onClose={() => setPick(false)} onPick={(it) => { setPick(false); setF({ ...f, vaultId: it.id }); }} /> : null}
    </Modal>
  );
}

function Launch({ models, onDone }: { models: PlModel[]; onDone: () => void }) {
  const [f, setF] = useState({ a: models[0].id, b: models[1].id, when: "", deleteHours: 24 });
  const act = useAct();
  return (
    <section className="sg-card flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="sq-label">Modèle A</span><select className="sq-field" value={f.a} onChange={(e) => setF({ ...f, a: Number(e.target.value) })}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label><span className="sq-label">Modèle B</span><select className="sq-field" value={f.b} onChange={(e) => setF({ ...f, b: Number(e.target.value) })}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label><span className="sq-label">Quand (vide = tout de suite)</span><input type="datetime-local" className="sq-field" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} /></label>
        <label><span className="sq-label">Supprimer les posts après (heures, 0 = jamais)</span><input type="number" min={0} max={720} className="sq-field" value={f.deleteHours} onChange={(e) => setF({ ...f, deleteHours: Number(e.target.value) })} /></label>
      </div>
      <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>A publie la présentation de B dans ses canaux cochés, et B celle de A. Chaque post porte un lien d’invitation créé par Tracking sur le premier canal de la modèle présentée.</p>
      <Err text={act.err} />
      <button className="sq-btn self-end" disabled={!!act.busy} onClick={() => window.confirm("Lancer cet échange ? Les posts partiront dans les vrais canaux des deux modèles.") && act.run("go", () => pl("swap", { a: f.a, b: f.b, at: f.when ? new Date(f.when).toISOString() : null, deleteHours: f.deleteHours })).then((ok) => ok && onDone())}>
        {act.busy ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />} Lancer l’échange
      </button>
    </section>
  );
}

function SwapCard({ s, nm, canEdit, reload }: { s: Swap; nm: (id: number) => string; canEdit: boolean; reload: () => void }) {
  const [stats, setStats] = useState<Stat[] | null>(null);
  const act = useAct();
  return (
    <section className="sg-card flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <b className="flex-1 text-[14px]" style={{ color: "var(--sg-hi)" }}>{nm(s.a)} ⇄ {nm(s.b)}</b>
        <span className="sq-wait" data-tone={ST[s.status]?.[1]}>{ST[s.status]?.[0] || s.status}</span>
        <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{new Date(s.at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}{s.delete_hours ? ` · retiré après ${s.delete_hours} h` : ""}</span>
        {s.posts.length ? <button className="sq-tool" onClick={() => act.run("st", async () => setStats((await pl<{ posts: Stat[] }>(`swap/${s.id}`)).posts))}>{act.busy === "st" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Vues et arrivées</button> : null}
        {canEdit && (s.status === "planned" || s.status === "sent") ? <button className="sq-tool" onClick={() => window.confirm(s.status === "sent" ? "Retirer les posts de cet échange des canaux ?" : "Annuler cet échange ?") && act.run("c", () => pl(`swap/${s.id}/cancel`, {})).then(reload)}><X className="size-4" /> {s.status === "sent" ? "Retirer" : "Annuler"}</button> : null}
      </div>
      {s.error ? <p className="text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{s.error}</p> : null}
      {stats ? stats.map((x, i) => (
        <div key={i} className="flex items-center gap-3 text-[12.5px]" style={{ color: "var(--sg-text)" }}>
          <span className="flex-1">{nm(x.poster)} présente {nm(x.star)} dans « {x.channelTitle} »</span>
          <span>{x.views ?? "—"} vues</span><b style={{ color: "var(--sg-hi)" }}>{x.joins} arrivée{x.joins > 1 ? "s" : ""}</b>
        </div>
      )) : null}
      <Err text={act.err} />
    </section>
  );
}
