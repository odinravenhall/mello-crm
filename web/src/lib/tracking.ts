import "server-only";
import { sql } from "./db";
import { onModels, type Scope } from "./stats";

// Tracking (étape 7) : lectures pour les écrans. Les données sont écrites par le service Telegram (tg/tracking.js).
// Arrivée = entrée dans un canal suivi (trk_events kind 'join') ; départ = kind 'leave'.
// Revenu d'un lien = PPV payés par les fans rattachés à ce lien (tg_fans.src_link_id). Tout en étoiles.

type Acc = { models: number[] | null };
const accOnly = (me: Acc, col: string) => {
  const c = sql.unsafe(col);
  return me.models === null ? sql`` : me.models.length ? sql`and ${c} = any(${me.models}::int[])` : sql`and false`;
};
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export type LinkRow = {
  id: number; kind: "channel" | "dm"; name: string; source: string | null; color: string | null; publisher: string | null;
  url: string | null; code: string | null; message: string | null; model: string; accountId: number; channel: string | null; channelId: number | null;
  ours: boolean; revoked: boolean; paused: boolean; requestNeeded: boolean; usage: number; requested: number; createdAt: string; createdBy: string | null;
  clicks: number; opens: number; arrivals: number; dms: number; stars: number; sales: number; buyers: number;
};

/** Les liens visibles, avec leurs chiffres sur la fenêtre [from, to[. */
export async function links(me: Acc, from: Date, to: Date, acc?: number | null): Promise<LinkRow[]> {
  const rows = await sql<Record<string, unknown>[]>`
    select l.*, a.name as model, c.title as channel,
      (select count(distinct coalesce(visitor, id::text))::int from trk_clicks k where k.link_id = l.id and k.at >= ${from} and k.at < ${to}) as clicks,
      (select count(*)::int from trk_clicks k where k.link_id = l.id and k.at >= ${from} and k.at < ${to}) as opens,
      (select count(*)::int from trk_events e where e.link_id = l.id and e.kind = 'join' and e.at >= ${from} and e.at < ${to}) as arrivals,
      (select count(*)::int from tg_fans f where f.src_link_id = l.id and f.src_at >= ${from} and f.src_at < ${to}) as dms,
      (select coalesce(sum(p.stars), 0)::int from tg_ppv p join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
        where f.src_link_id = l.id and p.paid_at >= ${from} and p.paid_at < ${to}) as stars,
      (select count(*)::int from tg_ppv p join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
        where f.src_link_id = l.id and p.paid_at >= ${from} and p.paid_at < ${to}) as sales,
      (select count(distinct (p.account_id, p.user_id))::int from tg_ppv p join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
        where f.src_link_id = l.id and p.paid_at >= ${from} and p.paid_at < ${to}) as buyers
    from trk_links l join tg_accounts a on a.id = l.account_id left join trk_channels c on c.id = l.channel_ref
    where not l.deleted ${accOnly(me, "l.account_id")} ${acc ? sql`and l.account_id = ${acc}` : sql``}
    order by l.created_at desc`.catch(() => []);
  return rows.map((r) => ({
    id: r.id as number, kind: r.kind as "channel" | "dm", name: r.name as string, source: (r.source as string) ?? null, color: (r.source_color as string) ?? null,
    publisher: (r.publisher as string) ?? null, url: (r.url as string) ?? null, code: (r.code as string) ?? null, message: (r.message as string) ?? null,
    model: r.model as string, accountId: r.account_id as number, channel: (r.channel as string) ?? null, channelId: (r.channel_ref as number) ?? null,
    ours: !!r.ours, revoked: !!r.revoked, paused: !!r.paused, requestNeeded: !!r.request_needed, usage: (r.usage as number) || 0, requested: (r.requested as number) || 0,
    createdAt: iso(r.created_at as Date)!, createdBy: (r.created_by_name as string) ?? null,
    clicks: r.clicks as number, opens: r.opens as number, arrivals: r.arrivals as number, dms: r.dms as number, stars: r.stars as number, sales: r.sales as number, buyers: r.buyers as number,
  }));
}

