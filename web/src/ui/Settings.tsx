"use client";

// Réglages perso (comme Moby) : Toi, Comptes, Apparence, Notifications. Tout est gardé dans ce navigateur,
// sauf l'identité (Discord). Les alertes arrivent par /api/notifs toutes les 20 s.
import { useEffect, useRef, useState } from "react";
import { Bell, Check, LogOut, Palette, User, Users, X } from "lucide-react";
import { roleLabel } from "@/lib/rights";
import { ModelAvatar, useModels } from "./model";
import { DA_COOKIE } from "./da";

export type Ambiance = "clair" | "graphite" | "nuit";
export const TINTS: [string, string, string][] = [
  ["bleu", "Bleu", "#3b82f6"], ["violet", "Violet", "#8b5cf6"], ["rose", "Rose", "#ec4899"], ["framboise", "Framboise", "#f43f5e"],
  ["orange", "Orange", "#f97316"], ["vert", "Vert", "#10b981"], ["lagon", "Lagon", "#06b6d4"], ["encre", "Encre", "#6366f1"],
];
export const ALERTS: [string, string, string][] = [
  ["sales", "Ventes", "Un fan vient d'acheter un contenu payant"],
  ["ppv", "PPV non ouverts", "Un média payant que tu as envoyé reste non acheté après 10 minutes"],
  ["keywords", "Mots-clés des fans", "Un fan écrit un mot d'alerte (« cam », « appel »…)"],
  ["admin", "Messages de l'admin", "Un responsable t'écrit dans la bulle de l'équipe"],
];
type Prefs = { ambiance: Ambiance; tint: string; notify: boolean; sound: boolean; off: string[] };
const DEFAULT: Prefs = { ambiance: "nuit", tint: "encre", notify: false, sound: false, off: [] };

export function readPrefs(): Prefs {
  try { return { ...DEFAULT, ...(JSON.parse(localStorage.getItem("mello.prefs") || "{}") as Partial<Prefs>) }; } catch { return DEFAULT; }
}
function savePrefs(p: Prefs) {
  try { localStorage.setItem("mello.prefs", JSON.stringify(p)); } catch {}
  applyLook(p);
}
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ");
const shade = (h: string, k: number) => "#" + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)))).map((n) => n.toString(16).padStart(2, "0")).join("");
/** Ambiance et teinte : posées sur .sg, lues par moby.css. */
export function applyLook(p: Prefs) {
  const el = document.querySelector<HTMLElement>(".sg");
  if (!el || el.getAttribute("data-da") !== "moby") return;
  el.setAttribute("data-amb", p.ambiance);
  const t = TINTS.find((x) => x[0] === p.tint)?.[2] || "#6366f1";
  el.style.setProperty("--sg-acc", t);
  el.style.setProperty("--sg-acc-rgb", hexRgb(t));
  el.style.setProperty("--sg-acc-hover", shade(t, 0.85));
  el.style.setProperty("--sg-me", shade(t, 0.9));
  el.style.setProperty("--color-primary", t);
  el.style.setProperty("--sg-acc-soft", shade(t, 1.25));
  el.style.setProperty("--sg-grad", `linear-gradient(135deg, ${shade(t, 1.25)}, ${shade(t, 0.85)})`);
}

type Me = { name: string; avatar: string | null; role: string };

