// Conversations de Mello : les fans de chaque modèle, leurs messages, l'envoi (texte, médias, PPV en étoiles par le bot).
// Les messages vivent sur Telegram ; on en garde une copie pour la liste, les filtres et qui a envoyé quoi.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bigInt = require("big-integer");
const { Api } = require("telegram");
const { NewMessage, Raw } = require("telegram/events");

const DATA = process.env.DATA_DIR || "/data";
const MEDIA = path.join(DATA, "media");
const PPV = path.join(DATA, "ppv");
const TMP = path.join(DATA, "tmp");
for (const d of [MEDIA, PPV, TMP]) fs.mkdirSync(d, { recursive: true });

const SCHEMA = `
create table if not exists tg_fans (
  account_id int not null references tg_accounts(id) on delete cascade,
  user_id text not null,
  access_hash text,
  first_name text,
  last_name text,
  username text,
  phone text,
  premium boolean not null default false,
  last_at timestamptz,
  last_text text,
  last_out boolean not null default false,
  unread int not null default 0,
  read_out_max bigint not null default 0,
  waiting_since timestamptz,
  spent_stars int not null default 0,
  ppv_paid int not null default 0,
  notes text,
  assigned_to int,
  assigned_name text,
  created_at timestamptz not null default now(),
  primary key (account_id, user_id)
);
create index if not exists tg_fans_last on tg_fans(last_at desc);
create table if not exists tg_messages (
  account_id int not null references tg_accounts(id) on delete cascade,
  user_id text not null,
  msg_id bigint not null,
  out boolean not null,
  text text,
  kind text,
  stars int,
  date timestamptz not null,
  sent_by int,
  sent_by_name text,
  deleted boolean not null default false,
  primary key (account_id, user_id, msg_id)
);
create table if not exists tg_ppv (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  user_id text not null,
  msg_id bigint,
  stars int not null,
  kind text not null,
  file text,
  caption text,
  sent_by int,
  sent_by_name text,
  sent_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists tg_ppv_msg on tg_ppv(account_id, user_id, msg_id);
create index if not exists tg_ppv_paid on tg_ppv(paid_at) where paid_at is not null;
create index if not exists tg_ppv_sent on tg_ppv(sent_at);
create index if not exists tg_messages_by on tg_messages(date) where sent_by is not null;
-- Présence (étape 5) : chaque minute où un membre de l'équipe a Mello ouvert sur la messagerie ou envoie quelque chose.
-- Étape 6 : messages et PPV partis d'un envoi groupé.
alter table tg_messages add column if not exists campaign_id int;
alter table tg_ppv add column if not exists campaign_id int;
-- Actions du fil comme Moby : épingler en haut, archiver, marquer comme non lu, renommer le fan (pour l'équipe seulement).
alter table tg_fans add column if not exists pinned boolean not null default false;
alter table tg_fans add column if not exists archived boolean not null default false;
alter table tg_fans add column if not exists marked_unread boolean not null default false;
alter table tg_fans add column if not exists alias text;
alter table tg_fans add column if not exists sheet jsonb not null default '{}'::jsonb;
-- En ligne (Trier et filtrer de Moby) : Telegram dit jusqu'à quand le fan est en ligne, quand il le partage.
alter table tg_fans add column if not exists online_until timestamptz;
create table if not exists tg_presence (
  user_id int not null,
  name text,
  minute timestamptz not null,
  primary key (user_id, minute)
);
`;

// Paliers de dépense (en étoiles), comme les étiquettes de Moby : modifiables (Chatting → Listes), voir tiers.js.
const tiers = require("./tiers");