export type ChannelRow = {
  id: number; accountId: number; model: string; title: string; username: string | null; members: number; pending: number; autoMin: number | null;
  error: string | null; syncedAt: string | null; joins7: number; leaves7: number; links: number; creator: boolean;
};

export async function channels(me: Acc, acc?: number | null): Promise<ChannelRow[]> {
  const rows = await sql<Record<string, unknown>[]>`
    select c.*, a.name as model,
      (select count(*)::int from trk_events e where e.channel_ref = c.id and e.kind = 'join' and e.at > now() - interval '7 days') as joins7,
      (select count(*)::int from trk_events e where e.channel_ref = c.id and e.kind = 'leave' and e.at > now() - interval '7 days') as leaves7,
      (select count(*)::int from trk_links l where l.channel_ref = c.id and not l.deleted and not l.revoked) as links
    from trk_channels c join tg_accounts a on a.id = c.account_id
    where true ${accOnly(me, "c.account_id")} ${acc ? sql`and c.account_id = ${acc}` : sql``} order by c.members desc`.catch(() => []);
  return rows.map((r) => ({
    id: r.id as number, accountId: r.account_id as number, model: r.model as string, title: (r.title as string) || "Canal", username: (r.username as string) ?? null,
    members: r.members as number, pending: r.pending as number, autoMin: (r.auto_min as number) ?? null, error: (r.error as string) ?? null,
    syncedAt: iso(r.synced_at as Date), joins7: r.joins7 as number, leaves7: r.leaves7 as number, links: r.links as number, creator: !!r.creator,
  }));
}

export type Day = { d: string; joins: number; leaves: number; requests: number };

/** Arrivées, départs et demandes par jour (fuseau de l'agence), jours vides compris. */
export async function days(channelIds: number[], n: number, tz: string): Promise<Day[]> {
  return sql<Day[]>`
    with b as (select generate_series(date_trunc('day', now() at time zone ${tz}) - make_interval(days => ${n - 1}), date_trunc('day', now() at time zone ${tz}), '1 day') as d)
    select to_char(b.d, 'YYYY-MM-DD') as d,
      (select count(*)::int from trk_events e where e.channel_ref = any(${channelIds}::int[]) and e.kind = 'join' and date_trunc('day', e.at at time zone ${tz}) = b.d) as joins,
      (select count(*)::int from trk_events e where e.channel_ref = any(${channelIds}::int[]) and e.kind = 'leave' and date_trunc('day', e.at at time zone ${tz}) = b.d) as leaves,
      (select count(*)::int from trk_requests r where r.channel_ref = any(${channelIds}::int[]) and date_trunc('day', r.requested_at at time zone ${tz}) = b.d) as requests
    from b order by b.d`.catch(() => []);
}

export type Req = { userId: string; name: string; username: string | null; link: string | null; at: string; status: string };

export async function requests(channelId: number): Promise<Req[]> {
  const rows = await sql<{ user_id: string; first_name: string | null; last_name: string | null; username: string | null; link: string | null; requested_at: Date; status: string }[]>`
    select r.user_id, p.first_name, p.last_name, p.username, l.name as link, r.requested_at, r.status
    from trk_requests r join trk_channels c on c.id = r.channel_ref
    left join trk_people p on p.account_id = c.account_id and p.user_id = r.user_id
    left join trk_links l on l.id = r.link_id
    where r.channel_ref = ${channelId} order by (r.status = 'pending') desc, r.requested_at desc limit 60`.catch(() => []);
  return rows.map((r) => ({ userId: r.user_id, name: [r.first_name, r.last_name].filter(Boolean).join(" ") || (r.username ? "@" + r.username : "Inconnu"), username: r.username, link: r.link, at: r.requested_at.toISOString(), status: r.status }));
}

