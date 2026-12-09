"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines, BarChart3, Briefcase, CalendarClock, CalendarDays, ChevronsLeft, ChevronsRight, Clock, Coins, FileText, Gauge, Image as ImageIcon, KeyRound, Link2,
  LogOut, Megaphone, MessageSquare, MessagesSquare, Minus, PhoneCall, Plus, Radar, Send, Settings, ShieldAlert, Sparkles, Users, UserRound, Building2,
  LayoutGrid, Lock, BookUser, Hand, Tv, Gem, SlidersHorizontal, Wallet, type LucideIcon,
} from "lucide-react";
import { GROUPS, SCREENS, type GroupKey } from "@/lib/screens";
import { MelloLogo, PaperPlane, IconBox } from "./brand";
import type { Da } from "./da";
import { ModelProvider, TopBar, type BarModel } from "./model";
import { Notifier, SettingsModal } from "./Settings";
import { TeamChat } from "./TeamChat";

type Me = { name: string; avatar: string | null; role: string; rights: string[] };
const lucide = (I: LucideIcon) => () => <I size={16} strokeWidth={2} />;
const ICON: Record<Exclude<GroupKey, "top">, () => React.ReactNode> = {
  chat: () => <PaperPlane size={16} />,
  stats: lucide(BarChart3),
  manage: lucide(Briefcase),
  tracking: lucide(Radar),
  plan: lucide(CalendarClock),
};
// L'icône de chaque écran dans le menu (Moby en met une devant chaque ligne).
const SUB: Record<string, LucideIcon> = {
  scripts: FileText, medias: Lock, "audio-ia": AudioLines, listes: Sparkles, "envoi-groupe": Send, "appels-auto": PhoneCall, "messages-envoyes": LayoutGrid,
  revenus: BarChart3, presence: Clock, ventes: Coins, wallet: Wallet,
  comptes: Gem, equipe: Users, agence: Building2, "cles-api": KeyRound, "mots-cles": ShieldAlert,
  tracking: Gauge, "tracking-modeles": UserRound, "tracking-liens": Link2, "tracking-canaux": Tv, "tracking-valeur": Coins, "tracking-reglages": SlidersHorizontal,
  planning: CalendarDays, "planning-modeles": BookUser, "planning-messages": MessageSquare, stories: ImageIcon, bienvenue: Hand, "echanges-pub": Megaphone, "planning-reglages": SlidersHorizontal,
};
const keep = (k: string, v: string) => {
  try { localStorage.setItem("mello." + k, v); } catch {}
};

