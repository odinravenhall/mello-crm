"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2, Lock, Pause, Play, RotateCcw, ScrollText, SendHorizontal, SkipForward, Star, X } from "lucide-react";
import { api } from "./shared";
import { Modal } from "../comptes/Tiles";
import { Thumb, type VaultItem } from "../medias/vault";

// Les scripts dans le chat : l'étape en cours (« 3 / 7 »), le message prérempli à relire, Envoyer ou Passer.
type Cond = "always" | "paid" | "unpaid";
export type Run = {
  id: number; script_id: number; step: number; status: "active" | "paused" | "done"; started_by_name: string | null; started_at: string; updated_at: string;
  name: string; total: number; lastPaid: boolean | null; sequence?: boolean;
  steps?: { position: number; text: string; vault_id: number | null; stars: number }[];
  current: { id: number; position: number; text: string | null; vault_id: number | null; stars: number; cond: Cond; note?: string | null; item?: VaultItem | null } | null;
};
export type FanScripts = { runs: Run[]; scripts: { id: number; name: string; folder: string | null; total: number }[] };

export const fillVars = (t: string, fanName: string) => {
  const first = fanName.replace(/^@/, "").split(/\s+/)[0] || "";
  return t.replace(/\{\s*pr[ée]nom\s*\}/gi, first);
};

/** Ce qu'on sait des scripts du fan ; recharge quand on le demande ou quand un PPV est payé. */
export function useFanScripts(base: string, on: boolean, paidKey: string) {
  const [d, setD] = useState<FanScripts | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    let ok = true;
    api<FanScripts>(`${base}/scripts`, {}).then((r) => ok && setD(r)).catch(() => ok && setD({ runs: [], scripts: [] }));
    return () => { ok = false; };
  }, [base, on, n, paidKey]);
  return { d, reload: () => setN((x) => x + 1) };
}

