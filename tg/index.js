// Service Telegram de Mello : garde une session par compte de modèle (chacune derrière son proxy),
// mène les connexions (QR code, ou numéro + code + mot de passe 2FA) et écoute les bots PPV.
// Il n'est joignable que par le site, sur le réseau Docker, avec la clé SECRET_KEY.
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const crypto = require("node:crypto");
const postgres = require("postgres");
const QRCode = require("qrcode");
const { SocksClient } = require("socks");
const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const { ConnectionTCPObfuscated } = require("telegram/network");

// Derrière un proxy, GramJS vise le port 80 de Telegram, que certains proxys refusent (« NotAllowed »).
// Les serveurs de Telegram répondent aussi sur le 443 : on y va toujours, en trafic obfusqué.
class Conn443 extends ConnectionTCPObfuscated {
  constructor(opts) {
    super({ ...opts, port: 443 });
  }
}

const API_ID = Number(process.env.TG_API_ID);
const API_HASH = process.env.TG_API_HASH || "";
const KEY = Buffer.from(process.env.SECRET_KEY || "", "hex");
if (!API_ID || !API_HASH || KEY.length !== 32) {
  console.error("TG_API_ID, TG_API_HASH et SECRET_KEY (64 hex) sont requis");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL, { max: 5, idle_timeout: 30, onnotice: () => {} });

