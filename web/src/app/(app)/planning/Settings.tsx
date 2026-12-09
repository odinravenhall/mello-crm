"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarClock, Check, ChevronRight, Clapperboard, Crown, Dices, Globe, Hand, Hourglass, MousePointerClick, Plus, Recycle, Send, SlidersHorizontal, Timer, Trash2, Undo2 } from "lucide-react";
import { Err, Head, IconTabs, Loading, Page, pl, useAct, usePl, type Moment, type PlSettings } from "./PlUi";

// Planification → Réglages, en 3 onglets comme Moby : Comptes, Rythme (moments, répétitions, général), Avancé (simulation, bienvenue).
export function PlSettingsView({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<{ settings: PlSettings }>("settings");
  if (!data) return <Page><Head title="Réglages" sub="" /><Loading err={err} /></Page>;
  return <Form key={JSON.stringify(data.settings)} s0={data.settings} canEdit={canEdit} reload={reload} />;
}

const COLORS = ["#F5B700", "#1DA1F2", "#8B5CF6", "#6366F1", "#14B8A6", "#EC4899", "#F97316", "#64748B"];
const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return (h || 0) * 60 + (m || 0); };

/** La journée de 0 h à 24 h, colorée par moment (un moment qui passe minuit est coupé en deux). */
function Timeline({ moments }: { moments: Moment[] }) {
  const segs: { l: number; w: number; c: string; name: string }[] = [];
  moments.forEach((m, i) => {
    const a = mins(m.start), b = mins(m.end), c = COLORS[i % COLORS.length];
    if (b > a) segs.push({ l: a, w: b - a, c, name: m.name });
    else { segs.push({ l: a, w: 1440 - a, c, name: m.name }); if (b > 0) segs.push({ l: 0, w: b, c, name: m.name }); }
  });
  return (
    <div>
      <div className="relative h-7 overflow-hidden rounded-[8px]" style={{ background: "var(--sg-s3)" }}>
        {segs.map((x, i) => (
          <span key={i} className="absolute inset-y-0 grid place-items-center overflow-hidden text-[11px] font-semibold text-white" title={x.name}
            style={{ left: `${(x.l / 1440) * 100}%`, width: `${(x.w / 1440) * 100}%`, background: x.c, boxShadow: "inset -2px 0 0 var(--sg-s1)" }}>
            {x.w >= 110 ? x.name : ""}
          </span>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] tabular-nums" style={{ color: "var(--sg-dim)" }}>{[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => <span key={h}>{h}h</span>)}</div>
    </div>
  );
}

function Row({ I, c, title, sub, children }: { I: React.ComponentType<{ className?: string }>; c: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t px-4 py-3 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
      <span className="grid size-8 shrink-0 place-items-center rounded-[9px]" style={{ background: c + "22", color: c }}><I className="size-4" /></span>
      <span className="min-w-0 flex-1"><b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{title}</b>{sub ? <span className="block text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{sub}</span> : null}</span>
      {children}
    </div>
  );
}
const Group = ({ title, children, foot }: { title?: string; children: React.ReactNode; foot?: string }) => (
  <div className="flex flex-col gap-2">
    {title ? <p className="px-1 text-[12.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>{title}</p> : null}
    <div className="overflow-hidden rounded-[14px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>{children}</div>
    {foot ? <p className="px-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{foot}</p> : null}
  </div>
);

function Form({ s0, canEdit, reload }: { s0: PlSettings; canEdit: boolean; reload: () => void }) {
  const [s, setS] = useState(s0);
  const [tab, setTab] = useState<"comptes" | "rythme" | "avance">("comptes");
  const [ok, setOk] = useState(false);
  const [sim, setSim] = useState<{ perDay: number; moments: { name: string; want: number; got: number }[] } | null>(null);
  const act = useAct();
  const perDay = s.moments.reduce((a, m) => a + m.chance / 100, 0);
  const setM = (i: number, p: Partial<Moment>) => setS({ ...s, moments: s.moments.map((m, j) => (j === i ? { ...m, ...p } : m)) });
  const dis = !canEdit || !!act.busy;
  const changed = JSON.stringify(s) !== JSON.stringify(s0);
  const num = (k: keyof PlSettings, unit: string, w = 70) => (
    <span className="flex items-center gap-2"><input type="number" className="sq-field text-right" style={{ width: w, height: 34 }} value={s[k] as number} disabled={dis} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} /><span className="w-[68px] text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{unit}</span></span>
  );
  const link = (href: string) => <Link href={href} className="sg-icon-btn"><ChevronRight className="size-4" /></Link>;
  return (
    <Page>
      <Head title="Réglages" sub="" info="Le rythme des publications. Tout part du compte Telegram de chaque modèle : pas de compte de publication ni de bot à brancher.">
        {ok ? <span className="sq-wait" data-tone="good"><Check className="mr-1 size-3" />Enregistré</span> : changed ? <span className="sq-wait" data-tone="warn">● Modifications non enregistrées</span> : null}
        {canEdit && tab !== "comptes" ? <button className="sq-btn" disabled={dis || !changed} onClick={() => act.run("s", () => pl("settings", s)).then((r) => { if (r) { setOk(true); setTimeout(() => setOk(false), 1500); reload(); } })}>Enregistrer</button> : null}
      </Head>
      <IconTabs value={tab} onChange={setTab} tabs={[{ k: "comptes", l: "Comptes", I: Send }, { k: "rythme", l: "Rythme", I: CalendarClock }, { k: "avance", l: "Avancé", I: SlidersHorizontal }]} />
      <Err text={act.err} />

      {tab === "comptes" ? (
        <Group foot="Touche un compte pour le régler.">
          <Row I={Crown} c="#8B5CF6" title="Compte de publication" sub="Le compte Telegram de chaque modèle : rien à brancher en plus">{link("/planning-modeles")}</Row>
          <Row I={MousePointerClick} c="#6366F1" title="Bot des boutons" sub="Pas nécessaire : Mello publie sans bot" />
          <Row I={Hand} c="#EC4899" title="Comptes de bienvenue" sub="Le message privé part du compte de la modèle">{link("/bienvenue")}</Row>
        </Group>
      ) : null}

      {tab === "rythme" ? (
        <>
          <div className="flex flex-col gap-2">
            <p className="flex items-center justify-between px-1 text-[12.5px] font-semibold" style={{ color: "var(--sg-mute)" }}>Moments de la journée<span className="font-normal">≈ <b style={{ color: "var(--sg-hi)" }}>{Math.round(perDay * 10) / 10}</b> post{perDay >= 2 ? "s" : ""} par jour</span></p>
            <Timeline moments={s.moments} />
          </div>
          <Group>
            {s.moments.map((m, i) => (
              <div key={i} className="group flex flex-wrap items-center gap-2 border-t px-4 py-2.5 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
                <i className="size-2 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                <input className="sq-field" style={{ width: 120, height: 34, background: "transparent", borderColor: "transparent", fontWeight: 600 }} value={m.name} disabled={dis} onChange={(e) => setM(i, { name: e.target.value })} />
                <input type="time" className="sq-field" style={{ width: 110, height: 34 }} value={m.start} disabled={dis} onChange={(e) => setM(i, { start: e.target.value })} />
                <span style={{ color: "var(--sg-dim)" }}>–</span>
                <input type="time" className="sq-field" style={{ width: 110, height: 34 }} value={m.end} disabled={dis} onChange={(e) => setM(i, { end: e.target.value })} />
                <span className="w-8 text-[11px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>{m.end <= m.start ? "+1 j" : ""}</span>
                <span className="flex-1" />
                <input type="number" min={0} max={100} className="sq-field text-right" style={{ width: 70, height: 34 }} value={m.chance} disabled={dis} onChange={(e) => setM(i, { chance: Number(e.target.value) })} />
                <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>%</span>
                {canEdit && s.moments.length > 1 ? <button className="sg-icon-btn opacity-0 transition-opacity group-hover:opacity-100" title="Retirer ce moment" onClick={() => setS({ ...s, moments: s.moments.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button> : <span className="w-8" />}
              </div>
            ))}
          </Group>
          {canEdit && s.moments.length < 8 ? (
            <div className="-mt-2 flex gap-2">
              <button className="sq-tool" style={{ color: "var(--sg-acc-soft)" }} onClick={() => setS({ ...s, moments: [...s.moments, { key: "", name: "Moment", start: "12:00", end: "13:00", chance: 50 }] })}><Plus className="size-4" /> Ajouter un moment</button>
              {!s.moments.some((m) => m.name.toLowerCase() === "nuit") ? <button className="sq-tool" style={{ color: "var(--sg-acc-soft)" }} onClick={() => setS({ ...s, moments: [...s.moments, { key: "nuit", name: "Nuit", start: "00:00", end: "05:00", chance: 30 }] })}><Plus className="size-4" /> Ajouter « nuit »</button> : null}
            </div>
          ) : null}
          <Group title="Répétitions" foot="Un post publié ne revient pas tant qu’il est visible dans le canal.">
            <Row I={Recycle} c="#10B981" title="Auto-delete des canaux" sub="Un post est retiré du canal après ce délai (0 = jamais)">{num("autoDeleteDays", "jours")}</Row>
            <Row I={Undo2} c="#F5A623" title="Retour après suppression" sub="Délai avant qu’un post retiré puisse revenir">{num("backAfterDays", "jours")}</Row>
            <Row I={Clapperboard} c="#EC4899" title="Story du jour" sub="Une story par jour au plus, si la modèle en a en banque">{num("storyChance", "%")}</Row>
          </Group>
          <Group title="Général">
            <Row I={CalendarClock} c="#6366F1" title="Création du planning" sub="Heure du tirage de la journée">
              <input type="time" className="sq-field" style={{ width: 110, height: 34 }} value={s.drawAt} disabled={dis} onChange={(e) => setS({ ...s, drawAt: e.target.value })} />
            </Row>
            <Row I={Globe} c="#14B8A6" title="Fuseau horaire" sub="Celui de l’agence">{<Link href="/agence" className="sq-tool">Gestion → Agence</Link>}</Row>
          </Group>
        </>
      ) : null}

      {tab === "avance" ? (
        <>
          <Group title="Simuler 50 000 jours" foot="Des petits écarts (moins de 1 %) sont normaux : c’est le hasard. Un gros écart signale un réglage à revoir.">
            <div className="flex flex-col gap-3 p-4">
              <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Vérifie que le tirage au hasard respecte bien tes pourcentages (réglages enregistrés), sans rien publier.</p>
              <button className="sq-btn self-start" disabled={!!act.busy} onClick={() => act.run("sim", async () => setSim(await pl("simulate")))}><BarChart3 className="size-4" /> Simuler 50 000 jours</button>
              {sim ? (
                <div className="flex flex-col gap-1.5 text-[13px]" style={{ color: "var(--sg-text)" }}>
                  <b style={{ color: "var(--sg-hi)" }}>{Math.round(sim.perDay * 100) / 100} posts par jour en moyenne</b>
                  {sim.moments.map((m, i) => (
                    <div key={m.name} className="flex items-center gap-2">
                      <i className="size-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="w-24">{m.name}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--sg-s3)" }}><span className="block h-full rounded-full" style={{ width: `${m.got}%`, background: COLORS[i % COLORS.length] }} /></span>
                      <span className="w-[150px] text-right text-[12px] tabular-nums" style={{ color: "var(--sg-mute)" }}>voulu {m.want} % · obtenu {m.got} %</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </Group>
          <Group title="Bienvenue">
            <Row I={Timer} c="#1DA1F2" title="Pause entre deux messages" sub="Par modèle, pour ne pas écrire trop vite">{num("welcomeGapSec", "secondes")}</Row>
            <Row I={Hourglass} c="#F97316" title="Maximum par jour" sub="Par modèle, sur 24 h glissantes">{num("welcomeMaxDay", "messages")}</Row>
          </Group>
          <p className="flex items-center gap-1.5 px-1 text-[11.5px]" style={{ color: "var(--sg-dim)" }}><Dices className="size-3.5" /> Le tirage d’une journée se lance modèle par modèle depuis le Planning (bouton « Tirer »).</p>
        </>
      ) : null}
    </Page>
  );
}
