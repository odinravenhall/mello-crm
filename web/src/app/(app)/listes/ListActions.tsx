"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Modal } from "../comptes/Tiles";
import { nf } from "@/ui/fmt";

async function post(body: unknown) {
  const r = await fetch("/api/lists", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j;
}

export const LIST_COLORS = ["#6366F1", "#8B5CF6", "#EC4899", "#F43F5E", "#F59E0B", "#22C55E", "#06B6D4", "#64748B"];
export type ListRow = { id: number; name: string; color: string | null; n: number; auto_min: number | null; auto_max: number | null; account_id: number | null };
type ModelLite = { id: number; name: string };
type Preset = { name: string; color: string; auto: boolean; min?: number; max?: number };

export const rule = (l: { auto_min: number | null; auto_max: number | null }) =>
  l.auto_min === null ? "Ajout à la main" : l.auto_max ? `Entre ${nf(l.auto_min)} et ${nf(l.auto_max)} ⭐ au total` : `À partir de ${nf(l.auto_min)} ⭐ au total`;

/** Fenêtre « Nouvelle liste » / « Modifier la liste » (comme Moby) : nom, modèle, couleur, automatique ou à la main, montants. */
export function NewListModal({ preset, edit, models, model, onClose }: { preset?: Preset; edit?: ListRow; models: ModelLite[]; model?: number | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(edit?.name ?? preset?.name ?? "");
  const [color, setColor] = useState(edit?.color ?? preset?.color ?? LIST_COLORS[0]);
  const [auto, setAuto] = useState(edit ? edit.auto_min !== null : preset?.auto ?? false);
  const [min, setMin] = useState(String(edit?.auto_min ?? preset?.min ?? ""));
  const [max, setMax] = useState(String(edit?.auto_max ?? preset?.max ?? ""));
  const [acc, setAcc] = useState<number | null>(edit ? edit.account_id : model ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lo = Number(min) || 0, hi = Number(max) || 0;
  const favoris = edit?.id === 1;
  const phrase = auto
    ? `Les fans qui ont dépensé ${hi ? `entre ${nf(lo)} et ${nf(hi)} ⭐` : `${nf(lo)} ⭐ ou plus`} y entrent tout seuls, et en sortent s’ils ne sont plus dans la fourchette.`
    : "Tu ajoutes les fans toi-même, depuis leur fiche dans Conversations.";
  async function save() {
    setBusy(true); setErr(null);
    try {
      const j = await post({ action: edit ? "edit" : "create", id: edit?.id, name, color, auto, min: lo, max: hi || null, account: acc });
      onClose();
      if (!edit) router.push(`/listes?l=${j.id}`);
      router.refresh();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <Modal title={edit ? "Modifier la liste" : "Nouvelle liste"} onClose={onClose}>
      <div className="mt-4 flex flex-col gap-4">
        <label>
          <span className="sq-label">Nom</span>
          <input className="sq-field" autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="ex. À relancer, Aime les vidéos" />
        </label>
        {models.length > 1 || acc ? (
          <div>
            <span className="sq-label">Modèle</span>
            <div className="flex flex-wrap gap-1.5">
              <button className="sq-chip" data-on={acc === null} onClick={() => setAcc(null)}>Toutes les modèles</button>
              {models.map((m) => <button key={m.id} className="sq-chip" data-on={acc === m.id} onClick={() => setAcc(m.id)}>{m.name}</button>)}
            </div>
          </div>
        ) : null}
        <div>
          <span className="sq-label">Couleur</span>
          <div className="flex gap-2">
            {LIST_COLORS.map((c) => (
              <button key={c} className="grid size-8 place-items-center rounded-full transition-transform hover:scale-110" style={{ background: c, boxShadow: color === c ? "0 0 0 2px var(--sg-bg), 0 0 0 4px " + c : undefined }} onClick={() => setColor(c)} aria-label={c}>
                {color === c ? <Check className="size-4 text-white" /> : null}
              </button>
            ))}
          </div>
        </div>
        {!favoris ? (
          <div>
            <span className="sq-label">Remplissage</span>
            <div className="grid grid-cols-2 gap-2">
              {([[true, "Automatique", "Selon ce que le fan a dépensé"], [false, "À la main", "Tu choisis les fans"]] as const).map(([v, l, d]) => (
                <button key={l} className="rounded-[14px] p-3 text-left" onClick={() => setAuto(v)}
                  style={{ border: "1px solid " + (auto === v ? "rgb(var(--sg-acc-rgb) / 0.5)" : "var(--sg-line)"), background: auto === v ? "rgb(var(--sg-acc-rgb) / 0.12)" : "transparent" }}>
                  <b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>{l}</b>
                  <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{d}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {auto && !favoris ? (
          <div className="grid grid-cols-2 gap-3">
            <label><span className="sq-label">À partir de (⭐)</span><input className="sq-field font-mono" type="number" min={0} value={min} onChange={(e) => setMin(e.target.value)} placeholder="0" /></label>
            <label><span className="sq-label">Jusqu’à (⭐, vide = sans limite)</span><input className="sq-field font-mono" type="number" min={0} value={max} onChange={(e) => setMax(e.target.value)} placeholder="∞" /></label>
          </div>
        ) : null}
        <p className="rounded-[12px] p-3 text-[12.5px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.08)", color: "var(--sg-text)" }}>{phrase}</p>
        {err ? <p className="text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        <div className="flex justify-end gap-2">
          <button className="sq-btn" data-kind="ghost" onClick={onClose}>Annuler</button>
          <button className="sq-btn" disabled={!name.trim() || busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : edit ? <Check className="size-4" /> : <Plus className="size-4" />}{edit ? "Enregistrer" : "Créer la liste"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Bouton « + Nouvelle liste » (en haut, ou en pointillés sous une modèle). */
export function NewListButton({ models, model, label, dashed }: { models: ModelLite[]; model?: number | null; label?: string; dashed?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {dashed ? (
        <button className="mv-tile grid min-h-[132px] place-items-center rounded-[18px] p-4 text-[13px] font-semibold" style={{ border: "1.5px dashed var(--sg-line2)", color: "var(--sg-mute)" }} onClick={() => setOpen(true)}>
          <span className="flex items-center gap-2"><Plus className="size-4" />{label ?? "Nouvelle liste"}</span>
        </button>
      ) : (
        <button className="sq-btn" onClick={() => setOpen(true)}><Plus className="size-4" />{label ?? "Nouvelle liste"}</button>
      )}
      {open ? <NewListModal models={models} model={model} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Une liste en case, comme Moby : liseré de couleur, règle, gros nombre ; au survol actualiser / modifier / supprimer. */
export function ListTile({ l, href, models, auto, sub }: { l: ListRow; href: string; models: ModelLite[]; auto?: boolean; sub?: string }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [spin, setSpin] = useState(false);
  const color = l.color || "var(--sg-acc)";
  return (
    <div className="mv-tile group relative overflow-hidden rounded-[18px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
      <Link href={href} className="flex min-h-[132px] flex-col p-4 pt-5">
        <span className="flex items-center gap-2 pr-20 text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>
          <i className="size-2.5 shrink-0 rounded-full" style={{ background: color }} /><span className="truncate">{l.name}</span>
        </span>
        <span className="mt-1 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub ?? rule(l)}</span>
        <span className="mt-auto flex items-end justify-between pt-4">
          <span><b className="text-[26px] font-bold leading-none" style={{ color: "var(--sg-hi)" }}>{nf(l.n)}</b> <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>fan{l.n > 1 ? "s" : ""}</span></span>
          <span className="mv-arrow grid size-7 place-items-center rounded-full" style={{ background: "var(--sg-s2)", color: "var(--sg-mute)" }}><ChevronRight className="size-4" /></span>
        </span>
      </Link>
      {!auto ? (
        <span className="absolute right-2.5 top-3 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button className="sg-icon-btn" style={{ width: 28, height: 28 }} title="Actualiser" onClick={() => { setSpin(true); router.refresh(); setTimeout(() => setSpin(false), 700); }}><RefreshCw className={`size-3.5 ${spin ? "animate-spin" : ""}`} /></button>
          <button className="sg-icon-btn" style={{ width: 28, height: 28 }} title="Modifier" onClick={() => setEdit(true)}><Pencil className="size-3.5" /></button>
          {l.id !== 1 ? (
            <button className="sg-icon-btn hover:!text-[var(--sg-neg)]" style={{ width: 28, height: 28 }} title="Supprimer" onClick={async () => {
              if (!confirm(`Supprimer la liste « ${l.name} » ? Les fans ne sont pas touchés.`)) return;
              try { await post({ action: "delete", id: l.id }); router.refresh(); } catch (e) { alert((e as Error).message); }
            }}><Trash2 className="size-3.5" /></button>
          ) : null}
        </span>
      ) : null}
      {edit ? <NewListModal edit={l} models={models} onClose={() => setEdit(false)} /> : null}
    </div>
  );
}

/** Encart du haut avec l'illustration de Moby : trois cartes de liste empilées et inclinées, et des listes prêtes à l'emploi. */
export function ListHero({ models }: { models: ModelLite[] }) {
  const [open, setOpen] = useState<Preset | null>(null);
  const T: [Preset, string][] = [
    [{ name: "Payeurs", color: "#22C55E", auto: true, min: 250 }, "dès 250 ⭐ · automatique"],
    [{ name: "Gros payeurs", color: "#F59E0B", auto: true, min: 5000 }, "dès 5 000 ⭐ · automatique"],
    [{ name: "Favoris du chatteur", color: "#EC4899", auto: false }, "à la main"],
  ];
  const cards: [string, string, number, number][] = [["Gros payeurs", "#F59E0B", 12, -7], ["Payeurs", "#22C55E", 48, 4], ["Favoris", "#EC4899", 7, -2]];
  return (
    <section className="sg-hero-card grid gap-5 overflow-hidden p-6 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-3">
        <h2 className="text-[22px] font-bold leading-tight" style={{ color: "var(--sg-hi)" }}>Range tes fans sans y penser</h2>
        <p className="max-w-[460px] text-[13px]" style={{ color: "var(--sg-mute)" }}>Une liste automatique se remplit toute seule selon ce que le fan a dépensé. Elle sert ensuite dans l’envoi groupé et les appels auto.</p>
        <div className="flex flex-wrap gap-2">
          {T.map(([p, d]) => (
            <button key={p.name} className="mv-lift rounded-[14px] px-3 py-2 text-left" style={{ border: "1px solid var(--sg-line)", background: "rgb(var(--sg-ink) / 0.03)" }} onClick={() => setOpen(p)}>
              <b className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-hi)" }}><i className="size-2.5 rounded-full" style={{ background: p.color }} />{p.name}</b>
              <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{d}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="relative hidden h-[190px] lg:block" aria-hidden>
        {cards.map(([n, c, k, rot], i) => (
          <div key={n} className="absolute w-[230px] rounded-[16px] p-3.5" style={{ left: 4 + i * 50, top: 2 + i * 44, transform: `rotate(${rot}deg)`, background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 18px 40px -20px rgb(0 0 0 / 0.7)", zIndex: i }}>
            <span className="absolute inset-x-0 top-0 h-[3px] rounded-t-[16px]" style={{ background: c }} />
            <span className="flex items-center gap-2 text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}><i className="size-2 rounded-full" style={{ background: c }} />{n}<b className="ml-auto text-[15px]">{k}</b></span>
            <span className="mt-2 flex">{["#3a3a52", "#2e4a3a", "#4a3a2e", "#47304a"].map((b, j) => <i key={j} className="size-5 rounded-full" style={{ background: b, marginLeft: j ? -6 : 0, boxShadow: "0 0 0 2px var(--sg-s1)" }} />)}</span>
          </div>
        ))}
      </div>
      {open ? <NewListModal preset={open} models={models} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

/** En-tête d'une liste ouverte : modifier, supprimer. */
export function ListActions({ l, models }: { l: ListRow; models: ModelLite[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  return (
    <div className="flex gap-1.5">
      <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={() => setEdit(true)}><Pencil className="size-3.5" /> Modifier</button>
      {l.id !== 1 ? (
        <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={async () => {
          if (!confirm(`Supprimer la liste « ${l.name} » ? Les fans ne sont pas touchés.`)) return;
          try { await post({ action: "delete", id: l.id }); router.push("/listes"); router.refresh(); } catch (e) { alert((e as Error).message); }
        }}><Trash2 className="size-3.5" /> Supprimer</button>
      ) : null}
      {edit ? <NewListModal edit={l} models={models} onClose={() => setEdit(false)} /> : null}
    </div>
  );
}
