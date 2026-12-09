"use client";

// Pièces communes des écrans Planification (étape 7).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, HelpCircle, Inbox, Loader2, type LucideIcon } from "lucide-react";
import { api } from "../conversations/shared";

export type Moment = { key: string; name: string; start: string; end: string; chance: number };
export type PlSettings = {
  auto: boolean; drawAt: string; moments: Moment[]; storyChance: number; autoDeleteDays: number; backAfterDays: number; welcomeGapSec: number; welcomeMaxDay: number;
};
export type PlModel = {
  id: number; name: string; first: string; username: string | null; status: string; on: boolean; paused: boolean; label: string; position: number;
  channels: number[]; allChannels: { id: number; title: string; username: string | null; members: number }[];
  contactLine: string; contactUsername: string; contactUrl: string;
  welcome: { dm?: boolean; text?: string; delayMin?: number; vaultId?: number | null; accept?: boolean };
  bank: { media: number; voice: number; round: number }; stories: number; tone: "good" | "warn" | "bad" | "off"; problems: string[];
};
export type PlMessage = {
  id: number; type: "simple" | "promo" | "poll" | "sequence"; text: string; moments: string[]; models: number[]; media: MediaKind; active: boolean;
  poll: { question: string; options: string[]; multiple: boolean } | null; steps: { text: string; media: MediaKind; pause: number }[] | null;
  created_by_name: string | null; created_at: string; sent: number;
};
export type MediaKind = "none" | "media" | "voice" | "round";
export const MEDIA: [MediaKind, string][] = [["none", "Sans média"], ["media", "Photo ou vidéo"], ["voice", "Vocal"], ["round", "Note vidéo"]];
export const TYPE_LABEL: Record<string, string> = { simple: "Simple", promo: "Promo", poll: "Sondage", sequence: "Séquence", story: "Story" };

export const pl = <T,>(path: string, body?: unknown) => api<T>("pl/" + path, body);

/** Charger une page de données du service ; reload() relit. */
export function usePl<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let on = true;
    pl<T>(path).then((d) => { if (on) { setData(d); setErr(null); } }).catch((e) => on && setErr((e as Error).message));
    return () => { on = false; };
  }, [path, n]);
  return { data, err, reload: useCallback(() => setN((x) => x + 1), []) };
}

/** Titre comme Moby : nom + icône (?) qui explique au survol, et une seule ligne de sous-titre. */
export function Head({ title, sub, info, children }: { title: string; sub: string; info?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-[240px] flex-1">
        <h1 className="sq-h1 flex items-center gap-2">{title}{info ? <Info text={info} /> : null}</h1>
        {sub ? <p className="mt-1.5 text-[13.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** L'icône (?) avec sa bulle d'explication au survol ou au focus. */
export function Info({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex" tabIndex={0}>
      <HelpCircle className="size-[18px] cursor-help transition-colors group-hover:text-[var(--sg-text)]" style={{ color: "var(--sg-dim)" }} />
      <span className="pointer-events-none absolute -left-3 top-[calc(100%+8px)] z-40 w-[320px] rounded-[10px] px-3.5 py-2.5 text-[12.5px] font-normal leading-relaxed tracking-normal opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus:opacity-100"
        style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line2)", color: "var(--sg-text)", boxShadow: "0 20px 50px -20px rgb(0 0 0 / 0.8)" }}>{text}</span>
    </span>
  );
}

/** Onglets à icônes, avec un compteur facultatif (comme les onglets de Moby). */
export function IconTabs<K extends string>({ tabs, value, onChange }: { tabs: { k: K; l: string; I?: LucideIcon; n?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="sq-segbar self-start">
      {tabs.map(({ k, l, I, n }) => (
        <button key={k} className="sq-seg inline-flex items-center gap-1.5" data-on={value === k} onClick={() => onChange(k)}>
          {I ? <I className="size-3.5" /> : null}{l}{n !== undefined ? <span className="text-[11px] tabular-nums" style={{ opacity: 0.6 }}>{n}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Page({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={`mx-auto flex w-full ${wide ? "max-w-[1300px]" : "max-w-[1000px]"} flex-col gap-5 px-4 py-6 md:px-8 md:py-8`}>{children}</div>;
}

export function Loading({ err }: { err: string | null }) {
  return err ? <Err text={err} /> : <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p>;
}
export function Err({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-neg)" }}><AlertCircle className="size-4 shrink-0" />{text}</p>;
}
/** État vide comme Moby : icône ronde, titre, phrase courte et bouton bleu. */
export function Empty({ title, text, icon: I = Inbox, action, children }: { title: string; text: string; icon?: LucideIcon; action?: { label: string; href?: string; onClick?: () => void }; children?: React.ReactNode }) {
  return (
    <section className="sg-card flex flex-col items-center gap-2 py-12 text-center">
      <span className="mb-1 grid size-11 place-items-center rounded-full" style={{ background: "rgb(var(--sg-acc-rgb) / 0.12)", color: "var(--sg-acc-soft)" }}><I className="size-5" /></span>
      <b className="text-[15px]" style={{ color: "var(--sg-hi)" }}>{title}</b>
      <p className="max-w-[400px] text-[13px]" style={{ color: "var(--sg-mute)" }}>{text}</p>
      {action ? (action.href
        ? <Link href={action.href} className="sq-btn mt-2">{action.label} <ArrowRight className="size-4" /></Link>
        : <button className="sq-btn mt-2" onClick={action.onClick}>{action.label} <ArrowRight className="size-4" /></button>) : null}
      {children}
    </section>
  );
}
export function PlLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="font-semibold" style={{ color: "var(--sg-acc)" }}>{children}</Link>;
}
export function Dot({ tone }: { tone: PlModel["tone"] }) {
  const c = tone === "good" ? "var(--sg-good)" : tone === "warn" ? "var(--sg-warn)" : tone === "bad" ? "var(--sg-neg)" : "var(--sg-dim)";
  return <i className="inline-block size-2 shrink-0 rounded-full" style={{ background: c }} />;
}

/** Choix multiple en pastilles (moments, modèles). Vide = tous. */
export function Chips<K extends string | number>({ all, items, value, onChange }: { all: string; items: [K, string][]; value: K[]; onChange: (v: K[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className="sq-chip" data-on={!value.length} onClick={() => onChange([])}>{all}</button>
      {items.map(([k, l]) => (
        <button type="button" key={String(k)} className="sq-chip" data-on={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}>{l}</button>
      ))}
    </div>
  );
}

/** Bouton d'action asynchrone avec erreur affichée à côté. */
export function useAct() {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (key: string, f: () => Promise<unknown>) => {
    setBusy(key); setErr(null);
    try { await f(); return true; } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(null); }
  };
  return { busy, err, setErr, run };
}

export const VARS = [["{NOM}", "Prénom"], ["{PSEUDO}", "Pseudo"], ["{CONTACT}", "Ligne contact"], ["{LIEN}", "Lien DM"]] as const;
export function VarBar({ onAdd }: { onAdd: (v: string) => void }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {VARS.map(([v, l]) => <button type="button" key={v} className="sq-tag" onClick={() => onAdd(v)} title={`Insère ${v}`}>+ {l}</button>)}
    </div>
  );
}
