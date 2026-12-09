import "server-only";
import { sql } from "./db";
import { getAgency } from "./agency";

// Statistiques (étape 5). Tout est en étoiles Telegram ; les jours commencent à minuit, heure de l'agence (Gestion → Agence).
// Une vente = un PPV payé (tg_ppv.paid_at). Un message d'équipe = un message envoyé depuis Mello (tg_messages.sent_by).

export const PERIODS = [
  ["today", "Aujourd’hui"],
  ["yesterday", "Hier"],
  ["7d", "7 jours"],
  ["30d", "30 jours"],
  ["month", "Ce mois-ci"],
  ["all", "Tout"],
  ["week", "Cette semaine"],
] as const;
export type PeriodKey = (typeof PERIODS)[number][0] | "custom";

export type Scope = { from: Date; to: Date; tz: string; unit: "hour" | "day"; models: number[] | null; acc: number | null; by: number | null; byIds: number[] | null; tag: string; label: string; key: PeriodKey; fromDay: string; toDay: string };

/** ≈ dollars touchés au retrait des étoiles (Fragment : 1 000 ⭐ ≈ 13 $). Une estimation, affichée comme telle. */
export const USD_PER_STAR = 0.013;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** La période demandée (?p=, ?from=, ?to=) → bornes exactes dans le fuseau de l'agence. */
export async function scopeOf(sp: Record<string, string | string[] | undefined>, me: { models: number[] | null }, opts?: { by?: number | null; dflt?: PeriodKey }): Promise<Scope> {
  const { tz } = await getAgency();
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  let key = (one("p") || opts?.dflt || "today") as PeriodKey;
  let fromDay = one("from"), toDay = one("to");
  if (DAY.test(fromDay) && DAY.test(toDay)) key = "custom";
  else if (!PERIODS.some(([k]) => k === key)) key = "today";
  const [r] = await sql<{ today: string; y: string; d6: string; d29: string; m1: string; w1: string }[]>`
    select to_char(t, 'YYYY-MM-DD') as today, to_char(t - interval '1 day', 'YYYY-MM-DD') as y, to_char(date_trunc('week', t), 'YYYY-MM-DD') as w1,
      to_char(t - interval '6 day', 'YYYY-MM-DD') as d6, to_char(t - interval '29 day', 'YYYY-MM-DD') as d29,
      to_char(date_trunc('month', t), 'YYYY-MM-DD') as m1
    from (select date_trunc('day', now() at time zone ${tz}) as t) x`;
  if (key === "today") [fromDay, toDay] = [r.today, r.today];
  else if (key === "yesterday") [fromDay, toDay] = [r.y, r.y];
  else if (key === "7d") [fromDay, toDay] = [r.d6, r.today];
  else if (key === "30d") [fromDay, toDay] = [r.d29, r.today];
  else if (key === "month") [fromDay, toDay] = [r.m1, r.today];
  else if (key === "week") [fromDay, toDay] = [r.w1, r.today];
  else if (key === "all") {
    const [f] = await sql<{ d: string | null }[]>`select to_char(min(created_at) at time zone ${tz}, 'YYYY-MM-DD') as d from tg_accounts`;
    [fromDay, toDay] = [f?.d && f.d < r.today ? f.d : r.today, r.today];
  }
  else if (fromDay > toDay) [fromDay, toDay] = [toDay, fromDay];
  const [b] = await sql<{ from: Date; to: Date }[]>`
    select (${fromDay}::date::timestamp) at time zone ${tz} as from, ((${toDay}::date + 1)::timestamp) at time zone ${tz} as to`;
  // Modèle demandée : seulement si la personne la voit.
  const want = Number(one("m")) || null;
  const acc = want && (me.models === null || me.models.includes(want)) ? want : null;
  const by = opts?.by ?? (Number(one("c")) || null);
  // Tag d'équipe (?t=) : seulement les membres qui le portent.
  const tag = one("t").trim();
  const byIds = tag ? (await sql<{ id: number }[]>`select id from users where tag = ${tag}`).map((u) => u.id) : null;
  const label = key === "custom" ? `du ${fmtDay(fromDay)} au ${fmtDay(toDay)}` : PERIODS.find(([k]) => k === key)![1];
  return { from: b.from, to: b.to, tz, unit: fromDay === toDay ? "hour" : "day", models: me.models, acc, by, byIds, tag, label, key, fromDay, toDay };
}

