"use client";

// Paliers d'achat modifiables sur place, comme Moby : emoji, nom coloré, « Dès … ⭐ », 8 couleurs,
// « Remplace la photo » (l'emoji du palier prend la place de la photo du fan dans l'inbox). Enregistré tout seul.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { nf } from "@/ui/fmt";

type Tier = { name: string; min: number; emoji: string; color: string; photo?: boolean };
const COLORS = ["#22C55E", "#06B6D4", "#3B82F6", "#6366F1", "#A855F7", "#EC4899", "#F43F5E", "#F59E0B"];
const DEFAULT: Tier[] = [
  { name: "Payeur", min: 1, emoji: "💵", color: "#22C55E" }, { name: "Gros payeur", min: 2500, emoji: "💎", color: "#06B6D4" },
  { name: "Baleine", min: 10000, emoji: "🐋", color: "#6366F1" }, { name: "Grosse baleine", min: 25000, emoji: "🐳", color: "#A855F7" },
  { name: "VIP", min: 50000, emoji: "👑", color: "#F59E0B" },
];

export function TiersInline({ tiers }: { tiers: Tier[] }) {
  const router = useRouter();
  const [t, setT] = useState(tiers);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [err, setErr] = useState<string | null>(null);
  const first = useRef(true);
  const set = (i: number, p: Partial<Tier>) => setT((x) => x.map((y, j) => (j === i ? { ...y, ...p } : y)));

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const h = setTimeout(async () => {
      setState("saving");
      const r = await fetch("/api/lists", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "tiers", tiers: t }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Erreur"); setState("idle"); return; }
      setErr(null); setState("saved");
      router.refresh();
      setTimeout(() => setState("idle"), 1600);
    }, 700);
    return () => clearTimeout(h);
  }, [t, router]);

  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div>
          <p className="sg-card-title">Paliers d’achat</p>
          <p className="sg-card-sub" data-wrap>L’étiquette qui s’affiche à côté du fan dans l’inbox, selon ce qu’il a dépensé (PPV et pourboires). Les mêmes servent à l’envoi groupé.</p>
        </div>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-[11.5px]" style={{ color: err ? "var(--sg-neg)" : "var(--sg-mute)" }}>
            {err ? err : state === "saving" ? <><Loader2 className="size-3 animate-spin" />Enregistrement…</> : state === "saved" ? <><Check className="size-3" style={{ color: "var(--sg-good)" }} />Enregistré</> : null}
          </span>
          <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={() => setT(t.map((x, i) => ({ ...x, ...DEFAULT[i], photo: false })))}><RotateCcw className="size-3.5" />Valeurs de départ</button>
        </span>
      </div>
      <div className="grid gap-3 xl:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-2">
          {t.map((x, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)", borderLeft: `3px solid ${x.color}` }}>
              <span className="flex min-w-[230px] flex-1 items-center gap-2">
                <input className="sq-field text-center" style={{ width: 42, height: 34, fontSize: 17, padding: 0, background: x.color + "22" }} value={x.emoji} onChange={(e) => set(i, { emoji: e.target.value })} maxLength={4} title="Emoji du palier" />
                <input className="sq-field min-w-0 flex-1 font-semibold" style={{ height: 34, color: x.color }} value={x.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={24} title="Nom du palier" />
              </span>
              <span className="flex items-center gap-1.5 text-[12px]" style={{ color: "var(--sg-mute)" }}>
                Dès<input className="sq-field font-mono" style={{ width: 96, height: 32 }} type="number" min={1} value={x.min} onChange={(e) => set(i, { min: Number(e.target.value) })} />⭐
              </span>
              <span className="flex gap-1">
                {COLORS.map((c) => (
                  <button key={c} className="grid size-[18px] place-items-center rounded-full transition-transform hover:scale-125" title="Couleur" aria-label={c}
                    style={{ background: c, boxShadow: x.color === c ? "0 0 0 2px var(--sg-s1), 0 0 0 3.5px " + c : undefined }} onClick={() => set(i, { color: c })} />
                ))}
              </span>
              <button className="flex items-center gap-2 text-[12px]" style={{ color: "var(--sg-text)" }} onClick={() => set(i, { photo: !x.photo })} title="L’emoji du palier remplace la photo du fan dans l’inbox">
                <span className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors" style={{ background: x.photo ? x.color : "var(--sg-s3)" }}>
                  <span className="absolute top-[2px] size-[14px] rounded-full bg-white transition-all" style={{ left: x.photo ? 16 : 2 }} />
                </span>
                Remplace la photo
              </button>
            </div>
          ))}
        </div>
        <div className="self-start rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)", background: "var(--sg-s2)" }}>
          <p className="mb-2 text-[11px] font-semibold tracking-[0.12em]" style={{ color: "var(--sg-dim)" }}>APERÇU DANS L’INBOX</p>
          {t.slice().reverse().slice(0, 4).map((x, i) => (
            <div key={i} className="flex items-center gap-2.5 py-1.5">
              {x.photo ? (
                <span className="grid size-8 place-items-center rounded-full text-[16px]" style={{ background: x.color + "2e" }}>{x.emoji}</span>
              ) : (
                <span className="relative grid size-8 place-items-center rounded-full text-[12px] font-bold" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)" }}>{["L", "M", "S", "J"][i]}<i className="absolute -bottom-0.5 -right-0.5 text-[11px] not-italic">{x.emoji}</i></span>
              )}
              <span className="min-w-0 flex-1"><b className="block text-[12.5px]" style={{ color: "var(--sg-hi)" }}>{["Lucas", "Marc", "Sam", "Jules"][i]}</b><span className="text-[11px]" style={{ color: "var(--sg-mute)" }}>coucou 😘</span></span>
              <span className="text-right text-[10px] font-bold uppercase tracking-wide" style={{ color: x.color }}>{x.name}<span className="block font-mono font-normal normal-case" style={{ color: "var(--sg-mute)" }}>{nf(x.min)} ⭐</span></span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
