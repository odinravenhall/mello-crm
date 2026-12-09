"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity, AlertTriangle, BarChart3, BookOpen, Check, ChevronLeft, ChevronRight, Clock, Copy, KeyRound, Loader2, MessageSquare, Play,
  Plus, Send, ShieldCheck, ShoppingBag, Table2, Trash2, UserCircle2, Users, Webhook, Zap,
} from "lucide-react";
import { Modal } from "../comptes/Tiles";

type Key = { id: number; name: string; prefix: string; scope: string; models: number[] | null; created_by_name: string | null; created_at: string; last_used_at: string | null; revoked_at: string | null };
type Hook = { id: string; url: string; secret: string; created_at: string };

async function post(body: Record<string, unknown>, url = "/api/apikeys") {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Erreur " + r.status);
  return j;
}
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : null);

function CopyBtn({ text, small }: { text: string; small?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <button className={small ? "grid size-7 place-items-center rounded-[8px]" : "sg-icon-btn"} style={{ color: "var(--sg-mute)" }} title="Copier" onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}>
      {ok ? <Check className="size-4" style={{ color: "#10B981" }} /> : <Copy className="size-4" />}
    </button>
  );
}

// ---------- Documentation : chaque route, ses paramètres, ce que la réponse contient, un exemple et « Essayer » ----------
type Field = [string, string, string];
type Route = {
  id: string; group: "data" | "actions"; icon: React.ReactNode; tone: string; title: string; sub: string; badge?: string;
  method: "GET" | "POST"; path: string; about: string; params: Field[]; fields: Field[]; example: string; query?: string; body?: string;
};
const ROUTES: Route[] = [
  {
    id: "daily", group: "data", icon: <BarChart3 className="size-5" />, tone: "#8B5CF6", title: "Vue quotidienne", sub: "Tout en une ligne par jour et par modèle", badge: "Recommandée",
    method: "GET", path: "/api/v1/daily", query: "date=2026-12-01", about: "Une ligne par jour et par modèle, jours comptés à l’heure de l’agence. C’est la route à utiliser par défaut pour un tableur.",
    params: [["date", "AAAA-MM-JJ", "Un seul jour."], ["from · to", "AAAA-MM-JJ", "Un intervalle, bornes incluses (366 jours au plus)."], ["model", "entier", "Une seule modèle. Absent : toutes celles de la clé."]],
    fields: [["date", "texte", "Le jour (AAAA-MM-JJ)."], ["account_id · creator_name", "entier · texte", "La modèle."], ["messages_sent", "entier", "Messages envoyés par l’équipe (hors envois groupés)."], ["media_sent · ppv_sent", "entier", "Médias gratuits · médias payants envoyés."], ["ppv_sold · revenue_stars", "entier", "PPV payés et étoiles gagnées ce jour-là."], ["revenue_usd_estimate", "nombre", "Estimation en dollars (0,013 $ par étoile)."], ["new_fans", "entier", "Nouveaux fans."]],
    example: `{\n  "from": "2026-12-01", "to": "2026-12-01", "timezone": "Europe/Paris",\n  "rows": [{\n    "date": "2026-12-01", "account_id": 4, "creator_name": "Lisa",\n    "messages_sent": 728, "media_sent": 41, "ppv_sent": 17, "ppv_sold": 5,\n    "revenue_stars": 7150, "revenue_usd_estimate": 92.95, "new_fans": 22\n  }]\n}`,
  },
  {
    id: "stats", group: "data", icon: <MessageSquare className="size-5" />, tone: "#10B981", title: "Mello (CRM)", sub: "L’activité et les ventes, par modèle",
    method: "GET", path: "/api/v1/stats", query: "from=2026-12-01&to=2026-12-31", about: "Le total de la période, modèle par modèle : ventes, étoiles, PPV envoyés, messages de l’équipe et nouveaux fans.",
    params: [["from · to", "AAAA-MM-JJ", "La période (30 derniers jours par défaut)."]],
    fields: [["total", "objet", "sales, stars, usd_estimate sur toutes les modèles."], ["models[]", "liste", "id, name, sales, stars, usd_estimate, ppv_sent, team_messages, new_fans."], ["rate_usd_per_star", "nombre", "Le taux utilisé pour l’estimation."]],
    example: `{\n  "from": "2026-12-01T00:00:00.000Z", "to": "2026-12-31T23:59:59.999Z",\n  "rate_usd_per_star": 0.013,\n  "total": { "sales": 44, "stars": 70480, "usd_estimate": 916.24 },\n  "models": [{ "id": 4, "name": "Lisa", "sales": 44, "stars": 70480, "ppv_sent": 160, "team_messages": 5120, "new_fans": 310 }]\n}`,
  },
  {
    id: "chatters", group: "data", icon: <Users className="size-5" />, tone: "#3B82F6", title: "Par chatteur", sub: "Les mêmes chiffres, chatteur par chatteur",
    method: "GET", path: "/api/v1/chatters", query: "from=2026-12-01&to=2026-12-31", about: "Pour chaque membre de l’équipe : messages, PPV envoyés, PPV vendus, conversion et étoiles.",
    params: [["from · to", "AAAA-MM-JJ", "La période (30 derniers jours par défaut)."]],
    fields: [["chatters[].id · name", "entier · texte", "Le membre."], ["messages_sent · ppv_sent · ppv_sold", "entier", "Son activité."], ["conversion", "nombre", "PPV vendus / envoyés, en %."], ["revenue_stars · revenue_usd_estimate", "nombre", "Ce qu’il a vendu."]],
    example: `{\n  "chatters": [{ "id": 3, "name": "Anthias", "messages_sent": 1870, "ppv_sent": 97, "ppv_sold": 7, "conversion": 7.2, "revenue_stars": 22200, "revenue_usd_estimate": 288.6 }]\n}`,
  },
  {
    id: "sales", group: "data", icon: <ShoppingBag className="size-5" />, tone: "#F97316", title: "Ventes, une par une", sub: "Chaque vente, avec qui l’a faite",
    method: "GET", path: "/api/v1/sales", query: "from=2026-12-01&to=2026-12-31", about: "Les PPV payés, du plus récent au plus ancien.",
    params: [["from · to", "AAAA-MM-JJ", "La période."], ["model", "entier", "Une seule modèle."], ["limit", "entier", "500 par défaut, 2 000 au plus."]],
    fields: [["id · model_id · model", "", "La vente et la modèle."], ["fan_id · fan_name · fan_username", "", "Le fan."], ["stars · usd_estimate · kind", "", "Prix, estimation, photo ou vidéo."], ["sent_by · source", "", "Qui l’a envoyé ; chat ou envoi groupé (mass)."], ["sent_at · paid_at", "date", "Envoi et paiement."]],
    example: `{\n  "sales": [{ "id": 812, "model_id": 4, "model": "Lisa", "fan_id": "784512339", "fan_name": "Grégoire",\n    "stars": 500, "usd_estimate": 6.5, "kind": "photo", "sent_by": "ThibaultR", "source": "chat",\n    "sent_at": "2026-12-08T10:12:00Z", "paid_at": "2026-12-08T10:18:00Z" }]\n}`,
  },
  {
    id: "fans", group: "data", icon: <UserCircle2 className="size-5" />, tone: "#EC4899", title: "Fans", sub: "Les fans d’une modèle et ce qu’ils ont dépensé",
    method: "GET", path: "/api/v1/fans", query: "model=1", about: "Les fans d’une modèle, les plus dépensiers d’abord.",
    params: [["model", "entier", "Obligatoire (voir Modèles accessibles)."], ["min_stars", "entier", "Seulement ceux qui ont dépensé au moins ça."], ["limit", "entier", "500 par défaut, 5 000 au plus."]],
    fields: [["id · name · username · premium", "", "Le fan."], ["spent_stars · ppv_paid", "entier", "Ce qu’il a dépensé, combien de PPV."], ["last_at · since", "date", "Dernier message, premier contact."]],
    example: `{\n  "model": 4,\n  "fans": [{ "id": "784512339", "name": "Grégoire", "username": "greg", "premium": true, "spent_stars": 12500, "ppv_paid": 9 }]\n}`,
  },
  {
    id: "shifts", group: "data", icon: <Clock className="size-5" />, tone: "#6366F1", title: "Heures des chatteurs", sub: "Qui était connecté, quand, et ce qu’il a fait",
    method: "GET", path: "/api/v1/shifts", query: "from=2026-12-08&to=2026-12-08", about: "Les shifts : le temps où chaque membre avait Mello ouvert, une pause de 15 min ouvrant un nouveau shift.",
    params: [["from · to", "AAAA-MM-JJ", "La période."], ["chatter", "entier", "Un seul membre."]],
    fields: [["chatter_id · chatter", "", "Le membre."], ["start · end", "date", "Début et fin du shift."], ["active_minutes", "entier", "Minutes avec Mello ouvert."], ["messages · ppv_sent · ppv_sold · revenue_stars", "entier", "Ce qu’il a fait pendant."]],
    example: `{\n  "shifts": [{ "chatter_id": 3, "chatter": "Anthias", "start": "2026-12-08T13:02:00Z", "end": "2026-12-08T17:49:00Z",\n    "active_minutes": 241, "messages": 187, "ppv_sent": 4, "ppv_sold": 0, "revenue_stars": 0 }]\n}`,
  },
  {
    id: "models", group: "data", icon: <ShieldCheck className="size-5" />, tone: "#06B6D4", title: "Modèles accessibles", sub: "Les modèles que la clé peut lire",
    method: "GET", path: "/api/v1/models", about: "La liste des modèles de la clé, avec leur id à passer aux autres routes.",
    params: [], fields: [["models[].id · name · username", "", "La modèle."], ["status · fans · created_at", "", "Son état, son nombre de fans, son ajout."]],
    example: `{\n  "models": [{ "id": 4, "name": "Lisa", "username": "lisatababy", "status": "ok", "fans": 1240 }]\n}`,
  },
  {
    id: "ping", group: "data", icon: <Activity className="size-5" />, tone: "#64748B", title: "Vérifier une clé", sub: "Vérifier qu’une clé fonctionne",
    method: "GET", path: "/api/v1/ping", about: "Répond 200 si la clé marche, avec son nom, ses droits et le nombre de modèles qu’elle lit.",
    params: [], fields: [["ok", "booléen", "true."], ["key · scope", "texte", "Le nom de la clé ; read ou read+actions."], ["accounts_count", "entier", "Modèles lisibles."]],
    example: `{ "ok": true, "key": "Google Sheets", "scope": "read", "accounts_count": 4 }`,
  },
  {
    id: "webhook", group: "actions", icon: <Webhook className="size-5" />, tone: "#F97316", title: "Webhook des ventes", sub: "Chaque vente envoyée chez toi, en direct",
    method: "POST", path: "(ton adresse)", about: "À chaque PPV payé, Mello envoie ce JSON à tes adresses (onglet Clés → Webhook des ventes). L’en-tête x-mello-signature vaut « sha256= » + HMAC SHA-256 du corps avec le secret du webhook : vérifie-le avant de faire confiance au message.",
    params: [], fields: [["event", "texte", "« sale »."], ["model · fan", "objet", "Qui a payé, chez quelle modèle."], ["stars · usd_estimate · kind", "", "Le prix."], ["sent_by · source", "", "Qui l’a vendu ; chat ou envoi groupé."]],
    example: `{\n  "event": "sale", "id": 812, "paid_at": "2026-12-08T10:18:00Z",\n  "model": { "id": 4, "name": "Lisa" },\n  "fan": { "id": "784512339", "name": "Grégoire", "username": "greg" },\n  "stars": 500, "usd_estimate": 6.5, "kind": "photo", "sent_by": "ThibaultR", "source": "chat"\n}`,
  },
  {
    id: "send", group: "actions", icon: <Send className="size-5" />, tone: "#22C55E", title: "Envoyer un message", sub: "Un texte à un fan, depuis le compte de la modèle",
    method: "POST", path: "/api/v1/messages", body: `{ "model": 4, "fan": "784512339", "text": "coucou" }`, about: "Envoie un texte au fan, comme depuis la messagerie. Clé créée avec « Autoriser les actions » seulement ; les mots interdits s’appliquent. Pas de bouton Essayer ici : ça enverrait un vrai message.",
    params: [["model", "entier", "La modèle."], ["fan", "texte", "L’id Telegram du fan."], ["text", "texte", "Le message."]],
    fields: [["ok · id", "", "Le message envoyé."]],
    example: `{ "ok": true, "id": 51234 }`,
  },
];
const GUIDES: { id: string; icon: React.ReactNode; tone: string; title: string; sub: string; text: string[] }[] = [
  { id: "auth", icon: <ShieldCheck className="size-5" />, tone: "#8B5CF6", title: "Authentification", sub: "Où mettre la clé dans une requête", text: ["Chaque appel porte l’en-tête Authorization: Bearer mello_… avec ta clé.", "Ne la mets jamais dans une adresse (?key=…) ni dans une page publique : elle donne accès aux chiffres.", "Une clé révoquée ne marche plus tout de suite."] },
  { id: "err", icon: <AlertTriangle className="size-5" />, tone: "#EF4444", title: "Erreurs", sub: "Ce que veut dire chaque code", text: ["400 : un paramètre manque ou est mal écrit (dates en AAAA-MM-JJ, 366 jours au plus).", "401 : clé absente, inconnue ou révoquée.", "403 : la clé ne lit pas cette modèle, ou elle est en lecture seule pour une action.", "502 : le service Telegram ne répond pas, réessaie dans une minute."] },
  { id: "read", icon: <BookOpen className="size-5" />, tone: "#10B981", title: "Lire les chiffres", sub: "4 règles avant un tableau de bord", text: ["Les montants sont en étoiles Telegram ; le $ est une estimation à 0,013 $ par étoile, pas un virement.", "Une vente = un PPV payé, comptée le jour du paiement.", "Les messages de l’équipe ne comptent que ceux partis de Mello (pas ceux tapés sur le téléphone).", "Vue quotidienne compte les jours à l’heure de l’agence ; les autres routes prennent from/to en UTC."] },
  { id: "sheets", icon: <Table2 className="size-5" />, tone: "#16A34A", title: "Google Sheets", sub: "Un tableur à jour en un clic", text: ["Dans le tableur : Extensions → Apps Script, colle la fonction ci-dessous, remplace la clé.", "function mello(date) {\n  const r = UrlFetchApp.fetch('ORIGIN/api/v1/daily?date=' + date, { headers: { Authorization: 'Bearer TA_CLE' } });\n  return JSON.parse(r.getContentText()).rows.map(x => [x.date, x.creator_name, x.revenue_stars, x.ppv_sold, x.messages_sent]);\n}", "Puis dans une case : =mello(\"2026-12-01\"). Ajoute un déclencheur quotidien pour le remplir chaque matin."] },
];