export function SettingsModal({ me, onClose, onLogout }: { me: Me; onClose: () => void; onLogout: () => void }) {
  const [tab, setTab] = useState<"toi" | "comptes" | "apparence" | "notifs">("toi");
  const [p, setP] = useState<Prefs>(DEFAULT);
  useEffect(() => setP(readPrefs()), []);
  const set = (patch: Partial<Prefs>) => { const n = { ...p, ...patch }; setP(n); savePrefs(n); };
  const { models } = useModels();
  const TABS = [["toi", "Toi", User, "Identité"], ["comptes", "Comptes", Users, "Tes modèles"], ["apparence", "Apparence", Palette, "Thème et couleur"], ["notifs", "Notifications", Bell, "Sons et alertes"]] as const;
  const cur = TABS.find((t) => t[0] === tab)!;
  const CurIcon = cur[2];
  const perm = typeof Notification !== "undefined" ? Notification.permission : "denied";
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4" style={{ background: "rgb(0 0 0 / 0.7)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sg-settings flex max-h-[86vh] w-full max-w-[620px] flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: "var(--sg-line)" }}>
          <span className="grid size-8 place-items-center rounded-full" style={{ background: "var(--sg-s3)" }}><CurIcon className="size-4" /></span>
          <span className="flex-1 leading-tight"><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{cur[1]}</b><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{cur[3]}</span></span>
          <button className="sg-icon-btn" onClick={onClose} title="Fermer"><X className="size-4" /></button>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-[160px] shrink-0 flex-col gap-1 border-r p-3" style={{ borderColor: "var(--sg-line)" }}>
            <b className="mb-2 px-2 text-[15px]" style={{ color: "var(--sg-hi)" }}>Réglages</b>
            {TABS.map(([k, l, I]) => (
              <button key={k} className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px] font-medium" style={tab === k ? { background: "var(--sg-acc)", color: "#fff" } : { color: "var(--sg-text)" }} onClick={() => setTab(k)}>
                <I className="size-4" />{l}{k === "comptes" ? <span className="ml-auto text-[11px] opacity-70">{models.length}</span> : null}
              </button>
            ))}
          </div>
          <div className="sq-scroll min-h-0 flex-1 overflow-y-auto p-4">
            {tab === "toi" ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line2)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {me.avatar ? <img src={me.avatar} alt="" className="size-12 rounded-full" /> : <span className="grid size-12 place-items-center rounded-full text-[18px] font-bold" style={{ background: "var(--sg-acc)", color: "#fff" }}>{me.name.slice(0, 1)}</span>}
                  <span><b className="block text-[15px]" style={{ color: "var(--sg-hi)" }}>{me.name}</b><span className="sq-tag mt-1">{roleLabel(me.role)}</span></span>
                </div>
                <div>
                  <p className="sq-label">Connexion</p>
                  <p className="rounded-[12px] p-3 text-[13px]" style={{ border: "1px solid var(--sg-line2)", color: "var(--sg-text)" }}>Par Discord. Ton nom, ta photo et ton rôle viennent du serveur Discord de l’agence ; pas de mot de passe dans Mello.</p>
                </div>
              </div>
            ) : null}
            {tab === "comptes" ? (
              <div className="flex flex-col gap-2">
                <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Les modèles auxquelles tu as accès.</p>
                {models.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 rounded-[12px] p-2.5" style={{ border: "1px solid var(--sg-line)" }}>
                    <ModelAvatar m={m} size={30} /><b className="flex-1 text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                    <span className="sq-wait" data-tone={m.online ? "good" : "bad"}>{m.online ? "Connectée" : "Déconnectée"}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {tab === "apparence" ? (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="sq-label">Ambiance</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([["clair", "Clair", "#f4f4f6", "#fff"], ["graphite", "Graphite", "#17181c", "#24252b"], ["nuit", "Nuit", "#000", "#121214"]] as const).map(([k, l, bg, card]) => (
                      <button key={k} className="rounded-[12px] p-2 text-left" style={{ border: `1.5px solid ${p.ambiance === k ? "var(--sg-acc)" : "var(--sg-line2)"}` }} onClick={() => set({ ambiance: k })}>
                        <span className="block h-[54px] rounded-[8px] p-2" style={{ background: bg }}>
                          <span className="block h-2 w-8 rounded" style={{ background: "var(--sg-acc)" }} />
                          <span className="mt-1.5 block h-5 rounded" style={{ background: card }} />
                        </span>
                        <span className="mt-1.5 flex items-center text-[12.5px]" style={{ color: "var(--sg-text)" }}>{l}{p.ambiance === k ? <Check className="ml-auto size-3.5" style={{ color: "var(--sg-acc)" }} /> : null}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Le fond de toute l’interface. Nuit est un noir pur, pensé pour les écrans OLED.</p>
                </div>
                <div>
                  <p className="sq-label">Teinte</p>
                  <div className="flex flex-wrap gap-2">
                    {TINTS.map(([k, l, c]) => (
                      <button key={k} title={l} className="grid size-7 place-items-center rounded-full" style={{ background: c, boxShadow: p.tint === k ? `0 0 0 2px var(--sg-bg), 0 0 0 4px ${c}` : undefined }} onClick={() => set({ tint: k })}>
                        {p.tint === k ? <Check className="size-4 text-white" /> : null}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px]" style={{ color: "var(--sg-mute)" }}>Teinte actuelle : <b style={{ color: "var(--sg-hi)" }}>{TINTS.find((t) => t[0] === p.tint)?.[1]}</b></p>
                  <div className="mt-2 rounded-[12px] p-3" style={{ border: "1px solid var(--sg-line)" }}>
                    <span className="inline-block rounded-[14px] px-3 py-1.5 text-[12.5px]" style={{ background: "var(--sg-s3)", color: "var(--sg-text)" }}>Tu m’envoies la suite ?</span>
                    <div className="mt-2 flex justify-end"><span className="inline-block rounded-[14px] px-3 py-1.5 text-[12.5px] text-white" style={{ background: "var(--sg-acc)" }}>Oui, regarde ça 😏</span></div>
                    <div className="mt-2 flex items-center justify-end gap-2"><span className="h-1 w-16 rounded" style={{ background: "var(--sg-acc)" }} /><span className="rounded-[8px] px-2.5 py-1 text-[11.5px] text-white" style={{ background: "var(--sg-acc)" }}>Envoyer</span></div>
                  </div>
                  <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Boutons, bulles, éléments actifs et barres de défilement.</p>
                </div>
                <div>
                  <p className="sq-label">Habillage d’essai</p>
                  <button className="sq-btn" data-kind="ghost" onClick={() => { document.cookie = `${DA_COOKIE}=signal; path=/; max-age=31536000; samesite=lax`; location.reload(); }}>Passer à l’habillage « Signal » (A/B)</button>
                </div>
              </div>
            ) : null}
            {tab === "notifs" ? (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="sq-label">Sur cet appareil</p>
                  <div className="rounded-[12px] p-3" style={{ border: "1px solid var(--sg-line2)" }}>
                    <div className="flex items-center gap-3">
                      <span className="flex-1"><b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>Notifications sur cet appareil</b><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{perm === "denied" ? "Bloquées par le navigateur" : p.notify ? "Actives sur ce navigateur" : "Coupées"}</span></span>
                      <button className="sq-switch" data-on={p.notify && perm === "granted"} onClick={async () => {
                        if (!p.notify && typeof Notification !== "undefined" && Notification.permission !== "granted") await Notification.requestPermission();
                        set({ notify: !p.notify });
                      }} />
                    </div>
                    <button className="mt-2 text-[12.5px] font-semibold" style={{ color: "var(--sg-acc)" }} onClick={() => notify({ kind: "test", title: "Mello", body: "Notification d’essai : tout marche." }, { ...p, notify: true })}>Envoyer une notification d’essai</button>
                  </div>
                  <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Une alerte coupée ci-dessous ne sonne pas non plus.</p>
                </div>
                <div>
                  <p className="sq-label">Son</p>
                  <div className="flex items-center gap-3 rounded-[12px] p-3" style={{ border: "1px solid var(--sg-line2)" }}>
                    <span className="flex-1"><b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>Son des notifications</b><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{p.sound ? "Un petit son à chaque alerte" : "Silencieux"}</span></span>
                    <button className="sq-switch" data-on={p.sound} onClick={() => set({ sound: !p.sound })} />
                  </div>
                </div>
                <div>
                  <p className="sq-label">Alertes affichées</p>
                  <div className="flex flex-col rounded-[12px]" style={{ border: "1px solid var(--sg-line2)" }}>
                    {ALERTS.map(([k, l, d]) => (
                      <div key={k} className="flex items-center gap-3 border-t p-3 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
                        <span className="flex-1"><b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>{l}</b><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{d}</span></span>
                        <button className="sq-switch" data-on={!p.off.includes(k)} onClick={() => set({ off: p.off.includes(k) ? p.off.filter((x) => x !== k) : [...p.off, k] })} />
                      </div>
                    ))}
                  </div>
                  <button className="mt-2 text-[12.5px] font-semibold" style={{ color: "var(--sg-acc)" }} onClick={() => set({ off: [] })}>Tout réactiver</button>
                  <p className="mt-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Pour toi, sur toutes les modèles. Personne d’autre dans l’équipe n’est affecté.</p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="border-t p-3" style={{ borderColor: "var(--sg-line)" }}>
          <button className="flex h-10 w-full items-center justify-center gap-2 rounded-[10px] text-[13px] font-semibold" style={{ border: "1px solid rgb(248 113 113 / 0.4)", color: "var(--sg-neg)", background: "rgb(248 113 113 / 0.08)" }} onClick={onLogout}><LogOut className="size-4" /> Déconnexion</button>
        </div>
      </div>
    </div>
  );
}

type Item = { kind: string; title: string; body: string; href?: string };
function beep() {
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.12);
  } catch {}
}
function notify(it: Item, p: Prefs) {
  if (p.off.includes(it.kind)) return;
  if (p.sound) beep();
  if (p.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
    const n = new Notification(it.title, { body: it.body, icon: "/icon.svg", tag: it.kind + it.body.slice(0, 20) });
    if (it.href) n.onclick = () => { window.focus(); location.href = it.href!; };
  }
  window.dispatchEvent(new CustomEvent("mello-toast", { detail: it }));
}

/** Demande les alertes toutes les 20 s et les affiche (navigateur, son, petite carte en bas à droite). */
export function Notifier() {
  const since = useRef(Date.now());
  const [toasts, setToasts] = useState<(Item & { id: number })[]>([]);
  useEffect(() => {
    applyLook(readPrefs());
    const t = setInterval(async () => {
      if (document.hidden && !readPrefs().notify) return;
      const r = await fetch(`/api/notifs?since=${since.current}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (!r?.items) return;
      since.current = r.now;
      const p = readPrefs();
      for (const it of r.items as Item[]) notify(it, p);
    }, 20_000);
    const onToast = (e: Event) => {
      const it = (e as CustomEvent<Item>).detail;
      const id = Date.now() + Math.random();
      setToasts((x) => [...x.slice(-3), { ...it, id }]);
      setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 6000);
    };
    window.addEventListener("mello-toast", onToast);
    return () => { clearInterval(t); window.removeEventListener("mello-toast", onToast); };
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-[70] flex w-[300px] flex-col gap-2">
      {toasts.map((t) => (
        <a key={t.id} href={t.href || undefined} className="sg-pop pointer-events-auto block p-3">
          <b className="block text-[13px]" style={{ color: "var(--sg-hi)" }}>{t.title}</b>
          <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{t.body}</span>
        </a>
      ))}
    </div>
  );
}
