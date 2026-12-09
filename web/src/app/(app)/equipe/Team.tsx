"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Crown, Info, Layers, Loader2, Lock, MessageSquare, Plus, RotateCcw, Search, Shield, Tag, Users } from "lucide-react";
import { RIGHTS, ROLES, roleLabel } from "@/lib/rights";
import { Modal } from "../comptes/Tiles";
import { Avatar } from "../conversations/shared";

export type ModelLite = { id: number; name: string; has_avatar: boolean; stats_at: string | null };
export type Member = { id: number; name: string; avatar: string | null; role: string; tag: string | null; all: boolean; active: boolean; models: number[]; lastSeen: string };

const SEES_ALL = ["admin", "manager"];

async function post(body: unknown) {
  const r = await fetch("/api/team", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
}

function seen(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 5) return "en ligne";
  if (m < 60) return `il y a ${m} min`;
  if (m < 24 * 60) return `il y a ${Math.floor(m / 60)} h`;
  return `il y a ${Math.floor(m / 1440)} j`;
}

export function Team({ me, members, models, rights, canRoles }: {
  me: { id: number; role: string };
  members: Member[];
  models: ModelLite[];
  rights: Record<string, string[]>;
  canRoles: boolean;
}) {
  const [tab, setTab] = useState<"members" | "roles">("members");
  const [q, setQ] = useState("");
  const [state, setState] = useState<"all" | "on" | "off">("all");
  const [role, setRole] = useState("");
  const [model, setModel] = useState("");
  const [tagF, setTagF] = useState("");
  const [edit, setEdit] = useState<Member | null>(null);
  const [add, setAdd] = useState(false);
  const tags = [...new Set(members.map((m) => m.tag).filter(Boolean))] as string[];
  const sees = (m: Member) => SEES_ALL.includes(m.role) || m.all;
  const shown = members.filter((m) =>
    (!q || `${m.name} ${m.tag ?? ""} ${roleLabel(m.role)}`.toLowerCase().includes(q.toLowerCase()))
    && (state === "all" || (state === "on" ? m.active : !m.active))
    && (!role || m.role === role)
    && (!model || sees(m) || m.models.includes(Number(model)))
    && (!tagF || m.tag === tagF));
  const on = shown.filter((m) => m.active), off = shown.filter((m) => !m.active);
  const actives = members.filter((m) => m.active);
  const leads = actives.filter((m) => ["admin", "manager", "lead"].includes(m.role)).length;
  const links = actives.reduce((a, m) => a + (sees(m) ? models.length : m.models.length), 0);

  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sq-h1">Équipe</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>
            {actives.length} actif{actives.length > 1 ? "s" : ""} sur {members.length} · {leads} responsable{leads > 1 ? "s" : ""} · {links} assignation{links > 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="sq-segbar">
            <button className="sq-seg" data-on={tab === "members"} onClick={() => setTab("members")}>Membres</button>
            <button className="sq-seg" data-on={tab === "roles"} onClick={() => setTab("roles")}>Droits par rôle</button>
          </div>
          <button className="sq-btn" onClick={() => setAdd(true)}><Plus className="size-4" /> Ajouter un membre</button>
        </div>
      </div>

      {tab === "members" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
            <div className="relative min-w-[210px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--sg-mute)" }} />
              <input className="sq-field" style={{ width: "100%", paddingLeft: 36, height: 38 }} placeholder="Rechercher un membre…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="sq-segbar shrink-0">
              {([["all", "Tous"], ["on", "Actifs"], ["off", "Désactivés"]] as const).map(([k, l]) => <button key={k} className="sq-seg" data-on={state === k} onClick={() => setState(k)}>{l}</button>)}
            </div>
            <label className="sg-filter-pill"><Users className="size-4" style={{ color: "var(--sg-acc-soft)" }} />
              <select value={role} onChange={(e) => setRole(e.target.value)}><option value="">Tous les rôles</option>{ROLES.map((r) => <option key={r.k} value={r.k}>{r.label}</option>)}</select>
            </label>
            <label className="sg-filter-pill"><Layers className="size-4" style={{ color: "var(--sg-acc-soft)" }} />
              <select value={model} onChange={(e) => setModel(e.target.value)}><option value="">Toutes les créatrices</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            </label>
            <label className="sg-filter-pill"><Tag className="size-4" style={{ color: "var(--sg-mute)" }} />
              <select value={tagF} onChange={(e) => setTagF(e.target.value)}><option value="">Tous les tags</option>{tags.map((t) => <option key={t} value={t}>{t}</option>)}</select>
            </label>
          </div>

          {[["Actifs", on], ["Désactivés", off]].map(([title, list]) => (list as Member[]).length ? (
            <div key={title as string} className="flex flex-col gap-3">
              <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{title as string} · {(list as Member[]).length}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(list as Member[]).map((m) => <Card key={m.id} m={m} me={me} models={models} rights={rights} onEdit={() => setEdit(m)} />)}
              </div>
            </div>
          ) : null)}
          {!shown.length ? <p className="py-10 text-center text-[13px]" style={{ color: "var(--sg-mute)" }}><Users className="mx-auto mb-2 size-5" />Personne ici.</p> : null}
        </>
      ) : (
        <RolesMatrix rights={rights} canEdit={canRoles} />
      )}

      {edit ? <ModelsModal m={edit} me={me} models={models} onClose={() => setEdit(null)} /> : null}
      {add ? (
        <Modal title="Ajouter un membre" onClose={() => setAdd(false)}>
          <p className="mt-3 text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
            Mello se connecte avec Discord. Pour ajouter quelqu’un, donne-lui un rôle Mello (Admin, Manager, Lead ou Chatteur) sur le serveur Discord de l’agence. Il apparaît ici dès sa première connexion, avec les droits de son rôle ; tu choisis ensuite ses modèles avec « Gérer les accès ».
          </p>
          <div className="mt-5 flex justify-end"><button className="sq-btn" onClick={() => setAdd(false)}>Compris</button></div>
        </Modal>
      ) : null}
    </div>
  );
}