function fmtDay(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Filtre modèles (ce que la personne voit + la modèle choisie) sur une colonne account_id. */
export function onModels(s: Scope, col: string) {
  const c = sql.unsafe(col);
  return sql`${s.models === null ? sql`` : s.models.length ? sql`and ${c} = any(${s.models}::int[])` : sql`and false`}
    ${s.acc ? sql`and ${c} = ${s.acc}` : sql``}`;
}
function onBy(s: Scope, col: string) {
  return s.by ? sql`and ${sql.unsafe(col)} = ${s.by}` : s.byIds ? sql`and ${sql.unsafe(col)} = any(${s.byIds}::int[])` : sql``;
}

export type Summary = { stars: number; sales: number; sent: number; sentPaid: number; messages: number; fans: number; buyers: number };

export async function summary(s: Scope): Promise<Summary> {
  const [p] = await sql<{ stars: number; sales: number; buyers: number }[]>`
    select coalesce(sum(stars), 0)::int as stars, count(*)::int as sales, count(distinct (account_id, user_id))::int as buyers
    from tg_ppv where paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "sent_by")}`;
  const [q] = await sql<{ sent: number; sent_paid: number }[]>`
    select count(*)::int as sent, count(paid_at)::int as sent_paid
    from tg_ppv where msg_id is not null and sent_at >= ${s.from} and sent_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "sent_by")}`;
  const [m] = await sql<{ messages: number; fans: number }[]>`
    select count(*)::int as messages, count(distinct (account_id, user_id))::int as fans
    from tg_messages where out and sent_by is not null and coalesce(kind, '') <> 'paid' and campaign_id is null and date >= ${s.from} and date < ${s.to}
    ${onModels(s, "account_id")} ${onBy(s, "sent_by")}`;
  return { stars: p.stars, sales: p.sales, buyers: p.buyers, sent: q.sent, sentPaid: q.sent_paid, messages: m.messages, fans: m.fans };
}

// Pourboires : liens de paiement en étoiles payés + cadeaux Telegram reçus (tg_tips).
export async function tipsOf(s: Scope): Promise<{ stars: number; n: number; links: number; gifts: number; sent: number; sentPaid: number }> {
  const [t] = await sql<{ stars: number; n: number; links: number; gifts: number }[]>`
    select coalesce(sum(stars), 0)::int as stars, count(*)::int as n, count(*) filter (where kind = 'link')::int as links, count(*) filter (where kind = 'gift')::int as gifts
    from tg_tips where paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "sent_by")}`.catch(() => [{ stars: 0, n: 0, links: 0, gifts: 0 }]);
  // Liens de pourboire envoyés sur la période, et combien ont été payés (pour la conversion).
  const [l] = await sql<{ sent: number; sent_paid: number }[]>`
    select count(*)::int as sent, count(paid_at)::int as sent_paid from tg_tips
    where kind = 'link' and msg_id is not null and sent_at >= ${s.from} and sent_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "sent_by")}`.catch(() => [{ sent: 0, sent_paid: 0 }]);
  return { ...t, sent: l.sent, sentPaid: l.sent_paid };
}

export type Recent = { kind: "ppv" | "tip" | "gift"; id: number; stars: number; label: string | null; chatter: string | null; model: string; accountId: number; hasAvatar: boolean; statsAt: string | null; userId: string; fan: string; at: string };

/** « Ventes récentes » de Revenus (Recent Sales de Moby) : achats de PPV, pourboires et cadeaux, les plus récents d'abord. */
export async function recentSales(s: Scope, limit = 12): Promise<Recent[]> {
  const rows = await sql<{ kind: Recent["kind"]; id: number; stars: number; label: string | null; chatter: string | null; model: string; account_id: number; has_avatar: boolean; stats_at: Date | null; user_id: string; fan: string | null; at: Date }[]>`
    select x.*, a.name as model, a.avatar is not null as has_avatar, a.stats_at,
      coalesce(f.alias, nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan
    from (
      select 'ppv' as kind, id, stars, kind as label, sent_by_name as chatter, account_id, user_id, paid_at as at, sent_by from tg_ppv where paid_at >= ${s.from} and paid_at < ${s.to}
      union all
      select case when kind = 'gift' then 'gift' else 'tip' end, id, stars, coalesce(gift, label), sent_by_name, account_id, user_id, paid_at, sent_by from tg_tips where paid_at >= ${s.from} and paid_at < ${s.to}
    ) x join tg_accounts a on a.id = x.account_id
    left join tg_fans f on f.account_id = x.account_id and f.user_id = x.user_id
    where true ${onModels(s, "x.account_id")} ${onBy(s, "x.sent_by")}
    order by x.at desc limit ${limit}`.catch(() => []);
  return rows.map((r) => ({ kind: r.kind, id: r.id, stars: r.stars, label: r.label, chatter: r.chatter, model: r.model, accountId: r.account_id, hasAvatar: r.has_avatar,
    statsAt: r.stats_at ? r.stats_at.toISOString() : null, userId: r.user_id, fan: r.fan || "Fan", at: r.at.toISOString() }));
}

export type Point = { t: string; stars: number; sales: number };

/** Gains par heure (un seul jour) ou par jour, buckets vides compris. */
export async function series(s: Scope): Promise<Point[]> {
  const step = s.unit === "hour" ? "1 hour" : "1 day";
  const rows = await sql<{ t: string; stars: number; sales: number }[]>`
    with b as (
      select generate_series(date_trunc(${s.unit}, ${s.from}::timestamptz at time zone ${s.tz}),
                             date_trunc(${s.unit}, (${s.to}::timestamptz - interval '1 second') at time zone ${s.tz}),
                             ${step}::interval) as t
    ),
    p as (
      select date_trunc(${s.unit}, paid_at at time zone ${s.tz}) as t, stars from tg_ppv
      where paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "sent_by")}
    )
    select to_char(b.t, 'YYYY-MM-DD"T"HH24:MI') as t, coalesce(sum(p.stars), 0)::int as stars, count(p.t)::int as sales
    from b left join p on p.t = b.t group by b.t order by b.t`;
  return rows;
}

export type ChatterRow = { id: number; name: string; stars: number; sales: number; sent: number; sentPaid: number; messages: number; fans: number };

/** Classement des chatteurs : gains, ventes, PPV envoyés, messages, fans contactés. */
export async function chatters(s: Scope): Promise<ChatterRow[]> {
  const rows = await sql<{ id: number; name: string | null; stars: number; sales: number; sent: number; sent_paid: number; messages: number; fans: number }[]>`
    with paid as (
      select sent_by as id, max(sent_by_name) as name, sum(stars)::int as stars, count(*)::int as sales from tg_ppv
      where sent_by is not null and paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")} group by sent_by
    ), sent as (
      select sent_by as id, max(sent_by_name) as name, count(*)::int as sent, count(paid_at)::int as sent_paid from tg_ppv
      where sent_by is not null and msg_id is not null and sent_at >= ${s.from} and sent_at < ${s.to} ${onModels(s, "account_id")} group by sent_by
    ), msg as (
      select sent_by as id, max(sent_by_name) as name, count(*)::int as messages, count(distinct (account_id, user_id))::int as fans from tg_messages
      where out and sent_by is not null and coalesce(kind, '') <> 'paid' and campaign_id is null and date >= ${s.from} and date < ${s.to} ${onModels(s, "account_id")} group by sent_by
    ), ids as (select id from paid union select id from sent union select id from msg)
    select ids.id, coalesce(u.name, paid.name, sent.name, msg.name) as name,
      coalesce(paid.stars, 0) as stars, coalesce(paid.sales, 0) as sales, coalesce(sent.sent, 0) as sent, coalesce(sent.sent_paid, 0) as sent_paid,
      coalesce(msg.messages, 0) as messages, coalesce(msg.fans, 0) as fans
    from ids left join paid using (id) left join sent using (id) left join msg using (id) left join users u on u.id = ids.id
    where true ${onBy(s, "ids.id")}
    order by stars desc, messages desc`;
  return rows.map((r) => ({ id: r.id, name: r.name || "—", stars: r.stars, sales: r.sales, sent: r.sent, sentPaid: r.sent_paid, messages: r.messages, fans: r.fans }));
}

export type Sale = { id: number; msgId: string | null; stars: number; kind: string; caption: string | null; chatter: string | null; model: string; accountId: number; userId: string; fan: string; sentAt: string; paidAt: string | null };

/** Les PPV payés (ou tous les PPV envoyés si all), les plus récents d'abord. */
export async function sales(s: Scope, opts: { limit?: number; all?: boolean } = {}): Promise<Sale[]> {
  const col = opts.all ? "p.sent_at" : "p.paid_at";
  const rows = await sql<{ id: number; msg_id: string | null; stars: number; kind: string; caption: string | null; chatter: string | null; model: string; account_id: number; user_id: string; fan: string | null; sent_at: Date; paid_at: Date | null }[]>`
    select p.id, p.msg_id::text, p.stars, p.kind, p.caption, p.sent_by_name as chatter, a.name as model, p.account_id, p.user_id, p.sent_at, p.paid_at,
      coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan
    from tg_ppv p join tg_accounts a on a.id = p.account_id
    left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
    where p.msg_id is not null and ${sql.unsafe(col)} >= ${s.from} and ${sql.unsafe(col)} < ${s.to} ${onModels(s, "p.account_id")} ${onBy(s, "p.sent_by")}
    order by ${sql.unsafe(col)} desc limit ${opts.limit ?? 500}`;
  return rows.map((r) => ({
    id: r.id, msgId: r.msg_id, stars: r.stars, kind: r.kind, caption: r.caption, chatter: r.chatter, model: r.model, accountId: r.account_id, userId: r.user_id,
    fan: r.fan || "Fan", sentAt: r.sent_at.toISOString(), paidAt: r.paid_at ? r.paid_at.toISOString() : null,
  }));
}

export type ModelRow = { id: number; name: string; hasAvatar: boolean; statsAt: string | null; stars: number; sales: number; messages: number; newFans: number; balance: number | null };

/** Par modèle : gains, ventes, messages de l'équipe, nouvelles conversations (hors import du jour où le compte a été branché). */
export async function perModel(s: Scope): Promise<ModelRow[]> {
  const rows = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null; stars: number; sales: number; messages: number; new_fans: number; balance: string | null }[]>`
    select a.id, a.name, a.avatar is not null as has_avatar, a.stats_at, a.stars as balance,
      (select coalesce(sum(stars), 0)::int from tg_ppv p where p.account_id = a.id and paid_at >= ${s.from} and paid_at < ${s.to} ${onBy(s, "p.sent_by")}) as stars,
      (select count(*)::int from tg_ppv p where p.account_id = a.id and paid_at >= ${s.from} and paid_at < ${s.to} ${onBy(s, "p.sent_by")}) as sales,
      (select count(*)::int from tg_messages m where m.account_id = a.id and out and sent_by is not null and coalesce(kind, '') <> 'paid' and campaign_id is null
        and date >= ${s.from} and date < ${s.to} ${onBy(s, "m.sent_by")}) as messages,
      (select count(*)::int from tg_fans f where f.account_id = a.id and f.created_at >= ${s.from} and f.created_at < ${s.to}
        and f.created_at > coalesce(a.connected_at, a.created_at) + interval '15 minutes') as new_fans
    from tg_accounts a where a.session_enc is not null ${onModels(s, "a.id")} order by a.created_at`;
  return rows.map((r) => ({ id: r.id, name: r.name, hasAvatar: r.has_avatar, statsAt: r.stats_at ? r.stats_at.toISOString() : null, stars: r.stars, sales: r.sales, messages: r.messages, newFans: r.new_fans, balance: r.balance == null ? null : Number(r.balance) }));
}

