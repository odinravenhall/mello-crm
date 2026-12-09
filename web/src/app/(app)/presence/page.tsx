import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleDollarSign, Clock, Coffee, Gauge, Hourglass, Image as ImageIcon, Link2, Lock, LogIn, MessageSquare, Pause, Percent, Plug, ShoppingBag, User, Zap } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { perModel, presenceOf, scopeOf, shifts, teamList, teamTags } from "@/lib/stats";
import { FilterCard } from "@/ui/stats";
import { nf, usd } from "@/ui/fmt";
import { Avatar } from "../conversations/shared";
import { ActivityChart } from "./ActivityChart";

export const dynamic = "force-dynamic";

const hm = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);

// Statistiques → Présence, comme Moby : on choisit un chatteur, on voit quand il a travaillé et ce qu'il a fait pendant.
export default async function PresencePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("stats.shifts")) redirect("/");
  const sp = await searchParams;
  const s = await scopeOf(sp, me);
  const [models, people, tags] = await Promise.all([perModel(s), teamList(), teamTags()]);
  const who = s.by;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <h1 className="sq-h1">Présence</h1>
        <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Quand chaque chatteur a travaillé, et ce qu’il a fait pendant son shift : messages, médias, ventes.</p>
      </div>
      <FilterCard dflt="today" needChatter period={s.key} fromDay={s.fromDay} toDay={s.toDay} chatters={people} models={models.map((m) => ({ id: m.id, name: m.name }))} tags={tags} />
      {who ? <Detail s={s} userId={who} /> : <Empty s={s} />}
    </div>
  );
}

async function Empty({ s }: { s: Awaited<ReturnType<typeof scopeOf>> }) {
  const list = await shifts(s);
  const per = new Map<number, { name: string; shifts: number; span: number; messages: number; sales: number }>();
  for (const x of list) {
    const p = per.get(x.userId) ?? { name: x.name, shifts: 0, span: 0, messages: 0, sales: 0 };
    p.shifts++;
    p.span += Math.round((new Date(x.end).getTime() - new Date(x.start).getTime()) / 60_000) + 1;
    p.messages += x.messages + x.ppv;
    p.sales += x.sales;
    per.set(x.userId, p);
  }
  return (
    <>
      <section className="grid place-items-center rounded-[18px] px-5 py-14 text-center" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
        <span className="grid size-14 place-items-center rounded-[14px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.12)", color: "var(--sg-acc-soft)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.25)" }}><User className="size-6" /></span>
        <p className="mt-4 font-semibold" style={{ color: "var(--sg-hi)" }}>Choisis un chatteur pour afficher son activité</p>
        <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-dim)" }}>Le choix d’un chatteur est obligatoire</p>
      </section>
      {per.size ? (
        <section className="sg-card">
          <div className="sg-card-head"><div><p className="sg-card-title">Qui était là · {s.label.toLowerCase()}</p><p className="sg-card-sub">Clique sur un nom pour voir son détail</p></div></div>
          <div className="flex flex-col">
            {[...per.entries()].sort((a, b) => b[1].span - a[1].span).map(([id, p]) => (
              <Link key={id} href={`/presence?c=${id}${s.key !== "today" ? (s.key === "custom" ? `&from=${s.fromDay}&to=${s.toDay}` : `&p=${s.key}`) : ""}`} className="flex items-center gap-3 border-t py-2.5 text-[13px] first:border-t-0 first:pt-0 hover:opacity-85" style={{ borderColor: "var(--sg-line)" }}>
                <b className="flex-1 truncate" style={{ color: "var(--sg-hi)" }}>{p.name}</b>
                <span style={{ color: "var(--sg-mute)" }}>{p.shifts} session{p.shifts > 1 ? "s" : ""} · {nf(p.messages)} messages · {nf(p.sales)} vente{p.sales > 1 ? "s" : ""}</span>
                <b className="w-[80px] text-right font-mono" style={{ color: "var(--sg-hi)" }}>{hm(p.span)}</b>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

async function Detail({ s, userId }: { s: Awaited<ReturnType<typeof scopeOf>>; userId: number }) {
  const p = await presenceOf(s, userId);
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: s.tz }) : "—");
  const perHour = p.chatActive >= 5 ? Math.round(p.messages / (p.chatActive / 60)) : null;
  const golden = p.messages ? Math.round((p.paidMedia / p.messages) * 1000) / 10 : 0;
  const conv = p.paidMedia ? Math.round((p.ppvSold / p.paidMedia) * 100) : 0;
  const activePct = p.connected ? Math.min(100, Math.round((p.chatActive / p.connected) * 100)) : 0;
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] p-5"
        style={{ background: "radial-gradient(120% 140% at 0% 0%, rgb(var(--sg-acc-rgb) / 0.14), transparent 55%), var(--sg-s1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.22)" }}>
        <div className="flex items-center gap-3">
          <Avatar name={p.name} src={p.avatar} size={44} />
          <div>
            <p className="text-[18px] font-bold" style={{ color: "var(--sg-hi)" }}>{p.name}</p>
            <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Période : {s.label}</p>
          </div>
        </div>
        <div className="flex gap-2.5">
          <Stamp icon={<Clock className="size-3" />} label="PREMIER MESSAGE" value={fmt(p.first)} sub="Début observé" />
          <Stamp icon={<Hourglass className="size-3" />} label="DERNIER MESSAGE" value={fmt(p.last)} sub="Fin observée" />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Big tone="#3B82F6" icon={<MessageSquare className="size-4" />} label="Messages envoyés" value={nf(p.messages)} sub={perHour == null ? "—" : `${nf(perHour)} / heure active`} />
        <Big tone="#A855F7" icon={<Gauge className="size-4" />} label="Golden ratio" value={`${golden.toLocaleString("fr-FR")} %`} sub={`${nf(p.paidMedia)} PPV payants proposés`} />
        <Big tone="#10B981" icon={<CircleDollarSign className="size-4" />} label="Revenus générés" value={`${nf(p.stars)} ⭐`} sub={`${usd(p.stars)} · ${nf(p.ppvSold)} PPV vendus · ${conv} % de conversion`} />
        <Big tone="#06B6D4" icon={<Plug className="size-4" />} label="Temps connecté" value={hm(p.connected)} sub={`${p.sessions} session${p.sessions > 1 ? "s" : ""} · ${activePct} % actif`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <List title="CONTENU PROPOSÉ" dot="#A855F7" rows={[
          [<ImageIcon key="a" className="size-4" />, "Médias envoyés", "Messages contenant un média", nf(p.ppvProposed)],
          [<ImageIcon key="b" className="size-4" />, "Médias gratuits", "", nf(p.freeMedia)],
          [<Lock key="c" className="size-4" />, "Médias payants", "PPV proposés", nf(p.paidMedia)],
          [<ShoppingBag key="d" className="size-4" />, "PPV vendus", "Médias payants débloqués par les fans", nf(p.ppvSold)],
          [<Percent key="e" className="size-4" />, "Taux de conversion", "PPV vendus / PPV proposés", `${conv} %`],
        ]} />
        <List title="PRÉSENCE & RYTHME" dot="#10B981" rows={[
          [<LogIn key="a" className="size-4" />, "Sessions", "Mello ouvert sur la période (pause de 15 min = nouvelle session)", nf(p.sessions)],
          [<Zap key="b" className="size-4" />, "Temps actif", "Part du temps connecté passée à chatter", `${activePct} %`],
          [<Pause key="c" className="size-4" />, "Temps inactif", "Connecté sans envoyer de message", hm(Math.max(0, p.connected - p.chatActive))],
          [<Gauge key="d" className="size-4" />, "Chatting actif", "Échange soutenu (moins de 3 min entre deux messages)", hm(p.chatActive), true],
          [<Coffee key="e" className="size-4" />, "Chatting inactif", "Cumul des pauses de 3 min ou plus", hm(p.chatIdle)],
          [<Link2 key="f" className="size-4" />, "Créatrices assignées", "", nf(p.models)],
        ]} />
      </div>

      {p.perMinute.length ? <ActivityChart points={p.perMinute} pauses={p.pauses} tz={s.tz} /> : (
        <section className="rounded-[18px] p-6 text-[13px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)", color: "var(--sg-mute)" }}>Aucun message de {p.name} sur la période.</section>
      )}
    </>
  );
}

