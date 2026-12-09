"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeDollarSign, ChevronRight, FileText, Gift, Globe, Link2, Loader2, Lock, Megaphone, MessageCircleHeart, MoreHorizontal, Phone, Plus, Search,
  ShieldAlert, Sparkles, Star, Users, Wallet,
} from "lucide-react";
import { Eye, EyeOff, Globe as GlobeIco, Pencil, Power, QrCode, RefreshCw, Trash2 } from "lucide-react";
import { useModels } from "@/ui/model";
import { AddModal } from "./AddModal";
import { FusionModal } from "./Fusion";
import { OcModal, OcScriptsModal } from "./OnlyChat";
import { Proxies } from "./Proxies";
import { api, countryName, fmt, Notice, type Account, type Member, type Proxy, type Rights } from "./shared";
import { AccountAvatar, Avatar, BotModal, botReady, GiftsModal, Modal, PhonesModal, SheetModal, SoonModal, TeamModal } from "./Tiles";

const DOT: Record<string, [string, string]> = {
  online: ["Connectée", "var(--sg-good)"],
  offline: ["Hors ligne", "var(--sg-warn)"],
  logged_out: ["Déconnectée", "var(--sg-neg)"],
  pending: ["En cours", "var(--sg-acc)"],
};

type Open = null | "bot" | "sheet" | "team" | "phones" | "gifts" | "vente" | "onlychat" | "scripts" | "canal" | "revenus" | "limites" | "fusion" | "partage";

