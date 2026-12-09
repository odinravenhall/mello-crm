"use client";

import { useState } from "react";
import { BarChart3, ListOrdered, Megaphone, MessageSquare, Plus, Search, Trash2 } from "lucide-react";
import { Modal } from "../comptes/Tiles";
import { Chips, Empty, Err, Head, IconTabs, PlLink, Loading, MEDIA, Page, TYPE_LABEL, VarBar, pl, useAct, usePl, type MediaKind, type PlMessage, type PlModel, type PlSettings } from "./PlUi";

const TABS = [
  ["simple", "Messages simples", MessageSquare, "Un texte, avec ou sans média, tiré au hasard pour un moment de la journée."],
  ["promo", "Messages promo", Megaphone, "Un texte suivi de la ligne contact de la modèle (page Modèles), pour envoyer les abonnés en privé."],
  ["poll", "Sondages", BarChart3, "Une question et ses réponses, publiées en sondage Telegram."],
  ["sequence", "Séquences", ListOrdered, "Plusieurs messages envoyés à la suite (texte, photo, vocal, note vidéo) avec une petite pause entre chacun, comme une vraie conversation."],
] as const;
type T = PlMessage["type"];
const NEW: Record<T, string> = { simple: "Nouveau message simple", promo: "Nouveau message promo", poll: "Nouveau sondage", sequence: "Nouvelle séquence" };
type Data = { messages: PlMessage[]; models: PlModel[]; settings: PlSettings };

