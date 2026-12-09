"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowLeftToLine, Gift, Columns2, Languages, PanelTop, Archive, ArchiveRestore, Mic, ScrollText, Check, CheckCheck, FileText, Heart, ImagePlus, Loader2, Lock, MailOpen, PanelRightClose, PanelRightOpen, Paperclip, Pencil, Pin, PinOff, Reply, SendHorizontal, Smile, Star, Trash2, UserRoundPlus, UserRoundMinus, X } from "lucide-react";
import { api, Avatar, type Can, type Conv, type Model, type Msg } from "./shared";
import { Thumb, VaultPicker, type VaultItem } from "../medias/vault";
import { VoiceComposer } from "./Voice";
import { GifPicker, langName, translate, type Tr } from "./Extras";
import { FanScriptsList, ScriptCard, ScriptPicker, useFanScripts } from "./ScriptRunner";

type Ppv = { id: number; stars: number; kind: string; caption: string | null; sent_by_name: string | null; sent_at: string; paid_at: string | null };
type Tip = { id: number; kind: "link" | "page" | "gift"; stars: number; usd: number | null; sent_by_name: string | null; sent_at: string; paid_at: string | null; gift: string | null };
/** ≈ dollars payés par le fan pour des étoiles (prix des packs de Telegram), comme sur la page de pourboire. */
const FAN_USD = 0.02;
const usdOf = (stars: number) => Math.round(stars * FAN_USD).toLocaleString("fr-FR");
type ThreadData = { fan: Conv; messages: Msg[]; viewers: string[]; ppvs?: Ppv[]; tips?: Tip[]; tiers?: { name: string; min: number; emoji: string; color: string }[] };

