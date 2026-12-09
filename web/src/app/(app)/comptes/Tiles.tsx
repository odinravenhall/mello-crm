"use client";

import { useState } from "react";
import { ArrowLeft, Bot, Check, ExternalLink, Loader2, Lock, Star, X } from "lucide-react";
import { api, countryName, CountryCode, fmt, Notice, type Account, type Member, type Rights, type Sheet } from "./shared";

/** Fenêtre des réglages d'un compte, comme celles de Moby : retour, titre, fermer. */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={`relative w-full ${wide ? "max-w-[640px]" : "max-w-[520px]"} rounded-[8px] p-6`}
        style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}
      >
        <div className="flex items-center gap-3">
          <button className="sg-icon-btn" title="Retour" onClick={onClose}><ArrowLeft className="size-4" /></button>
          <h2 className="flex-1 text-[17px] font-semibold" style={{ color: "var(--sg-hi)" }}>{title}</h2>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Hero({ left, right, color, title, text }: { left: React.ReactNode; right: React.ReactNode; color: string; title: string; text: React.ReactNode }) {
  return (
    <div className="mt-5 flex flex-col items-center text-center">
      <div className="flex items-center">
        <span className="grid size-14 place-items-center rounded-2xl" style={{ background: "var(--sg-tile)", border: "1px solid rgb(var(--sg-ink) / 0.1)", color: "var(--sg-hi)" }}>{left}</span>
        <span className="h-px w-14" style={{ borderTop: "1px dashed var(--sg-line2)" }} />
        <span className="grid size-14 place-items-center rounded-2xl" style={{ background: color, color: "var(--sg-acc-ink)" }}>{right}</span>
      </div>
      <p className="mt-4 text-[19px] font-semibold" style={{ color: "var(--sg-hi)" }}>{title}</p>
      <p className="mt-1.5 max-w-[400px] text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>{text}</p>
    </div>
  );
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl" style={{ background: "rgb(var(--sg-ink) / 0.03)", border: "1px solid rgb(var(--sg-ink) / 0.07)" }}>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-[4px] font-mono text-[11.5px] font-bold" style={done ? { background: "var(--sg-good)", color: "var(--sg-acc-ink)" } : { background: "rgb(var(--sg-ink) / 0.08)", color: "var(--sg-mute)" }}>
          {done ? <Check className="size-3.5" strokeWidth={3} /> : n}
        </span>
        <span className="text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>{title}</span>
      </div>
      {children ? <div className="border-t px-4 py-3.5" style={{ borderColor: "rgb(var(--sg-ink) / 0.06)" }}>{children}</div> : null}
    </div>
  );
}

export const botReady = (a: Account) => !!(a.bot_username && a.bot_business && a.bc_id && a.bc_enabled && a.bc_can_reply);

