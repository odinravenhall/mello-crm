// Intégrations (étape 6, 3e partie) : clés des services (scellées en base), webhook des ventes,
// OnlyChat (IA qui vend sur Telegram) et ElevenLabs (voix des modèles).
// Les clés OnlyChat et ElevenLabs sont collées par l'admin dans Mello : jamais dans le code.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile } = require("node:child_process");

const DATA = process.env.DATA_DIR || "/data";
const VOICE = path.join(DATA, "voice");
const CLIPS = path.join(VOICE, "clips");
const SAMPLES = path.join(VOICE, "samples");
fs.mkdirSync(CLIPS, { recursive: true });
fs.mkdirSync(SAMPLES, { recursive: true });

const SCHEMA = `
alter table tg_accounts add column if not exists oc_creator_id text;
alter table tg_accounts add column if not exists oc_creator_name text;
alter table tg_accounts add column if not exists oc_state jsonb;
alter table tg_accounts add column if not exists oc_conn text;
alter table tg_fans add column if not exists oc_fan_id text;
alter table tg_fans add column if not exists oc_ai boolean;
alter table tg_fans add column if not exists oc_spent_usd numeric;
alter table tg_fans add column if not exists oc_at timestamptz;
create table if not exists tg_voices (
  account_id int primary key references tg_accounts(id) on delete cascade,
  voice_id text not null,
  name text,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists voice_clips (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  text text not null,
  file text,
  duration int,
  chars int,
  by_id int,
  by_name text,
  created_at timestamptz not null default now(),
  sent_to text,
  sent_at timestamptz
);
create index if not exists voice_clips_acc on voice_clips(account_id, created_at desc);
`;

const run = (cmd, args) => new Promise((ok) => execFile(cmd, args, { timeout: 120_000 }, (e, out) => ok(e ? null : String(out))));