const day = (iso: string) => {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === t.toDateString()) return "Aujourd’hui";
  if (d.toDateString() === y.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
};
const hm = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function Thread({ acc, uid, me, can, model, onBack, onChange, side = false, kept = false, onKeep, onSide, onBring }: {
  acc: number; uid: string; me: { id: number; name: string }; can: Can; model: Model | null; onBack: () => void; onChange: () => void;
  side?: boolean; kept?: boolean; onKeep?: () => void; onSide?: () => void; onBring?: () => void;
}) {
  const [data, setData] = useState<ThreadData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const [ppvOpen, setPpvOpen] = useState(false);
  const [ppvFile, setPpvFile] = useState<File | null>(null);
  const [ppvStars, setPpvStars] = useState(500);
  const [ppvVault, setPpvVault] = useState<VaultItem | null>(null);
  const [picker, setPicker] = useState<null | "free" | "ppv">(null);
  const [panel, setPanel] = useState(true);
  const [older, setOlder] = useState<Msg[]>([]);
  const [loadingOld, setLoadingOld] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const fileIn = useRef<HTMLInputElement>(null);
  const base = `chat/${acc}/${uid}`;
  const [scrPick, setScrPick] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [emo, setEmo] = useState(false);
  const [gif, setGif] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [tipUsd, setTipUsd] = useState(10);
  // Traduction : à la demande par message, tout le fil (en-tête) ou ce qu'on écrit (Alt+T).
  const [tr, setTr] = useState<Record<string, Tr | "…">>({});
  const [trAll, setTrAll] = useState(false);
  const [trOut, setTrOut] = useState(false);
  const [fanLang, setFanLang] = useState<string | null>(null);
  const [outPreview, setOutPreview] = useState<string | null>(null);
  useEffect(() => { try { setTrAll(localStorage.getItem("mello.trAll") === "1"); } catch {} }, []);
  const flag = async (b: Record<string, unknown>) => { try { await api(`${base}/flags`, b); await load(); onChange(); } catch (e) { alert((e as Error).message); } };
  const react = async (m: Msg) => { try { await api(`${base}/react`, { msg: m.id, emoji: "❤" }); setSendErr(null); } catch (e) { setSendErr((e as Error).message); } };
  const paidKey = (data?.ppvs ?? []).filter((p) => p.paid_at).length + ":" + (data?.ppvs?.length ?? 0);
  const { d: scr, reload: reloadScr } = useFanScripts(base, !!can.scripts, paidKey);

  const load = useCallback(async (sync = false) => {
    try {
      const d = await api<ThreadData>(base + (sync ? "?sync=1" : ""));
      setData(d);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [base]);

  useEffect(() => {
    load(true);
    let n = 0;
    const t = setInterval(() => load(++n % 20 === 0), 3000);
    return () => clearInterval(t);
  }, [load]);

  const msgs = [...older.filter((o) => !data?.messages.some((m) => m.id === o.id)), ...(data?.messages ?? [])];

  const fanTexts = msgs.filter((m) => !m.out && m.text && !m.deleted);
  async function trMsgs(list: Msg[]) {
    const todo = list.filter((m) => m.text && !tr[m.id]);
    if (!todo.length) return;
    setTr((x) => ({ ...x, ...Object.fromEntries(todo.map((m) => [m.id, "…" as const])) }));
    try {
      const r = await translate(todo.map((m) => m.text!), "fr");
      setTr((x) => ({ ...x, ...Object.fromEntries(todo.map((m, i) => [m.id, r[i]])) }));
    } catch (e) {
      setTr((x) => { const y = { ...x }; for (const m of todo) delete y[m.id]; return y; });
      setSendErr((e as Error).message);
    }
  }
  const fanKey = fanTexts.slice(-60).map((m) => m.id).join(",");
  useEffect(() => { if (trAll) trMsgs(fanTexts.slice(-60)); }, [trAll, fanKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // La langue du fan : devinée sur ses derniers messages (anglais si on ne sait pas).
  useEffect(() => {
    if (!trOut || fanLang) return;
    const last = fanTexts.slice(-5).map((m) => m.text!).join("\n");
    if (!last) { setFanLang("en"); return; }
    translate([last], "fr").then(([x]) => setFanLang(x?.from && x.from !== "fr" ? x.from : "en")).catch(() => setFanLang("en"));
  }, [trOut, fanLang, fanKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!trOut || !fanLang || !text.trim() || ppvOpen) { setOutPreview(null); return; }
    const t = setTimeout(() => translate([text.trim()], fanLang).then(([x]) => setOutPreview(x?.text ?? null)).catch(() => setOutPreview(null)), 450);
    return () => clearTimeout(t);
  }, [trOut, fanLang, text, ppvOpen]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.altKey && (e.key === "t" || e.key === "T")) { e.preventDefault(); setTrOut((v) => !v); } };
    if (side) return;
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [side]);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  async function loadOlder() {
    const first = msgs[0];
    if (!first) return;
    setLoadingOld(true);
    const el = box.current;
    const h = el?.scrollHeight ?? 0;
    try {
      const d = await api<ThreadData>(`${base}?before=${first.id}`);
      setOlder((o) => [...d.messages, ...o]);
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
    } catch {}
    setLoadingOld(false);
  }

  // Un seul champ de texte : en mode PPV, ce qu'on écrit part AVEC le média payant (sa légende), pas à côté.
  const ppvReady = ppvOpen && (!!ppvFile || !!ppvVault) && ppvStars >= 1 && ppvStars <= 10000;
  async function send() {
    const t = text.trim();
    if (sending || (ppvOpen ? !ppvReady : !t && !tipOpen)) return;
    setSending(true);
    setSendErr(null);
    try {
      if (tipOpen) {
        await api(`${base}/tip`, { usd: tipUsd, text: t });
        setTipOpen(false);
      } else if (ppvOpen && ppvVault) {
        await api(`${base}/vault`, { item: ppvVault.id, stars: ppvStars, caption: t });
        setPpvVault(null);
        setPpvOpen(false);
      } else if (ppvOpen && ppvFile) {
        await sendFile(ppvFile, "ppv", { stars: String(ppvStars), caption: t });
        setPpvFile(null);
        setPpvOpen(false);
      } else {
        const out = trOut && fanLang ? (await translate([t], fanLang))[0]?.text || t : t;
        await api(`${base}/send`, { text: out, replyTo: replyTo?.id ?? null });
        setReplyTo(null);
      }
      setText("");
      stick.current = true;
      await load();
      onChange();
    } catch (e) {
      setSendErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function sendFile(f: File, kind: "file" | "ppv", extra: Record<string, string> = {}) {
    const qs = new URLSearchParams({ name: f.name, type: f.type, ...extra });
    const r = await fetch(`/api/tg-upload/${base}/${kind}?${qs}`, { method: "POST", body: f, headers: { "content-type": "application/octet-stream" } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Envoi refusé");
    stick.current = true;
    await load();
    onChange();
  }

  // Un média du coffre, gratuit : il part tout de suite, avec le texte du champ comme légende.
  async function sendFreeVault(it: VaultItem) {
    setPicker(null);
    setSending(true);
    setSendErr(null);
    try {
      await api(`${base}/vault`, { item: it.id, caption: text.trim() });
      setText("");
      stick.current = true;
      await load();
      onChange();
    } catch (e) {
      setSendErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function del(m: Msg) {
    if (!confirm("Supprimer ce message pour tout le monde ?")) return;
    try {
      await api(`${base}/delete`, { msg: m.id });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  const fan = data?.fan;
  const lastSeen = [...msgs].reverse().find((m) => !m.out)?.date ?? null;
  const viewers = data?.viewers ?? [];
  let lastDay = "";

  return (
    <>
      <section className={`sg-col sg-thread flex min-h-0 min-w-0 flex-col ${side ? "hidden w-[420px] shrink-0 border-l lg:flex" : "flex-1"}`} style={side ? { borderColor: "var(--sg-line)" } : undefined}>
        <header className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: "var(--color-line)" }}>
          <span className="md:hidden"><button className="sg-icon-btn" onClick={onBack} title="Retour"><ArrowLeft className="size-4" /></button></span>
          <Avatar name={fan?.name || "?"} src={null} size={38} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold" style={{ color: "var(--sg-hi)" }}>
              {fan?.name || "…"}
              {fan && can.notes ? <button className="sg-icon-btn" style={{ width: 22, height: 22 }} title="Renommer le fan (seulement pour l’équipe)" onClick={() => { const n = prompt(`Nom affiché pour l’équipe (vide = « ${fan.realName || fan.name} »)`, fan.alias || ""); if (n !== null) flag({ alias: n }); }}><Pencil className="size-3" /></button> : null}
            </p>
            <p className="truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>
              {[lastSeen ? "Vu le " + new Date(lastSeen).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " à " + hm(lastSeen) : null, fan?.username ? "@" + fan.username : null, model ? "avec " + model.name : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          {fan?.tier ? <span className="sq-tag hidden sm:inline-flex" style={{ color: "var(--sg-good)", background: "rgb(var(--sg-good-rgb) / 0.12)" }}>{fan.tier} · {fan.spent} ⭐</span> : null}
          {fan && side ? (
            <div className="flex items-center gap-0.5">
              <button className="sg-icon-btn" data-on={trAll} title={trAll ? "Arrêter de traduire" : "Traduire les messages du fan"} onClick={() => setTrAll(!trAll)}><Languages className="size-4" /></button>
              <button className="sg-icon-btn" title="La ramener au centre" onClick={onBring}><ArrowLeftToLine className="size-4" /></button>
              <button className="sg-icon-btn" title="Fermer" onClick={onBack}><X className="size-4" /></button>
            </div>
          ) : fan ? (
            <div className="flex items-center gap-0.5">
              <button className="sg-icon-btn" data-on={fan.pinned} title={fan.pinned ? "Désépingler" : "Épingler en haut de la liste"} onClick={() => flag({ pinned: !fan.pinned })}>{fan.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}</button>
              <button className="sg-icon-btn" title="Marquer comme non lu" onClick={async () => { await flag({ unread: true }); onBack(); }}><MailOpen className="size-4" /></button>
              <button className="sg-icon-btn" title={fan.archived ? "Sortir des archives" : "Archiver"} onClick={async () => { await flag({ archived: !fan.archived }); if (!fan.archived) onBack(); }}>{fan.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}</button>
              {onKeep ? <button className="sg-icon-btn" data-on={kept} title={kept ? "Retirer l’onglet du Multi Chat" : "Garder l’onglet dans le Multi Chat"} onClick={onKeep}><PanelTop className="size-4" /></button> : null}
              <button className="sg-icon-btn" data-on={trAll} title={trAll ? "Arrêter de traduire" : "Traduire les messages du fan"} onClick={() => { const v = !trAll; setTrAll(v); try { localStorage.setItem("mello.trAll", v ? "1" : "0"); } catch {} }}><Languages className="size-4" /></button>
              {onSide ? <span className="hidden lg:inline-flex"><button className="sg-icon-btn" title="Ouvrir à droite en Multi Chat" onClick={onSide}><Columns2 className="size-4" /></button></span> : null}
              {can.assign ? (
                <button className="sg-icon-btn" data-on={fan.assignedTo === me.id} title={fan.assignedTo === me.id ? "Me désassigner" : fan.assignedTo ? `Assigné à ${fan.assignedName} — me l’assigner` : "M’assigner ce fan"}
                  onClick={async () => { await api(`${base}/assign`, { off: fan.assignedTo === me.id }); load(); onChange(); }}>
                  {fan.assignedTo === me.id ? <UserRoundMinus className="size-4" /> : <UserRoundPlus className="size-4" />}
                </button>
              ) : null}
            </div>
          ) : null}
          <span className={side ? "hidden" : "hidden lg:block"}>
            <button className="sg-icon-btn" onClick={() => setPanel(!panel)} title={panel ? "Masquer la fiche" : "Afficher la fiche"}>
              {panel ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
            </button>
          </span>
        </header>

        {viewers.length ? (
          <div className="flex items-center gap-2 px-4 py-2 text-[12.5px]" style={{ background: "rgb(var(--sg-warn-rgb) / 0.1)", color: "var(--sg-warn)", borderBottom: "1px solid rgb(var(--sg-warn-rgb) / 0.25)" }}>
            <Lock className="size-3.5" /> {viewers.join(", ")} {viewers.length > 1 ? "sont" : "est"} déjà sur cette conversation.
          </div>
        ) : null}

        <div
          ref={box}
          className="sq-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3 md:px-6"
          onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        >
          {err ? <p className="py-6 text-center text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {!data && !err ? <div className="grid flex-1 place-items-center"><Loader2 className="size-5 animate-spin" style={{ color: "var(--sg-mute)" }} /></div> : null}
          {data && msgs.length >= 40 ? (
            <button className="mx-auto my-2 text-[12px] font-semibold" style={{ color: "var(--sg-acc)" }} disabled={loadingOld} onClick={loadOlder}>
              {loadingOld ? "Chargement…" : "Messages plus anciens"}
            </button>
          ) : null}
          {msgs.map((m) => {
            const d = day(m.date);
            const sep = d !== lastDay ? ((lastDay = d), <p key={"d" + m.id} className="sg-day">{d}</p>) : null;
            return (
              <div key={m.id} className="contents">
                {sep}
                <Bubble m={m} acc={acc} uid={uid} canDel={can.del} onDel={() => del(m)} onReply={() => setReplyTo(m)} onReact={() => react(m)}
                  tr={tr[m.id]} onTr={() => (tr[m.id] ? setTr((x) => { const y = { ...x }; delete y[m.id]; return y; }) : trMsgs([m]))} />
              </div>
            );
          })}
        </div>

        <div className="sg-write shrink-0 px-3 pb-3 md:px-6 md:pb-5">
          {sendErr ? <p className="mb-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{sendErr}</p> : null}
          {ppvOpen ? (
            <PpvComposer
              acc={acc}
              file={ppvFile}
              setFile={(f) => { setPpvFile(f); if (f) setPpvVault(null); }}
              vaultItem={ppvVault}
              onVault={() => setPicker("ppv")}
              stars={ppvStars}
              setStars={setPpvStars}
              onClose={() => { setPpvOpen(false); setPpvFile(null); setPpvVault(null); }}
            />
          ) : null}
          {tipOpen ? (
            <div className="mb-2 rounded-[14px] p-3" style={{ background: "rgb(245 158 11 / 0.08)", border: "1px solid rgb(245 158 11 / 0.3)" }}>
              <div className="flex items-center gap-2">
                <Gift className="size-4" style={{ color: "#F59E0B" }} />
                <b className="flex-1 text-[13px]" style={{ color: "var(--sg-hi)" }}>Page de pourboire</b>
                <button className="sg-icon-btn" style={{ width: 24, height: 24 }} onClick={() => setTipOpen(false)}><X className="size-3.5" /></button>
              </div>
              <p className="mt-1 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Le fan reçoit ton message + « 👉 TIPS ICI 👈 » : une page avec la photo de la modèle où il choisit son montant en dollars (celui-ci est proposé d’office), puis il paie en étoiles au bot PPV.</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {[5, 10, 25, 50, 100].map((v) => (
                  <button key={v} className="sq-chip" data-on={tipUsd === v} onClick={() => setTipUsd(v)}>{v} $</button>
                ))}
                <input className="sq-field" type="number" min={1} max={1000} value={tipUsd} onChange={(e) => setTipUsd(Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))))} style={{ width: 80, height: 30 }} /> <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>$</span>
              </div>
              <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
                Le fan paie ≈ {tipUsd} $ · lien de {Math.max(1, Math.round(tipUsd / 0.02))} ⭐ · vous touchez ≈ {(Math.max(1, Math.round(tipUsd / 0.02)) * 0.013).toFixed(2).replace(".", ",")} $
              </p>
            </div>
          ) : null}
          {picker ? (
            <VaultPicker
              acc={acc}
              title={picker === "ppv" ? "Média du PPV" : "Envoyer un média du coffre (gratuit)"}
              kinds={picker === "ppv" ? ["photo", "video"] : undefined}
              onClose={() => setPicker(null)}
              onPick={(it) => { if (picker === "ppv") { setPpvVault(it); setPpvFile(null); setPicker(null); } else sendFreeVault(it); }}
            />
          ) : null}
          {can.scripts && scr && fan ? (
            <ScriptCard acc={acc} base={base} fanName={fan.name} runs={scr.runs} can={can} reload={reloadScr}
              onSent={() => { stick.current = true; load(); onChange(); }} />
          ) : null}
          {voiceOpen ? (
            <VoiceComposer acc={acc} base={base} initial={text} onClose={() => setVoiceOpen(false)}
              onSent={() => { setText(""); stick.current = true; load(); onChange(); }} />
          ) : null}
          {scrPick && scr ? <ScriptPicker base={base} data={scr} onClose={() => setScrPick(false)} onStarted={() => { setScrPick(false); reloadScr(); }} /> : null}
          {replyTo ? (
            <div className="mb-2 flex items-center gap-2 rounded-[12px] px-3 py-2 text-[12.5px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.1)", borderLeft: "3px solid var(--sg-acc)" }}>
              <Reply className="size-3.5 shrink-0" style={{ color: "var(--sg-acc-soft)" }} />
              <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{replyTo.text || "Média"}</span>
              <button className="sg-icon-btn" style={{ width: 22, height: 22 }} onClick={() => setReplyTo(null)}><X className="size-3.5" /></button>
            </div>
          ) : null}
          <div className="sq-composer relative">
            {emo ? <EmojiPop onPick={(e) => setText((t) => t + e)} onClose={() => setEmo(false)} /> : null}
            {gif ? <GifPicker acc={acc} onClose={() => setGif(false)} onPick={async (key) => { await api(`${base}/gif`, { key }); setGif(false); stick.current = true; await load(); onChange(); }} /> : null}
            {trOut && outPreview && text.trim() ? (
              <p className="mx-3 mt-2 rounded-[10px] px-3 py-1.5 text-[12.5px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.1)", color: "var(--sg-text)" }}>
                <Languages className="mr-1.5 inline size-3.5" style={{ color: "var(--sg-acc-soft)" }} />Partira en {langName(fanLang!)} : <b style={{ color: "var(--sg-hi)" }}>{outPreview}</b>
              </p>
            ) : null}
            <textarea
              className="block w-full resize-none bg-transparent px-4 pt-3 text-[14px] outline-none"
              style={{ color: "var(--sg-hi)", minHeight: 48, maxHeight: 180 }}
              rows={Math.min(6, Math.max(1, text.split("\n").length))}
              placeholder={model?.status !== "online" ? "Le compte de la modèle est déconnecté" : tipOpen ? "Ton petit mot avec le lien (facultatif)…" : ppvOpen ? "Message qui accompagne le PPV (facultatif)…" : trOut ? `Écris en français, ça partira en ${fanLang ? langName(fanLang) : "…"}` : "Écrire un message… (Entrée pour envoyer)"}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <div className={`sg-sendrow flex items-center gap-1 px-2 pb-2 ${side ? "[&_.sq-tool>span:not([data-gif])]:hidden" : ""}`}>
              <button className="sq-tool" data-on={emo} onClick={() => setEmo(!emo)} title="Emojis"><Smile className="size-4" /></button>
              {can.media ? (
                <>
                  <input
                    ref={fileIn}
                    type="file"
                    hidden
                    accept="image/*,video/*,audio/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      setSending(true);
                      setSendErr(null);
                      try { await sendFile(f, "file", { caption: text.trim() }); setText(""); } catch (er) { setSendErr((er as Error).message); }
                      setSending(false);
                    }}
                  />
                  <button className="sq-tool" onClick={() => fileIn.current?.click()} title="Envoyer une photo, une vidéo ou un audio (gratuit)"><Paperclip className="size-4" /><span>Média</span></button>
                  <button className="sq-tool" onClick={() => setPicker("free")} title="Envoyer un média du coffre (gratuit)"><Archive className="size-4" /><span>Coffre</span></button>
                  <button className="sq-tool" data-on={gif} onClick={() => setGif(!gif)} title="Envoyer un GIF"><span data-gif className="rounded-[4px] border px-1 text-[9.5px] font-bold leading-[14px]" style={{ borderColor: "currentColor" }}>GIF</span></button>
                </>
              ) : null}
              {can.ppv ? (
                <button className="sq-tool" data-on={ppvOpen} onClick={() => { setPpvOpen(!ppvOpen); setTipOpen(false); }} title="Envoyer un média payant en étoiles">
                  <Star className="size-4" /><span>PPV</span>
                </button>
              ) : null}
              {can.ppv ? (
                <button className="sq-tool" data-on={tipOpen} onClick={() => { setTipOpen(!tipOpen); setPpvOpen(false); }} title="Envoyer un lien de pourboire en étoiles">
                  <Gift className="size-4" /><span>Pourboire</span>
                </button>
              ) : null}
              {can.voice && model?.has_voice ? (
                <button className="sq-tool" data-on={voiceOpen} onClick={() => setVoiceOpen(!voiceOpen)} title="Envoyer un vocal avec la voix de la modèle">
                  <Mic className="size-4" /><span>Vocal</span>
                </button>
              ) : null}
              {can.scripts ? (
                <button className="sq-tool" onClick={() => setScrPick(true)} title="Lancer un script pas à pas">
                  <ScrollText className="size-4" /><span>Script</span>
                </button>
              ) : null}
              <button className="sq-tool" data-on={trOut} onClick={() => setTrOut(!trOut)} title="Écrire en français, envoyer dans la langue du fan (Alt+T)"><Languages className="size-4" /></button>
              <span className="flex-1" />
              {tipOpen ? (
                <button className="sq-btn" style={{ height: 36 }} disabled={!(tipUsd >= 1) || sending} onClick={send}>
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />} Envoyer la page · {tipUsd} $
                </button>
              ) : ppvOpen ? (
                <button className="sq-btn" style={{ height: 36 }} disabled={!ppvReady || sending} onClick={send} title={ppvFile || ppvVault ? "" : "Choisis d’abord la photo ou la vidéo"}>
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} Envoyer à {ppvStars || 0} ⭐
                </button>
              ) : (
                <button className="sq-btn" style={{ height: 36 }} disabled={!text.trim() || sending} onClick={send}>
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {panel && fan && !side ? <FanPanel fan={fan} model={model} can={can} base={base} reload={load} ppvs={data?.ppvs ?? []} tips={data?.tips ?? []} tiers={data?.tiers}
        scripts={can.scripts && scr ? <FanScriptsList base={base} runs={scr.runs} reload={reloadScr} /> : null} /> : null}
    </>
  );
}

