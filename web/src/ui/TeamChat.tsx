"use client";

// La bulle « Messagerie de l'équipe » en bas à droite (comme Moby) : un fil commun ; les responsables écrivent, tout le monde lit.
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";

type Msg = { id: number; user_id: number; name: string; avatar: string | null; text: string; created_at: string };
type Data = { me: number; canWrite: boolean; unread: number; messages: Msg[] };

export function TeamChat() {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Data | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const load = () => fetch("/api/team-chat", { cache: "no-store" }).then((r) => r.json()).then((j) => j.messages && setD(j)).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!open) return;
    fetch("/api/team-chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ read: true }) }).then(load);
    setTimeout(() => end.current?.scrollIntoView(), 50);
  }, [open, d?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setErr(null);
    const r = await fetch("/api/team-chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || "Erreur");
    setText("");
    load();
  };
  return (
    <>
      <button className="sg-bubble" title="Messagerie de l'équipe" onClick={() => setOpen((v) => !v)}>
        {open ? <X className="size-5" /> : <MessageCircle className="size-5" />}
        {!open && d?.unread ? <span className="sg-bubble-n">{d.unread}</span> : null}
      </button>
      {open ? (
        <div className="sg-pop fixed bottom-20 right-4 z-[65] flex h-[460px] w-[340px] flex-col overflow-hidden">
          <div className="border-b px-4 py-3" style={{ borderColor: "var(--sg-line)" }}>
            <b className="block text-[14px]" style={{ color: "var(--sg-hi)" }}>Messagerie de l’équipe</b>
            <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Les messages des responsables, pour tout le monde</span>
          </div>
          <div className="sq-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            {d?.messages.length ? d.messages.map((m) => {
              const mine = m.user_id === d.me;
              return (
                <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                  {!mine ? <span className="mb-0.5 text-[11px] font-semibold" style={{ color: "var(--sg-mute)" }}>{m.name}</span> : null}
                  <span className="max-w-[85%] whitespace-pre-wrap rounded-[14px] px-3 py-1.5 text-[13px]" style={mine ? { background: "var(--sg-acc)", color: "#fff" } : { background: "var(--sg-s3)", color: "var(--sg-text)" }}>{m.text}</span>
                  <span className="mt-0.5 text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{new Date(m.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              );
            }) : <p className="m-auto text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucun message pour l’instant.</p>}
            <div ref={end} />
          </div>
          {d?.canWrite ? (
            <div className="flex items-end gap-2 border-t p-2" style={{ borderColor: "var(--sg-line)" }}>
              <textarea className="sq-field" style={{ height: 40, padding: "9px 12px", resize: "none" }} placeholder="Écrire à toute l’équipe…" value={text}
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) send(); } }} />
              <button className="sq-btn" style={{ width: 40, padding: 0 }} disabled={!text.trim()} onClick={send}><Send className="size-4" /></button>
            </div>
          ) : <p className="border-t p-3 text-center text-[11.5px]" style={{ borderColor: "var(--sg-line)", color: "var(--sg-dim)" }}>Seuls les responsables écrivent ici.</p>}
          {err ? <p className="px-3 pb-2 text-[12px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        </div>
      ) : null}
    </>
  );
}
