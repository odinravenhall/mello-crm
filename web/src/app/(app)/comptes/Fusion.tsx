"use client";

// Gestion → Comptes → Fusionner, comme Moby : une créatrice regroupe tous les comptes Telegram d'une même personne
// (un seul onglet dans la barre du haut, une seule inbox dans Conversations). Chaque compte garde ses réglages.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Crown, Loader2, Pencil, Unlink, X } from "lucide-react";
import { fmt, type Account } from "./shared";
import { AccountAvatar } from "./Tiles";

type Creator = { id: number; name: string; accounts: number[] };

async function call<T = Record<string, unknown>>(body?: unknown): Promise<T> {
  const r = await fetch("/api/creators", body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j as T;
}

export function FusionModal({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const router = useRouter();
  const [list, setList] = useState<Creator[] | null>(null);
  const [step, setStep] = useState(0);
  const [id, setId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = () => call<{ creators: Creator[] }>().then((r) => setList(r.creators)).catch((e) => setErr((e as Error).message));
  useEffect(() => { load(); }, []);
  const acc = (i: number) => accounts.find((a) => a.id === i);
  const owner = (i: number) => list?.find((c) => c.accounts.includes(i) && c.id !== id) ?? null;

  async function save() {
    setBusy(true); setErr(null);
    try {
      await call({ action: id ? "edit" : "create", id, name, accounts: picked });
      router.refresh();
      onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  async function undo(c: Creator) {
    if (!confirm(`Séparer à nouveau les comptes de ${c.name} ? Rien n’est supprimé : chaque compte retrouve son propre onglet.`)) return;
    await call({ action: "remove", id: c.id }).catch((e) => alert((e as Error).message));
    router.refresh();
    load();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative w-full max-w-[440px] rounded-[22px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}>
        <div className="flex items-center">
          {step > 0 ? <button className="sg-icon-btn" onClick={() => setStep(step - 1)} title="Retour"><ArrowLeft className="size-4" /></button> : <span className="size-8" />}
          <div className="flex flex-1 justify-center gap-1">
            {[0, 1, 2].map((i) => <span key={i} className="h-1 rounded-full transition-all" style={{ width: i === step ? 18 : 6, background: i <= step ? "var(--sg-acc)" : "var(--sg-line2)" }} />)}
          </div>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>

        {step === 0 ? (
          <>
            <span className="mx-auto mt-3 grid size-14 place-items-center rounded-2xl" style={{ background: "var(--sg-acc)", color: "#fff" }}><Crown className="size-6" /></span>
            <h2 className="mt-3 text-center text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>{id ? "Modifier la créatrice" : "Fusionner des créatrices"}</h2>
            <p className="mt-1 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Une créatrice regroupe tous les comptes Telegram d’une même personne : un seul onglet en haut, une seule inbox pour tout.</p>
            <label className="mt-5 block"><span className="sq-label">Son nom</span>
              <input className="sq-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Justine" autoFocus onKeyDown={(e) => e.key === "Enter" && name.trim() && setStep(1)} />
            </label>
            <button className="sq-btn mt-4 w-full justify-center" disabled={!name.trim()} onClick={() => setStep(1)}>Continuer</button>
            {list?.length ? (
              <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--sg-line)" }}>
                <p className="sq-label">Déjà fusionnées</p>
                <div className="flex flex-col gap-1.5">
                  {list.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 rounded-[12px] px-3 py-2" style={{ background: "var(--sg-s2)" }}>
                      <Crown className="size-3.5" style={{ color: "var(--sg-acc-soft)" }} />
                      <span className="min-w-0 flex-1 truncate text-[13px]" style={{ color: "var(--sg-hi)" }}><b>{c.name}</b> <span style={{ color: "var(--sg-mute)" }}>· {c.accounts.map((i) => acc(i)?.name ?? "?").join(", ")}</span></span>
                      <button className="sg-icon-btn" style={{ width: 26, height: 26 }} title="Modifier" onClick={() => { setId(c.id); setName(c.name); setPicked(c.accounts); setStep(0); }}><Pencil className="size-3.5" /></button>
                      <button className="sg-icon-btn" style={{ width: 26, height: 26 }} title="Séparer les comptes" onClick={() => undo(c)}><Unlink className="size-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : step === 1 ? (
          <>
            <h2 className="mt-3 text-center text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>Les comptes de {name.trim()}</h2>
            <p className="mt-1 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Coche tous les comptes Telegram de cette personne (au moins 2).</p>
            <div className="mt-4 flex max-h-[46vh] flex-col gap-1.5 overflow-y-auto">
              {accounts.map((a) => {
                const on = picked.includes(a.id);
                const other = owner(a.id);
                return (
                  <button key={a.id} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left" onClick={() => setPicked(on ? picked.filter((x) => x !== a.id) : [...picked, a.id])}
                    style={{ background: on ? "rgb(var(--sg-acc-rgb) / 0.12)" : "var(--sg-s2)", boxShadow: on ? "inset 0 0 0 1.5px var(--sg-acc)" : undefined }}>
                    <AccountAvatar a={a} size={38} />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{a.name}</b>
                      <span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{a.username ? "@" + a.username + " · " : ""}{fmt(a.fans)} fans{other ? ` · déjà avec ${other.name}` : ""}</span>
                    </span>
                    <span className="grid size-5 place-items-center rounded-full" style={{ background: on ? "var(--sg-acc)" : "transparent", border: on ? undefined : "1.5px solid var(--sg-line2)" }}>{on ? <Check className="size-3 text-white" /> : null}</span>
                  </button>
                );
              })}
            </div>
            <button className="sq-btn mt-4 w-full justify-center" disabled={picked.length < 2} onClick={() => setStep(2)}>{picked.length < 2 ? "Coche des comptes" : `Continuer avec ${picked.length} comptes`}</button>
          </>
        ) : (
          <>
            <div className="mt-4 flex justify-center">
              {picked.map((i, k) => { const a = acc(i); return a ? <span key={i} className="rounded-full" style={{ marginLeft: k ? -12 : 0, boxShadow: "0 0 0 3px var(--sg-s1)" }}><AccountAvatar a={a} size={48} /></span> : null; })}
            </div>
            <h2 className="mt-3 text-center text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>{name.trim()}</h2>
            <p className="mt-1 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{picked.map((i) => acc(i)?.name).join(" + ")}</p>
            <ul className="mt-4 flex flex-col gap-1.5 text-[12.5px]" style={{ color: "var(--sg-text)" }}>
              <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0" style={{ color: "#10B981" }} />Un seul onglet « {name.trim()} » dans la barre du haut, ses comptes juste à côté.</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0" style={{ color: "#10B981" }} />Conversations : une seule inbox avec les fans de tous ses comptes.</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0" style={{ color: "#10B981" }} />Chaque compte garde son bot PPV, ses médias, ses scripts et ses réglages. Tu peux séparer les comptes à tout moment.</li>
            </ul>
            {err ? <p className="mt-3 text-center text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
            <button className="sq-btn mt-5 w-full justify-center" disabled={busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Crown className="size-4" />}{id ? "Enregistrer" : "Fusionner"}</button>
          </>
        )}
        {err && step < 2 ? <p className="mt-3 text-center text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      </div>
    </div>
  );
}
