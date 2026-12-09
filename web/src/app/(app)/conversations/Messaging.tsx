"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, Bell, Check, ChevronDown, Columns2, Lock, MessageCircle, Pin, Receipt, Search, SlidersHorizontal, UserRound, X } from "lucide-react";
import { useCreator, useModels } from "@/ui/model";
import { Thread } from "./Thread";
import { Payments } from "./Payments";
import { api, Avatar, ago, type Can, type Conv, type Model, waitLabel } from "./shared";

type ListData = { tiers?: { name: string; emoji: string; color: string; photo?: boolean }[]; counts: { all: number; unread: number; reply: number; assigned: number; archived?: number }; models: Model[]; convs: Conv[] };
const TABS: [string, string, keyof ListData["counts"] | null][] = [
  ["all", "Tous", null],
  ["unread", "Non lus", "unread"],
  ["reply", "À répondre", "reply"],
  ["assigned", "Assignés", "assigned"],
];
const ORDERS: [string, string][] = [["recent", "Récents"], ["old", "Anciens"], ["rank", "Par rang"]];
// Largeur de la liste, réglable à la souris comme chez Moby (gardée sur l'appareil).
const LIST_W = { min: 300, max: 560, def: 360 };

export function Messaging({ me, can, noModel = false }: { me: { id: number; name: string }; can: Can; noModel?: boolean }) {
  // La modèle vient de la barre du haut (comme Moby) ; le menu « Toutes ▾ » de l'inbox permet d'en choisir une autre.
  const { cur: barModel } = useModels();
  // Une créatrice (Fusionner) : par défaut une seule inbox pour tous ses comptes.
  const creator = useCreator();
  type Scope = { kind: "all" } | { kind: "creator" } | { kind: "model"; id: number | null };
  const creatorKey = creator?.ids.join(",") ?? "";
  const [scope, setScope] = useState<Scope>(creator ? { kind: "creator" } : { kind: "model", id: barModel });
  useEffect(() => { setScope(creatorKey ? { kind: "creator" } : { kind: "model", id: barModel }); }, [barModel, creatorKey]);
  const model = scope.kind === "model" ? scope.id : null;
  const accs = scope.kind === "creator" && creator ? creatorKey : "";
  const [archived, setArchived] = useState(false);
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [order, setOrder] = useState("recent");
  const [paid, setPaid] = useState(false);
  const [online, setOnline] = useState(false);
  const [menu, setMenu] = useState<"filters" | "models" | null>(null);
  const [pay, setPay] = useState(false);
  const [listW, setListWState] = useState(LIST_W.def);
  useEffect(() => { const w = Number(localStorage.getItem("mello.listW")); if (w >= LIST_W.min && w <= LIST_W.max) setListWState(w); }, []);
  const sectionRef = useRef<HTMLElement>(null);
  // Les menus se ferment d'un clic à côté ou avec Échap.
  useEffect(() => {
    if (!menu) return;
    const down = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest("[data-menu]")) setMenu(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [menu]);
  const [data, setData] = useState<ListData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cur, setCurState] = useState<{ acc: number; uid: string } | null>(null);
  // Multi Chat (comme Moby) : des onglets gardés en haut du fil, et une conversation ouverte à droite.
  type Tab = { acc: number; uid: string; name: string };
  const [kept, setKeptState] = useState<Tab[]>([]);
  const [side, setSide] = useState<Tab | null>(null);
  useEffect(() => { try { setKeptState(JSON.parse(localStorage.getItem("mello.keptTabs") || "[]")); } catch {} }, []);
  const setKept = (t: Tab[]) => { setKeptState(t); try { localStorage.setItem("mello.keptTabs", JSON.stringify(t)); } catch {} };
  const same = (a: { acc: number; uid: string } | null, b: { acc: number; uid: string } | null) => !!a && !!b && a.acc === b.acc && a.uid === b.uid;
  const setCur = (c: { acc: number; uid: string } | null) => { if (c && same(c, side)) setSide(null); setCurState(c); };
  const nameOf = (c: { acc: number; uid: string }) => data?.convs.find((x) => x.accountId === c.acc && x.userId === c.uid)?.name ?? kept.find((k) => same(k, c))?.name ?? side?.name ?? "Fan";

  // Lien direct vers une conversation (?c=compte:fan), par exemple depuis une alerte de Mots-clés.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("c")?.match(/^(\d+):(\d+)$/);
    if (c) setCur({ acc: Number(c[1]), uid: c[2] });
  }, []);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({
      tab: archived ? "archived" : tab, ...(model ? { acc: String(model) } : accs ? { accs } : {}), ...(q.trim() ? { q: q.trim() } : {}),
      ...(order !== "recent" ? { order } : {}), ...(paid ? { paid: "1" } : {}), ...(online ? { online: "1" } : {}),
    });
    try {
      setData(await api<ListData>("chat/list?" + qs));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [tab, model, accs, q, archived, order, paid, online]);
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  const models = data?.models ?? [];
  const allTodo = models.reduce((s, m) => s + m.todo, 0);
  const curModel = cur ? models.find((m) => m.id === cur.acc) : null;
  const nFilters = (order !== "recent" ? 1 : 0) + (paid ? 1 : 0) + (online ? 1 : 0);
  const scopeLabel = scope.kind === "all" ? "Toutes" : scope.kind === "creator" ? creator?.name ?? "Créatrice" : models.find((m) => m.id === scope.id)?.name ?? "Toutes";

  function drag(e: React.PointerEvent) {
    e.preventDefault();
    const x0 = e.clientX, w0 = sectionRef.current?.offsetWidth ?? listW;
    let w = w0;
    const move = (ev: PointerEvent) => { w = Math.min(LIST_W.max, Math.max(LIST_W.min, w0 + ev.clientX - x0)); setListWState(w); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); document.body.style.cursor = ""; try { localStorage.setItem("mello.listW", String(Math.round(w))); } catch {} };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div className="sg-chat relative flex h-full min-h-0">
      {/* La liste */}
      <section ref={sectionRef} className={`sg-col relative flex min-h-0 min-w-0 flex-1 shrink-0 flex-col md:w-[var(--list-w)] md:flex-none ${cur ? "hidden md:flex" : ""}`}
        style={{ "--list-w": listW + "px" } as React.CSSProperties}>
        <div className="px-3 pt-3.5">
          <div className="relative flex items-center gap-1.5">
            {archived ? <button className="sg-icon-btn" onClick={() => setArchived(false)} title="Retour"><ArrowLeft className="size-4" /></button> : null}
            <p className="truncate text-[16px] font-semibold" style={{ color: "var(--sg-hi)" }}>{archived ? "Archives" : "Conversations"}</p>
            {models.length > 1 ? (
              <button className="flex min-w-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium" style={{ background: "var(--sg-s2)", color: "var(--sg-text)" }}
                data-menu onClick={() => setMenu(menu === "models" ? null : "models")} title="Choisir la modèle">
                <span className="truncate">{scopeLabel}</span>
                {scope.kind === "all" && allTodo ? <b style={{ color: "var(--sg-acc-soft)" }}>{allTodo}</b> : null}
                <ChevronDown className="size-3 shrink-0" />
              </button>
            ) : null}
            <span className="flex-1" />
            {!archived ? <button className="sg-icon-btn" title="Paiements" onClick={() => setPay(true)}><Receipt className="size-4" /></button> : null}
            {!archived ? <button className="sg-icon-btn" title={`Voir les archives${data?.counts.archived ? ` (${data.counts.archived})` : ""}`} onClick={() => setArchived(true)}><Archive className="size-4" /></button> : null}
            {menu === "models" ? (
              <div data-menu className="sg-pop mv-pop absolute left-0 top-full z-30 mt-1.5 w-[230px] p-1.5">
                <MenuItem on={scope.kind === "all"} onClick={() => { setScope({ kind: "all" }); setMenu(null); }}>Toutes les modèles{allTodo ? <b className="ml-auto text-[11px]" style={{ color: "var(--sg-mute)" }}>{allTodo}</b> : null}</MenuItem>
                {creator ? <MenuItem on={scope.kind === "creator"} onClick={() => { setScope({ kind: "creator" }); setMenu(null); }}>{creator.name} <span style={{ color: "var(--sg-mute)" }}>· tous ses comptes</span></MenuItem> : null}
                <div className="my-1 h-px" style={{ background: "var(--sg-line)" }} />
                {models.map((m) => (
                  <MenuItem key={m.id} on={scope.kind === "model" && scope.id === m.id} onClick={() => { setScope({ kind: "model", id: m.id }); setMenu(null); }}>
                    <span className="truncate">{m.name}</span>{m.todo ? <b className="ml-auto text-[11px]" style={{ color: "var(--sg-mute)" }}>{m.todo}</b> : null}
                  </MenuItem>
                ))}
              </div>
            ) : null}
          </div>
          <div className="relative mt-2.5 flex gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2" style={{ color: "var(--sg-mute)" }} />
              <input className="sq-field" style={{ height: 34, paddingLeft: 32, fontSize: 13 }} placeholder="Rechercher un fan…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="sg-icon-btn relative shrink-0" style={{ width: 34, height: 34, ...(nFilters ? { color: "var(--sg-acc-soft)", background: "rgb(var(--sg-acc-rgb) / 0.12)" } : {}) }}
              data-menu title="Trier et filtrer" onClick={() => setMenu(menu === "filters" ? null : "filters")}>
              <SlidersHorizontal className="size-4" />
              {nFilters ? <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full text-[9.5px] font-bold text-white" style={{ background: "var(--sg-acc)" }}>{nFilters}</span> : null}
            </button>
            {menu === "filters" ? (
              <div data-menu className="sg-pop mv-pop absolute right-0 top-full z-30 mt-1.5 w-[290px] p-3">
                <div className="flex items-center">
                  <p className="flex-1 text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>Trier et filtrer</p>
                  {nFilters ? <button className="text-[11.5px]" style={{ color: "var(--sg-acc-soft)" }} onClick={() => { setOrder("recent"); setPaid(false); setOnline(false); }}>Réinitialiser</button> : null}
                  <button className="sg-icon-btn ml-1" style={{ width: 24, height: 24 }} onClick={() => setMenu(null)} title="Fermer"><X className="size-3.5" /></button>
                </div>
                <p className="sq-label mt-2.5">Ordre</p>
                <div className="sq-segbar flex">
                  {ORDERS.map(([k, l]) => <button key={k} className="sq-seg flex-1 justify-center whitespace-nowrap px-2" data-on={order === k} onClick={() => setOrder(k)}>{l}</button>)}
                </div>
                <p className="sq-label mt-3">Filtres</p>
                <Toggle on={paid} onClick={() => setPaid(!paid)} label="Payants uniquement" hint="Fans qui ont déjà dépensé des étoiles" />
                <Toggle on={online} onClick={() => setOnline(!online)} label="En ligne uniquement" hint="Quand Telegram montre leur présence" />
              </div>
            ) : null}
          </div>
          {!archived ? (
            <div className="sq-scroll mt-2.5 flex gap-1 overflow-x-auto">
              {TABS.map(([k, l, c]) => (
                <button key={k} onClick={() => setTab(k)} className="sq-chip shrink-0 flex-auto justify-center gap-1 whitespace-nowrap px-2 text-[12px]" data-on={tab === k}>
                  <span>{l}</span>
                  {c && data?.counts[c] ? <b>{data.counts[c] > 999 ? "999+" : data.counts[c]}</b> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="sq-scroll mt-2 min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
          {err ? <p className="px-3 py-4 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          {data && !data.convs.length ? (
            <div className="px-4 py-12 text-center">
              <span className="sq-ico mx-auto size-11"><MessageCircle className="size-5" /></span>
              <p className="mt-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>
                {models.length ? "Aucune conversation ici." : noModel ? "Aucune modèle ne t’est attribuée : demande à un admin (Gestion → Équipe)." : "Aucun compte connecté : branche un compte dans Gestion → Comptes."}
              </p>
            </div>
          ) : null}
          {data?.convs.map((c) => {
            const on = cur?.acc === c.accountId && cur.uid === c.userId;
            return (
              <button key={c.accountId + ":" + c.userId} onClick={() => setCur({ acc: c.accountId, uid: c.userId })} className="sq-conv w-full" data-on={on}>
                <span className="relative shrink-0">
                  {(() => {
                    // « Remplace la photo » (Listes → Paliers) : l'emoji du palier à la place de la photo.
                    const t = c.tier ? data?.tiers?.find((x) => x.name === c.tier) : null;
                    return t?.photo ? <span className="grid size-10 place-items-center rounded-full text-[19px]" style={{ background: t.color + "2e" }} title={t.name}>{t.emoji}</span> : <Avatar name={c.name} src={null} size={40} />;
                  })()}
                  {c.online ? <span className="mv-respire absolute -bottom-0.5 -right-0.5 size-3 rounded-full" style={{ background: "#30d158", boxShadow: "0 0 0 2px var(--sg-s1)" }} title="En ligne" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    {c.pinned ? <Pin className="size-3 shrink-0" style={{ color: "var(--sg-acc-soft)" }} /> : null}
                    <span className="min-w-0 flex-1 truncate text-[13.5px]" style={{ color: "var(--sg-hi)", fontWeight: c.unread || c.markedUnread ? 700 : 600 }}>{c.name}</span>
                    {!c.lastOut && c.waitingSince ? (
                      <span className="sq-wait" data-tone={waitTone(c.waitingSince)} title="Le fan attend une réponse depuis">{waitLabel(c.waitingSince)}</span>
                    ) : (
                      <span className="shrink-0 text-[11px]" style={{ color: "var(--sg-mute)" }}>{ago(c.lastAt)}</span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[12.5px]" style={{ color: c.unread ? "var(--sg-hi)" : "var(--sg-mute)" }}>
                      {c.lastOut ? "Vous : " : ""}{c.lastText || "…"}
                    </span>
                    {c.unread || c.markedUnread ? <span className="sq-badge grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px]">{c.unread || ""}</span> : null}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1">
                    {c.isNew ? <span className="sq-tag" style={{ color: "#fff", background: "var(--sg-acc)" }}>NOUVEAU</span> : null}
                    {c.alertWord ? <span className="sq-tag" style={{ color: "var(--sg-warn)", background: "rgb(var(--sg-warn-rgb) / 0.14)" }} title="Mot d’alerte écrit par le fan (Gestion → Mots-clés)"><Bell className="size-2.5" />{c.alertWord}</span> : null}
                    {c.spent ? <span className="sq-tag" style={{ color: "var(--sg-good)", background: "rgb(var(--sg-good-rgb) / 0.12)" }}>{c.tier ? c.tier + " · " : ""}{c.spent} ⭐</span> : null}
                    {!model ? <span className="sq-tag">{c.model}</span> : null}
                    {c.busy.length ? <span className="sq-tag" style={{ color: "var(--sg-warn)", background: "rgb(var(--sg-warn-rgb) / 0.14)" }} title={`${c.busy.join(", ")} est sur cette conversation`}><Lock className="size-2.5" />{c.busy[0]}</span>
                      : c.assignedName ? <span className="sq-tag" title={`Assigné à ${c.assignedName}`}><UserRound className="size-2.5" />{c.assignedName}</span> : null}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="group absolute -right-1.5 top-0 z-20 hidden h-full w-3 cursor-col-resize md:block" onPointerDown={drag} onDoubleClick={() => { setListWState(LIST_W.def); try { localStorage.removeItem("mello.listW"); } catch {} }}
          title="Glisser pour élargir · double-clic pour revenir à la taille normale">
          <span className="mx-auto block h-full w-px transition-colors group-hover:w-[2px]" style={{ background: "transparent" }} />
          <span className="absolute left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity group-hover:opacity-100" style={{ background: "var(--sg-acc)" }} />
        </div>
      </section>

      {/* Le fil */}
      {cur ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {kept.length ? <KeptBar kept={kept} cur={cur} onOpen={(t) => setCur(t)} onRemove={(t) => setKept(kept.filter((k) => !same(k, t)))} /> : null}
          <div className="flex min-h-0 flex-1">
            <Thread key={cur.acc + ":" + cur.uid} acc={cur.acc} uid={cur.uid} me={me} can={can} model={curModel ?? null} onBack={() => setCur(null)} onChange={load}
              kept={kept.some((k) => same(k, cur))}
              onKeep={() => setKept(kept.some((k) => same(k, cur)) ? kept.filter((k) => !same(k, cur)) : [...kept, { ...cur, name: nameOf(cur) }].slice(-8))}
              onSide={() => { setSide({ ...cur, name: nameOf(cur) }); setCurState(null); }} />
          </div>
        </div>
      ) : side ? (
        <section className="sg-col sg-thread hidden min-h-0 min-w-0 flex-1 flex-col md:flex">
          {kept.length ? <KeptBar kept={kept} cur={null} onOpen={(t) => setCur(t)} onRemove={(t) => setKept(kept.filter((k) => !same(k, t)))} /> : null}
          <div className="grid flex-1 place-items-center">
            <div className="sq-rise text-center">
              <span className="sq-ico mx-auto size-12"><Columns2 className="size-5" /></span>
              <p className="mt-3 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>{side.name} est ouverte à droite</p>
              <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Choisis la prochaine conversation dans la liste, elle s’ouvrira ici.</p>
              <button className="sq-btn mx-auto mt-4" data-kind="ghost" onClick={() => setCur(side)}>La ramener ici</button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="sg-col sg-thread hidden min-h-0 min-w-0 flex-1 flex-col items-center justify-center md:flex">
            <div className="sq-rise text-center">
              <span className="sq-ico mx-auto size-12"><MessageCircle className="size-5" /></span>
              <p className="mt-3 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>Sélectionnez une conversation</p>
              <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{data?.counts.reply ? `${data.counts.reply} fan${data.counts.reply > 1 ? "s" : ""} attendent une réponse.` : "Tout le monde a sa réponse."}</p>
              <p className="mt-3 flex items-center justify-center gap-2 text-[11.5px]" style={{ color: "var(--sg-mute)" }}><span className="mv-live" />Vos conversations restent synchronisées</p>
              {data?.counts.reply ? <button className="sq-btn mx-auto mt-4" onClick={() => setTab("reply")}>Voir qui attend</button> : null}
            </div>
          </section>
          {!side ? (
            <aside className="sg-col hidden w-[320px] shrink-0 flex-col items-center justify-center px-8 text-center lg:flex">
              <span className="sq-ico size-11"><UserRound className="size-5" /></span>
              <p className="mt-3 text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Aucun profil ouvert</p>
              <p className="mt-1 text-[12px]" style={{ color: "var(--sg-mute)" }}>Les informations du fan sélectionné apparaîtront ici.</p>
            </aside>
          ) : null}
        </>
      )}
      {side ? (
        <Thread key={"side:" + side.acc + ":" + side.uid} acc={side.acc} uid={side.uid} me={me} can={can} model={models.find((m) => m.id === side.acc) ?? null}
          onBack={() => setSide(null)} onChange={load} side onBring={() => setCur(side)} />
      ) : null}
      {pay ? <Payments acc={model} accs={accs} onClose={() => setPay(false)} onOpen={(c) => { setPay(false); setCur(c); }} /> : null}
    </div>
  );
}

function MenuItem({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-[var(--sg-s2)]" style={{ color: on ? "var(--sg-hi)" : "var(--sg-text)" }} onClick={onClick}>
      <Check className="size-3.5 shrink-0" style={{ opacity: on ? 1 : 0, color: "var(--sg-acc-soft)" }} />
      {children}
    </button>
  );
}

function Toggle({ on, onClick, label, hint }: { on: boolean; onClick: () => void; label: string; hint: string }) {
  return (
    <button className="mt-1 flex w-full items-center gap-2.5 rounded-[10px] px-1 py-1.5 text-left transition-colors hover:bg-[var(--sg-s2)]" onClick={onClick}>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px]" style={{ color: "var(--sg-hi)" }}>{label}</span>
        <span className="block text-[11px]" style={{ color: "var(--sg-mute)" }}>{hint}</span>
      </span>
      <span className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors" style={{ background: on ? "var(--sg-acc)" : "var(--sg-s3)" }}>
        <span className="absolute top-[2px] size-[14px] rounded-full bg-white transition-all" style={{ left: on ? 16 : 2 }} />
      </span>
    </button>
  );
}

function KeptBar({ kept, cur, onOpen, onRemove }: { kept: { acc: number; uid: string; name: string }[]; cur: { acc: number; uid: string } | null; onOpen: (t: { acc: number; uid: string; name: string }) => void; onRemove: (t: { acc: number; uid: string; name: string }) => void }) {
  return (
    <div className="sq-scroll flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-2" style={{ borderColor: "var(--sg-line)" }}>
      {kept.map((t) => {
        const on = !!cur && cur.acc === t.acc && cur.uid === t.uid;
        return (
          <span key={t.acc + ":" + t.uid} className="flex shrink-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-2 text-[12.5px]"
            style={on ? { background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-hi)" } : { background: "var(--sg-s2)", color: "var(--sg-mute)" }}>
            <button className="flex items-center gap-1.5" onClick={() => onOpen(t)}><Avatar name={t.name} src={null} size={20} />{t.name}</button>
            <button title="Retirer l’onglet" onClick={() => onRemove(t)} style={{ color: "var(--sg-dim)" }}><X className="size-3" /></button>
          </span>
        );
      })}
    </div>
  );
}

function waitTone(since: string) {
  const min = (Date.now() - new Date(since).getTime()) / 60000;
  return min < 5 ? "good" : min < 30 ? "warn" : "bad";
}
