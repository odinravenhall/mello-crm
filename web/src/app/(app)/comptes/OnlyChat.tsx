"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Bot, Check, ChevronDown, KeyRound, Link2, Loader2, LogOut, RefreshCw, Unlink } from "lucide-react";
import { MelloLogo } from "@/ui/brand";
import { api, Notice, type Account, type Rights } from "./shared";
import { Modal } from "./Tiles";

type Status = { hasKey: boolean; own: boolean; agency: boolean; mode: "session" | "oauth" | "key" | null; since: string | null; email: string | null; org: { name: string | null; balance: number | null } | null; error: string | null };
type Creator = { id: string; name: string; ai: unknown; sync: unknown; username: string | null };

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais");
const norm = (s: string) => s.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();
// Les libellés des chiffres OnlyChat (get_stats sur 30 jours) quand on les connaît ; sinon le nom brut.
const LABEL: Record<string, string> = {
  total: "Total", revenue: "Revenu", aiRevenue: "Revenu de l’IA", aiSales: "Ventes de l’IA", sales: "Ventes", unlockRate: "Taux de déblocage",
  newConversations: "Nouvelles conversations", stars: "Étoiles", "stars.total": "Étoiles", "total.stars": "Étoiles", "total.usd": "Total $",
};

/** Gestion → Comptes → OnlyChat : la clé de l'agence, puis relier cette modèle à sa fiche OnlyChat. */
export function OcModal({ a, rights, back, onClose, reload }: { a: Account; rights: Rights; back?: { k: string; m: string } | null; onClose: () => void; reload: () => void }) {
  const [showKey, setShowKey] = useState(false);
  // « Utiliser un autre compte OnlyChat » : le formulaire de connexion, pour cette modèle seulement.
  const [other, setOther] = useState(false);
  const [st, setSt] = useState<Status | null>(null);
  const [creators, setCreators] = useState<Creator[] | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sess, setSess] = useState<{ email: string; password: string; proxy: string; ticket: string | null; state: string | null; url: string | null; link: string }>(
    { email: "", password: "", proxy: "http://193.30.103.243:12323", ticket: null, state: null, url: null, link: "" },
  );

  const load = useCallback(async () => {
    try {
      const s = await api<Status>(`oc/status/${a.id}`);
      setSt(s);
      setCreators(null);
      if (s.hasKey && !a.oc_creator_id) setCreators(await api<{ creators: Creator[] }>(`oc/creators/${a.id}`).then((r) => r.creators));
    } catch (e) { setErr((e as Error).message); }
  }, [a.id, a.oc_creator_id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!sess.ticket || sess.state !== "waiting") return;
    const id = setInterval(async () => {
      try {
        const j = await api<{ state: string; url?: string | null; error?: string | null }>("oc/session/poll", { ticket: sess.ticket, acc: a.id });
        setSess((p) => ({ ...p, state: j.state, url: j.url ?? p.url }));
        if (j.state === "done") { setSess((p) => ({ ...p, ticket: null })); setOther(false); reload(); await load(); }
        if (j.state === "error") { setErr(j.error || "Connexion échouée"); setSess((p) => ({ ...p, ticket: null })); }
      } catch (e) { setErr((e as Error).message); }
    }, 3000);
    return () => clearInterval(id);
  }, [sess.ticket, sess.state, load, reload, a.id]);

  async function run(k: string, fn: () => Promise<unknown>) {
    setBusy(k); setErr(null);
    try { await fn(); reload(); await load(); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }

  // Compte propre à la modèle : elle revient à celui de l'agence. Compte de l'agence : coupé pour toutes les modèles qui s'en servent.
  const disconnect = () => {
    if (st?.own) {
      if (!confirm(`Déconnecter le compte OnlyChat de ${a.name} ?${st.agency ? " Elle reprendra le compte de l’agence." : ""} Sa liaison à une modèle OnlyChat est retirée.`)) return;
      run("unkey", () => api("oc/session/logout", { acc: a.id }));
      return;
    }
    if (!confirm("Déconnecter le compte OnlyChat de l’agence ? Toutes les modèles qui n’ont pas leur propre compte ne liront plus rien chez OnlyChat.")) return;
    run("unkey", () => (st?.mode === "session" ? api("oc/session/logout", {}) : api("oc/key", { key: "" })));
  };
  const s = a.oc_state;
  const guess = creators?.find((c) => norm(c.name) === norm(a.name) || (a.username && c.username && norm(c.username) === norm(a.username)));
  return (
    <Modal title="OnlyChat" onClose={onClose} wide>
      {!rights.onlychat ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Il faut le droit « OnlyChat » pour relier une modèle.</p> : null}
      {!st && !err ? <p className="mt-4 flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Chargement…</p> : null}

      {back ? (
        <p className="mt-4 rounded-[10px] px-3 py-2 text-[12.5px]" style={back.k === "ok" ? { background: "rgb(52 199 89 / 0.12)", color: "var(--sg-good)" } : { background: "rgb(239 68 68 / 0.12)", color: "var(--sg-neg)" }}>
          {back.k === "ok" ? "Compte OnlyChat relié." : back.k === "refus" ? "Connexion annulée sur OnlyChat." : back.k === "droit" ? "Il faut le droit « Intégrations » pour relier OnlyChat." : "La connexion n’a pas abouti" + (back.m ? " : " + back.m : ".")}
        </p>
      ) : null}

      {st && (!st.hasKey || other || sess.ticket) ? (
        <div className="mt-5 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span className="grid size-14 place-items-center rounded-[16px]" style={{ background: "#0b1020", boxShadow: "0 0 0 1px var(--sg-line2)" }}><MelloLogo size={32} /></span>
            <span className="h-px w-10" style={{ background: "var(--sg-line2)" }} /><i className="size-1.5 rounded-full" style={{ background: "var(--sg-hi)" }} /><span className="h-px w-10" style={{ background: "var(--sg-line2)" }} />
            <span className="grid size-14 place-items-center rounded-[16px]" style={{ background: "linear-gradient(135deg, #ff4d6d, #e11d48)", color: "#fff" }}><Bot className="size-7" /></span>
          </div>
          <p className="mt-4 text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Relier un compte OnlyChat pour {a.name}</p>
          <p className="mt-1 max-w-[400px] text-[13px]" style={{ color: "var(--sg-mute)" }}>Ce compte servira seulement à {a.name} : chaque modèle peut avoir le sien. Avec « Se connecter avec OnlyChat », tu choisis l’organisation sur OnlyChat et tu cliques « Authorize » ; aucun mot de passe ne passe par Mello.</p>
          {other ? <button className="mt-2 text-[12px] font-semibold" style={{ color: "var(--sg-dim)" }} onClick={() => setOther(false)}>Annuler : garder le compte de l’agence</button> : null}
          {rights.ocKey ? (
            <a href={`/api/onlychat/connect?acc=${a.id}&own=1`} className="sq-btn mt-4" style={{ height: 44, paddingInline: 22 }}>Se connecter avec OnlyChat <ArrowRight className="size-4" /></a>
          ) : <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-warn)" }}>Demande à un admin de relier OnlyChat.</p>}
          {rights.ocKey ? (
            <div className="mt-5 w-full rounded-[10px] p-3 text-left" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)" }}>
              <p className="text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>Ou connexion par e-mail et mot de passe</p>
              <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Le navigateur reste chez nous, derrière le proxy. Le mot de passe n’est pas conservé.</p>
              <div className="mt-2 flex flex-col gap-2">
                <input className="sq-field" placeholder="E-mail OnlyChat" autoComplete="off" value={sess.email} onChange={(e) => setSess({ ...sess, email: e.target.value })} />
                <input className="sq-field" type="password" placeholder="Mot de passe" autoComplete="off" value={sess.password} onChange={(e) => setSess({ ...sess, password: e.target.value })} />
                <input className="sq-field font-mono" placeholder="Proxy http://ip:port" autoComplete="off" value={sess.proxy} onChange={(e) => setSess({ ...sess, proxy: e.target.value })} />
                {sess.ticket ? (
                  <div className="rounded-[6px] px-2 py-2 text-[11.5px]" style={{ background: "var(--sg-bg)", color: "var(--sg-mute)" }}>
                    <p>Connexion en cours : {sess.state || "démarrage"}.</p>
                    {sess.url ? <a href={sess.url} target="_blank" rel="noreferrer" className="font-semibold" style={{ color: "var(--sg-acc-soft)" }}>Ouvrir la page de connexion</a> : null}
                    <p className="mt-1">Si OnlyChat envoie un lien de confirmation par e-mail, colle-le ici :</p>
                    <div className="mt-1 flex gap-2">
                      <input className="sq-field" placeholder="https://…" value={sess.link} onChange={(e) => setSess({ ...sess, link: e.target.value })} />
                      <button className="sq-btn" disabled={!sess.link.trim()} onClick={() => run("code", async () => { await api("oc/session/code", { ticket: sess.ticket, link: sess.link, acc: a.id }); setSess({ ...sess, link: "" }); })}>Envoyer</button>
                    </div>
                  </div>
                ) : (
                  <button className="sq-btn" disabled={!sess.email.trim() || !sess.password || !!busy} onClick={() => run("sess", async () => {
                    const r = await api<{ ticket: string }>("oc/session", { email: sess.email, password: sess.password, proxy: sess.proxy, acc: a.id });
                    setSess({ ...sess, ticket: r.ticket, state: "waiting", url: null });
                  })}>
                    {busy === "sess" ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Se connecter
                  </button>
                )}
              </div>
            </div>
          ) : null}
          <p className="mt-3 max-w-[400px] text-[11.5px]" style={{ color: "var(--sg-dim)" }}>OnlyChat crée un accès que tu peux couper quand tu veux (OnlyChat → Account › API Keys). Mello s’en sert seulement pour lire et pour couper ou rallumer l’IA d’un fan : jamais pour écrire aux fans.</p>
          {rights.ocKey ? (
            <button className="mt-4 inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: "var(--sg-dim)" }} onClick={() => setShowKey((v) => !v)}>
              Ou coller une clé API à la place <ChevronDown className="size-3.5" style={{ transform: showKey ? "rotate(180deg)" : undefined }} />
            </button>
          ) : null}
          {rights.ocKey && showKey ? (
            <div className="mt-2 flex w-full gap-2">
              <input className="sq-field font-mono" type="password" autoComplete="off" placeholder="oc_live_…" value={key} onChange={(e) => setKey(e.target.value)} />
              <button className="sq-btn" disabled={!key.trim() || !!busy} onClick={() => run("key", async () => { await api("oc/key", { key, acc: a.id }); setKey(""); setOther(false); })}>
                {busy === "key" ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Enregistrer
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {st?.hasKey && !other && !sess.ticket ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[10px] px-3 py-2.5 text-[12.5px]" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)", color: "var(--sg-mute)" }}>
          <i className="size-2 rounded-full" style={{ background: st.error ? "var(--sg-neg)" : "var(--sg-good)" }} />
          <span className="min-w-0 flex-1">
            <span className="sq-tag mr-1.5" style={{ color: st.own ? "var(--sg-acc)" : "var(--sg-mute)" }}>{st.own ? `Compte de ${a.name}` : "Compte de l’agence"}</span>
            {st.mode === "oauth" ? "Connecté au compte OnlyChat" : st.mode === "session" ? "Connecté par e-mail" : "Relié par clé API"} : <b style={{ color: "var(--sg-hi)" }}>{st.org?.name || st.email || "—"}</b>
            {st.org?.balance != null ? ` · solde ${st.org.balance.toLocaleString("fr-FR")} $` : ""}
            {st.error ? <span className="block" style={{ color: "var(--sg-neg)" }}>{st.error}</span> : null}
          </span>
          {rights.ocKey && !st.own ? <button className="font-semibold" style={{ color: "var(--sg-acc-soft)" }} onClick={() => setOther(true)}>Utiliser un autre compte pour {a.name}</button> : null}
          {rights.ocKey && st.error && st.mode === "oauth" ? <a href={`/api/onlychat/connect?acc=${a.id}${st.own ? "&own=1" : ""}`} className="font-semibold" style={{ color: "var(--sg-acc-soft)" }}>Se reconnecter</a> : null}
          {rights.ocKey ? <button className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--sg-neg)" }} onClick={disconnect}><LogOut className="size-3.5" /> {st.own ? "Déconnecter ce compte" : "Déconnecter (agence)"}</button> : null}
        </div>
      ) : null}

      {st?.hasKey && !other && a.oc_creator_id ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-[6px] p-3" style={{ background: "var(--sg-bg)", border: "1px solid var(--sg-line2)" }}>
            <Link2 className="size-4" style={{ color: "var(--sg-acc)" }} />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{a.name} ↔ {a.oc_creator_name}</p>
              <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>
                Dernière synchro : {when(s?.at)}{s?.fans != null ? ` · ${s.fans} fans lus dans OnlyChat, ${s.matched} retrouvés dans Mello` : ""}
              </p>
            </div>
            <span className="sq-tag" style={{ color: s?.ai ? "var(--sg-good)" : "var(--sg-mute)" }}>{s?.ai ? "IA allumée" : s?.ai === false ? "IA coupée" : "IA ?"}</span>
          </div>
          {s?.error ? <Notice tone="warn">{s.error}</Notice> : null}
          {s?.stats ? (
            <div>
              <p className="sq-label">Sur 30 jours (chiffres d’OnlyChat)</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(s.stats).slice(0, 9).map(([k, v]) => (
                  <div key={k} className="rounded-[5px] px-3 py-2" style={{ background: "rgb(var(--sg-ink) / 0.04)" }}>
                    <p className="font-mono text-[15px] font-bold" style={{ color: "var(--sg-hi)" }}>{v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</p>
                    <p className="truncate text-[11px]" style={{ color: "var(--sg-mute)" }} title={k}>{LABEL[k] ?? k}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <p className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Dans la conversation, la fiche du fan montre si l’IA lui répond, avec un interrupteur pour la couper ou la rallumer.</p>
          {rights.onlychat ? (
            <div className="flex justify-between gap-2">
              <button className="sq-btn" data-kind="ghost" disabled={!!busy} onClick={() => confirm(`Délier ${a.name} d’OnlyChat dans Mello ? (rien ne change dans OnlyChat)`) && run("unlink", () => api("oc/link", { acc: a.id, creator: null }))}>
                <Unlink className="size-4" /> Déconnecter
              </button>
              <button className="sq-btn" disabled={!!busy} onClick={() => run("sync", () => api("oc/sync", { acc: a.id }))}>
                {busy === "sync" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Resynchroniser
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {st?.hasKey && !other && !a.oc_creator_id && rights.onlychat ? (
        <div className="mt-4">
          <p className="sq-label">Quelle modèle OnlyChat (Telegram) est {a.name} ?</p>
          {!creators ? <p className="flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Modèles d’OnlyChat…</p> : null}
          {creators && !creators.length ? <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle Telegram dans ce compte OnlyChat.</p> : null}
          <div className="flex flex-col gap-1">
            {[...(guess ? [guess] : []), ...(creators ?? []).filter((c) => c !== guess)].map((c) => (
              <button key={c.id} className="flex items-center gap-3 rounded-[5px] px-3 py-2.5 text-left hover:brightness-125" style={{ background: "var(--sg-s2)" }} disabled={!!busy}
                onClick={() => run("link" + c.id, () => api("oc/link", { acc: a.id, creator: c.id }))}>
                <span className="flex-1 text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{c.name}{c.username ? <span className="ml-2 font-normal" style={{ color: "var(--sg-mute)" }}>@{c.username}</span> : null}</span>
                {c === guess ? <span className="sq-tag" style={{ color: "var(--sg-acc)" }}>même nom</span> : null}
                {busy === "link" + c.id ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" style={{ color: "var(--sg-mute)" }} />}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
    </Modal>
  );
}

type OcScript = { id: string; name: string; active: boolean | null; folder: string | null; steps: number; preview: string[]; imported: boolean };
type Report = { id: string; ok: boolean; script?: number; steps?: number; missing?: number; error?: string };

/** Gestion → Comptes → Scripts OnlyChat : copier des scripts d'OnlyChat dans les Scripts de Mello (médias dans le coffre). */
export function OcScriptsModal({ a, rights, onClose }: { a: Account; rights: Rights; onClose: () => void }) {
  const [list, setList] = useState<OcScript[] | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [report, setReport] = useState<Report[] | null>(null);
  useEffect(() => {
    if (!a.oc_creator_id || !rights.scriptsEdit) return;
    api<{ scripts: OcScript[] }>(`oc/scripts/${a.id}`).then((r) => setList(r.scripts)).catch((e) => setErr((e as Error).message));
  }, [a.id, a.oc_creator_id, rights.scriptsEdit]);
  const name = (id: string) => list?.find((s) => s.id === id)?.name ?? id;
  return (
    <Modal title="Scripts OnlyChat" onClose={onClose} wide>
      {!a.oc_creator_id ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Relie d’abord {a.name} à OnlyChat (tuile OnlyChat).</p> : null}
      {a.oc_creator_id && !rights.scriptsEdit ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Il faut le droit « Modifier les scripts ».</p> : null}
      {a.oc_creator_id && rights.scriptsEdit ? (
        <>
          <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>
            Les scripts choisis arrivent dans Chatting → Scripts (dossier « OnlyChat »), leurs médias dans le coffre de {a.name} (catégorie « OnlyChat »). Rien n’est envoyé aux fans, rien ne change dans OnlyChat.
          </p>
          {!list && !err ? <p className="mt-4 flex items-center gap-2 text-[13px]" style={{ color: "var(--sg-mute)" }}><Loader2 className="size-4 animate-spin" /> Scripts d’OnlyChat…</p> : null}
          {list && !list.length ? <p className="mt-4 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun script dans OnlyChat pour cette modèle.</p> : null}
          {list?.length && !report ? (
            <div className="sq-scroll mt-3 flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
              {list.map((s) => {
                const on = sel.includes(s.id);
                return (
                  <button key={s.id} className="flex items-start gap-3 rounded-[5px] px-3 py-2.5 text-left" style={{ background: on ? "rgb(var(--sg-acc-rgb) / 0.08)" : "var(--sg-s2)", boxShadow: on ? "inset 0 0 0 1px var(--sg-acc)" : undefined }}
                    onClick={() => setSel((x) => (on ? x.filter((y) => y !== s.id) : [...x, s.id]))}>
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[3px]" style={{ background: on ? "var(--sg-acc)" : "var(--sg-s3)" }}>{on ? <Check className="size-3" style={{ color: "var(--sg-acc-ink)" }} /> : null}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>
                        {s.name}
                        {s.active ? <span className="sq-tag" style={{ color: "var(--sg-good)" }}>actif</span> : null}
                        {s.imported ? <span className="sq-tag">déjà importé</span> : null}
                      </span>
                      <span className="block truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{[s.folder, `${s.steps} étapes`, s.preview[0]].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {report ? (
            <div className="mt-3 flex flex-col gap-1.5">
              {report.map((r) => (
                <p key={r.id} className="text-[12.5px]" style={{ color: r.ok ? "var(--sg-hi)" : "var(--sg-neg)" }}>
                  {r.ok ? "✓" : "✗"} {name(r.id)} {r.ok ? `— ${r.steps} étapes${r.missing ? `, ${r.missing} média${r.missing > 1 ? "s" : ""} à rechoisir` : ""}` : `— ${r.error}`}
                </p>
              ))}
            </div>
          ) : null}
          {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
          <div className="mt-5 flex justify-end gap-2">
            {report ? <a className="sq-btn" href="/scripts">Voir les scripts</a> : (
              <button className="sq-btn" disabled={!sel.length || busy} onClick={async () => {
                setBusy(true); setErr(null);
                try { setReport((await api<{ report: Report[] }>("oc/import", { acc: a.id, ids: sel })).report); } catch (e) { setErr((e as Error).message); }
                setBusy(false);
              }}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Importer {sel.length || ""} script{sel.length > 1 ? "s" : ""}</button>
            )}
          </div>
        </>
      ) : null}
    </Modal>
  );
}