export type SentMsg = { mass: boolean; id: string; accountId: number; userId: string; model: string; modelAvatar: boolean; fan: string; username: string | null; text: string | null; kind: string | null; stars: number | null; date: string; by: string | null; byId: number | null; paidAt: string | null; deleted: boolean; fanText: string | null; fanKind: string | null; respSec: number | null };
export type SentKpi = { messages: number; avgResp: number | null; ppv: number; ppvPaid: number };

/** Messages envoyés par l'équipe depuis Mello, filtrables par mot, avec le message du fan juste avant et le temps de réponse. */
export async function sentMessages(s: Scope, opts: { q?: string; page?: number; del?: boolean }): Promise<{ rows: SentMsg[]; total: number; kpi: SentKpi }> {
  const q = opts.q?.trim() ? "%" + opts.q.trim().toLowerCase().replace(/[%_]/g, "") + "%" : null;
  const page = Math.max(0, opts.page ?? 0);
  const where = sql`m.out and m.sent_by is not null and m.date >= ${s.from} and m.date < ${s.to} ${onModels(s, "m.account_id")} ${onBy(s, "m.sent_by")}
    ${q ? sql`and lower(coalesce(m.text, '')) like ${q}` : sql``} ${opts.del === false ? sql`and not m.deleted` : sql``}`;
  // Le dernier message du fan avant le nôtre (ids Telegram croissants dans une conversation privée).
  const fanBefore = sql`left join lateral (
      select i.text, i.kind, i.date from tg_messages i
      where i.account_id = m.account_id and i.user_id = m.user_id and not i.out and i.msg_id < m.msg_id
      order by i.msg_id desc limit 1) fb on true`;
  const rows = await sql<{ msg_id: string; campaign_id: number | null; account_id: number; user_id: string; model: string; has_avatar: boolean; fan: string | null; username: string | null; text: string | null; kind: string | null; stars: number | null; date: Date; sent_by: number | null; sent_by_name: string | null; paid_at: Date | null; deleted: boolean; fan_text: string | null; fan_kind: string | null; fan_date: Date | null }[]>`
    select m.msg_id::text, m.campaign_id, m.account_id, m.user_id, a.name as model, a.avatar is not null as has_avatar, m.text, m.kind, m.stars, m.date, m.sent_by,
      coalesce(u.name, m.sent_by_name) as sent_by_name, m.deleted, p.paid_at, f.username, fb.text as fan_text, fb.kind as fan_kind, fb.date as fan_date,
      coalesce(nullif(f.alias, ''), nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username) as fan
    from tg_messages m join tg_accounts a on a.id = m.account_id
    left join users u on u.id = m.sent_by
    left join tg_fans f on f.account_id = m.account_id and f.user_id = m.user_id
    left join tg_ppv p on p.account_id = m.account_id and p.user_id = m.user_id and p.msg_id = m.msg_id
    ${fanBefore}
    where ${where}
    order by m.date desc limit 50 offset ${page * 50}`;
  // Chiffres du haut, sur toute la sélection. Temps de réponse : seulement la première réponse à un message du fan (pas les relances).
  const [k] = await sql<{ messages: number; ppv: number; ppv_paid: number; avg: number | null }[]>`
    select count(*)::int as messages, count(*) filter (where m.kind = 'paid')::int as ppv, count(p.paid_at)::int as ppv_paid,
      avg(extract(epoch from m.date - fb.date)) filter (where fb.date is not null and m.campaign_id is null and m.date - fb.date < interval '6 hours'
        and not exists (select 1 from tg_messages o where o.account_id = m.account_id and o.user_id = m.user_id and o.out and o.msg_id < m.msg_id and o.date > fb.date))::float as avg
    from tg_messages m
    left join tg_ppv p on p.account_id = m.account_id and p.user_id = m.user_id and p.msg_id = m.msg_id
    ${fanBefore}
    where ${where}`;
  return {
    total: k.messages,
    kpi: { messages: k.messages, ppv: k.ppv, ppvPaid: k.ppv_paid, avgResp: k.avg == null ? null : Math.round(k.avg) },
    rows: rows.map((r) => ({
      mass: r.campaign_id != null, id: r.msg_id, accountId: r.account_id, userId: r.user_id, model: r.model, modelAvatar: r.has_avatar, fan: r.fan || "Fan", username: r.username,
      text: r.text, kind: r.kind, stars: r.stars, date: r.date.toISOString(), by: r.sent_by_name, byId: r.sent_by, paidAt: r.paid_at ? r.paid_at.toISOString() : null, deleted: r.deleted,
      fanText: r.fan_text, fanKind: r.fan_kind, respSec: r.fan_date && r.campaign_id == null ? Math.max(0, Math.round((r.date.getTime() - r.fan_date.getTime()) / 1000)) : null,
    })),
  };
}

