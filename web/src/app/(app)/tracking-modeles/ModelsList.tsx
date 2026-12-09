"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bot, ChevronRight, Hash, Link2, Plus, Star, X } from "lucide-react";
import { Avatar } from "../conversations/shared";
import { FollowModel } from "../tracking/TrkUi";

export type ModelItem = { id: number; name: string; username: string | null; status: string; bot: string | null; avatar: string | null; sales: number; links: number; channels: { id: number; title: string; members: number }[] };
export type SaleItem = { id: number; acc: number; stars: number; at: string; fan: string | null; link: string | null };

const nf = (n: number) => n.toLocaleString("fr-FR");

// Tracking → Modèles comme chez Moby : la liste, et au clic un panneau qui glisse de la droite
// (bot de paiement, dernières ventes, canaux comptés, suivre un canal). Rien de destructeur ici.
export function ModelsList({ models, sales, canEdit, tz }: { models: ModelItem[]; sales: SaleItem[]; canEdit: boolean; tz: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const m = models.find((x) => x.id === open) || null;
  useEffect(() => {
    if (!m) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [m]);
  const at = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <div className="flex flex-col gap-2">
        {models.map((x) => {
          const ready = x.status === "online" && x.channels.length > 0;
          return (
            <button key={x.id} type="button" onClick={() => setOpen(x.id)} className="mv-lift flex w-full items-center gap-3 rounded-[12px] p-3 text-left" style={{ border: "1px solid var(--sg-line)", background: "var(--sg-s1)" }}>
              <span className="relative">
                <Avatar name={x.name} src={x.avatar} size={40} />
                <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full" style={{ background: "var(--sg-s3)", border: "2px solid var(--sg-s1)", color: "var(--sg-acc-soft)" }}><Bot className="size-3" /></span>
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[14px]" style={{ color: "var(--sg-hi)" }}>{x.name}</b>
                <span className="block truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{nf(x.sales)} vente{x.sales > 1 ? "s" : ""} · {x.channels.length} canal{x.channels.length > 1 ? "aux" : ""}{x.links ? ` · ${x.links} lien${x.links > 1 ? "s" : ""}` : ""}</span>
              </span>
              {x.status !== "online" ? <span className="sq-wait" data-tone="bad">compte déconnecté</span> : ready ? <span className="sq-wait" data-tone="good">✓ Prête</span> : <span className="sq-wait" data-tone="warn">Aucun canal suivi</span>}
              <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
            </button>
          );
        })}
        <Link href="/comptes" className="mv-lift flex items-center justify-center gap-2 rounded-[12px] p-3 text-[13px] font-semibold" style={{ border: "1px dashed var(--sg-line2)", color: "var(--sg-mute)" }}><Plus className="size-4" /> Ajouter une modèle</Link>
      </div>

      {m ? createPortal(
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setOpen(null)} style={{ background: "rgb(0 0 0 / 0.45)" }}>
          <aside className="mv-feuille flex h-full w-full max-w-[420px] flex-col overflow-y-auto p-5" onClick={(e) => e.stopPropagation()} style={{ background: "var(--sg-s1)", borderLeft: "1px solid var(--sg-line2)", boxShadow: "-30px 0 60px -30px rgb(0 0 0 / 0.8)" }}>
            <div className="flex items-center gap-3">
              <Avatar name={m.name} src={m.avatar} size={44} />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[16px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{m.username ? "@" + m.username : "compte Telegram"}</span>
              </div>
              <button className="sg-icon-btn" title="Fermer" onClick={() => setOpen(null)}><X className="size-4" /></button>
            </div>

            <p className="mt-6 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Bot de paiement</p>
            <div className="mt-2 flex items-center gap-3 rounded-[12px] p-3" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)" }}>
              <span className="grid size-9 place-items-center rounded-[10px]" style={{ background: "rgb(245 166 35 / 0.14)", color: "#F5A623" }}><Bot className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{m.bot ? "@" + m.bot : "Pas de bot PPV relié"}</b>
                <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{nf(m.sales)} vente{m.sales > 1 ? "s" : ""}</span>
              </span>
              {!m.bot ? <Link href="/comptes" className="sq-tool">Relier ›</Link> : null}
            </div>

            <p className="mt-6 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Dernières ventes</p>
            <div className="mt-2 flex flex-col gap-2">
              {sales.filter((v) => v.acc === m.id).length ? sales.filter((v) => v.acc === m.id).map((v) => (
                <div key={v.id} className="flex items-center gap-3 text-[13px]">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: "rgb(245 166 35 / 0.14)", color: "#F5A623" }}><Star className="size-3.5" fill="currentColor" /></span>
                  <span className="min-w-0 flex-1"><b className="block truncate" style={{ color: "var(--sg-hi)" }}>{v.fan || "Fan"}</b><span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{v.link || "sans lien"} · {at(v.at)}</span></span>
                  <b className="tabular-nums" style={{ color: "var(--sg-good)" }}>+{nf(v.stars)} ⭐</b>
                </div>
              )) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucune vente pour l’instant.</p>}
            </div>

            <p className="mt-6 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Canaux comptés · {m.channels.length}</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {m.channels.map((c) => (
                <Link key={c.id} href={`/tracking-canaux?c=${c.id}`} className="mv-lift flex items-center gap-3 rounded-[10px] p-2.5 text-[13px]" style={{ background: "var(--sg-s2)" }}>
                  <Hash className="size-4" style={{ color: "var(--sg-acc-soft)" }} />
                  <span className="min-w-0 flex-1 truncate" style={{ color: "var(--sg-text)" }}>{c.title}</span>
                  <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{nf(c.members)} abonnés</span>
                  <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
                </Link>
              ))}
              {!m.channels.length ? <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucun canal suivi : ses arrivées ne sont pas comptées.</p> : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <FollowModel acc={m.id} name={m.name} canEdit={canEdit && m.status === "online"} />
              <Link href="/tracking-liens" className="sq-tool"><Link2 className="size-4" /> Ses liens · {m.links}</Link>
            </div>
          </aside>
        </div>,
        document.querySelector(".sg") ?? document.body,
      ) : null}
    </>
  );
}
