import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, Eye, MessageSquare, MessageSquareText, Percent, SlidersHorizontal } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { perModel, scopeOf, sentMessages, teamList } from "@/lib/stats";
import { Filters, SearchBox, UrlSwitch } from "@/ui/stats";
import { nf, usd } from "@/ui/fmt";
import { Avatar } from "../conversations/shared";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { photo: "📷 Photo", video: "🎬 Vidéo", round: "🎬 Vidéo ronde", voice: "🎤 Vocal", audio: "🎵 Audio", file: "📎 Fichier", gif: "GIF", sticker: "Sticker", paid: "🔒 Média payant" };
const PERIODS: [string, string][] = [["today", "Aujourd’hui"], ["7d", "7j"], ["30d", "30j"], ["all", "Tout"]];
const TONES = ["#10B981", "#3B82F6", "#8B5CF6", "#EC4899", "#F59E0B", "#06B6D4", "#EF4444"];

const dur = (sec: number) =>
  sec >= 86400 ? `${Math.floor(sec / 86400)} j ${Math.floor((sec % 86400) / 3600)} h`
  : sec >= 3600 ? `${Math.floor(sec / 3600)} h ${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`
  : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
const respColor = (sec: number) => (sec < 120 ? "#10B981" : sec < 600 ? "#F59E0B" : "#EF4444");

