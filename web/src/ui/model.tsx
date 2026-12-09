"use client";

// La modèle choisie dans la barre du haut (comme Moby) : elle sert aux écrans Scripts, Médias, Audio IA,
// Envoi groupé, Appels auto. Gardée dans le navigateur (localStorage) et dans un cookie pour les pages serveur.
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Check, EyeOff, Maximize2, Menu as MenuIcon, Minimize2 } from "lucide-react";

export type BarModel = { id: number; name: string; has_avatar: boolean; online: boolean; creator_id?: number | null; creator?: string | null };
type Ctx = { models: BarModel[]; cur: number | null; setCur: (id: number) => void; hidden: number[]; setHidden: (ids: number[]) => void };
const ModelCtx = createContext<Ctx>({ models: [], cur: null, setCur: () => {}, hidden: [], setHidden: () => {} });
import { MODEL_COOKIE } from "./da";

export function ModelProvider({ models, initial, children }: { models: BarModel[]; initial: number | null; children: React.ReactNode }) {
  const [cur, setCurState] = useState<number | null>(initial && models.some((m) => m.id === initial) ? initial : models[0]?.id ?? null);
  const [hidden, setHiddenState] = useState<number[]>([]);
  useEffect(() => {
    try {
      const h = localStorage.getItem("mello.hiddenModels");
      if (h) setHiddenState(JSON.parse(h) as number[]);
    } catch {}
  }, []);
  const setCur = (id: number) => {
    setCurState(id);
    document.cookie = `${MODEL_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  };
  const setHidden = (ids: number[]) => {
    setHiddenState(ids);
    try { localStorage.setItem("mello.hiddenModels", JSON.stringify(ids)); } catch {}
  };
  const v = useMemo(() => ({ models, cur, setCur, hidden, setHidden }), [models, cur, hidden]);
  return <ModelCtx.Provider value={v}>{children}</ModelCtx.Provider>;
}

/** La modèle de la barre du haut, limitée à celles que l'écran connaît. */
export function useCurModel<T extends { id: number }>(list: T[]): [number | null, (id: number) => void] {
  const { cur, setCur } = useContext(ModelCtx);
  const ok = list.some((m) => m.id === cur) ? cur : list[0]?.id ?? null;
  return [ok, setCur];
}
export const useModels = () => useContext(ModelCtx);
/** La créatrice (Fusionner) de la modèle choisie : son nom et tous ses comptes, ou null si le compte est seul. */
export function useCreator(): { name: string; ids: number[] } | null {
  const { models, cur } = useContext(ModelCtx);
  const m = models.find((x) => x.id === cur);
  if (!m?.creator_id) return null;
  const ids = models.filter((x) => x.creator_id === m.creator_id).map((x) => x.id);
  return ids.length > 1 ? { name: m.creator || m.name, ids } : null;
}

export const avatarOf = (id: number) => `/api/tg-file/avatar/${id}`;
export function ModelAvatar({ m, size = 22 }: { m: { id: number; name: string; has_avatar: boolean }; size?: number }) {
  return m.has_avatar
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={avatarOf(m.id)} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-full text-[10px] font-bold" style={{ width: size, height: size, background: "var(--sg-s3)", color: "var(--sg-hi)" }}>{m.name.slice(0, 1).toUpperCase()}</span>;
}

/** La barre du haut : onglets des modèles, choix des modèles affichées, plein écran, Discord. */
export function TopBar({ onMenu }: { onMenu?: () => void }) {
  const { models, cur, setCur, hidden, setHidden } = useModels();
  const [pick, setPick] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const shown = models.filter((m) => !hidden.includes(m.id));
  const groups: BarModel[][] = [];
  for (const m of shown) {
    const g = m.creator_id ? groups.find((x) => x[0].creator_id === m.creator_id) : null;
    if (g) g.push(m); else groups.push([m]);
  }
  return (
    <div className="sg-bar">
      {onMenu ? <button className="sg-bar-menu" onClick={onMenu} title="Afficher le menu"><MenuIcon className="size-4" /> Menu</button> : null}
      <div className="sq-noscroll flex min-w-0 items-center gap-1 overflow-x-auto">
        {groups.map((g) => {
          if (g.length === 1 || !g[0].creator_id) {
            const m = g[0];
            return (
              <button key={m.id} className="sg-bar-tab" data-on={m.id === cur} title={m.name} onClick={() => setCur(m.id)}>
                <span className="relative"><ModelAvatar m={m} size={20} />{m.online ? <i className="sg-bar-dot" /> : null}</span>
                <span className="truncate">{m.name}</span>
              </button>
            );
          }
          // Une créatrice (Fusionner) : un seul onglet ; ses comptes s'affichent à côté quand elle est choisie.
          const on = g.some((m) => m.id === cur);
          return (
            <span key={"c" + g[0].creator_id} className="flex shrink-0 items-center gap-0.5 rounded-full" style={on ? { background: "rgb(var(--sg-acc-rgb) / 0.1)" } : undefined}>
              <button className="sg-bar-tab" data-on={on} title={`${g[0].creator} : ${g.map((m) => m.name).join(", ")}`} onClick={() => !on && setCur(g[0].id)}>
                <span className="relative flex">
                  <ModelAvatar m={g[0]} size={20} />
                  <span className="-ml-2 rounded-full" style={{ boxShadow: "0 0 0 2px var(--sg-bg)" }}><ModelAvatar m={g[1]} size={20} /></span>
                  {g.some((m) => m.online) ? <i className="sg-bar-dot" /> : null}
                </span>
                <span className="truncate">{g[0].creator}</span>
              </button>
              {on ? g.map((m) => (
                <button key={m.id} className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium" title={`Compte ${m.name}`} onClick={() => setCur(m.id)}
                  style={m.id === cur ? { background: "var(--sg-acc)", color: "#fff" } : { color: "var(--sg-mute)" }}>{m.name}</button>
              )) : null}
            </span>
          );
        })}
      </div>
      <div className="relative">
        <button className="sg-icon-btn" title="Choisir les modèles affichées dans la barre" onClick={() => setPick((v) => !v)}><EyeOff className="size-4" /></button>
        {pick ? (
          <div className="sg-pop absolute left-0 top-9 z-50 w-[240px] p-1.5" onMouseLeave={() => setPick(false)}>
            <p className="px-2 py-1.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Modèles affichées dans la barre</p>
            {models.map((m) => {
              const on = !hidden.includes(m.id);
              return (
                <button key={m.id} className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] hover:bg-[var(--sg-s3)]"
                  onClick={() => setHidden(on ? [...hidden, m.id] : hidden.filter((x) => x !== m.id))}>
                  <ModelAvatar m={m} size={20} /><span className="flex-1 truncate">{m.name}</span>{on ? <Check className="size-4" style={{ color: "var(--sg-acc)" }} /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      <div className="ml-auto flex items-center gap-1">
        <a className="sg-icon-btn" href="https://discord.com/app" target="_blank" rel="noreferrer" title="Discord">
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8.5 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm7 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" /></svg>
        </a>
        <button className="sg-icon-btn" title="Plein écran" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
          {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </div>
    </div>
  );
}
