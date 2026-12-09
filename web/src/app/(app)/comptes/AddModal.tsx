"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Loader2, QrCode, Smartphone, X } from "lucide-react";
import { api, countryName, CountryCode, Notice, type Account, type Proxy } from "./shared";

type Flow = {
  step: string;
  qr?: string;
  hint?: string | null;
  viaApp?: boolean;
  error: string | null;
  accountId?: number;
  merged?: boolean;
  proxy?: { id: number; country: string };
};
type Stage = "country" | "method" | "connect" | "done";

/** Ajouter (ou reconnecter) un compte : Pays → Méthode → QR code / Numéro → Terminé, comme sur Moby. */
export function AddModal({ account, onClose }: { account?: Account; onClose: () => void }) {
  const keepsIp = !!account?.proxy_id;
  const [stage, setStage] = useState<Stage>(keepsIp ? "method" : "country");
  const [pool, setPool] = useState<Proxy[] | null>(null);
  const [country, setCountry] = useState<string | null>(account?.proxy_country ?? null);
  const [method, setMethod] = useState<"qr" | "phone">("qr");
  const [phone, setPhone] = useState(account?.phone || "");
  const [flowId, setFlowId] = useState<string | null>(null);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const excluded = useRef<number[]>([]);
  const finished = useRef(false);

  useEffect(() => {
    api<{ proxies: Proxy[] }>("proxies")
      .then((j) => {
        setPool(j.proxies);
        if (!country) {
          const first = countries(j.proxies).find((c) => c.free > 0);
          if (first) setCountry(first.code);
        }
      })
      .catch((e) => setErr((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suivi de la connexion en cours (QR renouvelé, code demandé, 2FA, terminé).
  useEffect(() => {
    if (!flowId) return;
    let stop = false;
    const tick = async () => {
      try {
        const f = await api<Flow>("login/" + flowId);
        if (stop) return;
        setFlow(f);
        if (f.step === "done") {
          finished.current = true;
          setStage("done");
          return;
        }
        if (f.step === "error" || f.step === "cancelled") return;
      } catch (e) {
        if (!stop) setFlow({ step: "error", error: (e as Error).message });
        return;
      }
      setTimeout(() => !stop && tick(), 1200);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [flowId]);

  async function cancelCurrent() {
    if (flowId && !finished.current) await api(`login/${flowId}/cancel`, {}).catch(() => {});
    setFlowId(null);
    setFlow(null);
  }

  async function start(m: "qr" | "phone", opts: { prefer?: number } = {}) {
    setBusy(true);
    setErr(null);
    setCode("");
    setPw("");
    try {
      const j = await api<{ flow: string }>("login", {
        accountId: account?.id,
        country,
        method: m,
        phone: m === "phone" ? phone : undefined,
        exclude: excluded.current,
        prefer: opts.prefer,
      });
      setFlow({ step: "connecting", error: null });
      setFlowId(j.flow);
    } catch (e) {
      setErr((e as Error).message);
      setFlow(null);
    } finally {
      setBusy(false);
    }
  }

  async function newCode() {
    const keep = flow?.proxy?.id;
    await cancelCurrent();
    await start(method, { prefer: keep });
  }
  async function changeIp() {
    if (flow?.proxy?.id) excluded.current = [...excluded.current, flow.proxy.id];
    await cancelCurrent();
    await start(method);
  }

  async function sendStep(kind: "code" | "password", value: string) {
    setBusy(true);
    try {
      await api(`login/${flowId}/${kind}`, kind === "code" ? { code: value } : { password: value });
      setFlow((f) => (f ? { ...f, step: "checking", error: null } : f));
    } catch (e) {
      setFlow((f) => (f ? { ...f, error: (e as Error).message } : f));
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    await cancelCurrent();
    onClose();
  }

  const list = pool ? countries(pool) : [];
  const steps = ["Pays", "Méthode", method === "qr" ? "QR code" : "Numéro", "Terminé"];
  const idx = { country: 0, method: 1, connect: 2, done: 3 }[stage];
  const ipLine = flow?.proxy ? `IP n° ${flow.proxy.id} · ${countryName(flow.proxy.country)}` : null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgb(5 7 6 / 0.78)" }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="relative w-full max-w-[520px] rounded-[8px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line2)", boxShadow: "0 30px 80px -30px rgb(0 0 0 / 0.9)" }}>
        <div className="flex items-center gap-3">
          {stage === "connect" ? (
            <button className="sg-icon-btn" title="Retour" onClick={async () => { await cancelCurrent(); setStage("method"); }}>
              <ArrowLeft className="size-4" />
            </button>
          ) : null}
          <h2 className="flex-1 text-[18px] font-semibold" style={{ color: "var(--sg-hi)" }}>{account ? `Reconnecter ${account.name}` : "Ajouter un compte"}</h2>
          <button className="sg-icon-btn" onClick={close} title="Fermer"><X className="size-4" /></button>
        </div>

        <Stepper steps={steps} at={idx} />

        {stage === "country" ? (
          <div className="mt-6 flex flex-col gap-4">
            <div>
              <p className="text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>Connexion Telegram</p>
              <p className="mt-1 text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
                Chaque compte passe par <b style={{ color: "var(--sg-hi)" }}>son propre proxy</b> : une IP dédiée, jamais partagée. Choisis le pays du numéro Telegram.
              </p>
            </div>
            {pool === null ? (
              <div className="flex items-center gap-2 py-6 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement des IP…</div>
            ) : list.length === 0 ? (
              <Notice tone="warn">La réserve d’IP est vide. Ajoute des proxys dans l’onglet <b>Proxys</b>.</Notice>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {list.map((c) => {
                  const on = country === c.code;
                  return (
                    <button
                      key={c.code}
                      disabled={c.free === 0}
                      onClick={() => setCountry(c.code)}
                      className="relative flex flex-col items-center gap-1 rounded-2xl px-3 py-5 transition disabled:opacity-40"
                      style={{
                        background: on ? "color-mix(in srgb, var(--sg-acc) 12%, transparent)" : "rgb(var(--sg-ink) / 0.03)",
                        border: `1.5px solid ${on ? "var(--sg-acc)" : "rgb(var(--sg-ink) / 0.08)"}`,
                      }}
                    >
                      {on ? (
                        <span className="absolute right-3 top-3 grid size-5 place-items-center rounded-[3px]" style={{ background: "var(--sg-acc)", color: "var(--sg-acc-ink)" }}><Check className="size-3" /></span>
                      ) : null}
                      <span className="font-mono text-[22px] font-bold" style={{ color: "var(--sg-hi)" }}>{c.code}</span>
                      <span className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{countryName(c.code)}</span>
                      <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>{c.free === 0 ? "Aucune libre" : `${c.free} disponible${c.free > 1 ? "s" : ""}`}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {err ? <Notice tone="bad">{err}</Notice> : null}
            <button className="sq-btn" style={{ height: 46 }} disabled={!country || !list.find((c) => c.code === country && c.free > 0)} onClick={() => setStage("method")}>
              Suivant <ChevronRight className="size-4" />
            </button>
          </div>
        ) : null}

        {stage === "method" ? (
          <div className="mt-6 flex flex-col gap-3">
            <div>
              <p className="text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>Connexion Telegram</p>
              <p className="mt-1 text-[13px]" style={{ color: "var(--sg-mute)" }}>Choisis comment connecter le compte de la modèle.</p>
            </div>
            {country ? (
              <div className="inline-flex w-fit items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[12.5px]" style={{ background: "rgb(var(--sg-ink) / 0.05)" }}>
                <CountryCode c={country} />
                <b style={{ color: "var(--sg-hi)" }}>{keepsIp ? `IP n° ${account?.proxy_id}` : `Proxy ${countryName(country)}`}</b>
                {!keepsIp ? (
                  <button style={{ color: "var(--sg-mute)" }} onClick={() => setStage("country")}>· Modifier</button>
                ) : null}
              </div>
            ) : null}
            <Option
              icon={<QrCode className="size-5" />}
              title="QR code"
              tag="Recommandé · 30 s"
              text="Scanne le code avec Telegram sur le téléphone. Rapide, sans SMS."
              strong
              onClick={() => { setMethod("qr"); setStage("connect"); start("qr"); }}
            />
            <Option
              icon={<Smartphone className="size-5" />}
              title="Numéro de téléphone"
              text="Code reçu par SMS ou dans Telegram, puis mot de passe si la 2FA est active."
              onClick={() => { setMethod("phone"); setStage("connect"); setFlow(null); setErr(null); }}
            />
          </div>
        ) : null}

        {stage === "connect" ? (
          <div className="mt-6 flex flex-col gap-4">
            {/* Numéro pas encore envoyé */}
            {method === "phone" && !flowId ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); start("phone"); }}>
                <Title t="Numéro du compte" s="Avec l’indicatif du pays." />
                <input className="sq-field text-center text-[16px]" style={{ height: 48 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+33 6 12 34 56 78" inputMode="tel" autoFocus />
                {err ? <Notice tone="bad">{err}</Notice> : null}
                <button className="sq-btn" style={{ height: 46 }} disabled={busy || phone.replace(/\D/g, "").length < 6}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : null} Recevoir le code
                </button>
              </form>
            ) : null}

            {method === "qr" && !flowId && err ? <Notice tone="bad">{err}</Notice> : null}

            {flow && ["connecting", "checking", "saving"].includes(flow.step) ? (
              <div className="flex flex-col items-center gap-3 py-10 text-[13.5px]" style={{ color: "var(--sg-mute)" }}>
                <Loader2 className="size-6 animate-spin" />
                {flow.step === "connecting" ? "Connexion à Telegram par l’IP dédiée…" : flow.step === "checking" ? "Vérification…" : "Enregistrement de la session…"}
              </div>
            ) : null}

            {flow?.step === "qr" && flow.qr ? (
              <>
                <Title t="Scanne le QR code" s="Avec le téléphone de la modèle." center />
                <ol className="flex flex-col gap-2 rounded-2xl px-4 py-3.5 text-[13px]" style={{ background: "rgb(var(--sg-ink) / 0.04)", color: "var(--sg-mute)" }}>
                  <Li n={1}>Ouvre <b style={{ color: "var(--sg-hi)" }}>Telegram</b> sur le téléphone</Li>
                  <Li n={2}>Va dans <b style={{ color: "var(--sg-hi)" }}>Réglages → Appareils</b></Li>
                  <Li n={3}>Touche <b style={{ color: "var(--sg-hi)" }}>Connecter un appareil</b> et vise le code</Li>
                </ol>
                <div className="mx-auto w-[240px] overflow-hidden rounded-[8px] bg-white p-3 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: flow.qr }} />
                <p className="flex items-center justify-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>
                  <Loader2 className="size-3.5 animate-spin" /> En attente du scan…
                </p>
              </>
            ) : null}

            {flow?.step === "code" ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); sendStep("code", code); }}>
                <Title t="Code de connexion" s={flow.viaApp ? "Envoyé dans l’application Telegram, sur un appareil déjà connecté." : "Envoyé par SMS."} />
                <input className="sq-field text-center font-mono text-[20px] tracking-[8px]" style={{ height: 52 }} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoFocus maxLength={8} placeholder="•••••" />
                <button className="sq-btn" style={{ height: 46 }} disabled={code.replace(/\D/g, "").length < 5 || busy}>Valider le code</button>
              </form>
            ) : null}

            {flow?.step === "password" ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); sendStep("password", pw); }}>
                <Title t="Mot de passe 2FA" s={flow.hint ? `Ce compte a une validation en deux étapes. Indice : ${flow.hint}` : "Ce compte a une validation en deux étapes."} />
                <input className="sq-field" style={{ height: 46 }} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="off" />
                <button className="sq-btn" style={{ height: 46 }} disabled={!pw || busy}>Valider</button>
              </form>
            ) : null}

            {flow?.error ? <Notice tone="bad">{flow.error}</Notice> : null}

            {ipLine ? (
              <p className="text-center text-[12px]" style={{ color: "var(--sg-mute)" }}>
                {ipLine}
                {flow && flow.step !== "saving" ? (
                  <>
                    {" · "}
                    <button className="font-semibold" style={{ color: "var(--sg-acc-soft)" }} disabled={busy} onClick={changeIp}>Changer d’IP</button>
                  </>
                ) : null}
              </p>
            ) : null}

            {flow ? (
              <div className="grid grid-cols-2 gap-3">
                <button className="sq-btn" data-kind="ghost" style={{ height: 44 }} onClick={close}>Annuler</button>
                {flow.step === "error" ? (
                  <button className="sq-btn" style={{ height: 44 }} disabled={busy} onClick={newCode}>Réessayer</button>
                ) : method === "qr" ? (
                  <button className="sq-btn" data-kind="ghost" style={{ height: 44 }} disabled={busy || flow.step !== "qr"} onClick={newCode}>Nouveau code</button>
                ) : (
                  <button className="sq-btn" data-kind="ghost" style={{ height: 44 }} disabled={busy} onClick={async () => { await cancelCurrent(); }}>Changer de numéro</button>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {stage === "done" ? (
          <div className="mt-6 flex flex-col items-center gap-3 text-center">
            <span className="grid size-14 place-items-center rounded-[8px]" style={{ background: "rgb(var(--sg-good-rgb) / 0.14)", color: "var(--sg-good)" }}><Check className="size-7" /></span>
            <p className="text-[16px] font-semibold" style={{ color: "var(--sg-hi)" }}>{flow?.merged ? "Session remplacée" : "Compte branché"}</p>
            <p className="text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
              {flow?.merged ? "Ce compte était déjà dans Mello : il repart avec la nouvelle session. " : ""}
              Il apparaît dans ses appareils Telegram sous « Mello CRM »{ipLine ? `, sur l’${ipLine}` : ""}.
            </p>
            <button className="sq-btn mt-2 w-full" style={{ height: 46 }} onClick={onClose}>Terminer</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function countries(pool: Proxy[]) {
  const m = new Map<string, { code: string; free: number; total: number }>();
  for (const p of pool) {
    const c = m.get(p.country) ?? { code: p.country, free: 0, total: 0 };
    c.total++;
    if (!p.account_id && p.ok) c.free++;
    m.set(p.country, c);
  }
  return [...m.values()].sort((a, b) => b.free - a.free || a.code.localeCompare(b.code));
}

function Stepper({ steps, at }: { steps: string[]; at: number }) {
  return (
    <div className="mt-4 flex items-center gap-2">
      {steps.map((s, i) => {
        const done = i < at;
        const on = i === at;
        return (
          <div key={s} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            <span
              className="grid size-6 shrink-0 place-items-center rounded-[4px] font-mono text-[11.5px] font-bold"
              style={{
                background: done ? "var(--sg-acc)" : on ? "transparent" : "rgb(var(--sg-ink) / 0.07)",
                border: on ? "1.5px solid var(--sg-acc)" : "1.5px solid transparent",
                color: done ? "var(--sg-acc-ink)" : on ? "var(--sg-hi)" : "var(--sg-mute)",
              }}
            >
              {done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className="truncate text-[12.5px] font-semibold" style={{ color: on ? "var(--sg-hi)" : "var(--sg-mute)" }}>{s}</span>
            {i < steps.length - 1 ? <span className="h-px min-w-3 flex-1" style={{ background: "rgb(var(--sg-ink) / 0.12)" }} /> : null}
          </div>
        );
      })}
    </div>
  );
}

function Option({ icon, title, tag, text, strong, onClick }: { icon: React.ReactNode; title: string; tag?: string; text: string; strong?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-4 rounded-2xl px-4 py-4 text-left transition hover:brightness-110"
      style={{
        background: strong ? "color-mix(in srgb, var(--sg-acc) 9%, transparent)" : "rgb(var(--sg-ink) / 0.03)",
        border: `1px solid ${strong ? "color-mix(in srgb, var(--sg-acc) 35%, transparent)" : "rgb(var(--sg-ink) / 0.07)"}`,
      }}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={strong ? { background: "var(--sg-acc)", color: "var(--sg-acc-ink)" } : { background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-mute)" }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-[14px] font-semibold" style={{ color: "var(--sg-hi)" }}>
          {title}
          {tag ? <span className="rounded-md px-1.5 py-0.5 text-[11px] font-bold" style={{ color: "var(--sg-acc-soft)", background: "color-mix(in srgb, var(--sg-acc) 16%, transparent)" }}>{tag}</span> : null}
        </span>
        <span className="mt-1 block text-[12.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>{text}</span>
      </span>
      <ChevronRight className="size-4 shrink-0" style={{ color: "var(--sg-mute)" }} />
    </button>
  );
}

function Title({ t, s, center }: { t: string; s: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      <p className="text-[17px] font-semibold" style={{ color: "var(--sg-hi)" }}>{t}</p>
      <p className="mt-1 text-[13px]" style={{ color: "var(--sg-mute)" }}>{s}</p>
    </div>
  );
}

function Li({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="grid size-5 shrink-0 place-items-center rounded-md text-[11px] font-bold" style={{ background: "rgb(var(--sg-ink) / 0.08)", color: "var(--sg-hi)" }}>{n}</span>
      <span>{children}</span>
    </li>
  );
}
