// Tracking (étape 7) : d'où viennent les abonnés et ce qu'ils rapportent. Relevé sur le Tracking de Moby le 08/12/2026.
// Pas de bot à créer : tout passe par le compte Telegram de la modèle, administrateur (ou propriétaire) de ses canaux.
//  - Canaux suivis : nombre d'abonnés, demandes en attente, journal des admins (arrivées par lien, départs) toutes les 3 min.
//  - Liens « canal » : liens d'invitation Telegram, un par campagne. Ceux qui existent déjà (créés par Moby ou à la main)
//    sont repris tels quels ; Mello ne révoque jamais un lien qu'il n'a pas créé.
//  - Liens « DM » : une page de Mello compte le clic et ouvre la conversation de la modèle avec un message déjà écrit ;
//    le fan qui envoie ce message exact est rattaché au lien.
//  - Un fan qui écrit à la modèle après être entré dans un canal par un lien est rattaché à ce lien : ses achats comptent pour lui.
"use strict";
const crypto = require("node:crypto");
const bigInt = require("big-integer");
const { Api } = require("telegram");

const SCHEMA = `
create table if not exists trk_channels (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  channel_id text not null,
  access_hash text not null,
  title text,
  username text,
  about text,
  members int not null default 0,
  pending int not null default 0,
  creator boolean not null default false,
  rights jsonb,
  auto_min int,
  log_min_id bigint not null default 0,
  error text,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, channel_id)
);
create table if not exists trk_links (
  id serial primary key,
  kind text not null,
  account_id int not null references tg_accounts(id) on delete cascade,
  channel_ref int references trk_channels(id) on delete cascade,
  name text not null,
  source text,
  source_color text,
  publisher text,
  url text,
  code text unique,
  message text,
  request_needed boolean not null default false,
  expire_at timestamptz,
  usage_limit int,
  usage int not null default 0,
  requested int not null default 0,
  admin_id text,
  ours boolean not null default true,
  revoked boolean not null default false,
  paused boolean not null default false,
  deleted boolean not null default false,
  created_by_name text,
  created_at timestamptz not null default now()
);
create unique index if not exists trk_links_url on trk_links(channel_ref, url) where url is not null;
create table if not exists trk_people (
  account_id int not null,
  user_id text not null,
  access_hash text,
  first_name text,
  last_name text,
  username text,
  primary key (account_id, user_id)
);
create table if not exists trk_events (
  id bigserial primary key,
  channel_ref int not null references trk_channels(id) on delete cascade,
  user_id text not null,
  link_id int references trk_links(id) on delete set null,
  kind text not null,
  at timestamptz not null,
  log_id bigint
);
create unique index if not exists trk_events_one on trk_events(channel_ref, user_id, kind, at);
create index if not exists trk_events_at on trk_events(channel_ref, at desc);
create table if not exists trk_requests (
  channel_ref int not null references trk_channels(id) on delete cascade,
  user_id text not null,
  link_id int references trk_links(id) on delete set null,
  requested_at timestamptz not null,
  status text not null default 'pending',
  decided_at timestamptz,
  decided_by text,
  primary key (channel_ref, user_id, requested_at)
);
create table if not exists trk_clicks (
  id bigserial primary key,
  link_id int not null references trk_links(id) on delete cascade,
  visitor text,
  at timestamptz not null default now()
);
create index if not exists trk_clicks_link on trk_clicks(link_id, at desc);
alter table tg_fans add column if not exists src_link_id int;
alter table tg_fans add column if not exists src_at timestamptz;
`;

