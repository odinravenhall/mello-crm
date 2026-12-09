import { Gift, HandCoins, Lock, BadgeDollarSign, MessageSquare, ShoppingBag, Sparkles, Star, Trophy, TrendingUp, Send, Users, Image as ImageIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ModelRow, Recent } from "@/lib/stats";
import { nf, usd, when } from "@/ui/fmt";
import { Avatar } from "../conversations/shared";

// Pièces communes au Dashboard et à Revenus (mise en page Moby).

const ICONS: Record<string, LucideIcon> = { bag: ShoppingBag, star: Star, trend: TrendingUp, spark: Sparkles, msg: MessageSquare, send: Send, users: Users, trophy: Trophy, money: BadgeDollarSign, image: ImageIcon };

/** Le grand encart du haut : à gauche le total, à droite des petits chiffres. */
export function Hero({ left, right }: { left: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="grid gap-5 rounded-[22px] p-6 lg:grid-cols-[1fr_460px]"
      style={{ background: "radial-gradient(120% 140% at 0% 0%, rgb(var(--sg-acc-rgb) / 0.16), transparent 55%), var(--sg-s1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.22)", boxShadow: "0 18px 60px -30px rgb(var(--sg-acc-rgb) / 0.6)" }}>
      <div className="flex flex-col justify-center">{left}</div>
      {right ? <div>{right}</div> : null}
    </section>
  );
}

export function MiniStat({ icon, tone, label, value, sub }: { icon: string; tone: string; label: string; value: string; sub?: string }) {
  const I = ICONS[icon] || Star;
  return (
    <div className="flex items-center gap-3 rounded-[16px] p-3.5" style={{ background: "rgb(var(--sg-ink) / 0.04)", border: "1px solid var(--sg-line)" }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] text-white" style={{ background: tone }}><I className="size-5" /></span>
      <div className="min-w-0">
        <p className="truncate text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>{label.toUpperCase()}</p>
        <p className="truncate text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>{value} {sub ? <span className="text-[12px] font-normal" style={{ color: "var(--sg-mute)" }}>{sub}</span> : null}</p>
      </div>
    </div>
  );
}

