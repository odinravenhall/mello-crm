"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, Check, Globe, Hand, Loader2, Lock, Pencil, X } from "lucide-react";

export type AgencyValue = {
  name: string;
  tz: string;
  pace: { enabled: boolean; perMin: number; mode: "pause" | "alert" };
  watermark: { enabled: boolean; style: "corner" | "tile" };
};
export type Paused = { id: number; name: string; until: string; minutes: number };

async function post(body: unknown) {
  const r = await fetch("/api/agency", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j;
}

const COMMON = ["Europe/Paris", "Europe/London", "Africa/Antananarivo", "Africa/Porto-Novo", "Africa/Lagos", "Africa/Casablanca", "Asia/Manila", "America/New_York", "UTC"];
const STOPS = [5, 8, 10, 15, 20, 30, 40, 60];

function clock(tz: string) {
  try {
    const time = new Intl.DateTimeFormat("fr-FR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date());
    const off = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value || "";
    return { time, city: tz.split("/").pop()!.replace(/_/g, " "), off };
  } catch {
    return { time: "—", city: tz, off: "" };
  }
}

// Gestion → Agence, comme Moby : grand titre au nom de l'agence, heure de l'agence, rythme d'envoi en curseur, filigrane avec aperçu.
export function AgencyForm({ initial, paused: initialPaused }: { initial: AgencyValue; paused: Paused[] }) {
  const [v, setV] = useState(initial);
  const [paused, setPaused] = useState(initialPaused);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => clock(initial.tz));
  const [editName, setEditName] = useState(false);
  const [name, setName] = useState(initial.name);
  const [tzOpen, setTzOpen] = useState(false);
  const [wmOpen, setWmOpen] = useState(false);
  const [per, setPer] = useState(initial.pace.perMin);

  const zones = useMemo(() => {
    let all: string[] = [];
    try {
      all = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
    } catch {}
    return [...new Set([...COMMON, ...all])];
  }, []);

  useEffect(() => {
    setNow(clock(v.tz));
    const t = setInterval(() => setNow(clock(v.tz)), 20_000);
    return () => clearInterval(t);
  }, [v.tz]);

  async function save(patch: Partial<{ name: string; tz: string; pace: Partial<AgencyValue["pace"]>; watermark: Partial<AgencyValue["watermark"]> }>) {
    setBusy(true);
    setErr(null);
    try {
      const j = await post({ action: "agency", value: patch });
      setV(j.value);
      setName(j.value.name);
      setPer(j.value.pace.perMin);
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function lift(id: number) {
    try {
      await post({ action: "unpause", id });
      setPaused((p) => p.filter((x) => x.id !== id));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  // Curseur : position sur les crans (comme Moby), valeur hors cran affichée telle quelle.
  const idx = STOPS.reduce((best, s, i) => (Math.abs(s - per) < Math.abs(STOPS[best] - per) ? i : best), 0);
  const pct = (idx / (STOPS.length - 1)) * 100;

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <section className="relative overflow-hidden rounded-[22px] px-8 py-7"
        style={{ background: "radial-gradient(90% 160% at 0% 0%, rgb(var(--sg-acc-rgb) / 0.2), transparent 55%), var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
        <i className="absolute left-0 top-6 h-[calc(100%-48px)] w-[3px] rounded-r-full" style={{ background: "var(--sg-acc)" }} />
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-semibold tracking-[0.16em]" style={{ color: "var(--sg-mute)" }}>AGENCE</p>
          <span className="flex h-5 items-center gap-1.5 text-[12px]" style={{ color: err ? "#EF4444" : "var(--sg-mute)" }}>
            {busy ? <><Loader2 className="size-3.5 animate-spin" /> Enregistrement…</> : saved ? <><Check className="size-3.5" style={{ color: "#10B981" }} /> Enregistré</> : err}
          </span>
        </div>
        {editName ? (
          <form className="mt-2 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); setEditName(false); if (name.trim() && name.trim() !== v.name) save({ name: name.trim() }); else setName(v.name); }}>
            <input autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 rounded-[10px] bg-transparent px-2 text-[44px] font-extrabold uppercase leading-tight tracking-tight outline-none"
              style={{ color: "var(--sg-hi)", boxShadow: "inset 0 0 0 1px var(--sg-line2)" }} />
            <button className="sq-btn" type="submit">OK</button>
            <button className="sq-btn" data-kind="ghost" type="button" onClick={() => { setEditName(false); setName(v.name); }}>Annuler</button>
          </form>
        ) : (
          <h1 className="mt-2 flex items-center gap-3 text-[46px] font-extrabold uppercase leading-tight tracking-tight" style={{ color: "var(--sg-hi)" }}>
            {v.name}
            <button onClick={() => setEditName(true)} title="Renommer l’agence" className="grid size-8 place-items-center rounded-[9px] hover:opacity-80" style={{ color: "var(--sg-mute)" }}><Pencil className="size-4" /></button>
          </h1>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative">
            <button onClick={() => setTzOpen(!tzOpen)} className="flex items-center gap-2 rounded-[12px] px-3.5 py-2 text-[13px]" style={{ background: "rgb(var(--sg-ink) / 0.06)", border: "1px solid var(--sg-line)" }} title="Changer le fuseau horaire">
              <Globe className="size-4" style={{ color: "var(--sg-mute)" }} />
              <b style={{ color: "var(--sg-hi)" }}>{now.time}</b>
              <span style={{ color: "var(--sg-mute)" }}>{now.city} · {now.off}</span>
            </button>
            {tzOpen ? (
              <div className="absolute left-0 top-full z-20 mt-2 rounded-[12px] p-3 shadow-xl" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line2)" }}>
                <p className="mb-2 text-[12px]" style={{ color: "var(--sg-mute)" }}>Fuseau horaire de l’agence</p>
                <select className="sq-field" style={{ width: 280 }} value={v.tz} onChange={(e) => { setTzOpen(false); save({ tz: e.target.value }); }} disabled={busy}>
                  {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
                </select>
              </div>
            ) : null}
          </div>
          <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>« Aujourd’hui » commence à minuit, heure de l’agence.</p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        {/* Rythme d'envoi */}
        <section className="rounded-[22px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Rythme d’envoi</p>
              <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>À combien de fans différents un chatteur peut écrire en une minute.</p>
            </div>
            <Toggle on={v.pace.enabled} disabled={busy} onClick={() => save({ pace: { enabled: !v.pace.enabled } })} label="Activer le rythme d’envoi" />
          </div>
          <div style={{ opacity: v.pace.enabled ? 1 : 0.45 }}>
            <div className="mt-5 flex items-end gap-3">
              <span className="text-[68px] font-extrabold leading-none tracking-tight" style={{ color: "var(--sg-hi)" }}>{per}</span>
              <span className="pb-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><b style={{ color: "var(--sg-hi)" }}>fans par minute</b><br />un nouveau fan toutes les {Math.round((60 / per) * 10) / 10} s</span>
            </div>
            <div className="relative mt-6 h-6">
              <div className="absolute left-0 right-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full" style={{ background: "rgb(var(--sg-ink) / 0.12)" }} />
              <div className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ width: `${pct}%`, background: "var(--sg-acc)" }} />
              {STOPS.map((s, i) => (
                <button key={s} disabled={busy || !v.pace.enabled} onClick={() => { setPer(s); save({ pace: { perMin: s } }); }} title={`${s} fans par minute`}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ left: `${(i / (STOPS.length - 1)) * 100}%`, width: i === idx ? 16 : 7, height: i === idx ? 16 : 7, background: i <= idx ? "#fff" : "rgb(var(--sg-ink) / 0.3)", boxShadow: i === idx ? "0 0 0 4px rgb(var(--sg-acc-rgb) / 0.35)" : undefined }} />
              ))}
            </div>
            <div className="relative mt-1 h-4">
              {STOPS.map((s, i) => <span key={s} className="absolute -translate-x-1/2 text-[11.5px]" style={{ left: `${(i / (STOPS.length - 1)) * 100}%`, color: i === idx ? "var(--sg-hi)" : "var(--sg-mute)", fontWeight: i === idx ? 700 : 400 }}>{s}</span>)}
            </div>
            <p className="mt-6 text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}>AU-DELÀ</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Choice on={v.pace.mode === "pause"} disabled={busy || !v.pace.enabled} onClick={() => save({ pace: { mode: "pause" } })} icon={<Hand className="size-4" />} title="Mettre ses envois en pause" sub="5 min, puis 15, puis 60 s’il recommence. Il est prévenu." />
              <Choice on={v.pace.mode === "alert"} disabled={busy || !v.pace.enabled} onClick={() => save({ pace: { mode: "alert" } })} icon={<Bell className="size-4" />} title="Seulement me prévenir" sub="Ses messages partent. Tu reçois ce qu’il a envoyé." />
            </div>
            <p className="mt-3 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Répondre à un fan déjà contacté dans la minute reste toujours possible.</p>
          </div>
          {paused.length ? (
            <div className="mt-4 flex flex-col gap-2 border-t pt-4" style={{ borderColor: "var(--sg-line)" }}>
              <p className="text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}>EN PAUSE MAINTENANT</p>
              {paused.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 text-[13px]">
                  <span><b style={{ color: "var(--sg-hi)" }}>{p.name}</b><span style={{ color: "var(--sg-mute)" }}> · {p.minutes} min, reprise à {new Date(p.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: v.tz })}</span></span>
                  <button className="sq-btn" data-kind="ghost" style={{ height: 30 }} onClick={() => lift(p.id)}>Lever la pause</button>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Filigrane */}
        <section className="flex flex-col rounded-[22px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <p className="text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Filigrane</p>
          <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Le pseudo et l’ID du fan, incrustés dans chaque photo envoyée.</p>
          <div className="relative mb-4 mt-5">
            <Preview style={v.watermark.style} big />
            <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-[8px] px-2 py-1 text-[11.5px] font-semibold"
              style={v.watermark.enabled ? { background: "rgb(16 185 129 / 0.18)", color: "#10B981", border: "1px solid rgb(16 185 129 / 0.4)" } : { background: "rgb(0 0 0 / 0.5)", color: "#ddd", border: "1px solid rgb(255 255 255 / 0.15)" }}>
              <Lock className="size-3" />{v.watermark.enabled ? "Activé" : "Coupé"}
            </span>
          </div>
          <button className="sq-btn mt-auto w-full justify-center" data-kind="ghost" style={{ height: 44, marginTop: "auto" }} onClick={() => setWmOpen(true)}>Régler le filigrane</button>
        </section>
      </div>

      {wmOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setWmOpen(false)}>
          <div className="w-full max-w-[460px] rounded-[20px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Régler le filigrane</p>
                <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Si une photo fuit, on sait quel fan l’a partagée.</p>
              </div>
              <button onClick={() => setWmOpen(false)} className="grid size-8 place-items-center rounded-[9px]" style={{ color: "var(--sg-mute)" }}><X className="size-4" /></button>
            </div>
            <div className="mt-5 flex items-center justify-between rounded-[14px] p-3.5" style={{ background: "rgb(var(--sg-ink) / 0.04)", border: "1px solid var(--sg-line)" }}>
              <span className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Filigrane sur les photos</span>
              <Toggle on={v.watermark.enabled} disabled={busy} onClick={() => save({ watermark: { enabled: !v.watermark.enabled } })} label="Activer le filigrane" />
            </div>
            <p className="mt-5 text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}>STYLE</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["tile", "corner"] as const).map((st) => (
                <button key={st} disabled={busy} onClick={() => save({ watermark: { style: st } })} className="overflow-hidden rounded-[14px] text-left"
                  style={{ border: v.watermark.style === st ? "2px solid var(--sg-acc)" : "2px solid var(--sg-line)" }}>
                  <Preview style={st} />
                  <p className="px-3 py-2 text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{st === "tile" ? "Mosaïque discrète" : "Dans le coin"}</p>
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Photos envoyées et PPV photo. Les vidéos et les vocaux partent sans filigrane pour l’instant.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Toggle({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} className="relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors" style={{ background: on ? "#22C55E" : "rgb(var(--sg-ink) / 0.18)" }}>
      <i className="absolute top-[3px] size-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 25 : 3 }} />
    </button>
  );
}

function Choice({ on, onClick, disabled, icon, title, sub }: { on: boolean; onClick: () => void; disabled?: boolean; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <button onClick={onClick} disabled={disabled} className="relative rounded-[16px] p-4 text-left transition-colors"
      style={on ? { background: "rgb(var(--sg-acc-rgb) / 0.1)", border: "1px solid rgb(var(--sg-acc-rgb) / 0.55)", boxShadow: "0 10px 30px -18px rgb(var(--sg-acc-rgb) / 0.8)" } : { background: "rgb(var(--sg-ink) / 0.03)", border: "1px solid var(--sg-line)" }}>
      {on ? <i className="absolute left-0 top-4 h-[calc(100%-32px)] w-[3px] rounded-r-full" style={{ background: "var(--sg-acc)" }} /> : null}
      <span className="grid size-8 place-items-center rounded-full" style={on ? { background: "var(--sg-acc)", color: "#fff" } : { background: "rgb(var(--sg-ink) / 0.08)", color: "var(--sg-mute)" }}>{icon}</span>
      <p className="mt-3 text-[13.5px] font-bold" style={{ color: on ? "var(--sg-hi)" : "var(--sg-text)" }}>{title}</p>
      <p className="mt-0.5 text-[12px]" style={{ color: "var(--sg-mute)" }}>{sub}</p>
    </button>
  );
}

function Preview({ style, big }: { style: "corner" | "tile"; big?: boolean }) {
  const label = "@pseudo · ID";
  return (
    <div className={`relative w-full overflow-hidden ${big ? "h-[250px] rounded-[16px]" : "h-[110px]"}`}
      style={{ background: "radial-gradient(60% 70% at 80% 15%, #c2185b 0%, transparent 70%), radial-gradient(60% 70% at 10% 95%, #1e40af 0%, transparent 70%), #17171f" }}
      aria-label="Aperçu du filigrane">
      {style === "corner" ? (
        <span className={`absolute bottom-2.5 right-3 font-semibold ${big ? "text-[13px]" : "text-[10px]"}`} style={{ color: "rgb(255 255 255 / 0.8)", textShadow: "0 0 2px rgb(0 0 0 / 0.5)" }}>{label}</span>
      ) : (
        <div className="absolute inset-[-60%] flex rotate-[-30deg] flex-col justify-center gap-4">
          {Array.from({ length: big ? 16 : 10 }, (_, i) => (
            <span key={i} className={`whitespace-nowrap font-semibold ${big ? "text-[12px]" : "text-[9px]"}`} style={{ color: "rgb(255 255 255 / 0.22)", marginLeft: (i % 2) * 50 }}>
              {Array.from({ length: 8 }, () => label).join("    ")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