export function ApiScreen({ origin, keys, models, hooks }: { origin: string; keys: Key[]; models: { id: number; name: string }[]; hooks: Hook[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"keys" | "docs">("keys");
  const [open, setOpen] = useState<string | null>(null);
  const [trial, setTrial] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [hookOpen, setHookOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const base = origin + "/api/v1";
  const active = keys.filter((k) => !k.revoked_at);

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[560px]">
          <h1 className="sq-h1">API</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Tes chiffres dans un tableur, un tableau de bord ou ton propre outil, et chaque vente en direct par webhook.</p>
        </div>
        <div className="sq-segbar">
          <button className="sq-seg" data-on={tab === "keys"} onClick={() => setTab("keys")}>Clés</button>
          <button className="sq-seg" data-on={tab === "docs"} onClick={() => { setTab("docs"); setOpen(null); }}>Documentation</button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex items-center gap-3 rounded-[14px] px-4 py-3" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Adresse</span>
          <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]" style={{ color: "var(--sg-hi)" }}>{base}</code>
          <CopyBtn text={base} small />
        </div>
        <label className="flex items-center gap-3 rounded-[14px] px-4 py-3" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <span className="shrink-0 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Clé d’essai</span>
          <input type="password" autoComplete="off" className="min-w-0 flex-1 bg-transparent font-mono text-[12.5px] outline-none" style={{ color: "var(--sg-hi)" }} value={trial} onChange={(e) => setTrial(e.target.value.trim())} placeholder="Colle une clé pour essayer les routes (jamais enregistrée)" />
        </label>
      </div>
      {err ? <p className="text-[13px]" style={{ color: "#EF4444" }}>{err}</p> : null}

      {tab === "keys" ? (
        <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
          <NewKey models={models} onDone={(k) => { setFresh(k); router.refresh(); }} />
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <p className="text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>Tes clés</p>
              <span className="rounded-[8px] px-2 py-1 text-[11.5px] font-semibold" style={{ background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-mute)" }}>{active.length} active{active.length > 1 ? "s" : ""}</span>
            </div>
            <section className="overflow-hidden rounded-[16px]" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
              {keys.length ? keys.map((k) => (
                <KeyRow key={k.id} k={k} models={models} hooksCount={hooks.length} onHooks={() => setHookOpen(true)} onError={setErr} onDone={() => router.refresh()} />
              )) : <p className="p-5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Aucune clé pour l’instant. Crée la première à gauche.</p>}
            </section>
            <button onClick={() => setHookOpen(true)} className="flex items-center gap-3 rounded-[16px] p-4 text-left hover:opacity-90" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
              <span className="grid size-10 place-items-center rounded-[11px]" style={{ background: "rgb(249 115 22 / 0.16)", color: "#F97316" }}><Webhook className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <b className="block text-[14px]" style={{ color: "var(--sg-hi)" }}>Webhook des ventes</b>
                <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{hooks.length ? `${hooks.length} adresse${hooks.length > 1 ? "s" : ""} reçoi${hooks.length > 1 ? "vent" : "t"} chaque vente en direct` : "Aucune adresse : chaque vente peut partir chez toi en direct"}</span>
              </span>
              <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
            </button>
            <button onClick={() => { setTab("docs"); setOpen(null); }} className="flex items-center gap-3 rounded-[16px] p-4 text-left hover:opacity-90" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
              <span className="grid size-10 place-items-center rounded-[11px]" style={{ background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-mute)" }}><BookOpen className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <b className="block text-[14px]" style={{ color: "var(--sg-hi)" }}>Documentation</b>
                <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Toutes les routes, avec des exemples et un bouton pour les essayer.</span>
              </span>
              <ChevronRight className="size-4" style={{ color: "var(--sg-dim)" }} />
            </button>
          </div>
        </div>
      ) : open ? (
        <RouteDoc id={open} base={base} origin={origin} trial={trial} onBack={() => setOpen(null)} />
      ) : (
        <Docs origin={origin} onOpen={setOpen} />
      )}

      {hookOpen ? <HooksModal hooks={hooks} onClose={() => setHookOpen(false)} onDone={() => router.refresh()} /> : null}
      {fresh ? (
        <Modal title="Ta nouvelle clé" onClose={() => setFresh(null)}>
          <p className="mt-3 text-[13px]" style={{ color: "#F59E0B" }}>Copie-la maintenant : elle ne sera plus jamais affichée.</p>
          <div className="mt-3 flex items-center gap-2 rounded-[10px] p-3" style={{ background: "var(--sg-bg)", border: "1px solid var(--sg-line2)" }}>
            <code className="min-w-0 flex-1 break-all font-mono text-[12.5px]" style={{ color: "var(--sg-acc-soft)" }}>{fresh}</code>
            <CopyBtn text={fresh} />
          </div>
          <div className="mt-5 flex justify-end"><button className="sq-btn" onClick={() => setFresh(null)}>C’est copié</button></div>
        </Modal>
      ) : null}
    </div>
  );
}

function NewKey({ models, onDone }: { models: { id: number; name: string }[]; onDone: (k: string) => void }) {
  const [name, setName] = useState("");
  const [write, setWrite] = useState(false);
  const [sel, setSel] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const Radio = ({ on }: { on: boolean }) => (
    <span className="grid size-5 place-items-center rounded-full" style={on ? { background: "var(--sg-acc)", color: "#fff" } : { border: "1.5px solid var(--sg-line2)" }}>{on ? <Check className="size-3" /> : null}</span>
  );
  return (
    <section className="rounded-[18px] p-5" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <span className="grid size-11 place-items-center rounded-[12px] text-white" style={{ background: "var(--sg-grad, var(--sg-acc))" }}><KeyRound className="size-5" /></span>
      <p className="mt-3 text-[17px] font-bold" style={{ color: "var(--sg-hi)" }}>Nouvelle clé</p>
      <p className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Elle n’est affichée qu’une fois : garde-la comme un mot de passe.</p>
      <label className="mt-4 block">
        <span className="text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Nom</span>
        <input className="sq-field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Google Sheets" maxLength={60} />
      </label>
      <p className="mt-4 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Modèles lisibles</p>
      <div className="mt-1.5 overflow-hidden rounded-[12px]" style={{ border: "1px solid var(--sg-line)" }}>
        <button className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px]" style={{ background: !sel.length ? "rgb(var(--sg-acc-rgb) / 0.08)" : undefined }} onClick={() => setSel([])}>
          <Zap className="size-4" style={{ color: "var(--sg-acc-soft)" }} /><b className="flex-1" style={{ color: "var(--sg-hi)" }}>Toutes les modèles</b><Radio on={!sel.length} />
        </button>
        {models.map((m) => {
          const on = sel.includes(m.id);
          return (
            <button key={m.id} className="flex w-full items-center gap-2.5 border-t px-3 py-2.5 text-left text-[13px]" style={{ borderColor: "var(--sg-line)", background: on ? "rgb(var(--sg-acc-rgb) / 0.08)" : undefined }}
              onClick={() => setSel((s) => (on ? s.filter((x) => x !== m.id) : [...s, m.id]))}>
              <span className="grid size-6 place-items-center rounded-full text-[11px] font-bold" style={{ background: "rgb(var(--sg-ink) / 0.1)", color: "var(--sg-hi)" }}>{m.name.slice(0, 1)}</span>
              <span className="flex-1" style={{ color: "var(--sg-hi)" }}>{m.name}</span><Radio on={on} />
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--sg-dim)" }}>« Toutes » inclut les modèles ajoutées plus tard.</p>
      <div className="mt-4 flex items-center gap-3 rounded-[12px] p-3" style={{ background: "rgb(var(--sg-ink) / 0.04)", border: "1px solid var(--sg-line)" }}>
        <div className="flex-1">
          <p className="text-[13px] font-semibold" style={{ color: "var(--sg-hi)" }}>Autoriser les actions</p>
          <p className="text-[11.5px]" style={{ color: "var(--sg-mute)" }}>Envoyer un message à un fan. Laisse coupé pour un tableur.</p>
        </div>
        <button onClick={() => setWrite(!write)} aria-label="Autoriser les actions" className="relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors" style={{ background: write ? "var(--sg-acc)" : "rgb(var(--sg-ink) / 0.18)" }}>
          <i className="absolute top-[3px] size-5 rounded-full bg-white transition-all" style={{ left: write ? 21 : 3 }} />
        </button>
      </div>
      {err ? <p className="mt-3 text-[12.5px]" style={{ color: "#EF4444" }}>{err}</p> : null}
      <button className="sq-btn mt-4 w-full justify-center" style={{ height: 42 }} disabled={busy || !name.trim()} onClick={async () => {
        setBusy(true); setErr(null);
        try { const r = await post({ action: "create", name, scope: write ? "write" : "read", models: sel }); setName(""); setSel([]); setWrite(false); onDone(r.key); } catch (e) { setErr((e as Error).message); }
        setBusy(false);
      }}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Générer la clé</button>
    </section>
  );
}

function KeyRow({ k, models, hooksCount, onHooks, onError, onDone }: { k: Key; models: { id: number; name: string }[]; hooksCount: number; onHooks: () => void; onError: (e: string) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const names = k.models?.length ? k.models.map((id) => models.find((m) => m.id === id)?.name ?? "#" + id).join(", ") : "Toutes les modèles";
  const used = day(k.last_used_at);
  return (
    <div className="flex items-center gap-3 border-t px-4 py-3.5 first:border-t-0" style={{ borderColor: "var(--sg-line)", opacity: k.revoked_at ? 0.45 : 1 }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-[11px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.12)", color: "var(--sg-acc-soft)" }}><KeyRound className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>{k.name}</b>
          <span className="rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold" style={k.scope === "write" ? { background: "rgb(var(--sg-acc-rgb) / 0.16)", color: "var(--sg-acc-soft)" } : { background: "rgb(var(--sg-ink) / 0.08)", color: "var(--sg-mute)" }}>{k.scope === "write" ? "Lecture + actions" : "Lecture"}</span>
        </p>
        <p className="truncate text-[12px]" style={{ color: "var(--sg-dim)" }}><span className="font-mono">{k.prefix}…</span> · {names}</p>
        {!k.revoked_at ? <button onClick={onHooks} className="mt-0.5 text-[12.5px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>{hooksCount ? "Webhook des ventes · réglé" : "+ Webhook des ventes"}</button> : null}
      </div>
      <div className="text-right text-[12px]">
        <p style={{ color: "var(--sg-mute)" }}>{k.revoked_at ? "Révoquée" : used ? "Utilisée" : "Jamais utilisée"}</p>
        <p style={{ color: "var(--sg-hi)" }}>{k.revoked_at ? "le " + day(k.revoked_at) : used ? "le " + used : ""}</p>
      </div>
      {k.revoked_at ? <span className="w-8" /> : (
        <button className="grid size-8 place-items-center rounded-[9px] hover:opacity-80" style={{ color: "var(--sg-mute)" }} title="Révoquer" disabled={busy}
          onClick={async () => {
            if (!confirm(`Révoquer « ${k.name} » ? Les outils qui s’en servent n’auront plus accès.`)) return;
            setBusy(true);
            try { await post({ action: "revoke", id: k.id }); onDone(); } catch (e) { onError((e as Error).message); }
            setBusy(false);
          }}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</button>
      )}
    </div>
  );
}

function HooksModal({ hooks, onClose, onDone }: { hooks: Hook[]; onClose: () => void; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [show, setShow] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  async function act(k: string, fn: () => Promise<unknown>) {
    setBusy(k); setErr(null); setMsg(null);
    try { const r = await fn(); onDone(); return r; } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }
  return (
    <Modal title="Webhook des ventes" onClose={onClose} wide>
      <p className="mt-2 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>Chaque PPV payé part tout de suite en JSON vers ces adresses, signé avec l’en-tête x-mello-signature (HMAC SHA-256 du corps avec le secret). Valable pour toute l’agence, quelle que soit la clé.</p>
      <div className="mt-4 flex flex-col gap-2">
        {hooks.map((h) => (
          <div key={h.id} className="flex flex-wrap items-center gap-2 rounded-[10px] px-3 py-2 text-[12.5px]" style={{ background: "rgb(var(--sg-ink) / 0.04)", border: "1px solid var(--sg-line)" }}>
            <Webhook className="size-4" style={{ color: "var(--sg-mute)" }} />
            <span className="min-w-0 flex-1 truncate font-mono" style={{ color: "var(--sg-hi)" }}>{h.url}</span>
            <button className="sq-tool" onClick={() => setShow(show === h.id ? null : h.id)}>{show === h.id ? "Cacher le secret" : "Secret"}</button>
            <button className="sq-tool" disabled={busy !== null} onClick={async () => { const r = await act("t" + h.id, () => post({ id: h.id }, "/api/tg/hooks/test")); if (r) setMsg("Vente d’essai envoyée."); }}>
              {busy === "t" + h.id ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Tester
            </button>
            <button className="sg-icon-btn" title="Retirer" disabled={busy !== null} onClick={() => act("h" + h.id, () => post({ action: "hook-remove", id: h.id }))}><Trash2 className="size-4" /></button>
            {show === h.id ? <div className="flex w-full items-center gap-2"><code className="min-w-0 flex-1 break-all font-mono text-[11.5px]" style={{ color: "var(--sg-acc-soft)" }}>{h.secret}</code><CopyBtn text={h.secret} small /></div> : null}
          </div>
        ))}
        <div className="flex gap-2">
          <input className="sq-field" placeholder="https://monsite.fr/webhook/mello" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="sq-btn" disabled={!url.trim() || busy !== null} onClick={async () => { await act("add", () => post({ action: "hook-add", url })); setUrl(""); }}>Ajouter</button>
        </div>
        {err ? <p className="text-[12.5px]" style={{ color: "#EF4444" }}>{err}</p> : msg ? <p className="text-[12.5px]" style={{ color: "#10B981" }}>{msg}</p> : null}
      </div>
    </Modal>
  );
}

function Card({ icon, tone, title, sub, badge, onClick }: { icon: React.ReactNode; tone: string; title: string; sub: string; badge?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-[16px] p-3.5 text-left transition-colors hover:brightness-110" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-[11px] text-white" style={{ background: tone }}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2"><b className="truncate text-[14px]" style={{ color: "var(--sg-hi)" }}>{title}</b>{badge ? <span className="shrink-0 rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ background: "rgb(var(--sg-acc-rgb) / 0.18)", color: "var(--sg-acc-soft)" }}>{badge}</span> : null}</span>
        <span className="block truncate text-[12px]" style={{ color: "var(--sg-mute)" }}>{sub}</span>
      </span>
      <ChevronRight className="size-4 shrink-0" style={{ color: "var(--sg-dim)" }} />
    </button>
  );
}

function Docs({ origin, onOpen }: { origin: string; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-[22px] p-6" style={{ background: "linear-gradient(135deg, rgb(var(--sg-acc-rgb) / 0.95), #7C3AED)", boxShadow: "0 24px 60px -30px rgb(var(--sg-acc-rgb) / 0.9)" }}>
        <p className="text-[12.5px] font-semibold text-white/80">Bien démarrer</p>
        <p className="mt-1 text-[24px] font-bold text-white">Tes chiffres, où tu veux, en 3 étapes</p>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            ["Crée une clé", "Dans l’onglet Clés, donne-lui un nom et choisis ses modèles.", <div key="a" className="rounded-[10px] bg-black/40 p-3 font-mono text-[11px] text-white/90"><p className="text-white/60">Clés d’API</p><p className="mt-1.5 rounded-[6px] bg-white/10 px-2 py-1">Tableur agence · mello_x8K2…</p><p className="mt-1 rounded-[6px] bg-white/5 px-2 py-1">Reporting · mello_Rq1…</p></div>],
            ["Teste-la", "Colle-la dans « Clé d’essai » en haut, ouvre « Vérifier une clé » et clique Essayer.", <div key="b" className="rounded-[10px] bg-black/40 p-3 font-mono text-[11px] text-white/90"><p><span className="text-emerald-300">GET</span> /v1/ping</p><p className="mt-1.5 text-white/70">{`{ "ok": true, "accounts_count": 4 }`}</p></div>],
            ["Branche ton outil", "Google Sheets, un script… copie l’exemple, remplace la clé.", <div key="c" className="overflow-hidden rounded-[10px] bg-black/40 font-mono text-[11px] text-white/90"><p className="bg-emerald-700/70 px-3 py-1">Jour · Modèle · ⭐</p><p className="px-3 py-1">01/12 · Lisa · 7 150</p><p className="px-3 pb-2">02/12 · Lisa · 5 380</p></div>],
          ].map(([t, s, art], i) => (
            <div key={i} className="overflow-hidden rounded-[16px] bg-white/10 backdrop-blur" style={{ border: "1px solid rgb(255 255 255 / 0.18)" }}>
              <div className="h-[120px] p-4">{art}</div>
              <div className="flex gap-3 bg-black/10 p-4">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-[12px] font-bold" style={{ color: "#4F46E5" }}>{i + 1}</span>
                <div><p className="font-bold text-white">{t as string}</p><p className="text-[12.5px] text-white/80">{s as string}</p></div>
              </div>
            </div>
          ))}
        </div>
      </section>
      <div>
        <p className="mb-3 text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>Les données</p>
        <div className="grid gap-3 md:grid-cols-3">{ROUTES.filter((r) => r.group === "data").map((r) => <Card key={r.id} {...r} onClick={() => onOpen(r.id)} />)}</div>
      </div>
      <div>
        <p className="text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>Actions et temps réel</p>
        <p className="mb-3 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>L’envoi de message demande une clé créée avec « Autoriser les actions ».</p>
        <div className="grid gap-3 md:grid-cols-3">{ROUTES.filter((r) => r.group === "actions").map((r) => <Card key={r.id} {...r} onClick={() => onOpen(r.id)} />)}</div>
      </div>
      <div>
        <p className="mb-3 text-[16px] font-bold" style={{ color: "var(--sg-hi)" }}>Guides</p>
        <div className="grid gap-3 md:grid-cols-4">{GUIDES.map((g) => <Card key={g.id} icon={g.icon} tone={g.tone} title={g.title} sub={g.sub} onClick={() => onOpen("guide:" + g.id)} />)}</div>
      </div>
      <p className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>Adresse de base : {origin}/api/v1</p>
    </div>
  );
}

function RouteDoc({ id, base, origin, trial, onBack }: { id: string; base: string; origin: string; trial: string; onBack: () => void }) {
  const guide = id.startsWith("guide:") ? GUIDES.find((g) => "guide:" + g.id === id) : null;
  const r = ROUTES.find((x) => x.id === id);
  const [lang, setLang] = useState<"curl" | "js" | "py">("curl");
  const [q, setQ] = useState(r?.query ?? "");
  const [res, setRes] = useState<{ status: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const back = <button onClick={onBack} className="flex w-fit items-center gap-1 rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold" style={{ background: "rgb(var(--sg-ink) / 0.06)", color: "var(--sg-text)" }}><ChevronLeft className="size-4" />Documentation</button>;

  if (guide) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <section className="rounded-[18px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-[12px] text-white" style={{ background: guide.tone }}>{guide.icon}</span><p className="text-[22px] font-bold" style={{ color: "var(--sg-hi)" }}>{guide.title}</p></div>
          <div className="mt-4 flex flex-col gap-3">
            {guide.text.map((t, i) => t.includes("\n") ? (
              <pre key={i} className="overflow-x-auto rounded-[12px] p-4 font-mono text-[12px]" style={{ background: "var(--sg-bg)", color: "var(--sg-hi)", border: "1px solid var(--sg-line)" }}>{t.replace("ORIGIN", origin)}</pre>
            ) : <p key={i} className="text-[13.5px] leading-relaxed" style={{ color: "var(--sg-text)" }}>{t}</p>)}
          </div>
        </section>
      </div>
    );
  }
  if (!r) return back;
  const url = r.path.startsWith("/") ? origin + r.path + (q ? "?" + q : "") : "";
  const code = !url ? r.example
    : lang === "curl" ? `curl ${r.method === "POST" ? "-X POST " : ""}"${url}" \\\n  -H "Authorization: Bearer $CLE"${r.body ? ` \\\n  -H "content-type: application/json" \\\n  -d '${r.body}'` : ""}`
    : lang === "js" ? `const r = await fetch("${url}", {\n${r.method === "POST" ? `  method: "POST",\n` : ""}  headers: { Authorization: "Bearer " + CLE${r.body ? `, "content-type": "application/json"` : ""} },${r.body ? `\n  body: JSON.stringify(${r.body}),` : ""}\n});\nconsole.log(await r.json());`
    : `import requests\nr = requests.${r.method === "POST" ? "post" : "get"}("${url}",\n    headers={"Authorization": "Bearer " + CLE}${r.body ? `,\n    json=${r.body.replace(/"/g, "'")}` : ""})\nprint(r.json())`;
  async function run() {
    if (!r || r.method !== "GET") return;
    setBusy(true);
    try {
      const resp = await fetch(base + r.path.replace("/api/v1", "") + (q ? "?" + q : ""), { headers: { authorization: "Bearer " + trial } });
      const t = await resp.text();
      let body = t;
      try { body = JSON.stringify(JSON.parse(t), null, 2); } catch {}
      setRes({ status: resp.status, body });
    } catch {
      setRes({ status: 0, body: "Pas de réponse." });
    }
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-4">
      {back}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_400px]">
        <section className="rounded-[18px] p-6" style={{ background: "var(--sg-s1)", border: "1px solid var(--sg-line)" }}>
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-[12px] text-white" style={{ background: r.tone }}>{r.icon}</span>
            <div>
              <p className="flex items-center gap-2 font-mono text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
                <span className="rounded-[5px] px-1.5 py-0.5 font-bold" style={{ background: r.method === "GET" ? "rgb(16 185 129 / 0.16)" : "rgb(249 115 22 / 0.16)", color: r.method === "GET" ? "#10B981" : "#F97316" }}>{r.method}</span>{r.path}
              </p>
              <p className="text-[22px] font-bold" style={{ color: "var(--sg-hi)" }}>{r.title}</p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed" style={{ color: "var(--sg-text)" }}>{r.about}</p>
          {r.params.length ? <Fields title={r.method === "POST" ? "CORPS (JSON)" : "PARAMÈTRES"} list={r.params} /> : null}
          <Fields title="CE QUE LA RÉPONSE CONTIENT" list={r.fields} />
        </section>
        <section className="overflow-hidden rounded-[18px] lg:sticky lg:top-4" style={{ background: "#0d0d12", border: "1px solid var(--sg-line2)" }}>
          {url ? (
            <div className="flex items-center justify-between border-b px-3 py-2" style={{ borderColor: "rgb(255 255 255 / 0.08)" }}>
              <div className="flex gap-1">{(["curl", "js", "py"] as const).map((l) => <button key={l} onClick={() => setLang(l)} className="rounded-[7px] px-2.5 py-1 text-[12px] font-semibold" style={lang === l ? { background: "rgb(255 255 255 / 0.1)", color: "#fff" } : { color: "rgb(255 255 255 / 0.5)" }}>{l === "curl" ? "curl" : l === "js" ? "JavaScript" : "Python"}</button>)}</div>
              <CopyBtn text={code} small />
            </div>
          ) : null}
          {url ? <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-relaxed text-white/90">{code}</pre> : null}
          {r.method === "GET" ? (
            <div className="flex items-center gap-2 border-y px-3 py-2.5" style={{ borderColor: "rgb(255 255 255 / 0.08)" }}>
              {r.query !== undefined ? <input className="min-w-0 flex-1 rounded-[8px] bg-white/5 px-2 py-1.5 font-mono text-[11.5px] text-white outline-none" value={q} onChange={(e) => setQ(e.target.value)} /> : <span className="flex-1" />}
              <button className="sq-btn" style={{ height: 32 }} disabled={!trial || busy} onClick={run}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Essayer</button>
            </div>
          ) : null}
          {r.method === "GET" && !trial ? <p className="px-4 pt-2 text-[11px] text-white/45">Colle une clé en haut (« Clé d’essai ») pour essayer.</p> : null}
          <div className="flex items-center justify-between px-4 pt-3 text-[11.5px] text-white/60">
            <span>Réponse {res ? <b style={{ color: res.status === 200 ? "#10B981" : "#EF4444" }}>{res.status || "—"}</b> : <span className="text-white/40">· exemple</span>}</span>
            <CopyBtn text={res?.body ?? r.example} small />
          </div>
          <pre className="max-h-[420px] overflow-auto p-4 pt-2 font-mono text-[11.5px] leading-relaxed text-white/85">{res?.body ?? r.example}</pre>
        </section>
      </div>
    </div>
  );
}

function Fields({ title, list }: { title: string; list: Field[] }) {
  return (
    <>
      <p className="mt-6 text-[11px] font-semibold tracking-[0.14em]" style={{ color: "var(--sg-mute)" }}>{title}</p>
      <div className="mt-2 overflow-hidden rounded-[12px]" style={{ background: "rgb(var(--sg-ink) / 0.03)", border: "1px solid var(--sg-line)" }}>
        {list.map(([n, t, s]) => (
          <div key={n} className="border-t px-3.5 py-2.5 first:border-t-0" style={{ borderColor: "var(--sg-line)" }}>
            <p className="flex items-center gap-2"><code className="rounded-[5px] px-1.5 py-0.5 font-mono text-[11.5px]" style={{ background: "rgb(var(--sg-acc-rgb) / 0.14)", color: "var(--sg-acc-soft)" }}>{n}</code>{t ? <span className="text-[11.5px]" style={{ color: "var(--sg-dim)" }}>{t}</span> : null}</p>
            <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-text)" }}>{s}</p>
          </div>
        ))}
      </div>
    </>
  );
}