function Stamp({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[12px] px-3.5 py-2.5" style={{ background: "rgb(var(--sg-ink) / 0.04)", border: "1px solid var(--sg-line)" }}>
      <p className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>{icon}{label}</p>
      <p className="font-mono text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>{value}</p>
      <p className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{sub}</p>
    </div>
  );
}

function Big({ tone, icon, label, value, sub }: { tone: string; icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[16px] p-4" style={{ background: `linear-gradient(160deg, ${tone}1c, transparent 60%), var(--sg-s1)`, border: `1px solid ${tone}33` }}>
      <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}>
        <span className="grid size-8 place-items-center rounded-[9px]" style={{ background: tone + "26", color: tone }}>{icon}</span>{label.toUpperCase()}
      </p>
      <p className="mt-3 text-[30px] font-bold leading-none" style={{ color: tone === "#3B82F6" || tone === "#06B6D4" ? "var(--sg-hi)" : tone }}>{value}</p>
      <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</p>
    </div>
  );
}

function List({ title, dot, rows }: { title: string; dot: string; rows: [React.ReactNode, string, string, string, boolean?][] }) {
  return (
    <section className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <p className="flex items-center gap-2 px-4 py-3 text-[12px] font-bold tracking-[0.1em]" style={{ color: "var(--sg-mute)" }}><i className="size-1.5 rounded-full" style={{ background: dot }} />{title}</p>
      {rows.map(([icon, label, sub, value, strong]) => (
        <div key={label} className="flex items-center gap-3 border-t px-4 py-2.5" style={{ borderColor: "var(--sg-line)" }}>
          <span className="grid size-7 place-items-center rounded-[8px]" style={{ background: "rgb(var(--sg-ink) / 0.05)", color: "var(--sg-mute)" }}>{icon}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{label}</p>
            {sub ? <p className="truncate text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{sub}</p> : null}
          </div>
          <b className={`font-mono ${strong ? "text-[16px]" : "text-[14px]"}`} style={{ color: "var(--sg-hi)" }}>{value}</b>
        </div>
      ))}
    </section>
  );
}
