"use client";

// Conversations, comme Moby : traduction et GIF.
import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { api } from "./shared";

export type Tr = { text: string; from: string };

export async function translate(texts: string[], to: string): Promise<Tr[]> {
  if (!texts.length) return [];
  const r = await api<{ items: Tr[] }>("chat/translate", { texts, to });
  return r.items;
}

const names = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["fr"], { type: "language" }) : null;
export const langName = (code: string) => {
  try { return (names?.of(code) || code).toLowerCase(); } catch { return code; }
};

type Gif = { key: string; w: number; h: number; thumbUrl?: string | null };

export function GifPicker({ acc, onPick, onClose }: { acc: number; onPick: (key: string) => Promise<void>; onClose: () => void }) {
  const [tab, setTab] = useState<"trend" | "saved">("trend");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Gif[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    setItems(null); setErr(null);
    const t = setTimeout(() => {
      const query = tab === "saved" ? "@saved" : q.trim();
      api<{ items: Gif[] }>(`gif/${acc}?q=${encodeURIComponent(query)}`).then((r) => setItems(r.items)).catch((e) => setErr((e as Error).message));
    }, tab === "trend" && q ? 350 : 0);
    return () => clearTimeout(t);
  }, [acc, tab, q]);
  return (
    <div className="absolute inset-x-0 bottom-full z-30 mb-2 rounded-[16px] p-3" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 20px 50px -20px rgb(0 0 0 / 0.8)" }}>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2" style={{ color: "var(--sg-mute)" }} />
          <input className="sq-field" style={{ height: 36, paddingLeft: 32 }} placeholder="Rechercher un GIF…" value={q} autoFocus
            onChange={(e) => { setQ(e.target.value); if (tab !== "trend") setTab("trend"); }} />
        </div>
        <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
      </div>
      <div className="mt-2 flex gap-1">
        <button className="sq-chip" data-on={tab === "trend"} onClick={() => setTab("trend")}>{q.trim() ? "Résultats" : "Tendances"}</button>
        <button className="sq-chip" data-on={tab === "saved"} onClick={() => setTab("saved")}>Enregistrés sur Telegram</button>
      </div>
      <div className="sq-scroll mt-2 max-h-[300px] overflow-y-auto">
        {err ? <p className="py-6 text-center text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        {!items && !err ? <div className="grid place-items-center py-10"><Loader2 className="size-5 animate-spin" style={{ color: "var(--sg-mute)" }} /></div> : null}
        {items && !items.length ? <p className="py-6 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{tab === "saved" ? "Aucun GIF enregistré sur ce compte Telegram." : "Aucun GIF trouvé."}</p> : null}
        <div className="columns-2 gap-2 sm:columns-4">
          {items?.map((g) => (
            <button key={g.key} disabled={!!busy} className="relative mb-2 block w-full overflow-hidden rounded-[10px]" style={{ aspectRatio: `${g.w} / ${g.h}`, background: "var(--sg-s3)" }}
              onClick={async () => { setBusy(g.key); try { await onPick(g.key); } catch (e) { setErr((e as Error).message); } setBusy(null); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.thumbUrl || `/api/tg-file/gif/${acc}/${g.key}`} alt="" loading="lazy" className="size-full object-cover" />
              {busy === g.key ? <span className="absolute inset-0 grid place-items-center" style={{ background: "rgb(0 0 0 / 0.5)" }}><Loader2 className="size-5 animate-spin text-white" /></span> : null}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-right text-[10.5px]" style={{ color: "var(--sg-dim)" }}>GIF de Telegram · un clic l’envoie</p>
    </div>
  );
}
