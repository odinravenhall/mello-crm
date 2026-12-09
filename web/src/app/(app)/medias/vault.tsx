"use client";

import { useEffect, useState } from "react";
import { AudioLines, Check, Film, ImageIcon, Loader2 } from "lucide-react";
import { api } from "../conversations/shared";
import { Modal } from "../comptes/Tiles";

// Le coffre de médias d'une modèle (Médias) : types et pièces communes à l'écran Médias, au chat et à l'envoi groupé.
export type VaultCat = { id: number; name: string; position: number; n: number };
export type VaultItem = {
  id: number;
  category_id: number | null;
  kind: "photo" | "video" | "audio";
  mime: string | null;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  has_thumb: boolean;
  title: string | null;
  created_by_name: string | null;
  created_at: string;
  ppv_sent: number;
  ppv_paid: number;
  stars: number;
};
export type VaultData = { categories: VaultCat[]; items: VaultItem[] };

export const thumbOf = (acc: number, id: number) => `/api/tg-file/vault/${acc}/${id}/thumb`;
export const fileOf = (acc: number, id: number) => `/api/tg-file/vault/${acc}/${id}/file`;
export const dur = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export function useVault(acc: number | null) {
  const [data, setData] = useState<VaultData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!acc) return;
    let on = true;
    setErr(null);
    api<VaultData>(`vault/${acc}`).then((d) => on && setData(d)).catch((e) => on && setErr((e as Error).message));
    return () => { on = false; };
  }, [acc, n]);
  return { data, err, reload: () => setN((x) => x + 1) };
}

/** La vignette d'un média (photo, image de la vidéo, ou une icône pour l'audio). */
export function Thumb({ acc, it, size = "100%", fill }: { acc: number; it: VaultItem; size?: number | string; fill?: boolean }) {
  return (
    <span className="relative block overflow-hidden rounded-[5px]" style={fill ? { width: "100%", height: "100%", background: "var(--sg-s3)", borderRadius: 0 } : { width: size, aspectRatio: "1", background: "var(--sg-s3)" }}>
      {it.has_thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbOf(acc, it.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <span className="absolute inset-0 grid place-items-center" style={{ color: "var(--sg-mute)" }}>
          {it.kind === "audio" ? <AudioLines className="size-6" /> : it.kind === "video" ? <Film className="size-6" /> : <ImageIcon className="size-6" />}
        </span>
      )}
      {it.kind !== "photo" ? (
        <span className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded-[3px] px-1 py-px font-mono text-[10px] font-bold" style={{ background: "rgb(0 0 0 / 0.6)", color: "#fff" }}>
          {it.kind === "video" ? <Film className="size-2.5" /> : <AudioLines className="size-2.5" />}{dur(it.duration)}
        </span>
      ) : null}
    </span>
  );
}

/** Choisir un média du coffre d'une modèle (chat, envoi groupé). */
export function VaultPicker({ acc, title = "Choisir dans le coffre", kinds, onPick, onClose }: {
  acc: number;
  title?: string;
  kinds?: VaultItem["kind"][];
  onPick: (it: VaultItem) => void;
  onClose: () => void;
}) {
  const { data, err } = useVault(acc);
  const [cat, setCat] = useState<number | "all">("all");
  const items = (data?.items ?? []).filter((i) => (!kinds || kinds.includes(i.kind)) && (cat === "all" || i.category_id === cat));
  return (
    <Modal title={title} onClose={onClose} wide>
      {err ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!data && !err ? <p className="mt-6 flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement du coffre…</p> : null}
      {data ? (
        <>
          {data.categories.length ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              <button className="sq-chip" data-on={cat === "all"} onClick={() => setCat("all")}>Tout</button>
              {data.categories.map((c) => <button key={c.id} className="sq-chip" data-on={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>)}
            </div>
          ) : null}
          {items.length ? (
            <div className="sq-scroll mt-4 grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {items.map((it) => (
                <button key={it.id} className="group text-left" onClick={() => onPick(it)} title={it.title || ""}>
                  <span className="relative block">
                    <Thumb acc={acc} it={it} />
                    <span className="absolute inset-0 grid place-items-center rounded-[5px] opacity-0 transition group-hover:opacity-100" style={{ background: "rgb(var(--sg-acc-rgb) / 0.25)", boxShadow: "inset 0 0 0 2px var(--sg-acc)" }}>
                      <Check className="size-6" style={{ color: "var(--sg-acc)" }} />
                    </span>
                  </span>
                  {it.title ? <span className="mt-1 block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{it.title}</span> : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-[13px]" style={{ color: "var(--sg-mute)" }}>Rien dans le coffre{kinds ? " pour ce type d’envoi" : ""}. Les médias s’ajoutent dans Chatting → Médias.</p>
          )}
        </>
      ) : null}
    </Modal>
  );
}
