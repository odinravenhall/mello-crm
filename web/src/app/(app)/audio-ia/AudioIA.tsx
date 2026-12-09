"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, ChevronDown, Download, KeyRound, Layers, Loader2, Mic, Play, Plus, SlidersHorizontal, Smile, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { useCurModel } from "@/ui/model";
import { Modal } from "../comptes/Tiles";
import { api } from "../conversations/shared";

type ModelLite = { id: number; name: string; has_avatar: boolean; stats_at: string | null };
type Settings = { stability: number; similarity: number; style: number; speed: number };
type Status = {
  hasKey: boolean; error: string | null;
  sub: { tier: string; used: number; limit: number; reset: string | null } | null;
  voices: { account_id: number; voice_id: string; name: string | null; settings: Partial<Settings> }[];
};
type Clip = { id: number; text: string; duration: number | null; by_name: string | null; created_at: string; sent_to: string | null; sent_at: string | null };

const DEF: Settings = { stability: 0.45, similarity: 0.8, style: 0.15, speed: 1 };
export const clipUrl = (acc: number, id: number) => `/api/tg-file/voice/${acc}/clip/${id}`;
const nf = (n: number) => n.toLocaleString("fr-FR");

export function AudioIA({ models, canManage, canKey }: { models: ModelLite[]; canManage: boolean; canKey: boolean }) {
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [acc] = useCurModel(models);
  const [cloneFor, setCloneFor] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const load = useCallback(() => api<Status>("voice/status").then((s) => { setSt(s); setErr(null); setN((x) => x + 1); }).catch((e) => setErr((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);
  const voice = st?.voices.find((v) => v.account_id === acc) ?? null;
  const mName = (id: number) => models.find((m) => m.id === id)?.name || "Modèle";

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1">
          <h1 className="sq-h1">Audio IA</h1>
          <p className="mt-1.5 max-w-[520px] text-[13px]" style={{ color: "var(--sg-mute)" }}>La voix de tes modèles, clonée à partir de quelques extraits. Des vocaux en quelques secondes, prêts pour le chatting.</p>
        </div>
        {canManage && st?.hasKey && acc ? <button className="sq-btn" onClick={() => setCloneFor(acc)}><Plus className="size-4" /> Cloner une voix</button> : null}
      </div>
      {err ? <p className="text-[13px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!st && !err ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}
      {st && (!st.hasKey || st.error) ? <KeyCard st={st} canKey={canKey} reload={load} /> : null}

      {st?.hasKey && acc ? (
        voice ? <Studio key={"s" + acc + "-" + n} acc={acc} voice={voice} canManage={canManage} reload={load} /> : (
          <section className="sg-hero-card grid place-items-center py-12 text-center">
            <div className="flex flex-col items-center gap-2">
              <span className="sq-ico grid size-11 place-items-center"><Mic className="size-5" /></span>
              <b className="text-[15px]" style={{ color: "var(--sg-hi)" }}>Pas encore de voix pour {mName(acc)}</b>
              <p className="max-w-[380px] text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Clone sa voix à partir de quelques extraits, ou relie une voix déjà dans ElevenLabs.</p>
              {canManage ? <button className="sq-btn mt-1" onClick={() => setCloneFor(acc)}><Plus className="size-4" /> Cloner une voix</button> : null}
            </div>
          </section>
        )
      ) : null}

      {st?.hasKey ? (
        <div className="grid gap-5 lg:grid-cols-[2fr_3fr]">
          <section className="sg-card">
            <div className="sg-card-head"><p className="sg-card-title">Voix clonées</p><span className="sq-tag">{st.voices.length}</span></div>
            {st.voices.length ? st.voices.map((v) => (
              <div key={v.account_id} className="mb-2 flex items-center gap-3 rounded-[14px] p-3" style={{ border: "1px solid var(--sg-line)" }}>
                <span className="grid size-9 place-items-center rounded-full text-[13px] font-bold text-white" style={{ background: "var(--sg-grad)" }}>{(v.name || mName(v.account_id)).slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <b className="flex items-center gap-2 text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{v.name || mName(v.account_id)} <span className="sq-tag" style={{ color: "var(--sg-acc-soft)" }}>CHATTING</span></b>
                  <span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Prête · {mName(v.account_id)}</span>
                </span>
                {canManage ? <button className="sq-tool" onClick={() => setCloneFor(v.account_id)}>Réglages</button> : null}
              </div>
            )) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucune voix pour l’instant.</p>}
          </section>
          {acc && voice ? <Clips key={"c" + acc + "-" + n} acc={acc} who={voice.name || mName(acc)} /> : <section className="sg-card"><div className="sg-card-head"><p className="sg-card-title">Vocaux générés</p></div><p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Rien pour l’instant.</p></section>}
        </div>
      ) : null}

      {cloneFor ? (
        <Modal title={`Voix de ${mName(cloneFor)}`} onClose={() => setCloneFor(null)} wide>
          <div className="mt-4"><VoiceCard acc={cloneFor} voice={st?.voices.find((v) => v.account_id === cloneFor) ?? null} canManage={canManage} reload={() => { load(); }} /></div>
        </Modal>
      ) : null}
    </div>
  );
}

function KeyCard({ st, canKey, reload }: { st: Status; canKey: boolean; reload: () => void }) {
  const [k, setK] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(key: string) {
    setBusy(true); setErr(null);
    try { await api("voice/key", { key }); setK(""); reload(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const pct = st.sub?.limit ? Math.min(100, Math.round((st.sub.used / st.sub.limit) * 100)) : 0;
  return (
    <section className="sg-card">
      <div className="sg-card-head">
        <div>
          <p className="sg-card-title">ElevenLabs</p>
          <p className="sg-card-sub">{st.hasKey ? (st.error ? st.error : `Offre ${st.sub?.tier ?? "—"} · ${nf(st.sub?.used ?? 0)} / ${nf(st.sub?.limit ?? 0)} caractères ce mois-ci`) : "Pas encore de clé : colle la clé API de ton compte ElevenLabs."}</p>
        </div>
        {st.hasKey && canKey ? <button className="sq-tool" disabled={busy} onClick={() => confirm("Retirer la clé ElevenLabs de Mello ? Les vocaux ne pourront plus être générés.") && save("")}><Trash2 className="size-4" /> Retirer la clé</button> : null}
      </div>
      {st.hasKey && st.sub ? (
        <div className="h-1.5 rounded-[2px]" style={{ background: "var(--sg-s3)" }}><div className="h-full rounded-[2px]" style={{ width: pct + "%", background: pct > 85 ? "var(--sg-warn)" : "var(--sg-acc)" }} /></div>
      ) : null}
      {!st.hasKey ? (
        canKey ? (
          <div className="flex gap-2">
            <input className="sq-field font-mono" type="password" autoComplete="off" placeholder="sk_…" value={k} onChange={(e) => setK(e.target.value)} />
            <button className="sq-btn" disabled={!k.trim() || busy} onClick={() => save(k)}>{busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Enregistrer</button>
          </div>
        ) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Demande à un admin de coller la clé ElevenLabs.</p>
      ) : null}
      {err ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      {!st.hasKey && canKey ? <p className="mt-2 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>La clé est vérifiée auprès d’ElevenLabs puis gardée chiffrée sur le serveur ; elle n’est plus jamais affichée.</p> : null}
    </section>
  );
}

function Slider({ l, v, set, min = 0, max = 1, step = 0.05, hint }: { l: string; v: number; set: (n: number) => void; min?: number; max?: number; step?: number; hint: string }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[12px] font-semibold" style={{ color: "var(--sg-mute)" }}><span>{l}</span><span className="font-mono" style={{ color: "var(--sg-hi)" }}>{v.toFixed(2)}</span></span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} className="w-full" style={{ accentColor: "var(--sg-acc)" }} />
      <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{hint}</span>
    </label>
  );
}

function VoiceCard({ acc, voice, canManage, reload }: { acc: number; voice: Status["voices"][number] | null; canManage: boolean; reload: () => void }) {
  const [mode, setMode] = useState<"pick" | "clone">("pick");
  const [list, setList] = useState<{ id: string; name: string; category: string }[] | null>(null);
  const [samples, setSamples] = useState<{ name: string; file: string; size: number }[]>([]);
  const [cloneName, setCloneName] = useState("");
  const [s, setS] = useState<Settings>({ ...DEF, ...(voice?.settings || {}) });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!canManage || voice) return;
    api<{ voices: { id: string; name: string; category: string }[] }>("voice/voices").then((r) => setList(r.voices)).catch((e) => setErr((e as Error).message));
    api<{ samples: { name: string; file: string; size: number }[] }>(`voice/${acc}/samples`).then((r) => setSamples(r.samples)).catch(() => {});
  }, [acc, canManage, voice]);

  async function run(k: string, fn: () => Promise<unknown>) {
    setBusy(k); setErr(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  async function upload(files: FileList) {
    for (const f of [...files]) {
      await run("up", async () => {
        const r = await fetch(`/api/tg-upload/voice/${acc}/sample?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f, headers: { "content-type": "application/octet-stream" } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Refusé");
        setSamples(j.samples);
      });
    }
  }

  if (voice) {
    return (
      <section className="sg-card">
        <div className="sg-card-head">
          <div><p className="sg-card-title">Voix : {voice.name || "sans nom"}</p><p className="sg-card-sub font-mono">{voice.voice_id}</p></div>
          {canManage ? <button className="sq-tool" disabled={!!busy} onClick={() => confirm("Délier cette voix de la modèle ? (elle reste dans ElevenLabs)") && run("unlink", async () => { await api(`voice/${acc}/link`, {}); reload(); })}><Trash2 className="size-4" /> Délier</button> : null}
        </div>
        {canManage ? (
          <div className="flex flex-col gap-3">
            <Slider l="Stabilité" v={s.stability} set={(n) => setS({ ...s, stability: n })} hint="Bas = plus vivant et variable ; haut = plus régulier." />
            <Slider l="Ressemblance" v={s.similarity} set={(n) => setS({ ...s, similarity: n })} hint="Fidélité à la voix d’origine." />
            <Slider l="Style" v={s.style} set={(n) => setS({ ...s, style: n })} hint="Exagère le ton ; à garder bas." />
            <Slider l="Vitesse" v={s.speed} set={(n) => setS({ ...s, speed: n })} min={0.7} max={1.2} step={0.01} hint="1 = normal." />
            <div className="flex justify-end">
              <button className="sq-btn" disabled={!!busy} onClick={() => run("save", async () => { await api(`voice/${acc}/link`, { voice: voice.voice_id, name: voice.name, settings: s }); reload(); })}>
                {busy === "save" ? <Loader2 className="size-4 animate-spin" /> : null} Enregistrer les réglages
              </button>
            </div>
          </div>
        ) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Voix prête. Les réglages se changent avec le droit « Gérer les voix IA ».</p>}
        {err ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      </section>
    );
  }

  if (!canManage) return <section className="sg-card"><p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Pas encore de voix pour cette modèle.</p></section>;

  return (
    <section className="sg-card">
      <div className="sg-card-head"><div><p className="sg-card-title">Voix de la modèle</p><p className="sg-card-sub">Une voix déjà dans ElevenLabs, ou un clone à partir d’extraits.</p></div></div>
      <div className="sq-segbar mb-3">
        <button className="sq-seg" data-on={mode === "pick"} onClick={() => setMode("pick")}>Choisir une voix</button>
        <button className="sq-seg" data-on={mode === "clone"} onClick={() => setMode("clone")}>Cloner sa voix</button>
      </div>
      {mode === "pick" ? (
        list ? (
          <div className="sq-scroll flex max-h-[300px] flex-col gap-1 overflow-y-auto">
            {list.filter((v) => v.category !== "premade").concat(list.filter((v) => v.category === "premade")).map((v) => (
              <button key={v.id} className="flex items-center gap-2 rounded-[4px] px-3 py-2 text-left text-[13px] hover:brightness-125" style={{ background: "var(--sg-s2)" }} disabled={!!busy}
                onClick={() => run("link", async () => { await api(`voice/${acc}/link`, { voice: v.id, name: v.name, settings: DEF }); reload(); })}>
                <Mic className="size-3.5" style={{ color: v.category === "premade" ? "var(--sg-dim)" : "var(--sg-acc)" }} />
                <span className="flex-1" style={{ color: "var(--sg-hi)" }}>{v.name}</span>
                <span className="sq-tag">{v.category === "cloned" ? "clonée" : v.category === "premade" ? "ElevenLabs" : v.category}</span>
              </button>
            ))}
          </div>
        ) : <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Voix d’ElevenLabs…</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Dépose 1 à 25 extraits audio de sa voix (idéalement 1 à 3 minutes au total, sans musique). Avec son accord : la voix devient utilisable par l’équipe.</p>
          <input ref={pick} type="file" multiple hidden accept="audio/*,video/*" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
          <button className="sq-tool self-start" disabled={!!busy} onClick={() => pick.current?.click()}>{busy === "up" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Ajouter des extraits</button>
          {samples.length ? (
            <div className="flex flex-col gap-1">
              {samples.map((x) => (
                <div key={x.file} className="flex items-center gap-2 text-[12.5px]">
                  <AudioLines className="size-3.5" style={{ color: "var(--sg-mute)" }} />
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                  <span className="font-mono text-[11px]" style={{ color: "var(--sg-dim)" }}>{(x.size / 1e6).toFixed(1)} Mo</span>
                  <button className="sg-icon-btn" onClick={() => run("drop", async () => { const r = await api<{ samples: typeof samples }>(`voice/${acc}/drop`, { file: x.file }); setSamples(r.samples); })}><Trash2 className="size-3.5" /></button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex gap-2">
            <input className="sq-field" placeholder="Nom de la voix (ex. Prénom – Mello)" value={cloneName} onChange={(e) => setCloneName(e.target.value)} />
            <button className="sq-btn" disabled={!samples.length || !cloneName.trim() || !!busy} onClick={() => run("clone", async () => { await api(`voice/${acc}/clone`, { name: cloneName }); reload(); })}>
              {busy === "clone" ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} Cloner
            </button>
          </div>
        </div>
      )}
      {err ? <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
    </section>
  );
}

const PRESETS: [string, string, Settings][] = [
  ["naturel", "Naturel", { stability: 0.45, similarity: 0.8, style: 0.15, speed: 1 }],
  ["douce", "Douce", { stability: 0.6, similarity: 0.85, style: 0.05, speed: 0.95 }],
  ["vivante", "Vivante", { stability: 0.3, similarity: 0.75, style: 0.35, speed: 1.03 }],
];
const TONES: [string, string][] = [["[whispers]", "Chuchoté"], ["[laughs]", "Rire"], ["[sighs]", "Soupir"], ["[excited]", "Excitée"], ["[shy]", "Timide"], ["[sad]", "Triste"], ["[playfully]", "Joueuse"]];

function Studio({ acc, voice, canManage, reload }: { acc: number; voice: Status["voices"][number]; canManage: boolean; reload: () => void }) {
  const [text, setText] = useState("");
  const [model, setModel] = useState<"v2" | "v3">("v2");
  const [menu, setMenu] = useState<null | "q" | "r" | "p" | "t">(null);
  const [s, setS] = useState<Settings>({ ...DEF, ...(voice.settings || {}) });
  const [last, setLast] = useState<Clip | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const saveSettings = async (n: Settings) => { setS(n); if (canManage) await api(`voice/${acc}/link`, { voice: voice.voice_id, name: voice.name, settings: n }).catch((e) => setErr((e as Error).message)); };
  async function gen() {
    setBusy(true); setErr(null);
    try {
      await api(`voice/${acc}/generate`, { text, model });
      const r = await api<{ clips: Clip[] }>(`voice/${acc}/clips`);
      setLast(r.clips[0] ?? null);
      reload();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const pop = (k: "q" | "r" | "p" | "t", label: React.ReactNode, body: React.ReactNode) => (
    <div className="relative">
      <button className="sq-tool" style={{ boxShadow: "inset 0 0 0 1px var(--sg-line2)" }} data-on={menu === k} onClick={() => setMenu(menu === k ? null : k)}>{label}</button>
      {menu === k ? <div className="sg-pop absolute bottom-10 left-0 z-30 w-[260px] p-3">{body}</div> : null}
    </div>
  );
  return (
    <section className="sg-hero-card grid gap-4 p-5 lg:grid-cols-[1fr_260px]">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-[11px] font-semibold tracking-[0.12em]" style={{ color: "var(--sg-dim)" }}>VOIX</p>
        <span className="inline-flex items-center gap-2 self-start rounded-full py-1 pl-1 pr-3 text-[13px] font-semibold" style={{ background: "#fff", color: "#111" }}>
          <span className="grid size-6 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: "var(--sg-grad)" }}>{(voice.name || "V").slice(0, 1)}</span>{voice.name || "Voix"}
        </span>
        <textarea className="sq-field" style={{ height: 130, padding: "12px 14px", resize: "vertical" }} maxLength={2000} placeholder={`Qu’est-ce que ${voice.name || "la voix"} doit dire ?`} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          {pop("q", <><Sparkles className="size-4" /> {model === "v3" ? "Expressive" : "Qualité haute"} <ChevronDown className="size-3.5" /></>, (
            <div className="flex flex-col gap-1">
              {([["v2", "Qualité haute", "Stable, le plus proche de sa voix"], ["v3", "Expressive", "Accepte les tons [rires], [chuchote]…"]] as const).map(([k, l, d]) => (
                <button key={k} className="rounded-[10px] p-2 text-left hover:bg-[var(--sg-s3)]" onClick={() => { setModel(k); setMenu(null); }}>
                  <b className="block text-[13px]" style={{ color: model === k ? "var(--sg-acc-soft)" : "var(--sg-hi)" }}>{l}</b><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>{d}</span>
                </button>
              ))}
            </div>
          ))}
          {pop("r", <><SlidersHorizontal className="size-4" /> Réglages</>, (
            <div className="flex flex-col gap-2">
              <Slider l="Stabilité" v={s.stability} set={(n) => setS({ ...s, stability: n })} hint="Bas = plus vivant." />
              <Slider l="Ressemblance" v={s.similarity} set={(n) => setS({ ...s, similarity: n })} hint="Fidélité à sa voix." />
              <Slider l="Style" v={s.style} set={(n) => setS({ ...s, style: n })} hint="À garder bas." />
              <Slider l="Vitesse" v={s.speed} set={(n) => setS({ ...s, speed: n })} min={0.7} max={1.2} step={0.01} hint="1 = normal." />
              {canManage ? <button className="sq-btn" onClick={() => { saveSettings(s); setMenu(null); }}>Enregistrer</button> : <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Enregistrer demande le droit « Gérer les voix IA ».</p>}
            </div>
          ))}
          {pop("p", <><Layers className="size-4" /> Presets</>, (
            <div className="flex flex-col gap-1">
              {PRESETS.map(([k, l, v]) => <button key={k} className="rounded-[10px] p-2 text-left text-[13px] hover:bg-[var(--sg-s3)]" disabled={!canManage} onClick={() => { saveSettings(v); setMenu(null); }}>{l}</button>)}
            </div>
          ))}
          {pop("t", <><Smile className="size-4" /> Ton</>, (
            <div className="flex flex-wrap gap-1.5">
              {TONES.map(([tag, l]) => <button key={tag} className="sq-chip" onClick={() => { setText((x) => (x ? x + " " : "") + tag + " "); setModel("v3"); setMenu(null); }}>{l}</button>)}
              <p className="mt-1 text-[11px]" style={{ color: "var(--sg-dim)" }}>Passe en « Expressive » pour que le ton soit joué.</p>
            </div>
          ))}
          <span className="ml-auto text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{text.length} / 2000</span>
          <button className="sq-btn" disabled={!text.trim() || busy} onClick={gen}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} Générer le vocal</button>
        </div>
        {err ? <p className="text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      </div>
      <div className="grid place-items-center rounded-[18px] p-4 text-center" style={{ border: "1px solid var(--sg-line)", background: "rgb(var(--sg-ink) / 0.02)" }}>
        {last ? (
          <div className="flex w-full flex-col gap-2">
            <p className="line-clamp-3 text-[12.5px]" style={{ color: "var(--sg-hi)" }}>{last.text}</p>
            <audio src={clipUrl(acc, last.id)} controls autoPlay className="w-full" />
            <a className="sq-tool self-center" href={clipUrl(acc, last.id)} download={`vocal-${last.id}.ogg`}><Download className="size-4" /> Télécharger</a>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <span className="sq-ico grid size-10 place-items-center"><Mic className="size-5" /></span>
            <b className="text-[13px]" style={{ color: "var(--sg-hi)" }}>Ton vocal apparaîtra ici</b>
            <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Écris un texte, puis génère.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Clips({ acc, who }: { acc: number; who: string }) {
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [play, setPlay] = useState<number | null>(null);
  useEffect(() => { api<{ clips: Clip[] }>(`voice/${acc}/clips`).then((r) => setClips(r.clips.slice(0, 10))).catch(() => setClips([])); }, [acc]);
  return (
    <section className="sg-card">
      <div className="sg-card-head"><p className="sg-card-title">Vocaux générés</p><span className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>10 derniers</span></div>
      {clips?.length ? clips.map((c) => (
        <div key={c.id} className="flex items-center gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
          <button className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }} onClick={() => setPlay(play === c.id ? null : c.id)}><Play className="size-3.5" /></button>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-1 text-[13px]" style={{ color: "var(--sg-hi)" }}>{c.text}</span>
            <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{who} · {new Date(c.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{c.by_name ? " · " + c.by_name : ""}{c.sent_at ? " · envoyé" : ""}</span>
            {play === c.id ? <audio src={clipUrl(acc, c.id)} controls autoPlay className="mt-1 h-8 w-full" /> : null}
          </span>
          <a className="sg-icon-btn" href={clipUrl(acc, c.id)} download={`vocal-${c.id}.ogg`} title="Télécharger"><Download className="size-4" /></a>
        </div>
      )) : <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{clips ? "Aucun vocal pour l’instant." : "Chargement…"}</p>}
    </section>
  );
}
