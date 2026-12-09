"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban, Check, CheckCheck, Clock, Eye, EyeOff, Hash, Loader2, Lock, MessageCircle, Pencil, Phone, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOff,
  Plus, ShieldCheck, Trash2, Users, X,
} from "lucide-react";
import { api } from "../conversations/shared";
import { ModelAvatar, useCurModel, useModels } from "@/ui/model";

type Trigger = "any" | "keyword" | "seen" | "unread" | "ppv" | "channel";
type Outcome = "missed" | "refused" | "answered" | "failed";
type Rule = {
  id: number; account_id: number; model: string; name: string; trigger: Trigger; words: string[]; delay_min: number; ring_seconds: number;
  message: string | null; messages: Partial<Record<Outcome, string>>; msg_delay_s: number; cooldown_hours: number; only_list: number | null;
  enabled: boolean; created_by_name: string | null; rang: number; answered: number; day: number;
};
type Log = {
  id: number; rule_id: number | null; account_id: number; user_id: string; status: string; outcome: Outcome | null; error: string | null;
  message_sent: boolean; at: string; due_at: string | null; rule: string | null; fan: string;
};
type Data = { rules: Rule[]; log: Log[]; today: { account_id: number; k: Outcome; n: number }[]; hour: { account_id: number; n: number }[]; cap: number };
type Lite = { id: number; name: string };

const TRIG: Record<Trigger, { label: string; hint: string; icon: React.ElementType; color: string }> = {
  any: { label: "Le fan écrit", hint: "dès qu’il envoie un message", icon: MessageCircle, color: "#3B82F6" },
  keyword: { label: "Un mot précis", hint: "il écrit « appel », « cam »…", icon: Hash, color: "#8B5CF6" },
  seen: { label: "Vu sans réponse", hint: "il a lu ton dernier message", icon: Eye, color: "#F59E0B" },
  unread: { label: "Pas lu", hint: "ton message reste non lu", icon: EyeOff, color: "#06B6D4" },
  ppv: { label: "PPV pas payé", hint: "un média payant reste sans achat", icon: Lock, color: "#EC4899" },
  channel: { label: "A rejoint la chaîne", hint: "il entre dans une chaîne suivie", icon: Users, color: "#10B981" },
};
const TRIGS = Object.keys(TRIG) as Trigger[];
const OUT: Record<Outcome, { label: string; hint: string; icon: React.ElementType; color: string }> = {
  missed: { label: "Manqué", hint: "il n’a pas répondu", icon: PhoneMissed, color: "#F59E0B" },
  refused: { label: "Refusé", hint: "il a raccroché", icon: PhoneOff, color: "#EF4444" },
  answered: { label: "Décroché", hint: "il a décroché, on a raccroché", icon: PhoneIncoming, color: "#10B981" },
  failed: { label: "Impossible", hint: "ses réglages bloquent les appels", icon: Ban, color: "#64748B" },
};
const OUTS = Object.keys(OUT) as Outcome[];
const instant = (t: Trigger) => t === "any" || t === "keyword";
const CALL_DELAYS = (t: Trigger): [number, string][] =>
  instant(t) ? [[0, "Tout de suite"], [1, "1 min"], [5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "1 h"]]
  : [[5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "1 h"], [180, "3 h"], [720, "12 h"]];
