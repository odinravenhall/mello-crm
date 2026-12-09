"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, ChevronDown, Loader2, Pause, Play, Plus, Send, Star, X } from "lucide-react";
import { api, Avatar } from "../conversations/shared";
import { useCurModel } from "@/ui/model";
import { Modal } from "../comptes/Tiles";
import { Thumb, VaultPicker, thumbOf, type VaultItem } from "../medias/vault";

type ModelLite = { id: number; name: string; has_avatar: boolean; stats_at: string | null; status: string; ppv: boolean };
type Audience = { base: string; active: number; silent: number; exclude: number[]; recent: number; busy: boolean };
type Campaign = {
  id: number; account_id: number; model: string; name: string; text: string | null; vault_id: number | null; vault_kind: string | null; has_thumb: boolean | null;
  stars: number | null; audience: Audience; speed: string; delete_after: number | null; status: string; scheduled_at: string | null; next_at: string | null;
  error: string | null; total: number; sent: number; failed: number; skipped: number; created_by_name: string | null; created_at: string;
  started_at: string | null; finished_at: string | null; sales: number; revenue: number; replies: number;
};
type Target = { user_id: string; status: string; error: string | null; sent_at: string | null; fan: string };

const nf = (n: number) => n.toLocaleString("fr-FR");
const STATUS: Record<string, [string, string]> = {
  scheduled: ["Programmée", "var(--sg-sky)"],
  starting: ["Démarrage", "var(--sg-acc)"],
  running: ["En cours", "var(--sg-acc)"],
  paused: ["En pause", "var(--sg-warn)"],
  done: ["Terminée", "var(--sg-mute)"],
  cancelled: ["Annulée", "var(--sg-dim)"],
};
type Tier = { name: string; min: number };
const nfB = (n: number) => n.toLocaleString("fr-FR");
const basesOf = (t: Tier[]): [string, string][] => [
  ["all", "Tous les fans"],
  ["buyers", "Acheteurs (au moins 1 PPV)"],
  ["nonbuyers", "Jamais acheté"],
  ...(["big", "whales", "bigwhales", "vip"] as const).map((k, i): [string, string] => [`tier:${k}`, `${t[i + 1].name} (dès ${nfB(t[i + 1].min)} ⭐)`]),
];
const SPEED: [string, string, string][] = [
  ["prudent", "Prudent", "un fan toutes les 12 à 25 s"],
  ["normal", "Normal", "toutes les 6 à 12 s"],
  ["rapide", "Rapide", "toutes les 3 à 6 s, plus risqué"],
];