/** Le cadre de Mello, comme Moby : barre des modèles en haut, menu flottant à gauche, bulle de l'équipe, réglages perso. */
export function Shell({ me, da, models, model, children }: { me: Me; da: Da; models: BarModel[]; model: number | null; children: React.ReactNode }) {
  void da;
  const path = usePathname() || "/";
  const cur = path.split("/")[1] || "home";
  const chat = cur === "conversations";
  const [mini, setMini] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState(false);
  const [hello, setHello] = useState(false);
  useEffect(() => {
    try {
      setMini(localStorage.getItem("mello.mini") === "1");
      const g = localStorage.getItem("mello.closed2");
      if (g) setClosed(JSON.parse(g) as string[]);
      if (!sessionStorage.getItem("mello.hello")) { sessionStorage.setItem("mello.hello", "1"); setHello(true); }
    } catch {}
  }, []);
  useEffect(() => {
    if (!hello) return;
    const t = setTimeout(() => setHello(false), 1600);
    const k = () => setHello(false);
    window.addEventListener("keydown", k);
    return () => { clearTimeout(t); window.removeEventListener("keydown", k); };
  }, [hello]);
  useEffect(() => setDrawer(false), [path]);
  const curGroup = SCREENS.find((s) => s.key === cur)?.group;
  const visible = SCREENS.filter((s) => me.rights.includes(s.right));
  const toggle = (k: string, open?: boolean) =>
    setClosed((g) => {
      const next = (open ?? g.includes(k)) ? g.filter((x) => x !== k) : [...g, k];
      keep("closed2", JSON.stringify(next));
      return next;
    });
  const setMiniNow = (v: boolean) => (setMini(v), keep("mini", v ? "1" : "0"));
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    location.href = "/connexion";
  };

  const side = (m: boolean, inDrawer = false) => {
    const top = (key: string, href: string, label: string, Icon: LucideIcon) => (
      <Link key={key} href={href} data-on={cur === key} title={m ? label : undefined} className="sg-top">
        <span className="sg-top-ico"><Icon className="size-[17px]" strokeWidth={1.9} /></span>
        {m ? null : <span className="min-w-0 flex-1 truncate">{label}</span>}
      </Link>
    );
    return (
      <aside className="sg-side" data-mini={m}>
        <div className="sg-brand">
          <Link href="/" title="Dashboard" className="flex min-w-0 items-center gap-2.5"><MelloLogo size={26} />{m ? null : <span className="sg-word">Mello</span>}</Link>
          {m ? null : (
            <button onClick={() => (inDrawer ? setDrawer(false) : setMiniNow(true))} title="Réduire le menu" aria-label="Réduire le menu" className="sg-icon-btn ml-auto"><ChevronsLeft className="size-4" /></button>
          )}
        </div>
        {m ? null : <div className="mv-horizon" />}
        <nav className="sg-nav" aria-label="Menu" data-beam={!m}>
          {m ? null : <Beam deps={`${path}|${closed.join(",")}`} />}
          {m && !inDrawer ? <button onClick={() => setMiniNow(false)} title="Déplier le menu" aria-label="Déplier le menu" className="sg-icon-btn mx-auto mb-1"><ChevronsRight className="size-4" /></button> : null}
          {top("home", "/", "Dashboard", Gauge)}
          {me.rights.includes("chat.view") ? top("conversations", "/conversations", "Conversations", MessagesSquare) : null}
          {GROUPS.map((g) => {
            const items = visible.filter((s) => s.group === g.key);
            if (!items.length) return null;
            const open = !closed.includes(g.key);
            const icon = <IconBox size={28} tone={g.tone} g={g.key} on={m && curGroup === g.key}>{ICON[g.key]()}</IconBox>;
            if (m) return <button key={g.key} title={g.label} aria-label={g.label} onClick={() => (setMiniNow(false), toggle(g.key, true))} className="sg-group">{icon}</button>;
            return (
              <div key={g.key}>
                <button className="sg-group" onClick={() => toggle(g.key)} aria-expanded={open}>
                  {icon}<span className="sg-group-label">{g.label}</span>
                  <span className="sg-pm">{open ? <Minus className="size-3" /> : <Plus className="size-3" />}</span>
                </button>
                <div className="sg-subs" data-open={open}>
                  <div style={{ ["--sg-h" as string]: `${items.length * 31}px` }}>
                    {items.map((s) => {
                      const I = SUB[s.key] || FileText;
                      return (
                        <Link key={s.key} href={`/${s.key}`} data-on={cur === s.key} tabIndex={open ? undefined : -1} className="sg-sub">
                          <I className="sg-sub-ico size-[15px] shrink-0" strokeWidth={1.8} />
                          <span className="min-w-0 truncate">{s.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>
        <div className="sg-foot">
          <button type="button" className="sg-gear" onClick={() => setSettings(true)} title="Réglages">
            <Settings className="sg-cog" strokeWidth={1.8} />
            {m ? null : <span className="min-w-0 flex-1 truncate text-left text-[13.5px]">Réglages</span>}
          </button>
          {m ? null : <button type="button" onClick={logout} title="Déconnexion" aria-label="Déconnexion" className="sg-icon-btn"><LogOut className="size-4" /></button>}
        </div>
      </aside>
    );
  };

  return (
    <ModelProvider models={models} initial={model}>
      <TopBar onMenu={chat ? () => setDrawer(true) : undefined} />
      <div className="relative flex min-h-0 flex-1">
        {chat ? null : <div className="sg-side-wrap relative z-20 hidden shrink-0 md:block">{side(mini)}</div>}
        {drawer ? (
          <div className="fixed inset-0 z-50 flex">
            <div className="h-full p-2">{side(false, true)}</div>
            <button aria-label="Fermer le menu" className="flex-1 bg-black/60" onClick={() => setDrawer(false)} />
          </div>
        ) : null}
        <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
          {chat ? null : (
            <div className="flex h-12 shrink-0 items-center gap-3 border-b px-3 md:hidden" style={{ borderColor: "var(--color-line)" }}>
              <button onClick={() => setDrawer(true)} aria-label="Ouvrir le menu" className="sg-icon-btn"><MessagesSquare className="size-5" /></button>
              <span className="flex items-center gap-2 text-[16px] font-bold"><MelloLogo size={22} /><span className="sg-word">Mello</span></span>
            </div>
          )}
          <main className="sq-scroll min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto"><div key={cur} className="mv-page h-full">{children}</div></main>
        </div>
      </div>
      <TeamChat />
      <Notifier />
      {settings ? <SettingsModal me={me} onClose={() => setSettings(false)} onLogout={logout} /> : null}
      {hello ? (
        <div className="sg-hello" onClick={() => setHello(false)}>
          <MelloLogo size={54} />
          <h1>Bonjour, <span>{me.name.split(/[ _-]/)[0]}</span>.</h1>
          <p>Ton inbox se prépare.</p>
          <div className="flex gap-2">{["Conversations", "Équipe", "Ventes"].map((x) => <span key={x} className="sg-hello-chip">✓ {x}</span>)}</div>
          <i className="sg-hello-bar" />
          <small>Appuie sur une touche pour passer</small>
        </div>
      ) : null}
    </ModelProvider>
  );
}

/** Le faisceau de Moby : un fil fin tout le long du menu, et un trait lumineux qui glisse jusqu'à l'entrée de la page ouverte. */
function Beam({ deps }: { deps: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const fil = ref.current;
    const nav = fil?.parentElement;
    if (!nav) return;
    const place = () => {
      const el = nav.querySelector<HTMLElement>('[data-on="true"]');
      if (!el || el.offsetHeight < 10) return setPos(null);
      const r = el.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      setPos({ top: r.top - n.top + nav.scrollTop, h: r.height });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    nav.addEventListener("transitionend", place);
    return () => { ro.disconnect(); nav.removeEventListener("transitionend", place); };
  }, [deps]);
  return (
    <>
      <span ref={ref} className="mv-fil" aria-hidden />
      <span className="mv-lueur" aria-hidden style={{ top: pos?.top ?? 0, height: pos?.h ?? 0, opacity: pos ? 1 : 0 }} />
      <span className="mv-trait" aria-hidden style={{ top: (pos?.top ?? 0) + 8, height: Math.max(0, (pos?.h ?? 16) - 16), opacity: pos ? 1 : 0 }} />
    </>
  );
}