const MSG_DELAYS: [number, string][] = [[0, "Tout de suite"], [10, "10 s"], [30, "30 s"], [60, "1 min"], [300, "5 min"]];
const COOLDOWNS: [number, string][] = [[24, "1 jour"], [72, "3 jours"], [168, "7 jours"], [720, "30 jours"]];
const mins = (m: number) => (m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`);
const cool = (h: number) => (h % 24 === 0 ? `${h / 24} j` : `${h} h`);
const hm = (s: string) => new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function whenText(r: { trigger: Trigger; words: string[]; delay_min: number }) {
  const t = TRIG[r.trigger];
  if (r.trigger === "keyword") return `Il écrit ${r.words.slice(0, 3).map((w) => `« ${w} »`).join(", ")}${r.words.length > 3 ? "…" : ""} → appel ${r.delay_min ? `après ${mins(r.delay_min)}` : "tout de suite"}`;
  if (r.trigger === "any") return `Il écrit → appel ${r.delay_min ? `après ${mins(r.delay_min)}` : "tout de suite"}`;
  return `${t.label} depuis ${mins(r.delay_min)} → appel`;
}

// Chatting → Appels auto, comme Moby : des séquences par modèle (déclencheur → sonnerie → message selon ce qu'a fait le fan).
export function Calls({ models, lists, tz }: { models: Lite[]; lists: Lite[]; tz: string }) {
  const [acc] = useCurModel(models);
  const { models: bar } = useModels();
  const cur = bar.find((m) => m.id === acc) ?? null;
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"all" | "on" | "off">("all");
  const [edit, setEdit] = useState<Rule | { trigger: Trigger } | null>(null);
  const [test, setTest] = useState<Rule | null>(null);
  const load = useCallback(() => api<Data>(`calls?tz=${encodeURIComponent(tz)}`).then((r) => { setD(r); setErr(null); }).catch((e) => setErr((e as Error).message)), [tz]);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);

  const mine = useMemo(() => (d?.rules ?? []).filter((r) => r.account_id === acc), [d, acc]);
  const shown = mine.filter((r) => (tab === "all" ? true : tab === "on" ? r.enabled : !r.enabled));
  const on = mine.filter((r) => r.enabled).length;
  const log = (d?.log ?? []).filter((l) => l.account_id === acc);
  const today = Object.fromEntries(OUTS.map((k) => [k, d?.today.find((t) => t.account_id === acc && t.k === k)?.n ?? 0])) as Record<Outcome, number>;
  const total = OUTS.reduce((a, k) => a + today[k], 0);
  const hour = d?.hour.find((h) => h.account_id === acc)?.n ?? 0;

  async function toggle(r: Rule) {
    if (!r.enabled && !confirm(`Mettre en marche « ${r.name} » ? Le téléphone de vrais fans de ${r.model} sonnera automatiquement${r.only_list ? " (seulement ceux de la liste choisie)" : ""}.`)) return;
    await api(`calls/${r.id}/toggle`, { on: !r.enabled }).catch((e) => alert((e as Error).message));
    load();
  }
  async function remove(r: Rule) {
    if (!confirm(`Supprimer la séquence « ${r.name} » ?`)) return;
    await api(`calls/${r.id}/remove`, {}).catch((e) => alert((e as Error).message));
    load();
  }

  if (!models.length) {
    return <div className="mx-auto w-full max-w-[1300px] px-4 py-8 md:px-8"><h1 className="sq-h1">Appels auto</h1><p className="mt-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun compte Telegram connecté.</p></div>;
  }

  return (
    <div className="mx-auto flex w-full max-w-[1300px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[620px]">
          <p className="sq-eyebrow">Chatting</p>
          <h1 className="sq-h1 mt-1 flex flex-wrap items-center gap-3">
            Appels auto
            {cur ? <span className="inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13px] font-semibold" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)", color: "var(--sg-hi)" }}><ModelAvatar m={cur} size={24} />{cur.name}</span> : null}
          </h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Quand le fan fait quelque chose, son téléphone sonne quelques secondes depuis le compte de la modèle, puis un message part selon ce qu’il a fait : manqué, refusé ou décroché.</p>
        </div>
        <button className="sq-btn" onClick={() => setEdit({ trigger: "keyword" })}><Plus className="size-4" /> Nouvelle séquence</button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="sq-segbar">
          {([["all", "Toutes", mine.length], ["on", "Actives", on], ["off", "En pause", mine.length - on]] as const).map(([k, l, n]) => (
            <button key={k} className="sq-seg" data-on={tab === k} onClick={() => setTab(k)}>{l} <span style={{ opacity: 0.6 }}>{n}</span></button>
          ))}
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 rounded-full px-4 py-2 text-[12.5px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)", color: "var(--sg-mute)" }}>
          <span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: on ? "#10B981" : "var(--sg-dim)", boxShadow: on ? "0 0 0 3px rgb(16 185 129 / 0.2)" : undefined }} /><b style={{ color: "var(--sg-hi)" }}>{on}</b> séquence{on > 1 ? "s" : ""} en marche</span>
          <span>1 appel par fan et par séquence sur la durée choisie</span>
          <span className="ml-auto font-mono"><b style={{ color: hour >= (d?.cap ?? 20) ? "#EF4444" : "var(--sg-hi)" }}>{hour}</b>/{d?.cap ?? 20} cette heure</span>
        </div>
      </div>

      {err ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-3">
          {!d && !err ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
          {d && shown.map((r) => <RuleCard key={r.id} r={r} lists={lists} onToggle={() => toggle(r)} onEdit={() => setEdit(r)} onTest={() => setTest(r)} onRemove={() => remove(r)} />)}
          {d && !shown.length ? (
            <div className="rounded-[18px] px-6 py-8" style={{ background: "var(--sg-s1)", border: "1px dashed var(--sg-line2)" }}>
              <div className="flex flex-col items-center text-center">
                <span className="grid size-12 place-items-center rounded-2xl" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}><PhoneCall className="size-5" /></span>
                <p className="mt-3 text-[15px] font-semibold" style={{ color: "var(--sg-hi)" }}>{mine.length ? "Rien dans cet onglet" : "Aucune séquence pour " + (cur?.name ?? "cette modèle")}</p>
                <p className="mt-1 max-w-[440px] text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Choisis ce qui fait sonner le téléphone du fan. La séquence est créée en pause : tu l’essaies d’abord sur ton propre compte.</p>
              </div>
              <p className="sq-label mt-6">Ajouter</p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {TRIGS.map((t) => <TriggerTile key={t} t={t} onClick={() => setEdit({ trigger: t })} />)}
              </div>
            </div>
          ) : null}
          {d && shown.length ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>Ajouter :</span>
              {TRIGS.map((t) => {
                const T = TRIG[t];
                return <button key={t} className="sg-filter-pill" onClick={() => setEdit({ trigger: t })}><T.icon className="size-3.5" style={{ color: T.color }} /> {T.label}</button>;
              })}
            </div>
          ) : null}
          <p className="flex items-start gap-2 pt-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            Garde-fous : séquence en pause à sa création, {d?.cap ?? 20} appels par heure au plus par compte, déclencheurs regardés sur les dernières 24 h. Telegram peut restreindre un compte qui appelle trop : commence avec une liste de test.
          </p>
        </div>

        <aside className="flex flex-col gap-4">
          <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--sg-mute)" }}>Aujourd’hui</p>
            <p className="mt-1 flex items-baseline gap-2"><b className="text-[34px] leading-none" style={{ color: "var(--sg-hi)" }}>{total}</b><span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>appel{total > 1 ? "s" : ""} depuis minuit</span></p>
            <div className="mt-4 flex flex-col gap-3">
              {OUTS.map((k) => {
                const O = OUT[k];
                return (
                  <div key={k}>
                    <div className="flex items-center gap-2 text-[12.5px]">
                      <O.icon className="size-3.5" style={{ color: O.color }} />
                      <span style={{ color: "var(--sg-text)" }}>{O.label}</span>
                      <b className="ml-auto font-mono" style={{ color: "var(--sg-hi)" }}>{today[k]}</b>
                    </div>
                    <div className="mt-1.5 h-[5px] overflow-hidden rounded-full" style={{ background: "var(--sg-s3)" }}>
                      <div className="h-full rounded-full" style={{ width: total ? `${(today[k] / total) * 100}%` : 0, background: O.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--sg-mute)" }}>Activité</p>
            {log.length ? (
              <div className="mt-3 flex max-h-[460px] flex-col gap-1 overflow-y-auto">
                {log.map((l) => {
                  const k: Outcome | null = l.status === "failed" ? "failed" : l.status === "rang" ? (l.outcome ?? "missed") : null;
                  const O = k ? OUT[k] : null;
                  const Icon = O?.icon ?? (l.status === "pending" ? Clock : Phone);
                  return (
                    <div key={l.id} className="flex items-center gap-2.5 rounded-[10px] px-2 py-2" style={{ background: "var(--sg-s2)" }}>
                      <span className="grid size-7 shrink-0 place-items-center rounded-full" style={{ background: (O?.color ?? "#64748B") + "22", color: O?.color ?? "var(--sg-mute)" }}><Icon className="size-3.5" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{l.fan}</p>
                        <p className="truncate text-[11px]" style={{ color: "var(--sg-dim)" }} title={l.error ?? undefined}>
                          {l.status === "pending" ? `prévu à ${hm(l.due_at ?? l.at)}` : l.status === "ringing" ? "sonne…" : O?.label}
                          {l.message_sent ? " · message envoyé" : ""}{l.rule ? ` · ${l.rule}` : ""}
                        </p>
                      </div>
                      <span className="font-mono text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{hm(l.at)}</span>
                    </div>
                  );
                })}
              </div>
            ) : <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-dim)" }}>Aucun appel pour l’instant.</p>}
          </section>
        </aside>
      </div>

      {edit ? (
        <Editor rule={"id" in edit ? edit : null} preset={edit.trigger} acc={acc!} model={cur} lists={lists}
          onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />
      ) : null}
      {test ? <TestModal r={test} onClose={() => setTest(null)} onDone={load} /> : null}
    </div>
  );
}

function TriggerTile({ t, onClick, on }: { t: Trigger; onClick: () => void; on?: boolean }) {
  const T = TRIG[t];
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-[14px] p-3 text-left transition" style={{ background: on ? T.color + "18" : "var(--sg-s2)", boxShadow: on ? `inset 0 0 0 1.5px ${T.color}` : "inset 0 0 0 1px var(--sg-line)" }}>
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px]" style={{ background: T.color + "22", color: T.color }}><T.icon className="size-4" /></span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{T.label}</span>
        <span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{T.hint}</span>
      </span>
    </button>
  );
}

function RuleCard({ r, lists, onToggle, onEdit, onTest, onRemove }: { r: Rule; lists: Lite[]; onToggle: () => void; onEdit: () => void; onTest: () => void; onRemove: () => void }) {
  const T = TRIG[r.trigger];
  const msgs = { ...(r.message && !r.messages?.missed ? { missed: r.message } : {}), ...r.messages };
  return (
    <div className="rounded-[18px] p-4" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <div className="flex flex-wrap items-center gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-[13px]" style={{ background: T.color + "22", color: T.color }}><T.icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <b className="truncate text-[15px]" style={{ color: "var(--sg-hi)" }}>{r.name}</b>
            <span className="sq-tag shrink-0" style={r.enabled ? { color: "#10B981", background: "rgb(16 185 129 / 0.12)" } : undefined}>{r.enabled ? "● En marche" : "En pause"}</span>
          </p>
          <p className="mt-0.5 truncate text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{whenText(r)}</p>
        </div>
        <div className="flex gap-5 text-right">
          <span><b className="block font-mono text-[16px]" style={{ color: "var(--sg-hi)" }}>{r.rang}</b><span className="text-[10.5px]" style={{ color: "var(--sg-dim)" }}>appels</span></span>
          <span><b className="block font-mono text-[16px]" style={{ color: "#10B981" }}>{r.answered}</b><span className="text-[10.5px]" style={{ color: "var(--sg-dim)" }}>décrochés</span></span>
        </div>
        <button className="sq-switch" data-on={r.enabled} onClick={onToggle} title={r.enabled ? "Mettre en pause" : "Mettre en marche"} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3" style={{ borderColor: "var(--sg-line)" }}>
        <span className="sq-tag"><Phone className="size-3" /> sonne {r.ring_seconds} s</span>
        <span className="sq-tag">1 fois / {cool(r.cooldown_hours)}</span>
        <span className="sq-tag">{r.only_list ? `liste « ${lists.find((l) => l.id === r.only_list)?.name ?? "?"} »` : "tous les fans"}</span>
        {OUTS.map((k) => {
          const O = OUT[k];
          const has = !!msgs[k];
          return <span key={k} className="sq-tag" title={has ? `${O.label} : « ${msgs[k]} »` : `${O.label} : pas de message`} style={has ? { color: O.color, background: O.color + "1c" } : { opacity: 0.5 }}><O.icon className="size-3" />{has ? <Check className="size-3" /> : "—"}</span>;
        })}
        <span className="ml-auto flex gap-1.5">
          <button className="sq-btn" data-kind="ghost" onClick={onTest} title="Faire sonner un fan choisi, maintenant"><PhoneCall className="size-3.5" /> Essayer</button>
          <button className="sg-icon-btn" onClick={onEdit} title="Modifier"><Pencil className="size-4" /></button>
          <button className="sg-icon-btn" onClick={onRemove} title="Supprimer"><Trash2 className="size-4" /></button>
        </span>
      </div>
    </div>
  );
}

function Chips<T extends number>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(([v, l]) => (
        <button key={v} className="rounded-full px-3 py-1.5 text-[12.5px] font-medium" onClick={() => onChange(v)}
          style={value === v ? { background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)", boxShadow: "inset 0 0 0 1px rgb(var(--sg-acc-rgb) / 0.5)" } : { background: "var(--sg-s2)", color: "var(--sg-text)", boxShadow: "inset 0 0 0 1px var(--sg-line)" }}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t pt-4" style={{ borderColor: "var(--sg-line)" }}>
      <p className="flex items-baseline gap-2">
        <span className="grid size-5 place-items-center rounded-full text-[11px] font-bold" style={{ background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)" }}>{n}</span>
        <b className="text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{title}</b>
        {hint ? <span className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{hint}</span> : null}
      </p>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

type Cur = { id: number; name: string; has_avatar: boolean } | null;

function Editor({ rule, preset, acc, model, lists, onClose, onSaved }: { rule: Rule | null; preset: Trigger; acc: number; model: Cur; lists: Lite[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(() => ({
    name: rule?.name ?? "", trigger: rule?.trigger ?? preset, words: rule?.words ?? [] as string[],
    delay_min: rule?.delay_min ?? (instant(rule?.trigger ?? preset) ? 0 : 30), ring_seconds: rule?.ring_seconds ?? 15,
    messages: { ...(rule?.message ? { missed: rule.message } : {}), ...(rule?.messages ?? {}) } as Partial<Record<Outcome, string>>,
    msg_delay_s: rule?.msg_delay_s ?? 0, cooldown_hours: rule?.cooldown_hours ?? 72, only_list: rule?.only_list ?? null as number | null,
  }));
  const [active, setActive] = useState(rule?.enabled ?? false);
  const [word, setWord] = useState("");
  const [out, setOut] = useState<Outcome>("missed");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const T = TRIG[f.trigger];
  const accId = rule?.account_id ?? acc;
  const modelName = rule?.model ?? model?.name ?? "la modèle";

  function addWord() {
    const w = word.trim().replace(/,$/, "");
    if (w && !f.words.includes(w)) set({ words: [...f.words, w].slice(0, 30) });
    setWord("");
  }
  function pickTrigger(t: Trigger) {
    if (t === f.trigger) return;
    set({ trigger: t, delay_min: instant(t) ? 0 : 30 });
  }
  async function save() {
    setBusy(true); setErr(null);
    try {
      const words = word.trim() ? [...f.words, word.trim()] : f.words;
      const r = await api<{ id: number }>("calls/save", { ...f, words, acc: accId, id: rule?.id });
      if (active !== (rule?.enabled ?? false)) await api(`calls/${r.id}/toggle`, { on: active });
      onSaved();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative w-full max-w-[1080px] overflow-hidden rounded-[22px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}>
        <div className="flex items-center gap-3 border-b px-6 py-4" style={{ borderColor: "var(--sg-line)" }}>
          <span className="grid size-9 place-items-center rounded-[11px]" style={{ background: T.color + "22", color: T.color }}><PhoneCall className="size-4" /></span>
          <div className="flex-1">
            <h2 className="text-[17px] font-semibold" style={{ color: "var(--sg-hi)" }}>{rule ? "Modifier la séquence" : "Nouvelle séquence d’appel"}</h2>
            <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>pour {modelName}</p>
          </div>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>

        <div className="grid lg:grid-cols-[400px_1fr]">
          <Preview f={f} out={out} setOut={setOut} model={model} modelName={modelName} />

          <div className="flex max-h-[72vh] flex-col gap-4 overflow-y-auto px-6 py-5">
            <div className="flex items-end gap-4">
              <label className="flex-1"><span className="sq-label">Nom</span><input className="sq-field" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="ex. Il demande un appel" autoFocus /></label>
              <label className="flex items-center gap-2.5 pb-2.5 text-[13px]" style={{ color: "var(--sg-text)" }}>
                <button className="sq-switch" data-on={active} onClick={() => {
                  if (!active && !confirm(`Mettre en marche dès l’enregistrement ? Le téléphone de vrais fans de ${modelName} sonnera automatiquement.`)) return;
                  setActive(!active);
                }} />
                {active ? "En marche" : "En pause"}
              </label>
            </div>

            <Step n={1} title="Quand" hint="ce que fait le fan">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {TRIGS.map((t) => <TriggerTile key={t} t={t} on={f.trigger === t} onClick={() => pickTrigger(t)} />)}
              </div>
              {f.trigger === "keyword" ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-[12px] px-2.5 py-2" style={{ background: "var(--sg-s2)", boxShadow: "inset 0 0 0 1px var(--sg-line)" }}>
                  {f.words.map((w) => (
                    <span key={w} className="flex items-center gap-1 rounded-full py-1 pl-2.5 pr-1.5 text-[12.5px] font-medium" style={{ background: T.color + "22", color: T.color }}>
                      {w}<button onClick={() => set({ words: f.words.filter((x) => x !== w) })}><X className="size-3" /></button>
                    </span>
                  ))}
                  <input className="min-w-[160px] flex-1 bg-transparent px-1 py-1 text-[13px] outline-none" style={{ color: "var(--sg-hi)" }} value={word}
                    onChange={(e) => {
                      const parts = e.target.value.split(",");
                      if (parts.length < 2) return setWord(e.target.value);
                      const add = parts.slice(0, -1).map((x) => x.trim()).filter((x) => x && !f.words.includes(x));
                      set({ words: [...f.words, ...add].slice(0, 30) });
                      setWord(parts[parts.length - 1]);
                    }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWord(); } else if (e.key === "Backspace" && !word && f.words.length) set({ words: f.words.slice(0, -1) }); }}
                    onBlur={addWord} placeholder={f.words.length ? "Ajouter un mot…" : "appel, cam, facetime… (Entrée pour ajouter)"} />
                </div>
              ) : null}
              {f.trigger === "channel" ? <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Seulement les chaînes suivies dans Tracking, et seulement si Telegram laisse voir qui entre.</p> : null}
            </Step>

            <Step n={2} title="Appeler" hint={instant(f.trigger) ? "après son message" : "s’il n’a toujours rien fait au bout de"}>
              <Chips items={CALL_DELAYS(f.trigger)} value={f.delay_min} onChange={(v) => set({ delay_min: v })} />
            </Step>

            <Step n={3} title="Sonnerie" hint="combien de temps son téléphone sonne">
              <div className="flex items-center gap-4">
                <input type="range" min={5} max={40} step={1} value={f.ring_seconds} onChange={(e) => set({ ring_seconds: Number(e.target.value) })} className="flex-1" style={{ accentColor: "var(--sg-acc)" }} />
                <b className="w-[56px] text-right font-mono text-[18px]" style={{ color: "var(--sg-hi)" }}>{f.ring_seconds} s</b>
              </div>
            </Step>

            <Step n={4} title="Après l’appel" hint="un message selon ce qu’il a fait (vide = rien)">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {OUTS.map((k) => {
                  const O = OUT[k];
                  const on = out === k;
                  return (
                    <button key={k} onClick={() => setOut(k)} className="flex items-center gap-2 rounded-[11px] px-3 py-2 text-left text-[12.5px] font-semibold"
                      style={on ? { background: O.color + "1c", color: O.color, boxShadow: `inset 0 0 0 1.5px ${O.color}` } : { background: "var(--sg-s2)", color: "var(--sg-text)", boxShadow: "inset 0 0 0 1px var(--sg-line)" }}>
                      <O.icon className="size-3.5" />{O.label}
                      {f.messages[k]?.trim() ? <span className="ml-auto size-1.5 rounded-full" style={{ background: O.color }} /> : null}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{OUT[out].label} : {OUT[out].hint}.</p>
              <textarea className="sq-field mt-1.5" style={{ height: 84, padding: "9px 12px", resize: "vertical" }} maxLength={1000}
                value={f.messages[out] ?? ""} onChange={(e) => set({ messages: { ...f.messages, [out]: e.target.value } })}
                placeholder={out === "missed" ? "Je t’ai appelé bébé… t’étais où ? 😘" : out === "refused" ? "Pourquoi tu raccroches 🥺" : out === "answered" ? "Oups ça a coupé, je peux pas parler là mais regarde ça 😏" : "J’ai voulu t’appeler mais ça passe pas 😢"} />
            </Step>

            <Step n={5} title="Envoyer le message" hint="après la fin de l’appel">
              <Chips items={MSG_DELAYS} value={f.msg_delay_s} onChange={(v) => set({ msg_delay_s: v })} />
            </Step>

            <Step n={6} title="Garde-fous">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><span className="sq-label">Un même fan au plus une fois tous les</span><Chips items={COOLDOWNS} value={f.cooldown_hours} onChange={(v) => set({ cooldown_hours: v })} /></div>
                <label>
                  <span className="sq-label">Quels fans</span>
                  <select className="sq-field" value={f.only_list ?? ""} onChange={(e) => set({ only_list: Number(e.target.value) || null })}>
                    <option value="">Tous les fans</option>
                    {lists.map((l) => <option key={l.id} value={l.id}>Liste « {l.name} »</option>)}
                  </select>
                </label>
              </div>
            </Step>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t px-6 py-4" style={{ borderColor: "var(--sg-line)" }}>
          {err ? <p className="flex-1 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : <p className="flex-1 text-[12px]" style={{ color: "var(--sg-dim)" }}>{active ? "La séquence sera en marche dès l’enregistrement." : "La séquence reste en pause : essaie-la sur ton compte avant de la mettre en marche."}</p>}
          <button className="sq-btn" data-kind="ghost" onClick={onClose}>Annuler</button>
          <button className="sq-btn" disabled={busy || !f.name.trim()} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}{rule ? "Enregistrer" : "Créer"}</button>
        </div>
      </div>
    </div>
  );
}

// L'aperçu « en vrai » : ce que le fan voit, du déclencheur jusqu'au message.
function Preview({ f, out, setOut, model, modelName }: {
  f: { trigger: Trigger; words: string[]; delay_min: number; ring_seconds: number; messages: Partial<Record<Outcome, string>>; msg_delay_s: number };
  out: Outcome; setOut: (o: Outcome) => void; model: Cur; modelName: string;
}) {
  const w = f.words[0] ?? "appel";
  const O = OUT[out];
  const fanBubble = (c: React.ReactNode) => <div className="max-w-[78%] self-start rounded-[16px] rounded-bl-[5px] px-3.5 py-2 text-[13px]" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)" }}>{c}</div>;
  const myBubble = (c: React.ReactNode, tail?: React.ReactNode) => (
    <div className="max-w-[78%] self-end rounded-[16px] rounded-br-[5px] px-3.5 py-2 text-[13px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.85)", color: "#fff" }}>
      {c}{tail ? <span className="ml-2 inline-flex items-center gap-0.5 align-bottom text-[10.5px] opacity-80">{tail}</span> : null}
    </div>
  );
  const start = {
    any: fanBubble("coucou t’es là ? 😘"),
    keyword: fanBubble(<>tu peux m’<mark className="rounded px-1" style={{ background: TRIG.keyword.color + "55", color: "#fff" }}>{w}</mark> ce soir ?</>),
    seen: myBubble("Je viens de finir ma douche 🙈", <><CheckCheck className="size-3" /> Vu</>),
    unread: myBubble("T’es où ? Je m’ennuie…", <><Check className="size-3" /> pas lu</>),
    ppv: (
      <div className="w-[220px] self-end overflow-hidden rounded-[16px] rounded-br-[5px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.85)" }}>
        <div className="grid h-[90px] place-items-center" style={{ background: "rgb(0 0 0 / 0.35)" }}><Lock className="size-6 text-white/80" /></div>
        <p className="px-3 py-2 text-[12px] text-white">Média payant · 50 ⭐ · <span className="opacity-80">pas acheté</span></p>
      </div>
    ),
    channel: <span className="self-center rounded-full px-3 py-1 text-[11.5px]" style={{ background: "var(--sg-s3)", color: "var(--sg-mute)" }}>Tom a rejoint la chaîne</span>,
  }[f.trigger];
  const wait = instant(f.trigger) ? (f.delay_min ? `${mins(f.delay_min)} plus tard` : "aussitôt") : `toujours rien au bout de ${mins(f.delay_min)}`;
  const msg = f.messages[out]?.trim();
  return (
    <div className="flex flex-col gap-3 border-r px-6 py-5" style={{ background: "var(--sg-s2)", borderColor: "var(--sg-line)" }}>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--sg-acc-soft)" }}>En vrai</p>
      <div className="flex flex-1 flex-col gap-2.5 rounded-[18px] p-4" style={{ background: "var(--sg-bg, var(--sg-s1))", border: "1px solid var(--sg-line)" }}>
        {start}
        <span className="flex items-center gap-1.5 self-center text-[11px]" style={{ color: "var(--sg-dim)" }}><Clock className="size-3" /> {wait}</span>
        <div className="flex items-center gap-3 rounded-[14px] p-3" style={{ background: "var(--sg-s1)", boxShadow: "inset 0 0 0 1px var(--sg-line)" }}>
          {model ? <ModelAvatar m={model} size={38} /> : <span className="size-[38px] rounded-full" style={{ background: "var(--sg-s3)" }} />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>Appel de {modelName}</p>
            <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>sonne {f.ring_seconds} s</p>
          </div>
          <span className="grid size-9 place-items-center rounded-full" style={{ background: O.color, color: "#fff" }}><O.icon className="size-4" /></span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {OUTS.map((k) => (
            <button key={k} onClick={() => setOut(k)} className="rounded-[8px] py-1 text-[11px] font-semibold"
              style={out === k ? { background: OUT[k].color + "22", color: OUT[k].color } : { color: "var(--sg-dim)" }}>{OUT[k].label}</button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 self-center text-[11px]" style={{ color: "var(--sg-dim)" }}><Clock className="size-3" /> {f.msg_delay_s ? `${MSG_DELAYS.find((x) => x[0] === f.msg_delay_s)?.[1] ?? f.msg_delay_s + " s"} après` : "juste après"}</span>
        {msg ? myBubble(msg) : <span className="self-end rounded-[12px] px-3 py-2 text-[12px] italic" style={{ color: "var(--sg-dim)", border: "1px dashed var(--sg-line2)" }}>pas de message si « {O.label.toLowerCase()} »</span>}
      </div>
    </div>
  );
}

function TestModal({ r, onClose, onDone }: { r: Rule; onClose: () => void; onDone: () => void }) {
  const [q, setQ] = useState("");
  const [fans, setFans] = useState<{ userId: string; name: string; username: string | null }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!q.trim()) { setFans([]); return; }
      api<{ convs: { userId: string; name: string; username: string | null }[] }>(`chat/list?acc=${r.account_id}&q=${encodeURIComponent(q)}`).then((x) => setFans(x.convs.slice(0, 8))).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [q, r.account_id]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-[520px] rounded-[20px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)" }}>
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-[17px] font-semibold" style={{ color: "var(--sg-hi)" }}>Essayer « {r.name} »</h2>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>
        <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>
          Le téléphone du fan choisi sonne tout de suite pendant {r.ring_seconds} s depuis le compte de {r.model}, puis le message qui correspond part. Choisis ton propre compte fan de test.
        </p>
        <input className="sq-field mt-3" placeholder="Chercher le fan (nom, @pseudo)…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <div className="mt-2 flex flex-col gap-1">
          {fans.map((f) => (
            <button key={f.userId} className="flex items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px]" style={{ background: "var(--sg-s2)" }} disabled={!!busy}
              onClick={async () => {
                if (!confirm(`Faire sonner ${f.name} maintenant ?`)) return;
                setBusy(f.userId); setMsg(null);
                try {
                  const x = await api<{ outcome?: Outcome }>(`calls/${r.id}/test`, { uid: f.userId });
                  setMsg(`✓ Appel passé à ${f.name}${x.outcome ? ` · ${OUT[x.outcome].label}` : ""}`); onDone();
                } catch (e) { setMsg((e as Error).message); }
                setBusy(null);
              }}>
              <span className="flex-1" style={{ color: "var(--sg-hi)" }}>{f.name}{f.username ? <span style={{ color: "var(--sg-mute)" }}> @{f.username}</span> : null}</span>
              {busy === f.userId ? <Loader2 className="size-4 animate-spin" /> : <PhoneCall className="size-4" style={{ color: "var(--sg-acc)" }} />}
            </button>
          ))}
        </div>
        {msg ? <p className="mt-3 text-[12.5px]" style={{ color: msg.startsWith("✓") ? "var(--sg-good)" : "var(--sg-neg)" }}>{msg}</p> : null}
      </div>
    </div>
  );
}
