"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Copy, Eye, FileText, GripVertical, Layers, ListOrdered, StickyNote, Tag, Folder as FolderIcon, FolderInput, FolderPlus, Image as ImageIcon, Loader2, Lock, MessageSquare, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { api, Avatar } from "../conversations/shared";
import { Modal } from "../comptes/Tiles";
import { Thumb, useVault, VaultPicker, type VaultItem } from "../medias/vault";
import { nf, usd } from "@/ui/fmt";
import { useCurModel } from "@/ui/model";

type ModelLite = { id: number; name: string; has_avatar: boolean; stats_at: string | null };
export type Cond = "always" | "paid" | "unpaid";
export type Step = { id?: number; text: string | null; vault_id: number | null; stars: number; cond: Cond; note?: string | null };
type Folder = { id: number; name: string; position: number };
type Script = {
  id: number; folder_id: number | null; name: string; description: string | null; category: string | null; sequence: boolean; created_by_name: string | null; updated_at: string;
  uses: number; done: number; ppv_sent: number; ppv_paid: number; stars: number; buyers: number; steps: Step[];
};
type Data = { folders: Folder[]; scripts: Script[] };

export const COND_LABEL: Record<Cond, string> = {
  always: "Toujours",
  paid: "Seulement si le fan a payé le PPV d’avant",
  unpaid: "Seulement si le fan n’a pas payé le PPV d’avant",
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + " %" : "—");