module.exports = function integr({ sql, chat, seal, open, vault, scripts }) {
  // ---------- Clés des services ----------
  async function secrets() {
    const [r] = await sql`select value from settings where key = 'secrets'`;
    return r?.value || {};
  }
  async function keyOf(name) {
    const s = await secrets();
    try { return s[name] ? open(s[name]) : null; } catch { return null; }
  }
  async function storeKey(name, k) {
    const s = await secrets();
    if (k) s[name] = seal(k); else delete s[name];
    await sql`insert into settings (key, value) values ('secrets', ${sql.json(s)}) on conflict (key) do update set value = excluded.value`;
  }

  // ---------- Webhook des ventes (Gestion → API) ----------
  // Réglage « api » (écrit par le site) : { webhooks: [{ id, url, secret }] }. Chaque PPV payé est envoyé en JSON, signé.
  const deliveries = [];
  async function salePayload(ppvId) {
    const [p] = await sql`select p.id, p.account_id, a.name as model, p.user_id, f.first_name, f.last_name, f.username,
        p.stars, p.kind, p.sent_by_name, p.sent_at, p.paid_at, p.campaign_id, p.vault_id
      from tg_ppv p join tg_accounts a on a.id = p.account_id left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
      where p.id = ${ppvId}`;
    if (!p) return null;
    return {
      event: "sale", id: p.id, paid_at: p.paid_at, sent_at: p.sent_at,
      model: { id: p.account_id, name: p.model },
      fan: { id: p.user_id, name: [p.first_name, p.last_name].filter(Boolean).join(" ") || null, username: p.username || null },
      stars: p.stars, usd_estimate: Math.round(p.stars * 0.013 * 100) / 100, kind: p.kind,
      sent_by: p.sent_by_name || null, source: p.campaign_id ? "mass" : "chat",
    };
  }
  async function deliver(hook, body) {
    const raw = JSON.stringify(body);
    const sig = crypto.createHmac("sha256", String(hook.secret || "")).update(raw).digest("hex");
    let status = 0, error = null;
    try {
      const r = await fetch(hook.url, { method: "POST", headers: { "content-type": "application/json", "x-mello-event": body.event, "x-mello-signature": "sha256=" + sig }, body: raw, redirect: "error", signal: AbortSignal.timeout(10_000) });
      status = r.status;
      if (!r.ok) error = "réponse " + r.status;
    } catch (e) {
      error = e?.message || "injoignable";
    }
    deliveries.unshift({ hook: hook.id, url: hook.url, event: body.event, id: body.id ?? null, status, error, at: new Date().toISOString() });
    deliveries.length = Math.min(deliveries.length, 30);
    return { status, error };
  }
  async function hooksList() {
    const [r] = await sql`select value from settings where key = 'api'`;
    return (r?.value?.webhooks || []).filter((h) => /^https:\/\//.test(h.url || ""));
  }
  chat.hooks.paid.push(async (acc, ppvId) => {
    const hooks = await hooksList();
    if (!hooks.length) return;
    const body = await salePayload(ppvId);
    if (body) for (const h of hooks) await deliver(h, body);
  });
  async function testHook(id) {
    const h = (await hooksList()).find((x) => x.id === id);
    if (!h) throw new Error("Webhook introuvable");
    const r = await deliver(h, { event: "test", id: null, sent_at: new Date().toISOString(), message: "Test de Mello : les ventes arriveront ici." });
    if (r.error) throw new Error("Le webhook ne répond pas bien : " + r.error);
    return { ok: true, status: r.status };
  }

  // ---------- OnlyChat ----------
  // Seulement ces fonctions : lire, et couper / rallumer l'IA d'un fan. Jamais d'envoi de message par OnlyChat depuis Mello.
  const OC_URL = process.env.ONLYCHAT_URL || "https://mcp.only-chat.ai/mcp";
  const OC_ALLOWED = new Set(["get_organization", "list_creators", "get_creator", "get_ai_status", "list_fans", "toggle_fan_ai", "get_stats", "list_scripts", "get_script", "list_script_folders", "get_media_batch"]);
  // Connexion OnlyChat (10/12/2026) : chaque modèle peut avoir SON compte OnlyChat (tg_accounts.oc_conn, chiffré),
  // sinon elle utilise celui de l'agence (settings « secrets »). Une connexion = { session } (e-mail/mot de passe via le
  // service oc, profil navigateur propre à la modèle) ou { oauth } (« Se connecter avec OnlyChat ») ou { key } (clé API).
  const OC_TOKEN = "https://api.app.only-chat.ai/oauth/token";
  const OC_SVC = process.env.OC_URL || "http://oc:3600";
  const parse = (raw) => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
  async function ocOAuth() { return parse(await keyOf("onlychat_oauth")); }
  async function ocSessionCfg() { return parse(await keyOf("onlychat_session")); }
  async function agencyConn() {
    const session = await ocSessionCfg();
    if (session) { const [o] = await sql`select value from settings where key = 'onlychat_org'`; return { acc: null, own: false, session, orgId: o?.value?.id || null }; }
    const oauth = await ocOAuth();
    if (oauth) return { acc: null, own: false, oauth };
    const key = await keyOf("onlychat");
    return key ? { acc: null, own: false, key } : null;
  }
  async function ownConn(acc) {
    if (!acc) return null;
    const [r] = await sql`select oc_conn from tg_accounts where id = ${acc}`;
    if (!r?.oc_conn) return null;
    let c = null;
    try { c = JSON.parse(open(r.oc_conn)); } catch {}
    return c ? { ...c, acc, own: true } : null;
  }
  const connOf = async (acc) => (await ownConn(acc)) || (await agencyConn());
  // Enregistre une connexion modifiée (jeton renouvelé, organisation trouvée…) là d'où elle vient.
  async function connSave(c) {
    if (c.own) {
      const { session, oauth, key, orgId, org } = c;
      await sql`update tg_accounts set oc_conn = ${seal(JSON.stringify({ session, oauth, key, orgId, org }))} where id = ${c.acc}`;
    } else if (c.oauth) await storeKey("onlychat_oauth", JSON.stringify(c.oauth));
    else if (c.session) {
      await storeKey("onlychat_session", JSON.stringify(c.session));
      if (c.orgId) await sql`insert into settings (key, value) values ('onlychat_org', ${sql.json({ id: c.orgId, name: c.org || null })}) on conflict (key) do update set value = excluded.value`;
    }
  }
  // Changer de compte OnlyChat pour une modèle : sa liaison à une modèle OnlyChat ne vaut plus.
  async function unlinkModel(acc) {
    await sql`update tg_accounts set oc_creator_id = null, oc_creator_name = null, oc_state = null where id = ${acc}`;
    await sql`update tg_fans set oc_fan_id = null, oc_ai = null, oc_spent_usd = null, oc_at = null where account_id = ${acc}`;
  }
  async function setOwn(acc, conn) {
    await sql`update tg_accounts set oc_conn = ${conn ? seal(JSON.stringify(conn)) : null} where id = ${acc}`;
    await unlinkModel(acc);
  }

  const refreshing = new Map();
  async function ocRefresh(c) {
    const t = c.oauth;
    if (!t?.refresh || !t.client) throw new Error("La connexion OnlyChat a expiré : reconnecte-toi (Gestion → Comptes → OnlyChat).");
    const r = await fetch(OC_TOKEN, {
      method: "POST", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh, client_id: t.client, resource: OC_URL }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error("La connexion OnlyChat a expiré ou a été révoquée : reconnecte-toi (Gestion → Comptes → OnlyChat).");
    c.oauth = { ...t, access: j.access_token, refresh: j.refresh_token || t.refresh, exp: j.expires_in ? Date.now() + j.expires_in * 1000 : null };
    await connSave(c);
    return c.oauth;
  }
  async function tokenOf(c, force) {
    if (c.key) return { k: c.key, oauth: false };
    let t = c.oauth;
    if (force || (t.exp && t.exp - 120_000 < Date.now())) {
      const id = c.acc || "agence";
      if (!refreshing.has(id)) refreshing.set(id, ocRefresh(c).finally(() => refreshing.delete(id)));
      t = await refreshing.get(id);
    }
    return { k: t.access, oauth: true };
  }

  // ---------- OnlyChat par e-mail / mot de passe (service oc) ----------
  // La session vit dans le conteneur oc (profil navigateur + proxy). Mello ne garde que le nom du profil.
  async function ocSvc(path, method, payload, session) {
    if (!session) throw new Error("OnlyChat n’est pas relié (Gestion → Comptes → OnlyChat)");
    const opts = { method, signal: AbortSignal.timeout(180_000), headers: {} };
    if (method === "POST") {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify({ account: session.account, proxy: session.proxy, ...payload });
    }
    const r = await fetch(OC_SVC + path, opts);
    const j = await r.json().catch(() => ({}));
    if (r.status >= 400) throw new Error(j.error || "Service OnlyChat : " + r.status);
    return j;
  }
  async function ocSessionCall(c, path, method = "GET", payload) {
    const j = await ocSvc("/call", "POST", { path, method, body: payload }, c.session);
    if (j.status === 401 || j.status === 403) throw new Error("Session OnlyChat expirée : reconnecte-toi (Gestion → Comptes → OnlyChat)");
    if (j.status >= 400) throw new Error("OnlyChat répond " + j.status);
    try { return JSON.parse(j.body); } catch { return {}; }
  }
  async function ocOrg(c) {
    if (c.orgId) return c.orgId;
    const org = await ocSessionCall(c, "/organization/me");
    if (!org?.id) return null;
    c.orgId = org.id; c.org = org.name || null;
    await connSave(c);
    return c.orgId;
  }
  async function ocSession(c, name, args = {}) {
    const o = await ocOrg(c);
    if (!o) throw new Error("Organisation OnlyChat inconnue : relance la connexion");
    const call = (p, m, b) => ocSessionCall(c, p, m, b);
    const q = (x) => "?organizationId=" + o + (x ? "&" + x : "");
    const cid = args.creatorId ? String(args.creatorId) : null;
    const base = cid ? "/telegram-bridge/creator/" + encodeURIComponent(cid) : null;
    switch (name) {
      case "get_organization": {
        const org = await call("/organization/me");
        return { organization: { name: org.name, balance: org.balance } };
      }
      case "list_creators": {
        const r = await call("/telegram-bridge/creator" + q("pageIndex=0&pageSize=" + (args.pageSize || 100) + "&search=" + encodeURIComponent(args.search || "")));
        return { telegram: arr(r) };
      }
      case "get_creator": return { creator: await call(base + q()) };
      case "get_ai_status": {
        const cr = await call(base + q());
        return { aiEnabled: cr.aiEnabled ?? null, scheduleEnabled: cr.scheduleEnabled ?? null };
      }
      case "list_fans": {
        const r = await call(base + "/follows" + q("pageIndex=" + (args.pageIndex || 0) + "&pageSize=" + (args.pageSize || 100) + "&search=" + encodeURIComponent(args.search || "")));
        return { data: arr(r) };
      }
      case "toggle_fan_ai":
        return await call(base + "/follows/" + encodeURIComponent(String(args.fanId)) + "/toggle-ai" + q("aiEnabled=" + (args.aiEnabled ? "true" : "false")), "PATCH");
      case "get_stats": {
        const ids = (args.creatorIds || []).join(",");
        const from = new Date(args.startDate || Date.now() - 30 * 86400e3).toISOString();
        const to = new Date(args.endDate || Date.now()).toISOString();
        return await call("/telegram-bridge/stats" + q("creatorIds=" + encodeURIComponent(ids) + "&startDate=" + encodeURIComponent(from) + "&endDate=" + encodeURIComponent(to) + "&timezone=Europe%2FParis"));
      }
      case "list_scripts":
        return { data: arr(await call(base + "/scripts" + q("pageIndex=0&pageSize=500&search=&sort=createdAt&sortDirection=desc"))) };
      case "get_script": {
        const r = await call(base + "/scripts" + q("pageIndex=0&pageSize=500&search=&sort=createdAt&sortDirection=desc"));
        return { script: arr(r).find((x) => String(x.id) === String(args.scriptId)) || null };
      }
      case "list_script_folders":
        return { data: arr(await call(base + "/script-folders" + q())) };
      case "get_media_batch": {
        const ids = (args.mediaIds || args.ids || []).map((i) => encodeURIComponent(i)).join(",");
        return await call(base + "/media" + q("ids=" + ids));
      }
      default:
        throw new Error("Outil non traduit en mode session : " + name);
    }
  }
  // acc donné = le compte OnlyChat de cette modèle (profil navigateur « m<acc> ») ; sinon celui de l'agence.
  async function ocSessionLogin(b, acc) {
    const email = String(b.email || "").trim();
    const password = String(b.password || "");
    if (!email || !password) throw new Error("E-mail et mot de passe requis");
    const session = { account: acc ? "m" + acc : String(b.account || "test1"), proxy: String(b.proxy || ""), email, at: new Date().toISOString() };
    if (acc) await setOwn(acc, { session });
    else { await storeKey("onlychat_session", JSON.stringify(session)); await sql`delete from settings where key = 'onlychat_org'`; }
    const { ticket } = await ocSvc("/login", "POST", { email, password }, session);
    return { ticket };
  }
  async function sessionConn(acc) {
    const c = acc ? await ownConn(acc) : await agencyConn();
    if (!c?.session) throw new Error("Aucune connexion OnlyChat par e-mail en cours");
    return c;
  }
  async function ocSessionPoll(ticket, acc) {
    if (!ticket) throw new Error("Ticket manquant");
    const c = await sessionConn(acc);
    const j = await ocSvc("/result?t=" + encodeURIComponent(ticket), "GET", null, c.session);
    if (j.state === "error") throw new Error(j.error || "Connexion OnlyChat échouée");
    if (j.state === "done") {
      let org = null;
      for (let i = 0; i < 8 && !org; i++) { org = await ocSessionCall(c, "/organization/me").catch(() => null); if (!org) await new Promise((r) => setTimeout(r, 2500)); }
      if (org?.id) { c.orgId = org.id; c.org = org.name || null; }
      c.session = { ...c.session, org: org?.name || null, ok: true };
      await connSave(c);
    }
    return { state: j.state, url: j.url, text: j.text, error: j.error };
  }
  async function ocSessionCode(ticket, link, acc) {
    if (!ticket) throw new Error("Ticket manquant");
    const c = await sessionConn(acc);
    await ocSvc("/code", "POST", { t: ticket, link: String(link || "") }, c.session);
    return { ok: true };
  }
  // Déconnexion : une modèle qui avait son compte revient à celui de l'agence ; sans modèle, c'est celui de l'agence.
  async function ocSessionLogout(acc) {
    if (acc) { await setOwn(acc, null); return { ok: true }; }
    await storeKey("onlychat_session", null);
    await sql`delete from settings where key = 'onlychat_org'`;
    return { ok: true };
  }

  // ctx : { acc } (connexion de la modèle, sinon de l'agence), { conn } (déjà lue) ou { key } (clé à essayer).
  async function oc(name, args = {}, ctx = {}, retried) {
    if (!OC_ALLOWED.has(name)) throw new Error("Fonction OnlyChat non permise : " + name);
    const c = ctx.key ? { key: ctx.key, own: false, acc: null } : ctx.conn || (await connOf(ctx.acc));
    if (!c) throw new Error("OnlyChat n’est pas relié (Gestion → Comptes → OnlyChat → Se connecter).");
    if (c.session) return ocSession(c, name, args);
    const tok = await tokenOf(c, retried);
    const r = await fetch(OC_URL, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(45_000),
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + tok.k },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    if ((r.status === 401 || r.status === 403) && tok.oauth && !retried) return oc(name, args, { conn: c }, true);
    if (r.status === 401 || r.status === 403) throw new Error(tok.oauth ? "OnlyChat a coupé l’accès de Mello : reconnecte-toi" : "OnlyChat refuse la clé (révoquée ?)");
    if (!r.ok) throw new Error("OnlyChat répond " + r.status);
    let j;
    const txt = await r.text();
    try { j = JSON.parse(txt); } catch { j = JSON.parse((txt.match(/^data: (.*)$/m) || [])[1] || "{}"); }
    const text = j.result?.content?.[0]?.text;
    if (j.error || j.result?.isError || !text) throw new Error("OnlyChat (" + name + ") : " + (/rate_limited/.test(text || "") ? "limite atteinte, réessaie dans une minute" : String(text || j.error?.message || "erreur").slice(0, 200)));
    try { return JSON.parse(text); } catch { return { text }; }
  }
  const arr = (x) => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : Array.isArray(x?.items) ? x.items : []);

  // Retour de « Se connecter avec OnlyChat » (route du site /api/onlychat/callback) ; b.acc = pour cette modèle.
  async function ocSetOAuth(b) {
    const access = String(b?.access || "");
    if (!access) throw new Error("Accès OnlyChat manquant");
    const org = await oc("get_organization", {}, { key: access });
    const x = org?.organization || org;
    const t = { access, refresh: b.refresh || null, client: String(b.clientId || ""), exp: b.expiresIn ? Date.now() + Number(b.expiresIn) * 1000 : null, org: x?.name || null, email: x?.ownerEmail || x?.email || null, at: new Date().toISOString() };
    const acc = Number(b.acc) || null;
    if (acc) { await setOwn(acc, { oauth: t }); return { ok: true, org: t.org }; }
    await storeKey("onlychat_oauth", JSON.stringify(t));
    await storeKey("onlychat", null);
    return { ok: true, org: t.org };
  }
  async function ocSetKey(k, acc) {
    k = String(k || "").trim();
    if (acc) {
      if (!k) { await setOwn(acc, null); return { ok: true }; }
      const org = await oc("get_organization", {}, { key: k });
      const name = org?.name || org?.organization?.name || null;
      await setOwn(acc, { key: k, org: name });
      return { ok: true, org: name };
    }
    if (!k) { await storeKey("onlychat", null); await storeKey("onlychat_oauth", null); return { ok: true }; }
    const org = await oc("get_organization", {}, { key: k });
    await storeKey("onlychat", k);
    return { ok: true, org: org?.name || org?.organization?.name || null };
  }
  // État vu depuis une modèle : son compte à elle (own) ou celui de l'agence, et si l'agence en a un.
  async function ocStatus(acc) {
    const own = await ownConn(acc);
    const ag = await agencyConn();
    const c = own || ag;
    let org = null, error = null;
    if (c) {
      try {
        const o = await oc("get_organization", {}, { conn: c });
        const x = o?.organization || o;
        org = { name: x?.name ?? null, balance: x?.creditBalance ?? x?.balance ?? x?.credits ?? null };
      } catch (e) { error = e.message; }
    }
    const mode = !c ? null : c.session ? "session" : c.oauth ? "oauth" : "key";
    const accounts = await sql`select id, name, oc_creator_id, oc_creator_name, oc_state, oc_conn is not null as oc_own from tg_accounts where session_enc is not null order by created_at`;
    return { hasKey: !!c, own: !!own, agency: !!ag, mode, since: c?.session?.at || c?.oauth?.at || null, email: c?.session?.email || c?.oauth?.email || null, org, error, accounts };
  }
  async function ocCreators(acc) {
    const r = await oc("list_creators", { platform: "telegram", pageSize: 100 }, { acc });
    return arr(r.telegram ?? r).map((c) => ({ id: String(c.id), name: c.name, ai: c.aiEnabled ?? c.aiStatus ?? null, sync: c.syncStatus ?? null, username: c.username ?? c.telegramUsername ?? null }));
  }
  async function ocLink(acc, creatorId) {
    if (!creatorId) { await unlinkModel(acc); return { ok: true }; }
    const c = (await ocCreators(acc)).find((x) => x.id === String(creatorId));
    if (!c) throw new Error("Cette modèle n’existe pas dans ce compte OnlyChat (Telegram)");
    const [taken] = await sql`select name from tg_accounts where oc_creator_id = ${c.id} and id <> ${acc}`;
    if (taken) throw new Error("Déjà reliée à " + taken.name);
    await sql`update tg_accounts set oc_creator_id = ${c.id}, oc_creator_name = ${c.name}, oc_state = ${sql.json({ at: null, error: null })} where id = ${acc}`;
    ocSync(acc).catch(() => {});
    return { ok: true };
  }

  const syncing = new Set();
  async function ocSync(acc) {
    if (syncing.has(acc)) return { ok: true, running: true };
    const [a] = await sql`select oc_creator_id, oc_state from tg_accounts where id = ${acc}`;
    if (!a?.oc_creator_id) throw new Error("Modèle pas reliée à OnlyChat");
    syncing.add(acc);
    const cid = a.oc_creator_id;
    const state = { ...(a.oc_state || {}), error: null };
    try {
      let n = 0, matched = 0;
      for (let p = 0; p < 10; p++) {
        const page = arr(await oc("list_fans", { creatorId: cid, platform: "telegram", sort: "lastInteractionAt", sortDirection: "desc", pageSize: 100, pageIndex: p }, { acc }));
        for (const f of page) {
          n++;
          const tgId = String(f.telegramFanId || "");
          if (!tgId) continue;
          const spent = Number(f.totalSpentUsd ?? f.totalSpent ?? 0) || 0;
          const ai = f.aiEnabled ?? f.ai ?? null;
          const [u] = await sql`update tg_fans set oc_fan_id = ${String(f.fanId || f.id)}, oc_ai = ${ai == null ? null : !!ai}, oc_spent_usd = ${spent}, oc_at = now()
            where account_id = ${acc} and user_id = ${tgId} returning 1`;
          if (u) matched++;
        }
        if (page.length < 100) break;
      }
      const to = new Date(), from = new Date(Date.now() - 30 * 86400e3);
      let stats = null;
      try { stats = await oc("get_stats", { platform: "telegram", creatorIds: [cid], startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10), timezone: "Europe/Paris" }, { acc }); } catch (e) { state.statsError = e.message; }
      let creator = null;
      try { creator = await oc("get_creator", { creatorId: cid, platform: "telegram" }, { acc }); } catch {}
      const c = creator?.creator || creator;
      Object.assign(state, { at: new Date().toISOString(), fans: n, matched, ai: c?.aiEnabled ?? null, sync: c?.syncStatus ?? null, stats: summarizeStats(stats) });
    } catch (e) {
      state.error = e.message;
    } finally {
      syncing.delete(acc);
      await sql`update tg_accounts set oc_state = ${sql.json(state)} where id = ${acc}`;
    }
    return { ok: !state.error, state };
  }
  // Les chiffres de get_stats sur 30 jours, en gardant ce qui est lisible (montants et compteurs du premier niveau).
  function summarizeStats(s) {
    if (!s || typeof s !== "object") return null;
    const root = Array.isArray(s.creators) ? s.creators[0] : s.stats || s;
    const out = {};
    const walk = (o, pre, depth) => {
      for (const [k, v] of Object.entries(o || {})) {
        if (typeof v === "number" && Number.isFinite(v)) out[pre + k] = v;
        else if (v && typeof v === "object" && !Array.isArray(v) && depth < 2) walk(v, pre + k + ".", depth + 1);
      }
    };
    walk(root, "", 0);
    return Object.keys(out).length ? out : null;
  }
  setInterval(async () => {
    const rows = await sql`select id from tg_accounts where oc_creator_id is not null`.catch(() => []);
    for (const r of rows) await ocSync(r.id).catch(() => {});
  }, 20 * 60_000).unref();

  // IA OnlyChat d'un fan (fiche du fan dans la conversation).
  async function ocFan(acc, uid, on) {
    const [a] = await sql`select oc_creator_id from tg_accounts where id = ${acc}`;
    if (!a?.oc_creator_id) throw new Error("Modèle pas reliée à OnlyChat");
    let [f] = await sql`select oc_fan_id, first_name, username from tg_fans where account_id = ${acc} and user_id = ${uid}`;
    if (!f) throw new Error("Fan introuvable");
    let fanId = f.oc_fan_id;
    if (!fanId) {
      for (const q of [f.username, f.first_name].filter(Boolean)) {
        const hit = arr(await oc("list_fans", { creatorId: a.oc_creator_id, platform: "telegram", search: q, pageSize: 50 }, { acc })).find((x) => String(x.telegramFanId) === String(uid));
        if (hit) { fanId = String(hit.fanId || hit.id); break; }
      }
      if (!fanId) throw new Error("Ce fan n’est pas (encore) dans OnlyChat");
      await sql`update tg_fans set oc_fan_id = ${fanId} where account_id = ${acc} and user_id = ${uid}`;
    }
    await oc("toggle_fan_ai", { creatorId: a.oc_creator_id, platform: "telegram", fanId, aiEnabled: !!on }, { acc });
    await sql`update tg_fans set oc_ai = ${!!on}, oc_at = now() where account_id = ${acc} and user_id = ${uid}`;
    return { ok: true, on: !!on };
  }

  // Scripts OnlyChat : la liste, puis l'import dans les scripts de Mello (les médias passent dans le coffre de la modèle).
  async function ocScripts(acc) {
    const [a] = await sql`select oc_creator_id from tg_accounts where id = ${acc}`;
    if (!a?.oc_creator_id) throw new Error("Modèle pas reliée à OnlyChat");
    const out = [];
    for (let p = 0; p < 5; p++) {
      const page = arr(await oc("list_scripts", { creatorId: a.oc_creator_id, platform: "telegram", pageSize: 100, pageIndex: p }, { acc }));
      for (const s of page) out.push({ id: String(s.id), name: s.name, active: s.isActive ?? s.active ?? null, folder: s.folder?.name ?? s.folderName ?? null, steps: (s.steps || []).length, preview: (s.steps || []).slice(0, 3).map((x) => String(x.message || x.preMediaText || "").slice(0, 120)) });
      if (page.length < 100) break;
    }
    const imported = await sql`select description from scripts where account_id = ${acc} and description like 'OnlyChat #%'`;
    const done = new Set(imported.map((r) => r.description.slice(10).split(" ")[0]));
    return { scripts: out.map((s) => ({ ...s, imported: done.has(s.id) })) };
  }
  async function download(url) {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error("média " + r.status);
    const type = r.headers.get("content-type") || "";
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 200 * 1024 * 1024) throw new Error("média trop gros");
    return { buf, type };
  }
  async function ocImport(acc, ids, by) {
    const [a] = await sql`select oc_creator_id from tg_accounts where id = ${acc}`;
    if (!a?.oc_creator_id) throw new Error("Modèle pas reliée à OnlyChat");
    ids = (Array.isArray(ids) ? ids : []).map(String).slice(0, 30);
    if (!ids.length) throw new Error("Choisis au moins un script");
    // Dossier « OnlyChat » côté scripts, catégorie « OnlyChat » côté coffre.
    let [fold] = await sql`select id from script_folders where account_id = ${acc} and name = 'OnlyChat'`;
    if (!fold) { await scripts.folder(acc, { name: "OnlyChat" }); [fold] = await sql`select id from script_folders where account_id = ${acc} and name = 'OnlyChat'`; }
    let [cat] = await sql`select id from vault_categories where account_id = ${acc} and name = 'OnlyChat'`;
    if (!cat) { await vault.category(acc, { name: "OnlyChat" }); [cat] = await sql`select id from vault_categories where account_id = ${acc} and name = 'OnlyChat'`; }
    const report = [];
    for (const sid of ids) {
      try {
        const g = await oc("get_script", { creatorId: a.oc_creator_id, platform: "telegram", scriptId: sid }, { acc });
        const s = g.script || g;
        const steps = [];
        let missing = 0;
        for (const st of s.steps || []) {
          if (st.preMediaText) steps.push({ text: String(st.preMediaText) });
          const mids = (st.mediaIds || st.media?.map?.((m) => m.id) || []).map(String);
          let vaultId = null;
          if (mids.length) {
            try {
              const mb = arr(await oc("get_media_batch", { creatorId: a.oc_creator_id, platform: "telegram", mediaIds: [mids[0]] }, { acc }));
              const m = mb[0] || {};
              const url = m.url || m.originalUrl || m.fullUrl || m.previewUrl || m.previewUrls?.[0] || m.thumbnailUrl;
              if (!url) throw new Error("pas d’adresse");
              const kind = String(m.type || "").toLowerCase();
              const { buf, type } = await download(url);
              const mime = type.startsWith("image/") || type.startsWith("video/") || type.startsWith("audio/") ? type : kind.includes("video") ? "video/mp4" : kind.includes("audio") ? "audio/mpeg" : "image/jpeg";
              const up = await vault.upload(acc, buf, { name: `onlychat-${mids[0]}.${mime.split("/")[1].replace("jpeg", "jpg").replace("mpeg", "mp3")}`, type: mime, cat: cat.id, title: String(m.description || "").slice(0, 80) || "OnlyChat " + mids[0] }, by);
              vaultId = up.id;
            } catch {
              missing++;
            }
            if (mids.length > 1) missing += mids.length - 1;
          }
          const price = Math.round(Number(st.price) || 0);
          const text = String(st.message || "").trim();
          if (!text && !vaultId) { if (mids.length) steps.push({ text: "(média OnlyChat à rechoisir dans le coffre)" }); continue; }
          steps.push({ text, vault_id: vaultId, stars: vaultId && price >= 1 ? Math.min(price, 10000) : 0 });
          for (const pm of st.postMediaMessages || st.postMediaTexts || []) {
            const t = typeof pm === "string" ? pm : pm?.text || pm?.message;
            if (t) steps.push({ text: String(t) });
          }
        }
        if (!steps.length) throw new Error("script vide");
        const r = await scripts.save(acc, { name: String(s.name || "Script OnlyChat").slice(0, 80), folder: fold.id, description: `OnlyChat #${sid} importé`, steps: steps.slice(0, 60) }, by);
        report.push({ id: sid, ok: true, script: r.id, steps: steps.length, missing });
      } catch (e) {
        report.push({ id: sid, ok: false, error: e.message });
      }
    }
    return { report };
  }

  // ---------- ElevenLabs : la voix de chaque modèle ----------
  const EL = "https://api.elevenlabs.io";
  async function el(p, { method = "GET", json, body, headers, raw, key } = {}) {
    const k = key || (await keyOf("elevenlabs"));
    if (!k) throw new Error("La clé ElevenLabs n’est pas collée (Chatting → Audio IA).");
    const r = await fetch(EL + p, {
      method, signal: AbortSignal.timeout(120_000),
      headers: { "xi-api-key": k, ...(json ? { "content-type": "application/json" } : {}), ...(headers || {}) },
      body: json ? JSON.stringify(json) : body,
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      let msg = t;
      try { const j = JSON.parse(t); msg = j.detail?.message || j.detail?.status || j.detail || j.message || t; } catch {}
      if (r.status === 401) throw new Error("ElevenLabs refuse la clé");
      throw new Error("ElevenLabs : " + String(typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 200));
    }
    return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
  }
  async function elSetKey(k) {
    k = String(k || "").trim();
    if (!k) { await storeKey("elevenlabs", null); return { ok: true }; }
    await el("/v1/voices", { key: k });
    await storeKey("elevenlabs", k);
    return { ok: true };
  }
  async function elStatus(models) {
    const has = !!(await keyOf("elevenlabs"));
    let sub = null, error = null;
    if (has) {
      try {
        const s = await el("/v1/user/subscription");
        sub = { tier: s.tier, used: s.character_count, limit: s.character_limit, reset: s.next_character_count_reset_unix ? new Date(s.next_character_count_reset_unix * 1000).toISOString() : null };
      } catch (e) { error = e.message; }
    }
    const voices = await sql`select v.account_id, v.voice_id, v.name, v.settings from tg_voices v
      ${models ? sql`where v.account_id = any(${models}::int[])` : sql``}`;
    return { hasKey: has, sub, error, voices };
  }
  async function elVoices() {
    const r = await el("/v1/voices");
    return { voices: (r.voices || []).map((v) => ({ id: v.voice_id, name: v.name, category: v.category, preview: v.preview_url || null })) };
  }
  async function elLink(acc, b) {
    if (!b.voice) { await sql`delete from tg_voices where account_id = ${acc}`; return { ok: true }; }
    const settings = cleanSettings(b.settings);
    await sql`insert into tg_voices (account_id, voice_id, name, settings) values (${acc}, ${String(b.voice)}, ${String(b.name || "").slice(0, 80) || null}, ${sql.json(settings)})
      on conflict (account_id) do update set voice_id = excluded.voice_id, name = coalesce(excluded.name, tg_voices.name), settings = excluded.settings, updated_at = now()`;
    return { ok: true };
  }
  function cleanSettings(s = {}) {
    const n = (v, d, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    return { stability: n(s.stability, 0.45, 0, 1), similarity: n(s.similarity, 0.8, 0, 1), style: n(s.style, 0.15, 0, 1), speed: n(s.speed, 1, 0.7, 1.2) };
  }
  // Extraits pour cloner une voix : déposés un par un, puis envoyés ensemble à ElevenLabs.
  function sampleDir(acc) { const d = path.join(SAMPLES, String(Number(acc))); fs.mkdirSync(d, { recursive: true }); return d; }
  function samples(acc) {
    return fs.readdirSync(sampleDir(acc)).map((f) => ({ name: f.replace(/^\d+-/, ""), file: f, size: fs.statSync(path.join(sampleDir(acc), f)).size }));
  }
  function addSample(acc, buf, name) {
    if (!buf?.length) throw new Error("Fichier vide");
    if (samples(acc).length >= 25) throw new Error("25 extraits au plus");
    const safe = String(name || "extrait.mp3").replace(/[^\w.\-]+/g, "_").slice(-60);
    fs.writeFileSync(path.join(sampleDir(acc), Date.now() + "-" + safe), buf);
    return { ok: true, samples: samples(acc) };
  }
  function dropSamples(acc, file) {
    for (const s of samples(acc)) if (!file || s.file === file) fs.rmSync(path.join(sampleDir(acc), s.file), { force: true });
    return { ok: true, samples: samples(acc) };
  }
  async function elClone(acc, b) {
    const list = samples(acc);
    if (!list.length) throw new Error("Dépose d’abord des extraits de sa voix");
    const name = String(b.name || "").trim().slice(0, 60);
    if (!name) throw new Error("Donne un nom à la voix");
    const form = new FormData();
    form.append("name", name);
    form.append("remove_background_noise", "true");
    for (const s of list) form.append("files", new Blob([fs.readFileSync(path.join(sampleDir(acc), s.file))]), s.name);
    const r = await el("/v1/voices/add", { method: "POST", body: form });
    await elLink(acc, { voice: r.voice_id, name, settings: {} });
    dropSamples(acc);
    return { ok: true, voice: r.voice_id };
  }

  async function elGenerate(acc, b, by) {
    const text = String(b.text || "").trim();
    if (!text) throw new Error("Écris le texte du vocal");
    if (text.length > 1000) throw new Error("1 000 caractères au plus");
    const [v] = await sql`select voice_id, settings from tg_voices where account_id = ${acc}`;
    if (!v) throw new Error("Pas de voix reliée à cette modèle (Chatting → Audio IA)");
    const s = cleanSettings({ ...v.settings, ...(b.settings || {}) });
    const mp3 = await el(`/v1/text-to-speech/${encodeURIComponent(v.voice_id)}?output_format=mp3_44100_128`, {
      method: "POST", raw: true,
      json: { text, model_id: b.model === "v3" ? "eleven_v3" : "eleven_multilingual_v2", voice_settings: { stability: s.stability, similarity_boost: s.similarity, style: s.style, speed: s.speed, use_speaker_boost: true } },
    });
    const [{ id }] = await sql`insert into voice_clips (account_id, text, chars, by_id, by_name) values (${acc}, ${text}, ${text.length}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
    // Telegram veut de l'Ogg Opus pour un vrai « vocal » (la bulle avec l'onde).
    const tmp = path.join(CLIPS, id + ".mp3"), out = path.join(CLIPS, id + ".ogg");
    fs.writeFileSync(tmp, mp3);
    await run("ffmpeg", ["-y", "-i", tmp, "-ac", "1", "-c:a", "libopus", "-b:a", "48k", out]);
    fs.rmSync(tmp, { force: true });
    if (!fs.existsSync(out)) { await sql`delete from voice_clips where id = ${id}`; throw new Error("Conversion du vocal ratée"); }
    const probe = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "json", out]);
    const duration = probe ? Math.round(Number(JSON.parse(probe).format?.duration || 0)) || null : null;
    await sql`update voice_clips set file = ${id + ".ogg"}, duration = ${duration} where id = ${id}`;
    return { ok: true, id, duration };
  }
  async function clips(acc) {
    return { clips: await sql`select id, text, duration, by_name, created_at, sent_to, sent_at from voice_clips where account_id = ${acc} and file is not null order by created_at desc limit 20` };
  }
  async function clipPath(acc, id) {
    const [c] = await sql`select file from voice_clips where id = ${Number(id)} and account_id = ${acc}`;
    const p = c?.file ? path.join(CLIPS, c.file) : null;
    return p && fs.existsSync(p) ? p : null;
  }
  async function sendClip(acc, uid, id, by) {
    const p = await clipPath(acc, id);
    if (!p) throw new Error("Vocal introuvable");
    const r = await chat.sendFile(acc, uid, fs.readFileSync(p), { name: "vocal.ogg", voice: true }, by);
    await sql`update voice_clips set sent_to = ${uid}, sent_at = now() where id = ${Number(id)}`;
    return r;
  }

  return {
    SCHEMA, keyOf, testHook, deliveries: () => deliveries,
    ocSetKey, ocSetOAuth, ocStatus, ocCreators, ocLink, ocSync, ocFan, ocScripts, ocImport,
    ocSessionLogin, ocSessionPoll, ocSessionCode, ocSessionLogout,
    elSetKey, elStatus, elVoices, elLink, samples, addSample, dropSamples, elClone, elGenerate, clips, clipPath, sendClip,
  };
};