export function Comptes({ rights, team }: { rights: Rights; team: Member[] }) {
  const [list, setList] = useState<Account[] | null>(null);
  const [pool, setPool] = useState<Proxy[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState<null | { account?: Account }>(null);
  const [showPool, setShowPool] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [ocBack, setOcBack] = useState<{ k: string; m: string } | null>(null);
  // Retour de « Se connecter avec OnlyChat » : rouvrir la fenêtre OnlyChat de la modèle, avec le résultat.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const k = q.get("oc");
    if (!k) return;
    const acc = Number(q.get("m_acc"));
    if (acc) setSel(acc);
    setOcBack({ k, m: q.get("m") || "" });
    setOpen("onlychat");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const load = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([
        api<{ accounts: Account[] }>("accounts"),
        rights.manage ? api<{ proxies: Proxy[] }>("proxies") : Promise.resolve(null),
      ]);
      setList(a.accounts);
      if (p) setPool(p.proxies);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [rights.manage]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const shown = (list ?? []).filter((a) => !q || `${a.name} ${a.username ?? ""} ${a.phone ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const cur = list?.find((a) => a.id === sel) ?? shown[0] ?? null;
  const connected = list?.filter((a) => a.status === "online").length ?? 0;
  const fans = list?.reduce((s, a) => s + (a.fans ?? 0), 0) ?? 0;
  const free = pool?.filter((p) => !p.account_id && p.ok).length ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sq-h1">Comptes</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>
            {list ? `${list.length} modèle${list.length > 1 ? "s" : ""} · ${connected} connectée${connected > 1 ? "s" : ""} · ${fmt(fans)} fans` : "…"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--sg-mute)" }} />
            <input className="sq-field" style={{ width: 240, paddingLeft: 36, height: 40 }} placeholder="Rechercher une modèle…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {rights.manage ? (
            <>
              <button className="sq-btn" data-kind="ghost" style={{ height: 40 }} onClick={() => setShowPool(true)}>
                <Globe className="size-4" /> Réserve d’IP {pool ? <span style={{ color: "var(--sg-mute)" }}>· {free} libre{free > 1 ? "s" : ""}</span> : null}
              </button>
              <button className="sq-btn" style={{ height: 40 }} onClick={() => setAdding({})}>
                <Plus className="size-4" /> Connecter un compte
              </button>
            </>
          ) : null}
        </div>
      </div>

      {err ? <Notice tone="bad">{err}</Notice> : null}

      {list === null ? (
        <div className="sg-card flex items-center gap-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>
          <Loader2 className="size-4 animate-spin" /> Chargement…
        </div>
      ) : list.length === 0 ? (
        <div className="sg-card flex flex-col items-center gap-3 py-12 text-center">
          <span className="grid size-14 place-items-center rounded-[8px]" style={{ background: "var(--sg-acc)", color: "var(--sg-acc-ink)" }}><Phone className="size-6" /></span>
          <p className="text-[17px] font-semibold" style={{ color: "var(--sg-hi)" }}>Aucun compte connecté</p>
          <p className="max-w-[440px] text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
            Connecte le compte Telegram d’une modèle : choisis le pays, scanne le QR code avec son téléphone. Mello lui réserve une IP rien qu’à elle.
          </p>
          {rights.manage ? <button className="sq-btn mt-2" onClick={() => setAdding({})}><Plus className="size-4" /> Connecter un compte</button> : null}
        </div>
      ) : (
        <>
          {/* Les modèles */}
          <div className="flex gap-4 overflow-x-auto pb-1">
            {shown.map((a) => {
              const on = cur?.id === a.id;
              const [, c] = DOT[a.status] ?? DOT.offline;
              return (
                <button key={a.id} className="flex w-[72px] shrink-0 flex-col items-center gap-1" onClick={() => setSel(a.id)}>
                  <span className="relative rounded-full p-[2px]" style={{ background: on ? "var(--sg-acc)" : "transparent" }}>
                    <span className="block rounded-full p-[2px]" style={{ background: "var(--sg-bg)" }}>
                      <span className="block overflow-hidden rounded-full"><AccountAvatar a={a} size={56} /></span>
                    </span>
                    <span className="absolute bottom-0.5 right-0.5 size-3.5 rounded-full" style={{ background: c, border: "2.5px solid var(--sg-bg)" }} />
                  </span>
                  <span className="max-w-full truncate text-[12.5px] font-semibold" style={{ color: on ? "var(--sg-hi)" : "var(--sg-mute)" }}>{a.name}</span>
                  <span className="-mt-1 text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{fmt(a.fans)} fans</span>
                </button>
              );
            })}
            {rights.manage ? (
              <button className="flex w-[72px] shrink-0 flex-col items-center gap-1" onClick={() => setOpen("fusion")}>
                <span className="grid size-[60px] place-items-center rounded-full" style={{ border: "1.5px dashed rgb(var(--sg-acc-rgb) / 0.6)", color: "var(--sg-acc-soft)" }}>
                  <Link2 className="size-5" />
                </span>
                <span className="text-[12.5px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>Fusionner</span>
              </button>
            ) : null}
          </div>

          {cur ? <Fiche a={cur} rights={rights} team={team} reload={load} open={setOpen} relogin={() => setAdding({ account: cur })} /> : null}
        </>
      )}

      {cur && open === "bot" ? <BotModal a={cur} rights={rights} onClose={() => setOpen(null)} reload={load} /> : null}
      {cur && open === "sheet" ? <SheetModal a={cur} rights={rights} onClose={() => setOpen(null)} reload={load} /> : null}
      {cur && open === "team" ? <TeamModal a={cur} team={team.filter((t) => !t.models || t.models.includes(cur.id))} onClose={() => setOpen(null)} /> : null}
      {cur && open === "phones" ? <PhonesModal a={cur} rights={rights} onClose={() => setOpen(null)} reload={load} relogin={() => setAdding({ account: cur })} /> : null}
      {cur && open === "gifts" ? <GiftsModal a={cur} onClose={() => setOpen(null)} /> : null}
      {cur && open === "vente" ? (
        <SoonModal
          title="Vente des médias payants"
          text={`Chez Mello, les médias payants de ${cur.name} se vendent en étoiles Telegram ⭐ : le bot PPV envoie le média flouté dans la conversation, le fan paie en étoiles et le média se débloque. ${botReady(cur) ? "Le bot est prêt : la vente se fera depuis les Conversations." : "Il faut d’abord finir le Bot PPV."}`}
          step="Envoi des PPV depuis la conversation : étape 3"
          onClose={() => setOpen(null)}
        />
      ) : null}
      {cur && open === "onlychat" ? <OcModal a={cur} rights={rights} back={ocBack} onClose={() => { setOpen(null); setOcBack(null); }} reload={load} /> : null}
      {cur && open === "scripts" ? <OcScriptsModal a={cur} rights={rights} onClose={() => setOpen(null)} /> : null}
      {open === "fusion" ? <FusionModal accounts={list ?? []} onClose={() => setOpen(null)} /> : null}
      {open === "partage" ? <SoonModal title="Partage" text="Ouvrir cette modèle à une agence partenaire : elle la voit dans son Mello avec ses propres chatteurs, toi tu gardes la main." step="Plus tard" onClose={() => setOpen(null)} /> : null}
      {open === "canal" ? <SoonModal title="Canal Telegram" text="Montrer les derniers posts du canal de la modèle aux chatteurs (bouton « Canal » dans la conversation) et les prévenir à chaque nouveau post." step="Étape 3" onClose={() => setOpen(null)} /> : null}
      {open === "revenus" ? <SoonModal title="Ses revenus" text="Un lien privé avec mot de passe pour que la modèle suive ses gains : tout ou un pourcentage, ce qu’elle voit, objectif du mois, dates de validité." step="Étape 5" onClose={() => setOpen(null)} /> : null}
      {open === "limites" ? <SoonModal title="Limites Telegram" text="Les envois refusés par Telegram sur les 30 derniers jours, et un rappel sur le risque de restriction pour spam." step="Étape 3" onClose={() => setOpen(null)} /> : null}

      {showPool ? (
        <Modal title="Réserve d’IP" onClose={() => setShowPool(false)} wide>
          <div className="mt-4 max-h-[75vh] overflow-y-auto pr-1"><Proxies list={pool} reload={load} /></div>
        </Modal>
      ) : null}

      {adding ? <AddModal account={adding.account} onClose={() => { setAdding(null); load(); }} /> : null}
    </div>
  );
}

function Fiche({ a, rights, team, reload, open, relogin }: { a: Account; rights: Rights; team: Member[]; reload: () => void; open: (o: Open) => void; relogin: () => void }) {
  const [label, color] = DOT[a.status] ?? DOT.offline;
  const ready = botReady(a);
  team = team.filter((t) => !t.models || t.models.includes(a.id)); // ceux qui travaillent sur cette modèle
  const filled = Object.values(a.sheet || {}).filter((v) => v && v.trim()).length;

  return (
    <div className="flex flex-col gap-4">
      {/* La modèle */}
      <div className="relative rounded-[22px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
        <div className="flex flex-wrap items-center gap-5 p-6">
          <span className="relative">
            <span className="block overflow-hidden rounded-full"><AccountAvatar a={a} size={64} /></span>
            <span className="absolute bottom-0 right-0 size-4 rounded-full" style={{ background: color, border: "3px solid var(--sg-s1)" }} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[34px] font-bold leading-tight tracking-[-0.03em]" style={{ color: "var(--sg-hi)" }}>{a.name}</p>
            <p className="flex flex-wrap items-center gap-x-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>
              <span>{label}</span>
              {a.proxy_id ? <><Sep /><span>IP n° {a.proxy_id}</span><Sep /><span>{countryName(a.proxy_country)}</span></> : null}
            </p>
          </div>
          <div className="flex items-center divide-x" style={{ borderColor: "var(--sg-line)" }}>
            <Kpi v={fmt(a.fans)} l="fans" />
            <Kpi v={fmt(a.unread)} l="non lus" accent={!!a.unread} />
            <Kpi v={fmt(a.sent_1h ?? 0)} l="envois en 1 h" />
            <Kpi v={fmt(team.length)} l="en équipe" />
          </div>
          <Menu a={a} rights={rights} reload={reload} relogin={relogin} />
        </div>
        <div className="overflow-x-auto border-t px-6 pb-4 pt-3" style={{ borderColor: "var(--sg-line)" }}>
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead><tr className="text-[12px]" style={{ color: "var(--sg-mute)" }}><th className="py-1.5 font-normal">Numéro</th><th className="py-1.5 font-normal">Téléphone</th><th className="py-1.5 font-normal">Premium</th><th className="py-1.5 font-normal">Envois en 1 h</th></tr></thead>
            <tbody>
              <tr className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                <td className="py-2.5"><span className="flex items-center gap-2 font-semibold" style={{ color: "var(--sg-hi)" }}><i className="size-2 rounded-full" style={{ background: color }} />{a.username ? "@" + a.username : a.first_name || a.name}</span></td>
                <td className="py-2.5" style={{ color: "var(--sg-mute)" }}>{a.phone ? (a.phone.startsWith("+") ? a.phone : "+" + a.phone) : "—"}</td>
                <td className="py-2.5"><span className="flex items-center gap-1.5" style={{ color: "var(--sg-hi)" }}><Star className="size-3.5" fill={a.premium ? "#A855F7" : "none"} color={a.premium ? "#A855F7" : "var(--sg-dim)"} />{a.premium ? "Oui" : "Non"}</span></td>
                <td className="py-2.5 font-semibold" style={{ color: "var(--sg-hi)" }}>{fmt(a.sent_1h ?? 0)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {a.status === "logged_out" ? (
        <Notice tone="bad">
          {a.error || "La session a été fermée depuis Telegram."}
          {rights.manage ? <button className="ml-2 font-semibold underline" onClick={relogin}>Reconnecter</button> : null}
        </Notice>
      ) : a.status === "offline" && a.error ? (
        <Notice tone="warn">{a.error}</Notice>
      ) : null}

      {/* Les réglages, en tuiles (comme Moby : une illustration, puis le titre et l'état) */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Tile className="md:col-span-2 xl:row-span-2" tall label="Vente des médias payants" state={ready ? "on" : "todo"} onClick={() => open("vente")}
          stateText={ready ? "Étoiles Telegram" : "À faire"} sub="Le fan paie en ⭐ dans la conversation"><PpvPreview /></Tile>
        <Tile label="Bot PPV" state={ready ? "on" : a.bot_username ? "todo" : "off"} onClick={() => open("bot")} stateText={ready ? "Activé" : a.bot_username ? "À relier" : "À configurer"} sub={a.bot_username ? "@" + a.bot_username : "Token BotFather"}>
          <div className="w-[160px] rounded-[12px] p-2.5" style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line2)" }}>
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: "var(--sg-hi)" }}><span className="grid size-4 place-items-center rounded-full text-[8px]" style={{ background: "var(--sg-s1)" }}>B</span>@{a.bot_username || "bot"}</p>
            <p className="flex justify-between rounded-[6px] px-2 py-1 text-[10px]" style={{ background: "var(--sg-s1)", color: "var(--sg-hi)" }}>1 photo <span>⭐ 1000</span></p>
            <p className="mt-1.5 rounded-[6px] py-1 text-center text-[10px] font-semibold" style={{ background: "var(--sg-s1)", color: "var(--sg-hi)" }}>Débloquer</p>
          </div>
        </Tile>
        <Tile label="OnlyChat" state={a.oc_creator_id ? (a.oc_state?.error ? "todo" : "on") : "off"} onClick={() => open("onlychat")}
          stateText={a.oc_creator_id ? (a.oc_state?.ai ? "Activé" : a.oc_state?.ai === false ? "IA coupée" : "Reliée") : "Pas relié"} sub={a.oc_creator_id ? `${a.oc_creator_name || "OnlyChat"}${a.oc_state?.error ? " · " + a.oc_state.error : ""}` : "IA, ventes et scripts synchronisés"}>
          <div className="relative h-[70px] w-[170px]">
            <span className="absolute left-0 top-0 rounded-[10px] px-2.5 py-1.5 text-[11px]" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)" }}>tu fais quoi ce soir ?</span>
            <span className="absolute bottom-0 right-0 rounded-[10px] px-2.5 py-1.5 text-[11px]" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)" }}>✦ • • •</span>
          </div>
        </Tile>
        <Tile className="md:col-span-2" label="Équipe" state="on" onClick={() => open("team")} stateText={`${team.length} personne${team.length > 1 ? "s" : ""}`} sub={team.map((t) => t.name).join(", ") || "Personne"}>
          <div className="flex -space-x-2">
            {team.slice(0, 8).map((t) => (
              <span key={t.id} className="overflow-hidden rounded-full" style={{ border: "2px solid var(--sg-s1)" }}><Avatar name={t.name} src={t.avatar} size={40} /></span>
            ))}
            {team.length > 8 ? <span className="grid size-11 place-items-center rounded-full text-[12px] font-bold" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)", border: "2px solid var(--sg-s1)" }}>+{team.length - 8}</span> : null}
          </div>
        </Tile>
        <Tile label="Scripts OnlyChat" state={a.oc_creator_id ? "on" : "off"} onClick={() => open("scripts")} stateText={a.oc_creator_id ? "Importer" : "Pas relié"} sub="Copier ses scripts dans Mello">
          <div className="relative h-[70px] w-[110px]"><div className="absolute left-0 top-2 h-[60px] w-[90px] rounded-[8px]" style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line2)" }} /><div className="absolute left-4 top-0 flex h-[60px] w-[90px] flex-col gap-1.5 rounded-[8px] p-2.5" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line2)" }}>{[70, 55, 62, 40].map((w) => <i key={w} className="h-1 rounded-full" style={{ width: `${w}%`, background: "var(--sg-line2)" }} />)}</div></div>
        </Tile>
        <Tile label="Fiche modèle" state={filled ? "on" : "off"} onClick={() => open("sheet")} stateText={filled ? `${filled} info${filled > 1 ? "s" : ""}` : "À remplir"} sub="Pour les chatteurs · prénom, histoire, ton">
          <div className="flex w-[150px] flex-col gap-2 rounded-[12px] p-2.5" style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line2)" }}>
            <div className="flex items-center gap-2"><span className="overflow-hidden rounded-full"><AccountAvatar a={a} size={22} /></span><i className="h-1 w-14 rounded-full" style={{ background: "var(--sg-line2)" }} /></div>
            <div className="flex gap-1.5">{["douce", "taquine"].map((x) => <span key={x} className="rounded-full px-2 py-0.5 text-[9.5px]" style={{ background: "var(--sg-s1)", color: "var(--sg-mute)" }}>{x}</span>)}</div>
          </div>
        </Tile>
        <Tile label="Comptes Telegram" state={a.status === "online" ? "on" : "todo"} onClick={() => open("phones")} stateText="1 numéro" sub={[a.username ? "@" + a.username : null, a.phone].filter(Boolean).join(" · ") || "—"}>
          <div className="grid h-[54px] w-[30px] place-items-end justify-center rounded-[8px] pb-2" style={{ background: "var(--sg-s3)", border: "1px solid var(--sg-line2)" }}><i className="size-1.5 rounded-full" style={{ background: color }} /></div>
        </Tile>
        <Tile label="Cadeaux Telegram" state={a.stars != null ? "on" : "off"} onClick={() => open("gifts")} stateText={a.stars != null ? `${fmt(a.stars)} ⭐` : "—"} sub="Solde d’étoiles du compte">
          <Gift className="size-14" style={{ color: "var(--sg-hi)" }} strokeWidth={1.3} />
        </Tile>
        <Tile label="Canal Telegram" state="soon" onClick={() => open("canal")} stateText="Aucun canal" sub="Montrer ses posts aux chatteurs">
          <div className="flex h-[38px] w-[150px] items-center gap-2 rounded-[10px] px-3" style={{ background: "var(--sg-s3)" }}><Megaphone className="size-4" style={{ color: "var(--sg-mute)" }} /><i className="h-1 w-16 rounded-full" style={{ background: "var(--sg-line2)" }} /></div>
        </Tile>
        <Tile label="Partage" state="soon" onClick={() => open("partage")} stateText="Privée" sub="Ouvrir à une agence partenaire">
          <div className="flex items-center gap-1"><span className="overflow-hidden rounded-full opacity-70"><AccountAvatar a={a} size={40} /></span><i className="w-8 border-t border-dashed" style={{ borderColor: "var(--sg-line2)" }} /><span className="grid size-10 place-items-center rounded-full border border-dashed" style={{ borderColor: "var(--sg-line2)", color: "var(--sg-dim)" }}>+</span></div>
        </Tile>
        <Tile label="Ses revenus" state="soon" onClick={() => open("revenus")} stateText="Non partagés" sub="Lui montrer ses revenus">
          <svg viewBox="0 0 140 60" className="h-[60px] w-[140px]"><polyline points="0,55 25,40 50,46 75,28 100,34 130,8" fill="none" stroke="var(--sg-line2)" strokeWidth="1.5" strokeDasharray="4 3" /><circle cx="130" cy="8" r="3" fill="var(--sg-mute)" /></svg>
        </Tile>
        <Tile label="Limites Telegram" state="soon" onClick={() => open("limites")} stateText="Aucune" sub="Aucune limite vue depuis 30 jours">
          <div className="grid size-[76px] place-items-center rounded-full text-center" style={{ border: "4px solid var(--sg-s3)" }}><span><b className="block text-[18px] leading-none" style={{ color: "var(--sg-hi)" }}>{fmt(a.sent_1h ?? 0)}</b><span className="text-[9px]" style={{ color: "var(--sg-mute)" }}>envois en 1 h</span></span></div>
        </Tile>
      </div>
    </div>
  );
}

const Sep = () => <span style={{ color: "var(--sg-dim)" }}>·</span>;

function Kpi({ v, l, accent }: { v: string; l: string; accent?: boolean }) {
  return (
    <div className="min-w-[90px] px-5" style={{ borderColor: "var(--sg-line)" }}>
      <p className="text-[24px] font-bold leading-none tabular-nums" style={{ color: accent ? "var(--sg-acc-soft)" : "var(--sg-hi)" }}>{v}</p>
      <p className="mt-1.5 text-[12px]" style={{ color: "var(--sg-mute)" }}>{l}</p>
    </div>
  );
}

const STATE = {
  on: ["Activé", "var(--sg-good)"],
  todo: ["À faire", "var(--sg-warn)"],
  off: ["Pas encore", "var(--sg-mute)"],
  soon: ["Bientôt", "var(--sg-mute)"],
} as const;

function Tile({ label, state, stateText, sub, onClick, className = "", tall, children }: {
  label: string; state: keyof typeof STATE; stateText: string; sub: string; onClick: () => void; className?: string; tall?: boolean; children?: React.ReactNode;
}) {
  const c = STATE[state][1];
  return (
    <button onClick={onClick} className={`mv-tile group relative flex flex-col overflow-hidden rounded-[18px] text-left ${className}`}
      style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)", minHeight: tall ? 400 : 196 }}>
      <div className="relative grid flex-1 place-items-center overflow-hidden p-4" style={{ background: "radial-gradient(circle at 50% 55%, rgb(var(--sg-ink) / 0.05) 0 30%, transparent 30.5% 42%, rgb(var(--sg-ink) / 0.03) 42.5% 55%, transparent 55.5%), rgb(var(--sg-ink) / 0.03)", opacity: state === "soon" ? 0.75 : 1 }}>
        {children}
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold" style={{ color: "var(--sg-hi)" }}>{label}</p>
          <p className="truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>
            <i className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: c }} />
            <b className="font-semibold" style={{ color: "var(--sg-hi)" }}>{stateText}</b> · {sub}
          </p>
        </div>
        <span className="mv-arrow grid size-8 shrink-0 place-items-center rounded-full" style={{ background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)" }}><ChevronRight className="size-4" /></span>
      </div>
    </button>
  );
}

/** Aperçu d'un PPV en étoiles : la carte floutée « 1 photo · 1000 ⭐ · Débloquer », comme sur Moby. */
function PpvPreview() {
  return (
    <div className="pointer-events-none relative mx-auto h-[190px] w-[300px]">
      <div className="absolute left-4 top-8 h-[150px] w-[120px] -rotate-6 rounded-2xl p-2.5" style={{ background: "#2a332e", border: "1px solid var(--sg-line2)" }}>
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "rgb(0 0 0 / 0.4)", color: "#fff" }}>1 photo</span>
        <span className="absolute left-1/2 top-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold" style={{ background: "rgb(0 0 0 / 0.45)", color: "#fff" }}>
          <Lock className="size-3" /> 500 <Star className="size-3" fill="var(--sg-star)" color="var(--sg-star)" />
        </span>
      </div>
      <div className="absolute right-6 top-0 h-[178px] w-[140px] rotate-6 overflow-hidden rounded-2xl p-2.5" style={{ background: "#3d4a42", border: "1px solid var(--sg-line2)", boxShadow: "0 20px 40px -20px rgb(0 0 0 / 0.8)" }}>
        <div className="absolute inset-0" style={{ backdropFilter: "blur(10px)", background: "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.04) 0 8px, transparent 8px 16px)" }} />
        <span className="relative rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "rgb(0 0 0 / 0.35)", color: "#fff" }}>1 photo</span>
        <span className="absolute left-1/2 top-[45%] inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold" style={{ background: "rgb(0 0 0 / 0.4)", color: "#fff" }}>
          1000 <Star className="size-3.5" fill="var(--sg-star)" color="var(--sg-star)" />
        </span>
        <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold" style={{ background: "var(--sg-acc)", color: "var(--sg-acc-ink)" }}>
          <Lock className="size-3" /> Débloquer
        </span>
      </div>
    </div>
  );
}

/** Le menu « … » de la fiche : renommer, changer d'IP, actualiser, relancer, retirer. */
function Menu({ a, rights, reload, relogin }: { a: Account; rights: Rights; reload: () => void; relogin: () => void }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    const f = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOn(false);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [on]);

  async function act(key: string, path: string, body: unknown = {}, ask?: string) {
    if (ask && !confirm(ask)) return;
    setBusy(key);
    setErr(null);
    try {
      await api(`accounts/${a.id}/${path}`, body);
      reload();
      setOn(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const { hidden, setHidden } = useModels();
  const isHidden = hidden.includes(a.id);
  const items: [string, string, () => void, boolean, React.ComponentType<{ className?: string }>][] = [
    ["rename", "Renommer", () => { const n = prompt("Nouveau nom", a.name); if (n && n.trim()) act("rename", "rename", { name: n.trim() }); }, rights.rename, Pencil],
    ["hide", isHidden ? "Afficher la modèle" : "Masquer la modèle", () => { setHidden(isHidden ? hidden.filter((x) => x !== a.id) : [...hidden, a.id]); setOn(false); }, true, isHidden ? Eye : EyeOff],
    ["refresh", "Resynchroniser", () => act("refresh", "refresh"), rights.resync, RefreshCw],
    ["ip", "Changer d’IP", () => act("ip", "ip", {}, `Donner une autre IP à ${a.name} ? La session se reconnecte tout de suite.`), rights.manage, GlobeIco],
    ["restart", "Relancer la session", () => act("restart", "restart"), rights.manage && a.status !== "logged_out", Power],
    ["relogin", "Reconnecter (QR / numéro)", () => { setOn(false); relogin(); }, rights.manage, QrCode],
    ["remove", "Retirer du CRM", () => act("remove", "remove", {}, `Retirer ${a.name} de Mello ?

La session « Mello CRM » sera fermée sur son Telegram et son IP retournera à la réserve. Le compte Telegram lui-même n’est pas touché.`), rights.manage, Trash2],
  ];
  const visible = items.filter((i) => i[3]);
  if (!visible.length) return null;

  return (
    <div ref={ref} className="relative">
      <button className="grid size-9 place-items-center rounded-full" style={{ background: "var(--sg-s3)", color: "var(--sg-hi)", boxShadow: "inset 0 0 0 1px var(--sg-line2)" }} onClick={() => setOn(!on)} title="Plus">
        <MoreHorizontal className="size-4" />
      </button>
      {on ? (
        <div className="mv-pop absolute right-0 top-11 z-20 w-[240px] rounded-[12px] p-1.5" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line2)", boxShadow: "0 20px 40px -16px rgb(0 0 0 / 0.7)" }}>
          {visible.map(([k, l, f, , I]) => (
            <div key={k}>
              {k === "remove" ? <div className="my-1 h-px" style={{ background: "var(--sg-line)" }} /> : null}
              <button className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[13px] transition-colors hover:bg-white/5" style={{ color: k === "remove" ? "var(--sg-neg)" : "var(--sg-hi)" }} disabled={!!busy} onClick={f}>
                {busy === k ? <Loader2 className="size-4 animate-spin" /> : <I className="size-4 opacity-80" />} {l}
              </button>
            </div>
          ))}
          {err ? <p className="px-3 py-2 text-[12px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