const GRADS = ["linear-gradient(135deg,#EC4899,#F43F5E)", "linear-gradient(135deg,#8B5CF6,#6366F1)", "linear-gradient(135deg,#06B6D4,#3B82F6)", "linear-gradient(135deg,#10B981,#14B8A6)", "linear-gradient(135deg,#F59E0B,#F97316)", "linear-gradient(135deg,#D946EF,#A855F7)"];
function Card({ m, me, models, rights, onEdit }: { m: Member; me: { id: number }; models: ModelLite[]; rights: Record<string, string[]>; onEdit: () => void }) {
  const all = SEES_ALL.includes(m.role) || m.all;
  const mine = all ? models : models.filter((x) => m.models.includes(x.id));
  const online = m.active && Date.now() - new Date(m.lastSeen).getTime() < 5 * 60000;
  const grad = GRADS[[...m.name].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];
  const n = m.role === "admin" ? RIGHTS.length : (rights[m.role] ?? []).length;
  return (
    <div className="flex flex-col gap-3 rounded-[18px] p-4" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)", opacity: m.active ? 1 : 0.75 }}>
      <div className="flex items-center gap-3">
        <span className="relative">
          {m.avatar ? <Avatar name={m.name} src={m.avatar} size={40} /> : <span className="grid size-10 place-items-center rounded-full text-[15px] font-bold text-white" style={{ background: grad }}>{m.name.slice(0, 1).toUpperCase()}</span>}
          <i className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full" style={{ background: online ? "#10B981" : "var(--sg-dim)", border: "2px solid var(--sg-s1)" }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-[14.5px] font-bold" style={{ color: "var(--sg-hi)" }}>{m.name}{m.role === "admin" ? <Crown className="size-3.5" style={{ color: "#F59E0B" }} /> : null}{m.id === me.id ? <span className="text-[11px] font-normal" style={{ color: "var(--sg-dim)" }}>toi</span> : null}</p>
          <p className="truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{online ? "en ligne" : "vu " + seen(m.lastSeen)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="sq-tag" style={{ color: "var(--sg-hi)" }}>{["admin", "manager"].includes(m.role) ? <Shield className="size-3" /> : <MessageSquare className="size-3" />}{roleLabel(m.role)}</span>
        <span className="sq-tag" style={{ color: "var(--sg-hi)" }}>{n} accès</span>
        {!m.active ? <span className="sq-tag" style={{ color: "#EF4444", background: "rgb(239 68 68 / 0.14)" }}>Désactivé</span> : null}
        <TagCell m={m} />
      </div>
      <button className="flex items-center gap-2 rounded-[12px] px-3 py-2 text-left" style={{ background: "rgb(var(--sg-ink) / 0.04)" }} onClick={onEdit}>
        <span className="flex -space-x-2">{mine.slice(0, 3).map((x) => <span key={x.id} className="overflow-hidden rounded-full" style={{ border: "2px solid var(--sg-s1)" }}><Avatar name={x.name} src={x.has_avatar ? `/api/tg-file/avatar/${x.id}?v=${encodeURIComponent(x.stats_at || "")}` : null} size={24} /></span>)}</span>
        <span className="min-w-0 flex-1 truncate text-[13px]" style={{ color: mine.length ? "var(--sg-hi)" : "var(--sg-warn)" }}>{all ? "Toutes les modèles" : mine.length ? mine.slice(0, 2).map((x) => x.name).join(", ") + (mine.length > 2 ? ` +${mine.length - 2}` : "") : "Aucune modèle"}</span>
        {SEES_ALL.includes(m.role) ? <Lock className="size-3.5" style={{ color: "var(--sg-dim)" }} /> : <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />}
      </button>
      <button className="sq-btn justify-center" data-kind="ghost" onClick={onEdit}>Gérer les accès</button>
    </div>
  );
}