function Bubble({ m, acc, uid, canDel, onDel, onReply, onReact, tr, onTr }: {
  m: Msg; acc: number; uid: string; canDel: boolean; onDel: () => void; onReply: () => void; onReact: () => void; tr?: Tr | "…"; onTr: () => void;
}) {
  const src = `/api/tg-file/chat/${acc}/${uid}/media/${m.id}`;
  const visual = m.kind && ["photo", "video", "round", "gif", "sticker"].includes(m.kind);
  const me = m.out;
  const tipUrl = m.tip_kind === "page" ? (m.text?.includes("👉 TIPS ICI 👈") ? "👉 TIPS ICI 👈" : "💝 Faire un pourboire") : m.text?.match(/https:\/\/t\.me\/(\$[\w-]+|invoice\/[\w-]+)/)?.[0] ?? null;
  return (
    <div className={`group flex ${me ? "justify-end" : "justify-start"}`}>
      <div className={`flex max-w-[78%] flex-col ${me ? "items-end" : "items-start"}`}>
        {m.kind === "paid" ? (
          <PpvBubble m={m} src={src} />
        ) : (
          <div
            className={`overflow-hidden ${me ? "sq-bubble-me rounded-2xl rounded-br-md" : "sq-bubble-fan rounded-2xl rounded-bl-md"}`}
            style={m.deleted ? { opacity: 0.45 } : undefined}
          >
            {visual ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="" loading="lazy" className="block max-h-[320px] w-auto max-w-full object-cover" style={{ minWidth: 120, minHeight: 80, background: "rgb(var(--sg-ink) / 0.05)" }} />
            ) : null}
            {m.kind === "voice" || m.kind === "audio" ? <audio src={src} controls preload="none" className="m-2 h-9 w-[240px]" /> : null}
            {m.kind && !visual && !["voice", "audio"].includes(m.kind) ? (
              <p className="px-3.5 pt-2 text-[12.5px]" style={{ color: "var(--sg-mute)" }}><FileText className="mr-1 inline size-3.5" />{{ file: "Fichier", geo: "Position", contact: "Contact" }[m.kind] ?? "Message"}</p>
            ) : null}
            {tipUrl ? (
              <p className="flex items-center gap-1.5 px-3.5 pt-2 text-[12px] font-semibold" style={{ opacity: 0.85 }}><Gift className="size-3.5" /> {m.tip_kind === "page" ? (m.tip_paid_at ? `Pourboire reçu · ≈ ${Math.round((m.tip_stars || 0) * 0.02)} $ (${m.tip_stars} ⭐)` : `Page de pourboire · ${m.tip_usd ?? "?"} $ proposé`) : "Lien de pourboire en étoiles"}</p>
            ) : null}
            {m.text && (!tipUrl || m.text.replace(tipUrl, "").trim()) ? <p className="whitespace-pre-wrap break-words px-3.5 py-2 text-[14px] leading-relaxed">{tr && tr !== "…" && tr.from !== "fr" ? tr.text : tipUrl ? m.text.replace(tipUrl, "").trim() : m.text}</p> : visual ? null : !m.kind ? <p className="px-3.5 py-2 text-[14px]">…</p> : <div className="h-2" />}
            {m.text && tr ? (
              <p className="-mt-1 flex items-center gap-1 px-3.5 pb-2 text-[11px]" style={{ opacity: 0.7 }} title={tr !== "…" ? "Original : " + m.text : undefined}>
                <Languages className="size-3" />{tr === "…" ? "Traduction…" : tr.from === "fr" ? "Déjà en français" : `Traduit en français (${langName(tr.from)})`}
              </p>
            ) : null}
          </div>
        )}
        <p className="mt-0.5 flex items-center gap-1.5 px-1 font-mono text-[10px]" style={{ color: "var(--sg-dim)" }}>
          {m.deleted ? <span>supprimé ·</span> : null}
          {me && m.sent_by_name ? <span>{m.sent_by_name} ·</span> : me ? <span>téléphone ·</span> : null}
          {hm(m.date)}
          {me ? m.seen ? <CheckCheck className="size-3" style={{ color: "var(--sg-acc)" }} /> : <Check className="size-3" /> : null}
          {!m.deleted ? (
            <span className="ml-1 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
              <button title="Répondre" onClick={onReply}><Reply className="size-3" /></button>
              {!me ? <button title="Réagir ❤️" onClick={onReact}><Heart className="size-3" /></button> : null}
              {!me && m.text ? <button title={tr ? "Voir l’original" : "Traduire"} onClick={onTr}><Languages className="size-3" /></button> : null}
              {me && canDel ? <button title="Supprimer pour tout le monde" onClick={onDel}><Trash2 className="size-3" /></button> : null}
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function PpvBubble({ m, src }: { m: Msg; src: string }) {
  const paid = !!m.paid_at;
  const paidAt = m.paid_at ? new Date(m.paid_at) : null;
  const paidLabel = paidAt
    ? "Payé " + (paidAt.toDateString() === new Date().toDateString() ? "à " + hm(m.paid_at!) : "le " + paidAt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " à " + hm(m.paid_at!))
    : "";
  const state = paid ? [paidLabel, "var(--sg-good)"] : m.seen ? ["Vu · non payé", "var(--sg-warn)"] : ["Envoyé", "var(--sg-mute)"];
  return (
    <div className="w-[230px] overflow-hidden rounded-[8px]" style={{ background: "var(--sg-s2)", border: `1px solid ${paid ? "rgb(var(--sg-good-rgb) / 0.45)" : "var(--sg-line2)"}` }}>
      <div className="relative h-[200px] overflow-hidden" style={{ background: "#2a332e" }}>
        {m.out ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="absolute inset-0 size-full object-cover" style={{ filter: paid ? "none" : "blur(18px) brightness(0.8)", transform: paid ? undefined : "scale(1.15)" }} onError={(e) => ((e.currentTarget.style.display = "none"))} />
        ) : null}
        <span className="absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: "rgb(0 0 0 / 0.45)", color: "#fff" }}>
          {m.ppv_kind === "video" ? "1 vidéo" : "1 photo"}
        </span>
        <span className="absolute left-1/2 top-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-[4px] px-3 py-1.5 font-mono text-[14px] font-bold" style={{ background: "rgb(0 0 0 / 0.55)", color: "#fff" }}>
          {paid ? <Check className="size-4" /> : <Lock className="size-3.5" />} {m.stars} <Star className="size-3.5" fill="var(--sg-star)" color="var(--sg-star)" />
        </span>
      </div>
      {m.text ? <p className="whitespace-pre-wrap break-words px-3 pt-2 text-[13px]" style={{ color: "var(--sg-hi)" }}>{m.text}</p> : null}
      <p className="flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold" style={{ color: state[1] }}>
        <span className="size-1.5 rounded-[1px]" style={{ background: state[1] }} /> {state[0]}
      </p>
    </div>
  );
}

const PRICES = [250, 500, 1000, 2500];

/** Le média payant : la photo ou la vidéo et le prix. Le texte s'écrit dans le champ du dessous, comme un message normal. */
function PpvComposer({ acc, file, setFile, vaultItem, onVault, stars, setStars, onClose }: {
  acc: number; file: File | null; setFile: (f: File | null) => void; vaultItem: VaultItem | null; onVault: () => void; stars: number; setStars: (n: number) => void; onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  return (
    <div className="mb-2 flex items-center gap-3 rounded-[8px] p-3" style={{ background: "var(--sg-s1)", border: "1px solid rgb(var(--sg-star-rgb) / 0.25)" }}>
      {vaultItem ? (
        <button className="relative size-[76px] shrink-0" onClick={onVault} title="Changer de média du coffre"><Thumb acc={acc} it={vaultItem} size={76} /></button>
      ) : (
      <button
        className="relative grid size-[76px] shrink-0 place-items-center overflow-hidden rounded-[5px]"
        style={{ background: "rgb(var(--sg-ink) / 0.05)", border: "1px dashed rgb(var(--sg-ink) / 0.18)", color: "var(--sg-mute)" }}
        onClick={() => pick.current?.click()}
        title="Choisir la photo ou la vidéo"
      >
        {url && file?.type.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : url ? (
          <video src={url} className="absolute inset-0 size-full object-cover" muted />
        ) : (
          <span className="flex flex-col items-center gap-1 text-[10.5px]"><ImagePlus className="size-5" />Média</span>
        )}
      </button>
      )}
      <input ref={pick} type="file" hidden accept="image/*,video/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFile(f); }} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>
          <Star className="size-3.5" fill="var(--sg-star)" color="var(--sg-star)" /> Média payant en étoiles
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {PRICES.map((p) => (
            <button key={p} className="sq-chip" data-on={stars === p} onClick={() => setStars(p)}>{p} ⭐</button>
          ))}
          <input className="sq-field" style={{ width: 86, height: 28, fontSize: 12.5 }} type="number" min={1} max={10000} value={stars} onChange={(e) => setStars(Number(e.target.value))} title="Prix libre (1 à 10 000 ⭐)" />
        </div>
        <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
          {file || vaultItem ? "Écris le message en dessous (facultatif) : il part avec le média, flouté, à débloquer pour " + (stars || 0) + " ⭐." : "Choisis la photo ou la vidéo à gauche, ou "}
          {!file && !vaultItem ? <button className="font-semibold underline" style={{ color: "var(--sg-acc)" }} onClick={onVault}>prends-la dans le coffre</button> : null}
          {file || vaultItem ? <> <button className="font-semibold underline" style={{ color: "var(--sg-acc)" }} onClick={onVault}>Coffre</button></> : null}
        </p>
      </div>
      <button className="sg-icon-btn self-start" onClick={onClose} title="Annuler le PPV"><X className="size-4" /></button>
    </div>
  );
}

const SHEET_LABELS: [string, string][] = [["firstName", "Prénom"], ["age", "Âge"], ["city", "Ville"], ["story", "Histoire"], ["likes", "Elle aime"], ["never", "Jamais"], ["tone", "Ton"], ["notes", "À savoir"]];

const DEFAULT_FAN_TIERS: [number, string, string, string][] = [[50000, "VIP", "#F59E0B", "👑"], [25000, "Grosse baleine", "#A855F7", "🐳"], [10000, "Baleine", "#6366F1", "🐋"], [2500, "Gros payeur", "#06B6D4", "💎"], [1, "Payeur", "#22C55E", "💵"]];
const SHEET_GROUPS: [string, [keyof NonNullable<Conv["sheet"]>, string, string][]][] = [
  ["Argent", [["job", "Métier", "ex. infirmier"], ["payday", "Jour de paie", "ex. le 5"], ["salary", "Salaire", "ex. 2 000 €"]]],
  ["Sa vie", [["firstName", "Prénom", "son vrai prénom"], ["age", "Âge", ""], ["city", "Ville", ""], ["hobbies", "Loisirs", ""], ["sport", "Sport", ""]]],
];

function FanPanel({ fan, model, can, base, reload, ppvs, tips, scripts, tiers }: { fan: Conv; model: Model | null; can: Can; base: string; reload: () => void; ppvs: Ppv[]; tips: Tip[]; scripts?: React.ReactNode; tiers?: ThreadData["tiers"] }) {
  const FAN_TIERS: [number, string, string, string][] = tiers?.length ? [...tiers].sort((a, b) => b.min - a.min).map((x) => [x.min, x.name, x.color, x.emoji]) : DEFAULT_FAN_TIERS;
  const [notes, setNotes] = useState(fan.notes || "");
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState<"fan" | "model" | "stats">("fan");
  useEffect(() => { setNotes(fan.notes || ""); setSaved(true); }, [fan.userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheet = model?.sheet || {};
  const sheetRows = SHEET_LABELS.filter(([k]) => (sheet as Record<string, string>)[k]?.trim());
  const t = FAN_TIERS.find(([min]) => fan.spent >= min);
  const next = [...FAN_TIERS].reverse().find(([min]) => fan.spent < min);
  const lastPaid = ppvs.find((p) => p.paid_at)?.paid_at;
  const pend = ppvs.filter((p) => !p.paid_at);
  const paid = ppvs.filter((p) => p.paid_at);
  const tipsIn = tips.filter((x) => x.paid_at);
  const tipStars = tipsIn.reduce((x, p) => x + p.stars, 0);
  const ppvStars = paid.reduce((x, p) => x + p.stars, 0);
  const tipsOut = tips.filter((x) => x.kind !== "gift");

  return (
    <aside className="sg-col sq-scroll hidden w-[320px] shrink-0 overflow-y-auto lg:block">
      <div className="flex flex-col items-center px-4 pb-3 pt-6 text-center">
        <div className="relative">
          <Avatar name={fan.name} src={null} size={64} />
          {t ? <span className="absolute -bottom-1 -right-1 text-[18px]">{t[3]}</span> : null}
        </div>
        <p className="mt-2.5 text-[15px] font-semibold" style={{ color: "var(--sg-hi)" }}>{fan.name}</p>
        <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{[fan.username ? "@" + fan.username : null, fan.premium ? "Premium" : null].filter(Boolean).join(" · ") || "Telegram"}</p>
        <div className="mt-3 grid w-full grid-cols-2 gap-2">
          <Stat v={`${fan.spent} ⭐`} l="ventes chatting" green={fan.spent > 0} />
          <Stat v={fan.ocSpentUsd != null ? `${Math.round(fan.ocSpentUsd)} $` : "—"} l="ventes OnlyChat" />
        </div>
      </div>

      <div className="mx-3 mb-3 rounded-[16px] p-3" style={{ background: t ? `linear-gradient(135deg, ${t[2]}33, transparent)` : "rgb(var(--sg-ink) / 0.03)", border: "1px solid " + (t ? t[2] + "55" : "var(--sg-line)") }}>
        <p className="flex items-center gap-2 text-[13.5px] font-bold" style={{ color: t ? t[2] : "var(--sg-mute)" }}>{t ? <>{t[3]} {t[1]}</> : "Pas encore acheteur"}</p>
        <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
          {next ? `Encore ${next[0] - fan.spent} ⭐ pour ${next[1]}` : "Palier le plus haut"}
          {lastPaid ? ` · dernier achat le ${new Date(lastPaid).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : ""}
        </p>
        {next ? <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round((fan.spent / next[0]) * 100))}%`, background: next[2] }} /></div> : null}
      </div>

      <div className="mx-3 sq-segbar flex">
        <button className="sq-seg flex-1 justify-center" data-on={tab === "fan"} onClick={() => setTab("fan")}>Fiche</button>
        <button className="sq-seg flex-1 justify-center" data-on={tab === "model"} onClick={() => setTab("model")}>Modèle</button>
        <button className="sq-seg flex-1 justify-center" data-on={tab === "stats"} onClick={() => setTab("stats")}>Stats</button>
      </div>

      {tab === "fan" ? (
        <div className="flex flex-col gap-3 p-3">
          <FanLists base={base} canEdit={can.notes} uid={fan.userId} />
          {model?.oc_linked ? <OcToggle fan={fan} base={base} canEdit={can.notes} reload={reload} /> : null}
          {scripts}
          <div className="rounded-[12px] px-3 py-2.5" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
            <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--sg-dim)" }}>Source</p>
            {fan.src ? (
              <p className="mt-0.5 text-[13px]" style={{ color: "var(--sg-hi)" }}>{fan.src.name}
                <span className="block text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{fan.src.kind === "dm" ? "lien DM" : `canal ${fan.src.channel || ""}`}{fan.src.source ? " · " + fan.src.source : ""}{fan.src.at ? " · " + new Date(fan.src.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : ""}</span></p>
            ) : <p className="mt-0.5 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Non suivie : aucun lien de Tracking ne l’a amené.</p>}
          </div>
          <div>
            <p className="sq-label">Infos Telegram</p>
            <Info rows={[
              ["Téléphone", fan.phone || "—"],
              ["Premium", fan.premium ? "Oui" : "Non"],
              ["Assigné à", fan.assignedName || "Personne"],
              ["Inscription", new Date(fan.since).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })],
            ]} />
          </div>
          {SHEET_GROUPS.map(([g, rows]) => (
            <div key={g}>
              <p className="sq-label">{g}</p>
              <div className="flex flex-col gap-1.5 rounded-[12px] p-2.5" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
                {g === "Argent" ? <div className="flex items-center justify-between text-[12.5px]"><span style={{ color: "var(--sg-mute)" }}>Total dépensé</span><b style={{ color: "var(--sg-hi)" }}>{fan.spent} ⭐</b></div> : null}
                {rows.map(([k, l, ph]) => <SheetField key={fan.userId + k} label={l} ph={ph} value={fan.sheet?.[k] || ""} disabled={!can.notes} onSave={async (v) => { await api(`${base}/flags`, { sheet: { [k]: v } }).catch(() => {}); reload(); }} />)}
              </div>
            </div>
          ))}
          <div>
            <p className="sq-label">Notes</p>
            <textarea
              className="sq-field"
              style={{ height: 120, padding: "9px 12px", resize: "vertical", fontSize: 13 }}
              value={notes}
              disabled={!can.notes}
              placeholder="Ce qu’il aime, ce qu’il a déjà vu, ce qu’il ne faut pas dire…"
              onChange={(e) => { setNotes(e.target.value); setSaved(false); }}
              onBlur={async () => { if (!saved) { await api(`${base}/notes`, { notes }).catch(() => {}); setSaved(true); reload(); } }}
            />
            <p className="mt-1 text-[11px]" style={{ color: "var(--sg-dim)" }}>{saved ? "Enregistré" : "Enregistré en quittant le champ"}</p>
          </div>
        </div>
      ) : tab === "model" ? (
        <div className="flex flex-col gap-2 p-3">
          {sheetRows.length ? (
            sheetRows.map(([k, l]) => (
              <div key={k} className="rounded-[12px] px-3 py-2" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--sg-dim)" }}>{l}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-[13px]" style={{ color: "var(--sg-hi)" }}>{(sheet as Record<string, string>)[k]}</p>
              </div>
            ))
          ) : (
            <p className="px-2 py-6 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>La fiche de {model?.name || "la modèle"} n’est pas remplie (Gestion → Comptes → Pour les chatteurs).</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat v={String(pend.length)} l="médias en attente" />
            <Stat v={String(paid.length)} l="médias payés" green={paid.length > 0} />
            <Stat v={String(tipsIn.length)} l="tips reçus" green={tipsIn.length > 0} />
            <Stat v={tipStars ? `≈ ${usdOf(tipStars)} $` : "0 $"} l={tipStars ? `en tips · ${tipStars.toLocaleString("fr-FR")} ⭐` : "en tips"} green={tipStars > 0} />
          </div>
          <PpvTimeline ppvs={ppvs} tips={tips} />
          <div>
            <p className="sq-label">En bref</p>
            <Info rows={[
              ["Fan depuis", new Date(fan.since).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })],
              ["PPV proposés", String(ppvs.length)],
              ["PPV payés", String(fan.ppvPaid)],
              ["Conversion", ppvs.length ? Math.round((paid.length / ppvs.length) * 100) + " %" : "—"],
              ["Panier moyen", paid.length ? Math.round(paid.reduce((x, p) => x + p.stars, 0) / paid.length) + " ⭐" : "—"],
              ["Tips envoyés", tipsOut.length ? `${tipsOut.filter((x) => x.paid_at).length} payés / ${tipsOut.length}` : "—"],
              ["Tip moyen", tipsIn.length ? `≈ ${usdOf(tipStars / tipsIn.length)} $` : "—"],
              ["Total PPV + tips", ppvStars + tipStars ? `${(ppvStars + tipStars).toLocaleString("fr-FR")} ⭐ · ≈ ${usdOf(ppvStars + tipStars)} $` : "—"],
            ]} />
          </div>
        </div>
      )}
    </aside>
  );
}

