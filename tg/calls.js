// Appels auto, comme Moby : le téléphone du fan sonne quelques secondes depuis le compte de la modèle
// (personne ne parle : on raccroche nous-mêmes), puis un message part selon ce qui s'est passé
// (manqué, refusé, décroché, impossible). Déclencheurs : le fan écrit, un mot précis, vu sans réponse,
// pas lu, PPV pas payé, a rejoint la chaîne. Garde-fous : séquence coupée à la création, une fois par fan
// et par séquence sur une durée, plafond d'appels par heure et par compte, liste de fans possible pour tester.
"use strict";
const crypto = require("node:crypto");
const { Api } = require("telegram");
const { Raw } = require("telegram/events");

const SCHEMA = `
create table if not exists call_rules (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  name text not null,
  trigger text not null,
  words text[] not null default '{}',
  delay_min int not null default 30,
  ring_seconds int not null default 15,
  message text,
  cooldown_hours int not null default 72,
  only_list int,
  enabled boolean not null default false,
  created_by_name text,
  created_at timestamptz not null default now()
);
create table if not exists call_log (
  id serial primary key,
  rule_id int references call_rules(id) on delete set null,
  account_id int not null,
  user_id text not null,
  ref text,
  status text not null,
  error text,
  message_sent boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists call_log_fan on call_log(account_id, user_id, at desc);
create unique index if not exists call_log_ref on call_log(rule_id, user_id, ref) where ref is not null;
alter table call_rules add column if not exists messages jsonb not null default '{}';
alter table call_rules add column if not exists msg_delay_s int not null default 0;
alter table call_log add column if not exists due_at timestamptz;
alter table call_log add column if not exists outcome text;
`;

const TRIGGERS = ["any", "keyword", "seen", "unread", "ppv", "channel"];
const OUTCOMES = ["missed", "refused", "answered", "failed"];
const HOURLY_CAP = 20;