/** Une case de chiffre dans les blocs de Revenus (teinte légère). */
export function Tile({ icon, tone, label, value, sub, badge, ring }: { icon: string; tone: string; label: string; value: React.ReactNode; sub?: React.ReactNode; badge?: string; ring?: number }) {
  const I = ICONS[icon] || Star;
  return (
    <div className="flex items-center gap-3 rounded-[16px] p-4" style={{ background: `linear-gradient(135deg, ${tone}1f, transparent 70%)`, border: `1px solid ${tone}33`, minHeight: 96 }}>
      {ring !== undefined ? (
        <span className="relative grid size-14 shrink-0 place-items-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90"><circle cx="18" cy="18" r="15" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="3" /><circle cx="18" cy="18" r="15" fill="none" stroke={tone} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${Math.min(100, ring) * 0.942} 100`} /></svg>
          <b className="text-[12px]" style={{ color: tone }}>{Math.round(ring * 10) / 10}%</b>
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}><I className="size-3.5" />{label.toUpperCase()}</p>
        <p className="mt-1 flex items-center gap-2 text-[24px] font-bold leading-tight" style={{ color: "var(--sg-hi)" }}>{value}{badge ? <span className="rounded-[6px] px-1.5 py-0.5 text-[11px]" style={{ background: tone + "33", color: tone }}>{badge}</span> : null}</p>
        {sub ? <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p> : null}
      </div>
    </div>
  );
}

const MODEL_COLORS = ["#8B5CF6", "#3B82F6", "#EC4899", "#F59E0B", "#10B981", "#06B6D4", "#EF4444", "#64748B"];
const delta = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);

/** « Nouvelles conversations » : total, écart avec la période d'avant, part de chaque modèle. */
export function NewConvs({ models, prev, label }: { models: ModelRow[]; prev: ModelRow[]; label: string }) {
  const total = models.reduce((a, m) => a + m.newFans, 0);
  const ptotal = prev.reduce((a, m) => a + m.newFans, 0);
  const d = delta(total, ptotal);
  return (
    <section className="sg-card">
      <div className="sg-card-head items-start">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)" }}><Users className="size-4" /></span>
          <div>
            <p className="sg-card-title">Nouvelles conversations</p>
            <p className="sg-card-sub">Nouveaux fans sur la période, par modèle</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[26px] font-bold leading-none" style={{ color: "var(--sg-hi)" }}>{nf(total)}</p>
          <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>nouvelles conversations</p>
          <p className="text-[12px] font-semibold" style={{ color: d >= 0 ? "#10B981" : "#EF4444" }}>{d >= 0 ? "↑" : "↓"} {Math.abs(d)} % <span style={{ color: "var(--sg-mute)", fontWeight: 400 }}>vs période d’avant</span></p>
        </div>
      </div>
      <div className="rounded-[12px] p-3" style={{ background: "rgb(var(--sg-ink) / 0.03)" }}>
        <div className="flex h-3 overflow-hidden rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}>
          {models.map((m, i) => (total ? <div key={m.id} style={{ width: `${(m.newFans / total) * 100}%`, background: MODEL_COLORS[i % MODEL_COLORS.length] }} title={`${m.name} : ${m.newFans}`} /> : null))}
        </div>
        <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{label} · part de chaque modèle</p>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {models.map((m, i) => {
          const p = prev.find((x) => x.id === m.id)?.newFans ?? 0;
          const dm = delta(m.newFans, p);
          return (
            <div key={m.id} className="flex items-center gap-2.5 rounded-[12px] p-2.5" style={{ border: "1px solid var(--sg-line)" }}>
              <Avatar name={m.name} src={m.hasAvatar ? `/api/tg-file/avatar/${m.id}?v=${encodeURIComponent(m.statsAt || "")}` : null} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <b className="truncate" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                  <span><span style={{ color: dm >= 0 ? "#10B981" : "#EF4444" }}>{dm >= 0 ? "↑" : "↓"}{Math.abs(dm)} %</span> <b style={{ color: "var(--sg-hi)" }}>{m.newFans}</b></span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}><div className="h-full rounded-full" style={{ width: `${total ? (m.newFans / total) * 100 : 0}%`, background: MODEL_COLORS[i % MODEL_COLORS.length] }} /></div>
                  <span className="font-mono text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{total ? Math.round((m.newFans / total) * 100) : 0}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** « PPV ou pourboires » (le bloc « Étoiles ou lien de paiement » de Moby) : la répartition, puis une carte par mode. */
export function PpvOrTips({ ppv, tip }: { ppv: { stars: number; n: number; sent: number; paid: number }; tip: { stars: number; n: number; sent: number; paid: number; gifts: number } }) {
  const total = ppv.stars + tip.stars;
  const a = total ? Math.round((ppv.stars / total) * 100) : 0;
  const one = (paid: number, sent: number) => (paid && sent ? `1 achat sur ${nf(Math.max(1, Math.round(sent / paid)))} envois` : sent ? `0 achat sur ${nf(sent)} envois` : "Rien d’envoyé");
  const cards = [
    { k: "PPV", sub: "Médias payants débloqués", Icon: Lock, tone: "#8B5CF6", stars: ppv.stars, n: ppv.n, conv: one(ppv.paid, ppv.sent), pct: a },
    { k: "Pourboires", sub: `Liens de paiement${tip.gifts ? ` + ${tip.gifts} cadeau${tip.gifts > 1 ? "x" : ""}` : " et cadeaux"}`, Icon: HandCoins, tone: "#F59E0B", stars: tip.stars, n: tip.n, conv: one(tip.paid, tip.sent), pct: total ? 100 - a : 0 },
  ];
  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div>
          <p className="sg-card-title">PPV ou pourboires</p>
          <p className="sg-card-sub">D’où viennent les étoiles sur la période</p>
        </div>
        <b className="text-[18px]" style={{ color: "var(--sg-hi)" }}>{nf(total)} ⭐ <span className="text-[12px] font-normal" style={{ color: "var(--sg-mute)" }}>{usd(total)}</span></b>
      </div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.08)" }}>
        {total ? <><div style={{ width: `${a}%`, background: cards[0].tone }} title={`PPV ${a} %`} /><div style={{ width: `${100 - a}%`, background: cards[1].tone }} title={`Pourboires ${100 - a} %`} /></> : null}
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] font-semibold"><span style={{ color: cards[0].tone }}>PPV {cards[0].pct} %</span><span style={{ color: cards[1].tone }}>Pourboires {cards[1].pct} %</span></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <div key={c.k} className="rounded-[16px] p-4" style={{ background: `linear-gradient(135deg, ${c.tone}1c, transparent 70%)`, border: `1px solid ${c.tone}33` }}>
            <p className="flex items-center gap-2 text-[13px] font-bold" style={{ color: "var(--sg-hi)" }}><span className="grid size-7 place-items-center rounded-[9px] text-white" style={{ background: c.tone }}><c.Icon className="size-3.5" /></span>{c.k}<span className="text-[11.5px] font-normal" style={{ color: "var(--sg-mute)" }}>{c.sub}</span></p>
            <p className="mt-2 text-[24px] font-bold" style={{ color: "var(--sg-hi)" }}>{nf(c.stars)} ⭐ <span className="text-[12px] font-normal" style={{ color: "var(--sg-mute)" }}>{usd(c.stars)}</span></p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
              <span><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{nf(c.n)}</b>vente{c.n > 1 ? "s" : ""}</span>
              <span><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{c.n ? `${nf(Math.round(c.stars / c.n))} ⭐` : "—"}</b>panier moyen</span>
              <span><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>conversion</b>{c.conv}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const MODE = {
  ppv: { label: "PPV débloqué", Icon: Lock, tone: "#8B5CF6" },
  tip: { label: "Pourboire", Icon: HandCoins, tone: "#F59E0B" },
  gift: { label: "Cadeau", Icon: Gift, tone: "#EF4444" },
} as const;

/** « Ventes récentes » en direct (Recent Sales de Moby) : mode, fan, modèle, chatteur, montant, date. */
export function RecentSales({ rows, tz }: { rows: Recent[]; tz: string }) {
  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div>
          <p className="sg-card-title">Ventes récentes</p>
          <p className="sg-card-sub">Achats de PPV, pourboires et cadeaux, au fil de l’eau</p>
        </div>
        <span className="flex items-center gap-2 rounded-full px-2.5 py-1 text-[11.5px] font-bold" style={{ background: "rgb(16 185 129 / 0.12)", color: "#10B981" }}><span className="mv-live" />Live</span>
      </div>
      {rows.length ? (
        <div className="flex flex-col gap-1.5">
          {rows.map((r) => {
            const M = MODE[r.kind];
            return (
              <Link key={r.kind + r.id} href={`/conversations?c=${r.accountId}:${r.userId}`} className="mv-pop flex items-center gap-3 rounded-[12px] border px-3 py-2.5 transition-colors hover:border-[var(--sg-line2)]" style={{ borderColor: "var(--sg-line)" }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px]" style={{ background: M.tone + "22", color: M.tone }}><M.Icon className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[13px]" style={{ color: "var(--sg-hi)" }}>{r.fan}</b>
                  <span className="block truncate text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{M.label}{r.kind !== "ppv" && r.label ? ` · ${r.label}` : ""} · {nf(r.stars)} ⭐</span>
                </span>
                <span className="hidden items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-[11.5px] sm:flex" style={{ background: "var(--sg-s2)", color: "var(--sg-text)" }}>
                  <Avatar name={r.model} src={r.hasAvatar ? `/api/tg-file/avatar/${r.accountId}?v=${encodeURIComponent(r.statsAt || "")}` : null} size={18} />{r.model}
                </span>
                <span className="hidden w-[110px] truncate text-[11.5px] md:block" style={{ color: "var(--sg-mute)" }}>{r.chatter ? `par ${r.chatter}` : ""}</span>
                <span className="w-[92px] shrink-0 text-right">
                  <b className="block font-mono text-[13px]" style={{ color: "#10B981" }}>+{nf(r.stars)} ⭐</b>
                  <span className="block text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{when(r.at, tz)}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune vente sur la période.</p>}
    </section>
  );
}
