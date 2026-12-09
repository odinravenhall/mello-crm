"use client";

// Conversations → Paiements, comme Moby : le journal des achats de PPV, pourboires et cadeaux, avec recherche d'un fan.
import { useEffect, useState } from "react";
import { Gift, HandCoins, Loader2, Lock, Receipt, Search, X } from "lucide-react";
import { api, Avatar } from "./shared";

type Item = { kind: "ppv" | "tip" | "gift"; accountId: number; userId: string; stars: number; label: string | null; by: string | null; at: string; model: string; name: string };
const KIND = {
  ppv: { label: "Achat", Icon: Lock, color: "var(--sg-acc-soft)" },
  tip: { label: "Pourboire", Icon: HandCoins, color: "var(--sg-good)" },
  gift: { label: "Cadeau", Icon: Gift, color: "#f5a524" },
} as const;
const ORDERS: [string, string][] = [["recent", "Plus récent d’abord"], ["old", "Plus ancien d’abord"], ["big", "Plus gros montant d’abord"]];
const USD = 0.013; // ≈ ce que Telegram reverse pour une étoile

export function Payments({ acc, accs, onClose, onOpen }: { acc: number | null; accs: string; onClose: () => void; onOpen: (c: { acc: number; uid: string }) => void }) {
  const [q, setQ] = useState("");
  const [order, setOrder] = useState("recent");
  const [kind, setKind] = useState<"all" | Item["kind"]>("all");
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ order, ...(acc ? { acc: String(acc) } : accs ? { accs } : {}), ...(q.trim() ? { q: q.trim() } : {}) });
      api<{ items: Item[] }>("chat/payments?" + qs).then((r) => { setItems(r.items); setErr(null); }).catch((e) => setErr((e as Error).message));
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [acc, accs, q, order]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const shown = items?.filter((i) => kind === "all" || i.kind === kind) ?? null;
  const total = shown?.reduce((s, i) => s + i.stars, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[86vh] w-full max-w-[560px] flex-col rounded-[22px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}>
        <div className="flex items-center gap-3 px-5 pt-5">
          <span className="sq-ico size-10"><Receipt className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Paiements</p>
            <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Achats de PPV, pourboires et cadeaux reçus{shown ? ` · ${shown.length} · ${total.toLocaleString("fr-FR")} ⭐ ≈ $${Math.round(total * USD).toLocaleString("fr-FR")}` : ""}</p>
          </div>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>
        <div className="flex gap-2 px-5 pt-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2" style={{ color: "var(--sg-mute)" }} />
            <input className="sq-field" style={{ height: 36, paddingLeft: 32, fontSize: 13 }} placeholder="Rechercher un fan…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </div>
          <select className="sq-field" style={{ height: 36, width: "auto", fontSize: 12.5 }} value={order} onChange={(e) => setOrder(e.target.value)}>
            {ORDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="flex gap-1 px-5 pt-2.5">
          {(["all", "ppv", "tip", "gift"] as const).map((k) => (
            <button key={k} className="sq-chip" data-on={kind === k} onClick={() => setKind(k)}>{k === "all" ? "Tout" : KIND[k].label + "s"}</button>
          ))}
        </div>
        <div className="sq-scroll mt-3 min-h-[200px] flex-1 overflow-y-auto px-3 pb-4">
          {err ? <p className="px-2 py-6 text-center text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {!shown && !err ? <div className="grid place-items-center py-12"><Loader2 className="size-5 animate-spin" style={{ color: "var(--sg-mute)" }} /></div> : null}
          {shown && !shown.length ? (
            <div className="py-12 text-center">
              <span className="sq-ico mx-auto size-11"><Receipt className="size-5" /></span>
              <p className="mt-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>{q.trim() ? "Aucun paiement pour ce fan." : "Aucun paiement pour l’instant."}</p>
            </div>
          ) : null}
          {shown?.map((i, n) => {
            const K = KIND[i.kind];
            return (
              <button key={n} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors hover:bg-[var(--sg-s2)]" onClick={() => onOpen({ acc: i.accountId, uid: i.userId })} title="Ouvrir la conversation">
                <Avatar name={i.name} src={null} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{i.name}</span>
                  <span className="flex items-center gap-1.5 truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
                    <K.Icon className="size-3 shrink-0" style={{ color: K.color }} />{K.label}{i.label && i.kind !== "ppv" ? ` · ${i.label}` : ""} · {i.model}{i.by ? ` · ${i.by}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block text-[13px]" style={{ color: "var(--sg-good)" }}>+{i.stars.toLocaleString("fr-FR")} ⭐</b>
                  <span className="block text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{new Date(i.at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