/** Par chatteur : temps de réponse moyen (premières réponses) et minutes de présence. Pour le « Résumé chatteur ». */
export async function chatterRhythm(s: Scope): Promise<Record<number, { resp: number | null; minutes: number; connected: number }>> {
  const resp = await sql<{ id: number; avg: number | null }[]>`
    select m.sent_by as id, avg(extract(epoch from m.date - fb.date))::float as avg
    from tg_messages m
    join lateral (select i.date from tg_messages i where i.account_id = m.account_id and i.user_id = m.user_id and not i.out and i.msg_id < m.msg_id order by i.msg_id desc limit 1) fb on true
    where m.out and m.sent_by is not null and m.campaign_id is null and m.date >= ${s.from} and m.date < ${s.to} ${onModels(s, "m.account_id")} ${onBy(s, "m.sent_by")}
      and m.date - fb.date < interval '6 hours'
      and not exists (select 1 from tg_messages o where o.account_id = m.account_id and o.user_id = m.user_id and o.out and o.msg_id < m.msg_id and o.date > fb.date)
    group by m.sent_by`;
  const out: Record<number, { resp: number | null; minutes: number; connected: number }> = {};
  for (const r of resp) out[r.id] = { resp: r.avg == null ? null : Math.round(r.avg), minutes: 0, connected: 0 };
  for (const x of await shifts(s)) {
    const o = (out[x.userId] ??= { resp: null, minutes: 0, connected: 0 });
    o.minutes += x.minutes;
    o.connected += Math.round((new Date(x.end).getTime() - new Date(x.start).getTime()) / 60_000) + 1;
  }
  return out;
}

