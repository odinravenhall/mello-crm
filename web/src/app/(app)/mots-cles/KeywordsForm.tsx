"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Bell, Check, Gauge, Loader2, Send, X } from "lucide-react";

export type KeywordsValue = { forbidden: string[]; alerts: string[]; webhook: string };
export type AlertRow = {
  id: number;
  kind: string;
  account_id: number | null;
  user_id: string | null;
  word: string | null;
  text: string | null;
  by_name: string | null;
  created_at: string;
  seen: boolean;
  model: string | null;
  fan: string | null;
};

async function post(body: unknown) {
  const r = await fetch("/api/agency", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j;
}

function when(iso: string) {
  const d = new Date(iso);
  const m = Math.floor((Date.now() - d.getTime()) / 60000);
  if (m < 1) return "à l’instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 24 * 60) return `il y a ${Math.floor(m / 60)} h`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

const SUGGEST_FORBIDDEN = ["snap*", "paypal", "whatsapp", "instagram", "virement", "iban"];
const SUGGEST_ALERTS = ["appel", "cam", "visio", "vocal", "rencontre", "remboursement"];

export function KeywordsForm({ initial, alerts: initialAlerts }: { initial: KeywordsValue; alerts: AlertRow[] }) {
  const [v, setV] = useState(initial);
  const [hook, setHook] = useState(initial.webhook);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(patch: Partial<KeywordsValue>, okText = "Enregistré") {
    setBusy(true);
    setMsg(null);
    try {
      const j = await post({ action: "keywords", value: patch });
      setV(j.value);
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      await post({ action: "test-hook", url: hook.trim() });
      setMsg({ ok: true, text: "Message de test envoyé sur Discord" });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function seenAll() {
    await post({ action: "seen" }).catch(() => null);
    setAlerts((a) => a.map((x) => ({ ...x, seen: true })));
  }
  const unseen = alerts.filter((a) => !a.seen).length;

  const [tab, setTab] = useState<"forbidden" | "alerts">("forbidden");
  const TABS = [
    { k: "forbidden" as const, icon: <Ban className="size-5" />, tone: "#EF4444", title: "Interdits", sub: "Ce que tes chatteurs ne peuvent pas écrire", n: v.forbidden.length },
    { k: "alerts" as const, icon: <Bell className="size-5" />, tone: "#F59E0B", title: "Alertes", sub: "Ce que les fans écrivent et qui te prévient", n: v.alerts.length, badge: unseen },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="sq-h1">Mots-clés</h1>
        <span className="flex h-6 items-center gap-1.5 text-[12px]" style={{ color: msg && !msg.ok ? "#EF4444" : "var(--sg-mute)" }}>
          {busy ? <><Loader2 className="size-3.5 animate-spin" /> Enregistrement…</> : msg ? <>{msg.ok ? <Check className="size-3.5" style={{ color: "#10B981" }} /> : null}{msg.text}</> : null}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {TABS.map((t) => {
          const on = tab === t.k;
          return (
            <button key={t.k} onClick={() => setTab(t.k)} className="flex items-center gap-3.5 rounded-[18px] p-4 text-left transition-all"
              style={on ? { background: `linear-gradient(135deg, ${t.tone}1f, transparent 70%), var(--sg-s1)`, border: `1.5px solid ${t.tone}`, boxShadow: `0 14px 40px -24px ${t.tone}` } : { background: "var(--sg-s1)", border: "1.5px solid var(--sg-line)", opacity: 0.75 }}>
              <span className="grid size-11 shrink-0 place-items-center rounded-[12px] text-white" style={{ background: t.tone }}>{t.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <b className="text-[16px]" style={{ color: "var(--sg-hi)" }}>{t.title}</b>
                  <span className="font-mono text-[12px]" style={{ color: "var(--sg-dim)" }}>{t.n}</span>
                  {t.badge ? <span className="rounded-full px-1.5 text-[11px] font-bold text-white" style={{ background: t.tone }}>{t.badge}</span> : null}
                </span>
                <span className="block text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{t.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      {tab === "forbidden" ? (
        <WordList
          tone="#EF4444"
          title="Mots interdits"
          sub="Le message d’un chatteur qui contient un de ces mots ne part pas (texte et légendes des médias et des PPV). Majuscules et accents ne comptent pas ; snap* attrape aussi « snapchat »."
          words={v.forbidden}
          suggest={SUGGEST_FORBIDDEN}
          busy={busy}
          onChange={(forbidden) => save({ forbidden })}
        />
      ) : (
        <>
          <WordList
            tone="#F59E0B"
            title="Mots qui déclenchent une alerte"
            sub="Quand un fan écrit un de ces mots : une alerte ci-dessous, une étiquette dans la conversation, et un message sur Discord si le webhook est réglé."
            words={v.alerts}
            suggest={SUGGEST_ALERTS}
            busy={busy}
            onChange={(alerts) => save({ alerts })}
          />

          <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
            <p className="text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>Prévenir sur Discord</p>
            <p className="mt-0.5 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Réglages du salon → Intégrations → Webhooks → Nouveau webhook → Copier l’URL. Les alertes et les pauses du rythme d’envoi y arrivent.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input className="sq-field min-w-0 flex-1 font-mono" style={{ minWidth: 240, fontSize: 12.5 }} placeholder="https://discord.com/api/webhooks/…" value={hook} onChange={(e) => setHook(e.target.value)} />
              <button className="sq-btn" data-kind="ghost" disabled={busy || !hook.trim()} onClick={test}><Send className="size-3.5" /> Tester</button>
              <button className="sq-btn" disabled={busy || hook.trim() === v.webhook} onClick={() => save({ webhook: hook.trim() }, hook.trim() ? "Webhook enregistré" : "Webhook retiré")}>Enregistrer</button>
            </div>
          </section>

          <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>Alertes reçues {unseen ? <span className="ml-1 rounded-full px-2 py-0.5 text-[11px] text-white" style={{ background: "#F59E0B" }}>{unseen} nouvelle{unseen > 1 ? "s" : ""}</span> : null}</p>
                <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Les 200 dernières.</p>
              </div>
              {unseen ? <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={seenAll}>Tout marquer comme vu</button> : null}
            </div>
            {alerts.length ? (
              <div className="flex flex-col">
                {alerts.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 border-t py-3 first:border-t-0 first:pt-0" style={{ borderColor: "var(--sg-line)" }}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[9px]" style={!a.seen ? { background: "rgb(245 158 11 / 0.18)", color: "#F59E0B" } : { background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-mute)" }}>{a.kind === "pace" ? <Gauge className="size-4" /> : <Bell className="size-4" />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                        {a.kind === "pace" ? (
                          <b style={{ color: "var(--sg-hi)" }}>Rythme d’envoi{a.by_name ? ` · ${a.by_name}` : ""}</b>
                        ) : (
                          <>
                            <b style={{ color: "var(--sg-hi)" }}>{a.fan || "Un fan"}</b>
                            <span style={{ color: "var(--sg-mute)" }}>a écrit</span>
                            <span className="rounded-[6px] px-1.5 py-0.5 text-[12px] font-semibold" style={{ color: "#F59E0B", background: "rgb(245 158 11 / 0.14)" }}>{a.word}</span>
                            {a.model ? <span className="sq-tag">{a.model}</span> : null}
                          </>
                        )}
                        <span className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{when(a.created_at)}</span>
                      </p>
                      {a.text ? <p className="mt-1 line-clamp-2 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{a.text}</p> : null}
                    </div>
                    {a.kind === "keyword" && a.account_id && a.user_id ? (
                      <Link href={`/conversations?c=${a.account_id}:${a.user_id}`} className="sq-btn shrink-0" data-kind="ghost" style={{ height: 30 }}>Ouvrir</Link>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune alerte pour l’instant.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function WordList({ tone, title, sub, words, suggest, busy, onChange }: {
  tone: string;
  title: string;
  sub: string;
  words: string[];
  suggest: string[];
  busy: boolean;
  onChange: (w: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  function add(raw: string) {
    const list = raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const next = [...new Set([...words, ...list])];
    setDraft("");
    if (next.length !== words.length) onChange(next);
  }
  const missing = suggest.filter((s) => !words.includes(s));
  return (
    <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <p className="text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>{title} <span className="font-mono text-[12px]" style={{ color: "var(--sg-dim)" }}>{words.length}</span></p>
      <p className="mt-0.5 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(draft); }}>
        <input className="sq-field" style={{ height: 42 }} placeholder="Ajouter un mot… (plusieurs : sépare par des virgules)" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy} />
        <button className="sq-btn" style={{ height: 42, background: tone, borderColor: tone }} disabled={busy || !draft.trim()}>Ajouter</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        {words.map((w) => (
          <span key={w} className="inline-flex h-8 items-center gap-1 rounded-full pl-3 pr-1 text-[13px] font-semibold" style={{ background: tone + "1f", color: "var(--sg-hi)", border: `1px solid ${tone}55` }}>
            {w}
            <button className="grid size-6 place-items-center rounded-full hover:bg-white/10" disabled={busy} onClick={() => onChange(words.filter((x) => x !== w))} aria-label={`Retirer ${w}`}>
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {!words.length ? <p className="text-[12.5px]" style={{ color: "var(--sg-dim)" }}>Aucun mot pour l’instant.</p> : null}
      </div>
      {missing.length ? (
        <p className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]" style={{ color: "var(--sg-dim)" }}>
          Idées :
          {missing.map((s) => (
            <button key={s} className="sq-chip" style={{ height: 26 }} disabled={busy} onClick={() => add(s)}>+ {s}</button>
          ))}
        </p>
      ) : null}
    </section>
  );
}
