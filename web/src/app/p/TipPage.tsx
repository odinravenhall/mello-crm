"use client";

import { useEffect, useMemo, useState } from "react";

type Info = { name: string; avatar: boolean; usd: number; paid: boolean; paidUsd: number | null; fanUsdPerStar: number };
type Tg = {
  ready?: () => void;
  expand?: () => void;
  initData?: string;
  initDataUnsafe?: { start_param?: string };
  openInvoice?: (url: string, cb?: (status: string) => void) => void;
  HapticFeedback?: { impactOccurred?: (s: string) => void; notificationOccurred?: (s: string) => void };
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
};
const tgApp = (): Tg | null => ((window as unknown as { Telegram?: { WebApp?: Tg } }).Telegram?.WebApp ?? null);

const CHIPS = [5, 20, 50, 100];
const MAX = 1000;
// Curseur jusqu'à 1 000 $, précis sur les petits montants : position (0-100) ↔ dollars, arrondis selon la taille.
const toUsd = (p: number) => {
  const v = 1 + (MAX - 1) * Math.pow(p / 100, 3);
  const step = v < 20 ? 1 : v < 100 ? 5 : v < 500 ? 10 : 50;
  return Math.min(MAX, Math.max(1, Math.round(v / step) * step));
};
const toPos = (usd: number) => 100 * Math.cbrt((usd - 1) / (MAX - 1));

function tokenOf(): string {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.slice(1));
  return q.get("t") || tgApp()?.initDataUnsafe?.start_param || q.get("tgWebAppStartParam") || h.get("tgWebAppStartParam") || "";
}

