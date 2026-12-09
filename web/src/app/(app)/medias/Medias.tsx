"use client";

import { useRef, useState } from "react";
import { Check, Folder, FolderOpen, LayoutGrid, Loader2, Music, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { useCurModel } from "@/ui/model";
import { api } from "../conversations/shared";
import { Modal } from "../comptes/Tiles";
import { dur, fileOf, Thumb, useVault, type VaultItem } from "./vault";

type ModelLite = { id: number; name: string; has_avatar: boolean; stats_at: string | null };
type Up = { key: string; name: string; pct: number; err?: string };

const nf = (n: number) => n.toLocaleString("fr-FR");
const KIND_LABEL = { photo: "Photo", video: "Vidéo", audio: "Audio" };

// Envoi d'un fichier au coffre, avec la progression (fetch ne la donne pas pour un envoi).
function uploadOne(acc: number, f: File, cat: number | null, onPct: (n: number) => void) {
  return new Promise<void>((ok, ko) => {
    const qs = new URLSearchParams({ name: f.name, type: f.type, ...(cat ? { cat: String(cat) } : {}) });
    const x = new XMLHttpRequest();
    x.open("POST", `/api/tg-upload/vault/${acc}/upload?${qs}`);
    x.setRequestHeader("content-type", "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      if (x.status < 300) return ok();
      try { ko(new Error(JSON.parse(x.responseText).error || "Refusé")); } catch { ko(new Error("Refusé (" + x.status + ")")); }
    };
    x.onerror = () => ko(new Error("Connexion coupée"));
    x.send(f);
  });
}

export function Medias({ models, canEdit }: { models: ModelLite[]; canEdit: boolean }) {
  const [acc] = useCurModel(models);
  const { data, err, reload } = useVault(acc);
  const [cat, setCat] = useState<number | "all" | "none">("all");
  const [kind, setKind] = useState<"all" | VaultItem["kind"]>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number[] | null>(null);
  const [ups, setUps] = useState<Up[]>([]);
  const [open, setOpen] = useState<VaultItem | null>(null);
  const [drag, setDrag] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const [lastAcc, setLastAcc] = useState(acc);
  if (acc !== lastAcc) { setLastAcc(acc); setCat("all"); setSel(null); }

  if (!models.length) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
        <h1 className="sq-h1">Médias</h1>
        <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle ne t’est attribuée.</p>
      </div>
    );
  }

  const all = data?.items ?? [];
  const items = all.filter((i) => (cat === "all" || (cat === "none" ? !i.category_id : i.category_id === cat)) && (kind === "all" || i.kind === kind)
    && (!q || (i.title || "").toLowerCase().includes(q.toLowerCase()) || (catName(i.category_id) || "").toLowerCase().includes(q.toLowerCase())));
  const curCat = typeof cat === "number" ? cat : null;
  function catName(id: number | null) { return id ? data?.categories.find((c) => c.id === id)?.name : null; }
  const label = (it: VaultItem) => it.title || (catName(it.category_id) ? `${catName(it.category_id)} — ${it.id}` : `${KIND_LABEL[it.kind]} du ${new Date(it.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`);

  async function addFiles(files: FileList | File[]) {
    if (!acc || !canEdit) return;
    const list = [...files].filter((f) => /^(image|video|audio)\//.test(f.type));
    const queued = list.map((f, i) => ({ key: Date.now() + "-" + i, name: f.name, pct: 0 }));
    setUps((u) => [...u, ...queued]);
    for (let i = 0; i < list.length; i++) {
      const k = queued[i].key;
      try {
        await uploadOne(acc, list[i], curCat, (pct) => setUps((u) => u.map((x) => (x.key === k ? { ...x, pct } : x))));
        setUps((u) => u.filter((x) => x.key !== k));
        reload();
      } catch (e) {
        setUps((u) => u.map((x) => (x.key === k ? { ...x, err: (e as Error).message } : x)));
      }
    }
  }
  async function newCat() {
    const name = prompt("Nom du dossier (ex. Lingerie, Douche, Selfies)");
    if (!name?.trim() || !acc) return;
    await api(`vault/${acc}/category`, { name }).catch((e) => alert((e as Error).message));
    reload();
  }
  async function renameCat(id: number, old: string) {
    const name = prompt("Nouveau nom", old);
    if (!name?.trim() || !acc) return;
    await api(`vault/${acc}/category`, { id, name }).catch((e) => alert((e as Error).message));
    reload();
  }
  async function delCat(id: number, name: string) {
    if (!acc || !confirm(`Supprimer le dossier « ${name} » ? Ses médias restent dans le coffre, sans dossier.`)) return;
    await api(`vault/${acc}/category`, { id, remove: true }).catch((e) => alert((e as Error).message));
    setCat("all");
    reload();
  }
  async function bulk(action: "move" | "remove", to?: string) {
    if (!acc || !sel?.length) return;
    if (action === "remove" && !confirm(`Retirer ${sel.length} média${sel.length > 1 ? "s" : ""} du coffre ?`)) return;
    for (const id of sel) await api(action === "remove" ? `vault/${acc}/${id}/remove` : `vault/${acc}/${id}/edit`, action === "remove" ? {} : { cat: to || null }).catch(() => {});
    setSel(null);
    reload();
  }
  const cnt = data?.categories.length ?? 0;

  return (
    <div className="flex h-full min-h-0"
      onDragOver={(e) => { if (canEdit) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
      <aside className="sg-col hidden w-[200px] shrink-0 flex-col gap-1 border-r p-3 md:flex" style={{ borderColor: "var(--sg-line)" }}>
        <div className="mb-2 flex items-center gap-2.5">
          <span className="sq-ico grid size-8 place-items-center"><FolderOpen className="size-4" /></span>
          <span className="flex-1 leading-tight"><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>Catégories</b><span className="text-[11px]" style={{ color: "var(--sg-mute)" }}>{cnt} dossier{cnt > 1 ? "s" : ""}</span></span>
          {canEdit ? <button className="grid size-7 place-items-center rounded-full text-white" style={{ background: "var(--sg-acc)" }} title="Nouveau dossier" onClick={newCat}><Plus className="size-4" /></button> : null}
        </div>
        <CatBtn on={cat === "all"} onClick={() => setCat("all")} name="All media" n={all.length} icon={<LayoutGrid className="size-3.5" />} />
        {all.some((i) => !i.category_id) && cnt ? <CatBtn on={cat === "none"} onClick={() => setCat("none")} name="Sans dossier" n={all.filter((i) => !i.category_id).length} icon={<Folder className="size-3.5" />} /> : null}
        {(data?.categories ?? []).map((c) => (
          <CatBtn key={c.id} on={cat === c.id} onClick={() => setCat(c.id)} name={c.name} n={c.n} icon={<Folder className="size-3.5" />}
            actions={canEdit ? (
              <>
                <span role="button" className="sg-icon-btn" style={{ width: 22, height: 22 }} onClick={(e) => { e.stopPropagation(); renameCat(c.id, c.name); }} title="Renommer"><Pencil className="size-3" /></span>
                <span role="button" className="sg-icon-btn" style={{ width: 22, height: 22 }} onClick={(e) => { e.stopPropagation(); delCat(c.id, c.name); }} title="Supprimer"><Trash2 className="size-3" /></span>
              </>
            ) : null} />
        ))}
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start gap-3 border-b px-5 pb-3 pt-4" style={{ borderColor: "var(--sg-line)" }}>
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-bold" style={{ color: "var(--sg-hi)" }}>Médias</h1>
            <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{nf(all.length)} média{all.length > 1 ? "s" : ""} · les photos et vidéos que les chatteurs envoient ou vendent aux fans</p>
          </div>
          {canEdit ? (
            <>
              <input ref={pick} type="file" multiple hidden accept="image/*,video/*,audio/*" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
              <button className="sq-btn" onClick={() => pick.current?.click()}><Plus className="size-4" /> Upload media</button>
            </>
          ) : null}
          <div className="flex w-full items-center gap-2">
            <div className="sq-segbar">
              {(["all", "photo", "video", "audio"] as const).map((k) => (
                <button key={k} className="sq-seg" data-on={kind === k} onClick={() => setKind(k)}>{k === "all" ? "All" : k === "photo" ? "Photo" : k === "video" ? "Video" : "Audio"}</button>
              ))}
            </div>
            {canEdit ? (
              <button className="sq-tool ml-auto" onClick={() => setSel(sel && sel.length === items.length ? null : items.map((i) => i.id))}>{sel && sel.length === items.length && items.length ? "Tout désélectionner" : "Select all"}</button>
            ) : null}
          </div>
          <label className="relative w-full">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--sg-dim)" }} />
            <input className="sq-field" style={{ paddingLeft: 36 }} placeholder="Rechercher par titre ou par nom…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {sel?.length ? (
            <div className="flex w-full flex-wrap items-center gap-2 rounded-[12px] px-3 py-2" style={{ background: "rgb(var(--sg-acc-rgb) / 0.12)" }}>
              <b className="text-[13px]" style={{ color: "var(--sg-hi)" }}>{sel.length} sélectionné{sel.length > 1 ? "s" : ""}</b>
              <select className="sq-field" style={{ width: "auto", height: 32 }} defaultValue="" onChange={(e) => { if (e.target.value) bulk("move", e.target.value === "none" ? "" : e.target.value); }}>
                <option value="">Ranger dans…</option>
                <option value="none">Sans dossier</option>
                {(data?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button className="sq-tool" onClick={() => bulk("remove")}><Trash2 className="size-4" /> Retirer</button>
              <button className="sq-tool ml-auto" onClick={() => setSel(null)}>Annuler</button>
            </div>
          ) : null}
        </div>

        <div className="sq-scroll min-h-0 flex-1 overflow-y-auto p-5">
          {ups.length ? (
            <div className="sg-card mb-4 flex flex-col gap-2">
              {ups.map((u) => (
                <div key={u.key} className="flex items-center gap-3 text-[12.5px]">
                  <span className="min-w-0 flex-1 truncate">{u.name}</span>
                  {u.err ? (
                    <><span style={{ color: "var(--sg-neg)" }}>{u.err}</span><button className="sg-icon-btn" onClick={() => setUps((x) => x.filter((y) => y.key !== u.key))} title="Fermer">×</button></>
                  ) : (
                    <span className="flex w-[180px] items-center gap-2">
                      <span className="h-1.5 flex-1 rounded-full" style={{ background: "var(--sg-s3)" }}><span className="block h-full rounded-full" style={{ width: `${u.pct}%`, background: "var(--sg-acc)" }} /></span>
                      <span className="w-9 text-right" style={{ color: "var(--sg-mute)" }}>{u.pct === 100 ? <Loader2 className="ml-auto size-3.5 animate-spin" /> : u.pct + " %"}</span>
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : null}
          {err ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {!data && !err ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
          {data && !items.length ? (
            <div className="grid h-full min-h-[300px] place-items-center text-center" style={drag ? { outline: "2px dashed var(--sg-acc)", outlineOffset: -10, borderRadius: 16 } : undefined}>
              <div className="flex flex-col items-center gap-2">
                <span className="sq-ico grid size-11 place-items-center"><Upload className="size-5" /></span>
                <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun média dans cette catégorie</p>
                {canEdit ? <button className="text-[13px] font-semibold" style={{ color: "var(--sg-acc-soft)" }} onClick={() => pick.current?.click()}>Uploader des médias</button> : null}
              </div>
            </div>
          ) : null}
          {items.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" style={drag ? { outline: "2px dashed var(--sg-acc)", outlineOffset: 6, borderRadius: 16 } : undefined}>
              {items.map((it) => {
                const on = !!sel?.includes(it.id);
                return (
                  <button key={it.id} className="group relative overflow-hidden rounded-[16px] text-left" style={{ boxShadow: on ? "0 0 0 2px var(--sg-acc)" : "inset 0 0 0 1px var(--sg-line)" }}
                    onClick={() => (sel ? setSel(on ? sel.filter((x) => x !== it.id) : [...sel, it.id]) : setOpen(it))}>
                    {it.kind === "audio" ? (
                      <span className="flex aspect-[4/5] flex-col justify-between p-3" style={{ background: "var(--sg-s2)" }}>
                        <span className="m-auto" style={{ color: "var(--sg-mute)" }}><Music className="size-6" /></span>
                        <span className="block truncate text-[11.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{it.title || "Audio"}</span>
                      </span>
                    ) : (
                      <span className="relative block aspect-[4/5]"><span className="absolute inset-0"><Thumb acc={acc!} it={it} fill /></span></span>
                    )}
                    {it.stars ? <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: "rgb(0 0 0 / 0.6)" }} title="Rapporté en PPV">{nf(it.stars)} ⭐</span> : null}
                    {it.kind !== "audio" ? <span className="absolute inset-x-0 bottom-0 truncate px-2.5 pb-2 pt-6 text-[11.5px] font-semibold text-white" style={{ background: "linear-gradient(transparent, rgb(0 0 0 / 0.75))" }}>{label(it)}</span> : null}
                    {sel ? <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full" style={{ background: on ? "var(--sg-acc)" : "rgb(0 0 0 / 0.5)", border: "1.5px solid #fff" }}>{on ? <Check className="size-3 text-white" /> : null}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      {open && acc ? <ItemModal acc={acc} it={open} cats={data?.categories ?? []} canEdit={canEdit} onClose={() => setOpen(null)} onChange={() => { reload(); }} /> : null}
    </div>
  );
}

function CatBtn({ on, onClick, name, n, actions, icon }: { on: boolean; onClick: () => void; name: string; n: number; actions?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <button className="group flex h-9 items-center gap-2 rounded-[10px] px-2.5 text-left text-[13px] font-medium" onClick={onClick}
      style={{ background: on ? "rgb(var(--sg-acc-rgb) / 0.14)" : undefined, color: on ? "var(--sg-hi)" : "var(--sg-mute2)" }}>
      <span style={{ color: on ? "var(--sg-acc-soft)" : "var(--sg-dim)" }}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {actions ? <span className="hidden items-center group-hover:flex">{actions}</span> : null}
      <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{n}</span>
    </button>
  );
}

function ItemModal({ acc, it, cats, canEdit, onClose, onChange }: { acc: number; it: VaultItem; cats: { id: number; name: string }[]; canEdit: boolean; onClose: () => void; onChange: () => void }) {
  const [title, setTitle] = useState(it.title || "");
  const [cat, setCat] = useState(it.category_id ? String(it.category_id) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await api(`vault/${acc}/${it.id}/edit`, patch);
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm("Retirer ce média du coffre ? Ce qui a déjà été envoyé aux fans reste chez eux.")) return;
    setBusy(true);
    try {
      await api(`vault/${acc}/${it.id}/remove`, {});
      onChange();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  const src = fileOf(acc, it.id);
  return (
    <Modal title={it.title || KIND_LABEL[it.kind]} onClose={onClose} wide>
      <div className="mt-4 overflow-hidden rounded-[6px]" style={{ background: "#000" }}>
        {it.kind === "photo" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="mx-auto block max-h-[52vh] w-auto" />
        ) : it.kind === "video" ? (
          <video src={src} controls preload="metadata" className="mx-auto block max-h-[52vh] w-full" />
        ) : (
          <audio src={src} controls className="m-4 w-[calc(100%-2rem)]" />
        )}
      </div>
      <p className="mt-3 font-mono text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
        {KIND_LABEL[it.kind]}{it.width ? ` · ${it.width}×${it.height}` : ""}{it.duration != null ? ` · ${dur(it.duration)}` : ""} · {(it.size / 1e6).toFixed(1)} Mo · ajouté par {it.created_by_name || "—"} le {new Date(it.created_at).toLocaleDateString("fr-FR")}
      </p>
      <p className="mt-1 font-mono text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
        {it.ppv_sent ? `Envoyé ${it.ppv_sent} fois en PPV · payé ${it.ppv_paid} fois · ${nf(it.stars)} ⭐` : "Jamais envoyé en PPV"}
      </p>
      {canEdit ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label>
            <span className="sq-label">Nom (visible par l’équipe seulement)</span>
            <input className="sq-field" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== (it.title || "") && save({ title })} placeholder="ex. Lingerie rouge 3" />
          </label>
          <label>
            <span className="sq-label">Catégorie</span>
            <select className="sq-field" value={cat} onChange={(e) => { setCat(e.target.value); save({ cat: e.target.value || null }); }}>
              <option value="">Sans catégorie</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {canEdit ? (
        <div className="mt-5 flex justify-between">
          <button className="sq-btn" data-kind="danger" disabled={busy} onClick={remove}><Trash2 className="size-4" /> Retirer du coffre</button>
          <button className="sq-btn" data-kind="ghost" onClick={onClose}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Fermer</button>
        </div>
      ) : null}
    </Modal>
  );
}