function SheetField({ label, ph, value, disabled, onSave }: { label: string; ph: string; value: string; disabled: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <label className="flex items-center gap-2 text-[12.5px]">
      <span className="w-[92px] shrink-0" style={{ color: "var(--sg-mute)" }}>{label}</span>
      <input className="min-w-0 flex-1 rounded-[8px] bg-transparent px-2 py-1 outline-none focus:bg-[var(--sg-s3)]" style={{ color: "var(--sg-hi)" }} value={v} placeholder={ph || "—"} disabled={disabled}
        onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== value) onSave(v); }} />
    </label>
  );
}

// IA OnlyChat de ce fan (la modèle est reliée à OnlyChat dans Gestion → Comptes).
function OcToggle({ fan, base, canEdit, reload }: { fan: Conv; base: string; canEdit: boolean; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const on = fan.ocAi === true;
  return (
    <div className="rounded-[5px] px-3 py-2.5" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>IA OnlyChat</span>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
        <button className="sq-switch" data-on={on} disabled={!canEdit || busy} title={on ? "Couper l’IA pour ce fan" : "Laisser l’IA répondre à ce fan"}
          onClick={async () => { setBusy(true); setErr(null); try { await api(`${base}/oc`, { on: !on }); reload(); } catch (e) { setErr((e as Error).message); } setBusy(false); }} />
      </div>
      <p className="mt-0.5 text-[11px]" style={{ color: "var(--sg-mute)" }}>
        {fan.ocAi == null ? "Pas encore vu dans OnlyChat" : on ? "L’IA répond à ce fan" : "L’IA ne lui répond pas"}
        {fan.ocSpentUsd ? ` · ${fan.ocSpentUsd.toLocaleString("fr-FR")} $ via l’IA` : ""}
      </p>
      {err ? <p className="mt-1 text-[11px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
    </div>
  );
}

// Listes perso du fan (Chatting → Listes) : un clic l'ajoute ou le retire.
function FanLists({ base, canEdit, uid }: { base: string; canEdit: boolean; uid: string }) {
  const [lists, setLists] = useState<{ id: number; name: string; color: string | null; on: boolean }[] | null>(null);
  useEffect(() => {
    let on = true;
    api<{ lists: { id: number; name: string; color: string | null; on: boolean }[] }>(`${base}/lists`, {}).then((r) => on && setLists(r.lists)).catch(() => on && setLists([]));
    return () => { on = false; };
  }, [base, uid]);
  if (!lists?.length) return null;
  async function toggle(id: number, next: boolean) {
    setLists((l) => l!.map((x) => (x.id === id ? { ...x, on: next } : x)));
    try { await api(`${base}/lists`, { list: id, on: next }); } catch { setLists((l) => l!.map((x) => (x.id === id ? { ...x, on: !next } : x))); }
  }
  return (
    <div>
      <p className="sq-label">Listes</p>
      <div className="flex flex-wrap gap-1.5">
        {lists.map((l) => (
          <button key={l.id} disabled={!canEdit} onClick={() => toggle(l.id, !l.on)} className="inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-[12px] font-semibold"
            style={{ background: l.on ? "var(--sg-s3)" : "transparent", color: l.on ? "var(--sg-hi)" : "var(--sg-dim)", boxShadow: l.on ? "none" : "inset 0 0 0 1px var(--sg-line2)" }}>
            <span className="size-2 rounded-[2px]" style={{ background: l.on ? l.color || "var(--sg-acc)" : "var(--sg-line2)" }} />{l.name}
          </button>
        ))}
      </div>
    </div>
  );
}

// Timeline du fan (09/12/2026) : PPV proposés ET tips (pages de pourboire, liens, cadeaux Telegram), du plus récent au
// plus ancien, filtrables. Payé en vert, en attente en gris, avec qui l'a envoyé et le délai avant paiement.
type Ev = { key: string; at: string; type: "ppv" | "tip"; stars: number; usd: number | null; title: string; paid_at: string | null; sent_at: string; by: string | null; note: string | null; gift: boolean };
function PpvTimeline({ ppvs, tips }: { ppvs: Ppv[]; tips: Tip[] }) {
  const [open, setOpen] = useState(false);
  const [only, setOnly] = useState<"all" | "ppv" | "tip">("all");
  const evs: Ev[] = [
    ...ppvs.map((p) => ({ key: "p" + p.id, at: p.sent_at, type: "ppv" as const, stars: p.stars, usd: null, title: p.kind === "video" ? "Vidéo" : "Photo", paid_at: p.paid_at, sent_at: p.sent_at, by: p.sent_by_name, note: p.caption, gift: false })),
    ...tips.map((t) => ({ key: "t" + t.id, at: t.paid_at && t.kind === "gift" ? t.paid_at : t.sent_at, type: "tip" as const, stars: t.stars, usd: t.usd, title: t.kind === "gift" ? (t.gift && t.gift !== "Cadeau" ? `Cadeau · ${t.gift}` : "Cadeau Telegram") : "Tips", paid_at: t.paid_at, sent_at: t.sent_at, by: t.kind === "gift" ? null : t.sent_by_name, note: null, gift: t.kind === "gift" })),
  ].sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime());
  if (!evs.length) return null;
  const list = evs.filter((e) => only === "all" || e.type === only);
  const shown = open ? list : list.slice(0, 5);
  const paidN = evs.filter((e) => e.paid_at).length;
  const at = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const delay = (a: string, b: string) => {
    const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
    return m < 60 ? `${Math.max(0, m)} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} j`;
  };
  const amount = (e: Ev) =>
    e.type === "tip" && !e.paid_at && e.usd != null ? `${e.usd.toLocaleString("fr-FR")} $ proposé` : `${e.stars.toLocaleString("fr-FR")} ⭐ · ≈ ${usdOf(e.stars)} $`;
  const status = (e: Ev) => (e.gift ? "reçu" : e.paid_at ? `payé en ${delay(e.sent_at, e.paid_at)}` : "pas payé");
  const color = (e: Ev) => (e.type === "tip" ? "#F59E0B" : "var(--sg-acc)");
  return (
    <div>
      <p className="sq-label flex items-center justify-between">Timeline <span className="font-mono" style={{ color: "var(--sg-dim)" }}>{paidN} / {evs.length} payés</span></p>
      <div className="mb-2 flex gap-1">
        {([["all", "Tout"], ["ppv", `PPV · ${ppvs.length}`], ["tip", `Tips · ${tips.length}`]] as const).map(([k, l]) => (
          <button key={k} className="sq-chip" data-on={only === k} onClick={() => { setOnly(k); setOpen(false); }}>{l}</button>
        ))}
      </div>
      {!list.length ? <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Rien pour l’instant.</p> : null}
      <ol className="relative ml-1.5 flex flex-col gap-2.5 border-l pl-3.5" style={{ borderColor: "var(--sg-line2)" }}>
        {shown.map((e) => (
          <li key={e.key} className="relative">
            <span className="absolute -left-[19px] top-1 size-2 rounded-full" style={{ background: e.paid_at ? color(e) : "var(--sg-s3)", boxShadow: e.paid_at ? "none" : "inset 0 0 0 1px var(--sg-line2)" }} />
            <p className="flex items-baseline justify-between gap-2 text-[12.5px]">
              <span className="min-w-0 truncate" style={{ color: "var(--sg-hi)" }}>
                {e.type === "tip" ? (e.gift ? "🎁 " : "💝 ") : "🔒 "}<b>{e.title}</b> · <span className="font-mono">{amount(e)}</span>
              </span>
              <span className="shrink-0 text-[11px] font-semibold" style={{ color: e.paid_at ? "var(--sg-good)" : "var(--sg-dim)" }}>{status(e)}</span>
            </p>
            <p className="truncate text-[11px]" style={{ color: "var(--sg-mute)" }}>{at(e.at)}{e.by ? ` · ${e.by}` : ""}{e.note ? ` · ${e.note}` : ""}</p>
          </li>
        ))}
      </ol>
      {list.length > 5 ? (
        <button className="mt-1.5 text-[11.5px] font-semibold" style={{ color: "var(--sg-acc)" }} onClick={() => setOpen(!open)}>{open ? "Moins" : `Voir les ${list.length}`}</button>
      ) : null}
    </div>
  );
}

function Stat({ v, l, green }: { v: string; l: string; green?: boolean }) {
  return (
    <div className="rounded-[5px] px-3 py-2.5 text-center" style={{ background: "rgb(var(--sg-ink) / 0.04)" }}>
      <p className="text-[17px] font-bold tabular-nums" style={{ color: green ? "var(--sg-good)" : "var(--sg-hi)" }}>{v}</p>
      <p className="text-[11px]" style={{ color: "var(--sg-mute)" }}>{l}</p>
    </div>
  );
}

function Info({ rows }: { rows: [string, string][] }) {
  return (
    <div className="rounded-[5px]" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 border-t px-3 py-2 text-[12.5px] first:border-t-0" style={{ borderColor: "rgb(var(--sg-ink) / 0.05)" }}>
          <span style={{ color: "var(--sg-mute)" }}>{k}</span>
          <span className="truncate text-right" style={{ color: "var(--sg-hi)" }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

// Emojis, avec les favoris (les plus utilisés) en premier, comme Moby.
const EMOJIS = "😘 😍 🥰 😏 😈 🔥 💦 🍑 🍆 😋 🤤 😇 🙈 😜 😉 😊 🥺 😢 😂 🤭 💋 ❤️ 💕 💖 💜 🖤 ✨ 🌹 🎁 💸 💰 ⭐ 👀 👅 🙏 👍 👌 💯 🛁 🛏️ 📸 🎥".split(" ");
function EmojiPop({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) {
  const [fav, setFav] = useState<Record<string, number>>({});
  useEffect(() => { try { setFav(JSON.parse(localStorage.getItem("mello.emojis") || "{}")); } catch {} }, []);
  const top = Object.entries(fav).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e]) => e);
  const pick = (e: string) => {
    const n = { ...fav, [e]: (fav[e] || 0) + 1 };
    setFav(n);
    try { localStorage.setItem("mello.emojis", JSON.stringify(n)); } catch {}
    onPick(e);
  };
  return (
    <div className="sg-pop absolute bottom-full left-0 z-30 mb-2 w-[300px] p-2.5" onMouseLeave={onClose}>
      {top.length ? (
        <>
          <p className="mb-1 text-[10.5px] font-semibold tracking-[0.12em]" style={{ color: "var(--sg-dim)" }}>FAVORIS</p>
          <div className="mb-2 flex flex-wrap gap-0.5">{top.map((e) => <button key={e} className="grid size-8 place-items-center rounded-[8px] text-[18px] hover:bg-[var(--sg-s3)]" onClick={() => pick(e)}>{e}</button>)}</div>
        </>
      ) : null}
      <div className="flex flex-wrap gap-0.5">{EMOJIS.map((e) => <button key={e} className="grid size-8 place-items-center rounded-[8px] text-[18px] hover:bg-[var(--sg-s3)]" onClick={() => pick(e)}>{e}</button>)}</div>
    </div>
  );
}
