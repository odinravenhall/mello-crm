"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Dices, Loader2, Send, Trash2, Users } from "lucide-react";
import { Modal } from "../comptes/Tiles";
import { Dot, Empty, Err, Head, Loading, Page, TYPE_LABEL, pl, useAct, usePl, type Moment, type PlModel } from "./PlUi";

type Post = {
  id: number; account_id: number; day: string; moment: string; at: string; kind: "post" | "story"; type: string | null; text: string | null;
  status: "planned" | "sending" | "sent" | "failed" | "skipped"; error: string | null; sent_at: string | null; deleted_at: string | null; delete_at: string | null;
};
type Plan = { tz: string; today: string; start: string; auto: boolean; drawAt: string; moments: Moment[]; posts: Post[]; models: PlModel[] };

const STATUS: Record<Post["status"], [string, "good" | "warn" | "bad" | undefined]> = {
  planned: ["Prévu", undefined], sending: ["En cours", "warn"], sent: ["Publié", "good"], failed: ["Échec", "bad"], skipped: ["Annulé", undefined],
};
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

// Planification → Planning : les 7 prochains jours, modèle par modèle.
export function Planning({ canEdit }: { canEdit: boolean }) {
  const [day, setDay] = useState<string | null>(null);
  const { data, err, reload } = usePl<Plan>("plan");
  const act = useAct();
  const [open, setOpen] = useState<Post | null>(null);
  const [pubFor, setPubFor] = useState(false);
  if (!data) return <Page><Head title="Planning" sub="Chaque jour, un planning tiré au hasard pour chaque modèle." /><Loading err={err} /></Page>;
  const d = day || data.today;
  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: data.tz });
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.start, i));
  const posts = data.posts.filter((p) => p.day === d);
  const mName = (k: string) => (k === "story" ? "Story" : data.moments.find((m) => m.key === k)?.name || k);

  return (
    <Page wide>
      <Head title="Planning" sub="Ce qui va être publié sur tes canaux, jour par jour."
        info={`Chaque jour à ${data.drawAt} (${data.tz}), un planning est tiré au hasard pour chaque modèle : pour chaque moment, elle poste selon la chance réglée, un message tiré parmi ceux qui la visent. Clique sur un post pour le voir, le modifier, le publier tout de suite ou l’annuler.`}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2.5 rounded-full py-1.5 pl-3.5 pr-2 text-[13px] font-semibold"
            style={data.auto ? { background: "rgb(52 199 89 / 0.1)", border: "1px solid rgb(52 199 89 / 0.35)", color: "var(--sg-good)" } : { background: "rgb(245 158 11 / 0.1)", border: "1px solid rgb(245 158 11 / 0.35)", color: "#F5A623" }}>
            <i className={`size-1.5 rounded-full ${data.auto ? "mv-respire" : ""}`} style={{ background: "currentColor" }} />
            {data.auto ? "Publication auto allumée" : "Publication auto coupée"}
            <button className="sq-switch" data-on={data.auto} disabled={!canEdit || !!act.busy}
              onClick={() => { if (!data.auto && !confirmAuto()) return; act.run("auto", () => pl("settings", { auto: !data.auto })).then(reload); }} />
          </label>
          {canEdit ? <button className="sq-btn" disabled={!data.models.length} onClick={() => setPubFor(true)}><Send className="size-4" /> Publier maintenant</button> : null}
        </div>
      </Head>
      <Err text={act.err} />

      <SetupBanner models={data.models} />

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {days.map((x) => {
          const n = data.posts.filter((p) => p.day === x && p.status !== "skipped").length;
          const on = x === d;
          const dt = new Date(x + "T12:00:00");
          return (
            <button key={x} onClick={() => setDay(x)} className="mv-lift flex flex-col items-start rounded-[14px] px-3 py-2.5 text-left transition-colors"
              style={on ? { background: "var(--sg-acc)", color: "#fff", boxShadow: "0 10px 30px -12px rgb(var(--sg-acc-rgb) / 0.8)" } : { background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
              <span className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ opacity: on ? 0.85 : 1, color: on ? undefined : "var(--sg-mute)" }}>{x === data.today ? "Auj." : dt.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span>
              <span className="text-[24px] font-bold leading-tight tabular-nums" style={{ color: on ? "#fff" : "var(--sg-hi)" }}>{dt.getDate()}</span>
              <span className="text-[11px] font-semibold" style={{ color: on ? "rgb(255 255 255 / 0.85)" : n ? "var(--sg-good)" : "#F5A623" }}>{n ? `${n} post${n > 1 ? "s" : ""}` : x < data.today ? "Rien" : "À créer"}</span>
            </button>
          );
        })}
      </div>

      {(() => {
        const n = posts.filter((p) => p.status !== "skipped").length, sent = posts.filter((p) => p.status === "sent").length;
        const label = new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
        return (
          <div>
            <h2 className="text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>{label.charAt(0).toUpperCase() + label.slice(1)}</h2>
            <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{n ? `${n} post${n > 1 ? "s" : ""} prévu${n > 1 ? "s" : ""}${sent ? ` · ${sent} publié${sent > 1 ? "s" : ""}` : ""}` : d < data.today ? "Rien de publié ce jour-là" : "Pas encore créé"}</p>
          </div>
        );
      })()}

      {!data.models.length ? (
        <Empty icon={Users} title="Aucune modèle pour l’instant" text="Ajoute une modèle et son canal : son planning apparaîtra ici chaque jour." action={{ label: "Ajouter une modèle", href: "/planning-modeles" }} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.models.map((m) => {
            const mine = posts.filter((p) => p.account_id === m.id);
            return (
              <section key={m.id} className="sg-card flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Dot tone={m.tone} />
                  <b className="flex-1 truncate text-[14px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                  {m.paused ? <span className="sq-wait" data-tone="warn">en pause</span> : null}
                  {canEdit && d >= data.today ? (
                    <button className="sq-tool" disabled={!!act.busy} title={mine.length ? "Retirer les posts prévus et tirer à nouveau" : "Tirer la journée maintenant"}
                      onClick={() => act.run("draw" + m.id, () => pl(`model/${m.id}/draw`, { day: d, replace: mine.length > 0 })).then(reload)}>
                      {act.busy === "draw" + m.id ? <Loader2 className="size-4 animate-spin" /> : <Dices className="size-4" />}{mine.length ? "Retirer" : "Tirer"}
                    </button>
                  ) : null}
                </div>
                {m.problems.length ? <p className="text-[12px]" style={{ color: "var(--sg-warn)" }}>{m.problems.join(" · ")}</p> : null}
                {mine.length ? mine.map((p) => (
                  <button key={p.id} className="flex items-start gap-3 rounded-[8px] p-2.5 text-left hover:bg-[var(--sg-s3)]" style={{ border: "1px solid var(--sg-line)", opacity: p.status === "skipped" ? 0.5 : 1 }} onClick={() => setOpen(p)}>
                    <span className="w-[52px] shrink-0">
                      <b className="block font-mono text-[13px]" style={{ color: "var(--sg-hi)" }}>{fmt(p.at)}</b>
                      <span className="text-[11px]" style={{ color: "var(--sg-dim)" }}>{mName(p.moment)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="sq-tag">{TYPE_LABEL[p.type || "simple"] || p.type}</span>
                        <span className="sq-wait" data-tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</span>
                        {p.deleted_at ? <span className="sq-tag">retiré du canal</span> : null}
                      </span>
                      <span className="mt-1 line-clamp-2 block text-[12.5px]" style={{ color: "var(--sg-text)" }}>{p.text || "—"}</span>
                    </span>
                  </button>
                )) : <p className="py-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{d === data.today || d < data.today ? "Rien de prévu ce jour-là." : `Tirage le ${new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "long" })} à ${data.drawAt}.`}</p>}
              </section>
            );
          })}
        </div>
      )}

      {open ? <PostModal post={open} tz={data.tz} canEdit={canEdit} model={data.models.find((m) => m.id === open.account_id)} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} /> : null}
      {pubFor ? (
        <Modal title="Publier maintenant" onClose={() => setPubFor(false)}>
          <p className="mt-3 text-[13px]" style={{ color: "var(--sg-mute)" }}>Le prochain post prévu de la modèle part tout de suite dans ses canaux cochés, même si la publication auto est coupée.</p>
          <div className="mt-4 flex flex-col gap-1.5">
            {data.models.map((m) => (
              <button key={m.id} className="flex items-center gap-2 rounded-[8px] p-2.5 text-left hover:bg-[var(--sg-s3)]" style={{ border: "1px solid var(--sg-line)" }} disabled={!!act.busy}
                onClick={() => act.run("pub" + m.id, () => pl(`model/${m.id}/publish`, {})).then((ok) => { if (ok) { setPubFor(false); reload(); } })}>
                <Dot tone={m.tone} /><b className="flex-1 text-[13.5px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b>
                {act.busy === "pub" + m.id ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </button>
            ))}
          </div>
          <div className="mt-3"><Err text={act.err} /></div>
        </Modal>
      ) : null}
    </Page>
  );
}

/** Le bandeau de démarrage : anneau de progression et prochaine étape, tant que tout n'est pas prêt. */
function SetupBanner({ models }: { models: PlModel[] }) {
  const steps = [
    { ok: models.length > 0, t: "Ajoute ta première modèle", d: "Chaque modèle a son canal, sa galerie et son lien de contact." },
    { ok: models.some((m) => m.channels.length > 0), t: "Coche un canal", d: "Les posts partent dans les canaux cochés de la modèle." },
    { ok: models.some((m) => !!m.contactLine || !!m.contactUsername), t: "Ajoute la ligne contact", d: "Elle suit chaque message promo pour amener les abonnés en privé." },
    { ok: models.some((m) => m.bank.media + m.bank.voice + m.bank.round > 0), t: "Remplis la galerie", d: "Photos, vidéos, vocaux et notes vidéo où les posts piochent." },
    { ok: models.length > 0 && models.every((m) => m.tone === "good"), t: "Règle les modèles restantes", d: "Chaque modèle doit être au vert pour publier." },
  ];
  const done = steps.filter((x) => x.ok).length;
  const next = steps.find((x) => !x.ok);
  if (!next) return null;
  const r = 15, c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3.5 rounded-[14px] px-4 py-3" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <span className="relative grid size-[38px] shrink-0 place-items-center">
        <svg viewBox="0 0 38 38" className="absolute inset-0 -rotate-90"><circle cx="19" cy="19" r={r} fill="none" stroke="var(--sg-line2)" strokeWidth="2.5" />
          <circle cx="19" cy="19" r={r} fill="none" stroke="var(--sg-acc)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(done / steps.length) * c} ${c}`} /></svg>
        <span className="text-[10.5px] font-bold tabular-nums" style={{ color: "var(--sg-hi)" }}>{done}/{steps.length}</span>
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[14px]" style={{ color: "var(--sg-hi)" }}>{next.t}</b>
        <span className="block truncate text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{next.d}</span>
      </span>
      <Link href="/planning-modeles" className="sq-btn shrink-0">Ouvrir Modèles <ArrowRight className="size-4" /></Link>
    </div>
  );
}