// Planification → Messages : les textes du quotidien qui font vivre les canaux.
export function PlMessages({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<Data>("messages");
  const [tab, setTab] = useState<T>("simple");
  const [q, setQ] = useState("");
  const [fm, setFm] = useState<number | "">("");
  const [fmo, setFmo] = useState("");
  const [link, setLink] = useState(false);
  const [edit, setEdit] = useState<Partial<PlMessage> | null>(null);
  if (!data) return <Page><Head title="Messages" sub="" /><Loading err={err} /></Page>;
  const models = data.models.filter((m) => m.on);
  const cur = TABS.find((t) => t[0] === tab)!;
  const list = data.messages.filter((m) => m.type === tab
    && (!q || m.text.toLowerCase().includes(q.toLowerCase()))
    && (fm === "" || !m.models.length || m.models.includes(fm))
    && (!fmo || !m.moments.length || m.moments.includes(fmo))
    && (!link || /https?:\/\/|t\.me\//.test(m.text)));
  const nm = (k: string) => data.settings.moments.find((x) => x.key === k)?.name || k;
  return (
    <Page>
      <Head title="Messages" sub="Les textes où la publication automatique pioche au hasard." info="Les textes qui font vivre les canaux. La publication auto en tire un au hasard pour chaque moment ; {NOM} est remplacé par le prénom de chaque modèle.">
        {canEdit ? <button className="sq-btn" onClick={() => setEdit({ type: tab })}><Plus className="size-4" /> {NEW[tab]}</button> : null}
      </Head>
      <IconTabs value={tab} onChange={setTab} tabs={TABS.map(([k, l, I]) => ({ k, l, I, n: data.messages.filter((m) => m.type === k).length }))} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--sg-dim)" }} /><input className="sq-field" style={{ paddingLeft: 36 }} placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="sq-field" style={{ width: "auto" }} value={fm} onChange={(e) => setFm(e.target.value ? Number(e.target.value) : "")}><option value="">Toutes les modèles</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select className="sq-field" style={{ width: "auto" }} value={fmo} onChange={(e) => setFmo(e.target.value)}><option value="">Tous les moments</option>{data.settings.moments.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}</select>
        <button className="sq-tool" data-on={link} onClick={() => setLink(!link)}>Avec lien</button>
      </div>
      {!models.length ? <p className="text-[13px]" style={{ color: "var(--sg-warn)" }}>Ajoute d’abord une modèle (<PlLink href="/planning-modeles">page Modèles</PlLink>) : un message vise au moins une modèle.</p> : null}
      {list.length ? (
        <div className="flex flex-col gap-2">
          {list.map((m) => (
            <button key={m.id} className="sg-card flex flex-col gap-1.5 text-left" style={{ opacity: m.active ? 1 : 0.55 }} onClick={() => canEdit && setEdit(m)}>
              <span className="line-clamp-3 whitespace-pre-wrap text-[13.5px]" style={{ color: "var(--sg-text)" }}>{m.type === "poll" ? `📊 ${m.poll?.question} — ${m.poll?.options.join(" / ")}` : m.text || "(média seul)"}</span>
              <span className="flex flex-wrap gap-1.5">
                <span className="sq-tag">{m.moments.length ? m.moments.map(nm).join(", ") : "À tout moment"}</span>
                <span className="sq-tag">{m.models.length ? m.models.map((id) => data.models.find((x) => x.id === id)?.name || "?").join(", ") : "Toutes les modèles"}</span>
                {m.media !== "none" ? <span className="sq-tag">{MEDIA.find((x) => x[0] === m.media)?.[1]}</span> : null}
                {m.steps ? <span className="sq-tag">{m.steps.length} messages</span> : null}
                {!m.active ? <span className="sq-tag">coupé</span> : null}
                <span className="sq-tag">publié {m.sent} fois</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Empty title={tab === "sequence" ? "Aucune séquence pour l’instant" : `Aucun ${tab === "poll" ? "sondage" : "message " + TYPE_LABEL[tab].toLowerCase()} pour l’instant`} text={cur[3]} icon={cur[2]} action={canEdit ? { label: NEW[tab], onClick: () => setEdit({ type: tab }) } : undefined} />
      )}
      {edit ? <Editor m={edit} data={data} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} /> : null}
    </Page>
  );
}

function Editor({ m, data, onClose, onDone }: { m: Partial<PlMessage>; data: Data; onClose: () => void; onDone: () => void }) {
  const type = m.type || "simple";
  const [f, setF] = useState({
    text: m.text || "", moments: m.moments || [], models: m.models || [], media: (m.media || "none") as MediaKind, active: m.active !== false,
    question: m.poll?.question || "", options: m.poll?.options?.length ? m.poll.options : ["", ""], multiple: !!m.poll?.multiple,
    steps: m.steps?.length ? m.steps : [{ text: "", media: "none" as MediaKind, pause: 8 }, { text: "", media: "none" as MediaKind, pause: 8 }],
  });
  const act = useAct();
  const models = data.models.filter((x) => x.on);
  const save = () => act.run("save", () => pl("message", {
    id: m.id, type, text: f.text, moments: f.moments, models: f.models, media: f.media, active: f.active,
    poll: { question: f.question, options: f.options, multiple: f.multiple }, steps: f.steps,
  })).then((ok) => ok && onDone());
  return (
    <Modal title={`${m.id ? "Modifier" : "Nouveau"} : ${TYPE_LABEL[type].toLowerCase()}`} onClose={onClose} wide>
      <div className="mt-4 flex flex-col gap-4">
        {type === "poll" ? (
          <>
            <label><span className="sq-label">Question</span><input className="sq-field" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></label>
            <div className="flex flex-col gap-1.5">
              <span className="sq-label">Réponses</span>
              {f.options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <input className="sq-field" value={o} placeholder={`Réponse ${i + 1}`} onChange={(e) => setF({ ...f, options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                  {f.options.length > 2 ? <button className="sg-icon-btn" onClick={() => setF({ ...f, options: f.options.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button> : null}
                </div>
              ))}
              {f.options.length < 10 ? <button className="sq-tool self-start" onClick={() => setF({ ...f, options: [...f.options, ""] })}><Plus className="size-4" /> Ajouter une réponse</button> : null}
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.multiple} onChange={(e) => setF({ ...f, multiple: e.target.checked })} /> Plusieurs réponses possibles</label>
            </div>
          </>
        ) : type === "sequence" ? (
          <div className="flex flex-col gap-3">
            {f.steps.map((s, i) => (
              <div key={i} className="rounded-[10px] p-3" style={{ border: "1px solid var(--sg-line)" }}>
                <div className="mb-2 flex items-center gap-2">
                  <b className="flex-1 text-[12.5px]" style={{ color: "var(--sg-hi)" }}>Message {i + 1}</b>
                  {i ? <label className="flex items-center gap-1.5 text-[12px]" style={{ color: "var(--sg-mute)" }}>pause <input type="number" className="sq-field" style={{ height: 30, width: 70 }} value={s.pause} min={2} max={600} onChange={(e) => setF({ ...f, steps: f.steps.map((x, j) => (j === i ? { ...x, pause: Number(e.target.value) } : x)) })} /> s</label> : null}
                  {f.steps.length > 2 ? <button className="sg-icon-btn" onClick={() => setF({ ...f, steps: f.steps.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button> : null}
                </div>
                <textarea className="sq-field" style={{ height: 70, padding: "9px 12px", resize: "vertical" }} value={s.text} placeholder="Texte (facultatif si un média part)" onChange={(e) => setF({ ...f, steps: f.steps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
                <div className="mt-2 flex flex-wrap gap-1.5">{MEDIA.map(([k, l]) => <button key={k} className="sq-chip" data-on={s.media === k} onClick={() => setF({ ...f, steps: f.steps.map((x, j) => (j === i ? { ...x, media: k } : x)) })}>{l}</button>)}</div>
              </div>
            ))}
            {f.steps.length < 10 ? <button className="sq-tool self-start" onClick={() => setF({ ...f, steps: [...f.steps, { text: "", media: "none", pause: 8 }] })}><Plus className="size-4" /> Ajouter un message</button> : null}
          </div>
        ) : (
          <>
            <label>
              <span className="sq-label">Texte</span>
              <textarea className="sq-field" style={{ height: 130, padding: "9px 12px", resize: "vertical" }} value={f.text} placeholder={type === "promo" ? "Coucou c’est {NOM} 💕 je viens de poster un truc que tu vas adorer…" : "Bonne nuit mes chéris 🌙"} onChange={(e) => setF({ ...f, text: e.target.value })} />
              <VarBar onAdd={(v) => setF({ ...f, text: f.text + v })} />
            </label>
            {type === "promo" ? <p className="text-[12px]" style={{ color: "var(--sg-dim)" }}>La ligne contact de la modèle s’ajoute en dessous (page Modèles → Contact).</p> : null}
            <div><span className="sq-label">Média</span><div className="flex flex-wrap gap-1.5">{MEDIA.map(([k, l]) => <button key={k} className="sq-chip" data-on={f.media === k} onClick={() => setF({ ...f, media: k })}>{l}</button>)}</div>
              {f.media !== "none" ? <p className="mt-1 text-[12px]" style={{ color: "var(--sg-dim)" }}>Tiré au hasard dans la banque de la modèle ; une modèle sans ce type de média n’aura pas ce message.</p> : null}</div>
          </>
        )}
        <div><span className="sq-label">Quand l’utiliser</span><Chips all="À tout moment" items={data.settings.moments.map((x) => [x.key, x.name] as [string, string])} value={f.moments} onChange={(v) => setF({ ...f, moments: v })} /></div>
        <div><span className="sq-label">Pour quelles modèles</span><Chips all="Toutes" items={models.map((x) => [x.id, x.name] as [number, string])} value={f.models} onChange={(v) => setF({ ...f, models: v })} /></div>
        {m.id ? <label className="flex items-center gap-3 text-[13px]"><button className="sq-switch" data-on={f.active} onClick={() => setF({ ...f, active: !f.active })} />{f.active ? "Utilisé par le tirage" : "Coupé : plus tiré"}</label> : null}
        <Err text={act.err} />
        <div className="flex flex-wrap justify-end gap-2">
          {m.id ? <button className="sq-btn" data-kind="ghost" disabled={!!act.busy} onClick={() => window.confirm("Supprimer ce message ?") && act.run("rm", () => pl("message", { id: m.id, remove: true })).then((ok) => ok && onDone())}><Trash2 className="size-4" /> Supprimer</button> : null}
          <button className="sq-btn" disabled={!!act.busy} onClick={save}>Enregistrer</button>
        </div>
      </div>
    </Modal>
  );
}
