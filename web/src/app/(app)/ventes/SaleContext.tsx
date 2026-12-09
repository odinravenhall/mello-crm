"use client";

import { useState } from "react";
import { ZoomIn, X } from "lucide-react";

type Msg = { id: string; out: boolean; text: string | null; kind: string | null; stars: number | null; date: string; by: string | null; sale: boolean };
const KIND: Record<string, string> = { photo: "📷 Photo", video: "🎬 Vidéo", round: "🎬 Vidéo ronde", voice: "🎤 Vocal", audio: "🎵 Audio", file: "📎 Fichier", gif: "GIF", sticker: "Sticker", paid: "🔒 Média payant" };

/** Loupe « Contexte » : les messages qui ont mené à la vente, dans une fenêtre. Rien n'est envoyé. */
export function SaleContext({ acc, user, msg, fan, tz }: { acc: number; user: string; msg: string | null; fan: string; tz: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Msg[] | null>(null);
  const [err, setErr] = useState("");
  async function show() {
    setOpen(true);
    if (list) return;
    const r = await fetch(`/api/stats/contexte?a=${acc}&u=${user}&msg=${msg}`).catch(() => null);
    const j = r && r.ok ? await r.json() : null;
    if (!j) setErr("Impossible de charger la conversation.");
    else setList(j.messages);
  }
  if (!msg) return null;
  return (
    <>
      <button onClick={show} title="Voir le contexte" className="grid size-8 place-items-center rounded-[9px] hover:opacity-80" style={{ color: "var(--sg-mute)" }}><ZoomIn className="size-4" /></button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div className="flex max-h-[80vh] w-full max-w-[480px] flex-col rounded-[18px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: "var(--sg-line)" }}>
              <div>
                <p className="font-bold" style={{ color: "var(--sg-hi)" }}>Contexte de la vente</p>
                <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Avec {fan} · les derniers messages jusqu’au PPV</p>
              </div>
              <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-[9px]" style={{ color: "var(--sg-mute)" }}><X className="size-4" /></button>
            </div>
            <div className="flex flex-col gap-2 overflow-y-auto p-4">
              {err ? <p className="text-[13px]" style={{ color: "#EF4444" }}>{err}</p> : !list ? <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Chargement…</p> : list.map((m) => (
                <div key={m.id} className={`max-w-[80%] rounded-[14px] px-3 py-2 text-[13px] ${m.out ? "self-end" : "self-start"}`}
                  style={m.sale ? { background: "rgb(16 185 129 / 0.16)", border: "1px solid rgb(16 185 129 / 0.5)", color: "var(--sg-hi)" } : m.out ? { background: "rgb(var(--sg-acc-rgb) / 0.18)", color: "var(--sg-hi)" } : { background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-text)" }}>
                  {m.kind ? <p className="text-[12px] font-semibold">{KIND[m.kind] || m.kind}{m.kind === "paid" && m.stars ? ` · ${m.stars} ⭐` : ""}{m.sale ? " · vendu" : ""}</p> : null}
                  {m.text ? <p className="whitespace-pre-wrap break-words">{m.text}</p> : null}
                  <p className="mt-0.5 text-right text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{m.out && m.by ? `${m.by} · ` : ""}{new Date(m.date).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz })}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
