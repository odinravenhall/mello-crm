"use client";

import { useState } from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api, countryName, CountryCode, Notice, type Proxy } from "./shared";

type Result = { line: string; ok: boolean; error?: string; id?: number; country?: string; ip?: string; ms?: number };

/** La réserve d'IP : une IP sert à un seul compte. Le pays est trouvé tout seul à partir de l'IP de sortie. */
export function Proxies({ list, reload }: { list: Proxy[] | null; reload: () => void }) {
  const [text, setText] = useState("");
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function add() {
    setBusy("add");
    setErr(null);
    setResults(null);
    try {
      const j = await api<{ results: Result[] }>("proxies", { text, country: country || undefined });
      setResults(j.results);
      if (j.results.every((r) => r.ok)) setText("");
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function act(p: Proxy, what: "test" | "remove") {
    if (what === "remove" && !confirm(`Retirer l’IP n° ${p.id} (${p.label}) de la réserve ?`)) return;
    setBusy(what + p.id);
    setErr(null);
    try {
      const j = await api<{ ok?: boolean; error?: string }>(`proxies/${p.id}/${what}`, {});
      if (what === "test" && j.ok === false) setErr(`IP n° ${p.id} : ${j.error}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const free = list?.filter((p) => !p.account_id && p.ok).length ?? 0;
  const lines = text.split(/\n/).filter((l) => l.trim()).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="sg-card flex flex-col gap-3">
        <div>
          <p className="sg-card-title">Ajouter des IP</p>
          <p className="sg-card-sub">
            Une par ligne, au format <span className="font-mono">ip:port:utilisateur:motdepasse</span> (SOCKS5). Chaque IP est testée, et son pays est trouvé tout seul.
          </p>
        </div>
        <textarea
          className="sq-field font-mono"
          style={{ height: 110, padding: "10px 12px", resize: "vertical" }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"193.30.103.117:12323:utilisateur:motdepasse\n…"}
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select className="sq-field" style={{ width: "auto" }} value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Pays : trouvé tout seul</option>
            {["FR", "US", "GB", "DE", "ES", "IT", "BE", "CH", "CA", "NL", "PT"].map((c) => (
              <option key={c} value={c}>{countryName(c)}</option>
            ))}
          </select>
          <span className="flex-1" />
          <button className="sq-btn" disabled={!lines || busy === "add"} onClick={add}>
            {busy === "add" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {busy === "add" ? `Test de ${lines} IP…` : `Ajouter ${lines > 1 ? lines + " IP" : "l’IP"}`}
          </button>
        </div>
        {results ? (
          <div className="flex flex-col gap-1.5">
            {results.map((r, i) => (
              <p key={i} className="text-[12.5px]" style={{ color: r.ok ? "var(--sg-good)" : "var(--sg-neg)" }}>
                <span className="font-mono">{r.line}</span> — {r.ok ? `IP n° ${r.id} · ${countryName(r.country)} · ${r.ms} ms` : r.error}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {err ? <Notice tone="bad">{err}</Notice> : null}

      <div className="sg-card">
        <div className="sg-card-head">
          <div>
            <p className="sg-card-title">Réserve</p>
            <p className="sg-card-sub">{list ? `${list.length} IP · ${free} libre${free > 1 ? "s" : ""}` : "…"}</p>
          </div>
        </div>
        {!list ? (
          <Loader2 className="size-4 animate-spin" />
        ) : list.length === 0 ? (
          <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune IP pour l’instant.</p>
        ) : (
          <div className="flex flex-col">
            {list.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 border-t py-2.5 text-[13px] first:border-t-0" style={{ borderColor: "rgb(var(--sg-ink) / 0.06)" }}>
                <span className="w-14 font-semibold" style={{ color: "var(--sg-hi)" }}>n° {p.id}</span>
                <CountryCode c={p.country} />
                <span className="font-mono text-[12px]" style={{ color: "var(--sg-mute)" }}>{p.label}</span>
                <span className="flex-1" />
                {!p.ok ? (
                  <span className="text-[12px]" style={{ color: "var(--sg-neg)" }} title={p.error || ""}>Ne répond pas</span>
                ) : p.account_id ? (
                  <span className="text-[12px]" style={{ color: "var(--sg-hi)" }}>{p.account_name ?? "Connexion en cours"}</span>
                ) : (
                  <span className="text-[12px]" style={{ color: "var(--sg-good)" }}>Libre</span>
                )}
                <button className="sg-icon-btn" title="Tester" disabled={!!busy} onClick={() => act(p, "test")}>
                  {busy === "test" + p.id ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                </button>
                <button className="sg-icon-btn" title={p.account_id ? "Sert à un compte" : "Retirer"} disabled={!!busy || !!p.account_id} onClick={() => act(p, "remove")} style={p.account_id ? { opacity: 0.3 } : undefined}>
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