const SOURCES = { tiktok: ["TikTok", "#f43f5e"], threads: ["Threads", "#111111"], twitter: ["Twitter", "#3b82f6"], instagram: ["Instagram", "#a855f7"], telegram: ["Telegram", "#8b5cf6"] };
const norm = (s) => String(s || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const str = (v) => (v == null ? null : String(v));
const nameOf = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(" ") || (u?.username ? "@" + u.username : null);

module.exports = function tracking({ sql, chat }) {
  const lastFill = new Map(); // canal -> dernier passage sur l'historique des liens (toutes les 30 min)
  const inputChannel = (c) => new Api.InputChannel({ channelId: bigInt(c.channel_id), accessHash: bigInt(c.access_hash) });
  const peerChannel = (c) => new Api.InputPeerChannel({ channelId: bigInt(c.channel_id), accessHash: bigInt(c.access_hash) });

  async function channelOf(id, models) {
    const [c] = await sql`select * from trk_channels where id = ${Number(id)}`;
    if (!c || (models && !models.includes(c.account_id))) throw new Error("Canal introuvable");
    return c;
  }
  async function linkOf(id, models) {
    const [l] = await sql`select * from trk_links where id = ${Number(id)} and not deleted`;
    if (!l || (models && !models.includes(l.account_id))) throw new Error("Lien introuvable");
    return l;
  }
  async function people(acc, users) {
    for (const u of users || []) {
      if (!(u instanceof Api.User)) continue;
      await sql`insert into trk_people (account_id, user_id, access_hash, first_name, last_name, username)
        values (${acc}, ${String(u.id)}, ${str(u.accessHash)}, ${u.firstName || null}, ${u.lastName || null}, ${u.username || null})
        on conflict (account_id, user_id) do update set access_hash = coalesce(excluded.access_hash, trk_people.access_hash),
          first_name = excluded.first_name, last_name = excluded.last_name, username = excluded.username`;
    }
  }

  // ---------- Canaux que la modèle peut suivre (ceux qu'elle administre avec le droit d'inviter) ----------
  async function candidates(acc) {
    const client = chat.clientOf(acc);
    const followed = new Set((await sql`select channel_id from trk_channels where account_id = ${acc}`).map((r) => r.channel_id));
    const out = [];
    for await (const d of client.iterDialogs({})) {
      const e = d.entity;
      if (!(e instanceof Api.Channel) || !e.broadcast) continue;
      if (!e.creator && !e.adminRights?.inviteUsers) continue;
      out.push({ id: String(e.id), title: e.title, username: e.username || null, members: e.participantsCount ?? null, creator: !!e.creator, followed: followed.has(String(e.id)) });
    }
    return { channels: out };
  }

  async function follow(acc, channelId) {
    const client = chat.clientOf(acc);
    let ent = null;
    for await (const d of client.iterDialogs({})) {
      if (d.entity instanceof Api.Channel && String(d.entity.id) === String(channelId)) { ent = d.entity; break; }
    }
    if (!ent) throw new Error("Canal introuvable dans les conversations de la modèle");
    if (!ent.creator && !ent.adminRights?.inviteUsers) throw new Error("La modèle doit être administratrice du canal, avec le droit d’inviter");
    const [c] = await sql`insert into trk_channels (account_id, channel_id, access_hash, title, username, creator)
      values (${acc}, ${String(ent.id)}, ${String(ent.accessHash)}, ${ent.title}, ${ent.username || null}, ${!!ent.creator})
      on conflict (account_id, channel_id) do update set access_hash = excluded.access_hash, title = excluded.title, username = excluded.username
      returning *`;
    syncChannel(c, { backfill: true }).catch((e) => console.error("tracking suivi", c.id, e?.message));
    return { ok: true, id: c.id };
  }
  async function unfollow(id, models) {
    const c = await channelOf(id, models);
    await sql`delete from trk_channels where id = ${c.id}`;
    return { ok: true };
  }
  async function setAuto(id, min, models) {
    const c = await channelOf(id, models);
    const v = min === null || min === "" || min === undefined ? null : Math.min(10080, Math.max(0, Math.round(Number(min))));
    await sql`update trk_channels set auto_min = ${Number.isFinite(v) ? v : null} where id = ${c.id}`;
    return { ok: true };
  }
  async function rename(id, title, models) {
    const c = await channelOf(id, models);
    await sql`update trk_channels set title = ${String(title || "").trim().slice(0, 120) || c.title} where id = ${c.id}`;
    return { ok: true };
  }

  // ---------- Synchro d'un canal ----------
  async function syncChannel(c, { backfill = false } = {}) {
    const client = chat.clientOf(c.account_id);
    const ch = inputChannel(c), peer = peerChannel(c);
    try {
      const full = await client.invoke(new Api.channels.GetFullChannel({ channel: ch }));
      const fc = full.fullChat;
      const ent = full.chats?.find((x) => String(x.id) === c.channel_id);
      const r = ent?.adminRights;
      const rights = ent?.creator ? { creator: true } : r ? Object.fromEntries(["changeInfo", "postMessages", "editMessages", "deleteMessages", "banUsers", "inviteUsers", "pinMessages", "addAdmins", "anonymous", "manageCall"].map((k) => [k, !!r[k]])) : null;
      await sql`update trk_channels set members = ${fc.participantsCount ?? 0}, pending = ${fc.requestsPending ?? 0}, about = ${fc.about || null},
        title = coalesce(${ent?.title || null}, title), rights = ${rights ? sql.json(rights) : null}, error = null where id = ${c.id}`;

      // 1. Les liens d'invitation de tous les admins : compteurs, et reprise de ceux que Mello ne connaît pas.
      const admins = await client.invoke(new Api.messages.GetAdminsWithInvites({ peer }));
      await people(c.account_id, admins.users);
      for (const a of admins.admins || []) {
        if (!a.invitesCount) continue;
        let offsetLink, offsetDate;
        for (let page = 0; page < 5; page++) try {
          const res = await client.invoke(new Api.messages.GetExportedChatInvites({ peer, adminId: await adminInput(client, c, a.adminId, admins.users), limit: 100, offsetLink, offsetDate }));
          await people(c.account_id, res.users);
          for (const inv of res.invites || []) {
            if (!(inv instanceof Api.ChatInviteExported)) continue;
            if (inv.permanent && !inv.title) continue; // le lien principal du canal n'est pas une campagne
            const url = inv.link;
            const [ex] = await sql`select id from trk_links where channel_ref = ${c.id} and url = ${url}`;
            const vals = { usage: inv.usage || 0, requested: inv.requested || 0, revoked: !!inv.revoked };
            if (ex) {
              await sql`update trk_links set usage = ${vals.usage}, requested = ${vals.requested}, revoked = ${vals.revoked},
                expire_at = ${inv.expireDate ? new Date(inv.expireDate * 1000) : null}, usage_limit = ${inv.usageLimit || null} where id = ${ex.id}`;
            } else {
              await sql`insert into trk_links (kind, account_id, channel_ref, name, url, request_needed, expire_at, usage_limit, usage, requested, admin_id, ours, revoked, created_at, created_by_name)
                values ('channel', ${c.account_id}, ${c.id}, ${inv.title || "Sans nom"}, ${url}, ${!!inv.requestNeeded},
                  ${inv.expireDate ? new Date(inv.expireDate * 1000) : null}, ${inv.usageLimit || null}, ${vals.usage}, ${vals.requested},
                  ${String(inv.adminId)}, false, ${vals.revoked}, ${new Date(inv.date * 1000)}, 'repris de Telegram')
                on conflict do nothing`;
            }
          }
          const last = res.invites?.[res.invites.length - 1];
          if (!last || (res.invites?.length || 0) < 100) break;
          offsetLink = last.link; offsetDate = last.date;
        } catch (e) {
          console.error("tracking liens d'un admin", c.id, e?.errorMessage || e?.message);
          break;
        }
      }
      const links = await sql`select * from trk_links where channel_ref = ${c.id} and kind = 'channel' and not deleted`;
      const byUrl = new Map(links.map((l) => [l.url, l]));

      // 2. Le journal des admins (48 h) : arrivées par lien, arrivées sur demande, départs.
      let minId = bigInt(String(c.log_min_id || 0)), top = minId;
      for (let page = 0; page < 10; page++) {
        const log = await client.invoke(new Api.channels.GetAdminLog({ channel: ch, q: "", minId, maxId: bigInt(0), limit: 100,
          eventsFilter: new Api.ChannelAdminLogEventsFilter({ join: true, leave: true, invite: true }) }));
        await people(c.account_id, log.users);
        const evs = log.events || [];
        for (const ev of evs) {
          const id = bigInt(String(ev.id));
          if (id.greater(top)) top = id;
          const a = ev.action, at = new Date(ev.date * 1000), uid = String(ev.userId);
          let kind = null, link = null;
          if (a instanceof Api.ChannelAdminLogEventActionParticipantJoinByInvite) { kind = "join"; link = byUrl.get(a.invite?.link); }
          else if (a instanceof Api.ChannelAdminLogEventActionParticipantJoinByRequest) { kind = "join"; link = byUrl.get(a.invite?.link); await sql`update trk_requests set status = 'approved', decided_at = coalesce(decided_at, ${at}) where channel_ref = ${c.id} and user_id = ${uid} and status = 'pending'`; }
          else if (a instanceof Api.ChannelAdminLogEventActionParticipantJoin) kind = "join";
          else if (a instanceof Api.ChannelAdminLogEventActionParticipantInvite) kind = "join";
          else if (a instanceof Api.ChannelAdminLogEventActionParticipantLeave) kind = "leave";
          if (!kind) continue;
          await sql`insert into trk_events (channel_ref, user_id, link_id, kind, at, log_id) values (${c.id}, ${uid}, ${link?.id ?? null}, ${kind}, ${at}, ${String(ev.id)})
            on conflict (channel_ref, user_id, kind, at) do update set link_id = coalesce(trk_events.link_id, excluded.link_id)`;
        }
        if (evs.length < 100) break;
        minId = top;
      }
      if (top.greater(bigInt(String(c.log_min_id || 0)))) await sql`update trk_channels set log_min_id = ${top.toString()} where id = ${c.id}`;

      // 3. Historique d'un lien (au premier suivi ou à la reprise) : qui est entré par lui, au-delà des 48 h du journal.
      if (backfill || Date.now() - (lastFill.get(c.id) || 0) > 30 * 60_000) {
        lastFill.set(c.id, Date.now());
        for (const l of links) {
          const [{ n }] = await sql`select count(*)::int as n from trk_events where link_id = ${l.id}`;
          if (n >= Math.min(l.usage, 1000)) continue;
          await importers(client, c, l, false, Math.min(l.usage, 1000) - n).catch((e) => console.error("tracking historique", l.id, e?.errorMessage || e?.message));
        }
      }
      // 4. Demandes en attente, lien par lien.
      const stillPending = new Set();
      for (const l of links) {
        if (!l.requested) continue;
        try { for (const u of await importers(client, c, l, true, 300)) stillPending.add(u); }
        catch (e) { for (const r of await sql`select user_id from trk_requests where link_id = ${l.id} and status = 'pending'`) stillPending.add(r.user_id); }
      }
      const pend = await sql`select user_id from trk_requests where channel_ref = ${c.id} and status = 'pending'`;
      for (const p of pend) if (!stillPending.has(p.user_id)) {
        await sql`update trk_requests set status = case when exists (select 1 from trk_events e where e.channel_ref = ${c.id} and e.user_id = ${p.user_id} and e.kind = 'join') then 'approved' else 'gone' end,
          decided_at = coalesce(decided_at, now()) where channel_ref = ${c.id} and user_id = ${p.user_id} and status = 'pending'`;
      }
      // 5. Acceptation automatique, si elle est réglée pour ce canal.
      if (c.auto_min !== null && c.auto_min !== undefined) {
        const due = await sql`select r.user_id, p.access_hash from trk_requests r left join trk_people p on p.account_id = ${c.account_id} and p.user_id = r.user_id
          where r.channel_ref = ${c.id} and r.status = 'pending' and r.requested_at < now() - make_interval(mins => ${c.auto_min}) limit 50`;
        for (const r of due) await decide(c, r.user_id, true, "auto").catch(() => {});
      }
      await sql`update trk_channels set synced_at = now() where id = ${c.id}`;
      await linkFans();
    } catch (e) {
      await sql`update trk_channels set error = ${String(e?.errorMessage || e?.message || e).slice(0, 200)} where id = ${c.id}`;
      throw e;
    }
  }

  async function adminInput(client, c, adminId, users) {
    const u = users?.find((x) => String(x.id) === String(adminId));
    if (u?.self) return new Api.InputUserSelf();
    if (u) return new Api.InputUser({ userId: u.id, accessHash: u.accessHash });
    return client.getInputEntity(adminId);
  }

  // Les personnes entrées (ou en attente) par un lien. Renvoie les identifiants vus.
  async function importers(client, c, l, requested, max) {
    const seen = [];
    if (max <= 0) return seen;
    let offsetDate = 0, offsetUser = new Api.InputUserEmpty();
    for (let page = 0; page < 10 && seen.length < max; page++) {
      const res = await client.invoke(new Api.messages.GetChatInviteImporters({ peer: peerChannel(c), link: l.url, requested, offsetDate, offsetUser, limit: 100 }));
      await people(c.account_id, res.users);
      const list = res.importers || [];
      let fresh = 0;
      for (const im of list) {
        const uid = String(im.userId), at = new Date(im.date * 1000);
        seen.push(uid);
        if (requested) {
          const r = await sql`insert into trk_requests (channel_ref, user_id, link_id, requested_at) values (${c.id}, ${uid}, ${l.id}, ${at}) on conflict do nothing returning 1`;
          fresh += r.length;
        } else {
          const r = await sql`insert into trk_events (channel_ref, user_id, link_id, kind, at) values (${c.id}, ${uid}, ${l.id}, 'join', ${at})
            on conflict (channel_ref, user_id, kind, at) do update set link_id = coalesce(trk_events.link_id, excluded.link_id) returning (xmax = 0) as ins`;
          fresh += r[0]?.ins ? 1 : 0;
        }
      }
      if (list.length < 100 || (!requested && !fresh)) break;
      const last = list[list.length - 1];
      const u = res.users.find((x) => String(x.id) === String(last.userId));
      offsetDate = last.date;
      offsetUser = u ? new Api.InputUser({ userId: u.id, accessHash: u.accessHash }) : new Api.InputUserEmpty();
    }
    return seen;
  }

  async function decide(c, uid, approved, by) {
    const client = chat.clientOf(c.account_id);
    const [p] = await sql`select access_hash from trk_people where account_id = ${c.account_id} and user_id = ${uid}`;
    const user = p?.access_hash ? new Api.InputUser({ userId: bigInt(uid), accessHash: bigInt(p.access_hash) }) : await client.getInputEntity(uid);
    await client.invoke(new Api.messages.HideChatJoinRequest({ peer: peerChannel(c), userId: user, approved }));
    await sql`update trk_requests set status = ${approved ? "approved" : "declined"}, decided_at = now(), decided_by = ${by || null}
      where channel_ref = ${c.id} and user_id = ${uid} and status = 'pending'`;
    if (approved) {
      const [r] = await sql`select link_id from trk_requests where channel_ref = ${c.id} and user_id = ${uid} order by requested_at desc limit 1`;
      await sql`insert into trk_events (channel_ref, user_id, link_id, kind, at) values (${c.id}, ${uid}, ${r?.link_id ?? null}, 'join', now()) on conflict do nothing`;
    }
  }
  async function decideReq(id, uid, approved, models, by) {
    const c = await channelOf(id, models);
    await decide(c, String(uid), !!approved, by?.name);
    return { ok: true };
  }

  // Un fan qui écrit à la modèle après être entré dans un de ses canaux par un lien : rattaché au premier lien qui l'a amené.
  async function linkFans() {
    const [s] = await sql`select value from settings where key = 'trk_settings'`;
    if (s?.value?.linkFans === false) return; // Réglages → « Relier les fans au CRM » coupé
    await sql`update tg_fans f set src_link_id = x.link_id, src_at = x.at from (
        select distinct on (c.account_id, e.user_id) c.account_id, e.user_id, e.link_id, e.at
        from trk_events e join trk_channels c on c.id = e.channel_ref
        where e.kind = 'join' and e.link_id is not null order by c.account_id, e.user_id, e.at) x
      where f.account_id = x.account_id and f.user_id = x.user_id and f.src_link_id is null`;
  }

  // ---------- Liens ----------
  async function createChannelLink(b, models, by) {
    const c = await channelOf(b.channel, models);
    const name = String(b.name || "").trim().slice(0, 32);
    if (!name) throw new Error("Donne un nom à la campagne");
    const client = chat.clientOf(c.account_id);
    const reqNeeded = b.request !== false;
    const expire = Number(b.expire_days) > 0 ? Math.floor(Date.now() / 1000) + Math.round(Number(b.expire_days) * 86400) : undefined;
    const limit = !reqNeeded && Number(b.limit) > 0 ? Math.min(99999, Math.round(Number(b.limit))) : undefined;
    const inv = await client.invoke(new Api.messages.ExportChatInvite({ peer: peerChannel(c), title: name, requestNeeded: reqNeeded, expireDate: expire, usageLimit: limit }));
    const src = SOURCES[b.source] || (b.source ? [String(b.source).slice(0, 30), String(b.color || "#8b5cf6").slice(0, 9)] : [null, null]);
    const [l] = await sql`insert into trk_links (kind, account_id, channel_ref, name, source, source_color, publisher, url, request_needed, expire_at, usage_limit, ours, created_by_name)
      values ('channel', ${c.account_id}, ${c.id}, ${name}, ${src[0]}, ${src[1]}, ${String(b.publisher || "").trim().slice(0, 60) || null}, ${inv.link}, ${reqNeeded},
        ${expire ? new Date(expire * 1000) : null}, ${limit || null}, true, ${by?.name ?? null}) returning id, url`;
    return { ok: true, id: l.id, url: l.url };
  }
  async function createDmLink(b, models, by) {
    const acc = Number(b.acc);
    if (models && !models.includes(acc)) throw new Error("Cette modèle ne t’est pas attribuée");
    const [a] = await sql`select id, username, phone from tg_accounts where id = ${acc}`;
    if (!a) throw new Error("Modèle introuvable");
    if (!a.username && !a.phone) throw new Error("Ce compte n’a ni @ ni numéro : impossible d’ouvrir sa conversation par un lien");
    const name = String(b.name || "").trim().slice(0, 60);
    const message = String(b.message || "").trim().slice(0, 180);
    if (!name) throw new Error("Donne un nom à la campagne");
    if (!message) throw new Error("Écris le message que le fan enverra");
    const [dup] = await sql`select name from trk_links where kind = 'dm' and account_id = ${acc} and not deleted and lower(message) = ${norm(message)}`;
    if (dup) throw new Error(`Ce message sert déjà au lien « ${dup.name} » : il en faut un différent par lien`);
    const code = crypto.randomBytes(8).toString("base64url").replace(/[-_]/g, "").slice(0, 10).toLowerCase();
    const src = SOURCES[b.source] || (b.source ? [String(b.source).slice(0, 30), String(b.color || "#8b5cf6").slice(0, 9)] : [null, null]);
    const [l] = await sql`insert into trk_links (kind, account_id, name, source, source_color, code, message, ours, created_by_name)
      values ('dm', ${acc}, ${name}, ${src[0]}, ${src[1]}, ${code}, ${message}, true, ${by?.name ?? null}) returning id, code`;
    return { ok: true, id: l.id, code: l.code };
  }
  async function editLink(id, b, models) {
    const l = await linkOf(id, models);
    if (b.name !== undefined) await sql`update trk_links set name = ${String(b.name).trim().slice(0, 60) || l.name} where id = ${l.id}`;
    if (b.paused !== undefined) await sql`update trk_links set paused = ${!!b.paused} where id = ${l.id}`;
    return { ok: true };
  }
  // Supprimer : un lien créé par Mello est aussi révoqué sur Telegram ; un lien repris (Moby, à la main) est seulement retiré de Mello.
  async function removeLink(id, models) {
    const l = await linkOf(id, models);
    if (l.kind === "channel" && l.ours && !l.revoked) {
      const [c] = await sql`select * from trk_channels where id = ${l.channel_ref}`;
      if (c) await chat.clientOf(c.account_id).invoke(new Api.messages.EditExportedChatInvite({ peer: peerChannel(c), link: l.url, revoked: true })).catch(() => {});
    }
    await sql`update trk_links set deleted = true where id = ${l.id}`;
    return { ok: true };
  }

  // La page publique d'un lien DM : où envoyer le visiteur.
  async function dmTarget(code, visitor) {
    const [l] = await sql`select l.id, l.message, l.paused, a.username, a.phone from trk_links l join tg_accounts a on a.id = l.account_id
      where l.code = ${String(code).toLowerCase()} and l.kind = 'dm' and not l.deleted`;
    if (!l) return null;
    if (!l.paused) await sql`insert into trk_clicks (link_id, visitor) values (${l.id}, ${visitor || null})`;
    const who = l.username || String(l.phone || "").replace(/^\+?/, "+");
    return `https://t.me/${who}?text=${encodeURIComponent(l.message)}`;
  }

  // Le premier message d'un fan qui est exactement celui d'un lien DM de la modèle.
  chat.hooks.msg.push(async (acc, uid, text) => {
    if (!text || text.length > 400) return;
    const [f] = await sql`select src_link_id from tg_fans where account_id = ${acc} and user_id = ${uid}`;
    if (!f || f.src_link_id) return;
    const t = norm(text);
    const links = await sql`select id, message from trk_links where kind = 'dm' and account_id = ${acc} and not deleted and not paused`;
    const hit = links.find((l) => norm(l.message) === t);
    if (hit) await sql`update tg_fans set src_link_id = ${hit.id}, src_at = now() where account_id = ${acc} and user_id = ${uid} and src_link_id is null`;
  });

  // ---------- Toutes les 3 minutes ----------
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const rows = await sql`select * from trk_channels order by synced_at nulls first`;
      for (const c of rows) await syncChannel(c).catch((e) => console.error("tracking", c.id, e?.errorMessage || e?.message));
    } finally {
      busy = false;
    }
  }
  async function syncNow(id, models) {
    const c = await channelOf(id, models);
    await syncChannel(c, { backfill: true });
    return { ok: true };
  }
  async function syncAll(models) {
    const rows = await sql`select * from trk_channels ${models ? sql`where account_id = any(${models}::int[])` : sql``}`;
    const errors = [];
    for (const c of rows) await syncChannel(c).catch((e) => errors.push(`${c.title} : ${e?.errorMessage || e?.message}`));
    return { ok: true, errors };
  }

  return { SCHEMA, candidates, follow, unfollow, setAuto, rename, decideReq, createChannelLink, createDmLink, editLink, removeLink, dmTarget, tick, syncNow, syncAll, linkFans };
};