const big = (buf) => BigInt("0x" + (Buffer.from(buf).toString("hex") || "0"));
function modPow(b, e, m) {
  let r = 1n;
  b %= m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
const toBytes = (n, len) => Buffer.from(n.toString(16).padStart(len * 2, "0"), "hex");
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

module.exports = function calls({ sql, chat }) {
  // Le fan à appeler : sa conversation, sinon ce que le suivi des chaînes sait de lui (on crée alors la conversation).
  async function fanFor(acc, uid) {
    const [f] = await sql`select * from tg_fans where account_id = ${acc} and user_id = ${uid}`;
    if (f) return f;
    const [p] = await sql`select * from trk_people where account_id = ${acc} and user_id = ${uid} and access_hash is not null`.catch(() => []);
    if (!p) throw new Error("Ce fan n’a pas de conversation avec cette modèle");
    await sql`insert into tg_fans (account_id, user_id, access_hash, first_name, last_name, username)
      values (${acc}, ${uid}, ${p.access_hash}, ${p.first_name}, ${p.last_name}, ${p.username}) on conflict do nothing`;
    return chat.fanOf(acc, uid);
  }

  // ---------- Faire sonner, et voir ce que le fan a fait ----------
  async function ring(acc, uid, seconds) {
    const client = chat.clientOf(acc);
    const f = await fanFor(acc, uid);
    const peer = chat.peerOf(f);
    const user = new Api.InputUser({ userId: peer.userId, accessHash: peer.accessHash });
    const dh = await client.invoke(new Api.messages.GetDhConfig({ version: 0, randomLength: 256 }));
    if (!(dh instanceof Api.messages.DhConfig)) throw new Error("Telegram n’a pas donné les paramètres d’appel");
    const p = big(dh.p);
    const a = big(crypto.randomBytes(256)) % (p - 2n) + 1n;
    const gA = toBytes(modPow(BigInt(dh.g), a, p), 256);
    let id = null, seenEarly = null, resolve;
    const outcome = new Promise((ok) => { resolve = ok; });
    const onUpdate = (u) => {
      if (!(u instanceof Api.UpdatePhoneCall)) return;
      const pc = u.phoneCall;
      const verdict = pc instanceof Api.PhoneCallAccepted ? "answered"
        : pc instanceof Api.PhoneCallDiscarded ? (pc.reason instanceof Api.PhoneCallDiscardReasonMissed ? "missed" : "refused") : null;
      if (!verdict) return;
      if (id == null) seenEarly = { id: String(pc.id), verdict };
      else if (String(pc.id) === id) resolve(verdict);
    };
    const ev = new Raw({});
    client.addEventHandler(onUpdate, ev);
    try {
      const res = await client.invoke(new Api.phone.RequestCall({
        userId: user,
        randomId: crypto.randomInt(1, 2 ** 31 - 1),
        gAHash: crypto.createHash("sha256").update(gA).digest(),
        protocol: new Api.PhoneCallProtocol({ udpP2p: true, udpReflector: true, minLayer: 65, maxLayer: 92, libraryVersions: ["2.4.4", "2.7.7", "5.0.0", "7.0.0", "8.0.0", "9.0.0", "10.0.0", "11.0.0"] }),
        video: false,
      }));
      const call = res.phoneCall;
      if (call instanceof Api.PhoneCallDiscarded) return "failed";
      id = String(call.id);
      if (seenEarly?.id === id) resolve(seenEarly.verdict);
      const timer = new Promise((ok) => setTimeout(() => ok("missed"), Math.min(40, Math.max(5, seconds)) * 1000));
      const verdict = await Promise.race([outcome, timer]);
      if (verdict !== "refused") {
        await client.invoke(new Api.phone.DiscardCall({
          peer: new Api.InputPhoneCall({ id: call.id, accessHash: call.accessHash }),
          duration: 0, reason: verdict === "answered" ? new Api.PhoneCallDiscardReasonHangup() : new Api.PhoneCallDiscardReasonMissed(), connectionId: BigInt(0),
        })).catch(() => {});
      }
      return verdict;
    } finally {
      client.removeEventHandler(onUpdate, ev);
    }
  }

  // ---------- Séquences ----------
  async function list(models, tz) {
    const zone = typeof tz === "string" && /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(tz) ? tz : "Europe/Paris";
    const only = (col) => (models ? sql`and ${sql(col)} = any(${models}::int[])` : sql``);
    const rules = await sql`select r.*, a.name as model,
        (select count(*)::int from call_log l where l.rule_id = r.id and l.status = 'rang') as rang,
        (select count(*)::int from call_log l where l.rule_id = r.id and l.status = 'rang' and l.outcome = 'answered') as answered,
        (select count(*)::int from call_log l where l.rule_id = r.id and l.at > now() - interval '24 hours' and l.status <> 'pending') as day
      from call_rules r join tg_accounts a on a.id = r.account_id where true ${only("r.account_id")} order by r.created_at`;
    const log = await sql`select l.id, l.rule_id, l.account_id, l.user_id, l.status, l.outcome, l.error, l.message_sent, l.at, l.due_at, r.name as rule,
        coalesce(nullif(concat_ws(' ', f.first_name, f.last_name), ''), '@' || f.username, 'Fan') as fan
      from call_log l left join call_rules r on r.id = l.rule_id left join tg_fans f on f.account_id = l.account_id and f.user_id = l.user_id
      where true ${only("l.account_id")} order by l.at desc limit 60`;
    const today = await sql`select account_id, case when status = 'failed' then 'failed' else coalesce(outcome, 'missed') end as k, count(*)::int as n
      from call_log where status in ('rang', 'failed') and at >= (date_trunc('day', now() at time zone ${zone}) at time zone ${zone}) ${only("account_id")}
      group by 1, 2`;
    const hour = await sql`select account_id, count(*)::int as n from call_log where status in ('rang', 'ringing') and at > now() - interval '1 hour' ${only("account_id")} group by 1`;
    return { rules, log, today, hour, cap: HOURLY_CAP };
  }
  async function save(b, by) {
    const acc = Number(b.acc);
    const [a] = await sql`select 1 from tg_accounts where id = ${acc}`;
    if (!a) throw new Error("Modèle introuvable");
    const name = String(b.name || "").trim().slice(0, 60);
    if (!name) throw new Error("Donne un nom à la séquence");
    if (!TRIGGERS.includes(b.trigger)) throw new Error("Choisis ce qui déclenche l’appel");
    const words = String(Array.isArray(b.words) ? b.words.join(",") : b.words || "").split(/[,\n]/).map((w) => w.trim()).filter(Boolean).slice(0, 30);
    if (b.trigger === "keyword" && !words.length) throw new Error("Donne au moins un mot");
    const messages = {};
    for (const k of OUTCOMES) {
      const t = String(b.messages?.[k] || "").trim().slice(0, 1000);
      if (t) messages[k] = t;
    }
    const v = {
      name, trigger: b.trigger, words,
      delay: Math.min(1440, Math.max(0, Math.round(Number(b.delay_min) || 0))),
      ring: Math.min(40, Math.max(5, Math.round(Number(b.ring_seconds) || 15))),
      cooldown: Math.min(720, Math.max(1, Math.round(Number(b.cooldown_hours) || 72))),
      list: Number(b.only_list) || null,
      msgDelay: Math.min(600, Math.max(0, Math.round(Number(b.msg_delay_s) || 0))),
    };
    if (b.id) {
      await sql`update call_rules set name = ${v.name}, trigger = ${v.trigger}, words = ${v.words}, delay_min = ${v.delay}, ring_seconds = ${v.ring},
        message = ${messages.missed ?? null}, messages = ${sql.json(messages)}, msg_delay_s = ${v.msgDelay}, cooldown_hours = ${v.cooldown}, only_list = ${v.list}
        where id = ${Number(b.id)} and account_id = ${acc}`;
      return { ok: true, id: Number(b.id) };
    }
    const [{ id }] = await sql`insert into call_rules (account_id, name, trigger, words, delay_min, ring_seconds, message, messages, msg_delay_s, cooldown_hours, only_list, created_by_name)
      values (${acc}, ${v.name}, ${v.trigger}, ${v.words}, ${v.delay}, ${v.ring}, ${messages.missed ?? null}, ${sql.json(messages)}, ${v.msgDelay}, ${v.cooldown}, ${v.list}, ${by?.name ?? null}) returning id`;
    return { ok: true, id };
  }
  async function toggle(id, on) {
    await sql`update call_rules set enabled = ${!!on} where id = ${Number(id)}`;
    if (!on) await sql`delete from call_log where rule_id = ${Number(id)} and status = 'pending'`;
    return { ok: true };
  }
  async function remove(id) {
    await sql`delete from call_log where rule_id = ${Number(id)} and status = 'pending'`;
    await sql`delete from call_rules where id = ${Number(id)}`;
    return { ok: true };
  }
  async function ruleAcc(id) {
    const [r] = await sql`select account_id from call_rules where id = ${Number(id)}`;
    return r?.account_id ?? null;
  }

  // ---------- Déclencher ----------
  const msgOf = (rule, outcome) => rule.messages?.[outcome] || (outcome === "missed" ? rule.message : null) || null;

  // Met l'appel en file (tout de suite ou plus tard), après les garde-fous.
  async function fire(rule, uid, ref, waitMin = 0) {
    const acc = rule.account_id;
    if (rule.only_list) {
      const [m] = await sql`select 1 from fan_lists fl where fl.id = ${rule.only_list} and (fl.account_id is null or fl.account_id = ${acc}) and (
        (fl.auto_min is null and exists (select 1 from fan_list_members where list_id = fl.id and account_id = ${acc} and user_id = ${uid}))
        or (fl.auto_min is not null and exists (select 1 from tg_fans f where f.account_id = ${acc} and f.user_id = ${uid}
          and f.spent_stars >= fl.auto_min and (fl.auto_max is null or f.spent_stars <= fl.auto_max))))`;
      if (!m) return;
    }
    const [recent] = await sql`select 1 from call_log where rule_id = ${rule.id} and user_id = ${uid} and (status = 'pending' or at > now() - make_interval(hours => ${rule.cooldown_hours}))`;
    if (recent) return;
    let row;
    try {
      [row] = await sql`insert into call_log (rule_id, account_id, user_id, ref, status, due_at)
        values (${rule.id}, ${acc}, ${uid}, ${ref}, 'pending', now() + make_interval(mins => ${waitMin})) returning id`;
    } catch {
      return; // déjà fait pour cet événement
    }
    if (!waitMin) run(rule, uid, row.id).catch(() => {});
  }

  // Passe l'appel d'une ligne de la file.
  async function run(rule, uid, logId, manual = false) {
    const acc = rule.account_id;
    if (!manual) {
      const [{ n }] = await sql`select count(*)::int as n from call_log where account_id = ${acc} and status in ('rang', 'ringing') and at > now() - interval '1 hour'`;
      if (n >= HOURLY_CAP) {
        await sql`update call_log set due_at = now() + interval '10 minutes' where id = ${logId} and status = 'pending'`;
        return;
      }
      const [claimed] = await sql`update call_log set status = 'ringing', at = now() where id = ${logId} and status = 'pending' returning id`;
      if (!claimed) return;
    }
    let outcome;
    try {
      outcome = await ring(acc, uid, rule.ring_seconds);
    } catch (e) {
      await sql`update call_log set status = 'failed', outcome = 'failed', error = ${String(e?.errorMessage || e?.message || e).slice(0, 200)} where id = ${logId}`;
      outcome = "failed";
    }
    if (outcome !== "failed") await sql`update call_log set status = 'rang', outcome = ${outcome} where id = ${logId}`;
    else await sql`update call_log set status = 'failed', outcome = 'failed', error = coalesce(error, 'Appel refusé par Telegram') where id = ${logId}`;
    const text = msgOf(rule, outcome);
    if (!text) return;
    const send = async () => {
      try {
        await chat.sendText(acc, uid, text, { id: null, name: "Appel auto" }, { mass: true });
        await sql`update call_log set message_sent = true where id = ${logId}`;
      } catch (e) {
        console.error("appel auto message", acc, e?.message);
      }
    };
    if (rule.msg_delay_s > 0) setTimeout(send, rule.msg_delay_s * 1000);
    else await send();
  }

  // Le fan écrit (n'importe quoi, ou un mot précis).
  chat.hooks.msg.push(async (acc, uid, text) => {
    const rules = await sql`select * from call_rules where account_id = ${acc} and enabled and trigger in ('keyword', 'any')`;
    if (!rules.length) return;
    const t = " " + norm(text).replace(/[^a-z0-9]+/g, " ") + " ";
    for (const r of rules) {
      if (r.trigger === "keyword") {
        if (!text) continue;
        const hit = r.words.find((w) => t.includes(" " + norm(w).replace(/[^a-z0-9]+/g, " ").trim() + " "));
        if (!hit) continue;
      }
      fire(r, uid, "msg:" + Date.now(), r.delay_min).catch(() => {});
    }
  });

  // Les autres déclencheurs sont regardés chaque minute, sur les dernières 24 h seulement ; puis la file.
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const rules = await sql`select * from call_rules where enabled and trigger in ('seen', 'unread', 'ppv', 'channel')`;
      for (const r of rules) {
        let rows = [];
        if (r.trigger === "seen" || r.trigger === "unread") {
          const read = r.trigger === "seen" ? sql`f.read_out_max >= m.msg_id` : sql`f.read_out_max < m.msg_id`;
          rows = (await sql`select f.user_id, 'out:' || m.msg_id as ref from tg_fans f
            join lateral (select msg_id, date from tg_messages where account_id = f.account_id and user_id = f.user_id and out order by date desc limit 1) m on true
            where f.account_id = ${r.account_id} and f.last_out and ${read}
              and m.date < now() - make_interval(mins => ${r.delay_min}) and m.date > now() - interval '24 hours'
            limit 20`);
        } else if (r.trigger === "ppv") {
          rows = await sql`select p.user_id, 'ppv:' || p.id as ref from tg_ppv p where p.account_id = ${r.account_id} and p.paid_at is null and p.msg_id is not null
              and p.sent_at < now() - make_interval(mins => ${r.delay_min}) and p.sent_at > now() - interval '24 hours' limit 20`;
        } else {
          rows = await sql`select e.user_id, 'join:' || e.id as ref from trk_events e join trk_channels c on c.id = e.channel_ref
              where c.account_id = ${r.account_id} and e.kind = 'join'
                and e.at < now() - make_interval(mins => ${r.delay_min}) and e.at > now() - interval '24 hours' limit 20`.catch(() => []);
        }
        for (const x of rows) await fire(r, x.user_id, x.ref);
      }
      const due = await sql`select l.id, l.user_id, l.rule_id from call_log l join call_rules r on r.id = l.rule_id
        where l.status = 'pending' and l.due_at <= now() and r.enabled order by l.due_at limit 20`;
      for (const d of due) {
        const [r] = await sql`select * from call_rules where id = ${d.rule_id}`;
        if (r) run(r, d.user_id, d.id).catch(() => {});
      }
    } catch (e) {
      console.error("appels auto", e?.message);
    } finally {
      busy = false;
    }
  }

  // Essai à la main sur un fan choisi (c'est l'admin qui clique) : sonne tout de suite.
  async function test(id, uid) {
    const [r] = await sql`select * from call_rules where id = ${Number(id)}`;
    if (!r) throw new Error("Séquence introuvable");
    const [f] = await sql`select 1 from tg_fans where account_id = ${r.account_id} and user_id = ${String(uid)}`;
    if (!f) throw new Error("Ce fan n’a pas de conversation avec cette modèle");
    const [{ id: logId }] = await sql`insert into call_log (rule_id, account_id, user_id, status) values (${r.id}, ${r.account_id}, ${String(uid)}, 'ringing') returning id`;
    await run({ ...r, msg_delay_s: 0 }, String(uid), logId, true);
    const [l] = await sql`select status, outcome, error from call_log where id = ${logId}`;
    if (l?.status === "failed") throw new Error("L’appel n’est pas parti : " + l.error);
    return { ok: true, outcome: l?.outcome };
  }

  return { SCHEMA, list, save, toggle, remove, ruleAcc, tick, test };
};