// ---------- Chiffrement des secrets gardés en base (session, proxy, token du bot) ----------
function seal(text) {
  if (text == null || text === "") return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const out = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), out]).toString("base64");
}
function open(b64) {
  if (!b64) return null;
  const buf = Buffer.from(b64, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", KEY, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}

const SCHEMA = `
create table if not exists tg_accounts (
  id serial primary key,
  name text not null,
  phone text,
  tg_id text unique,
  username text,
  first_name text,
  premium boolean not null default false,
  session_enc text,
  status text not null default 'pending',
  error text,
  bot_token_enc text,
  bot_id text,
  bot_username text,
  bot_name text,
  bot_business boolean not null default false,
  bc_id text,
  bc_enabled boolean not null default false,
  bc_can_reply boolean not null default false,
  bot_offset bigint not null default 0,
  created_at timestamptz not null default now(),
  connected_at timestamptz
);
alter table tg_accounts drop column if exists proxy_enc, drop column if exists proxy_label;
-- La réserve d'IP : chaque proxy sert à UN compte au plus (jamais partagé). Le numéro affiché est l'id.
create table if not exists tg_proxies (
  id serial primary key,
  country text not null,
  label text not null,
  proxy_enc text not null,
  exit_ip text,
  ok boolean not null default true,
  error text,
  account_id int references tg_accounts(id) on delete set null,
  tested_at timestamptz,
  created_at timestamptz not null default now()
);
alter table tg_accounts
  add column if not exists avatar bytea,
  add column if not exists fans int,
  add column if not exists unread int,
  add column if not exists stars bigint,
  add column if not exists stats_at timestamptz,
  add column if not exists sheet jsonb not null default '{}'::jsonb;
create unique index if not exists tg_proxies_account on tg_proxies(account_id) where account_id is not null;
-- Créatrices (Fusionner, comme Moby) : plusieurs comptes Telegram d'une même personne, une seule inbox.
create table if not exists creators (
  id serial primary key,
  name text not null,
  created_at timestamptz not null default now()
);
alter table tg_accounts add column if not exists creator_id int references creators(id) on delete set null;
`;

// ---------- Proxy : "ip:port:utilisateur:motdepasse" (ou socks5://user:pass@ip:port) ----------
function parseProxy(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  let host, port, user, pass;
  const m = s.match(/^(?:socks5h?:\/\/)?(?:([^:@]+):([^@]+)@)?([^:@\s]+):(\d+)$/i);
  if (m) [, user, pass, host, port] = m;
  else {
    const p = s.split(":");
    if (p.length !== 4) return null;
    [host, port, user, pass] = p;
  }
  port = Number(port);
  if (!host || !port || port > 65535) return null;
  return { host, port, user: user || undefined, pass: pass || undefined };
}
const proxyLabel = (p) => `${p.host}:${p.port}`;
const gramProxy = (p) => ({ ip: p.host, port: p.port, socksType: 5, username: p.user, password: p.pass, timeout: 15 });

async function testProxy(p) {
  // Certains proxys résidentiels ratent la toute première connexion : on réessaie une fois.
  try { return await testProxyOnce(p); } catch { return await testProxyOnce(p); }
}
async function testProxyOnce(p) {
  const t0 = Date.now();
  const opt = (host, port) => ({
    proxy: { host: p.host, port: p.port, type: 5, userId: p.user, password: p.pass },
    command: "connect",
    destination: { host, port },
    timeout: 10_000,
  });
  // 1) Telegram joignable à travers le proxy (DC 2) ; 2) l'adresse IP de sortie.
  const { socket } = await SocksClient.createConnection(opt("149.154.167.50", 443));
  const ms = Date.now() - t0;
  socket.destroy();
  let ip = null;
  try {
    const { socket: s } = await SocksClient.createConnection(opt("api.ipify.org", 80));
    ip = await new Promise((resolve) => {
      let data = "";
      s.setTimeout(8000, () => { s.destroy(); resolve(null); });
      s.on("data", (d) => (data += d));
      s.on("end", () => resolve((data.split("\r\n\r\n")[1] || "").trim() || null));
      s.on("error", () => resolve(null));
      s.write("GET / HTTP/1.1\r\nHost: api.ipify.org\r\nConnection: close\r\n\r\n");
    });
  } catch {}
  return { ok: true, ms, ip };
}

function makeClient(session, proxy) {
  const c = new TelegramClient(new StringSession(session || ""), API_ID, API_HASH, {
    connectionRetries: 5,
    retryDelay: 3000,
    autoReconnect: true,
    useWSS: false,
    connection: Conn443,
    proxy: proxy ? gramProxy(proxy) : undefined,
    deviceModel: "Mello CRM",
    systemVersion: "Linux",
    appVersion: "1.0",
    langCode: "fr",
    systemLangCode: "fr",
  });
  c.setLogLevel("error");
  return c;
}

// Messages d'erreur Telegram traduits pour l'écran.
function human(e) {
  const m = String(e?.errorMessage || e?.message || e || "");
  const map = {
    PHONE_NUMBER_INVALID: "Numéro invalide (avec l’indicatif, ex. +33…).",
    PHONE_NUMBER_BANNED: "Ce numéro est banni par Telegram.",
    PHONE_NUMBER_FLOOD: "Trop de demandes pour ce numéro, réessaie plus tard.",
    PHONE_CODE_INVALID: "Code incorrect.",
    PHONE_CODE_EXPIRED: "Code expiré, recommence.",
    PASSWORD_HASH_INVALID: "Mot de passe 2FA incorrect.",
    AUTH_KEY_UNREGISTERED: "La session a été fermée depuis Telegram.",
    SESSION_REVOKED: "La session a été fermée depuis Telegram.",
    USER_DEACTIVATED: "Le compte Telegram est désactivé.",
    USER_DEACTIVATED_BAN: "Le compte Telegram est banni.",
    NO_SIGNUP: "Ce numéro n’a pas de compte Telegram.",
  };
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
  if (/FLOOD_WAIT_(\d+)|wait of (\d+) seconds/i.test(m)) {
    const s = Number(m.match(/(\d+)/)[1]);
    return `Telegram demande d’attendre ${s > 90 ? Math.ceil(s / 60) + " min" : s + " s"}.`;
  }
  if (/proxy|socks|ECONNREFUSED|ETIMEDOUT|timed out|EHOSTUNREACH/i.test(m)) return "Le proxy ne répond pas.";
  return m.slice(0, 200) || "Erreur inconnue";
}
const isLoggedOut = (e) => /AUTH_KEY_UNREGISTERED|SESSION_REVOKED|USER_DEACTIVATED|AUTH_KEY_DUPLICATED/.test(String(e?.errorMessage || e?.message || ""));

// ---------- Sessions vivantes ----------
const live = new Map(); // accountId -> TelegramClient
const rules = require("./rules")({ sql });
const vault = require("./vault")({ sql });
const chat = require("./chat")({ sql, live, botApi, open, human, rules, vault });
const mass = require("./mass")({ sql, chat, live, rules, human });
const scripts = require("./scripts")({ sql, chat, vault });
const integr = require("./integr")({ sql, chat, seal, open, vault, scripts });
const calls = require("./calls")({ sql, chat });
const extras = require("./extras")({ chat });
const tips = require("./tips")({ sql, chat, botApi, open });
const wallet = require("./wallet")({ sql, botApi, open });
chat.hooks.service.push(tips.onGift);
require("./tiers").start(sql);
const trkset = require("./trkset")({ sql, chat, botApi, seal, open });
const tracking = require("./tracking")({ sql, chat });
const planning = require("./planning")({ sql, chat, vault, tracking });

async function setStatus(id, status, error = null) {
  await sql`update tg_accounts set status = ${status}, error = ${error} where id = ${id}`;
}

async function startAccount(row) {
  const old = live.get(row.id);
  if (old) await old.destroy().catch(() => {});
  live.delete(row.id);
  const session = open(row.session_enc);
  if (!session) return;
  const px = await proxyOf(row.id);
  const client = makeClient(session, px?.proxy || null);
  live.set(row.id, client);
  try {
    await within(client.connect(), 90_000, "Connexion à Telegram");
    const me = await within(client.getMe(), 30_000, "Lecture du compte");
    chat.attach(row.id, client);
    await sql`update tg_accounts set status = 'online', error = null, connected_at = now(),
      username = ${me.username || null}, first_name = ${me.firstName || null}, premium = ${!!me.premium},
      phone = coalesce(${me.phone ? "+" + me.phone : null}, phone)
      where id = ${row.id}`;
    refreshStats(row.id).catch(() => {});
  } catch (e) {
    if (isLoggedOut(e)) {
      live.delete(row.id);
      await client.destroy().catch(() => {});
      await setStatus(row.id, "logged_out", human(e));
    } else {
      await setStatus(row.id, "offline", human(e));
    }
  }
}

// Toutes les 30 s : l'état réel de chaque session (en ligne, coupée, fermée depuis le téléphone).
// GramJS abandonne après 5 essais (ex. le proxy refuse la connexion juste après un redémarrage) :
// une session coupée depuis plus d'une minute est relancée par Mello lui-même.
const down = new Map(); // id du compte -> depuis quand sa session est coupée
async function watch() {
  for (const [id, client] of live) {
    try {
      if (!client.connected) {
        const since = down.get(id) ?? Date.now();
        down.set(id, since);
        await setStatus(id, "offline", "Reconnexion en cours…");
        if (Date.now() - since >= 60_000) {
          down.set(id, Date.now());
          const [row] = await sql`select * from tg_accounts where id = ${id}`;
          if (row?.session_enc) {
            console.log(`compte ${id} : session coupée, relance`);
            startAccount(row).catch(() => {});
          }
        }
        continue;
      }
      down.delete(id);
      await client.invoke(new Api.updates.GetState());
      await sql`update tg_accounts set status = 'online', error = null where id = ${id} and status <> 'online'`;
    } catch (e) {
      if (isLoggedOut(e)) {
        live.delete(id);
        await client.destroy().catch(() => {});
        await setStatus(id, "logged_out", human(e));
      } else await setStatus(id, "offline", human(e));
    }
  }
}

// Une étape qui ne répond pas ne doit pas bloquer la suite (avant : une photo jamais téléchargée figeait les chiffres).
function within(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what} : pas de réponse`)), ms); })]).finally(() => clearTimeout(t));
}

// ---------- Chiffres du compte : photo, fans (conversations privées), non lus, solde d'étoiles ----------
const statsBusy = new Set();
async function refreshStats(id) {
  const client = live.get(id);
  if (!client || statsBusy.has(id)) return;
  statsBusy.add(id);
  try {
    const { fans, unread } = await within(chat.syncDialogs(id, client), 180_000, "Lecture des conversations");
    let stars = null;
    try {
      const st = await within(client.invoke(new Api.payments.GetStarsStatus({ peer: new Api.InputPeerSelf() })), 30_000, "Solde d’étoiles");
      const b = st.balance;
      stars = b?.amount != null ? Number(b.amount) : b != null ? Number(b) : null;
    } catch {}
    let avatar = null;
    try {
      const buf = await within(client.downloadProfilePhoto("me", { isBig: false }), 45_000, "Photo de profil");
      if (Buffer.isBuffer(buf) && buf.length) avatar = buf;
      else console.log(`compte ${id} : pas de photo de profil`);
    } catch (e) {
      console.error(`compte ${id} : photo de profil impossible (${e.message})`);
    }
    await sql`update tg_accounts set fans = ${fans}, unread = ${unread}, stars = ${stars},
      avatar = coalesce(${avatar}, avatar), stats_at = now() where id = ${id}`;
  } finally {
    statsBusy.delete(id);
  }
}

// ---------- Connexions en cours ----------
const flows = new Map(); // flowId -> état
const FLOW_TTL = 10 * 60_000;

function waitFor(flow, step, extra = {}) {
  return new Promise((resolve, reject) => {
    Object.assign(flow, { step, ...extra, resolve, reject });
  });
}

// Le compte part de Mello avec le nom de sa modèle tel qu'il est sur Telegram (renommable ensuite).
const PENDING_NAME = "Nouveau compte";

async function startFlow({ accountId, country, method, phone, exclude, prefer }) {
  if (method !== "qr" && method !== "phone") throw new Error("Méthode inconnue");
  if (method === "phone" && !/^\+?\d{6,15}$/.test(String(phone || "").replace(/[\s.-]/g, ""))) throw new Error("Numéro invalide (avec l’indicatif, ex. +33…)");
  let id = accountId ? Number(accountId) : null;
  if (id) {
    const [r] = await sql`select id from tg_accounts where id = ${id}`;
    if (!r) throw new Error("Compte introuvable");
  } else {
    [{ id }] = await sql`insert into tg_accounts (name, status) values (${PENDING_NAME}, 'pending') returning id`;
  }
  // Un compte déjà branché garde son IP (sauf « Changer d'IP ») ; sinon on lui en réserve une libre du pays choisi.
  let px = await proxyOf(id);
  const ex = (Array.isArray(exclude) ? exclude : []).map(Number).filter(Boolean);
  if (!px || ex.includes(px.id)) {
    if (!country && px) country = px.country;
    px = await reserveProxy(id, country, ex, Number(prefer) || null);
    if (!px) {
      if (!accountId) await sql`delete from tg_accounts where id = ${id}`;
      throw new Error(`Plus aucune IP libre${country ? " en " + countryName(country) : ""}. Ajoute des proxys dans l’onglet Proxys.`);
    }
  }
  const flowId = crypto.randomBytes(12).toString("base64url");
  const client = makeClient("", px.proxy);
  const flow = { id: flowId, accountId: id, isNew: !accountId, method, step: "connecting", client, created: Date.now(), cancelled: false, px: { id: px.id, country: px.country } };
  flows.set(flowId, flow);
  run(flow, phone).catch(() => {});
  return { flow: flowId, accountId: id };
}

// ---------- Réserve d'IP ----------
const REGION = new Intl.DisplayNames(["fr"], { type: "region" });
const countryName = (c) => { try { return REGION.of(c) || c; } catch { return c; } };

async function proxyOf(accountId) {
  const [r] = await sql`select id, country, proxy_enc from tg_proxies where account_id = ${accountId}`;
  if (!r) return null;
  let proxy = null;
  try { proxy = parseProxy(open(r.proxy_enc)); } catch {}
  return proxy ? { id: r.id, country: r.country, proxy } : null;
}

// Réserve la première IP libre et qui répond, du pays demandé (ou `prefer` si elle est libre).
// L'IP d'avant du compte est rendue à la réserve.
async function reserveProxy(accountId, country, exclude = [], prefer = null) {
  const tried = [...exclude];
  for (let i = 0; i < 6; i++) {
    const [c] = await sql`
      select id, country, proxy_enc from tg_proxies
      where (account_id is null or account_id = ${accountId}) and ok
        and (${country || null}::text is null or country = ${country || null})
        and not (id = any(${tried}::int[]))
      order by (id = ${prefer || 0}) desc, id limit 1`;
    if (!c) return null;
    tried.push(c.id);
    const proxy = parseProxy(open(c.proxy_enc));
    try {
      await testProxy(proxy);
    } catch (e) {
      await sql`update tg_proxies set ok = false, error = ${human(e)}, tested_at = now() where id = ${c.id}`;
      continue;
    }
    const got = await sql.begin(async (tx) => {
      await tx`update tg_proxies set account_id = null where account_id = ${accountId} and id <> ${c.id}`;
      return tx`update tg_proxies set account_id = ${accountId}, tested_at = now(), error = null
        where id = ${c.id} and (account_id is null or account_id = ${accountId}) returning id`;
    });
    if (got.length) return { id: c.id, country: c.country, proxy };
  }
  return null;
}

async function countryOf(ip) {
  try {
    const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode`, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    return j.status === "success" ? j.countryCode : null;
  } catch {
    return null;
  }
}

