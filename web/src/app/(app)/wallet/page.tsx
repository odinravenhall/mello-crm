import { redirect } from "next/navigation";
import { Wallet as WalletIcon } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { getAgency } from "@/lib/agency";
import { tg } from "@/lib/tg";
import { nf, usd } from "@/ui/fmt";
import { WalletMoves, type Move } from "./Moves";
import { Avatar } from "../conversations/shared";

export const dynamic = "force-dynamic";

type ModelW = { id: number; name: string; hasAvatar: boolean; statsAt: string | null; error?: string; balance?: number; pending?: number; available?: number; withdrawn?: number; refunded?: number; received?: number };

// Statistiques → Wallet, comme Moby mais en étoiles : ce que les bots PPV ont encaissé. Lecture seule :
// les retraits se font sur Fragment, depuis le bot de chaque modèle, jamais depuis Mello.
export default async function WalletPage() {
  const me = await requireMe();
  if (!me.rights.includes("stats.view")) redirect("/");
  const { name: agency, tz } = await getAgency();
  const r = await tg("/wallet", { me }).catch(() => ({ status: 502, data: { error: "Service Telegram injoignable" } as unknown }));
  const data = (r.status === 200 ? r.data : { models: [], moves: [], holdDays: 21 }) as { models: ModelW[]; moves: Move[]; holdDays: number };
  const ok = data.models.filter((m) => !m.error);
  const tot = ok.reduce((a, m) => ({ balance: a.balance + (m.balance ?? 0), pending: a.pending + (m.pending ?? 0), available: a.available + (m.available ?? 0), withdrawn: a.withdrawn + (m.withdrawn ?? 0), refunded: a.refunded + (m.refunded ?? 0) }),
    { balance: 0, pending: 0, available: 0, withdrawn: 0, refunded: 0 });
  const avatar = (m: ModelW) => (m.hasAvatar ? `/api/tg-file/avatar/${m.id}?v=${encodeURIComponent(m.statsAt || "")}` : null);

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <h1 className="sq-h1">Wallet</h1>
        <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Les étoiles encaissées par les bots PPV de tes modèles. Telegram les garde {data.holdDays} jours avant qu’on puisse les retirer.</p>
      </div>
      {r.status !== 200 ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{String((r.data as { error?: string }).error || "Service Telegram injoignable")}</p> : null}

      <div className="grid gap-5 lg:grid-cols-[440px_1fr]">
        {/* La carte holographique de Moby, version étoiles */}
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-8 -bottom-6 h-16 rounded-full blur-2xl" style={{ background: "rgb(74 134 255 / 0.45)" }} />
          <div className="mv-holo-card relative aspect-[1.586] overflow-hidden rounded-[22px] p-6" style={{ background: "linear-gradient(135deg, #1b2a6b, #2452e6 45%, #6a3cf0 80%, #b04cd8)", boxShadow: "0 30px 60px -25px rgb(36 82 230 / 0.8), inset 0 1px 0 rgb(255 255 255 / 0.25)" }}>
            <span className="mv-holo-shine" />
            <div className="relative flex h-full flex-col text-white">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.22em] opacity-80">MELLO WALLET</p>
                  <p className="text-[12.5px] font-semibold opacity-90">{agency}</p>
                </div>
                <span className="h-8 w-11 rounded-[6px]" style={{ background: "linear-gradient(135deg, #f8d77a, #c9952c 55%, #f3cf6a)", boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }} />
              </div>
              <p className="mt-auto text-[11px] font-semibold tracking-[0.14em] opacity-75">DISPONIBLE</p>
              <p className="text-[36px] font-bold leading-tight">{nf(tot.available)} ⭐</p>
              <p className="text-[12px] opacity-80">{usd(tot.available)}</p>
              <div className="mt-3 flex items-end justify-between text-[11.5px]">
                <span><span className="block opacity-70">En attente</span><b style={{ color: "#FFC56B" }}>{nf(tot.pending)} ⭐</b></span>
                <span><span className="block opacity-70">Déjà retiré</span><b>{nf(tot.withdrawn)} ⭐</b></span>
                <span className="font-mono tracking-[0.2em] opacity-80">•••• ⭐⭐⭐</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Box label="Solde des bots" value={`${nf(tot.balance)} ⭐`} sub={usd(tot.balance)} tone="#3B82F6" />
            <Box label="En attente" value={`${nf(tot.pending)} ⭐`} sub={`bloqué ${data.holdDays} jours par Telegram`} tone="#F59E0B" />
            <Box label="Déjà retiré" value={`${nf(tot.withdrawn)} ⭐`} sub="vers Fragment" tone="#10B981" />
            <Box label="Remboursé" value={`${nf(tot.refunded)} ⭐`} sub="rendu aux fans" tone="#EF4444" />
          </div>
          <div className="flex items-start gap-3 rounded-[16px] p-4" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
            <span className="mv-respire grid size-10 shrink-0 place-items-center rounded-[12px] " style={{ background: "rgb(16 185 129 / 0.14)", color: "#10B981" }}><WalletIcon size={18} /></span>
            <div>
              <p className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Retirer les étoiles</p>
              <p className="mt-0.5 text-[12px]" style={{ color: "var(--sg-mute)" }}>Ça se fait dans Telegram, depuis le compte qui possède le bot (@BotFather → le bot → Balance → Retirer vers Fragment), une fois les {data.holdDays} jours passés. Mello ne retire rien.</p>
            </div>
          </div>
        </div>
      </div>

      <section className="sg-card">
        <div className="sg-card-head">
          <div>
            <p className="sg-card-title">Par modèle</p>
            <p className="sg-card-sub">Le solde du bot PPV de chacune</p>
          </div>
        </div>
        {data.models.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {data.models.map((m) => (
              <div key={m.id} className="mv-lift flex items-center gap-3 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)" }}>
                <Avatar name={m.name} src={avatar(m)} size={36} />
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                  {m.error ? <span className="text-[11.5px]" style={{ color: "var(--sg-neg)" }}>Bot illisible : {m.error}</span>
                    : <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>dispo {nf(m.available ?? 0)} ⭐ · <span style={{ color: "#F59E0B" }}>en attente {nf(m.pending ?? 0)} ⭐</span> · retiré {nf(m.withdrawn ?? 0)} ⭐</span>}
                </div>
                {!m.error ? <b className="font-mono text-[14px]" style={{ color: "var(--sg-hi)" }}>{nf(m.balance ?? 0)} ⭐</b> : null}
              </div>
            ))}
          </div>
        ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle n’a de bot PPV relié (Gestion → Comptes → Bot PPV).</p>}
      </section>

      <WalletMoves moves={data.moves} models={data.models.map((m) => ({ id: m.id, name: m.name }))} holdDays={data.holdDays} tz={tz} />
    </div>
  );
}

function Box({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  return (
    <div className="rounded-[16px] p-4" style={{ background: `linear-gradient(135deg, ${tone}1c, transparent 70%)`, border: `1px solid ${tone}33` }}>
      <p className="text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>{label.toUpperCase()}</p>
      <p className="mt-1 text-[22px] font-bold" style={{ color: "var(--sg-hi)" }}>{value}</p>
      <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p>
    </div>
  );
}
