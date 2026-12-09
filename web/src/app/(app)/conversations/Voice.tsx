"use client";

import { useState } from "react";
import { Loader2, Mic, SendHorizontal, Wand2, X } from "lucide-react";
import { api } from "./shared";
import { clipUrl } from "../audio-ia/AudioIA";

/** Vocal IA dans le chat : on tape le texte, on écoute, puis on l'envoie au fan en vrai vocal Telegram. */
export function VoiceComposer({ acc, base, initial, onClose, onSent }: { acc: number; base: string; initial: string; onClose: () => void; onSent: () => void }) {
  const [text, setText] = useState(initial);
  const [model, setModel] = useState<"v2" | "v3">("v2");
  const [clip, setClip] = useState<number | null>(null);
  const [busy, setBusy] = useState<"gen" | "send" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function gen() {
    setBusy("gen"); setErr(null);
    try { const r = await api<{ id: number }>(`voice/${acc}/generate`, { text, model }); setClip(r.id); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  async function send() {
    if (!clip) return;
    setBusy("send"); setErr(null);
    try { await api(`${base}/voice`, { clip }); onSent(); onClose(); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  return (
    <div className="mb-2 rounded-[8px] p-3" style={{ background: "var(--sg-s1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.28)" }}>
      <div className="flex items-center gap-2">
        <Mic className="size-4" style={{ color: "var(--sg-acc)" }} />
        <span className="flex-1 text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>Vocal avec la voix de la modèle</span>
        <div className="sq-segbar">
          <button className="sq-seg" data-on={model === "v2"} onClick={() => { setModel("v2"); setClip(null); }}>Classique</button>
          <button className="sq-seg" data-on={model === "v3"} onClick={() => { setModel("v3"); setClip(null); }}>Expressif</button>
        </div>
        <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
      </div>
      <textarea className="sq-field mt-2" style={{ height: 70, padding: "8px 10px", resize: "vertical", fontSize: 13.5 }} maxLength={1000} value={text}
        onChange={(e) => { setText(e.target.value); setClip(null); }} placeholder="Ce qu’elle dit dans le vocal…" />
      {clip ? <audio src={clipUrl(acc, clip)} controls autoPlay className="mt-2 h-9 w-full" /> : null}
      {err ? <p className="mt-2 text-[12px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="mt-2 flex justify-end gap-2">
        <button className="sq-btn" data-kind="ghost" style={{ height: 34 }} disabled={!text.trim() || !!busy} onClick={gen}>
          {busy === "gen" ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} {clip ? "Refaire" : "Générer"}
        </button>
        <button className="sq-btn" style={{ height: 34 }} disabled={!clip || !!busy} onClick={send} title={clip ? "" : "Génère et écoute d’abord le vocal"}>
          {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />} Envoyer le vocal
        </button>
      </div>
    </div>
  );
}
