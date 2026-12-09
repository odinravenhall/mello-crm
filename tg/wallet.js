// Wallet (comme celui de Moby, mais en étoiles) : ce que les bots PPV des modèles ont encaissé.
// Lecture seule : solde (getMyStarBalance) et mouvements (getStarTransactions) de chaque bot. Rien ne retire ni ne rembourse.
// Telegram garde les étoiles 21 jours avant qu'on puisse les retirer sur Fragment : c'est l'« en attente ».
"use strict";

const HOLD_DAYS = 21;
const CACHE_MS = 60_000;

const LABELS = { paid_media_payment: "Média payant", invoice_payment: "Paiement", gift_purchase: "Cadeau", premium_purchase: "Premium", business_account_transfer: "Transfert", user: "Fan", fragment: "Fragment", pending: "Retrait en cours", succeeded: "Retrait fait", failed: "Retrait échoué", telegram_ads: "Pub Telegram", telegram_api: "Telegram" };
const label = (x) => (x ? LABELS[x] || x.replace(/_/g, " ") : null);

module.exports = function wallet({ sql, botApi, open }) {
  const cache = new Map(); // compte -> { at, data }

  async function ofAccount(a) {
    const hit = cache.get(a.id);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    const token = open(a.bot_token_enc);
    const [bal, txs] = await Promise.all([
      botApi(token, "getMyStarBalance", {}),
      // Les 300 derniers mouvements, par pages de 100.
      (async () => {
        const all = [];
        for (let off = 0; off < 300; off += 100) {
          const r = await botApi(token, "getStarTransactions", { offset: off, limit: 100 });
          all.push(...(r.transactions || []));
          if ((r.transactions || []).length < 100) break;
        }
        return all;
      })(),
    ]);
    const data = { balance: Number(bal?.amount || 0), txs };
    cache.set(a.id, { at: Date.now(), data });
    return data;
  }

  async function summary(models = null) {
    const only = !models ? sql`` : models.length ? sql`and id = any(${models}::int[])` : sql`and false`;
    const accs = await sql`select id, name, bot_token_enc, avatar is not null as has_avatar, stats_at from tg_accounts
      where session_enc is not null and bot_token_enc is not null ${only} order by created_at`;
    const holdFrom = Date.now() / 1000 - HOLD_DAYS * 86400;
    const out = [];
    const moves = [];
    for (const a of accs) {
      let w;
      try { w = await ofAccount(a); } catch (e) {
        out.push({ id: a.id, name: a.name, hasAvatar: a.has_avatar, statsAt: a.stats_at, error: e.message });
        continue;
      }
      let pending = 0, withdrawn = 0, refunded = 0, received = 0;
      for (const t of w.txs) {
        const amt = Number(t.amount || 0);
        if (t.source) {
          received += amt;
          if (t.date > holdFrom) pending += amt;
          moves.push({ acc: a.id, kind: "in", id: t.id, stars: amt, date: t.date, user: t.source.user?.id ? String(t.source.user.id) : null,
            userName: t.source.user ? [t.source.user.first_name, t.source.user.last_name].filter(Boolean).join(" ") || (t.source.user.username ? "@" + t.source.user.username : null) : null,
            what: label(t.source.transaction_type || t.source.type) });
        } else if (t.receiver) {
          const kind = t.receiver.type === "fragment" ? "out" : t.receiver.type === "user" ? "refund" : "other";
          if (kind === "out") withdrawn += amt; else if (kind === "refund") refunded += amt;
          moves.push({ acc: a.id, kind, id: t.id, stars: amt, date: t.date, user: t.receiver.user?.id ? String(t.receiver.user.id) : null,
            userName: t.receiver.user ? [t.receiver.user.first_name, t.receiver.user.last_name].filter(Boolean).join(" ") || null : null,
            what: label(t.receiver.withdrawal_state?.type || t.receiver.type) });
        }
      }
      out.push({ id: a.id, name: a.name, hasAvatar: a.has_avatar, statsAt: a.stats_at, balance: w.balance,
        pending: Math.min(pending, w.balance), available: Math.max(0, w.balance - pending), withdrawn, refunded, received });
    }
    // Qui a vendu : le PPV payé (même fan, même prix, à 10 min près) ou le pourboire (même identifiant de paiement).
    moves.sort((x, y) => y.date - x.date);
    const recent = moves.slice(0, 120);
    for (const m of recent) {
      if (m.kind !== "in" || !m.user) continue;
      const at = new Date(m.date * 1000);
      const [t] = await sql`select sent_by_name from tg_tips where charge_id = ${m.id} limit 1`.catch(() => []);
      if (t) { m.chatter = t.sent_by_name; m.type = "tip"; continue; }
      const [p] = await sql`select sent_by_name from tg_ppv where account_id = ${m.acc} and user_id = ${m.user} and stars = ${m.stars}
        and paid_at between ${new Date(at.getTime() - 600_000)} and ${new Date(at.getTime() + 600_000)} order by abs(extract(epoch from paid_at - ${at})) limit 1`.catch(() => []);
      if (p) { m.chatter = p.sent_by_name; m.type = "ppv"; }
      const [f] = await sql`select coalesce(alias, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), ''), '@' || username) as name
        from tg_fans where account_id = ${m.acc} and user_id = ${m.user}`.catch(() => []);
      if (f?.name) m.userName = f.name;
    }
    return { holdDays: HOLD_DAYS, models: out, moves: recent };
  }

  return { summary };
};
