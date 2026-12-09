// Pourboires en étoiles, comme le lien de paiement de Moby mais en ⭐ : le bot PPV de la modèle crée un lien
// de paiement Telegram (facture en étoiles), le compte de la modèle l'envoie au fan ; le bot est prévenu du paiement.
// Les cadeaux Telegram (cadeaux en étoiles) reçus par la modèle comptent aussi comme pourboires.
"use strict";
const { Api } = require("telegram");
const { randomBytes } = require("node:crypto");

const SCHEMA = `
create table if not exists tg_tips (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  user_id text not null,
  kind text not null,
  stars int not null,
  label text,
  msg_id bigint,
  sent_by int,
  sent_by_name text,
  sent_at timestamptz not null default now(),
  paid_at timestamptz,
  charge_id text,
  gift text
);
create index if not exists tg_tips_paid on tg_tips(paid_at) where paid_at is not null;
create index if not exists tg_tips_fan on tg_tips(account_id, user_id);
create unique index if not exists tg_tips_gift on tg_tips(account_id, user_id, msg_id) where kind = 'gift';
alter table tg_tips add column if not exists token text;
alter table tg_tips add column if not exists usd numeric;
create unique index if not exists tg_tips_token on tg_tips(token) where token is not null;
alter table tg_accounts add column if not exists tip_app boolean not null default false;
`;

// Page de pourboire (09/12/2026) : le fan reçoit un lien caché derrière « 💝 Faire un pourboire » (sans aperçu), qui
// ouvre une petite page (photo de la modèle, cœur, montant en DOLLARS au choix) ; la page crée alors le lien de paiement
// en étoiles du montant choisi. Dans Telegram, si le bot PPV a sa Mini App (BotFather → Bot Settings → Configure Mini
// App, adresse https://mellocrm.fun/p), la page s'ouvre dedans (t.me/<bot>?startapp=<jeton>) ; sinon c'est un lien web.
// Conversion : une étoile coûte ≈ 0,02 $ au fan (packs de Telegram) ; l'agence en touche ≈ 0,013 $ au retrait.
const FAN_USD = 0.02;
const NET_USD = 0.013;
const starsOf = (usd) => Math.max(1, Math.round(usd / FAN_USD));
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const appCache = new Map(); // token du bot -> { at, has }