export async function channelOne(me: Acc, id: number) {
  const [c] = await sql<Record<string, unknown>[]>`select c.*, a.name as model from trk_channels c join tg_accounts a on a.id = c.account_id where c.id = ${id} ${accOnly(me, "c.account_id")}`.catch(() => []);
  return c ?? null;
}

/** Les ventes sur la période, avec le lien qui a amené le fan (ou « sans lien »). */
export async function salesWithLink(s: Scope, limit = 8) {
  return sql<{ id: number; stars: number; model: string; fan: string | null; link: string | null; paid_at: Date }[]>`
    select p.id, p.stars, a.name as model, p.paid_at, l.name as link,
      coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan
    from tg_ppv p join tg_accounts a on a.id = p.account_id
    left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
    left join trk_links l on l.id = f.src_link_id
    where p.paid_at >= ${s.from} and p.paid_at < ${s.to} ${onModels(s, "p.account_id")} order by p.paid_at desc limit ${limit}`.catch(() => []);
}

/** Chiffres de la période et de la période d'avant (même durée), pour la Vue d'ensemble. */
export async function totals(s: Scope) {
  const span = s.to.getTime() - s.from.getTime();
  const prev = { from: new Date(s.from.getTime() - span), to: s.from };
  const one = async (from: Date, to: Date) => {
    const [r] = await sql<{ stars: number; sales: number; buyers: number; via: number; subs: number }[]>`
      select (select coalesce(sum(stars), 0)::int from tg_ppv where paid_at >= ${from} and paid_at < ${to} ${onModels(s, "account_id")}) as stars,
        (select count(*)::int from tg_ppv where paid_at >= ${from} and paid_at < ${to} ${onModels(s, "account_id")}) as sales,
        (select count(distinct (account_id, user_id))::int from tg_ppv where paid_at >= ${from} and paid_at < ${to} ${onModels(s, "account_id")}) as buyers,
        (select coalesce(sum(p.stars), 0)::int from tg_ppv p join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
          where f.src_link_id is not null and p.paid_at >= ${from} and p.paid_at < ${to} ${onModels(s, "p.account_id")}) as via,
        (select count(*)::int from trk_events e join trk_channels c on c.id = e.channel_ref
          where e.kind = 'join' and e.at >= ${from} and e.at < ${to} ${onModels(s, "c.account_id")}) as subs`.catch(() => [{ stars: 0, sales: 0, buyers: 0, via: 0, subs: 0 }]);
    return r;
  };
  const [cur, before] = await Promise.all([one(s.from, s.to), one(prev.from, prev.to)]);
  return { cur, before };
}

export type ValueRow = { id: number; name: string; channels: number; members: number; subs: number; stars: number };

/** Valeur d'un abonné, par modèle : nouveaux abonnés de ses canaux suivis et tout ce qu'elle a vendu sur la période. */
export async function valuePerModel(s: Scope): Promise<ValueRow[]> {
  return sql<ValueRow[]>`
    select a.id, a.name,
      (select count(*)::int from trk_channels c where c.account_id = a.id) as channels,
      (select coalesce(sum(members), 0)::int from trk_channels c where c.account_id = a.id) as members,
      (select count(*)::int from trk_events e join trk_channels c on c.id = e.channel_ref where c.account_id = a.id and e.kind = 'join' and e.at >= ${s.from} and e.at < ${s.to}) as subs,
      (select coalesce(sum(stars), 0)::int from tg_ppv p where p.account_id = a.id and p.paid_at >= ${s.from} and p.paid_at < ${s.to}) as stars
    from tg_accounts a where a.session_enc is not null ${onModels(s, "a.id")} order by a.created_at`.catch(() => []);
}