/** Bot PPV : 1. créer le bot (token BotFather), 2. le relier au compte en Telegram Business. */
export function BotModal({ a, rights, onClose, reload }: { a: Account; rights: Rights; onClose: () => void; reload: () => void }) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [change, setChange] = useState(false);
  const ready = botReady(a);
  const linked = !!(a.bc_id && a.bc_enabled);

  async function tipApp(on: boolean) {
    setBusy(true);
    setErr(null);
    try {
      await api(`accounts/${a.id}/tipapp`, { on });
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function link() {
    setBusy(true);
    setErr(null);
    try {
      if (a.bot_username) await api(`accounts/${a.id}/unbot`, {});
      await api(`accounts/${a.id}/bot`, { token });
      setToken("");
      setChange(false);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Bot PPV" onClose={onClose}>
      <Hero
        left={<Bot className="size-6" />}
        right={<Lock className="size-6" />}
        color="var(--sg-acc)"
        title={ready ? "Le bot PPV est prêt" : "Configurer le bot PPV"}
        text={<>Le bot qui envoie les <b style={{ color: "var(--sg-hi)" }}>médias payants (⭐ étoiles)</b> aux fans de <b style={{ color: "var(--sg-hi)" }}>{a.name}</b>. Sans lui, impossible de vendre un PPV en privé.</>}
      />
      <div className="mt-5 flex flex-col gap-3">
        {ready ? <Notice tone="good">Envois PPV opérationnels : le bot vend depuis ce compte.</Notice> : null}

        <Step n={1} done={!!a.bot_username && a.bot_business && !change} title="Créer le bot">
          {a.bot_username && !change ? (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <a href={`https://t.me/${a.bot_username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>
                  @{a.bot_username} <ExternalLink className="size-3" style={{ color: "var(--sg-mute)" }} />
                </a>
                <p className="font-mono text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{a.bot_name}</p>
              </div>
              {rights.bot ? <button className="text-[13px] font-semibold" style={{ color: "var(--sg-acc-soft)" }} onClick={() => setChange(true)}>Changer</button> : null}
            </div>
          ) : rights.bot ? (
            <div className="flex flex-col gap-3">
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-[12.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
                <li>Ouvre <a className="font-semibold underline" style={{ color: "var(--sg-hi)" }} href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> et envoie <b style={{ color: "var(--sg-hi)" }}>/newbot</b>.</li>
                <li>Dans <b style={{ color: "var(--sg-hi)" }}>Bot Settings → Business Mode</b>, active le mode Business.</li>
                <li>Colle ici le token qu’il t’a donné.</li>
              </ol>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); link(); }}>
                <input className="sq-field font-mono" placeholder="123456789:AA…" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" autoFocus />
                <button className="sq-btn" disabled={!token || busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : "Brancher"}</button>
                {change ? <button type="button" className="sq-btn" data-kind="ghost" onClick={() => setChange(false)}>Annuler</button> : null}
              </form>
            </div>
          ) : (
            <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Pas encore de bot.</p>
          )}
          {a.bot_username && !a.bot_business && !change ? (
            <div className="mt-3"><Notice tone="warn">Le mode Business n’est pas activé sur ce bot : <b>@BotFather → /mybots → @{a.bot_username} → Bot Settings → Business Mode</b>, puis « Changer » et recolle le token.</Notice></div>
          ) : null}
          {err ? <div className="mt-3"><Notice tone="bad">{err}</Notice></div> : null}
        </Step>

        <Step n={2} done={linked && a.bc_can_reply} title="Relier le bot au compte">
          {!a.bot_username ? (
            <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>D’abord le bot.</p>
          ) : !a.premium ? (
            <Notice tone="warn">Telegram Business demande <b>Telegram Premium</b> sur le compte de {a.name}.</Notice>
          ) : linked && a.bc_can_reply ? (
            <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Relié en Telegram Business. Rien d’autre à faire.</p>
          ) : linked ? (
            <Notice tone="warn">Relié, mais le bot n’a pas le droit de répondre : sur le téléphone, dans le chatbot, coche <b>Répondre aux messages</b>.</Notice>
          ) : (
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-[12.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
              <li>Sur le téléphone de {a.name} : <b style={{ color: "var(--sg-hi)" }}>Réglages → Telegram Business → Chatbots</b>.</li>
              <li>Ajoute <b style={{ color: "var(--sg-hi)" }}>@{a.bot_username}</b>, choisis « Toutes les conversations ».</li>
              <li>Coche <b style={{ color: "var(--sg-hi)" }}>Répondre aux messages</b>. Cette étape passe au vert toute seule.</li>
            </ol>
          )}
        </Step>

        <Step n={3} done={!!a.tip_app} title="Pourboires dans Telegram (facultatif)">
          {!a.bot_username ? (
            <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>D’abord le bot.</p>
          ) : a.tip_app ? (
            <div className="flex items-center gap-3">
              <p className="flex-1 text-[13px]" style={{ color: "var(--sg-mute)" }}>La page de pourboire s’ouvre dans Telegram, sans quitter la conversation.</p>
              {rights.bot ? <button className="text-[13px] font-semibold" style={{ color: "var(--sg-acc-soft)" }} disabled={busy} onClick={() => tipApp(false)}>Désactiver</button> : null}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-[12.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
                <li><a className="font-semibold underline" style={{ color: "var(--sg-hi)" }} href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> → <b style={{ color: "var(--sg-hi)" }}>/mybots</b> → @{a.bot_username} → <b style={{ color: "var(--sg-hi)" }}>Bot Settings → Configure Mini App → Main App</b>.</li>
                <li>Active-la avec l’adresse <b className="font-mono" style={{ color: "var(--sg-hi)" }}>https://mellocrm.fun/p</b>.</li>
                <li>Reviens ici et clique sur « C’est fait ».</li>
              </ol>
              {rights.bot ? <button className="sq-btn self-start" disabled={busy} onClick={() => tipApp(true)}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} C’est fait</button> : null}
            </div>
          )}
        </Step>
      </div>
    </Modal>
  );
}

const SHEET: { k: keyof Sheet; label: string; ph: string; long?: boolean }[] = [
  { k: "firstName", label: "Prénom utilisé", ph: "Kélia" },
  { k: "age", label: "Âge", ph: "23 ans" },
  { k: "city", label: "Ville", ph: "Lyon" },
  { k: "story", label: "Son histoire", ph: "Étudiante en école de commerce, vit seule avec son chat…", long: true },
  { k: "likes", label: "Ce qu’elle aime", ph: "Le sport, les voyages, la lingerie en dentelle…", long: true },
  { k: "never", label: "Ce qu’elle ne fait jamais", ph: "Pas de visage, pas de rencontre, pas d’appel vidéo…", long: true },
  { k: "tone", label: "Ton à prendre", ph: "Douce, taquine, jamais vulgaire en premier…", long: true },
  { k: "notes", label: "À savoir", ph: "Sujets à éviter, infos pratiques…", long: true },
];

/** Fiche modèle : ce que les chatteurs lisent dans la conversation (sans pouvoir la modifier). */
export function SheetModal({ a, rights, onClose, reload }: { a: Account; rights: Rights; onClose: () => void; reload: () => void }) {
  const [s, setS] = useState<Sheet>(a.sheet || {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await api(`accounts/${a.id}/sheet`, { sheet: s });
      setSaved(true);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Pour les chatteurs" onClose={onClose} wide>
      <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>La fiche de {a.name}. Les chatteurs la lisent dans la conversation, sans pouvoir la modifier.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {SHEET.filter((f) => !f.long).map((f) => (
          <div key={f.k}>
            <label className="sq-label">{f.label}</label>
            <input className="sq-field" value={s[f.k] || ""} placeholder={f.ph} disabled={!rights.sheet} onChange={(e) => { setS({ ...s, [f.k]: e.target.value }); setSaved(false); }} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-3">
        {SHEET.filter((f) => f.long).map((f) => (
          <div key={f.k}>
            <label className="sq-label">{f.label}</label>
            <textarea className="sq-field" style={{ height: 70, padding: "9px 12px", resize: "vertical" }} value={s[f.k] || ""} placeholder={f.ph} disabled={!rights.sheet} onChange={(e) => { setS({ ...s, [f.k]: e.target.value }); setSaved(false); }} />
          </div>
        ))}
      </div>
      {err ? <div className="mt-3"><Notice tone="bad">{err}</Notice></div> : null}
      {rights.sheet ? (
        <div className="mt-4 flex items-center justify-end gap-3">
          {saved ? <span className="text-[12.5px]" style={{ color: "var(--sg-good)" }}>Enregistré</span> : null}
          <button className="sq-btn" disabled={busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Enregistrer</button>
        </div>
      ) : null}
    </Modal>
  );
}

export function TeamModal({ a, team, onClose }: { a: Account; team: Member[]; onClose: () => void }) {
  return (
    <Modal title="Équipe" onClose={onClose}>
      <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>
        Qui travaille sur {a.name} : les admins et managers, plus ceux à qui elle est attribuée. Ça se règle dans Gestion → Équipe.
      </p>
      <div className="mt-4 flex max-h-[50vh] flex-col overflow-y-auto">
        {team.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: "rgb(var(--sg-ink) / 0.06)" }}>
            <Avatar name={m.name} src={m.avatar} size={30} />
            <span className="flex-1 text-[13.5px] font-medium" style={{ color: "var(--sg-hi)" }}>{m.name}</span>
            <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{{ admin: "Admin", manager: "Manager", lead: "Team Leader", chatter: "Chatteur" }[m.role] ?? m.role}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function PhonesModal({ a, rights, onClose, reload, relogin }: { a: Account; rights: Rights; onClose: () => void; reload: () => void; relogin: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function changeIp() {
    if (!confirm(`Donner une autre IP à ${a.name} ? La session se reconnecte tout de suite.`)) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`accounts/${a.id}/ip`, {});
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Comptes Telegram" onClose={onClose}>
      <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>Les numéros rattachés à {a.name}, chacun sur son IP dédiée.</p>
      <div className="mt-4 flex flex-col gap-3 rounded-2xl p-4" style={{ background: "rgb(var(--sg-ink) / 0.03)", border: "1px solid rgb(var(--sg-ink) / 0.07)" }}>
        <div className="flex items-center gap-3">
          <AccountAvatar a={a} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>{a.phone || "Numéro masqué"}</p>
            <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{[a.username ? "@" + a.username : null, a.premium ? "Premium ✓" : "Sans Premium"].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[12.5px]">
          {a.proxy_id ? <><CountryCode c={a.proxy_country || "?"} /> <span style={{ color: "var(--sg-hi)" }}>IP n° {a.proxy_id}</span> <span style={{ color: "var(--sg-mute)" }}>· {countryName(a.proxy_country)}</span></> : <span style={{ color: "var(--sg-neg)" }}>Aucune IP</span>}
          <span className="flex-1" />
          {rights.manage ? <button className="font-semibold" style={{ color: "var(--sg-acc-soft)" }} disabled={busy} onClick={changeIp}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : "Changer d’IP"}</button> : null}
        </div>
      </div>
      {err ? <div className="mt-3"><Notice tone="bad">{err}</Notice></div> : null}
      {rights.manage ? <button className="sq-btn mt-4 w-full" data-kind="ghost" onClick={() => { onClose(); relogin(); }}>Reconnecter ce numéro</button> : null}
    </Modal>
  );
}

export function GiftsModal({ a, onClose }: { a: Account; onClose: () => void }) {
  return (
    <Modal title="Cadeaux Telegram" onClose={onClose}>
      <Hero left={<Star className="size-6" />} right={<span className="text-[22px]">🎁</span>} color="var(--sg-star)" title={`${fmt(a.stars)} ⭐`} text={<>Le solde d’étoiles du compte de {a.name}, mis à jour toutes les 20 minutes.</>} />
      <div className="mt-5"><Notice tone="info">Les cadeaux reçus et leur revente automatique contre des étoiles (au bout de X jours) arrivent avec les Conversations.</Notice></div>
    </Modal>
  );
}

export function SoonModal({ title, text, step, onClose }: { title: string; text: string; step: string; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mt-3 text-[13.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>{text}</p>
      <p className="mt-3 text-[12px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>{step}</p>
    </Modal>
  );
}

export function Avatar({ name, src, size }: { name: string; src: string | null; size: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="shrink-0 object-cover" style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }} />
  ) : (
    <span className="grid shrink-0 place-items-center font-bold" style={{ width: size, height: size, borderRadius: Math.round(size * 0.22), fontSize: size * 0.4, background: "var(--sg-s3)", color: "var(--sg-acc)", boxShadow: "inset 0 0 0 1px var(--sg-line2)" }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function AccountAvatar({ a, size }: { a: Account; size: number }) {
  return <Avatar name={a.name} src={a.has_avatar ? `/api/tg-file/avatar/${a.id}?v=${encodeURIComponent(a.stats_at || "")}` : null} size={size} />;
}