export type Presence = {
  name: string; avatar: string | null; first: string | null; last: string | null;
  messages: number; ppvProposed: number; freeMedia: number; paidMedia: number; ppvSold: number; stars: number;
  sessions: number; connected: number; chatActive: number; chatIdle: number; models: number;
  perMinute: { t: string; n: number }[]; pauses: { from: string; to: string; min: number }[];
};

const MEDIA = new Set(["photo", "video", "round", "voice", "audio", "file", "gif", "paid"]);

/** Présence d'un chatteur sur la période : ce qu'il a envoyé, ses sessions, son rythme minute par minute (pause = 3 min sans message). */
export async function presenceOf(s: Scope, userId: number): Promise<Presence> {
  const [u] = await sql<{ name: string; avatar: string | null; role: string; all_models: boolean }[]>`select name, avatar, role, all_models from users where id = ${userId}`;
  const msgs = await sql<{ date: Date; kind: string | null }[]>`
    select date, kind from tg_messages where out and sent_by = ${userId} and campaign_id is null and date >= ${s.from} and date < ${s.to} ${onModels(s, "account_id")} order by date`;
  const [p] = await sql<{ n: number; stars: number }[]>`
    select count(*)::int as n, coalesce(sum(stars), 0)::int as stars from tg_ppv where sent_by = ${userId} and paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")}`;
  const [m] = u && (u.all_models || u.role === "admin" || u.role === "manager")
    ? await sql<{ n: number }[]>`select count(*)::int as n from tg_accounts where session_enc is not null`
    : await sql<{ n: number }[]>`select count(*)::int as n from user_models where user_id = ${userId}`;
  const sh = await shifts({ ...s, by: userId, byIds: null });
  const media = msgs.filter((x) => x.kind && MEDIA.has(x.kind));
  // Rythme : minutes entre deux messages ; moins de 3 min = on chatte, sinon pause.
  let chatActive = 0, chatIdle = 0;
  const pauses: Presence["pauses"] = [];
  for (let i = 1; i < msgs.length; i++) {
    const gap = (msgs[i].date.getTime() - msgs[i - 1].date.getTime()) / 60_000;
    if (gap < 3) chatActive += gap;
    else { chatIdle += gap; pauses.push({ from: msgs[i - 1].date.toISOString(), to: msgs[i].date.toISOString(), min: Math.round(gap) }); }
  }
  const perMinute: Presence["perMinute"] = [];
  if (msgs.length) {
    const start = Math.floor(msgs[0].date.getTime() / 60_000), end = Math.floor(msgs[msgs.length - 1].date.getTime() / 60_000);
    const counts = new Map<number, number>();
    for (const x of msgs) { const k = Math.floor(x.date.getTime() / 60_000); counts.set(k, (counts.get(k) ?? 0) + 1); }
    for (let k = start; k <= end && perMinute.length < 4000; k++) perMinute.push({ t: new Date(k * 60_000).toISOString(), n: counts.get(k) ?? 0 });
  }
  return {
    name: u?.name || "—", avatar: u?.avatar ?? null,
    first: msgs[0]?.date.toISOString() ?? null, last: msgs.at(-1)?.date.toISOString() ?? null,
    messages: msgs.length, ppvProposed: media.length, freeMedia: media.filter((x) => x.kind !== "paid").length, paidMedia: media.filter((x) => x.kind === "paid").length,
    ppvSold: p.n, stars: p.stars,
    sessions: sh.length, connected: sh.reduce((a, x) => a + Math.round((new Date(x.end).getTime() - new Date(x.start).getTime()) / 60_000) + 1, 0),
    chatActive: Math.round(chatActive), chatIdle: Math.round(chatIdle), models: m?.n ?? 0, perMinute, pauses,
  };
}

