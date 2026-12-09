// Listes de fans et Envoi groupé (étape 6).
// Une campagne part du compte Telegram de la modèle, un fan à la fois, avec une pause entre deux envois
// pour ne pas faire passer le compte pour du spam. Les destinataires sont figés au moment où l'envoi démarre.
"use strict";

const SCHEMA = `
create table if not exists fan_lists (
  id serial primary key,
  name text not null,
  color text,
  created_by_name text,
  created_at timestamptz not null default now()
);
create table if not exists fan_list_members (
  list_id int not null references fan_lists(id) on delete cascade,
  account_id int not null,
  user_id text not null,
  added_at timestamptz not null default now(),
  primary key (list_id, account_id, user_id)
);
create index if not exists fan_list_members_fan on fan_list_members(account_id, user_id);
insert into fan_lists (id, name, color) values (1, 'Favoris', '#FFD23F') on conflict (id) do nothing;
-- Listes automatiques (comme Moby) : un fan y est tant que sa dépense est entre auto_min et auto_max étoiles.
alter table fan_lists add column if not exists auto_min int;
alter table fan_lists add column if not exists auto_max int;
-- Comme Moby : une liste peut appartenir à une modèle (vide = toutes les modèles).
alter table fan_lists add column if not exists account_id int;
select setval(pg_get_serial_sequence('fan_lists', 'id'), greatest((select max(id) from fan_lists), 1));
create table if not exists campaigns (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  name text not null,
  text text,
  vault_id int,
  stars int,
  audience jsonb not null,
  speed text not null default 'prudent',
  delete_after int,
  status text not null,
  scheduled_at timestamptz,
  next_at timestamptz,
  error text,
  total int not null default 0,
  sent int not null default 0,
  failed int not null default 0,
  skipped int not null default 0,
  created_by int,
  created_by_name text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create table if not exists campaign_targets (
  campaign_id int not null references campaigns(id) on delete cascade,
  user_id text not null,
  status text not null default 'pending',
  msg_id bigint,
  error text,
  sent_at timestamptz,
  delete_at timestamptz,
  deleted boolean not null default false,
  primary key (campaign_id, user_id)
);
create index if not exists campaign_targets_todo on campaign_targets(campaign_id, status);
create index if not exists campaign_targets_del on campaign_targets(delete_at) where delete_at is not null and not deleted;
`;

// Pause entre deux fans (secondes, tirée au hasard dans l'intervalle).
const SPEEDS = { prudent: [12, 25], normal: [6, 12], rapide: [3, 6] };
const tiers = require("./tiers"); // paliers d'achat modifiables (Chatting → Listes)

