"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, KeyRound, Loader2, Radar, Send } from "lucide-react";
import { api } from "../conversations/shared";

type S = {
  enabled: boolean; chat: string; hasToken: boolean; bot: string | null; onError: boolean; onSale: boolean; linkFans: boolean;
  channels: { n: number; bad: number; last: string | null };
};

export function TrkSettings({ canApi }: { canApi: boolean }) {
  const [s, setS] = useState<S | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [chat, setChat] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { api<S>("trk/settings").then((x) => { setS(x); setChat(x.chat); }).catch((e) => setErr((e as Error).message)); }, []);

  async function save(patch: Record<string, unknown>, label = "save") {
    setBusy(label); setErr(null); setMsg(null);
    try {
      const x = await api<S>("trk/settings", patch);
      setS(x); setChat(x.chat); setToken("");
      if (label === "save") setMsg("Enregistré.");
    } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  async function test() {
    setBusy("test"); setErr(null); setMsg(null);
    try { await api("trk/settings/test", {}); setMsg("Message de test envoyé : regarde dans la conversation."); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  const dirty = !!token.trim() || (s && chat !== s.chat);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-2 px-4 py-6 md:py-10">
      <h1 className="sq-h1">Réglages</h1>
      <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Ce qui se règle une fois pour toute l’agence.</p>
      {!s && !err ? <p className="mt-6 flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}

      {s ? (
        <>
          <Section title="Suivi des canaux">
            <Row title="Compte de suivi" sub="Le compte Telegram de la modèle, nommé administrateur de chaque canal suivi (pas de bot à ajouter)">
              <span className="text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Compte de la modèle</span>
            </Row>
            <Row title="Canaux suivis" sub={s.channels.last ? `Synchronisés toutes les 3 min · dernière fois à ${new Date(s.channels.last).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "Synchronisés toutes les 3 min"}>
              <Link href="/tracking-canaux" className="flex items-center gap-1 text-[12.5px] font-semibold" style={{ color: s.channels.bad ? "#EF4444" : "var(--sg-hi)" }}>
                {s.channels.n} canal{s.channels.n > 1 ? "x" : ""}{s.channels.bad ? ` · ${s.channels.bad} en erreur` : ""}<ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
              </Link>
            </Row>
          </Section>

          <Section title="Alertes Telegram">
            <Row title="Activer les alertes" sub="Rien ne part tant que c’est éteint.">
              <button className="sq-switch" data-on={s.enabled} disabled={!!busy} onClick={() => save({ enabled: !s.enabled }, "toggle")} />
            </Row>
            <Row title="Vente via un lien" sub="Un fan venu par un lien de tracking achète un PPV.">
              <button className="sq-switch" data-on={s.onSale} disabled={!!busy} onClick={() => save({ onSale: !s.onSale }, "toggle")} />
            </Row>
            <Row title="Canal en panne" sub="Un canal ne se synchronise plus (compte retiré des admins, canal supprimé…). Une alerte par panne.">
              <button className="sq-switch" data-on={s.onError} disabled={!!busy} onClick={() => save({ onError: !s.onError }, "toggle")} />
            </Row>
            <Row title="Jeton du bot" sub={s.hasToken ? `Bot @${s.bot} enregistré. Stocké chiffré, jamais réaffiché.` : "Donné par @BotFather. Stocké chiffré, jamais réaffiché."}>
              <input className="sq-field" style={{ width: 260, height: 34 }} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={s.hasToken ? "•••••••• (laisser vide pour garder)" : "123456789:AAxxxxxxxxxx"} />
            </Row>
            <Row title="Identifiant de la conversation" sub="Le tien (envoie d’abord /start à ton bot), ou celui d’un groupe ou d’un canal.">
              <input className="sq-field" style={{ width: 260, height: 34 }} value={chat} onChange={(e) => setChat(e.target.value)} placeholder="ex. 123456789 ou -1001234567890" />
            </Row>
            <div className="flex items-center justify-end gap-2 px-4 py-3">
              {s.hasToken ? <button className="sq-btn" data-kind="ghost" disabled={!!busy} onClick={() => confirm("Oublier le jeton du bot ? Les alertes s’arrêtent.") && save({ clearToken: true }, "clear")}>Oublier le jeton</button> : null}
              <button className="sq-btn" data-kind="ghost" disabled={!!busy || !s.hasToken || !s.chat || !!dirty} onClick={test} title={dirty ? "Enregistre d’abord" : ""}>{busy === "test" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}Tester</button>
              <button className="sq-btn" disabled={!!busy || !dirty} onClick={() => save({ ...(token.trim() ? { token } : {}), chat })}>{busy === "save" ? <Loader2 className="size-4 animate-spin" /> : null}Enregistrer</button>
            </div>
          </Section>
          <p className="px-1 text-[12px]" style={{ color: "var(--sg-dim)" }}>Les alertes arrivent par ton propre bot : crée-le avec @BotFather, colle son jeton, et indique la conversation où elles doivent arriver.</p>

          <Section title="CRM">
            <Row title="Relier les fans au CRM" sub="La fiche de chaque fan montre d’où il vient (le premier lien qui l’a amené).">
              <div className="sq-segbar">
                <button className="sq-seg" data-on={s.linkFans} onClick={() => !s.linkFans && save({ linkFans: true }, "toggle")}>Automatique</button>
                <button className="sq-seg" data-on={!s.linkFans} onClick={() => s.linkFans && save({ linkFans: false }, "toggle")}>Coupé</button>
              </div>
            </Row>
          </Section>

          <Section title="Clés d’API">
            <Row title="Lire le tracking depuis un programme" sub="n8n, un script, Google Sheets… Une clé ne voit que les modèles choisies, et peut être en lecture seule.">
              {canApi ? (
                <Link href="/cles-api" className="sq-btn" data-kind="ghost"><KeyRound className="size-3.5" />Gérer les clés<ChevronRight className="size-3.5" /></Link>
              ) : <span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>Demande à un admin (droit API)</span>}
            </Row>
          </Section>
        </>
      ) : null}
      {err ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {msg ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-good)" }}>{msg}</p> : null}
      <p className="mt-6 flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}><Radar className="size-3.5" />Les liens et canaux se gèrent dans Tracking → Liens et Canaux.</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <p className="mb-2 px-1 text-[12.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>{title}</p>
      <div className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>{children}</div>
    </section>
  );
}
function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3.5 last:border-b-0" style={{ borderColor: "var(--sg-line)" }}>
      <div className="min-w-[220px] flex-1">
        <p className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{title}</p>
        <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p>
      </div>
      {children}
    </div>
  );
}