export async function modelsFollow(me: Acc) {
  return sql<{ id: number; name: string; username: string | null; status: string; channels: number; sales: number; links: number; bot: string | null; has_avatar: boolean; stats_at: Date | null }[]>`
    select a.id, a.name, a.username, a.status, a.bot_username as bot, a.avatar is not null as has_avatar, a.stats_at,
      (select count(*)::int from trk_channels c where c.account_id = a.id) as channels,
      (select count(*)::int from tg_ppv p where p.account_id = a.id and p.paid_at is not null) as sales,
      (select count(*)::int from trk_links l where l.account_id = a.id and not l.deleted) as links
    from tg_accounts a where a.session_enc is not null ${accOnly(me, "a.id")} order by a.created_at`.catch(() => []);
}

export type TrendPt = { t: string; stars: number; via: number; subs: number; buyers: number };

/** Les petites courbes des cases de la Vue d'ensemble : revenu, revenu via un lien, nouveaux abonnés, acheteurs, par heure ou par jour. */
export async function trend(s: Scope): Promise<TrendPt[]> {
  const step = s.unit === "hour" ? "1 hour" : "1 day";
  return sql<TrendPt[]>`
    with b as (
      select generate_series(date_trunc(${s.unit}, ${s.from}::timestamptz at time zone ${s.tz}),
                             date_trunc(${s.unit}, (${s.to}::timestamptz - interval '1 second') at time zone ${s.tz}), ${step}::interval) as t
    ), p as (
      select date_trunc(${s.unit}, p.paid_at at time zone ${s.tz}) as t, p.stars, p.account_id, p.user_id, f.src_link_id is not null as via
      from tg_ppv p left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
      where p.paid_at >= ${s.from} and p.paid_at < ${s.to} ${onModels(s, "p.account_id")}
    ), j as (
      select date_trunc(${s.unit}, e.at at time zone ${s.tz}) as t from trk_events e join trk_channels c on c.id = e.channel_ref
      where e.kind = 'join' and e.at >= ${s.from} and e.at < ${s.to} ${onModels(s, "c.account_id")}
    )
    select to_char(b.t, 'YYYY-MM-DD"T"HH24:MI') as t,
      (select coalesce(sum(stars), 0)::int from p where p.t = b.t) as stars,
      (select coalesce(sum(stars), 0)::int from p where p.t = b.t and p.via) as via,
      (select count(*)::int from j where j.t = b.t) as subs,
      (select count(distinct (account_id, user_id))::int from p where p.t = b.t) as buyers
    from b order by b.t`.catch(() => []);
}

export type ChannelValue = { id: number; accountId: number; title: string; members: number; subs: number; stars: number };

/** Valeur d'un abonné, canal par canal : arrivées sur la période et achats des fans entrés par ses liens. */
export async function valuePerChannel(s: Scope): Promise<ChannelValue[]> {
  return sql<ChannelValue[]>`
    select c.id, c.account_id as "accountId", coalesce(c.title, 'Canal') as title, c.members,
      (select count(*)::int from trk_events e where e.channel_ref = c.id and e.kind = 'join' and e.at >= ${s.from} and e.at < ${s.to}) as subs,
      (select coalesce(sum(p.stars), 0)::int from tg_ppv p join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
        join trk_links l on l.id = f.src_link_id where l.channel_ref = c.id and p.paid_at >= ${s.from} and p.paid_at < ${s.to}) as stars
    from trk_channels c where true ${onModels(s, "c.account_id")} order by c.members desc`.catch(() => []);
}

/** Les dernières ventes de chaque modèle, avec le lien qui a amené le fan (panneau latéral de Tracking → Modèles). */
export async function lastSalesByModel(me: Acc, per = 6) {
  return sql<{ id: number; account_id: number; stars: number; paid_at: Date; fan: string | null; link: string | null }[]>`
    select * from (
      select p.id, p.account_id, p.stars, p.paid_at, l.name as link,
        coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan,
        row_number() over (partition by p.account_id order by p.paid_at desc) as n
      from tg_ppv p left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id left join trk_links l on l.id = f.src_link_id
      where p.paid_at is not null ${accOnly(me, "p.account_id")}
    ) x where n <= ${per} order by paid_at desc`.catch(() => []);
}