/** Les tags portés dans l'équipe (pour le filtre). */
export async function teamTags() {
  return (await sql<{ tag: string }[]>`select distinct tag from users where tag is not null and tag <> '' order by tag`).map((r) => r.tag);
}

export type Shift = { userId: number; name: string; start: string; end: string; minutes: number; messages: number; ppv: number; sales: number; stars: number };

/** Shifts : les minutes où la personne avait Mello ouvert, regroupées (plus de 15 min sans rien = nouveau shift). */
export async function shifts(s: Scope): Promise<Shift[]> {
  const mins = await sql<{ user_id: number; name: string | null; minute: Date }[]>`
    select p.user_id, coalesce(u.name, p.name) as name, p.minute from tg_presence p left join users u on u.id = p.user_id
    where p.minute >= ${s.from} and p.minute < ${s.to} ${onBy(s, "p.user_id")} order by p.user_id, p.minute`;
  const out: Shift[] = [];
  let cur: Shift | null = null;
  for (const r of mins) {
    const t = r.minute.getTime();
    if (cur && cur.userId === r.user_id && t - new Date(cur.end).getTime() <= 15 * 60_000) {
      cur.end = r.minute.toISOString();
      cur.minutes++;
    } else {
      cur = { userId: r.user_id, name: r.name || "—", start: r.minute.toISOString(), end: r.minute.toISOString(), minutes: 1, messages: 0, ppv: 0, sales: 0, stars: 0 };
      out.push(cur);
    }
  }
  if (!out.length) return out;
  // Ce que chacun a fait pendant ses shifts.
  const ids = [...new Set(out.map((x) => x.userId))];
  const msgs = await sql<{ by: number; date: Date; kind: string | null }[]>`
    select sent_by as by, date, kind from tg_messages where out and campaign_id is null and sent_by = any(${ids}::int[]) and date >= ${s.from} and date < ${s.to} ${onModels(s, "account_id")}`;
  const paid = await sql<{ by: number; paid_at: Date; stars: number }[]>`
    select sent_by as by, paid_at, stars from tg_ppv where sent_by = any(${ids}::int[]) and paid_at >= ${s.from} and paid_at < ${s.to} ${onModels(s, "account_id")}`;
  const within = (x: Shift, d: Date) => d.getTime() >= new Date(x.start).getTime() && d.getTime() < new Date(x.end).getTime() + 60_000;
  for (const m of msgs) {
    const x = out.find((sh) => sh.userId === m.by && within(sh, m.date));
    if (x) (m.kind === "paid" ? x.ppv++ : x.messages++);
  }
  for (const p of paid) {
    const x = out.find((sh) => sh.userId === p.by && within(sh, p.paid_at)) ?? out.filter((sh) => sh.userId === p.by && new Date(sh.start) <= p.paid_at).pop();
    if (x) { x.sales++; x.stars += p.stars; }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
}

/** Les membres qui ont une activité (pour le filtre chatteur). */
export async function teamList() {
  return sql<{ id: number; name: string }[]>`select id, name from users where active order by name`;
}

/** La même durée juste avant (pour « vs veille » / « vs période d'avant »). */
export function before(s: Scope): Scope {
  const len = s.to.getTime() - s.from.getTime();
  return { ...s, from: new Date(s.from.getTime() - len), to: new Date(s.from.getTime()) };
}

export type VoiceStats = { generations: number; sent: number; byChatter: Record<number, number> };
/** Audio IA : vocaux générés et vocaux envoyés aux fans sur la période. */
export async function voiceStats(s: Scope): Promise<VoiceStats> {
  const [g] = await sql<{ n: number }[]>`select count(*)::int as n from voice_clips where created_at >= ${s.from} and created_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "by_id")}`.catch(() => [{ n: 0 }]);
  const sent = await sql<{ id: number | null; n: number }[]>`select by_id as id, count(*)::int as n from voice_clips where sent_at >= ${s.from} and sent_at < ${s.to} ${onModels(s, "account_id")} ${onBy(s, "by_id")} group by by_id`.catch(() => []);
  const byChatter: Record<number, number> = {};
  for (const r of sent) if (r.id) byChatter[r.id] = r.n;
  return { generations: g.n, sent: sent.reduce((a, r) => a + r.n, 0), byChatter };
}

/** Gains dans le temps, une série par modèle visible. */
export async function seriesByModel(s: Scope, models: { id: number; name: string }[]) {
  return Promise.all(models.map(async (m) => ({ id: m.id, name: m.name, points: await series({ ...s, acc: m.id }) })));
}