export function TipPage() {
  const [tok, setTok] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [usd, setUsd] = useState(10);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const app = tgApp();
    app?.ready?.();
    app?.expand?.();
    app?.setHeaderColor?.("#160d14");
    app?.setBackgroundColor?.("#160d14");
    const t = tokenOf();
    setTok(t);
    if (!t) return setErr("Ce lien n’est pas complet.");
    fetch(`/api/tippage/${encodeURIComponent(t)}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Ce lien n’existe plus.");
        setInfo(j);
        setUsd(Math.min(MAX, Math.max(1, Math.round(j.usd || 10))));
        if (j.paid) setDone(true);
      })
      .catch((e) => setErr(e.message));
  }, []);

  const stars = useMemo(() => Math.max(1, Math.round(usd / (info?.fanUsdPerStar || 0.02))), [usd, info]);
  const first = (info?.name || "").split(/\s+/)[0] || "elle";

  async function pay() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    tgApp()?.HapticFeedback?.impactOccurred?.("medium");
    try {
      const r = await fetch(`/api/tippage/${encodeURIComponent(tok)}/pay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usd }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || "Le paiement n’a pas pu s’ouvrir. Réessaie.");
      const app = tgApp();
      if (app?.openInvoice && app.initData) {
        app.openInvoice(j.url, (status) => {
          setBusy(false);
          if (status === "paid") {
            app.HapticFeedback?.notificationOccurred?.("success");
            setDone(true);
          } else if (status === "failed") setErr("Le paiement n’est pas passé. Réessaie.");
        });
      } else {
        // Hors Mini App (navigateur de Telegram) : Telegram ouvre lui-même le paiement.
        window.location.href = j.url;
        setTimeout(() => setBusy(false), 2500);
      }
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const pct = toPos(usd);
  return (
    <main className="tp">
      <style>{CSS}</style>
      <div className="tp-glow" aria-hidden />
      <section className="tp-card">
        <div className="tp-photo">
          {info?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/tippage/${encodeURIComponent(tok)}/avatar`} alt="" />
          ) : (
            <span>{first.slice(0, 1).toUpperCase() || "♥"}</span>
          )}
          <i className={`tp-heart${done ? " tp-heart-done" : ""}`} aria-hidden>
            <Heart />
          </i>
        </div>

        {!info && !err ? <p className="tp-sub">Chargement…</p> : null}

        {info && done ? (
          <>
            <h1 className="tp-title">Merci 💝</h1>
            <p className="tp-sub">{first} a bien reçu ton pourboire{info.paidUsd ? ` de ${info.paidUsd} $` : ""}.<br />Tu es adorable.</p>
            <div className="tp-hearts" aria-hidden>{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ left: `${8 + i * 10.5}%`, animationDelay: `${(i % 4) * 0.35}s` }}>♥</span>)}</div>
          </>
        ) : null}

        {info && !done ? (
          <>
            <h1 className="tp-title">Un petit pourboire pour {first}</h1>
            <p className="tp-sub">Choisis ce que tu veux lui offrir 💕</p>
            <div className="tp-amount"><b>{usd}</b><span>$</span></div>
            <p className="tp-stars">≈ {stars.toLocaleString("fr-FR")} ⭐ Telegram</p>
            <div className="tp-chips">
              {CHIPS.map((v) => (
                <button key={v} type="button" data-on={usd === v} onClick={() => { setUsd(v); tgApp()?.HapticFeedback?.impactOccurred?.("light"); }}>{v} $</button>
              ))}
            </div>
            <input className="tp-range" type="range" min={0} max={100} step={0.1} value={pct} onChange={(e) => setUsd(toUsd(Number(e.target.value)))} style={{ ["--p" as string]: `${pct}%` }} aria-label="Montant en dollars" />
            <button className="tp-pay" type="button" onClick={pay} disabled={busy}>
              {busy ? "Ouverture du paiement…" : <>Envoyer {usd} $ <Heart /></>}
            </button>
            <p className="tp-note">Paiement sécurisé par Telegram, en étoiles.</p>
          </>
        ) : null}

        {err ? <p className="tp-err">{err}</p> : null}
      </section>
    </main>
  );
}

function Heart() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden>
      <path d="M12 21s-7.5-4.6-10-9.3C.4 8.6 2.1 4.5 6 4c2.2-.3 4 .9 6 3 2-2.1 3.8-3.3 6-3 3.9.5 5.6 4.6 4 7.7C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

const CSS = `
.tp{min-height:var(--tg-viewport-stable-height,100dvh);display:flex;align-items:center;justify-content:center;padding:calc(24px + var(--tg-safe-area-inset-top,0px) + var(--tg-content-safe-area-inset-top,0px)) 16px calc(24px + var(--tg-safe-area-inset-bottom,0px) + var(--tg-content-safe-area-inset-bottom,0px));background:#160d14;color:#fff;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;position:relative;overflow:hidden}
.tp-glow{position:absolute;inset:-30% -30% auto;height:80%;background:radial-gradient(closest-side,rgba(255,79,139,.32),transparent);pointer-events:none}
.tp-card{position:relative;width:100%;max-width:380px;text-align:center;padding:28px 22px 22px;border-radius:28px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(8px)}
.tp-photo{position:relative;width:104px;height:104px;margin:0 auto 16px}
.tp-photo img,.tp-photo>span{width:104px;height:104px;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:600;background:#3a1730;box-shadow:0 0 0 3px #160d14,0 0 0 5px #ff4f8b}
.tp-heart{position:absolute;right:-4px;bottom:-2px;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;color:#fff;background:linear-gradient(135deg,#ff7aa8,#ff3d7f);box-shadow:0 0 0 3px #160d14;animation:tp-beat 1.4s ease-in-out infinite}
.tp-heart-done{animation:tp-beat .7s ease-in-out infinite}
@keyframes tp-beat{0%,100%{transform:scale(1)}15%{transform:scale(1.18)}30%{transform:scale(1)}45%{transform:scale(1.12)}}
.tp-title{margin:0;font-size:21px;font-weight:700;letter-spacing:-.01em}
.tp-sub{margin:6px 0 0;font-size:14.5px;line-height:1.5;color:rgba(255,255,255,.7)}
.tp-amount{margin:22px 0 0;display:flex;align-items:baseline;justify-content:center;gap:4px}
.tp-amount b{font-size:64px;line-height:1;font-weight:800;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.tp-amount span{font-size:28px;font-weight:700;color:#ff7aa8}
.tp-stars{margin:6px 0 0;font-size:13px;color:rgba(255,255,255,.55)}
.tp-chips{margin:18px 0 0;display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.tp-chips button{height:36px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#fff;font-size:14px;font-weight:600;cursor:pointer}
.tp-chips button[data-on=true]{background:#ff4f8b;border-color:#ff4f8b}
.tp-range{-webkit-appearance:none;appearance:none;width:100%;margin:22px 0 0;height:6px;border-radius:999px;background:linear-gradient(90deg,#ff4f8b var(--p),rgba(255,255,255,.14) var(--p));outline:none}
.tp-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:4px solid #ff4f8b;cursor:pointer}
.tp-range::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#fff;border:4px solid #ff4f8b;cursor:pointer}
.tp-pay{margin:24px 0 0;width:100%;height:54px;border:0;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:17px;font-weight:700;color:#fff;background:linear-gradient(135deg,#ff7aa8,#ff3d7f);cursor:pointer}
.tp-pay:disabled{opacity:.7}
.tp-note{margin:12px 0 0;font-size:12px;color:rgba(255,255,255,.45)}
.tp-err{margin:14px 0 0;font-size:13.5px;color:#ff8aa5}
.tp-hearts{position:relative;height:70px;margin-top:10px}
.tp-hearts span{position:absolute;bottom:0;color:#ff4f8b;font-size:18px;animation:tp-up 2.4s ease-in infinite;opacity:0}
@keyframes tp-up{0%{transform:translateY(0) scale(.6);opacity:0}20%{opacity:1}100%{transform:translateY(-70px) scale(1.2);opacity:0}}
@media (prefers-reduced-motion:reduce){.tp-heart,.tp-hearts span{animation:none}.tp-hearts span{opacity:1}}
`;