export function Scripts({ models, canEdit, canVault }: { models: ModelLite[]; canEdit: boolean; canVault: boolean }) {
  const [acc, setAcc] = useCurModel(models);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [folder, setFolder] = useState<number | "all" | "none">("all");
  const [edit, setEdit] = useState<Script | "new" | null>(null);
  const [stats, setStats] = useState<Script | null>(null);
  const [copy, setCopy] = useState<Script | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    if (!acc) return;
    try {
      setData(await api<Data>(`scripts/${acc}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [acc]);
  useEffect(() => { setData(null); setFolder("all"); load(); }, [load]);

  if (!models.length) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
        <p className="sq-eyebrow">Chatting</p>
        <h1 className="sq-h1 mt-1">Scripts</h1>
        <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle ne t’est attribuée.</p>
      </div>
    );
  }

  const folders = data?.folders ?? [];
  const all = data?.scripts ?? [];
  // L'éditeur s'ouvre dans la page, le menu de gauche reste visible (comme Moby).
  if (edit && acc) {
    return <Editor acc={acc} script={edit === "new" ? null : edit} folders={folders} categories={[...new Set(all.map((s) => s.category).filter(Boolean) as string[])]}
      defFolder={typeof folder === "number" ? folder : null} canVault={canVault} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />;
  }
  const shown = all.filter((s) => (folder === "all" || (folder === "none" ? !s.folder_id : s.folder_id === folder)) && (!q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase())));
  const tot = all.reduce((a, s) => ({ uses: a.uses + s.uses, buyers: a.buyers + s.buyers, stars: a.stars + s.stars }), { uses: 0, buyers: 0, stars: 0 });

  async function folderAct(body: Record<string, unknown>) {
    await api(`scripts/${acc}/folder`, body).catch((e) => alert((e as Error).message));
    load();
  }
  async function remove(s: Script) {
    if (!confirm(`Supprimer le script « ${s.name} » ? Ses statistiques partent avec lui. Ce qui a déjà été envoyé aux fans reste chez eux.`)) return;
    await api(`scripts/${acc}/${s.id}/remove`, {}).catch((e) => alert((e as Error).message));
    load();
  }
  async function move(s: Script, to: string) {
    await api(`scripts/${acc}/${s.id}/move`, { folder: to || null }).catch((e) => alert((e as Error).message));
    load();
  }

  const fStat = (list: Script[]) => list.reduce((x, s) => ({ n: x.n + 1, uses: x.uses + s.uses, buyers: x.buyers + s.buyers, stars: x.stars + s.stars }), { n: 0, uses: 0, buyers: 0, stars: 0 });
  const FolderRow = ({ id, name, list, actions }: { id: number | "all" | "none"; name: string; list: Script[]; actions?: React.ReactNode }) => {
    const t = fStat(list);
    return (
      <button className="group flex w-full flex-col gap-1 rounded-[12px] px-3 py-2.5 text-left" data-on={folder === id}
        style={{ background: folder === id ? "rgb(var(--sg-acc-rgb) / 0.14)" : "transparent", border: "1px solid " + (folder === id ? "rgb(var(--sg-acc-rgb) / 0.35)" : "transparent") }}
        onClick={() => setFolder(id)}>
        <span className="flex items-center gap-2">
          <FolderIcon className="size-4 shrink-0" style={{ color: folder === id ? "var(--sg-acc-soft)" : "var(--sg-mute)" }} />
          <b className="min-w-0 flex-1 truncate text-[13px]" style={{ color: "var(--sg-hi)" }}>{name}</b>
          {actions ? <span className="hidden items-center gap-0.5 group-hover:flex">{actions}</span> : null}
          <span className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{t.n}</span>
        </span>
        <span className="flex gap-2.5 pl-6 font-mono text-[10.5px]" style={{ color: "var(--sg-dim)" }}>
          <span>{nf(t.uses)} envois</span><span>{pct(t.buyers, t.uses)}</span><span>{usd(t.stars)}</span><span>{nf(t.stars)} ⭐</span>
        </span>
      </button>
    );
  };

  if (data && !all.length) {
    return (
      <div className="grid min-h-full place-items-center px-4 py-10 md:px-8">
        <div className="sg-card mv-sheet flex w-full max-w-[520px] flex-col items-center gap-5 text-center" style={{ padding: 32 }}>
          <span className="grid size-14 place-items-center rounded-[18px] text-white" style={{ background: "var(--sg-grad)" }}><FileText className="size-7" /></span>
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: "var(--sg-hi)" }}>Bienvenue dans Scripts</h1>
            <p className="mx-auto mt-1.5 max-w-[400px] text-[13px]" style={{ color: "var(--sg-mute)" }}>Des conversations prêtes à dérouler : le chatteur lance un script dans le chat, relit chaque étape, puis l’envoie au fan.</p>
          </div>
          <div className="flex w-full flex-col gap-2 text-left">
            {([[MessageSquare, "Écris les étapes", "Un message d’accroche, une photo gratuite, puis un PPV ⭐."], [FolderIcon, "Range en dossiers", "Accueil, relance, customs… chacun garde ses chiffres."], [Layers, "Lance depuis le chat", "Le bouton Scripts de la saisie déroule le script."]] as const).map(([I, t, d]) => (
              <div key={t} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5" style={{ background: "rgb(var(--sg-ink) / 0.03)", border: "1px solid var(--sg-line)" }}>
                <span className="grid size-8 shrink-0 place-items-center rounded-[10px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}><I className="size-4" /></span>
                <span><b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>{t}</b><span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{d}</span></span>
              </div>
            ))}
          </div>
          {canEdit ? <button className="sq-btn w-full justify-center" onClick={() => setEdit("new")}><Plus className="size-4" /> Créer un Script</button> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sq-h1">Scripts</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>
            {nf(all.length)} script{all.length > 1 ? "s" : ""} · {nf(tot.uses)} envois · {pct(tot.buyers, tot.uses)} de conversion · {nf(tot.stars)} ⭐ ({usd(tot.stars)})
          </p>
        </div>
        {canEdit ? <button className="sq-btn" onClick={() => setEdit("new")}><Plus className="size-4" /> Nouveau Script</button> : null}
      </div>

      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        <aside className="sg-card flex flex-col gap-1 self-start" style={{ padding: 10 }}>
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            <p className="text-[11px] font-semibold tracking-[0.12em]" style={{ color: "var(--sg-dim)" }}>DOSSIERS</p>
            {canEdit ? <button className="sg-icon-btn" title="Nouveau dossier" onClick={() => { const name = prompt("Nom du dossier (ex. Accueil, Relance, Customs)"); if (name?.trim()) folderAct({ name }); }}><FolderPlus className="size-4" /></button> : null}
          </div>
          <input className="sq-field mb-1" style={{ height: 32 }} placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
          <FolderRow id="all" name="Tous les scripts" list={all} />
          {all.some((s) => !s.folder_id) ? <FolderRow id="none" name="Sans dossier" list={all.filter((s) => !s.folder_id)} /> : null}
          {folders.map((f) => (
            <FolderRow key={f.id} id={f.id} name={f.name} list={all.filter((s) => s.folder_id === f.id)} actions={canEdit ? (
              <>
                <span role="button" className="sg-icon-btn" style={{ width: 22, height: 22 }} title="Renommer"
                  onClick={(e) => { e.stopPropagation(); const name = prompt("Nouveau nom", f.name); if (name?.trim()) folderAct({ id: f.id, name }); }}><Pencil className="size-3" /></span>
                <span role="button" className="sg-icon-btn" style={{ width: 22, height: 22 }} title="Supprimer"
                  onClick={(e) => { e.stopPropagation(); if (confirm(`Supprimer le dossier « ${f.name} » ? Ses scripts restent, sans dossier.`)) { folderAct({ id: f.id, remove: true }); setFolder("all"); } }}><Trash2 className="size-3" /></span>
              </>
            ) : null} />
          ))}
        </aside>

        <section className="min-w-0">
          {err ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {!data && !err ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
          {data && !shown.length ? (
            <div className="grid place-items-center rounded-[16px] border border-dashed px-6 py-16 text-center" style={{ borderColor: "var(--sg-line2)" }}>
              <p className="text-[13.5px]" style={{ color: "var(--sg-hi)" }}>Aucun script ici.</p>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((s) => {
              const ppv = s.steps.filter((x) => x.stars > 0).length;
              const fName = folders.find((f) => f.id === s.folder_id)?.name;
              return (
                <div key={s.id} className="sg-card group flex flex-col gap-2.5" style={{ padding: 16 }}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{s.name}</p>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}><FolderIcon className="size-3" /> {fName || "Sans dossier"}{s.category ? <><Tag className="ml-1.5 size-3" />{s.category}</> : null}</p>
                    </div>
                    {s.sequence ? <span className="sq-tag" style={{ color: "#F59E0B", background: "rgb(245 158 11 / 0.12)" }} title="Les étapes s’enchaînent dans l’ordre">Séquence</span> : <span className="sq-tag" title="Le chatteur choisit l’étape">Libre</span>}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {s.steps.slice(0, 3).map((st, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[12px]" style={{ background: "rgb(var(--sg-ink) / 0.04)" }}>
                        <span className="grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold" style={{ background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)" }}>{i + 1}</span>
                        {st.vault_id ? <ImageIcon className="size-3.5 shrink-0" style={{ color: "var(--sg-mute)" }} /> : null}
                        <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{st.text || (st.vault_id ? "Média" : "—")}</span>
                        {st.stars ? <span className="shrink-0 font-mono text-[11px]" style={{ color: "var(--sg-warn, #f59e0b)" }}>{st.stars} ⭐</span> : null}
                      </div>
                    ))}
                    {s.steps.length > 3 ? <p className="pl-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>+{s.steps.length - 3} étape{s.steps.length - 3 > 1 ? "s" : ""}</p> : null}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
                    <span className="sq-tag">{s.steps.length} étape{s.steps.length > 1 ? "s" : ""}</span>
                    {ppv ? <span className="sq-tag" style={{ color: "var(--sg-acc-soft)" }}>PPV</span> : null}
                    <span className="sq-tag">Utilisé {nf(s.uses)}x</span>
                    {s.stars ? <span className="sq-tag" style={{ color: "var(--sg-pos)" }}>{nf(s.stars)} ⭐</span> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 border-t pt-2" style={{ borderColor: "var(--sg-line)" }}>
                    <button className="sq-tool" onClick={() => setStats(s)} title="Statistiques"><BarChart3 className="size-4" /></button>
                    {canEdit ? (
                      <>
                        <button className="sq-tool" onClick={() => setEdit(s)}><Pencil className="size-4" /> Modifier</button>
                        <button className="sq-tool" onClick={() => setCopy(s)} title="Copier vers une modèle"><Copy className="size-4" /></button>
                        {folders.length ? (
                          <label className="sq-tool cursor-pointer" title="Ranger dans un dossier">
                            <FolderInput className="size-4" />
                            <select className="w-[70px] cursor-pointer bg-transparent outline-none" value={s.folder_id ?? ""} onChange={(e) => move(s, e.target.value)}>
                              <option value="">Sans dossier</option>
                              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                            </select>
                          </label>
                        ) : null}
                        <span className="flex-1" />
                        <button className="sq-tool" onClick={() => remove(s)} title="Supprimer"><Trash2 className="size-4" /></button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {stats && acc ? <Stats acc={acc} s={stats} onClose={() => setStats(null)} /> : null}
      {copy && acc ? <CopyTo acc={acc} s={copy} models={models} onClose={() => setCopy(null)} onDone={(to) => { setCopy(null); if (to !== acc) setAcc(to); else load(); }} /> : null}
    </div>
  );
}

function Kpi({ l, v, hint }: { l: string; v: string; hint?: string }) {
  return (
    <div className="sg-card" style={{ padding: "14px 16px" }}>
      <p className="text-[12px] font-semibold" style={{ color: "var(--sg-mute)" }}>{l}</p>
      <p className="mt-1 font-mono text-[20px] font-bold tabular-nums" style={{ color: "var(--sg-hi)" }}>{v}</p>
      {hint ? <p className="mt-0.5 truncate text-[11px]" style={{ color: "var(--sg-dim)" }}>{hint}</p> : null}
    </div>
  );
}
function Mini({ l, v, good }: { l: string; v: string; good?: boolean }) {
  return (
    <span className="flex flex-col items-end">
      <b className="text-[13px] tabular-nums" style={{ color: good ? "var(--sg-good)" : "var(--sg-hi)" }}>{v}</b>
      <span className="text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{l}</span>
    </span>
  );
}
function FolderBtn({ on, onClick, name, n, actions }: { on: boolean; onClick: () => void; name: string; n: number; actions?: React.ReactNode }) {
  return (
    <button className="group flex h-9 items-center gap-2 rounded-[4px] px-2.5 text-left text-[13px] font-semibold" onClick={onClick}
      style={{ background: on ? "rgb(var(--sg-acc-rgb) / 0.1)" : undefined, color: on ? "var(--sg-acc)" : "var(--sg-text)", boxShadow: on ? "inset 2px 0 0 var(--sg-acc)" : undefined }}>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {actions ? <span className="hidden items-center group-hover:flex">{actions}</span> : null}
      <span className="font-mono text-[11px]" style={{ color: "var(--sg-dim)" }}>{n}</span>
    </button>
  );
}

const PRICES = [100, 250, 500, 1000];
type Kind = "msg" | "media" | "ppv";
type EStep = Step & { kind: Kind };
const kindOf = (s: Step): Kind => (s.stars > 0 ? "ppv" : s.vault_id ? "media" : "msg");
const KIND: Record<Kind, { label: string; hint: string; icon: React.ElementType; color: string }> = {
  msg: { label: "Message", hint: "Texte simple", icon: MessageSquare, color: "#6366F1" },
  media: { label: "Média", hint: "Photo ou vidéo", icon: ImageIcon, color: "#06B6D4" },
  ppv: { label: "PPV", hint: "Média payant", icon: Star, color: "#F59E0B" },
};

/** Écrire ou modifier un script, dans la page comme Moby (le menu reste visible) : les étapes au milieu, l'aperçu du fan à droite. */
function Editor({ acc, script, folders, categories, defFolder, canVault, onClose, onSaved }: {
  acc: number; script: Script | null; folders: Folder[]; categories: string[]; defFolder: number | null; canVault: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [cat, setCat] = useState(script?.category ?? "");
  const [seq, setSeq] = useState(script?.sequence ?? true);
  const [ask, setAsk] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [notes, setNotes] = useState<Set<number>>(new Set());
  const [name, setName] = useState(script?.name ?? "");
  const [desc, setDesc] = useState(script?.description ?? "");
  const [fold, setFold] = useState<string>(String(script ? script.folder_id ?? "" : defFolder ?? ""));
  const [steps, setSteps] = useState<EStep[]>(script?.steps.map((s) => ({ ...s, kind: kindOf(s) })) ?? []);
  const [dirty, setDirty] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { data: vault } = useVault(canVault ? acc : null);
  const itemOf = (id: number | null) => (id ? vault?.items.find((i) => i.id === id) ?? null : null);

  const touch = () => setDirty(true);
  const set = (i: number, patch: Partial<EStep>) => { touch(); setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x))); };
  // Glisser une étape pour la ranger ailleurs.
  const moveTo = (i: number, j: number) => { if (i === j) return; touch(); setSteps((s) => { const c = [...s]; const [x] = c.splice(i, 1); c.splice(j, 0, x); return c; }); };
  function grab(e: React.PointerEvent, i: number) {
    e.preventDefault();
    setDrag(i); setOver(i);
    let to = i;
    const move = (ev: PointerEvent) => {
      const el = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest("[data-step]");
      if (el) { to = Number(el.getAttribute("data-step")); setOver(to); }
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
      moveTo(i, to); setDrag(null); setOver(null);
    };
    document.body.style.cursor = "grabbing";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  const add = (kind: Kind) => { touch(); setSteps((s) => [...s, { kind, text: "", vault_id: null, stars: kind === "ppv" ? 250 : 0, cond: "always" }]); if (kind !== "msg" && canVault) setPick(steps.length); };
  const hasPpv = steps.some((s) => s.kind === "ppv");

  function close() {
    if (dirty) return setAsk(true);
    onClose();
  }
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const bad = steps.findIndex((s) => s.kind !== "msg" && !s.vault_id);
      if (bad >= 0) throw new Error(`Étape ${bad + 1} : choisis le média`);
      if (!steps.length) throw new Error("Ajoute au moins une étape");
      await api(`scripts/${acc}/save`, { id: script?.id, name, description: desc, category: cat, sequence: seq, folder: fold || null, steps: steps.map(({ kind, ...x }) => ({ ...x, stars: kind === "ppv" ? x.stars : 0 })) });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ background: "var(--sg-bg)" }}>
      <header className="flex flex-wrap items-center gap-3 border-b px-6 py-3" style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
        <div className="min-w-[260px] flex-1">
          <input className="w-full bg-transparent text-[20px] font-semibold outline-none" style={{ color: "var(--sg-hi)" }} value={name} onChange={(e) => { setName(e.target.value); touch(); }}
            placeholder="Nom du script, ex : Séquence d’accueil" autoFocus={!script} />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]" style={{ color: "var(--sg-mute)" }}>
            <span>{steps.length ? `${steps.length} étape${steps.length > 1 ? "s" : ""}` : "Aucune étape"}</span>
            {hasPpv ? <span className="sq-tag" style={{ color: "#F59E0B", background: "rgb(245 158 11 / 0.14)" }}>PPV ⭐</span> : null}
            <span>Dossier</span>
            <select className="sq-field" style={{ height: 26, width: "auto", fontSize: 12, padding: "0 8px" }} value={fold} onChange={(e) => { setFold(e.target.value); touch(); }}>
              <option value="">Sans dossier</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <span className="flex items-center gap-1"><Tag className="size-3" />Catégorie</span>
            <input className="sq-field" style={{ height: 26, width: 140, fontSize: 12 }} list="script-cats" value={cat} maxLength={40} onChange={(e) => { setCat(e.target.value); touch(); }} placeholder="ex. Accueil" />
            <datalist id="script-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            <input className="sq-field" style={{ height: 26, width: 240, fontSize: 12 }} value={desc} onChange={(e) => { setDesc(e.target.value); touch(); }} placeholder="Quand l’utiliser (pour l’équipe)" />
          </div>
        </div>
        <button className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors" onClick={() => { setSeq(!seq); touch(); }}
          title={seq ? "Les étapes s’enchaînent : le CRM propose la suivante" : "Le chatteur choisit l’étape à envoyer"}
          style={{ background: seq ? "rgb(245 158 11 / 0.14)" : "var(--sg-s2)", color: seq ? "#F59E0B" : "var(--sg-mute)" }}>
          <ListOrdered className="size-3.5" />Séquence
          <span className="relative h-[16px] w-7 rounded-full transition-colors" style={{ background: seq ? "#F59E0B" : "var(--sg-s3)" }}>
            <span className="absolute top-[2px] size-3 rounded-full bg-white transition-all" style={{ left: seq ? 13 : 2 }} />
          </span>
        </button>
        {dirty ? <span className="flex items-center gap-1.5 text-[12px]" style={{ color: "#F59E0B" }}><span className="size-1.5 rounded-full" style={{ background: "#F59E0B" }} />Modifications non enregistrées</span> : null}
        <button className="sq-btn" disabled={busy || !name.trim()} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}{script ? "Enregistrer" : "Créer le script"}</button>
        <button className="sg-icon-btn" onClick={close} title="Fermer"><X className="size-4" /></button>
      </header>
      {err ? <p className="px-6 py-2 text-[12.5px]" style={{ color: "var(--sg-neg)", background: "rgb(239 68 68 / 0.08)" }}>{err}</p> : null}

      <div className="flex min-h-0 flex-1">
        <div className="sq-scroll min-w-0 flex-1 overflow-y-auto px-4 py-5">
          {!steps.length ? (
            <div className="mx-auto mt-[12vh] max-w-[460px] text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}><MessageSquare className="size-6" /></span>
              <p className="mt-4 text-[16px] font-semibold" style={{ color: "var(--sg-hi)" }}>Commence ton script</p>
              <p className="mt-1 text-[13px]" style={{ color: "var(--sg-mute)" }}>Un script est une suite de messages envoyés au fan, étape par étape. Ajoute ta première étape :</p>
              <div className="mt-5 grid grid-cols-3 gap-3">
                {(Object.keys(KIND) as Kind[]).map((k) => {
                  const K = KIND[k];
                  return (
                    <button key={k} onClick={() => add(k)} disabled={k !== "msg" && !canVault} className="flex flex-col items-center gap-1.5 rounded-[16px] px-3 py-5"
                      style={{ background: "var(--sg-s1)", border: `1px solid ${k === "ppv" ? "rgb(245 158 11 / 0.35)" : "var(--sg-line)"}` }}>
                      <span className="grid size-10 place-items-center rounded-[12px]" style={{ background: K.color + "22", color: K.color }}><K.icon className="size-4" /></span>
                      <b className="text-[13.5px]" style={{ color: "var(--sg-hi)" }}>+ {K.label}{k === "ppv" ? " ⭐" : ""}</b>
                      <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{K.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-[580px] flex-col gap-3">
              {steps.map((s, i) => {
                const K = KIND[s.kind];
                const it = itemOf(s.vault_id);
                return (
                  <div key={i} data-step={i} className="group rounded-[16px] transition-[opacity,box-shadow]"
                    style={{ background: "var(--sg-s1)", border: `1px solid ${s.kind === "ppv" ? "rgb(245 158 11 / 0.45)" : "var(--sg-line)"}`, opacity: drag === i ? 0.45 : 1,
                      boxShadow: over === i && drag !== null && drag !== i ? "0 0 0 2px var(--sg-acc)" : undefined }}>
                    <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: "var(--sg-line)" }}>
                      <span onPointerDown={(e) => grab(e, i)}
                        className="-ml-1 cursor-grab touch-none active:cursor-grabbing" title="Glisser pour déplacer l’étape" style={{ color: "var(--sg-dim)" }}><GripVertical className="size-4" /></span>
                      <span className="grid size-5 place-items-center rounded-full text-[11px] font-bold" style={{ background: K.color + "26", color: K.color }}>{i + 1}</span>
                      <K.icon className="size-3.5" style={{ color: K.color }} />
                      <b className="text-[13px]" style={{ color: s.kind === "ppv" ? "#F59E0B" : "var(--sg-hi)" }}>{K.label}</b>
                      {i > 0 ? (
                        <select className="sq-field ml-1" style={{ height: 24, width: "auto", fontSize: 11.5, padding: "0 6px" }} value={s.cond} onChange={(e) => set(i, { cond: e.target.value as Cond })} title="Quand cette étape s’applique">
                          {(Object.keys(COND_LABEL) as Cond[]).map((c) => <option key={c} value={c}>{COND_LABEL[c]}</option>)}
                        </select>
                      ) : null}
                      <span className="flex-1" />
                      <span className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button className="sg-icon-btn" style={{ width: 26, height: 26 }} onClick={() => { touch(); setSteps((x) => [...x.slice(0, i + 1), { ...s }, ...x.slice(i + 1)]); }} title="Dupliquer"><Copy className="size-3.5" /></button>
                      <button className="sg-icon-btn" style={{ width: 26, height: 26 }} onClick={() => { touch(); setSteps((x) => x.filter((_, j) => j !== i)); }} title="Retirer l’étape"><Trash2 className="size-3.5" /></button>
                      </span>
                    </div>
                    <div className="p-3">
                      <textarea className="sq-field" style={{ height: s.kind === "msg" ? 70 : 46, padding: "9px 12px", resize: "vertical", fontSize: 13.5 }} value={s.text ?? ""} maxLength={4096}
                        onChange={(e) => set(i, { text: e.target.value })}
                        placeholder={s.kind === "msg" ? "Écris ton message… (ex : Hey {prenom} 😏 j’ai pensé à toi…)" : "Légende du média (facultatif)…"} />
                      {s.kind !== "msg" ? (
                        <div className="mt-2 flex items-center gap-3">
                          {s.vault_id ? (
                            <button onClick={() => canVault && setPick(i)} title="Changer de média" className="shrink-0">
                              {it ? <Thumb acc={acc} it={it} size={72} /> : <span className="grid size-[72px] place-items-center rounded-[8px] text-[10.5px]" style={{ background: "var(--sg-s3)", color: "var(--sg-mute)" }}>Média #{s.vault_id}</span>}
                            </button>
                          ) : null}
                          <button className="flex flex-1 items-center justify-center gap-2 rounded-[10px] py-3 text-[13px] font-semibold" disabled={!canVault} onClick={() => setPick(i)}
                            style={{ border: `1px dashed ${s.kind === "ppv" ? "rgb(245 158 11 / 0.5)" : "var(--sg-line2)"}`, color: s.kind === "ppv" ? "#F59E0B" : "var(--sg-text)" }}>
                            <FolderInput className="size-4" />{s.vault_id ? "Changer de média" : "Choisir dans les Médias"}
                          </button>
                        </div>
                      ) : null}
                      {s.kind === "ppv" ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 flex items-center gap-1 text-[12px] font-semibold" style={{ color: "#F59E0B" }}><Star className="size-3.5" /> Prix</span>
                          {PRICES.map((p) => <button key={p} className="sq-chip" data-on={s.stars === p} onClick={() => set(i, { stars: p })}>{p} ⭐</button>)}
                          <input className="sq-field" style={{ width: 90, height: 28, fontSize: 12.5 }} type="number" min={1} max={10000} placeholder="Autre" value={PRICES.includes(s.stars) ? "" : s.stars || ""}
                            onChange={(e) => set(i, { stars: Math.max(1, Math.min(10000, Number(e.target.value) || 1)) })} />
                        </div>
                      ) : null}
                      {s.kind !== "msg" && !s.vault_id ? <p className="mt-2 text-[11.5px]" style={{ color: s.kind === "ppv" ? "#F59E0B" : "var(--sg-mute)" }}>Ajoute le média {s.kind === "ppv" ? "que le fan devra payer pour débloquer" : "à envoyer"}.</p> : null}
                      {s.note || notes.has(i) ? (
                        <div className="mt-2.5 flex items-start gap-2 rounded-[10px] px-2.5 py-2" style={{ background: "rgb(245 158 11 / 0.08)", border: "1px dashed rgb(245 158 11 / 0.35)" }}>
                          <StickyNote className="mt-0.5 size-3.5 shrink-0" style={{ color: "#F59E0B" }} />
                          <textarea className="min-h-[20px] flex-1 resize-none bg-transparent text-[12.5px] outline-none" rows={1} maxLength={500} autoFocus={!s.note} value={s.note ?? ""}
                            onChange={(e) => set(i, { note: e.target.value })} placeholder="Note interne pour le chatteur (le fan ne la voit jamais)" style={{ color: "var(--sg-text)", fieldSizing: "content" } as React.CSSProperties} />
                          <button className="sg-icon-btn" style={{ width: 20, height: 20 }} title="Retirer la note" onClick={() => { set(i, { note: null }); setNotes((n) => { const c = new Set(n); c.delete(i); return c; }); }}><X className="size-3" /></button>
                        </div>
                      ) : (
                        <button className="mt-2 flex items-center gap-1.5 text-[11.5px] opacity-70 transition-opacity hover:opacity-100" style={{ color: "var(--sg-mute)" }} onClick={() => setNotes((n) => new Set(n).add(i))}>
                          <StickyNote className="size-3" />Ajouter une note interne
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(KIND) as Kind[]).map((k) => (
                  <button key={k} onClick={() => add(k)} disabled={k !== "msg" && !canVault} className="flex items-center justify-center gap-1.5 rounded-[12px] py-2.5 text-[13px] font-semibold"
                    style={{ background: "var(--sg-s1)", border: `1px ${k === "ppv" ? "dashed rgb(245 158 11 / 0.5)" : "solid var(--sg-line)"}`, color: k === "ppv" ? "#F59E0B" : "var(--sg-text)" }}>
                    <Plus className="size-3.5" />{KIND[k].label}{k === "ppv" ? " ⭐" : ""}
                  </button>
                ))}
              </div>
              <p className="rounded-[12px] px-3 py-2.5 text-[12px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.07)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.2)", color: "var(--sg-mute)" }}>
                Variable disponible : <b className="font-mono" style={{ color: "var(--sg-acc-soft)" }}>{"{prenom}"}</b>, remplacée par le prénom du fan à l’envoi. Le chatteur peut retoucher chaque message avant de l’envoyer.
              </p>
            </div>
          )}
        </div>

        <aside className="hidden w-[360px] shrink-0 flex-col border-l lg:flex" style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
          <p className="flex items-center gap-2 border-b px-4 py-3 text-[12.5px] font-semibold" style={{ borderColor: "var(--sg-line)", color: "var(--sg-mute)" }}><Eye className="size-4" style={{ color: "var(--sg-acc-soft)" }} />Aperçu — ce que le fan verra</p>
          <div className="sq-scroll flex flex-1 flex-col gap-2 overflow-y-auto p-4">
            {!steps.length ? <p className="m-auto max-w-[220px] text-center text-[12.5px]" style={{ color: "var(--sg-dim)" }}>Les messages de ton script apparaîtront ici comme dans une vraie conversation Telegram.</p> : null}
            {steps.map((s, i) => {
              const it = itemOf(s.vault_id);
              const txt = (s.text || "").replaceAll("{prenom}", "Thomas").trim();
              return (
                <div key={i} className="flex flex-col items-end gap-1">
                  <span className="text-[10.5px]" style={{ color: "var(--sg-dim)" }}>Étape {i + 1}{s.kind === "ppv" ? " ⭐" : ""}{i > 0 && s.cond !== "always" ? ` · ${s.cond === "paid" ? "s’il a payé" : "s’il n’a pas payé"}` : ""}</span>
                  {s.kind !== "msg" && it ? (
                    <div className="relative w-[200px] overflow-hidden rounded-[14px]">
                      <div style={{ filter: s.kind === "ppv" ? "blur(14px)" : undefined }}><Thumb acc={acc} it={it} size={200} /></div>
                      {s.kind === "ppv" ? <span className="absolute inset-0 grid place-items-center"><span className="flex items-center gap-1 rounded-full px-3 py-1 text-[12.5px] font-bold text-white" style={{ background: "rgb(0 0 0 / 0.55)" }}><Lock className="size-3.5" />{s.stars} ⭐</span></span> : null}
                    </div>
                  ) : null}
                  {txt ? <p className="max-w-[260px] whitespace-pre-wrap rounded-[16px] rounded-br-[5px] px-3.5 py-2 text-[13px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.9)", color: "#fff" }}>{txt}</p>
                    : s.kind === "msg" || !it ? <p className="rounded-[12px] px-3 py-1.5 text-[12px] italic" style={{ color: "var(--sg-dim)", border: "1px dashed var(--sg-line2)" }}>Étape vide — ajoute du contenu</p> : null}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
      {pick !== null ? (
        <VaultPicker acc={acc} title={`Média de l’étape ${pick + 1}`} kinds={steps[pick]?.kind === "ppv" ? ["photo", "video"] : undefined} onClose={() => setPick(null)}
          onPick={(it: VaultItem) => { set(pick, { vault_id: it.id }); setPick(null); }} />
      ) : null}
      {ask ? (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && setAsk(false)}>
          <div className="w-full max-w-[380px] rounded-[20px] p-6 text-center" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}>
            <span className="mx-auto grid size-12 place-items-center rounded-full" style={{ background: "rgb(239 68 68 / 0.14)", color: "var(--sg-neg)" }}><Trash2 className="size-5" /></span>
            <p className="mt-3 text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>Fermer sans enregistrer ?</p>
            <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Les modifications de ce script seront perdues.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button className="sq-btn justify-center" data-kind="ghost" autoFocus onClick={() => setAsk(false)}>Annuler</button>
              <button className="sq-btn justify-center" style={{ background: "var(--sg-neg)" }} onClick={onClose}>Fermer sans enregistrer</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type StatsData = {
  steps: { id: number; position: number; sent: number; ppv_sent: number; ppv_paid: number; stars: number }[];
  runs: { id: number; user_id: string; step: number; status: string; started_by_name: string | null; started_at: string; updated_at: string; fan: string; stars: number }[];
};

/** Combien de fans arrivent à chaque étape, et ce que rapporte chaque PPV. */
function Stats({ acc, s, onClose }: { acc: number; s: Script; onClose: () => void }) {
  const [d, setD] = useState<StatsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<StatsData>(`scripts/${acc}/${s.id}/stats`).then(setD).catch((e) => setErr((e as Error).message)); }, [acc, s.id]);
  const max = Math.max(1, ...(d?.steps ?? []).map((x) => x.sent));
  const STATUS: Record<string, [string, string]> = { active: ["En cours", "var(--sg-acc)"], paused: ["En pause", "var(--sg-warn)"], done: ["Fini", "var(--sg-mute)"] };
  return (
    <Modal title={s.name} onClose={onClose} wide>
      <div className="mt-4 grid grid-cols-4 gap-2">
        <Kpi l="Utilisé" v={nf(s.uses)} />
        <Kpi l="Allés au bout" v={nf(s.done)} />
        <Kpi l="Conversion" v={pct(s.buyers, s.uses)} />
        <Kpi l="Rapporté" v={`${nf(s.stars)} ⭐`} hint={usd(s.stars)} />
      </div>
      {err ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!d && !err ? <p className="mt-4 flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
      {d ? (
        <>
          <p className="sq-label mt-5">Envoyé à chaque étape</p>
          <div className="flex flex-col gap-1.5">
            {d.steps.map((x, i) => {
              const st = s.steps[i];
              return (
                <div key={x.id} className="grid grid-cols-[28px_1fr_150px] items-center gap-2 text-[12px]" title={st?.text || ""}>
                  <span className="font-mono font-bold" style={{ color: "var(--sg-mute)" }}>{i + 1}</span>
                  <span className="h-5 rounded-[2px]" style={{ background: "var(--sg-s3)" }}>
                    <span className="block h-full rounded-[2px]" style={{ width: `${(x.sent / max) * 100}%`, minWidth: x.sent ? 4 : 0, background: x.ppv_sent ? "var(--sg-star)" : "var(--sg-acc)" }} />
                  </span>
                  <span className="text-right font-mono" style={{ color: "var(--sg-hi)" }}>
                    {nf(x.sent)}{x.ppv_sent ? <span style={{ color: "var(--sg-mute)" }}> · payé {x.ppv_paid}/{x.ppv_sent} · {nf(x.stars)} ⭐</span> : null}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="sq-label mt-5">Derniers fans</p>
          {d.runs.length ? (
            <div className="sq-scroll max-h-[260px] overflow-y-auto rounded-[5px]" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
              {d.runs.map((r) => (
                <div key={r.id} className="flex items-center gap-3 border-t px-3 py-2 text-[12.5px] first:border-t-0" style={{ borderColor: "rgb(var(--sg-ink) / 0.05)" }}>
                  <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{r.fan}</span>
                  <span className="font-mono text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{Math.min(r.step, s.steps.length)} / {s.steps.length}</span>
                  <span className="w-[70px] text-[11.5px] font-semibold" style={{ color: STATUS[r.status]?.[1] }}>{STATUS[r.status]?.[0] ?? r.status}</span>
                  <span className="w-[80px] text-right font-mono" style={{ color: r.stars ? "var(--sg-good)" : "var(--sg-dim)" }}>{nf(r.stars)} ⭐</span>
                  <span className="hidden w-[90px] truncate text-right text-[11.5px] sm:block" style={{ color: "var(--sg-dim)" }}>{r.started_by_name || ""}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Pas encore utilisé.</p>}
        </>
      ) : null}
    </Modal>
  );
}

function CopyTo({ acc, s, models, onClose, onDone }: { acc: number; s: Script; models: ModelLite[]; onClose: () => void; onDone: (to: number) => void }) {
  const [to, setTo] = useState(acc);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const media = s.steps.filter((x) => x.vault_id).length;
  async function go() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ missing: number }>(`scripts/${acc}/${s.id}/copy`, { to });
      if (r.missing) alert(`Copié. ${r.missing} étape${r.missing > 1 ? "s" : ""} avai${r.missing > 1 ? "ent" : "t"} un média : rechoisis-le dans le coffre de cette modèle.`);
      onDone(to);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal title={`Copier « ${s.name} »`} onClose={onClose}>
      <label className="mt-4 block">
        <span className="sq-label">Vers</span>
        <select className="sq-field" value={to} onChange={(e) => setTo(Number(e.target.value))}>
          {models.map((m) => <option key={m.id} value={m.id}>{m.id === acc ? `${m.name} (doublon)` : m.name}</option>)}
        </select>
      </label>
      {to !== acc && media ? (
        <p className="mt-2 text-[12px]" style={{ color: "var(--sg-warn)" }}>Les médias restent dans le coffre de leur modèle : les {media} étape{media > 1 ? "s" : ""} avec un média seront à compléter.</p>
      ) : null}
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        <button className="sq-btn" data-kind="ghost" onClick={onClose}>Annuler</button>
        <button className="sq-btn" disabled={busy} onClick={go}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />} Copier</button>
      </div>
    </Modal>
  );
}