module.exports = function mass({ sql, chat, live, rules, human }) {
  // ---------- Destinataires ----------
  // audience = { base: "all" | "buyers" | "nonbuyers" | "tier:<clé>" | "list:<id>", active?: jours, silent?: jours, exclude?: [listes], recent?: heures }
  // Le fan f est-il dans la liste ? À la main : membres ; automatique : selon ce qu'il a dépensé.
  const inList = (idCond) => sql`exists (select 1 from fan_lists fl where fl.id ${idCond} and (fl.account_id is null or fl.account_id = f.account_id) and (
    (fl.auto_min is null and exists (select 1 from fan_list_members l where l.list_id = fl.id and l.account_id = f.account_id and l.user_id = f.user_id))
    or (fl.auto_min is not null and f.spent_stars >= fl.auto_min and (fl.auto_max is null or f.spent_stars <= fl.auto_max))))`;
  function where(acc, a) {
    const base = String(a?.base || "all");
    const list = base.match(/^list:(\d+)$/);
    const tier = base.match(/^tier:(\w+)$/);
    const ex = Array.isArray(a?.exclude) ? a.exclude.map(Number).filter((n) => n > 0) : [];
    const active = Number(a?.active) || 0, silent = Number(a?.silent) || 0, recent = Number(a?.recent) || 0;
    return sql`f.account_id = ${acc} and f.last_at is not null
      ${base === "buyers" ? sql`and f.spent_stars > 0` : base === "nonbuyers" ? sql`and f.spent_stars = 0` : sql``}
      ${tier && tiers.min(tier[1]) ? sql`and f.spent_stars >= ${tiers.min(tier[1])}` : sql``}
      ${list ? sql`and ${inList(sql`= ${Number(list[1])}`)}` : sql``}
      ${active ? sql`and exists (select 1 from tg_messages m where m.account_id = f.account_id and m.user_id = f.user_id and not m.out and m.date > now() - ${active + " days"}::interval)` : sql``}
      ${silent ? sql`and not exists (select 1 from tg_messages m where m.account_id = f.account_id and m.user_id = f.user_id and not m.out and m.date > now() - ${silent + " days"}::interval)` : sql``}
      ${ex.length ? sql`and not ${inList(sql`= any(${ex}::int[])`)}` : sql``}
      ${recent ? sql`and not exists (select 1 from tg_messages m where m.account_id = f.account_id and m.user_id = f.user_id and m.campaign_id is not null and m.date > now() - ${recent + " hours"}::interval)` : sql``}`;
  }
  async function preview(acc, audience) {
    const [r] = await sql`select count(*)::int as n from tg_fans f where ${where(Number(acc), audience)}`;
    return { count: r.n };
  }

  // ---------- Campagnes ----------
  async function create(b, by) {
    const acc = Number(b.acc);
    const [a] = await sql`select id, bot_token_enc, bc_enabled, bc_can_reply from tg_accounts where id = ${acc} and session_enc is not null`;
    if (!a) throw new Error("Modèle introuvable");
    const text = String(b.text || "").trim().slice(0, 4096);
    const vaultId = Number(b.vault) || null;
    const stars = Math.round(Number(b.stars) || 0);
    if (!text && !vaultId) throw new Error("Écris un message ou choisis un média");
    if (stars) {
      if (!vaultId) throw new Error("Un PPV a besoin d’un média du coffre");
      if (stars < 1 || stars > 10000) throw new Error("Prix entre 1 et 10 000 étoiles");
      if (!a.bot_token_enc || !a.bc_enabled || !a.bc_can_reply) throw new Error("Le bot PPV de cette modèle n’est pas prêt (Gestion → Comptes → Bot PPV).");
    }
    if (vaultId) {
      const [v] = await sql`select kind from vault_items where id = ${vaultId} and account_id = ${acc}`;
      if (!v) throw new Error("Média introuvable dans le coffre de cette modèle");
      if (stars && v.kind === "audio") throw new Error("Un audio ne peut pas partir en PPV");
    }
    await rules.checkText(text);
    const speed = SPEEDS[b.speed] ? b.speed : "prudent";
    const at = b.at ? new Date(b.at) : null;
    if (at && (isNaN(at) || at.getTime() < Date.now() - 60_000)) throw new Error("La date d’envoi est passée");
    const del = [6, 12, 24, 48, 72].includes(Number(b.deleteAfter)) ? Number(b.deleteAfter) : null;
    const audience = {
      base: String(b.audience?.base || "all"),
      active: Number(b.audience?.active) || 0,
      silent: Number(b.audience?.silent) || 0,
      exclude: Array.isArray(b.audience?.exclude) ? b.audience.exclude.map(Number).filter((n) => n > 0) : [],
      recent: Number(b.audience?.recent) || 0,
      busy: b.audience?.busy !== false,
    };
    const { count } = await preview(acc, audience);
    if (!count) throw new Error("Aucun fan ne correspond à ces destinataires");
    const name = String(b.name || "").trim().slice(0, 80) || `Envoi du ${new Date().toLocaleDateString("fr-FR")}`;
    const [c] = await sql`insert into campaigns (account_id, name, text, vault_id, stars, audience, speed, delete_after, status, scheduled_at, total, created_by, created_by_name)
      values (${acc}, ${name}, ${text || null}, ${vaultId}, ${stars || null}, ${sql.json(audience)}, ${speed}, ${del}, ${at && at > new Date() ? "scheduled" : "starting"},
              ${at}, ${count}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
    tick().catch(() => {});
    return { ok: true, id: c.id, count };
  }

  async function control(id, action) {
    const [c] = await sql`select status from campaigns where id = ${Number(id)}`;
    if (!c) throw new Error("Campagne introuvable");
    if (action === "pause" && ["running", "starting"].includes(c.status)) await sql`update campaigns set status = 'paused' where id = ${Number(id)}`;
    else if (action === "resume" && c.status === "paused") await sql`update campaigns set status = 'running', error = null, next_at = now() where id = ${Number(id)}`;
    else if (action === "cancel" && !["done", "cancelled"].includes(c.status)) {
      await sql`update campaigns set status = 'cancelled', finished_at = now() where id = ${Number(id)}`;
      await sql`update campaign_targets set status = 'cancelled' where campaign_id = ${Number(id)} and status = 'pending'`;
    } else throw new Error("Impossible dans l’état actuel de la campagne");
    return { ok: true };
  }

  async function listAll(models) {
    const only = !models ? sql`` : models.length ? sql`and c.account_id = any(${models}::int[])` : sql`and false`;
    return sql`select c.id, c.account_id, a.name as model, c.name, c.text, c.vault_id, v.kind as vault_kind, v.has_thumb, c.stars, c.audience, c.speed, c.delete_after,
        c.status, c.scheduled_at, c.next_at, c.error, c.total, c.sent, c.failed, c.skipped, c.created_by_name, c.created_at, c.started_at, c.finished_at,
        (select count(*)::int from tg_ppv p where p.campaign_id = c.id and p.paid_at is not null) as sales,
        (select coalesce(sum(stars), 0)::int from tg_ppv p where p.campaign_id = c.id and p.paid_at is not null) as revenue,
        (select count(*)::int from campaign_targets t where t.campaign_id = c.id and t.status = 'sent' and exists (
          select 1 from tg_messages m where m.account_id = c.account_id and m.user_id = t.user_id and not m.out and m.date > t.sent_at)) as replies
      from campaigns c join tg_accounts a on a.id = c.account_id left join vault_items v on v.id = c.vault_id
      where true ${only} order by c.created_at desc limit 200`;
  }
  async function targets(id) {
    return sql`select t.user_id, t.status, t.error, t.sent_at,
        coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username, 'Fan') as fan
      from campaign_targets t join campaigns c on c.id = t.campaign_id
      left join tg_fans f on f.account_id = c.account_id and f.user_id = t.user_id
      where t.campaign_id = ${Number(id)} order by t.sent_at desc nulls last limit 300`;
  }

  // ---------- Le moteur : une campagne active par modèle, un fan à la fois ----------
  let ticking = false;
  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      // Les campagnes programmées dont l'heure est venue démarrent.
      await sql`update campaigns set status = 'starting' where status = 'scheduled' and scheduled_at <= now()`;
      for (const c of await sql`select * from campaigns where status = 'starting' order by created_at`) {
        const rows = await sql`select f.user_id from tg_fans f where ${where(c.account_id, c.audience)} order by f.spent_stars desc, f.last_at desc`;
        await sql.begin(async (tx) => {
          for (let i = 0; i < rows.length; i += 500) {
            const part = rows.slice(i, i + 500).map((r) => ({ campaign_id: c.id, user_id: r.user_id }));
            await tx`insert into campaign_targets ${tx(part)} on conflict do nothing`;
          }
          await tx`update campaigns set status = ${rows.length ? "running" : "done"}, total = ${rows.length}, started_at = now(), next_at = now(),
            finished_at = ${rows.length ? null : new Date()} where id = ${c.id}`;
        });
      }
      // Une campagne en cours par compte, la plus ancienne d'abord.
      const due = await sql`select distinct on (account_id) * from campaigns where status = 'running' order by account_id, created_at`;
      for (const c of due) {
        if (c.next_at && new Date(c.next_at) > new Date()) continue;
        if (!live.get(c.account_id)?.connected) {
          if (c.error !== "Compte de la modèle déconnecté : l’envoi reprendra tout seul.") await sql`update campaigns set error = 'Compte de la modèle déconnecté : l’envoi reprendra tout seul.' where id = ${c.id}`;
          continue;
        }
        await step(c);
      }
      await cleanup();
    } finally {
      ticking = false;
    }
  }

  async function step(c) {
    const [t] = await sql`select user_id from campaign_targets where campaign_id = ${c.id} and status = 'pending' order by ctid limit 1`;
    if (!t) {
      await sql`update campaigns set status = 'done', finished_at = now(), error = null where id = ${c.id}`;
      return;
    }
    const [lo, hi] = SPEEDS[c.speed] || SPEEDS.prudent;
    const wait = (lo + Math.random() * (hi - lo)) * 1000;
    // Ne pas couper une conversation en cours : le fan a écrit il y a moins de 30 min et attend une réponse.
    if (c.audience?.busy !== false) {
      const [f] = await sql`select 1 from tg_fans where account_id = ${c.account_id} and user_id = ${t.user_id} and not last_out and last_at > now() - interval '30 minutes'`;
      if (f) {
        await sql`update campaign_targets set status = 'skipped', error = 'Conversation en cours' where campaign_id = ${c.id} and user_id = ${t.user_id}`;
        await sql`update campaigns set skipped = skipped + 1 where id = ${c.id}`;
        return;
      }
    }
    const by = { id: c.created_by, name: c.created_by_name, campaign: c.id };
    try {
      let r;
      if (c.vault_id) r = await chat.sendVault(c.account_id, t.user_id, c.vault_id, { stars: c.stars || 0, caption: c.text || "" }, by, { mass: true });
      else r = await chat.sendText(c.account_id, t.user_id, c.text, by, { mass: true });
      await sql`update campaign_targets set status = 'sent', msg_id = ${r.msgId ?? null}, sent_at = now(),
        delete_at = ${c.delete_after ? sql`now() + ${c.delete_after + " hours"}::interval` : null} where campaign_id = ${c.id} and user_id = ${t.user_id}`;
      await sql`update campaigns set sent = sent + 1, error = null, next_at = ${new Date(Date.now() + wait)} where id = ${c.id}`;
    } catch (e) {
      const msg = String(e?.errorMessage || e?.message || e);
      const flood = msg.match(/FLOOD_WAIT_(\d+)|A wait of (\d+) seconds/);
      if (flood) {
        const s = Number(flood[1] || flood[2]);
        await sql`update campaigns set next_at = ${new Date(Date.now() + (s + 5) * 1000)}, error = ${`Telegram demande d’attendre ${s} s : l’envoi reprend tout seul.`} where id = ${c.id}`;
        return;
      }
      if (/PEER_FLOOD/.test(msg)) {
        await sql`update campaigns set status = 'paused', error = 'Telegram limite ce compte (PEER_FLOOD) : campagne mise en pause. Attends quelques heures avant de reprendre.' where id = ${c.id}`;
        return;
      }
      if (/Mot interdit/.test(msg)) {
        await sql`update campaigns set status = 'paused', error = ${msg} where id = ${c.id}`;
        return;
      }
      await sql`update campaign_targets set status = 'failed', error = ${(human ? human(e) : msg).slice(0, 200)} where campaign_id = ${c.id} and user_id = ${t.user_id}`;
      await sql`update campaigns set failed = failed + 1, next_at = ${new Date(Date.now() + wait / 2)} where id = ${c.id}`;
    }
  }

  // Suppression automatique des messages d'une campagne après N heures.
  async function cleanup() {
    const rows = await sql`select t.campaign_id, t.user_id, t.msg_id, c.account_id from campaign_targets t join campaigns c on c.id = t.campaign_id
      where t.delete_at is not null and t.delete_at < now() and not t.deleted and t.msg_id is not null limit 20`;
    for (const r of rows) {
      if (!live.get(r.account_id)?.connected) continue;
      try { await chat.remove(r.account_id, r.user_id, r.msg_id); } catch {}
      await sql`update campaign_targets set deleted = true where campaign_id = ${r.campaign_id} and user_id = ${r.user_id}`;
    }
  }

  // ---------- Listes ----------
  async function fanLists(acc, uid) {
    return sql`select l.id, l.name, l.color, exists (select 1 from fan_list_members m where m.list_id = l.id and m.account_id = ${acc} and m.user_id = ${uid}) as on
      from fan_lists l where l.auto_min is null and (l.account_id is null or l.account_id = ${acc}) order by l.id`;
  }
  async function toggleList(acc, uid, listId, on, by) {
    const [l] = await sql`select 1 from fan_lists where id = ${Number(listId)}`;
    if (!l) throw new Error("Liste introuvable");
    if (on) await sql`insert into fan_list_members (list_id, account_id, user_id) values (${Number(listId)}, ${acc}, ${uid}) on conflict do nothing`;
    else await sql`delete from fan_list_members where list_id = ${Number(listId)} and account_id = ${acc} and user_id = ${uid}`;
    return { ok: true };
  }

  return { SCHEMA, preview, create, control, listAll, targets, tick, fanLists, toggleList };
};