export function ScriptCard({ acc, base, fanName, runs, can, reload, onSent }: {
  acc: number; base: string; fanName: string; runs: Run[]; can: { media: boolean; ppv: boolean }; reload: () => void; onSent: () => void;
}) {
  const live = runs.filter((r) => r.status === "active");
  const [sel, setSel] = useState<number | null>(null);
  const run = live.find((r) => r.id === sel) ?? live[0];
  const st = run?.current ?? null;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [small, setSmall] = useState(false);
  useEffect(() => { setText(fillVars(st?.text ?? "", fanName)); setErr(null); }, [st?.id, run?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run || !st) return null;

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action);
    setErr(null);
    try {
      await api(`${base}/scripts`, { run: run!.id, action, ...extra });
      if (action === "send") onSent();
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const ppv = !!st.vault_id && st.stars > 0;
  const blocked = st.vault_id ? (ppv ? !can.ppv : !can.media) : false;
  const condOff = (st.cond === "paid" && run.lastPaid !== true) || (st.cond === "unpaid" && run.lastPaid === true);
  const condMsg = st.cond === "paid"
    ? run.lastPaid ? "Le fan a payé le PPV d’avant : cette étape est pour lui." : "Cette étape est pour un fan qui a payé le PPV d’avant — il ne l’a pas (encore) payé."
    : st.cond === "unpaid" ? (run.lastPaid ? "Cette étape est pour un fan qui n’a pas payé — lui a payé, tu peux passer." : "Le fan n’a pas payé le PPV d’avant : cette étape est pour lui.") : null;

  return (
    <div className="mb-2 rounded-[8px]" style={{ background: "var(--sg-s1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.28)" }}>
      <div className="flex items-center gap-2 px-3 py-2">
        <ScrollText className="size-4 shrink-0" style={{ color: "var(--sg-acc)" }} />
        {live.length > 1 ? (
          <select className="min-w-0 truncate bg-transparent text-[13px] font-semibold outline-none" style={{ color: "var(--sg-hi)" }} value={run.id} onChange={(e) => setSel(Number(e.target.value))}>
            {live.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        ) : <span className="min-w-0 truncate text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{run.name}</span>}
        <span className="shrink-0 rounded-[3px] px-1.5 font-mono text-[11.5px] font-bold" style={{ background: "var(--sg-s3)", color: "var(--sg-acc)" }}>{run.step + 1} / {run.total}</span>
        <span className="flex-1" />
        <button className="sg-icon-btn" disabled={!!busy || run.step === 0} onClick={() => act("back")} title="Étape précédente"><ChevronLeft className="size-4" /></button>
        <button className="sg-icon-btn" disabled={!!busy} onClick={() => act("pause")} title="Mettre en pause (le reprendre plus tard)"><Pause className="size-3.5" /></button>
        <button className="sg-icon-btn" disabled={!!busy} onClick={() => { if (confirm(`Arrêter « ${run.name} » pour ce fan ?`)) act("stop"); }} title="Arrêter le script"><X className="size-4" /></button>
        <button className="sg-icon-btn" onClick={() => setSmall(!small)} title={small ? "Déplier" : "Replier"}><span className="text-[11px] font-bold">{small ? "▴" : "▾"}</span></button>
      </div>
      {small ? null : (
        <div className="border-t px-3 pb-3 pt-2.5" style={{ borderColor: "var(--sg-line)" }}>
          {run.sequence === false && run.steps?.length ? (
            <div className="sq-scroll mb-2 flex gap-1 overflow-x-auto" title="Hors séquence : choisis l’étape à envoyer">
              {run.steps.map((x) => (
                <button key={x.position} className="sq-chip shrink-0" data-on={x.position === run.step} disabled={!!busy} onClick={() => x.position !== run.step && act("goto", { to: x.position })} title={x.text || (x.vault_id ? "Média" : "")}>
                  Étape {x.position + 1}{x.stars ? " ⭐" : ""}
                </button>
              ))}
            </div>
          ) : null}
          {st.note ? <p className="mb-2 rounded-[8px] px-2.5 py-1.5 text-[12px]" style={{ background: "rgb(245 158 11 / 0.1)", color: "#F59E0B" }} title="Note interne : le fan ne la voit pas">📝 {st.note}</p> : null}
          {condMsg ? <p className="mb-2 text-[12px] font-semibold" style={{ color: condOff ? "var(--sg-warn)" : "var(--sg-good)" }}>{condMsg}</p> : null}
          <div className="flex gap-3">
            {st.vault_id ? (
              <div className="relative shrink-0">
                {st.item ? <Thumb acc={acc} it={st.item} size={70} /> : <span className="grid size-[70px] place-items-center rounded-[5px] text-[10.5px]" style={{ background: "var(--sg-s3)", color: "var(--sg-mute)" }}>Média retiré</span>}
                <span className="absolute inset-x-0 -bottom-1 mx-auto w-fit rounded-[3px] px-1.5 py-px text-[10px] font-bold" style={ppv ? { background: "var(--sg-star)", color: "#1a1406" } : { background: "var(--sg-s3)", color: "var(--sg-hi)" }}>
                  {ppv ? <><Star className="mr-0.5 inline size-2.5" fill="currentColor" />{st.stars}</> : "Gratuit"}
                </span>
              </div>
            ) : null}
            <textarea
              className="sq-field min-w-0 flex-1"
              style={{ height: 70, padding: "8px 10px", resize: "vertical", fontSize: 13.5 }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={st.vault_id ? "Message avec le média (facultatif)" : "Message"}
            />
          </div>
          {err ? <p className="mt-2 text-[12px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {blocked ? <p className="mt-2 text-[12px]" style={{ color: "var(--sg-warn)" }}>Tu n’as pas le droit d’envoyer {ppv ? "un média payant" : "un média"} : passe l’étape ou demande à un responsable.</p> : null}
          <div className="mt-2 flex items-center justify-end gap-2">
            <button className="sq-btn" data-kind="ghost" style={{ height: 34 }} disabled={!!busy} onClick={() => act("skip")}>
              {busy === "skip" ? <Loader2 className="size-4 animate-spin" /> : <SkipForward className="size-4" />} Passer
            </button>
            <button className="sq-btn" style={{ height: 34 }} disabled={!!busy || blocked || (!text.trim() && !st.vault_id)} onClick={() => act("send", { step: st.id, text })}>
              {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : ppv ? <Lock className="size-4" /> : <SendHorizontal className="size-4" />}
              {ppv ? `Envoyer à ${st.stars} ⭐` : "Envoyer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Choisir le script à lancer pour ce fan. */
export function ScriptPicker({ base, data, onClose, onStarted }: { base: string; data: FanScripts; onClose: () => void; onStarted: () => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const runOf = (id: number) => data.runs.find((r) => r.script_id === id);
  const list = data.scripts.filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = [...new Set(list.map((s) => s.folder ?? ""))];
  async function start(id: number) {
    setBusy(id);
    setErr(null);
    try {
      await api(`${base}/scripts`, { start: id });
      onStarted();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }
  return (
    <Modal title="Lancer un script" onClose={onClose}>
      <input className="sq-field mt-4" placeholder="Chercher…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!data.scripts.length ? <p className="mt-5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun script pour cette modèle. Ils s’écrivent dans Chatting → Scripts.</p> : null}
      <div className="sq-scroll mt-3 max-h-[55vh] overflow-y-auto">
        {groups.map((g) => (
          <div key={g || "_"} className="mb-3">
            <p className="sq-label">{g || "Sans dossier"}</p>
            <div className="flex flex-col gap-1">
              {list.filter((s) => (s.folder ?? "") === g).map((s) => {
                const r = runOf(s.id);
                const tag = r ? (r.status === "done" ? "déjà fait" : r.status === "paused" ? `en pause · ${r.step + 1}/${r.total}` : `en cours · ${r.step + 1}/${r.total}`) : null;
                return (
                  <button key={s.id} className="flex items-center gap-3 rounded-[5px] px-3 py-2.5 text-left transition hover:brightness-125" style={{ background: "var(--sg-s2)" }} disabled={busy !== null} onClick={() => start(s.id)}>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{s.name}</span>
                    {tag ? <span className="sq-tag">{tag}</span> : null}
                    <span className="font-mono text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{s.total} ét.</span>
                    {busy === s.id ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-3.5" style={{ color: "var(--sg-acc)" }} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Rien ne part tout seul : chaque étape s’affiche au-dessus du champ de message, à relire avant d’envoyer.</p>
    </Modal>
  );
}

/** Dans la fiche du fan : ses scripts en cours, en pause et finis. */
export function FanScriptsList({ base, runs, reload }: { base: string; runs: Run[]; reload: () => void }) {
  if (!runs.length) return null;
  const act = async (run: number, action: string) => { await api(`${base}/scripts`, { run, action }).catch((e) => alert((e as Error).message)); reload(); };
  const S: Record<string, [string, string]> = { active: ["en cours", "var(--sg-acc)"], paused: ["en pause", "var(--sg-warn)"], done: ["fini", "var(--sg-dim)"] };
  return (
    <div>
      <p className="sq-label">Scripts</p>
      <div className="flex flex-col gap-1">
        {runs.slice(0, 8).map((r) => (
          <div key={r.id} className="flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px]" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
            <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{r.name}</span>
            <span className="font-mono text-[11px]" style={{ color: "var(--sg-mute)" }}>{Math.min(r.step + (r.status === "done" ? 0 : 1), r.total)}/{r.total}</span>
            <span className="text-[11px] font-semibold" style={{ color: S[r.status][1] }}>{S[r.status][0]}</span>
            {r.status === "paused" ? <button className="sg-icon-btn" style={{ width: 22, height: 22 }} title="Reprendre" onClick={() => act(r.id, "resume")}><Play className="size-3" /></button> : null}
            {r.status === "done" ? <button className="sg-icon-btn" style={{ width: 22, height: 22 }} title="Recommencer" onClick={() => act(r.id, "restart")}><RotateCcw className="size-3" /></button> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