export function Campaigns({ tz, models, lists, canPpv, tiers }: { tz: string; models: ModelLite[]; lists: { id: number; name: string }[]; canPpv: boolean; tiers: Tier[] }) {
  const [rows, setRows] = useState<Campaign[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ campaigns: Campaign[] }>("mass");
      setRows(r.campaigns);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  const at = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz });
  async function act(id: number, a: "pause" | "resume" | "cancel") {
    if (a === "cancel" && !confirm("Annuler cette campagne ? Les fans pas encore servis ne recevront rien.")) return;
    try { await api(`mass/${id}/${a}`, {}); load(); } catch (e) { alert((e as Error).message); }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sq-eyebrow">Chatting</p>
          <h1 className="sq-h1 mt-1">Envoi groupé</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Un même message, média ou PPV à tout un groupe de fans, depuis le compte de la modèle, un fan à la fois.</p>
        </div>
        <button className="sq-btn" disabled={!models.length} onClick={() => setCreating(true)}><Plus className="size-4" /> Nouvel envoi</button>
      </div>

      {err ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!rows && !err ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
      {rows && !rows.length ? (
        <div className="sg-card text-center">
          <p className="py-8 text-[13.5px]" style={{ color: "var(--sg-mute)" }}>Aucun envoi groupé pour l’instant.</p>
        </div>
      ) : null}

      {rows?.map((c) => {
        const done = c.sent + c.failed + c.skipped;
        const pct = c.total ? Math.round((done / c.total) * 100) : 0;
        const [label, color] = STATUS[c.status] ?? [c.status, "var(--sg-mute)"];
        const active = ["running", "starting", "scheduled", "paused"].includes(c.status);
        return (
          <section key={c.id} className="sg-card">
            <div className="flex flex-wrap items-start gap-4">
              {c.vault_id ? (
                <span className="relative size-14 shrink-0">
                  {c.has_thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbOf(c.account_id, c.vault_id)} alt="" className="size-14 rounded-[5px] object-cover" style={{ filter: c.stars ? "blur(3px)" : undefined }} />
                  ) : <span className="grid size-14 place-items-center rounded-[5px]" style={{ background: "var(--sg-s3)" }}><Archive className="size-5" /></span>}
                  {c.stars ? <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[10px] font-bold" style={{ color: "#fff", textShadow: "0 0 3px #000" }}>{nf(c.stars)} ⭐</span> : null}
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <b className="text-[15px]" style={{ color: "var(--sg-hi)" }}>{c.name}</b>
                  <span className="sq-tag" style={{ color, background: "var(--sg-s3)" }}>{c.status === "running" ? <span className="size-1.5 animate-pulse rounded-full" style={{ background: color }} /> : null}{label}</span>
                  <span className="sq-tag">{c.model}</span>
                </p>
                {c.text ? <p className="mt-1 line-clamp-2 text-[13px]" style={{ color: "var(--sg-text)" }}>{c.text}</p> : null}
                <p className="mt-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>
                  par {c.created_by_name || "—"} · {c.status === "scheduled" && c.scheduled_at ? `part le ${at(c.scheduled_at)}` : `créée le ${at(c.created_at)}`}
                  {c.delete_after ? ` · supprimé chez les fans après ${c.delete_after} h` : ""}
                </p>
              </div>
              <div className="flex gap-1.5">
                {["running", "starting"].includes(c.status) ? <button className="sq-btn" data-kind="ghost" style={{ height: 32 }} onClick={() => act(c.id, "pause")}><Pause className="size-3.5" /> Pause</button> : null}
                {c.status === "paused" ? <button className="sq-btn" style={{ height: 32 }} onClick={() => act(c.id, "resume")}><Play className="size-3.5" /> Reprendre</button> : null}
                {active ? <button className="sq-btn" data-kind="ghost" style={{ height: 32 }} onClick={() => act(c.id, "cancel")}><X className="size-3.5" /> Annuler</button> : null}
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between font-mono text-[12px]">
                <span style={{ color: "var(--sg-hi)" }}><b>{nf(c.sent)}</b> / {nf(c.total)} envoyés</span>
                <span style={{ color: "var(--sg-mute)" }}>{pct} %</span>
              </div>
              <div className="mt-1.5 flex h-[6px] gap-[2px] overflow-hidden rounded-[2px]" style={{ background: "var(--sg-s3)" }}>
                <span style={{ width: `${c.total ? (c.sent / c.total) * 100 : 0}%`, background: "var(--sg-acc)" }} />
                {c.skipped ? <span style={{ width: `${(c.skipped / c.total) * 100}%`, background: "var(--sg-line2)" }} /> : null}
                {c.failed ? <span style={{ width: `${(c.failed / c.total) * 100}%`, background: "var(--sg-neg)" }} /> : null}
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={{ color: "var(--sg-mute)" }}>
                <span><b className="font-mono" style={{ color: "var(--sg-hi)" }}>{nf(c.replies)}</b> ont répondu</span>
                {c.stars ? <span><b className="font-mono" style={{ color: "var(--sg-acc)" }}>{nf(c.sales)}</b> ont payé · <b className="font-mono" style={{ color: "var(--sg-hi)" }}>{nf(c.revenue)} ⭐</b></span> : null}
                {c.skipped ? <span>{nf(c.skipped)} sautés (conversation en cours)</span> : null}
                {c.failed ? <span style={{ color: "var(--sg-neg)" }}>{nf(c.failed)} échecs</span> : null}
              </p>
              {c.error ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-warn)" }}>{c.error}</p> : null}
            </div>
            <button className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: "var(--sg-mute)" }} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <ChevronDown className="size-3.5" style={{ transform: open === c.id ? "rotate(180deg)" : undefined }} /> Détail par fan
            </button>
            {open === c.id ? <Targets id={c.id} acc={c.account_id} tz={tz} /> : null}
          </section>
        );
      })}

      {creating ? <NewCampaign models={models} lists={lists} canPpv={canPpv} bases={basesOf(tiers)} onClose={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} /> : null}
    </div>
  );
}