function RoleTag({ role }: { role: string }) {
  const c = role === "admin" ? "var(--sg-acc)" : role === "manager" ? "var(--sg-sky)" : role === "lead" ? "var(--sg-warn)" : "var(--sg-mute2)";
  return <span className="sq-tag" style={{ color: c }}>{roleLabel(role)}</span>;
}

/** Le tag se modifie sur place : clic, on tape, Entrée (ou on sort du champ). */
function TagCell({ m }: { m: Member }) {
  const router = useRouter();
  const [v, setV] = useState(m.tag ?? "");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  async function save() {
    if ((m.tag ?? "") === v.trim()) return;
    setBusy(true);
    try {
      await post({ action: "member", id: m.id, tag: v });
      setOk(true);
      setTimeout(() => setOk(false), 1500);
      router.refresh();
    } catch (e) {
      alert((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <span className="flex items-center gap-1.5">
      <input
        className="sq-field"
        style={{ height: 26, width: v ? Math.max(60, v.length * 8 + 20) : 62, fontSize: 12, background: "transparent", borderColor: "transparent", padding: "0 8px" }}
        onFocus={(e) => (e.currentTarget.style.borderColor = "")}
        placeholder="+ tag"
        value={v}
        maxLength={40}
        onChange={(e) => setV(e.target.value)}
        onBlur={(e) => { e.currentTarget.style.borderColor = "transparent"; save(); }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      {busy ? <Loader2 className="size-3.5 animate-spin" style={{ color: "var(--sg-mute)" }} /> : ok ? <Check className="size-3.5" style={{ color: "var(--sg-acc)" }} /> : null}
    </span>
  );
}

function ModelsModal({ m, me, models, onClose }: { m: Member; me: { id: number; role: string }; models: ModelLite[]; onClose: () => void }) {
  const router = useRouter();
  const [all, setAll] = useState(m.all);
  const [sel, setSel] = useState<number[]>(m.models);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await post({ action: "member", id: m.id, all, models: sel });
      router.refresh();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <Modal title={`Accès de ${m.name}`} onClose={onClose}>
      <p className="mt-2 text-[13px]" style={{ color: "var(--sg-mute)" }}>Rôle : <b style={{ color: "var(--sg-hi)" }}>{roleLabel(m.role)}</b> — les droits viennent du rôle (onglet « Droits par rôle »).</p>
      <p className="mt-2 text-[13px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
        {m.name} ne voit que ces modèles : leurs conversations, leurs fans et leurs réglages. Les autres lui restent fermées.
      </p>
      {SEES_ALL.includes(m.role) ? <p className="mt-3 flex items-center gap-2 text-[12.5px]" style={{ color: "var(--sg-dim)" }}><Lock className="size-3.5" /> {roleLabel(m.role)} voit toujours toutes les modèles.</p> : null}
      <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-[5px] border px-3 py-3" hidden={SEES_ALL.includes(m.role)} style={{ borderColor: all ? "rgb(var(--sg-acc-rgb) / 0.4)" : "var(--sg-line2)" }}>
        <input type="checkbox" className="size-4" checked={all} onChange={(e) => setAll(e.target.checked)} />
        <span>
          <b className="block text-[13.5px]" style={{ color: "var(--sg-hi)" }}>Toutes les modèles</b>
          <span className="text-[12px]" style={{ color: "var(--sg-mute)" }}>Y compris celles qui seront ajoutées plus tard.</span>
        </span>
      </label>
      <div className="mt-3 grid max-h-[46vh] grid-cols-2 gap-2 overflow-y-auto" hidden={SEES_ALL.includes(m.role)} style={{ opacity: all ? 0.4 : 1, pointerEvents: all ? "none" : undefined }}>
        {models.map((x) => {
          const on = sel.includes(x.id);
          return (
            <button
              key={x.id}
              className="flex items-center gap-2.5 rounded-[5px] border px-2.5 py-2 text-left"
              style={{ borderColor: on ? "var(--sg-acc)" : "var(--sg-line2)", background: on ? "rgb(var(--sg-acc-rgb) / 0.08)" : "transparent" }}
              onClick={() => toggle(x.id)}
            >
              <Avatar name={x.name} src={x.has_avatar ? `/api/tg-file/avatar/${x.id}?v=${encodeURIComponent(x.stats_at || "")}` : null} size={30} />
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>{x.name}</span>
              <span className="grid size-[18px] place-items-center rounded-[3px]" style={on ? { background: "var(--sg-acc)", color: "var(--sg-acc-ink)" } : { boxShadow: "inset 0 0 0 1px var(--sg-line2)" }}>
                {on ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
        {!models.length ? <p className="col-span-2 py-4 text-center text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Aucune modèle branchée pour l’instant (Gestion → Comptes).</p> : null}
      </div>
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        {m.id !== me.id && (m.role !== "admin" || me.role === "admin") ? (
          <button className="sq-btn mr-auto" data-kind="ghost" style={{ color: m.active ? "var(--sg-neg)" : "var(--sg-good)" }} disabled={busy}
            onClick={async () => {
              if (m.active && !confirm(`Désactiver ${m.name} ? Il perd l’accès à Mello tout de suite. Rien n’est effacé, tu pourras le réactiver.`)) return;
              setBusy(true);
              try { await post({ action: "member", id: m.id, active: !m.active }); router.refresh(); onClose(); } catch (e) { setErr((e as Error).message); }
              setBusy(false);
            }}>{m.active ? "Désactiver" : "Réactiver"}</button>
        ) : null}
        <button className="sq-btn" data-kind="ghost" onClick={onClose}>Annuler</button>
        {SEES_ALL.includes(m.role) ? null : <button className="sq-btn" disabled={busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Enregistrer</button>}
      </div>
    </Modal>
  );
}

/** Les 40 droits, rôle par rôle (colonnes). L'admin a tout, toujours ; un clic enregistre tout de suite. */
function RolesMatrix({ rights, canEdit }: { rights: Record<string, string[]>; canEdit: boolean }) {
  const router = useRouter();
  const [cur, setCur] = useState(rights);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const roles = [...ROLES].reverse(); // Chatteur → Admin

  async function flip(role: string, right: string) {
    if (!canEdit || role === "admin") return;
    const has = cur[role].includes(right);
    const next = has ? cur[role].filter((r) => r !== right) : [...cur[role], right];
    setCur({ ...cur, [role]: next });
    setBusy(role + right);
    setErr(null);
    try {
      await post({ action: "role", role, rights: next });
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setCur(cur);
    }
    setBusy(null);
  }
  async function reset(role: string) {
    if (!confirm(`Remettre les droits de départ pour « ${roleLabel(role)} » ?`)) return;
    try {
      await post({ action: "role", role, reset: true });
      location.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>
        <Info className="size-3.5 shrink-0" />
        {canEdit
          ? "Les droits vont avec le rôle Discord de chacun : changer une case change ce rôle pour tout le monde. L’admin a toujours tout."
          : "Seul un admin peut changer les droits des rôles."}
      </p>
      {err ? <p className="text-[12.5px]" style={{ color: "var(--sg-neg)" }}>{err}</p> : null}
      <div className="overflow-x-auto rounded-[8px] border" style={{ borderColor: "var(--sg-line)", background: "var(--sg-s1)" }}>
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr>
              <th className="px-4 py-3 text-left font-mono text-[10.5px] font-medium uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>Droit</th>
              {roles.map((r) => (
                <th key={r.k} className="w-[120px] px-2 py-3 text-center">
                  <span className="block text-[12.5px] font-semibold" style={{ color: "var(--sg-hi)" }}>{r.label}</span>
                  <span className="font-mono text-[10.5px]" style={{ color: "var(--sg-dim)" }}>{cur[r.k]?.length ?? 0}</span>
                  {canEdit && r.k !== "admin" ? (
                    <button className="ml-1 align-middle" title="Remettre les droits de départ" onClick={() => reset(r.k)} style={{ color: "var(--sg-dim)" }}><RotateCcw className="inline size-3" /></button>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {RIGHTS.map((f) => (
              <FamilyRows key={f.family} family={f.family} items={f.items as unknown as [string, string][]} roles={roles.map((r) => r.k)} cur={cur} busy={busy} canEdit={canEdit} flip={flip} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FamilyRows({ family, items, roles, cur, busy, canEdit, flip }: {
  family: string; items: [string, string][]; roles: string[]; cur: Record<string, string[]>; busy: string | null; canEdit: boolean; flip: (role: string, right: string) => void;
}) {
  return (
    <>
      <tr className="border-t" style={{ borderColor: "var(--sg-line)", background: "var(--sg-bg)" }}>
        <td colSpan={roles.length + 1} className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--sg-acc)" }}>{family}</td>
      </tr>
      {items.map(([k, label]) => (
        <tr key={k} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
          <td className="px-4 py-2" style={{ color: "var(--sg-text)" }}>{label}</td>
          {roles.map((r) => {
            const on = r === "admin" || cur[r]?.includes(k);
            const locked = r === "admin" || !canEdit;
            return (
              <td key={r} className="px-2 py-1.5 text-center">
                <button
                  className="inline-grid size-[22px] place-items-center rounded-[4px] transition"
                  style={on ? { background: locked ? "rgb(var(--sg-acc-rgb) / 0.35)" : "var(--sg-acc)", color: "var(--sg-acc-ink)" } : { boxShadow: "inset 0 0 0 1px var(--sg-line2)" }}
                  disabled={locked}
                  title={r === "admin" ? "L’admin a toujours tous les droits" : undefined}
                  aria-label={`${label} — ${roleLabel(r)}`}
                  aria-pressed={on}
                  onClick={() => flip(r, k)}
                >
                  {busy === r + k ? <Loader2 className="size-3 animate-spin" /> : on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