function confirmAuto() {
  return window.confirm("Allumer la publication auto ?\n\nLes posts prévus partiront tout seuls dans les vrais canaux Telegram des modèles, à leur heure.");
}

function PostModal({ post, tz, model, canEdit, onClose, onDone }: { post: Post; tz: string; model?: PlModel; canEdit: boolean; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(post.text || "");
  const [time, setTime] = useState(new Date(post.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz }));
  const act = useAct();
  const editable = canEdit && post.status === "planned";
  const structured = post.type === "poll" || post.type === "sequence";
  return (
    <Modal title={`${TYPE_LABEL[post.type || "simple"]} · ${model?.name ?? ""}`} onClose={onClose} wide>
      <div className="mt-4 flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <label className="w-[130px]"><span className="sq-label">Heure</span><input type="time" className="sq-field" value={time} disabled={!editable} onChange={(e) => setTime(e.target.value)} /></label>
          <div className="flex-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>
            <span className="sq-label">État</span>
            {STATUS[post.status][0]}{post.sent_at ? ` le ${new Date(post.sent_at).toLocaleString("fr-FR", { timeZone: tz })}` : ""}
            {post.delete_at && !post.deleted_at ? ` · retiré du canal le ${new Date(post.delete_at).toLocaleDateString("fr-FR")}` : ""}
            {post.error ? <span className="block" style={{ color: "var(--sg-neg)" }}>{post.error}</span> : null}
          </div>
        </div>
        <label>
          <span className="sq-label">{post.kind === "story" ? "Légende" : "Texte"}</span>
          <textarea className="sq-field" style={{ height: 140, padding: "9px 12px", resize: "vertical" }} value={text} disabled={!editable || structured} onChange={(e) => setText(e.target.value)} />
          {structured ? <span className="mt-1 block text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Un sondage ou une séquence se modifie dans Messages.</span> : null}
        </label>
        <Err text={act.err} />
        {canEdit ? (
          <div className="flex flex-wrap justify-end gap-2">
            {post.status === "sent" && !post.deleted_at && post.kind === "post" ? (
              <button className="sq-btn" data-kind="danger" disabled={!!act.busy} onClick={() => window.confirm("Supprimer ce post des canaux Telegram ?") && act.run("un", () => pl(`post/${post.id}/unpost`, {})).then((ok) => ok && onDone())}><Trash2 className="size-4" /> Retirer du canal</button>
            ) : null}
            {post.status === "planned" ? <button className="sq-btn" data-kind="ghost" disabled={!!act.busy} onClick={() => act.run("rm", () => pl(`post/${post.id}`, { remove: true })).then((ok) => ok && onDone())}><Trash2 className="size-4" /> Annuler ce post</button> : null}
            {editable ? <button className="sq-btn" data-kind="ghost" disabled={!!act.busy} onClick={() => act.run("save", () => pl(`post/${post.id}`, { text: structured ? undefined : text, time })).then((ok) => ok && onDone())}>Enregistrer</button> : null}
            {post.status === "planned" || post.status === "failed" ? (
              <button className="sq-btn" disabled={!!act.busy} onClick={() => window.confirm("Publier ce post tout de suite dans les canaux de la modèle ?") && act.run("pub", async () => { if (editable && !structured) await pl(`post/${post.id}`, { text, time }); await pl(`post/${post.id}/publish`, {}); }).then((ok) => ok && onDone())}>
                {act.busy === "pub" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Publier maintenant
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