function Targets({ id, acc, tz }: { id: number; acc: number; tz: string }) {
  const [rows, setRows] = useState<Target[] | null>(null);
  useEffect(() => {
    let on = true;
    const f = () => api<{ targets: Target[] }>(`mass/${id}`).then((r) => on && setRows(r.targets)).catch(() => {});
    f();
    const t = setInterval(f, 5000);
    return () => { on = false; clearInterval(t); };
  }, [id]);
  if (!rows) return <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Chargement…</p>;
  const L: Record<string, [string, string]> = { sent: ["envoyé", "var(--sg-good)"], pending: ["en attente", "var(--sg-dim)"], failed: ["échec", "var(--sg-neg)"], skipped: ["sauté", "var(--sg-mute)"], cancelled: ["annulé", "var(--sg-dim)"] };
  return (
    <div className="sq-scroll mt-3 max-h-[300px] overflow-y-auto border-t pt-2" style={{ borderColor: "var(--sg-line)" }}>
      {rows.map((t) => (
        <a key={t.user_id} href={`/conversations?c=${acc}:${t.user_id}`} className="flex items-center gap-3 py-1.5 text-[12.5px] hover:opacity-80">
          <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{t.fan}</span>
          {t.error ? <span className="truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{t.error}</span> : null}
          <span className="font-mono text-[11px]" style={{ color: "var(--sg-dim)" }}>{t.sent_at ? new Date(t.sent_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz }) : ""}</span>
          <span className="w-[76px] text-right text-[11.5px] font-semibold" style={{ color: (L[t.status] ?? ["", ""])[1] }}>{(L[t.status] ?? [t.status])[0]}</span>
        </a>
      ))}
    </div>
  );
}

