// Pourboires en étoiles, comme le lien de paiement de Moby mais en ⭐ : le bot PPV de la modèle crée un lien
// de paiement Telegram (facture en étoiles), le compte de la modèle l'envoie au fan ; le bot est prévenu du paiement.
// Les cadeaux Telegram (cadeaux en étoiles) reçus par la modèle comptent aussi comme pourboires.
"use strict";
const { Api } = require("telegram");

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
`;

module.exports = function tips({ sql, chat, botApi, open }) {
  async function botOf(acc) {
    const [a] = await sql`select bot_token_enc from tg_accounts where id = ${acc}`;
    if (!a?.bot_token_enc) throw new Error("Le bot PPV n’est pas relié à ce compte (Gestion → Comptes → Bot PPV) : c’est lui qui encaisse les étoiles.");
    return open(a.bot_token_enc);
  }

  // Envoie un lien de pourboire au fan, avec un petit mot.
  async function sendLink(acc, uid, b, by) {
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
    const m = String(q.invoice_payload || "").match(/^tip:(\d+)$/);
    let ok = false;
    if (m) {
      const [t] = await sql`select 1 from tg_tips where id = ${Number(m[1])} and paid_at is null and stars = ${q.total_amount}`;
      ok = !!t;
    }
    await botApi(token, "answerPreCheckoutQuery", ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: "Ce lien a déjà été payé ou n’existe plus." }).catch(() => {});
  }
  async function onPaid(acc, msg) {
    const p = msg.successful_payment;
    const m = String(p?.invoice_payload || "").match(/^tip:(\d+)$/);
    if (!m || p.currency !== "XTR") return;
    const [row] = await sql`update tg_tips set paid_at = now(), charge_id = ${p.telegram_payment_charge_id || null}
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

  return { SCHEMA, sendLink, preCheckout, onPaid, onGift, ofFan };
};