// Chatting → Messages envoyés, comme Moby : chiffres en haut, filtres en une ligne, tableau message par message.
export default async function MessagesEnvoyes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("stats.messages")) redirect("/");
  const sp = await searchParams;
  const s = await scopeOf(sp, me, { dflt: "all" });
  const page = Math.max(0, Number(sp.page) || 0);
  const q = typeof sp.q === "string" ? sp.q : "";
  const del = sp.del !== "0";
  const [{ rows, total, kpi }, models, people] = await Promise.all([sentMessages(s, { q, page, del }), perModel(s), teamList()]);
  const pages = Math.max(1, Math.ceil(total / 50));
  const link = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string") u.set(k, v);
    (p ? u.set("page", String(p)) : u.delete("page"));
    return "/messages-envoyes" + (u.size ? "?" + u : "");
  };
  const tone = (id: number | null) => TONES[(id ?? 0) % TONES.length];

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[560px]">
          <h1 className="sq-h1">Messages envoyés</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Tout ce que l’équipe a envoyé aux fans depuis Mello, message par message. Filtre par chatteur, par date ou par mot.</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <TopKpi icon={<MessageSquare className="size-3.5" />} label="Messages" value={nf(kpi.messages)} />
          <TopKpi icon={<Clock className="size-3.5" />} label="Réponse moy." value={kpi.avgResp == null ? "—" : dur(kpi.avgResp)} />
          <TopKpi icon={<Eye className="size-3.5" />} label="PPV envoyés" value={nf(kpi.ppv)} />
          <TopKpi icon={<Percent className="size-3.5" />} label="Conversion" value={kpi.ppv ? Math.round((kpi.ppvPaid / kpi.ppv) * 100) + " %" : "—"} />
        </div>
      </div>

      <div className="rounded-[16px] p-2" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
        <Filters
          dflt="all"
          periods={PERIODS}
          period={s.key}
          fromDay={s.fromDay}
          toDay={s.toDay}
          models={models.map((m) => ({ id: m.id, name: m.name }))}
          chatters={people}
          lead={
            <div className="mr-auto flex min-w-0 flex-1 items-center gap-2">
              <span className="grid size-[38px] shrink-0 place-items-center rounded-[12px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}><SlidersHorizontal className="size-4" /></span>
              <div className="min-w-0 flex-1"><SearchBox placeholder="Rechercher dans les messages…" width={460} /></div>
            </div>
          }
          extra={<UrlSwitch name="del" label="Inclure les supprimés" />}
        />
      </div>

      <section className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left text-[13px]">
              <thead>
                <tr className="text-[12px]" style={{ color: "var(--sg-mute)" }}>
                  {["Expéditeur", "Créatrice", "Message", "Envoyé", "Temps de réponse", "Prix", "Acheté", "Statut", "Destinataire", ""].map((h, i) => (
                    <th key={i} className={`px-4 py-3.5 font-medium ${i === 4 ? "text-center" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const d = new Date(m.date);
                  return (
                    <tr key={`${m.accountId}:${m.userId}:${m.id}`} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2.5">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white" style={{ background: tone(m.byId) }}>{(m.by || "?").slice(0, 1).toUpperCase()}</span>
                          <b className="truncate" style={{ color: "var(--sg-hi)" }}>{m.by || "—"}</b>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2">
                          <Avatar name={m.model} src={m.modelAvatar ? `/api/tg-file/avatar/${m.accountId}` : null} size={24} />
                          <span style={{ color: "var(--sg-text)" }}>{m.model}</span>
                        </span>
                      </td>
                      <td className="max-w-[460px] px-4 py-3">
                        {m.fanText || m.fanKind ? <p className="truncate text-[12px]" style={{ color: "var(--sg-dim)" }}>{m.fanText || KIND[m.fanKind!] || m.fanKind}</p> : null}
                        <p className="flex items-center gap-1.5 truncate font-semibold" style={{ color: m.deleted ? "var(--sg-dim)" : "var(--sg-hi)", textDecoration: m.deleted ? "line-through" : undefined }}>
                          <span style={{ color: "var(--sg-dim)" }}>↳</span>
                          {m.mass ? <span className="sq-tag shrink-0">Envoi groupé</span> : null}
                          <span className="truncate">{m.text || (m.kind ? KIND[m.kind] || m.kind : "—")}</span>
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <b style={{ color: "var(--sg-hi)" }}>{d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: s.tz })}</b>
                        <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: s.tz })}</p>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold">{m.respSec == null ? <span style={{ color: "var(--sg-dim)" }}>—</span> : <span style={{ color: respColor(m.respSec) }}>{dur(m.respSec)}</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono">{m.kind === "paid" && m.stars ? <span title={usd(m.stars)}>{nf(m.stars)} ⭐</span> : <span style={{ color: "var(--sg-dim)" }}>—</span>}</td>
                      <td className="px-4 py-3">{m.kind === "paid" ? (m.paidAt ? <span className="sq-tag" style={{ color: "#10B981", background: "rgb(16 185 129 / 0.12)" }}>Oui</span> : <span className="sq-tag">Non</span>) : <span style={{ color: "var(--sg-dim)" }}>—</span>}</td>
                      <td className="px-4 py-3">
                        {m.deleted ? (
                          <span className="sq-tag" style={{ color: "#EF4444", background: "rgb(239 68 68 / 0.12)" }}>● Supprimé</span>
                        ) : (
                          <span className="sq-tag" style={{ color: "#10B981", background: "rgb(16 185 129 / 0.12)" }}>● Envoyé</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/conversations?c=${m.accountId}:${m.userId}`} className="font-semibold hover:underline" style={{ color: "var(--sg-acc-soft)" }}>{m.fan}</Link>
                        {m.username && !m.fan.startsWith("@") ? <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>@{m.username}</p> : null}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/conversations?c=${m.accountId}:${m.userId}`} title="Ouvrir la conversation" className="grid size-8 place-items-center rounded-[9px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.12)", color: "var(--sg-acc-soft)" }}>
                          <MessageSquareText className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-6 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucun message {q ? `contenant « ${q} » ` : ""}sur la période.</p>
        )}
      </section>

      <div className="flex items-center justify-between gap-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>
        <span>Page {page + 1} sur {pages} · {nf(total)} message{total > 1 ? "s" : ""}</span>
        <div className="flex gap-2">
          {page ? <Link className="sq-btn" data-kind="ghost" href={link(page - 1)}>‹ Précédent</Link> : <span className="sq-btn opacity-40" data-kind="ghost">‹ Précédent</span>}
          {page + 1 < pages ? <Link className="sq-btn" href={link(page + 1)}>Suivant ›</Link> : <span className="sq-btn opacity-40">Suivant ›</span>}
        </div>
      </div>
      <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Les messages tapés depuis le téléphone de la modèle n’y sont pas. Temps de réponse : depuis le dernier message du fan ; la moyenne ne compte que la première réponse.</p>
    </div>
  );
}

function TopKpi({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-[150px] rounded-[14px] px-4 py-3" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <p className="flex items-center justify-between gap-3 text-[12px]" style={{ color: "var(--sg-mute)" }}>{label}<span style={{ color: "var(--sg-dim)" }}>{icon}</span></p>
      <p className="mt-1 text-[19px] font-bold" style={{ color: "var(--sg-hi)" }}>{value}</p>
    </div>
  );
}