function NewCampaign({ models, lists, canPpv, bases: BASES, onClose, onDone }: { models: ModelLite[]; lists: { id: number; name: string }[]; canPpv: boolean; bases: [string, string][]; onClose: () => void; onDone: () => void }) {
  const [cur] = useCurModel(models);
  const [acc, setAcc] = useState(cur ?? models[0]?.id ?? 0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [media, setMedia] = useState<VaultItem | null>(null);
  const [stars, setStars] = useState(0);
  const [aud, setAud] = useState<Audience>({ base: "all", active: 0, silent: 0, exclude: [], recent: 24, busy: true });
  const [speed, setSpeed] = useState("prudent");
  const [del, setDel] = useState(0);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const model = models.find((m) => m.id === acc);

  // Combien de fans recevront l'envoi, recalculé à chaque changement de destinataires.
  useEffect(() => {
    let on = true;
    setCount(null);
    const t = setTimeout(() => {
      api<{ count: number }>("mass/preview", { acc, audience: aud }).then((r) => on && setCount(r.count)).catch(() => on && setCount(null));
    }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [acc, aud]);

  const ready = !!acc && (!!text.trim() || !!media) && (!stars || !!media) && (when === "now" || !!at) && !!count;
  const minutes = count ? Math.round((count * ({ prudent: 18.5, normal: 9, rapide: 4.5 }[speed] ?? 18)) / 60) : 0;

  async function go() {
    const what = stars ? `un PPV à ${stars} ⭐` : media ? "un média" : "un message";
    if (!confirm(`Envoyer ${what} à ${count} fan${count! > 1 ? "s" : ""} de ${model?.name} ${when === "now" ? "maintenant" : "le " + new Date(at).toLocaleString("fr-FR")} ?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await api("mass", {
        acc, name, text, vault: media?.id ?? null, stars: stars || null, audience: aud, speed, deleteAfter: del || null,
        at: when === "later" && at ? new Date(at).toISOString() : null,
      });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Nouvel envoi groupé" onClose={onClose} wide>
      <div className="mt-5 flex flex-col gap-5">
        {/* 1. La modèle */}
        <div>
          <p className="sq-label">Depuis le compte de</p>
          <div className="flex flex-wrap gap-2">
            {models.map((m) => (
              <button key={m.id} className="sq-chip" style={{ height: 36, paddingLeft: 5 }} data-on={acc === m.id} onClick={() => { setAcc(m.id); setMedia(null); setStars(0); }}>
                <Avatar name={m.name} src={m.has_avatar ? `/api/tg-file/avatar/${m.id}?v=${encodeURIComponent(m.stats_at || "")}` : null} size={26} />{m.name}
                {m.status !== "online" ? <span className="text-[10px]" style={{ color: "var(--sg-neg)" }}>déconnectée</span> : null}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Les destinataires */}
        <div className="rounded-[16px] p-4" style={{ background: "var(--sg-bg)", border: "1px solid var(--sg-line)" }}>
          <StepHead n={1} t="Destinataires" />
          <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            {([["all", "Tous les fans", "Toute la liste"], ["buyers", "Acheteurs", "Au moins 1 PPV payé"], ["active", "En ligne", "Ont écrit depuis 24 h"], ["nonbuyers", "Nouveaux / jamais acheté", "Pas encore converti"]] as const).map(([k, l, d]) => {
              const on = k === "active" ? aud.active === 1 && aud.base === "all" : aud.base === k && !(k === "all" && aud.active === 1);
              return (
                <button key={k} className="rounded-[14px] p-3 text-left" style={{ border: "1px solid " + (on ? "rgb(var(--sg-acc-rgb) / 0.5)" : "var(--sg-line)"), background: on ? "rgb(var(--sg-acc-rgb) / 0.12)" : "transparent" }}
                  onClick={() => setAud(k === "active" ? { ...aud, base: "all", active: 1, silent: 0 } : { ...aud, base: k, active: 0 })}>
                  <b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>{l}</b>
                  <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{d}</span>
                </button>
              );
            })}
          </div>
          <p className="sq-label">Ou une liste précise</p>
          <select className="sq-field" value={aud.base} onChange={(e) => setAud({ ...aud, base: e.target.value })}>
            {BASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            {lists.length ? <optgroup label="Listes perso">{lists.map((l) => <option key={l.id} value={`list:${l.id}`}>{l.name}</option>)}</optgroup> : null}
          </select>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label>
              <span className="sq-label">Seulement les fans qui ont écrit depuis</span>
              <select className="sq-field" value={aud.active} onChange={(e) => setAud({ ...aud, active: Number(e.target.value), silent: 0 })}>
                <option value={0}>Peu importe</option><option value={1}>24 h</option><option value={3}>3 jours</option><option value={7}>7 jours</option><option value={30}>30 jours</option>
              </select>
            </label>
            <label>
              <span className="sq-label">Ou les fans silencieux depuis</span>
              <select className="sq-field" value={aud.silent} onChange={(e) => setAud({ ...aud, silent: Number(e.target.value), active: 0 })}>
                <option value={0}>Peu importe</option><option value={3}>3 jours</option><option value={7}>7 jours</option><option value={14}>14 jours</option><option value={30}>30 jours</option>
              </select>
            </label>
            <label>
              <span className="sq-label">Sauter ceux qui ont eu un envoi groupé depuis</span>
              <select className="sq-field" value={aud.recent} onChange={(e) => setAud({ ...aud, recent: Number(e.target.value) })}>
                <option value={0}>Ne pas sauter</option><option value={12}>12 h</option><option value={24}>24 h</option><option value={48}>48 h</option><option value={72}>3 jours</option>
              </select>
            </label>
            {lists.length ? (
              <label>
                <span className="sq-label">Exclure la liste</span>
                <select className="sq-field" value={aud.exclude[0] ?? ""} onChange={(e) => setAud({ ...aud, exclude: e.target.value ? [Number(e.target.value)] : [] })}>
                  <option value="">Aucune</option>
                  {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          <label className="mt-3 flex items-center gap-2.5 text-[12.5px]">
            <button className="sq-switch" data-on={aud.busy} onClick={() => setAud({ ...aud, busy: !aud.busy })} aria-label="Ne pas déranger" />
            Ne pas couper une conversation en cours (fan qui attend une réponse depuis moins de 30 min)
          </label>
          <p className="mt-3 font-mono text-[13px]" style={{ color: "var(--sg-hi)" }}>
            {count === null ? <Loader2 className="inline size-3.5 animate-spin" /> : <><b style={{ color: count ? "var(--sg-acc)" : "var(--sg-neg)" }}>{nf(count)}</b> fan{count > 1 ? "s" : ""}</>}
          </p>
        </div>

        {/* 3. Le message */}
        <div>
          <StepHead n={2} t="Message" />
          <textarea className="sq-field" style={{ height: 96, padding: "10px 12px", resize: "vertical" }} value={text} onChange={(e) => setText(e.target.value)} placeholder={stars ? "Texte qui accompagne le PPV (facultatif)" : "Coucou toi… (les mots interdits de Gestion → Mots-clés sont bloqués)"} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {media ? (
              <span className="flex items-center gap-2 rounded-[5px] p-1.5 pr-2" style={{ background: "var(--sg-s2)" }}>
                <Thumb acc={acc} it={media} size={44} />
                <span className="text-[12px]">{media.title || (media.kind === "video" ? "Vidéo" : media.kind === "audio" ? "Audio" : "Photo")}</span>
                <button className="sg-icon-btn" onClick={() => { setMedia(null); setStars(0); }} title="Retirer"><X className="size-3.5" /></button>
              </span>
            ) : null}
            <button className="sq-tool" onClick={() => setPicker(true)}><Archive className="size-4" /> {media ? "Changer de média" : "Joindre un média du coffre"}</button>
            {media && media.kind !== "audio" && canPpv ? (
              <span className="flex items-center gap-1.5">
                <button className="sq-tool" data-on={stars > 0} disabled={!model?.ppv} title={model?.ppv ? "" : "Le bot PPV de cette modèle n’est pas prêt"} onClick={() => setStars(stars ? 0 : 500)}>
                  <Star className="size-4" /> En PPV
                </button>
                {stars ? <input className="sq-field font-mono" type="number" min={1} max={10000} style={{ width: 96, height: 30 }} value={stars} onChange={(e) => setStars(Number(e.target.value))} /> : null}
                {stars ? <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>⭐</span> : null}
              </span>
            ) : null}
          </div>
          {media?.kind === "photo" ? <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Si le filigrane est allumé (Gestion → Agence), chaque fan reçoit sa photo marquée à son nom.</p> : null}
        </div>

        {/* 4. Quand et comment */}
        <StepHead n={3} t="Envoi" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="sq-label">Quand</p>
            <div className="sq-segbar">
              <button className="sq-seg" data-on={when === "now"} onClick={() => setWhen("now")}>Immédiatement</button>
              <button className="sq-seg" data-on={when === "later"} onClick={() => setWhen("later")}>À une date</button>
            </div>
            {when === "later" ? <input type="datetime-local" className="sq-field mt-2 font-mono" value={at} onChange={(e) => setAt(e.target.value)} /> : null}
          </div>
          <div>
            <p className="sq-label">Vitesse</p>
            <div className="sq-segbar">
              {SPEED.map(([k, l]) => <button key={k} className="sq-seg" data-on={speed === k} onClick={() => setSpeed(k)}>{l}</button>)}
            </div>
            <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{SPEED.find((s) => s[0] === speed)?.[2]}{count ? ` · environ ${minutes < 60 ? minutes + " min" : (Math.round(minutes / 6) / 10).toLocaleString("fr-FR") + " h"} au total` : ""}</p>
          </div>
          <label>
            <span className="sq-label">Supprimer chez les fans après</span>
            <select className="sq-field" value={del} onChange={(e) => setDel(Number(e.target.value))}>
              <option value={0}>Ne pas supprimer</option><option value={6}>6 h</option><option value={12}>12 h</option><option value={24}>24 h</option><option value={48}>48 h</option><option value={72}>3 jours</option>
            </select>
          </label>
          <label>
            <span className="sq-label">Nom de la campagne (pour l’équipe)</span>
            <input className="sq-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Relance week-end" />
          </label>
        </div>

        {err ? <p className="text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Les fans servis sont figés au démarrage. Tu peux mettre en pause ou annuler à tout moment.</p>
          <button className="sq-btn" disabled={!ready || busy} onClick={go}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {when === "now" ? "Envoyer" : "Programmer"}{count ? ` à ${nf(count)}` : ""}
          </button>
        </div>
      </div>
      {picker ? (
        <VaultPicker acc={acc} kinds={stars ? ["photo", "video"] : undefined} title="Média de l’envoi groupé" onClose={() => setPicker(false)} onPick={(it) => { setMedia(it); if (it.kind === "audio") setStars(0); setPicker(false); }} />
      ) : null}
    </Modal>
  );
}

function StepHead({ n, t }: { n: number; t: string }) {
  return (
    <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>
      <span className="grid size-6 place-items-center rounded-full text-[11.5px] font-bold text-white" style={{ background: "var(--sg-grad)" }}>{n}</span>{t}
    </p>
  );
}