// Ajoute des proxys à la réserve (un par ligne). Chacun est testé ; le pays vient de son IP de sortie.
async function addProxies(text, forced) {
  const lines = String(text || "").split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 200);
  const out = [];
  for (const line of lines) {
    const p = parseProxy(line);
    if (!p) { out.push({ line: proxyLabelSafe(line), ok: false, error: "Format attendu : ip:port:utilisateur:motdepasse" }); continue; }
    const label = proxyLabel(p);
    const [dup] = await sql`select id from tg_proxies where label = ${label}`;
    if (dup) { out.push({ line: label, ok: false, error: `Déjà dans la réserve (IP n° ${dup.id})` }); continue; }
    let t;
    try { t = await testProxy(p); } catch (e) { out.push({ line: label, ok: false, error: human(e) }); continue; }
    const country = (forced && /^[A-Z]{2}$/.test(forced) ? forced : null) || (t.ip ? await countryOf(t.ip) : null);
    if (!country) { out.push({ line: label, ok: false, error: "Pays introuvable : choisis-le à la main" }); continue; }
    const [{ id }] = await sql`insert into tg_proxies (country, label, proxy_enc, exit_ip, tested_at)
      values (${country}, ${label}, ${seal(line)}, ${t.ip}, now()) returning id`;
    out.push({ line: label, ok: true, id, country, ip: t.ip, ms: t.ms });
  }
  return out;
}
const proxyLabelSafe = (s) => String(s).split(":").slice(0, 2).join(":").slice(0, 60);

async function proxies() {
  return sql`select p.id, p.country, p.label, p.exit_ip, p.ok, p.error, p.tested_at, p.account_id, a.name as account_name
    from tg_proxies p left join tg_accounts a on a.id = p.account_id and a.session_enc is not null
    order by p.id`;
}

async function run(flow, phone) {
  const { client } = flow;
  const params = {
    onError: async (e) => {
      flow.error = human(e);
      const retry = /PHONE_CODE_INVALID|PASSWORD_HASH_INVALID|Code is empty/.test(String(e?.errorMessage || e?.message));
      return flow.cancelled || !retry;
    },
    password: async (hint) => {
      const pw = await waitFor(flow, "password", { hint: hint || null });
      flow.error = null;
      return pw;
    },
    firstAndLastNames: async () => { throw new Error("NO_SIGNUP"); },
  };
  try {
    await client.connect();
    let user;
    if (flow.method === "qr") {
      user = await client.signInUserWithQrCode({ apiId: API_ID, apiHash: API_HASH }, {
        ...params,
        qrCode: async ({ token }) => {
          const url = "tg://login?token=" + Buffer.from(token).toString("base64url");
          flow.qr = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0b0a12", light: "#ffffff" } });
          flow.step = "qr";
        },
      });
    } else {
      user = await client.signInUser({ apiId: API_ID, apiHash: API_HASH }, {
        ...params,
        phoneNumber: "+" + String(phone).replace(/\D/g, ""),
        phoneCode: async (viaApp) => {
          const code = await waitFor(flow, "code", { viaApp: !!viaApp });
          return code;
        },
      });
    }
    if (flow.cancelled) throw new Error("AUTH_USER_CANCEL");
    flow.step = "saving";
    await finish(flow, user);
  } catch (e) {
    if (!flow.cancelled) {
      flow.step = "error";
      flow.error = flow.error && /AUTH_USER_CANCEL/.test(e?.message) ? flow.error : human(e);
    }
    await client.destroy().catch(() => {});
    if (flow.isNew) await sql`delete from tg_accounts where id = ${flow.accountId} and session_enc is null`.catch(() => {});
  }
}

async function finish(flow, user) {
  const { client } = flow;
  const tgId = String(user.id);
  const me = await client.getMe().catch(() => user);
  const session = client.session.save();
  // Ce compte Telegram est déjà dans Mello : on remet la nouvelle session sur la fiche existante.
  const [dup] = await sql`select id from tg_accounts where tg_id = ${tgId} and id <> ${flow.accountId}`;
  let id = flow.accountId;
  if (dup) {
    // L'IP de cette connexion passe à la fiche existante, l'ancienne retourne à la réserve.
    await sql.begin(async (tx) => {
      await tx`update tg_proxies set account_id = null where account_id = ${dup.id}`;
      await tx`update tg_proxies set account_id = ${dup.id} where account_id = ${flow.accountId}`;
    });
    if (flow.isNew) await sql`delete from tg_accounts where id = ${flow.accountId}`;
    id = dup.id;
    flow.merged = true;
  }
  await sql`update tg_accounts set tg_id = ${tgId}, session_enc = ${seal(session)}, status = 'online', error = null,
    connected_at = now(), username = ${me.username || null}, first_name = ${me.firstName || null},
    premium = ${!!me.premium}, phone = ${me.phone ? "+" + me.phone : null},
    name = case when name = ${PENDING_NAME} then ${[me.firstName, me.lastName].filter(Boolean).join(" ").slice(0, 60) || me.username || "Modèle"} else name end
    where id = ${id}`;
  await client.destroy().catch(() => {});
  const [row] = await sql`select * from tg_accounts where id = ${id}`;
  await startAccount(row);
  flow.accountId = id;
  flow.step = "done";
}