module.exports = function chat({ sql, live, botApi, open, human, rules, vault }) {
  // ---------- Lecture d'un message Telegram ----------
  function docKind(doc) {
    const at = doc?.attributes || [];
    if (at.some((a) => a instanceof Api.DocumentAttributeSticker)) return "sticker";
    if (at.some((a) => a instanceof Api.DocumentAttributeAnimated)) return "gif";
    const audio = at.find((a) => a instanceof Api.DocumentAttributeAudio);
    if (audio) return audio.voice ? "voice" : "audio";
    const video = at.find((a) => a instanceof Api.DocumentAttributeVideo);
    if (video) return video.roundMessage ? "round" : "video";
    if (String(doc?.mimeType || "").startsWith("image/")) return "photo";
    return "file";
  }
  function kindOf(m) {
    const md = m.media;
    if (!md) return { kind: null, stars: null };
    if (md instanceof Api.MessageMediaPhoto) return { kind: "photo", stars: null };
    if (md instanceof Api.MessageMediaDocument) return { kind: docKind(md.document), stars: null };
    if (md instanceof Api.MessageMediaPaidMedia) return { kind: "paid", stars: Number(md.starsAmount) };
    if (md instanceof Api.MessageMediaWebPage) return { kind: null, stars: null };
    if (md instanceof Api.MessageMediaGeo || md instanceof Api.MessageMediaGeoLive || md instanceof Api.MessageMediaVenue) return { kind: "geo", stars: null };
    if (md instanceof Api.MessageMediaContact) return { kind: "contact", stars: null };
    return { kind: "other", stars: null };
  }
  const LABEL = { photo: "📷 Photo", video: "🎬 Vidéo", round: "🎬 Vidéo ronde", voice: "🎤 Vocal", audio: "🎵 Audio", sticker: "Sticker", gif: "GIF", file: "📎 Fichier", paid: "⭐ PPV", geo: "📍 Position", contact: "👤 Contact", other: "Message" };
  const preview = (text, kind, stars) => (kind ? (kind === "paid" ? `⭐ PPV · ${stars} ⭐` : LABEL[kind]) + (text ? " · " + text : "") : text || "").slice(0, 200);

  function peerOf(f) {
    return new Api.InputPeerUser({ userId: bigInt(f.user_id), accessHash: bigInt(f.access_hash || "0") });
  }

  async function upsertFan(acc, uid, u) {
    await sql`insert into tg_fans (account_id, user_id, access_hash, first_name, last_name, username, phone, premium)
      values (${acc}, ${uid}, ${u?.accessHash != null ? String(u.accessHash) : null}, ${u?.firstName || null}, ${u?.lastName || null},
              ${u?.username || null}, ${u?.phone ? "+" + u.phone : null}, ${!!u?.premium})
      on conflict (account_id, user_id) do update set
        access_hash = coalesce(excluded.access_hash, tg_fans.access_hash),
        first_name = coalesce(excluded.first_name, tg_fans.first_name),
        last_name = coalesce(excluded.last_name, tg_fans.last_name),
        username = coalesce(excluded.username, tg_fans.username),
        phone = coalesce(excluded.phone, tg_fans.phone),
        premium = excluded.premium or tg_fans.premium`;
    if (u?.status) await setOnline(acc, uid, u.status);
  }
  async function setOnline(acc, uid, st) {
    const until = st instanceof Api.UserStatusOnline ? new Date(st.expires * 1000) : null;
    await sql`update tg_fans set online_until = ${until} where account_id = ${acc} and user_id = ${uid}`;
  }

  async function saveMsg(acc, uid, m, by) {
    const { kind, stars } = kindOf(m);
    const date = new Date(m.date * 1000);
    await sql`insert into tg_messages (account_id, user_id, msg_id, out, text, kind, stars, date, sent_by, sent_by_name, campaign_id)
      values (${acc}, ${uid}, ${m.id}, ${!!m.out}, ${m.message || null}, ${kind}, ${stars}, ${date}, ${by?.id ?? null}, ${by?.name ?? null}, ${by?.campaign ?? null})
      on conflict (account_id, user_id, msg_id) do update set
        text = excluded.text, kind = excluded.kind, stars = excluded.stars,
        sent_by = coalesce(tg_messages.sent_by, excluded.sent_by), sent_by_name = coalesce(tg_messages.sent_by_name, excluded.sent_by_name),
        campaign_id = coalesce(tg_messages.campaign_id, excluded.campaign_id)`;
    return { kind, stars, date };
  }

  // Accroches : d'autres modules (webhook des ventes, appels auto) écoutent les messages reçus et les PPV payés.
  const hooks = { msg: [], paid: [], service: [] };

  async function bumpFan(acc, uid, m, kind, stars, date) {
    const out = !!m.out;
    await sql`update tg_fans set last_at = greatest(coalesce(last_at, ${date}), ${date}),
      last_text = ${preview(m.message, kind, stars)}, last_out = ${out},
      unread = ${out ? 0 : sql`unread + 1`},
      waiting_since = ${out ? null : sql`coalesce(waiting_since, ${date})`}
      where account_id = ${acc} and user_id = ${uid} and (last_at is null or last_at <= ${date})`;
  }

  // ---------- Temps réel : chaque compte écoute ses conversations privées ----------
  function attach(acc, client) {
    client.addEventHandler(async (ev) => {
      try {
        const m = ev.message;
        if (!(m?.peerId instanceof Api.PeerUser)) return;
        const uid = String(m.peerId.userId);
        if (uid === "777000") return;
        let u = null;
        try { u = m.out ? await m.getChat() : await m.getSender(); } catch {}
        if (u && (u.bot || u.self)) return;
        await upsertFan(acc, uid, u);
        const { kind, stars, date } = await saveMsg(acc, uid, m);
        await bumpFan(acc, uid, m, kind, stars, date);
        if (!m.out) await rules.incoming(acc, uid, m.message).catch((e) => console.error("alerte", acc, e?.message));
        if (!m.out) for (const fn of hooks.msg) fn(acc, uid, m.message || "").catch((e) => console.error("accroche message", acc, e?.message));
      } catch (e) {
        console.error("message", acc, e?.message);
      }
    }, new NewMessage({}));

    client.addEventHandler(async (u) => {
      try {
        if (u instanceof Api.UpdateReadHistoryOutbox && u.peer instanceof Api.PeerUser) {
          await sql`update tg_fans set read_out_max = greatest(read_out_max, ${u.maxId}) where account_id = ${acc} and user_id = ${String(u.peer.userId)}`;
        } else if (u instanceof Api.UpdateReadHistoryInbox && u.peer instanceof Api.PeerUser) {
          await sql`update tg_fans set unread = ${u.stillUnreadCount || 0} where account_id = ${acc} and user_id = ${String(u.peer.userId)}`;
        } else if (u instanceof Api.UpdateNewMessage && u.message instanceof Api.MessageService && u.message.peerId instanceof Api.PeerUser && !u.message.out) {
          for (const fn of hooks.service) await fn(acc, String(u.message.peerId.userId), u.message).catch((e) => console.error("service", acc, e?.message));
        } else if (u instanceof Api.UpdateUserStatus) {
          await setOnline(acc, String(u.userId), u.status);
        } else if (u instanceof Api.UpdateDeleteMessages && u.messages?.length) {
          await sql`update tg_messages set deleted = true where account_id = ${acc} and msg_id = any(${u.messages.map(Number)}::bigint[])`;
        } else if (u instanceof Api.UpdateEditMessage && u.message?.peerId instanceof Api.PeerUser) {
          const uid = String(u.message.peerId.userId);
          const [f] = await sql`select 1 from tg_fans where account_id = ${acc} and user_id = ${uid}`;
          if (f) await saveMsg(acc, uid, u.message);
        }
      } catch {}
    }, new Raw({}));
  }

  // ---------- Synchro de la liste (au démarrage puis toutes les 20 min) : un passage sur les conversations ----------
  async function syncDialogs(acc, client) {
    let fans = 0, unread = 0;
    for await (const d of client.iterDialogs({})) {
      const e = d.entity;
      if (!d.isUser || !e || e.bot || e.self || e.deleted || String(e.id) === "777000") continue;
      fans++;
      if (!d.archived) unread += d.unreadCount || 0;
      const uid = String(e.id);
      await upsertFan(acc, uid, e);
      const m = d.message;
      if (m) {
        const { kind, stars } = kindOf(m);
        const date = new Date(m.date * 1000);
        await sql`update tg_fans set last_at = ${date}, last_text = ${preview(m.message, kind, stars)}, last_out = ${!!m.out},
          unread = ${d.unreadCount || 0}, read_out_max = greatest(read_out_max, ${d.dialog?.readOutboxMaxId || 0}),
          waiting_since = ${m.out ? null : sql`coalesce(waiting_since, ${date})`}
          where account_id = ${acc} and user_id = ${uid}`;
      }
    }
    return { fans, unread };
  }

  // ---------- Fil d'une conversation ----------
  async function fanOf(acc, uid) {
    const [f] = await sql`select * from tg_fans where account_id = ${acc} and user_id = ${uid}`;
    if (!f) throw new Error("Conversation introuvable");
    return f;
  }
  function clientOf(acc) {
    const c = live.get(acc);
    if (!c?.connected) throw new Error("Le compte n’est pas connecté en ce moment.");
    return c;
  }

  // Telegram n'est interrogé qu'à l'ouverture (sync) et pour remonter plus haut (before) ; sinon la copie suffit,
  // tenue à jour en temps réel par attach().
  async function thread(acc, uid, before, sync) {
    if (!before) await sql`update tg_fans set marked_unread = false where account_id = ${acc} and user_id = ${uid} and marked_unread`;
    const f = await fanOf(acc, uid);
    const client = live.get(acc);
    if (client?.connected && (sync || before)) {
      try {
        const msgs = await client.getMessages(peerOf(f), { limit: 60, offsetId: before ? Number(before) : 0 });
        for (const m of msgs) if (m instanceof Api.Message || m?.className === "Message") await saveMsg(acc, uid, m);
      } catch (e) {
        if (!before) console.error("thread", acc, uid, e?.message);
      }
    }
    const rows = await sql`select m.msg_id::text as id, m.out, m.text, m.kind, m.stars, m.date, m.sent_by_name, m.deleted,
        p.id as ppv_id, p.paid_at, p.kind as ppv_kind, p.caption as ppv_caption,
        t.kind as tip_kind, t.usd::float as tip_usd, t.stars as tip_stars, t.paid_at as tip_paid_at
      from tg_messages m left join tg_ppv p on p.account_id = m.account_id and p.user_id = m.user_id and p.msg_id = m.msg_id
      left join tg_tips t on t.account_id = m.account_id and t.user_id = m.user_id and t.msg_id = m.msg_id and t.kind in ('link', 'page')
      where m.account_id = ${acc} and m.user_id = ${uid} ${before ? sql`and m.msg_id < ${Number(before)}` : sql``}
      order by m.msg_id desc limit 80`;
    // Timeline PPV du fan : tout ce qui lui a été proposé, payé ou non.
    const ppvs = await sql`select id, stars, kind, caption, sent_by_name, sent_at, paid_at from tg_ppv
      where account_id = ${acc} and user_id = ${uid} and msg_id is not null order by sent_at desc limit 100`;
    // Pourboires du fan (page de pourboire, ancien lien en étoiles, cadeaux Telegram) pour l'onglet Stats.
    const tips = await sql`select id, kind, stars, usd::float as usd, sent_by_name, sent_at, paid_at, gift from tg_tips
      where account_id = ${acc} and user_id = ${uid} and (kind = 'gift' or msg_id is not null) order by coalesce(paid_at, sent_at) desc limit 100`.catch(() => []);
    const [src] = f.src_link_id ? await sql`select l.name, l.kind, l.source, c.title as channel from trk_links l left join trk_channels c on c.id = l.channel_ref where l.id = ${f.src_link_id}`.catch(() => []) : [];
    return { tiers: tiers.get(), fan: { ...fanView(f), src: src ? { name: src.name, kind: src.kind, source: src.source, channel: src.channel, at: f.src_at } : null }, ppvs, tips, messages: rows.reverse().map((r) => ({ ...r, seen: r.out && Number(r.id) <= Number(f.read_out_max) })) };
  }

  function tier(stars) {
    return tiers.nameOf(stars);
  }
  function fanView(f) {
    return {
      accountId: f.account_id, userId: f.user_id,
      name: f.alias || [f.first_name, f.last_name].filter(Boolean).join(" ") || (f.username ? "@" + f.username : "Fan"),
      realName: [f.first_name, f.last_name].filter(Boolean).join(" ") || (f.username ? "@" + f.username : "Fan"),
      alias: f.alias || null, sheet: f.sheet || {}, pinned: !!f.pinned, archived: !!f.archived, markedUnread: !!f.marked_unread,
      isNew: !!f.created_at && Date.now() - new Date(f.created_at).getTime() < 48 * 3600_000,
      username: f.username, phone: f.phone, premium: f.premium,
      lastAt: f.last_at, lastText: f.last_text, lastOut: f.last_out, unread: f.unread, waitingSince: f.waiting_since,
      spent: f.spent_stars, ppvPaid: f.ppv_paid, tier: tier(f.spent_stars), notes: f.notes,
      assignedTo: f.assigned_to, assignedName: f.assigned_name, since: f.created_at,
      alertWord: f.alert_word || null, alertAt: f.alert_at || null,
      online: !!f.online_until && new Date(f.online_until).getTime() > Date.now(),
      ocAi: f.oc_ai ?? null, ocSpentUsd: f.oc_spent_usd != null ? Number(f.oc_spent_usd) : null, ocAt: f.oc_at || null,
    };
  }

  // ---------- Qui regarde quelle conversation (le « verrou » de Moby) ----------
  const viewers = new Map(); // "acc:uid" -> Map(userId -> {name, at})
  function seeing(acc, uid, by) {
    if (!by?.id) return [];
    const k = acc + ":" + uid;
    const m = viewers.get(k) ?? new Map();
    m.set(by.id, { name: by.name, at: Date.now() });
    viewers.set(k, m);
    const out = [];
    for (const [id, v] of m) {
      if (Date.now() - v.at > 20_000) m.delete(id);
      else if (id !== by.id) out.push(v.name);
    }
    return out;
  }
  function busyMap() {
    const out = {};
    for (const [k, m] of viewers) {
      const names = [...m.values()].filter((v) => Date.now() - v.at < 20_000).map((v) => v.name);
      if (names.length) out[k] = names;
    }
    return out;
  }

  // ---------- Présence : une ligne par minute active et par personne (sert à l'écran Présence) ----------
  const lastMark = new Map();
  function mark(by) {
    if (!by?.id || by.campaign) return;
    const minute = Math.floor(Date.now() / 60_000);
    if (lastMark.get(by.id) === minute) return;
    lastMark.set(by.id, minute);
    sql`insert into tg_presence (user_id, name, minute) values (${by.id}, ${by.name || null}, ${new Date(minute * 60_000)}) on conflict do nothing`.catch(() => {});
  }

  // ---------- Liste des conversations ----------
  // « À répondre » = dernier message du fan OU messages non lus (l'onglet « Non lus » a été fondu dedans le 08/12/2026).
  async function list({ acc, accs, tab, q, by, order, paid, online, models: allowed = null }) {
    mark(by);
    const a = acc ? Number(acc) : null;
    const many = !a && accs ? String(accs).split(",").map(Number).filter((x) => x > 0).slice(0, 20) : null;
    const only = !allowed ? sql`` : allowed.length ? sql`and a.id = any(${allowed}::int[])` : sql`and false`; // modèles attribuées à la personne (Équipe)
    const search = q ? "%" + String(q).toLowerCase().replace(/[%_]/g, "") + "%" : null;
    const where = sql`f.last_at is not null and a.session_enc is not null ${only}
      ${a ? sql`and f.account_id = ${a}` : many?.length ? sql`and f.account_id = any(${many}::int[])` : sql``}
      ${search ? sql`and lower(coalesce(f.first_name,'') || ' ' || coalesce(f.last_name,'') || ' ' || coalesce(f.username,'')) like ${search}` : sql``}`;
    const arch = tab === "archived" ? sql`and f.archived` : sql`and not f.archived`;
    const tabSql = tab === "archived" ? sql``
      : tab === "unread" ? sql`and (f.unread > 0 or f.marked_unread)`
      : tab === "reply" ? sql`and (f.last_out = false or f.unread > 0)`
      : tab === "assigned" ? sql`and f.assigned_to is not null`
      : tab === "mine" ? sql`and f.assigned_to = ${by?.id ?? -1}`
      : tab === "payers" ? sql`and f.spent_stars > 0`
      : sql``;
    // Trier et filtrer (comme Moby) : ordre Récents / Anciens / Par rang, payants uniquement, en ligne uniquement.
    const extra = sql`${paid === "1" ? sql`and f.spent_stars > 0` : sql``} ${online === "1" ? sql`and f.online_until > now()` : sql``}`;
    const ord = order === "old" ? sql`f.last_at asc` : order === "rank" ? sql`f.spent_stars desc, f.last_at desc` : sql`f.last_at desc`;
    const rows = await sql`select f.*, a.name as model from tg_fans f join tg_accounts a on a.id = f.account_id
      where ${where} ${arch} ${tabSql} ${extra} order by f.pinned desc, ${ord} limit 300`;
    const [c] = await sql`select count(*) filter (where not f.archived)::int as all,
        count(*) filter (where not f.archived and (f.unread > 0 or f.marked_unread))::int as unread,
        count(*) filter (where not f.archived and (f.last_out = false or f.unread > 0))::int as reply,
        count(*) filter (where not f.archived and f.assigned_to is not null)::int as assigned,
        count(*) filter (where f.archived)::int as archived
      from tg_fans f join tg_accounts a on a.id = f.account_id where ${where}`;
    const models = await sql`select a.id, a.name, a.avatar is not null as has_avatar, a.status, a.sheet, a.stats_at, a.oc_creator_id is not null as oc_linked, exists(select 1 from tg_voices v where v.account_id = a.id) as has_voice,
        count(f.*) filter (where (f.last_out = false or f.unread > 0) and f.last_at is not null)::int as todo
      from tg_accounts a left join tg_fans f on f.account_id = a.id
      where a.session_enc is not null ${only} group by a.id order by a.created_at`;
    const busy = busyMap();
    return {
      counts: c,
      tiers: tiers.get(),
      models,
      convs: rows.map((f) => ({ ...fanView(f), model: f.model, busy: (busy[f.account_id + ":" + f.user_id] || []).filter((n) => n !== by?.name) })),
    };
  }

  // ---------- Journal des paiements (bouton Paiements de Moby) : achats de PPV, pourboires et cadeaux ----------
  async function payments({ acc, accs, q, order, models: allowed = null }) {
    const a = acc ? Number(acc) : null;
    const many = !a && accs ? String(accs).split(",").map(Number).filter((x) => x > 0).slice(0, 20) : null;
    const only = !allowed ? sql`` : allowed.length ? sql`and x.account_id = any(${allowed}::int[])` : sql`and false`;
    const scope = a ? sql`and x.account_id = ${a}` : many?.length ? sql`and x.account_id = any(${many}::int[])` : sql``;
    const search = q ? "%" + String(q).toLowerCase().replace(/[%_]/g, "") + "%" : null;
    const rows = await sql`select x.*, a.name as model, f.first_name, f.last_name, f.username, f.alias from (
        select 'ppv' as kind, account_id, user_id, stars, coalesce(nullif(caption, ''), 'PPV') as label, sent_by_name, paid_at from tg_ppv where paid_at is not null
        union all
        select case when kind = 'gift' then 'gift' else 'tip' end, account_id, user_id, stars, coalesce(gift, label), sent_by_name, paid_at from tg_tips where paid_at is not null
      ) x join tg_accounts a on a.id = x.account_id
      left join tg_fans f on f.account_id = x.account_id and f.user_id = x.user_id
      where true ${only} ${scope}
      ${search ? sql`and lower(coalesce(f.alias,'') || ' ' || coalesce(f.first_name,'') || ' ' || coalesce(f.last_name,'') || ' ' || coalesce(f.username,'')) like ${search}` : sql``}
      order by ${order === "old" ? sql`x.paid_at asc` : order === "big" ? sql`x.stars desc, x.paid_at desc` : sql`x.paid_at desc`} limit 300`;
    return {
      items: rows.map((r) => ({
        kind: r.kind, accountId: r.account_id, userId: r.user_id, stars: r.stars, label: r.label, by: r.sent_by_name, at: r.paid_at, model: r.model,
        name: r.alias || [r.first_name, r.last_name].filter(Boolean).join(" ") || (r.username ? "@" + r.username : "Fan"),
      })),
    };
  }

  // ---------- Envois ----------
  async function afterSend(acc, uid, client, f, m, by) {
    mark(by);
    const { kind, stars, date } = await saveMsg(acc, uid, m, by);
    await sql`update tg_fans set last_at = ${date}, last_text = ${preview(m.message, kind, stars)}, last_out = true,
      unread = 0, waiting_since = null, alert_word = null where account_id = ${acc} and user_id = ${uid}`;
    client.invoke(new Api.messages.ReadHistory({ peer: peerOf(f), maxId: 0 })).catch(() => {});
  }

  async function sendText(acc, uid, text, by, opts = {}) {
    text = String(text || "").trim();
    if (!text) throw new Error("Message vide");
    if (text.length > 4096) throw new Error("Message trop long (4096 caractères au plus)");
    await rules.checkText(opts.html ? text.replace(/<[^>]+>/g, "") : text);
    if (!opts.mass) await rules.pace(by, acc, uid);
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    // `html` : texte avec un lien caché (page de pourboire), envoyé sans aperçu de lien.
    const m = await client.sendMessage(peerOf(f), opts.html
      ? { message: text, parseMode: "html", linkPreview: false, replyTo: Number(opts.replyTo) || undefined }
      : { message: text, replyTo: Number(opts.replyTo) || undefined });
    await afterSend(acc, uid, client, f, m, by);
    return { ok: true, id: String(m.id), msgId: Number(m.id) };
  }

  // Un document Telegram déjà existant (GIF des tendances ou enregistré), sans le re-téléverser.
  async function sendDoc(acc, uid, file, by) {
    await rules.pace(by, acc, uid);
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    const m = await client.sendFile(peerOf(f), { file });
    await afterSend(acc, uid, client, f, m, by);
    return { ok: true, id: String(m.id), msgId: Number(m.id) };
  }

  // Réagir à un message du fan (❤️ par défaut), comme Moby. Une réaction vide l'enlève.
  async function react(acc, uid, msgId, emoji) {
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    const e = String(emoji || "");
    await client.invoke(new Api.messages.SendReaction({ peer: peerOf(f), msgId: Number(msgId), reaction: e ? [new Api.ReactionEmoji({ emoticon: e })] : [] }));
    return { ok: true };
  }

  async function sendFile(acc, uid, buf, { name, caption, voice }, by, opts = {}) {
    if (!buf?.length) throw new Error("Fichier vide");
    await rules.checkText(caption);
    if (!opts.mass) await rules.pace(by, acc, uid);
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    let safe = String(name || "fichier").replace(/[^\w.\-]+/g, "_").slice(-80) || "fichier";
    if (!voice) {
      const wm = await rules.watermark(buf, f); // filigrane (Gestion → Agence), photos seulement
      if (wm) { buf = wm.buf; safe = safe.replace(/\.\w{2,5}$/, "") + "." + wm.ext; }
    }
    const tmp = path.join(TMP, crypto.randomBytes(6).toString("hex") + "-" + safe);
    fs.writeFileSync(tmp, buf);
    try {
      const m = await client.sendFile(peerOf(f), { file: tmp, caption: caption || undefined, voiceNote: !!voice, workers: 2 });
      await afterSend(acc, uid, client, f, m, by);
      return { ok: true, id: String(m.id), msgId: Number(m.id) };
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  // PPV : le bot de la modèle envoie le média flouté (sendPaidMedia) dans la conversation, au nom du compte (Telegram Business).
  async function sendPpv(acc, uid, buf, { name, type, stars, caption }, by, opts = {}) {
    stars = Math.round(Number(stars));
    if (!(stars >= 1 && stars <= 10000)) throw new Error("Prix entre 1 et 10 000 étoiles");
    if (!buf?.length) throw new Error("Fichier vide");
    await rules.checkText(caption);
    if (!opts.mass) await rules.pace(by, acc, uid);
    const kind = String(type || "").startsWith("video/") ? "video" : "photo";
    const [a] = await sql`select bot_token_enc, bc_id, bc_enabled, bc_can_reply from tg_accounts where id = ${acc}`;
    if (!a?.bot_token_enc || !a.bc_id || !a.bc_enabled) throw new Error("Le bot PPV n’est pas relié à ce compte (Gestion → Comptes → Bot PPV).");
    if (!a.bc_can_reply) throw new Error("Le bot PPV n’a pas le droit de répondre : coche « Répondre aux messages » dans Telegram Business.");
    const fan = await fanOf(acc, uid);
    if (kind === "photo") {
      const wm = await rules.watermark(buf, fan); // filigrane (Gestion → Agence)
      if (wm) { buf = wm.buf; type = wm.type; name = "photo." + wm.ext; }
    }
    const [{ id }] = await sql`insert into tg_ppv (account_id, user_id, stars, kind, caption, sent_by, sent_by_name, vault_id, campaign_id)
      values (${acc}, ${uid}, ${stars}, ${kind}, ${caption || null}, ${by?.id ?? null}, ${by?.name ?? null}, ${opts.vaultId ?? null}, ${by?.campaign ?? null}) returning id`;
    const ext = (String(name || "").match(/\.(\w{2,5})$/)?.[1] || (kind === "video" ? "mp4" : "jpg")).toLowerCase();
    // Un média du coffre n'est pas recopié : l'aperçu du fil reprend sa vignette.
    const file = opts.vaultId ? null : path.join(PPV, `${id}.${ext}`);
    if (file) fs.writeFileSync(file, buf);
    try {
      const form = new FormData();
      form.append("business_connection_id", a.bc_id);
      form.append("chat_id", uid);
      form.append("star_count", String(stars));
      form.append("payload", "ppv:" + id);
      if (caption) form.append("caption", String(caption).slice(0, 1024));
      form.append("media", JSON.stringify([{ type: kind, media: "attach://f0" }]));
      form.append("f0", new Blob([buf], { type: type || (kind === "video" ? "video/mp4" : "image/jpeg") }), `f0.${ext}`);
      const r = await fetch(`https://api.telegram.org/bot${open(a.bot_token_enc)}/sendPaidMedia`, { method: "POST", body: form, signal: AbortSignal.timeout(180_000) });
      const j = await r.json().catch(() => ({}));
      if (!j.ok) throw new Error(j.description || "Telegram refuse l’envoi");
      const msgId = j.result.message_id;
      await sql`update tg_ppv set msg_id = ${msgId}, file = ${file ? path.basename(file) : null} where id = ${id}`;
      const date = new Date((j.result.date || Date.now() / 1000) * 1000);
      await sql`insert into tg_messages (account_id, user_id, msg_id, out, text, kind, stars, date, sent_by, sent_by_name, campaign_id)
        values (${acc}, ${uid}, ${msgId}, true, ${caption || null}, 'paid', ${stars}, ${date}, ${by?.id ?? null}, ${by?.name ?? null}, ${by?.campaign ?? null})
        on conflict (account_id, user_id, msg_id) do update set sent_by = excluded.sent_by, sent_by_name = excluded.sent_by_name, campaign_id = excluded.campaign_id`;
      await sql`update tg_fans set last_at = ${date}, last_text = ${preview(caption, "paid", stars)}, last_out = true, unread = 0, waiting_since = null
        where account_id = ${acc} and user_id = ${uid}`;
      mark(by);
      return { ok: true, id: String(msgId), ppv: id, msgId: Number(msgId) };
    } catch (e) {
      await sql`delete from tg_ppv where id = ${id}`;
      if (file) fs.rmSync(file, { force: true });
      throw e;
    }
  }

  // Un média du coffre (Médias) : gratuit, ou en PPV si un prix est donné. Le filigrane s'applique comme pour un envoi normal.
  async function sendVault(acc, uid, itemId, { stars, caption }, by, opts = {}) {
    const it = await vault.item(acc, itemId);
    const buf = fs.readFileSync(it.path);
    const type = it.mime || { photo: "image/jpeg", video: "video/mp4", audio: "audio/mpeg" }[it.kind];
    if (Number(stars) > 0) {
      if (it.kind === "audio") throw new Error("Un audio ne peut pas partir en PPV");
      return sendPpv(acc, uid, buf, { name: it.file, type, stars, caption }, by, { ...opts, vaultId: it.id });
    }
    return sendFile(acc, uid, buf, { name: it.file, caption }, by, opts);
  }

  // Achat d'un PPV : Telegram prévient le bot (purchased_paid_media) avec le « payload » qu'on a mis à l'envoi.
  async function onPurchase(acc, p) {
    const m = String(p?.paid_media_payload || "").match(/^ppv:(\d+)$/);
    if (!m) return;
    const [row] = await sql`update tg_ppv set paid_at = now() where id = ${Number(m[1])} and account_id = ${acc} and paid_at is null returning user_id, stars`;
    if (row) await sql`update tg_fans set spent_stars = spent_stars + ${row.stars}, ppv_paid = ppv_paid + 1 where account_id = ${acc} and user_id = ${row.user_id}`;
    if (row) for (const fn of hooks.paid) fn(acc, Number(m[1])).catch((e) => console.error("accroche vente", acc, e?.message));
  }

  async function remove(acc, uid, msgId) {
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    await client.deleteMessages(peerOf(f), [Number(msgId)], { revoke: true });
    await sql`update tg_messages set deleted = true where account_id = ${acc} and user_id = ${uid} and msg_id = ${Number(msgId)}`;
    return { ok: true };
  }

  // ---------- Médias du fil (vignettes et vocaux), gardés sur le disque ----------
  async function media(acc, uid, msgId) {
    const dir = path.join(MEDIA, String(acc));
    fs.mkdirSync(dir, { recursive: true });
    const base = path.join(dir, `${uid}_${Number(msgId)}`);
    for (const [ext, type] of [["jpg", "image/jpeg"], ["ogg", "audio/ogg"], ["mp3", "audio/mpeg"], ["webp", "image/webp"]]) {
      if (fs.existsSync(`${base}.${ext}`)) return { file: `${base}.${ext}`, type };
    }
    // PPV envoyé depuis Mello : on a le fichier d'origine (une photo s'affiche telle quelle).
    const [p] = await sql`select file, kind, vault_id from tg_ppv where account_id = ${acc} and user_id = ${uid} and msg_id = ${Number(msgId)}`;
    if (p?.file && p.kind === "photo" && fs.existsSync(path.join(PPV, p.file))) return { file: path.join(PPV, p.file), type: "image/jpeg" };
    if (p?.vault_id && vault.thumbPath(p.vault_id)) return { file: vault.thumbPath(p.vault_id), type: "image/jpeg" };
    const f = await fanOf(acc, uid);
    const client = clientOf(acc);
    const [m] = await client.getMessages(peerOf(f), { ids: [Number(msgId)] });
    if (!m?.media) return null;
    let md = m.media;
    if (md instanceof Api.MessageMediaPaidMedia) {
      const em = md.extendedMedia?.[0];
      if (!(em instanceof Api.MessageExtendedMedia)) return null;
      md = em.media;
    }
    let buf, ext = "jpg", type = "image/jpeg";
    if (md instanceof Api.MessageMediaPhoto) {
      buf = await client.downloadMedia(md, {});
    } else if (md instanceof Api.MessageMediaDocument) {
      const k = docKind(md.document);
      if (k === "voice" || k === "audio") {
        if (Number(md.document.size) > 20e6) return null;
        buf = await client.downloadMedia(md, {});
        ext = k === "voice" ? "ogg" : "mp3";
        type = k === "voice" ? "audio/ogg" : "audio/mpeg";
      } else if (k === "photo") {
        buf = await client.downloadMedia(md, {});
      } else {
        const thumbs = md.document.thumbs || [];
        if (!thumbs.length) return null;
        buf = await client.downloadMedia(md, { thumb: thumbs.length - 1 });
      }
    } else return null;
    if (!Buffer.isBuffer(buf) || !buf.length) return null;
    fs.writeFileSync(`${base}.${ext}`, buf);
    return { file: `${base}.${ext}`, type };
  }

  // Épingler, archiver, marquer non lu, renommer : rien de tout ça ne part chez le fan.
  async function flags(acc, uid, b) {
    if ("pinned" in b) await sql`update tg_fans set pinned = ${!!b.pinned} where account_id = ${acc} and user_id = ${uid}`;
    if ("archived" in b) await sql`update tg_fans set archived = ${!!b.archived} where account_id = ${acc} and user_id = ${uid}`;
    if ("unread" in b) await sql`update tg_fans set marked_unread = ${!!b.unread} where account_id = ${acc} and user_id = ${uid}`;
    if (b.sheet && typeof b.sheet === "object") {
      const KEYS = ["job", "payday", "salary", "firstName", "age", "city", "hobbies", "sport"];
      const clean = Object.fromEntries(KEYS.filter((k) => typeof b.sheet[k] === "string").map((k) => [k, b.sheet[k].trim().slice(0, 200)]));
      await sql`update tg_fans set sheet = sheet || ${sql.json(clean)} where account_id = ${acc} and user_id = ${uid}`;
    }
    if ("alias" in b) await sql`update tg_fans set alias = ${String(b.alias || "").trim().slice(0, 60) || null} where account_id = ${acc} and user_id = ${uid}`;
    return { ok: true };
  }
  async function setNotes(acc, uid, notes) {
    await sql`update tg_fans set notes = ${String(notes || "").slice(0, 8000) || null} where account_id = ${acc} and user_id = ${uid}`;
    return { ok: true };
  }
  async function assign(acc, uid, by, off) {
    if (off) await sql`update tg_fans set assigned_to = null, assigned_name = null where account_id = ${acc} and user_id = ${uid}`;
    else await sql`update tg_fans set assigned_to = ${by?.id ?? null}, assigned_name = ${by?.name ?? null} where account_id = ${acc} and user_id = ${uid}`;
    return { ok: true };
  }

  return { SCHEMA, hooks, attach, syncDialogs, list, payments, thread, seeing, sendText, sendDoc, sendFile, sendPpv, sendVault, onPurchase, remove, media, setNotes, assign, flags, react, human, fanOf, clientOf, peerOf };
};