module.exports = function tips({ sql, chat, botApi, open }) {
  async function botOf(acc) {
    const [a] = await sql`select bot_token_enc from tg_accounts where id = ${acc}`;
    if (!a?.bot_token_enc) throw new Error("Le bot PPV n’est pas relié à ce compte (Gestion → Comptes → Bot PPV) : c’est lui qui encaisse les étoiles.");
    return open(a.bot_token_enc);
  }

  // Mini App du bot : cochée à la main dans Comptes → Bot PPV (`tip_app`), car `getMe.has_main_web_app` de Telegram
  // est resté faux 5 min après l'activation dans BotFather (09/12/2026) ; sinon on se fie à lui.
  async function hasMiniApp(token, acc) {
    const [a] = await sql`select tip_app from tg_accounts where id = ${acc}`;
    if (a?.tip_app) return true;
    const hit = appCache.get(token);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.has;
    const me = await botApi(token, "getMe").catch(() => null);
    const has = !!me?.has_main_web_app;
    appCache.set(token, { at: Date.now(), has });
    return has;
  }

  // Envoie la page de pourboire au fan : son petit mot, puis « 💝 Faire un pourboire » (lien caché, pas d'aperçu).
  async function sendPage(acc, uid, b, by) {
    const usd = Math.round(Number(b.usd) * 100) / 100;
    if (!(usd >= 1 && usd <= 1000)) throw new Error("Montant entre 1 $ et 1 000 $");
    const text = String(b.text || "").trim().slice(0, 900);
    const token = await botOf(acc);
    const [a] = await sql`select bot_username from tg_accounts where id = ${acc}`;
    await chat.fanOf(acc, uid);
    const tok = randomBytes(12).toString("base64url");
    const [{ id }] = await sql`insert into tg_tips (account_id, user_id, kind, stars, label, sent_by, sent_by_name, token, usd)
      values (${acc}, ${uid}, 'page', ${starsOf(usd)}, 'Pourboire', ${by?.id ?? null}, ${by?.name ?? null}, ${tok}, ${usd}) returning id`;
    try {
      const url = a?.bot_username && (await hasMiniApp(token, acc))
        ? `https://t.me/${a.bot_username}?startapp=${tok}`
        : `${(process.env.PUBLIC_URL || "https://mellocrm.fun").replace(/\/$/, "")}/p?t=${tok}`;
      const html = (text ? esc(text) + "\n\n" : "") + `<a href="${esc(url)}">💝 Faire un pourboire</a>`;
      const r = await chat.sendText(acc, uid, html, by, { html: true });
      await sql`update tg_tips set msg_id = ${r.msgId} where id = ${id}`;
      return { ok: true, id, url };
    } catch (e) {
      await sql`delete from tg_tips where id = ${id}`;
      throw e;
    }
  }

  // Page publique : ce qu'elle a le droit de savoir (prénom de la modèle, montant proposé, déjà payé ou non).
  async function pub(tok) {
    if (!/^[\w-]{10,40}$/.test(String(tok || ""))) return null;
    const [t] = await sql`select t.id, t.usd, t.stars, t.paid_at, a.first_name, a.name, a.avatar is not null as has_avatar
      from tg_tips t join tg_accounts a on a.id = t.account_id where t.token = ${tok} and t.kind = 'page'`;
    if (!t) return null;
    return { name: t.first_name || t.name || "", avatar: t.has_avatar, usd: Number(t.usd) || 10, paid: !!t.paid_at, paidUsd: t.paid_at ? Math.round(t.stars * FAN_USD * 100) / 100 : null, fanUsdPerStar: FAN_USD };
  }
  async function pubAvatar(tok) {
    if (!/^[\w-]{10,40}$/.test(String(tok || ""))) return null;
    const [r] = await sql`select a.avatar from tg_tips t join tg_accounts a on a.id = t.account_id where t.token = ${tok} and t.kind = 'page'`;
    return r?.avatar || null;
  }
  // Le fan a choisi son montant : lien de paiement en étoiles de CE montant (un par clic, le dernier payé compte).
  async function pay(tok, usdIn) {
    const usd = Math.round(Number(usdIn) * 100) / 100;
    if (!(usd >= 1 && usd <= 1000)) throw new Error("Choisis un montant entre 1 $ et 1 000 $");
    const [t] = await sql`select t.id, t.account_id, t.paid_at, a.first_name, a.name from tg_tips t join tg_accounts a on a.id = t.account_id
      where t.token = ${tok} and t.kind = 'page'`;
    if (!t) throw new Error("Ce lien n’existe plus");
    if (t.paid_at) throw new Error("Ce pourboire a déjà été envoyé, merci 💝");
    const stars = starsOf(usd);
    const token = await botOf(t.account_id);
    const who = t.first_name || t.name || "elle";
    const url = await botApi(token, "createInvoiceLink", {
      title: "Pourboire 💝", description: `Un pourboire pour ${who} (≈ ${usd} $)`.slice(0, 255), payload: `tip:${t.id}:${stars}`,
      currency: "XTR", prices: [{ label: "Pourboire", amount: stars }],
    });
    return { url, stars };
  }

  // Envoie un lien de pourboire au fan, avec un petit mot.
  async function sendLink(acc, uid, b, by) {
    if (b.usd) return sendPage(acc, uid, b, by);
    const stars = Math.round(Number(b.stars));
    if (!(stars >= 1 && stars <= 10000)) throw new Error("Montant entre 1 et 10 000 étoiles");
    const text = String(b.text || "").trim().slice(0, 900);
    const label = String(b.label || "Pourboire").trim().slice(0, 32) || "Pourboire";
    const token = await botOf(acc);
    await chat.fanOf(acc, uid);
    const [{ id }] = await sql`insert into tg_tips (account_id, user_id, kind, stars, label, sent_by, sent_by_name)
      values (${acc}, ${uid}, 'link', ${stars}, ${label}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
    try {
      const url = await botApi(token, "createInvoiceLink", {
        title: label, description: text.slice(0, 255) || "Un petit cadeau 💝", payload: "tip:" + id,
        currency: "XTR", prices: [{ label, amount: stars }],
      });
      const r = await chat.sendText(acc, uid, (text ? text + "\n" : "") + url, by);
      await sql`update tg_tips set msg_id = ${r.msgId} where id = ${id}`;
      return { ok: true, id, url };
    } catch (e) {
      await sql`delete from tg_tips where id = ${id}`;
      throw e;
    }
  }

  // Le bot doit valider le paiement avant qu'il parte (10 s au plus).
  async function preCheckout(token, q) {
    const m = String(q.invoice_payload || "").match(/^tip:(\d+)(?::(\d+))?$/);
    let ok = false;
    if (m) {
      const [t] = m[2]
        ? Number(m[2]) === q.total_amount ? await sql`select 1 from tg_tips where id = ${Number(m[1])} and paid_at is null and kind = 'page'` : []
        : await sql`select 1 from tg_tips where id = ${Number(m[1])} and paid_at is null and stars = ${q.total_amount}`;
      ok = !!t;
    }
    await botApi(token, "answerPreCheckoutQuery", ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: "Ce lien a déjà été payé ou n’existe plus." }).catch(() => {});
  }
  async function onPaid(acc, msg) {
    const p = msg.successful_payment;
    const m = String(p?.invoice_payload || "").match(/^tip:(\d+)(?::\d+)?$/);
    if (!m || p.currency !== "XTR") return;
    const [row] = await sql`update tg_tips set paid_at = now(), charge_id = ${p.telegram_payment_charge_id || null}, stars = ${Number(p.total_amount) || sql`stars`}
      where id = ${Number(m[1])} and account_id = ${acc} and paid_at is null returning user_id, stars`;
    if (row) await sql`update tg_fans set spent_stars = spent_stars + ${row.stars} where account_id = ${acc} and user_id = ${row.user_id}`;
  }

  // Un cadeau Telegram reçu par la modèle (message de service dans la conversation).
  async function onGift(acc, uid, m) {
    const a = m.action;
    if (!(a instanceof Api.MessageActionStarGift) && !(a?.className === "MessageActionStarGiftUnique")) return;
    const stars = Number(a.convertStars ?? a.gift?.stars ?? 0) || 0;
    if (!stars) return;
    const date = new Date((m.date || Date.now() / 1000) * 1000);
    const gift = a.gift?.title || (a.gift?.sticker ? "Cadeau" : "Cadeau");
    const r = await sql`insert into tg_tips (account_id, user_id, kind, stars, label, msg_id, sent_at, paid_at, gift)
      values (${acc}, ${uid}, 'gift', ${stars}, 'Cadeau Telegram', ${Number(m.id)}, ${date}, ${date}, ${gift})
      on conflict do nothing returning id`;
    if (r.length) await sql`update tg_fans set spent_stars = spent_stars + ${stars} where account_id = ${acc} and user_id = ${uid}`;
  }

  async function ofFan(acc, uid) {
    return sql`select id, kind, stars, label, sent_by_name, sent_at, paid_at, gift from tg_tips where account_id = ${acc} and user_id = ${uid} order by sent_at desc limit 30`;
  }

  return { SCHEMA, sendLink, preCheckout, onPaid, onGift, ofFan, pub, pubAvatar, pay, FAN_USD, NET_USD };
};