function flowView(f) {
  return { step: f.step, qr: f.step === "qr" ? f.qr : undefined, hint: f.hint, viaApp: f.viaApp, error: f.error || null, accountId: f.accountId, merged: !!f.merged, proxy: f.px };
}

async function cancelFlow(f) {
  f.cancelled = true;
  f.step = "cancelled";
  if (f.reject) f.reject(new Error("AUTH_USER_CANCEL"));
  await f.client.destroy().catch(() => {});
  flows.delete(f.id);
  // Fiche en cours de création : on l'efface tout de suite, son IP redevient libre.
  if (f.isNew) await sql`delete from tg_accounts where id = ${f.accountId} and session_enc is null`.catch(() => {});
}

setInterval(() => {
  for (const f of flows.values()) {
    const old = Date.now() - f.created > FLOW_TTL;
    if (old && !["done", "error", "cancelled"].includes(f.step)) cancelFlow(f);
    else if (old) flows.delete(f.id);
  }
}, 30_000);

// ---------- Bots PPV (Bot API, Telegram Business) ----------
const bots = new Map(); // accountId -> { token, stop }

async function botApi(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(65_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || "Bot API " + r.status);
  return j.result;
}

async function saveConnection(accountId, bc) {
  const [acc] = await sql`select tg_id from tg_accounts where id = ${accountId}`;
  if (!acc || String(bc.user?.id) !== acc.tg_id) return; // relié à un autre compte Telegram : on ignore
  await sql`update tg_accounts set bc_id = ${bc.id}, bc_enabled = ${!!bc.is_enabled},
    bc_can_reply = ${!!(bc.rights?.can_reply ?? bc.can_reply)} where id = ${accountId}`;
}

