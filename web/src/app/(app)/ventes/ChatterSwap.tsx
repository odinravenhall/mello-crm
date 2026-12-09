"use client";

// La pastille du chatteur dans Ventes chatting, avec ⇆ « Changer le chatteur de cette vente » (comme Moby).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check, Loader2 } from "lucide-react";

export function ChatterSwap({ id, chatter, people, canEdit }: { id: number; chatter: string | null; people: { id: number; name: string }[]; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  // Le tableau coupe ce qui dépasse : le menu flotte au-dessus de la page, sous la pastille.
  const setOpen = (v: boolean) => {
    const b = ref.current?.getBoundingClientRect();
    if (v && b) setPos({ top: Math.min(b.bottom + 6, window.innerHeight - 330), left: Math.min(b.left, window.innerWidth - 232) });
    setOpenState(v);
  };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setOpenState(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenState(false); };
    const away = () => setOpenState(false);
    window.addEventListener("mousedown", down); window.addEventListener("keydown", key); window.addEventListener("scroll", away, true);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); window.removeEventListener("scroll", away, true); };
  }, [open]);
  async function pick(by: number | null) {
    setBusy(true); setErr(null);
    const r = await fetch("/api/stats/vente-chatteur", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, by }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Erreur");
    setOpen(false);
    router.refresh();
  }
  const pill = (
    <span className="inline-flex items-center gap-1.5 rounded-[7px] px-2 py-1 text-[12px] font-semibold transition-colors"
      style={{ background: "rgb(var(--sg-ink) / 0.08)", border: `1px solid ${open ? "var(--sg-acc)" : "var(--sg-line2)"}`, color: chatter ? "var(--sg-text)" : "var(--sg-dim)" }}>
      {chatter || "—"}{canEdit ? <ArrowLeftRight className="size-3" style={{ color: "var(--sg-mute)" }} /> : null}
    </span>
  );
  if (!canEdit) return pill;
  return (
    <span ref={ref} className="relative inline-block">
      <button className="rounded-[7px] hover:[&>span]:!border-[var(--sg-acc)]" title="Changer le chatteur de cette vente" onClick={() => setOpen(!open)}>{pill}</button>
      {open && pos ? createPortal(
        <div ref={menu} className="sg-pop mv-pop fixed z-50 w-[220px] p-1.5" style={{ top: pos.top, left: pos.left }}>
          <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold" style={{ color: "var(--sg-mute)" }}>Compter cette vente pour…</p>
          <div className="sq-scroll max-h-[260px] overflow-y-auto">
            {people.map((p) => (
              <button key={p.id} disabled={busy} className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-[var(--sg-s2)]" style={{ color: "var(--sg-text)" }} onClick={() => pick(p.id)}>
                <Check className="size-3.5 shrink-0" style={{ opacity: p.name === chatter ? 1 : 0, color: "var(--sg-acc-soft)" }} />{p.name}
              </button>
            ))}
            <button disabled={busy} className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-[var(--sg-s2)]" style={{ color: "var(--sg-mute)" }} onClick={() => pick(null)}>
              <Check className="size-3.5 shrink-0" style={{ opacity: chatter ? 0 : 1 }} />Personne
            </button>
          </div>
          {busy ? <p className="flex items-center gap-1.5 px-2.5 py-1 text-[11.5px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-3 animate-spin" />Enregistrement…</p> : null}
          {err ? <p className="px-2.5 py-1 text-[11.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        </div>, (document.querySelector(".sg") as HTMLElement | null) ?? document.body,
      ) : null}
    </span>
  );
}