function startBot(accountId, token, offset) {
  stopBot(accountId);
  const state = { token, stopped: false, offset: Number(offset) || 0 };
  bots.set(accountId, state);
  (async () => {
    while (!state.stopped) {
      try {
        const ups = await botApi(token, "getUpdates", {
          offset: state.offset,
          timeout: 50,
          allowed_updates: ["message", "business_connection", "business_message", "purchased_paid_media", "pre_checkout_query"],
        });
        for (const u of ups) {
          state.offset = u.update_id + 1;
          if (u.business_connection) await saveConnection(accountId, u.business_connection);
          else if (u.business_message?.business_connection_id) {
            const [a] = await sql`select bc_id from tg_accounts where id = ${accountId}`;
            if (a?.bc_id !== u.business_message.business_connection_id) {
              const bc = await botApi(token, "getBusinessConnection", { business_connection_id: u.business_message.business_connection_id }).catch(() => null);
              if (bc) await saveConnection(accountId, bc);
            }
          }
          if (u.purchased_paid_media) await chat.onPurchase(accountId, u.purchased_paid_media);
          if (u.pre_checkout_query) await tips.preCheckout(token, u.pre_checkout_query);
          if (u.message?.successful_payment) await tips.onPaid(accountId, u.message);
        }
        if (ups.length) await sql`update tg_accounts set bot_offset = ${state.offset} where id = ${accountId}`;
      } catch (e) {
        if (state.stopped) break;
        if (/Unauthorized|Not Found/i.test(e.message)) {
          await sql`update tg_accounts set error = ${"Le token du bot n’est plus valide."} where id = ${accountId}`;
          break;
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  })();
}
function stopBot(accountId) {
  const b = bots.get(accountId);
  if (b) b.stopped = true;
  bots.delete(accountId);
}

async function linkBot(accountId, token) {
  token = String(token || "").trim();
  if (!/^\d+:[\w-]{30,}$/.test(token)) throw new Error("Token invalide (il ressemble à 123456789:AA…)");
  const me = await botApi(token, "getMe").catch(() => { throw new Error("Telegram refuse ce token."); });
  // Un bot ne peut lire ses messages que d'un seul côté : on enlève un éventuel webhook.
  await botApi(token, "deleteWebhook", { drop_pending_updates: false }).catch(() => {});
  await sql`update tg_accounts set bot_token_enc = ${seal(token)}, bot_id = ${String(me.id)}, bot_username = ${me.username},
    bot_name = ${me.first_name}, bot_business = ${!!me.can_connect_to_business}, bot_offset = 0,
    bc_id = null, bc_enabled = false, bc_can_reply = false where id = ${accountId}`;
  startBot(accountId, token, 0);
  return { username: me.username, business: !!me.can_connect_to_business };
}

// ---------- Liste pour l'écran Comptes ----------
// Les modèles que voit la personne (en-tête x-by-models posé par le site) ; null = toutes.
function byOf(req) {
  return req.headers["x-by-id"] ? { id: Number(req.headers["x-by-id"]), name: decodeURIComponent(String(req.headers["x-by-name"] || "")) } : null;
}
function modelsOf(req) {
  const h = req.headers["x-by-models"];
  if (typeof h !== "string" || !h) return null;
  return h.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

async function list(models = null) {
  return sql`select a.id, a.name, a.phone, a.tg_id, a.username, a.first_name, a.premium, a.status, a.error,
    a.fans, a.unread, a.stars, a.stats_at, a.sheet, a.avatar is not null as has_avatar,
    a.bot_username, a.bot_name, a.bot_business, a.bc_id, a.bc_enabled, a.bc_can_reply, a.tip_app, a.created_at, a.connected_at,
    a.oc_creator_id, a.oc_creator_name, a.oc_state, exists(select 1 from tg_voices v where v.account_id = a.id) as has_voice,
    (select count(*)::int from tg_messages m where m.account_id = a.id and m.out and m.date > now() - interval '1 hour') as sent_1h,
    p.id as proxy_id, p.country as proxy_country, p.label as proxy_label
    from tg_accounts a left join tg_proxies p on p.account_id = a.id
    where a.session_enc is not null ${!models ? sql`` : models.length ? sql`and a.id = any(${models}::int[])` : sql`and false`} order by a.created_at`;
}

// ---------- Serveur HTTP interne ----------
async function body(req) {
  let s = "";
  for await (const c of req) { s += c; if (s.length > 5e5) throw new Error("trop gros"); }
  return s ? JSON.parse(s) : {};
}
async function rawBody(req, max = 50 * 1024 * 1024) {
  const parts = [];
  let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error("Fichier trop gros (50 Mo au plus)"); parts.push(c); }
  return Buffer.concat(parts);
}
function send(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}
const SECRET = process.env.SECRET_KEY;

const server = http.createServer(async (req, res) => {
  const key = req.headers["x-mello-key"];
  if (typeof key !== "string" || key.length !== SECRET.length || !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(SECRET))) return send(res, 401, { error: "non autorisé" });
  const url = new URL(req.url, "http://tg");
  const p = url.pathname.split("/").filter(Boolean);
  try {
    if (req.method === "GET" && p[0] === "accounts" && p.length === 1) return send(res, 200, { accounts: await list(modelsOf(req)) });
    if (req.method === "GET" && p[0] === "wallet") return send(res, 200, await wallet.summary(modelsOf(req)));
 if (p[0] === "vault" && /^\d+$/.test(p[1] || "")) {
      // Médias : le coffre d'une modèle (le site a déjà vérifié les droits et la modèle).
      const acc = Number(p[1]);
      if (req.method === "GET" && p.length === 2) return send(res, 200, await vault.list(acc));
      if (req.method === "POST" && p[2] === "upload") {
        const q = Object.fromEntries(url.searchParams);
        return send(res, 200, await vault.upload(acc, await rawBody(req, 200 * 1024 * 1024), q, byOf(req)));
      }
      if (req.method === "POST" && p[2] === "category") return send(res, 200, await vault.category(acc, await body(req)));
      if (/^\d+$/.test(p[2] || "")) {
        if (req.method === "GET" && (p[3] === "thumb" || p[3] === "file")) {
          let f = null, type = "image/jpeg";
          if (p[3] === "thumb") f = vault.thumbPath(p[2]);
          else { try { const it = await vault.item(acc, p[2]); f = it.path; type = it.mime || "application/octet-stream"; } catch {} }
          if (!f) return send(res, 404, { error: "pas de fichier" });
          const size = fs.statSync(f).size;
          const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
          if (range && p[3] === "file") {
            const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
            res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": end - start + 1, "cache-control": "private, max-age=86400" });
            return fs.createReadStream(f, { start, end }).pipe(res);
          }
          res.writeHead(200, { "content-type": type, "content-length": size, "accept-ranges": "bytes", "cache-control": "private, max-age=86400" });
          return fs.createReadStream(f).pipe(res);
        }
        if (req.method === "POST" && p[3] === "edit") return send(res, 200, await vault.edit(acc, p[2], await body(req)));
        if (req.method === "POST" && p[3] === "remove") return send(res, 200, await vault.remove(acc, p[2]));
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "hooks") {
      // Webhook des ventes (Gestion → API).
      if (req.method === "GET" && p[1] === "log") return send(res, 200, { deliveries: integr.deliveries() });
      if (req.method === "POST" && p[1] === "test") return send(res, 200, await integr.testHook((await body(req)).id));
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "oc") {
      // OnlyChat (Gestion → Comptes). Le site a vérifié les droits ; ici, les modèles que la personne voit.
      const seen = modelsOf(req);
      const b = req.method === "POST" ? await body(req) : {};
      const accIn = Number(b.acc || p[2]) || null;
      if (accIn && seen && !seen.includes(accIn)) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
      if (req.method === "GET" && p[1] === "status") {
        const st = await integr.ocStatus();
        return send(res, 200, { ...st, accounts: seen ? st.accounts.filter((a) => seen.includes(a.id)) : st.accounts });
      }
      if (req.method === "GET" && p[1] === "creators") return send(res, 200, { creators: await integr.ocCreators() });
      if (req.method === "GET" && p[1] === "scripts" && accIn) return send(res, 200, await integr.ocScripts(accIn));
      if (req.method === "POST" && p[1] === "key") return send(res, 200, await integr.ocSetKey(b.key));
      if (req.method === "POST" && p[1] === "oauth") return send(res, 200, await integr.ocSetOAuth(b));
      if (req.method === "POST" && p[1] === "session" && !p[2]) return send(res, 200, await integr.ocSessionLogin(b));
      if (req.method === "POST" && p[1] === "session" && p[2] === "poll") return send(res, 200, await integr.ocSessionPoll(b.ticket));
      if (req.method === "POST" && p[1] === "session" && p[2] === "code") return send(res, 200, await integr.ocSessionCode(b.ticket, b.link));
      if (req.method === "POST" && p[1] === "session" && p[2] === "logout") return send(res, 200, await integr.ocSessionLogout());
      if (req.method === "POST" && p[1] === "session" && !p[2]) return send(res, 200, await integr.ocSessionLogin(b));
      if (req.method === "POST" && p[1] === "session" && p[2] === "poll") return send(res, 200, await integr.ocSessionPoll(b.ticket));
      if (req.method === "POST" && p[1] === "session" && p[2] === "code") return send(res, 200, await integr.ocSessionCode(b.ticket, b.link));
      if (req.method === "POST" && p[1] === "session" && p[2] === "logout") return send(res, 200, await integr.ocSessionLogout());
      if (req.method === "POST" && p[1] === "link" && accIn) return send(res, 200, await integr.ocLink(accIn, b.creator));
      if (req.method === "POST" && p[1] === "sync" && accIn) return send(res, 200, await integr.ocSync(accIn));
      if (req.method === "POST" && p[1] === "import" && accIn) return send(res, 200, await integr.ocImport(accIn, b.ids, byOf(req)));
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "voice") {
      // Audio IA (ElevenLabs).
      const seen = modelsOf(req);
      if (req.method === "GET" && p[1] === "status") return send(res, 200, await integr.elStatus(seen));
      if (req.method === "GET" && p[1] === "voices") return send(res, 200, await integr.elVoices());
      if (req.method === "POST" && p[1] === "key") return send(res, 200, await integr.elSetKey((await body(req)).key));
      const acc = Number(p[1]);
      if (!acc) return send(res, 404, { error: "introuvable" });
      if (seen && !seen.includes(acc)) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
      if (req.method === "GET" && p[2] === "samples") return send(res, 200, { samples: integr.samples(acc) });
      if (req.method === "GET" && p[2] === "clips") return send(res, 200, await integr.clips(acc));
      if (req.method === "GET" && p[2] === "clip" && /^\d+$/.test(p[3] || "")) {
        const f = await integr.clipPath(acc, p[3]);
        if (!f) return send(res, 404, { error: "pas de vocal" });
        res.writeHead(200, { "content-type": "audio/ogg", "content-length": fs.statSync(f).size, "cache-control": "private, max-age=86400" });
        return fs.createReadStream(f).pipe(res);
      }
      if (req.method === "POST" && p[2] === "sample") return send(res, 200, integr.addSample(acc, await rawBody(req, 30 * 1024 * 1024), url.searchParams.get("name")));
      const b = req.method === "POST" ? await body(req) : {};
      if (req.method === "POST" && p[2] === "drop") return send(res, 200, integr.dropSamples(acc, b.file));
      if (req.method === "POST" && p[2] === "link") return send(res, 200, await integr.elLink(acc, b));
      if (req.method === "POST" && p[2] === "clone") return send(res, 200, await integr.elClone(acc, b));
      if (req.method === "POST" && p[2] === "generate") return send(res, 200, await integr.elGenerate(acc, b, byOf(req)));
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "pl") {
      // Planification (le site a vérifié le droit : lecture planning.view, écriture planning.edit ; ici, les modèles attribuées).
      const seen = modelsOf(req);
      const by = byOf(req);
      if (req.method === "GET") {
        if (p[1] === "plan") return send(res, 200, await planning.plan(seen, url.searchParams.get("from")));
        if (p[1] === "models") return send(res, 200, { models: await planning.models(seen), settings: await planning.settings() });
        if (p[1] === "bank" && /^\d+$/.test(p[2] || "")) return send(res, 200, await planning.bankList(Number(p[2]), seen));
        if (p[1] === "messages") return send(res, 200, { ...(await planning.messages()), models: await planning.models(seen), settings: await planning.settings() });
        if (p[1] === "stories") return send(res, 200, { ...(await planning.stories(seen)), models: await planning.models(seen) });
        if (p[1] === "welcome") return send(res, 200, { ...(await planning.welcomeLog(seen)), models: await planning.models(seen) });
        if (p[1] === "swaps") return send(res, 200, { ...(await planning.promos(seen)), models: await planning.models(seen) });
        if (p[1] === "swap" && /^\d+$/.test(p[2] || "")) return send(res, 200, await planning.swapStats(p[2], seen));
        if (p[1] === "settings") return send(res, 200, { settings: await planning.settings() });
        if (p[1] === "simulate") return send(res, 200, await planning.simulate());
        return send(res, 404, { error: "introuvable" });
      }
      const b = await body(req);
      if (p[1] === "settings") return send(res, 200, await planning.saveSettings(b));
      if (p[1] === "model" && /^\d+$/.test(p[2] || "")) {
        if (p[3] === "remove") return send(res, 200, await planning.removeModel(Number(p[2]), seen));
        if (p[3] === "bank") return send(res, 200, await planning.bankSet(Number(p[2]), b, seen));
        if (p[3] === "draw") { if (seen && !seen.includes(Number(p[2]))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" }); return send(res, 200, await planning.drawDay(Number(p[2]), b.day, { replace: !!b.replace })); }
        if (p[3] === "publish") return send(res, 200, await planning.publishNext(Number(p[2]), seen));
        return send(res, 200, await planning.saveModel(Number(p[2]), b, seen));
      }
      if (p[1] === "message") return send(res, 200, b.remove ? await planning.removeMessage(b.id) : await planning.saveMessage(b, by));
      if (p[1] === "story") return send(res, 200, await planning.saveStory(b, seen));
      if (p[1] === "post" && /^\d+$/.test(p[2] || "")) {
        if (p[3] === "publish") return send(res, 200, await planning.publishNow(p[2], seen));
        if (p[3] === "unpost") return send(res, 200, await planning.deletePosted(p[2], seen));
        return send(res, 200, await planning.editPost(p[2], b, seen));
      }
      if (p[1] === "promo") return send(res, 200, await planning.savePromo(b, seen));
      if (p[1] === "swap") {
        if (/^\d+$/.test(p[2] || "") && p[3] === "cancel") return send(res, 200, await planning.cancelSwap(p[2], seen));
        return send(res, 200, await planning.launchSwap(b, seen, by));
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "trk") {
      // Tracking (le site a déjà vérifié le droit ; ici, les modèles attribuées).
      const seen = modelsOf(req);
      if (p[1] === "settings") {
        if (req.method === "GET") return send(res, 200, await trkset.get());
        const b = await body(req);
        if (p[2] === "test") return send(res, 200, await trkset.test());
        return send(res, 200, await trkset.save(b));
      }
      if (req.method === "GET" && p[1] === "go" && p[2]) {
        const to = await tracking.dmTarget(p[2], url.searchParams.get("v"));
        return to ? send(res, 200, { to }) : send(res, 404, { error: "Lien introuvable" });
      }
      if (req.method === "GET" && p[1] === "candidates" && /^\d+$/.test(p[2] || "")) {
        if (seen && !seen.includes(Number(p[2]))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
        return send(res, 200, await tracking.candidates(Number(p[2])));
      }
      if (req.method !== "POST") return send(res, 404, { error: "introuvable" });
      const b = await body(req);
      const by = byOf(req);
      if (p[1] === "follow") {
        if (seen && !seen.includes(Number(b.acc))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
        return send(res, 200, await tracking.follow(Number(b.acc), b.channel));
      }
      if (p[1] === "sync-all") return send(res, 200, await tracking.syncAll(seen));
      if (p[1] === "channel" && /^\d+$/.test(p[2] || "")) {
        if (p[3] === "unfollow") return send(res, 200, await tracking.unfollow(p[2], seen));
        if (p[3] === "auto") return send(res, 200, await tracking.setAuto(p[2], b.min, seen));
        if (p[3] === "rename") return send(res, 200, await tracking.rename(p[2], b.title, seen));
        if (p[3] === "sync") return send(res, 200, await tracking.syncNow(p[2], seen));
        if (p[3] === "decide") return send(res, 200, await tracking.decideReq(p[2], b.uid, b.approved, seen, by));
      }
      if (p[1] === "link") {
        if (p[2] === "channel") return send(res, 200, await tracking.createChannelLink(b, seen, by));
        if (p[2] === "dm") return send(res, 200, await tracking.createDmLink(b, seen, by));
        if (/^\d+$/.test(p[2] || "") && p[3] === "edit") return send(res, 200, await tracking.editLink(p[2], b, seen));
        if (/^\d+$/.test(p[2] || "") && p[3] === "remove") return send(res, 200, await tracking.removeLink(p[2], seen));
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "calls") {
      // Appels auto.
      const seen = modelsOf(req);
      if (req.method === "GET" && p.length === 1) return send(res, 200, await calls.list(seen, url.searchParams.get("tz")));
      const b = req.method === "POST" ? await body(req) : {};
      if (/^\d+$/.test(p[1] || "")) {
        const acc = await calls.ruleAcc(p[1]);
        if (!acc || (seen && !seen.includes(acc))) return send(res, 404, { error: "Règle introuvable" });
        if (req.method === "POST" && p[2] === "toggle") return send(res, 200, await calls.toggle(p[1], b.on));
        if (req.method === "POST" && p[2] === "remove") return send(res, 200, await calls.remove(p[1]));
        if (req.method === "POST" && p[2] === "test") return send(res, 200, await calls.test(p[1], b.uid));
      }
      if (req.method === "POST" && p[1] === "save") {
        if (seen && !seen.includes(Number(b.acc))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
        if (b.id) { const acc = await calls.ruleAcc(b.id); if (acc !== Number(b.acc)) return send(res, 404, { error: "Règle introuvable" }); }
        return send(res, 200, await calls.save(b, byOf(req)));
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "scripts" && /^\d+$/.test(p[1] || "")) {
      // Scripts d'une modèle (le site a déjà vérifié les droits et la modèle).
      const acc = Number(p[1]);
      if (req.method === "GET" && p.length === 2) return send(res, 200, await scripts.list(acc));
      if (req.method === "GET" && /^\d+$/.test(p[2] || "") && p[3] === "stats") return send(res, 200, await scripts.stats(acc, p[2]));
      const b = req.method === "POST" ? await body(req) : {};
      if (req.method === "POST" && p[2] === "folder") return send(res, 200, await scripts.folder(acc, b));
      if (req.method === "POST" && p[2] === "save") return send(res, 200, await scripts.save(acc, b, byOf(req)));
      if (req.method === "POST" && /^\d+$/.test(p[2] || "")) {
        if (p[3] === "remove") return send(res, 200, await scripts.remove(acc, p[2]));
        if (p[3] === "move") return send(res, 200, await scripts.move(acc, p[2], b.folder));
        if (p[3] === "copy") {
          const seen = modelsOf(req);
          if (b.to && seen && !seen.includes(Number(b.to))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
          return send(res, 200, await scripts.copy(acc, p[2], b.to, byOf(req)));
        }
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "mass") {
      // Envoi groupé.
      if (req.method === "GET" && p.length === 1) return send(res, 200, { campaigns: await mass.listAll(modelsOf(req)) });
      const b = req.method === "POST" ? await body(req) : {};
      // Une campagne ou une modèle que la personne ne voit pas reste fermée.
      const seen = modelsOf(req);
      if (/^\d+$/.test(p[1] || "") && seen) {
        const [c] = await sql`select account_id from campaigns where id = ${Number(p[1])}`;
        if (!c || !seen.includes(c.account_id)) return send(res, 404, { error: "Campagne introuvable" });
      }
      if (b.acc && seen && !seen.includes(Number(b.acc))) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
      if (req.method === "GET" && /^\d+$/.test(p[1] || "")) return send(res, 200, { targets: await mass.targets(p[1]) });
      if (req.method === "POST" && p[1] === "preview") return send(res, 200, await mass.preview(b.acc, b.audience));
      if (req.method === "POST" && p.length === 1) return send(res, 200, await mass.create(b, byOf(req)));
      if (req.method === "POST" && /^\d+$/.test(p[1] || "") && ["pause", "resume", "cancel"].includes(p[2])) return send(res, 200, await mass.control(p[1], p[2]));
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "rules") {
      // Gestion → Agence et Mots-clés (le site a déjà vérifié les droits).
      if (req.method === "GET" && p[1] === "pacing") return send(res, 200, { paused: rules.pacing() });
      if (req.method === "POST" && p[1] === "reload") { rules.reload(); return send(res, 200, { ok: true }); }
      const b = req.method === "POST" ? await body(req) : {};
      if (req.method === "POST" && p[1] === "unpause") return send(res, 200, rules.unpause(b.id));
      if (req.method === "POST" && p[1] === "test-hook") return send(res, 200, await rules.testHook(b.url));
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "tippage") {
      // Page publique de pourboire (le site la relaie sans connexion) : seulement par son jeton.
      if (req.method === "GET" && p[2] === "avatar") {
        const buf = await tips.pubAvatar(p[1]);
        if (!buf) return send(res, 404, { error: "pas de photo" });
        res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" });
        return res.end(buf);
      }
      if (req.method === "GET" && p.length === 2) {
        const r = await tips.pub(p[1]);
        return r ? send(res, 200, r) : send(res, 404, { error: "Ce lien n’existe plus" });
      }
      if (req.method === "POST" && p[2] === "pay") {
        try {
          return send(res, 200, await tips.pay(p[1], (await body(req)).usd));
        } catch (e) {
          return send(res, 400, { error: e.message });
        }
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (p[0] === "chat") {
      const by = req.headers["x-by-id"] ? { id: Number(req.headers["x-by-id"]), name: decodeURIComponent(String(req.headers["x-by-name"] || "")) } : null;
      const q = Object.fromEntries(url.searchParams);
      if (req.method === "GET" && p[1] === "list") return send(res, 200, await chat.list({ ...q, by, models: modelsOf(req) }));
      if (req.method === "GET" && p[1] === "payments") return send(res, 200, await chat.payments({ ...q, models: modelsOf(req) }));
      if (req.method === "POST" && p[1] === "translate") return send(res, 200, await extras.translate(await body(req)));
      const acc = Number(p[1]), uid = p[2];
      if (!acc || !/^\d+$/.test(uid || "")) return send(res, 404, { error: "introuvable" });
      if (req.method === "GET" && p.length === 3) return send(res, 200, { ...(await chat.thread(acc, uid, q.before, q.sync === "1")), viewers: chat.seeing(acc, uid, by) });
      if (req.method === "GET" && p[3] === "media" && p[4]) {
        let m = null;
        try { m = await chat.media(acc, uid, p[4]); } catch {}
        if (!m) return send(res, 404, { error: "pas de média" });
        res.writeHead(200, { "content-type": m.type, "cache-control": "private, max-age=86400" });
        return fs.createReadStream(m.file).pipe(res);
      }
      if (req.method === "POST") {
        if (p[3] === "file") return send(res, 200, await chat.sendFile(acc, uid, await rawBody(req), q, by));
        if (p[3] === "ppv") return send(res, 200, await chat.sendPpv(acc, uid, await rawBody(req), q, by));
        const b = await body(req);
        if (p[3] === "send") return send(res, 200, await chat.sendText(acc, uid, b.text, by, { replyTo: b.replyTo }));
        if (p[3] === "react") return send(res, 200, await chat.react(acc, uid, b.msg, b.emoji));
        if (p[3] === "gif") return send(res, 200, await extras.sendGif(acc, uid, b.key, by));
        if (p[3] === "tip") return send(res, 200, b.stars || b.usd ? await tips.sendLink(acc, uid, b, by) : { tips: await tips.ofFan(acc, uid) });
        if (p[3] === "delete") return send(res, 200, await chat.remove(acc, uid, b.msg));
        if (p[3] === "notes") return send(res, 200, await chat.setNotes(acc, uid, b.notes));
        if (p[3] === "assign") return send(res, 200, await chat.assign(acc, uid, by, !!b.off));
        if (p[3] === "flags") return send(res, 200, await chat.flags(acc, uid, b));
        if (p[3] === "vault") return send(res, 200, await chat.sendVault(acc, uid, b.item, { stars: b.stars, caption: b.caption }, by));
        if (p[3] === "oc") return send(res, 200, await integr.ocFan(acc, uid, !!b.on));
        if (p[3] === "voice") return send(res, 200, await integr.sendClip(acc, uid, b.clip, by));
        if (p[3] === "scripts") return send(res, 200, b.start || b.run ? await scripts.act(acc, uid, b, by) : await scripts.fanState(acc, uid));
        if (p[3] === "lists") return send(res, 200, b.list ? await mass.toggleList(acc, uid, b.list, !!b.on, by) : { lists: await mass.fanLists(acc, uid) });
      }
      return send(res, 404, { error: "introuvable" });
    }
    if (req.method === "GET" && p[0] === "gif" && /^\d+$/.test(p[1] || "")) {
      // GIF : recherche (gif/:acc?q=) et vignette (gif/:acc/:clé).
      const acc = Number(p[1]);
      const seen = modelsOf(req);
      if (seen && !seen.includes(acc)) return send(res, 403, { error: "Cette modèle ne t’est pas attribuée" });
      if (p.length === 2) return send(res, 200, await extras.search(acc, url.searchParams.get("q") || ""));
      const buf = await extras.thumb(acc, p[2]).catch(() => null);
      if (!buf) return send(res, 404, { error: "pas de vignette" });
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" });
      return res.end(buf);
    }
    if (req.method === "GET" && p[0] === "avatar" && /^\d+$/.test(p[1] || "")) {
      const [r] = await sql`select avatar from tg_accounts where id = ${Number(p[1])}`;
      if (!r?.avatar) return send(res, 404, { error: "pas de photo" });
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=600" });
      return res.end(r.avatar);
    }
    if (req.method === "GET" && p[0] === "proxies" && p.length === 1) return send(res, 200, { proxies: await proxies() });
    if (req.method === "POST" && p[0] === "proxies" && p.length === 1) {
      const b = await body(req);
      return send(res, 200, { results: await addProxies(b.text, b.country) });
    }
    if (req.method === "POST" && p[0] === "proxies" && /^\d+$/.test(p[1] || "")) {
      const pid = Number(p[1]);
      const [r] = await sql`select * from tg_proxies where id = ${pid}`;
      if (!r) return send(res, 404, { error: "IP introuvable" });
      if (p[2] === "test") {
        try {
          const t = await testProxy(parseProxy(open(r.proxy_enc)));
          await sql`update tg_proxies set ok = true, error = null, exit_ip = ${t.ip || r.exit_ip}, tested_at = now() where id = ${pid}`;
          return send(res, 200, { ok: true, ...t });
        } catch (e) {
          await sql`update tg_proxies set ok = false, error = ${human(e)}, tested_at = now() where id = ${pid}`;
          return send(res, 200, { ok: false, error: human(e) });
        }
      }
      if (p[2] === "remove") {
        if (r.account_id) return send(res, 409, { error: "Cette IP sert à un compte : change d'abord l'IP du compte." });
        await sql`delete from tg_proxies where id = ${pid}`;
        return send(res, 200, { ok: true });
      }
    }
    if (req.method === "POST" && p[0] === "login" && p.length === 1) return send(res, 200, await startFlow(await body(req)));
    if (p[0] === "login" && p[1]) {
      const f = flows.get(p[1]);
      if (!f) return send(res, 404, { error: "Connexion expirée, recommence." });
      if (req.method === "GET") return send(res, 200, flowView(f));
      const b = await body(req);
      if (p[2] === "code" && f.step === "code") { f.error = null; f.step = "checking"; f.resolve(String(b.code || "").replace(/\D/g, "")); return send(res, 200, { ok: true }); }
      if (p[2] === "password" && f.step === "password") { f.error = null; f.step = "checking"; f.resolve(String(b.password || "")); return send(res, 200, { ok: true }); }
      if (p[2] === "cancel") { await cancelFlow(f); return send(res, 200, { ok: true }); }
      return send(res, 409, { error: "Étape déjà passée" });
    }
    if (p[0] === "accounts" && p[1] && req.method === "POST") {
      const id = Number(p[1]);
      const [row] = await sql`select * from tg_accounts where id = ${id}`;
      if (!row) return send(res, 404, { error: "Compte introuvable" });
      const b = await body(req);
      if (p[2] === "rename") {
        const n = String(b.name || "").trim().slice(0, 60);
        if (!n) return send(res, 400, { error: "Nom vide" });
        await sql`update tg_accounts set name = ${n} where id = ${id}`;
        return send(res, 200, { ok: true });
      }
      if (p[2] === "sheet") {
        const KEYS = ["firstName", "age", "city", "story", "likes", "never", "tone", "notes"];
        const sheet = {};
        for (const k of KEYS) if (typeof b.sheet?.[k] === "string") sheet[k] = b.sheet[k].slice(0, 4000);
        await sql`update tg_accounts set sheet = ${sql.json(sheet)} where id = ${id}`;
        return send(res, 200, { ok: true });
      }
      if (p[2] === "refresh") { await refreshStats(id); return send(res, 200, { ok: true }); }
      if (p[2] === "restart") { await startAccount(row); return send(res, 200, { ok: true }); }
      if (p[2] === "ip") {
        // Changer d'IP : une autre IP libre du même pays (ou du pays demandé), l'ancienne retourne à la réserve.
        const cur = await proxyOf(id);
        const px = await reserveProxy(id, b.country || cur?.country || null, cur ? [cur.id] : []);
        if (!px) return send(res, 409, { error: "Plus aucune IP libre dans ce pays. Ajoute des proxys dans l’onglet Proxys." });
        const [r2] = await sql`select * from tg_accounts where id = ${id}`;
        await startAccount(r2);
        return send(res, 200, { ok: true, proxy: { id: px.id, country: px.country } });
      }
      if (p[2] === "bot") return send(res, 200, await linkBot(id, b.token));
      if (p[2] === "tipapp") {
        await sql`update tg_accounts set tip_app = ${!!b.on} where id = ${id}`;
        return send(res, 200, { ok: true });
      }
      if (p[2] === "unbot") {
        stopBot(id);
        await sql`update tg_accounts set bot_token_enc = null, bot_id = null, bot_username = null, bot_name = null,
          bot_business = false, bc_id = null, bc_enabled = false, bc_can_reply = false, tip_app = false where id = ${id}`;
        return send(res, 200, { ok: true });
      }
      if (p[2] === "remove") {
        // Ferme la session côté Telegram (elle disparaît des « appareils » de la modèle), puis efface la fiche.
        const c = live.get(id);
        if (c) { await c.invoke(new Api.auth.LogOut()).catch(() => {}); await c.destroy().catch(() => {}); live.delete(id); }
        stopBot(id);
        await sql`delete from tg_accounts where id = ${id}`;
        return send(res, 200, { ok: true });
      }
    }
    return send(res, 404, { error: "introuvable" });
  } catch (e) {
    return send(res, 400, { error: e?.message?.startsWith?.("AUTH_") ? human(e) : (e?.message || "Erreur") });
  }
});

(async () => {
  await sql.unsafe(SCHEMA);
  await sql.unsafe(chat.SCHEMA);
  await sql.unsafe(rules.SCHEMA);
  await sql.unsafe(vault.SCHEMA);
  await sql.unsafe(mass.SCHEMA);
  await sql.unsafe(scripts.SCHEMA);
  await sql.unsafe(integr.SCHEMA);
  await sql.unsafe(calls.SCHEMA);
  await sql.unsafe(tips.SCHEMA);
  await sql.unsafe(tracking.SCHEMA);
  await sql.unsafe(planning.SCHEMA);
  await sql`delete from tg_accounts where session_enc is null`; // connexions jamais terminées
  const rows = await sql`select * from tg_accounts`;
  for (const r of rows) {
    startAccount(r).catch(() => {});
    if (r.bot_token_enc) startBot(r.id, open(r.bot_token_enc), r.bot_offset);
  }
  setInterval(() => watch().catch(() => {}), 30_000);
  setInterval(() => calls.tick(), 60_000);
  setInterval(() => planning.tick().catch((e) => console.error("planification", e?.message)), 60_000);
  setInterval(() => tracking.tick().catch((e) => console.error("tracking", e?.message)).finally(() => trkset.watch().catch(() => {})), 3 * 60_000);
  setTimeout(() => tracking.tick().catch(() => {}), 60_000);
  setInterval(() => mass.tick().catch((e) => console.error("envoi groupé", e?.message)), 3000);
  setInterval(() => { for (const id of live.keys()) refreshStats(id).catch(() => {}); }, 20 * 60_000);
  server.listen(4000, () => console.log(`tg prêt (${rows.length} compte(s))`));
})();

for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => {
  for (const c of live.values()) await c.disconnect().catch(() => {});
  process.exit(0);
});
