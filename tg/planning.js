// Planification (étape 7) : relevé sur la Planification de Moby le 08/12/2026.
//  - Chaque jour à l'heure du tirage (04:00 par défaut, fuseau de l'agence), un planning est tiré au hasard pour chaque modèle :
//    pour chaque moment de la journée (matin, midi, aprem, soir), elle poste avec la chance réglée, un message tiré parmi
//    ceux qui la visent (simple, promo, sondage, séquence) ; une story peut s'ajouter.
//  - Tout part du compte Telegram de la modèle, dans les canaux suivis par Tracking qu'on a cochés pour elle (pas de bot).
//  - Un message publié ne revient pas tant qu'il est visible dans le canal, ni pendant N jours après sa suppression.
//  - Bienvenue : un message privé à chaque arrivée relevée par Tracking ; acceptation des demandes en attente (coupée par défaut).
//  - Échanges de pub : deux modèles postent la présentation l'une de l'autre avec un lien de suivi Tracking.
// La publication automatique est COUPÉE par défaut : rien ne part dans un vrai canal tant qu'on ne l'a pas allumée.
"use strict";
const fs = require("node:fs");
const bigInt = require("big-integer");
const { Api } = require("telegram");

const SCHEMA = `
create table if not exists pl_models (
  account_id int primary key references tg_accounts(id) on delete cascade,
  label text,
  paused boolean not null default false,
  channels int[] not null default '{}',
  contact_line text,
  contact_username text,
  contact_url text,
  welcome jsonb not null default '{}',
  position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists pl_bank (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  vault_id int not null references vault_items(id) on delete cascade,
  kind text not null,
  unique (account_id, vault_id, kind)
);
create table if not exists pl_messages (
  id serial primary key,
  type text not null,
  text text not null default '',
  moments text[] not null default '{}',
  models int[] not null default '{}',
  media text not null default 'none',
  poll jsonb,
  steps jsonb,
  active boolean not null default true,
  created_by_name text,
  created_at timestamptz not null default now()
);
create table if not exists pl_stories (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  vault_id int not null references vault_items(id) on delete cascade,
  caption text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists pl_posts (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  day date not null,
  moment text not null,
  at timestamptz not null,
  kind text not null default 'post',
  message_id int references pl_messages(id) on delete set null,
  story_id int references pl_stories(id) on delete set null,
  type text,
  text text,
  vault_id int,
  status text not null default 'planned',
  error text,
  sent_at timestamptz,
  sent jsonb,
  delete_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists pl_posts_day on pl_posts(day, account_id);
create index if not exists pl_posts_due on pl_posts(status, at);
create table if not exists pl_welcome_log (
  account_id int not null references tg_accounts(id) on delete cascade,
  user_id text not null,
  channel_ref int,
  status text not null,
  error text,
  at timestamptz not null default now(),
  primary key (account_id, user_id)
);
create table if not exists pl_promos (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  text text not null,
  vault_id int references vault_items(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists pl_swaps (
  id serial primary key,
  a int not null references tg_accounts(id) on delete cascade,
  b int not null references tg_accounts(id) on delete cascade,
  at timestamptz not null,
  delete_hours int not null default 24,
  status text not null default 'planned',
  error text,
  posts jsonb not null default '[]',
  created_by_name text,
  created_at timestamptz not null default now()
);
`;

const DEFAULTS = {
  auto: false,
  drawAt: "04:00",
  moments: [
    { key: "matin", name: "Matin", start: "05:00", end: "11:00", chance: 100 },
    { key: "midi", name: "Midi", start: "11:00", end: "15:00", chance: 100 },
    { key: "aprem", name: "Aprem", start: "15:00", end: "19:00", chance: 100 },
    { key: "soir", name: "Soir", start: "19:00", end: "05:00", chance: 100 },
  ],
  storyChance: 50,
  autoDeleteDays: 30,
  backAfterDays: 7,
  welcomeGapSec: 30,
  welcomeMaxDay: 150,
};
const TYPES = ["simple", "promo", "poll", "sequence"];
const BANK_KINDS = ["media", "voice", "round"];

// ---------- Heures dans le fuseau de l'agence ----------
function partsIn(tz, d = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { day: `${o.year}-${o.month}-${o.day}`, hm: `${o.hour}:${o.minute}` };
}
// « 2026-12-08 » + « 21:30 » dans le fuseau → instant UTC.
function at(tz, day, hm) {
  const [y, m, d] = day.split("-").map(Number), [h, mi] = hm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = partsIn(tz, new Date(guess));
  const [py, pm, pd] = p.day.split("-").map(Number), [ph, pmi] = p.hm.split(":").map(Number);
  const off = Date.UTC(py, pm - 1, pd, ph, pmi) - guess;
  return new Date(guess - off);
}
const addDays = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const mins = (hm) => { const [h, m] = String(hm).split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const hmOf = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clean = (s, n) => String(s ?? "").trim().slice(0, n);

module.exports = function planning({ sql, chat, vault, tracking }) {
  // ---------- Réglages ----------
  async function settings() {
    const [r] = await sql`select value from settings where key = 'planning'`.catch(() => []);
    const v = r?.value || {};
    return { ...DEFAULTS, ...v, moments: Array.isArray(v.moments) && v.moments.length ? v.moments : DEFAULTS.moments };
  }
  async function tz() {
    const [r] = await sql`select value from settings where key = 'agency'`.catch(() => []);
    return r?.value?.tz || "Europe/Paris";
  }
  async function saveSettings(b) {
    const cur = await settings();
    const next = { ...cur };
    if (b.auto !== undefined) next.auto = !!b.auto;
    if (b.drawAt !== undefined && /^\d\d:\d\d$/.test(b.drawAt)) next.drawAt = b.drawAt;
    if (Array.isArray(b.moments)) {
      const seen = new Set();
      next.moments = b.moments.slice(0, 8).map((m, i) => {
        let key = clean(m.key || m.name, 20).toLowerCase().normalize("NFD").replace(/[^\w]/g, "") || `m${i}`;
        while (seen.has(key)) key += "x";
        seen.add(key);
        if (!/^\d\d:\d\d$/.test(m.start) || !/^\d\d:\d\d$/.test(m.end)) throw new Error("Heures d’un moment invalides");
        return { key, name: clean(m.name, 20) || key, start: m.start, end: m.end, chance: Math.max(0, Math.min(100, Math.round(Number(m.chance) || 0))) };
      });
      if (!next.moments.length) throw new Error("Il faut au moins un moment");
    }
    for (const [k, lo, hi] of [["storyChance", 0, 100], ["autoDeleteDays", 0, 365], ["backAfterDays", 0, 365], ["welcomeGapSec", 10, 3600], ["welcomeMaxDay", 1, 1000]]) {
      if (b[k] !== undefined) next[k] = Math.max(lo, Math.min(hi, Math.round(Number(b[k]) || 0)));
    }
    await sql`insert into settings (key, value) values ('planning', ${sql.json(next)}) on conflict (key) do update set value = excluded.value`;
    return { ok: true, settings: next };
  }

  const seeAcc = (models, acc) => { if (models && !models.includes(Number(acc))) throw new Error("Cette modèle ne t’est pas attribuée"); };

  // ---------- Modèles ----------
  async function models(seen) {
    const accs = await sql`select a.id, a.name, a.first_name, a.username, a.status from tg_accounts a ${seen ? sql`where a.id = any(${seen}::int[])` : sql``} order by a.id`;
    const pm = await sql`select * from pl_models`;
    const chs = await sql`select id, account_id, title, username, members from trk_channels order by title`;
    const bank = await sql`select account_id, kind, count(*)::int as n from pl_bank group by 1, 2`;
    const stories = await sql`select account_id, count(*)::int as n from pl_stories where active group by 1`;
    const out = accs.map((a) => {
      const p = pm.find((x) => x.account_id === a.id);
      const name = p?.label || a.name || a.first_name || a.username || `Compte ${a.id}`;
      const mine = chs.filter((c) => c.account_id === a.id);
      const picked = (p?.channels || []).filter((id) => mine.some((c) => c.id === id));
      const b = Object.fromEntries(BANK_KINDS.map((k) => [k, bank.find((x) => x.account_id === a.id && x.kind === k)?.n || 0]));
      const problems = [];
      if (a.status !== "online") problems.push("compte déconnecté");
      if (!picked.length) problems.push("aucun canal coché");
      return {
        id: a.id, name, first: p?.label?.split(" ")[0] || a.first_name || name, username: a.username, status: a.status,
        on: !!p, paused: !!p?.paused, label: p?.label || "", position: p?.position ?? 0,
        channels: picked, allChannels: mine.map((c) => ({ id: c.id, title: c.title, username: c.username, members: c.members })),
        contactLine: p?.contact_line || "", contactUsername: p?.contact_username || "", contactUrl: p?.contact_url || "",
        welcome: p?.welcome || {}, bank: b, stories: stories.find((x) => x.account_id === a.id)?.n || 0,
        tone: !p ? "off" : problems.length ? (a.status !== "online" ? "bad" : "warn") : p.paused ? "warn" : "good", problems,
      };
    });
    return out.sort((x, y) => Number(y.on) - Number(x.on) || x.position - y.position || x.id - y.id);
  }
  async function modelOf(acc) {
    const [p] = await sql`select * from pl_models where account_id = ${acc}`;
    return p;
  }
  async function saveModel(acc, b, seen) {
    seeAcc(seen, acc);
    await sql`insert into pl_models (account_id) values (${acc}) on conflict do nothing`;
    const set = {};
    if (b.label !== undefined) set.label = clean(b.label, 40) || null;
    if (b.paused !== undefined) set.paused = !!b.paused;
    if (b.contactLine !== undefined) set.contact_line = clean(b.contactLine, 200) || null;
    if (b.contactUsername !== undefined) set.contact_username = clean(b.contactUsername, 40).replace(/^@/, "") || null;
    if (b.contactUrl !== undefined) {
      const u = clean(b.contactUrl, 200);
      if (u && !/^https?:\/\//.test(u) && !/^t\.me\//.test(u)) throw new Error("Le lien doit commencer par https:// ou t.me/");
      set.contact_url = u || null;
    }
    if (b.position !== undefined) set.position = Math.round(Number(b.position) || 0);
    if (Array.isArray(b.channels)) {
      const ok = await sql`select id from trk_channels where account_id = ${acc} and id = any(${b.channels.map(Number)}::int[])`;
      set.channels = ok.map((r) => r.id);
    }
    if (b.welcome && typeof b.welcome === "object") {
      const w = b.welcome;
      set.welcome = sql.json({
        dm: !!w.dm, text: clean(w.text, 1000), delayMin: Math.max(0, Math.min(1440, Math.round(Number(w.delayMin) || 0))),
        vaultId: Number(w.vaultId) || null, accept: !!w.accept,
      });
    }
    if (Object.keys(set).length) await sql`update pl_models set ${sql(set)} where account_id = ${acc}`;
    return { ok: true };
  }
  async function removeModel(acc, seen) {
    seeAcc(seen, acc);
    await sql`delete from pl_posts where account_id = ${acc} and status = 'planned'`;
    await sql`delete from pl_models where account_id = ${acc}`;
    return { ok: true };
  }
  async function bankList(acc, seen) {
    seeAcc(seen, acc);
    return { items: await sql`select b.id, b.kind, b.vault_id, v.kind as vkind, v.title, v.duration from pl_bank b join vault_items v on v.id = b.vault_id where b.account_id = ${acc} order by b.id desc` };
  }
  async function bankSet(acc, b, seen) {
    seeAcc(seen, acc);
    if (!BANK_KINDS.includes(b.kind)) throw new Error("Type inconnu");
    const ids = (Array.isArray(b.add) ? b.add : []).map(Number).filter(Boolean);
    if (ids.length) {
      const ok = await sql`select id, kind from vault_items where account_id = ${acc} and id = any(${ids}::int[])`;
      for (const v of ok) {
        if (b.kind === "voice" && v.kind !== "audio") continue;
        if (b.kind === "round" && v.kind !== "video") continue;
        if (b.kind === "media" && !["photo", "video"].includes(v.kind)) continue;
        await sql`insert into pl_bank (account_id, vault_id, kind) values (${acc}, ${v.id}, ${b.kind}) on conflict do nothing`;
      }
    }
    if (Number(b.remove)) await sql`delete from pl_bank where id = ${Number(b.remove)} and account_id = ${acc}`;
    return { ok: true };
  }

  // ---------- Messages ----------
  async function messages() {
    return { messages: await sql`select m.*, (select count(*)::int from pl_posts p where p.message_id = m.id and p.status = 'sent') as sent from pl_messages m order by m.id desc` };
  }
  function checkMsg(b, mom) {
    const type = TYPES.includes(b.type) ? b.type : "simple";
    const m = {
      type, text: clean(b.text, 4000),
      moments: (Array.isArray(b.moments) ? b.moments : []).filter((k) => mom.some((x) => x.key === k)),
      models: (Array.isArray(b.models) ? b.models : []).map(Number).filter(Boolean),
      media: ["none", "media", "voice", "round"].includes(b.media) ? b.media : "none",
      poll: null, steps: null, active: b.active !== false,
    };
    if (type === "poll") {
      const opts = (b.poll?.options || []).map((o) => clean(o, 100)).filter(Boolean).slice(0, 10);
      const q = clean(b.poll?.question || b.text, 255);
      if (!q) throw new Error("Écris la question du sondage");
      if (opts.length < 2) throw new Error("Un sondage a au moins deux réponses");
      m.poll = { question: q, options: opts, multiple: !!b.poll?.multiple };
      m.text = q;
      m.media = "none";
    } else if (type === "sequence") {
      const steps = (b.steps || []).slice(0, 10).map((s) => ({
        text: clean(s.text, 4000), media: ["none", "media", "voice", "round"].includes(s.media) ? s.media : "none",
        pause: Math.max(2, Math.min(600, Math.round(Number(s.pause) || 8))),
      })).filter((s) => s.text || s.media !== "none");
      if (steps.length < 2) throw new Error("Une séquence a au moins deux messages");
      m.steps = steps;
      m.text = steps.map((s) => s.text).filter(Boolean).join(" · ").slice(0, 4000);
      m.media = "none";
    } else if (!m.text && m.media === "none") throw new Error("Écris le message ou choisis un média");
    return m;
  }
  async function saveMessage(b, by) {
    const m = checkMsg(b, (await settings()).moments);
    const vals = { ...m, poll: m.poll ? sql.json(m.poll) : null, steps: m.steps ? sql.json(m.steps) : null };
    if (Number(b.id)) {
      await sql`update pl_messages set ${sql(vals)} where id = ${Number(b.id)}`;
      return { ok: true, id: Number(b.id) };
    }
    const [r] = await sql`insert into pl_messages ${sql({ ...vals, created_by_name: by?.name ?? null })} returning id`;
    return { ok: true, id: r.id };
  }
  async function removeMessage(id) {
    await sql`delete from pl_posts where message_id = ${Number(id)} and status = 'planned'`;
    await sql`delete from pl_messages where id = ${Number(id)}`;
    return { ok: true };
  }

  // ---------- Stories ----------
  async function stories(seen) {
    return { stories: await sql`select s.*, v.kind as vkind, v.title from pl_stories s join vault_items v on v.id = s.vault_id
      ${seen ? sql`where s.account_id = any(${seen}::int[])` : sql``} order by s.id desc` };
  }
  async function saveStory(b, seen) {
    const acc = Number(b.acc);
    seeAcc(seen, acc);
    if (Number(b.id)) {
      const [s] = await sql`select account_id from pl_stories where id = ${Number(b.id)}`;
      if (!s) throw new Error("Story introuvable");
      seeAcc(seen, s.account_id);
      if (b.remove) { await sql`delete from pl_stories where id = ${Number(b.id)}`; return { ok: true }; }
      await sql`update pl_stories set caption = ${clean(b.caption, 1000) || null}, active = ${b.active !== false} where id = ${Number(b.id)}`;
      return { ok: true };
    }
    const ids = (Array.isArray(b.vaultIds) ? b.vaultIds : [b.vaultId]).map(Number).filter(Boolean);
    const ok = await sql`select id from vault_items where account_id = ${acc} and id = any(${ids}::int[]) and kind in ('photo', 'video')`;
    if (!ok.length) throw new Error("Choisis une photo ou une vidéo de ses médias");
    for (const v of ok) await sql`insert into pl_stories (account_id, vault_id, caption) values (${acc}, ${v.id}, ${clean(b.caption, 1000) || null})`;
    return { ok: true };
  }

  // ---------- Tirage ----------
  const fill = (text, m) => String(text || "")
    .replaceAll("{NOM}", m.first).replaceAll("{PRENOM}", m.first)
    .replaceAll("{PSEUDO}", m.contactUsername ? "@" + m.contactUsername : "")
    .replaceAll("{CONTACT}", m.contactLine || "").replaceAll("{LIEN}", m.contactUrl || "");
  function render(msg, m) {
    let t = fill(msg.text, m);
    if (msg.type === "promo") t = [t, fill(m.contactLine || (m.contactUsername ? `📩 @${m.contactUsername}` : ""), m)].filter(Boolean).join("\n\n");
    return t;
  }
  async function eligible(m, moment, s, taken) {
    const all = await sql`select * from pl_messages where active and (cardinality(models) = 0 or ${m.id} = any(models))
      and (cardinality(moments) = 0 or ${moment} = any(moments))`;
    const busy = await sql`select distinct message_id from pl_posts where account_id = ${m.id} and message_id is not null and (
        status = 'planned' or (status = 'sent' and (deleted_at is null or deleted_at > now() - make_interval(days => ${s.backAfterDays}))))`;
    const no = new Set([...busy.map((r) => r.message_id), ...taken]);
    return all.filter((x) => {
      if (no.has(x.id)) return false;
      if (x.type === "promo" && !m.contactLine && !m.contactUsername) return false;
      const needs = [x.media, ...(x.steps || []).map((st) => st.media)].filter((k) => k !== "none");
      return needs.every((k) => m.bank[k] > 0);
    });
  }
  async function drawDay(acc, day, { replace = false } = {}) {
    const s = await settings(), zone = await tz();
    const m = (await models([acc]))[0];
    if (!m?.on) throw new Error("Cette modèle n’est pas dans la Planification");
    if (replace) await sql`delete from pl_posts where account_id = ${acc} and day = ${day} and status = 'planned'`;
    else {
      const [n] = await sql`select count(*)::int as n from pl_posts where account_id = ${acc} and day = ${day}`;
      if (n.n) return { ok: true, already: true };
    }
    const taken = [];
    let made = 0;
    const now = Date.now();
    for (const mo of s.moments) {
      if (Math.random() * 100 >= mo.chance) continue;
      const a = mins(mo.start), e0 = mins(mo.end), e = e0 <= a ? e0 + 1440 : e0;
      const t = a + Math.floor(Math.random() * Math.max(1, e - a));
      const when = at(zone, t >= 1440 ? addDays(day, 1) : day, hmOf(t));
      if (when.getTime() < now - 60_000) continue; // moment déjà passé
      const list = await eligible(m, mo.key, s, taken);
      if (!list.length) continue;
      const msg = pick(list);
      taken.push(msg.id);
      await sql`insert into pl_posts (account_id, day, moment, at, kind, message_id, type, text)
        values (${acc}, ${day}, ${mo.key}, ${when}, 'post', ${msg.id}, ${msg.type}, ${render(msg, m)})`;
      made++;
    }
    if (m.stories && Math.random() * 100 < s.storyChance) {
      const st = await sql`select s.* from pl_stories s where s.account_id = ${acc} and s.active
        and not exists (select 1 from pl_posts p where p.story_id = s.id and p.created_at > now() - make_interval(days => ${s.backAfterDays}))`;
      if (st.length) {
        const one = pick(st);
        const t = mins("10:00") + Math.floor(Math.random() * 600);
        const when = at(zone, day, hmOf(t));
        if (when.getTime() > now) {
          await sql`insert into pl_posts (account_id, day, moment, at, kind, story_id, type, text, vault_id)
            values (${acc}, ${day}, 'story', ${when}, 'story', ${one.id}, 'story', ${one.caption}, ${one.vault_id})`;
          made++;
        }
      }
    }
    return { ok: true, made };
  }
  // Simulation : tirer N jours sans rien écrire, pour vérifier les pourcentages.
  async function simulate(n = 50000) {
    const s = await settings();
    const hits = Object.fromEntries(s.moments.map((m) => [m.key, 0]));
    let total = 0;
    for (let i = 0; i < n; i++) for (const m of s.moments) if (Math.random() * 100 < m.chance) { hits[m.key]++; total++; }
    return { days: n, perDay: total / n, moments: s.moments.map((m) => ({ key: m.key, name: m.name, want: m.chance, got: Math.round((hits[m.key] / n) * 1000) / 10 })) };
  }

  // ---------- Planning ----------
  async function plan(seen, from) {
    const zone = await tz(), s = await settings();
    const today = partsIn(zone).day;
    const start = /^\d{4}-\d\d-\d\d$/.test(from || "") ? from : today;
    const end = addDays(start, 6);
    const posts = await sql`select p.*, p.day::text as day, m.type as mtype from pl_posts p left join pl_messages m on m.id = p.message_id
      where p.day between ${start} and ${end} ${seen ? sql`and p.account_id = any(${seen}::int[])` : sql``} order by p.at`;
    return { tz: zone, today, start, auto: s.auto, drawAt: s.drawAt, moments: s.moments, posts, models: (await models(seen)).filter((m) => m.on) };
  }
  async function postOf(id, seen) {
    const [p] = await sql`select *, day::text as day from pl_posts where id = ${Number(id)}`;
    if (!p) throw new Error("Post introuvable");
    seeAcc(seen, p.account_id);
    return p;
  }
  async function editPost(id, b, seen) {
    const p = await postOf(id, seen);
    if (p.status !== "planned") throw new Error("Ce post est déjà parti");
    if (b.remove) { await sql`update pl_posts set status = 'skipped', error = 'retiré à la main' where id = ${p.id}`; return { ok: true }; }
    const set = {};
    if (b.text !== undefined) set.text = clean(b.text, 4000);
    if (b.time && /^\d\d:\d\d$/.test(b.time)) set.at = at(await tz(), p.day, b.time);
    if (Object.keys(set).length) await sql`update pl_posts set ${sql(set)} where id = ${p.id}`;
    return { ok: true };
  }

  // ---------- Publication ----------
  const peer = (c) => new Api.InputPeerChannel({ channelId: bigInt(c.channel_id), accessHash: bigInt(c.access_hash) });
  async function fileOf(acc, kind) {
    const rows = await sql`select vault_id from pl_bank where account_id = ${acc} and kind = ${kind}`;
    if (!rows.length) throw new Error("Aucun média de ce type dans sa banque");
    const it = await vault.item(acc, pick(rows).vault_id);
    if (!fs.existsSync(it.path)) throw new Error("Fichier du média introuvable");
    return it;
  }
  async function sendOne(client, acc, c, { text, media, poll, vaultId }) {
    if (poll) {
      const m = await client.invoke(new Api.messages.SendMedia({
        peer: peer(c), message: "", randomId: bigInt(Math.floor(Math.random() * 1e15)),
        media: new Api.InputMediaPoll({ poll: new Api.Poll({ id: bigInt(Math.floor(Math.random() * 1e15)), question: new Api.TextWithEntities({ text: poll.question, entities: [] }),
          answers: poll.options.map((o, i) => new Api.PollAnswer({ text: new Api.TextWithEntities({ text: o, entities: [] }), option: Buffer.from([i]) })), multipleChoice: !!poll.multiple }) }),
      }));
      const u = (m.updates || []).find((x) => x.message?.id);
      return u ? u.message.id : null;
    }
    if (vaultId || (media && media !== "none")) {
      const it = vaultId ? await vault.item(acc, vaultId) : await fileOf(acc, media);
      const r = await client.sendFile(peer(c), { file: it.path, caption: text || undefined, voiceNote: media === "voice", videoNote: media === "round", workers: 2 });
      return r.id;
    }
    const r = await client.sendMessage(peer(c), { message: text });
    return r.id;
  }
  async function publish(p, { force = false } = {}) {
    const s = await settings();
    const [m] = await sql`select * from pl_models where account_id = ${p.account_id}`;
    if (!m) throw new Error("Modèle retirée de la Planification");
    if (!force && (m.paused || !s.auto)) return;
    const [lock] = await sql`update pl_posts set status = 'sending' where id = ${p.id} and status = 'planned' returning id`;
    if (!lock) return;
    const sent = [];
    try {
      const client = chat.clientOf(p.account_id);
      if (p.kind === "story") {
        const it = await vault.item(p.account_id, p.vault_id);
        const file = await client.uploadFile({ file: new (require("telegram/client/uploads").CustomFile)(it.path.split("/").pop(), fs.statSync(it.path).size, it.path), workers: 2 });
        const media = it.kind === "video"
          ? new Api.InputMediaUploadedDocument({ file, mimeType: it.mime || "video/mp4", attributes: [new Api.DocumentAttributeVideo({ duration: it.duration || 10, w: it.width || 720, h: it.height || 1280, supportsStreaming: true })] })
          : new Api.InputMediaUploadedPhoto({ file });
        await client.invoke(new Api.stories.SendStory({ peer: new Api.InputPeerSelf(), media, caption: p.text || undefined, privacyRules: [new Api.InputPrivacyValueAllowAll()], randomId: bigInt(Math.floor(Math.random() * 1e15)), period: 86400 }));
        sent.push({ story: true });
      } else {
        const chs = await sql`select * from trk_channels where id = any(${m.channels}::int[]) and account_id = ${p.account_id}`;
        if (!chs.length) throw new Error("Aucun canal coché pour cette modèle");
        const [msg] = p.message_id ? await sql`select * from pl_messages where id = ${p.message_id}` : [null];
        const mv = (await models([p.account_id]))[0];
        for (const c of chs) {
          const ids = [];
          if (msg?.type === "sequence") {
            for (const [i, st] of msg.steps.entries()) {
              if (i) await new Promise((ok) => setTimeout(ok, st.pause * 1000));
              ids.push(await sendOne(client, p.account_id, c, { text: fill(st.text, mv), media: st.media }));
            }
          } else if (msg?.type === "poll") ids.push(await sendOne(client, p.account_id, c, { poll: msg.poll }));
          else ids.push(await sendOne(client, p.account_id, c, { text: p.text, media: msg?.media, vaultId: p.vault_id }));
          sent.push({ channel: c.id, ids: ids.filter(Boolean).map(Number) });
        }
      }
      const del = s.autoDeleteDays > 0 && p.kind !== "story" ? new Date(Date.now() + s.autoDeleteDays * 86400000) : null;
      await sql`update pl_posts set status = 'sent', sent_at = now(), sent = ${sql.json(sent)}, delete_at = ${del}, error = null where id = ${p.id}`;
    } catch (e) {
      await sql`update pl_posts set status = 'failed', error = ${chat.human ? chat.human(e) : String(e?.errorMessage || e?.message)}, sent = ${sql.json(sent)} where id = ${p.id}`;
    }
  }
  async function publishNow(id, seen) {
    const p = await postOf(id, seen);
    if (p.status === "failed") await sql`update pl_posts set status = 'planned' where id = ${p.id}`;
    else if (p.status !== "planned") throw new Error("Ce post est déjà parti");
    await publish({ ...p, status: "planned" }, { force: true });
    const [r] = await sql`select status, error from pl_posts where id = ${p.id}`;
    if (r.status !== "sent") throw new Error(r.error || "Pas parti");
    return { ok: true };
  }
  // « Publier maintenant » : le prochain post prévu de la modèle part tout de suite.
  async function publishNext(acc, seen) {
    seeAcc(seen, acc);
    const [p] = await sql`select * from pl_posts where account_id = ${acc} and status = 'planned' and kind = 'post' order by at limit 1`;
    if (!p) throw new Error("Aucun post prévu pour cette modèle : tire d’abord sa journée");
    return publishNow(p.id, seen);
  }
  async function unpublish(p) {
    const client = chat.clientOf(p.account_id);
    for (const s of p.sent || []) {
      if (!s.channel || !s.ids?.length) continue;
      const [c] = await sql`select * from trk_channels where id = ${s.channel}`;
      if (c) await client.invoke(new Api.channels.DeleteMessages({ channel: new Api.InputChannel({ channelId: bigInt(c.channel_id), accessHash: bigInt(c.access_hash) }), id: s.ids }));
    }
    await sql`update pl_posts set deleted_at = now() where id = ${p.id}`;
  }
  async function deletePosted(id, seen) {
    const p = await postOf(id, seen);
    if (p.status !== "sent" || p.deleted_at) throw new Error("Rien à supprimer dans le canal");
    await unpublish(p);
    return { ok: true };
  }

  // ---------- Bienvenue ----------
  async function welcomeTick() {
    const s = await settings();
    const rows = await sql`select * from pl_models where (welcome->>'dm')::boolean or (welcome->>'accept')::boolean`;
    for (const m of rows) {
      const w = m.welcome || {};
      let client;
      try { client = chat.clientOf(m.account_id); } catch { continue; }
      if (w.accept) {
        const chs = await sql`select * from trk_channels where account_id = ${m.account_id} and pending > 0`;
        for (const c of chs) {
          await client.invoke(new Api.messages.HideAllChatJoinRequests({ peer: peer(c), approved: true })).catch((e) => console.error("bienvenue accepter", c.id, e?.errorMessage || e?.message));
          await sql`update trk_channels set pending = 0 where id = ${c.id}`;
        }
      }
      if (!w.dm || !clean(w.text, 1000)) continue;
      const [d] = await sql`select count(*)::int as n from pl_welcome_log where account_id = ${m.account_id} and status = 'sent' and at > now() - interval '1 day'`;
      if (d.n >= s.welcomeMaxDay) continue;
      const [last] = await sql`select max(at) as t from pl_welcome_log where account_id = ${m.account_id} and status = 'sent'`;
      if (last?.t && Date.now() - new Date(last.t).getTime() < s.welcomeGapSec * 1000) continue;
      const [j] = await sql`select e.user_id, e.channel_ref, p.access_hash, p.first_name from trk_events e
        join trk_channels c on c.id = e.channel_ref and c.account_id = ${m.account_id}
        left join trk_people p on p.account_id = c.account_id and p.user_id = e.user_id
        where e.kind = 'join' and e.at > now() - interval '1 day' and e.at < now() - make_interval(mins => ${Number(w.delayMin) || 0})
          and e.at > ${m.created_at}
          and not exists (select 1 from pl_welcome_log l where l.account_id = c.account_id and l.user_id = e.user_id)
        order by e.at limit 1`;
      if (!j) continue;
      if (!j.access_hash) {
        await sql`insert into pl_welcome_log (account_id, user_id, channel_ref, status, error) values (${m.account_id}, ${j.user_id}, ${j.channel_ref}, 'skipped', 'profil non lisible') on conflict do nothing`;
        continue;
      }
      const mv = (await models([m.account_id]))[0];
      const text = fill(w.text, mv).replaceAll("{FAN}", j.first_name || "");
      try {
        const to = new Api.InputPeerUser({ userId: bigInt(j.user_id), accessHash: bigInt(j.access_hash) });
        if (w.vaultId) {
          const it = await vault.item(m.account_id, w.vaultId);
          await client.sendFile(to, { file: it.path, caption: text, workers: 2 });
        } else await client.sendMessage(to, { message: text });
        await sql`insert into pl_welcome_log (account_id, user_id, channel_ref, status) values (${m.account_id}, ${j.user_id}, ${j.channel_ref}, 'sent') on conflict do nothing`;
      } catch (e) {
        await sql`insert into pl_welcome_log (account_id, user_id, channel_ref, status, error) values (${m.account_id}, ${j.user_id}, ${j.channel_ref}, 'failed', ${String(e?.errorMessage || e?.message).slice(0, 200)}) on conflict do nothing`;
      }
    }
  }
  async function welcomeLog(seen) {
    return { log: await sql`select l.*, p.first_name, p.username, c.title as channel from pl_welcome_log l
      left join trk_people p on p.account_id = l.account_id and p.user_id = l.user_id left join trk_channels c on c.id = l.channel_ref
      ${seen ? sql`where l.account_id = any(${seen}::int[])` : sql``} order by l.at desc limit 100` };
  }

  // ---------- Échanges de pub ----------
  async function promos(seen) {
    return {
      promos: await sql`select * from pl_promos ${seen ? sql`where account_id = any(${seen}::int[])` : sql``} order by id desc`,
      swaps: await sql`select * from pl_swaps ${seen ? sql`where a = any(${seen}::int[]) or b = any(${seen}::int[])` : sql``} order by at desc limit 100`,
    };
  }
  async function savePromo(b, seen) {
    if (Number(b.id)) {
      const [p] = await sql`select account_id from pl_promos where id = ${Number(b.id)}`;
      if (!p) throw new Error("Message introuvable");
      seeAcc(seen, p.account_id);
      if (b.remove) { await sql`delete from pl_promos where id = ${Number(b.id)}`; return { ok: true }; }
      await sql`update pl_promos set text = ${clean(b.text, 3000)}, vault_id = ${Number(b.vaultId) || null} where id = ${Number(b.id)}`;
      return { ok: true };
    }
    const acc = Number(b.acc);
    seeAcc(seen, acc);
    if (!clean(b.text, 3000)) throw new Error("Écris le message de présentation");
    await sql`insert into pl_promos (account_id, text, vault_id) values (${acc}, ${clean(b.text, 3000)}, ${Number(b.vaultId) || null})`;
    return { ok: true };
  }
  async function launchSwap(b, seen, by) {
    const a = Number(b.a), c = Number(b.b);
    if (!a || !c || a === c) throw new Error("Choisis deux modèles différentes");
    seeAcc(seen, a); seeAcc(seen, c);
    for (const x of [a, c]) {
      const [p] = await sql`select 1 from pl_promos where account_id = ${x} limit 1`;
      if (!p) throw new Error("Chaque modèle a besoin d’un message de présentation (onglet Messages)");
      const [m] = await sql`select channels from pl_models where account_id = ${x}`;
      if (!m?.channels?.length) throw new Error("Chaque modèle doit avoir au moins un canal coché (page Modèles)");
    }
    const when = b.at ? new Date(b.at) : new Date();
    if (Number.isNaN(when.getTime())) throw new Error("Date invalide");
    const [r] = await sql`insert into pl_swaps (a, b, at, delete_hours, created_by_name) values (${a}, ${c}, ${when}, ${Math.max(0, Math.min(720, Math.round(Number(b.deleteHours) || 0)))}, ${by?.name ?? null}) returning id`;
    return { ok: true, id: r.id };
  }
  async function cancelSwap(id, seen) {
    const [s] = await sql`select * from pl_swaps where id = ${Number(id)}`;
    if (!s) throw new Error("Échange introuvable");
    seeAcc(seen, s.a); seeAcc(seen, s.b);
    if (s.status === "planned") await sql`update pl_swaps set status = 'cancelled' where id = ${s.id}`;
    else if (s.status === "sent") await removeSwap(s);
    return { ok: true };
  }
  async function runSwap(s) {
    const [lock] = await sql`update pl_swaps set status = 'sending' where id = ${s.id} and status = 'planned' returning id`;
    if (!lock) return;
    const posts = [];
    try {
      for (const [poster, star] of [[s.a, s.b], [s.b, s.a]]) {
        const [pm] = await sql`select * from pl_models where account_id = ${poster}`;
        const [sm] = await sql`select * from pl_models where account_id = ${star}`;
        const [promo] = await sql`select * from pl_promos where account_id = ${star} order by random() limit 1`;
        const [names] = await sql`select coalesce(nullif(${pm.label || ''}, ''), name, first_name, username) as n from tg_accounts where id = ${poster}`;
        // Lien de suivi sur le premier canal de la modèle présentée : les arrivées sont comptées dans Tracking.
        const link = await tracking.createChannelLink({ channel: sm.channels[0], name: `Échange ${names?.n || poster}`.slice(0, 32), source: "telegram", request: false, publisher: names?.n || "" }, null, { name: "Échange de pub" });
        const client = chat.clientOf(poster);
        const chs = await sql`select * from trk_channels where id = any(${pm.channels}::int[])`;
        for (const c of chs) {
          const text = [promo.text, link.url].join("\n\n");
          const id = promo.vault_id
            ? (await client.sendFile(peer(c), { file: (await vault.item(star, promo.vault_id)).path, caption: text, workers: 2 })).id
            : (await client.sendMessage(peer(c), { message: text })).id;
          posts.push({ poster, star, channel: c.id, id: Number(id), link: link.id });
        }
      }
      await sql`update pl_swaps set status = 'sent', posts = ${sql.json(posts)}, error = null where id = ${s.id}`;
    } catch (e) {
      await sql`update pl_swaps set status = 'failed', posts = ${sql.json(posts)}, error = ${String(e?.errorMessage || e?.message).slice(0, 300)} where id = ${s.id}`;
    }
  }
  async function removeSwap(s) {
    for (const p of s.posts || []) {
      const [c] = await sql`select * from trk_channels where id = ${p.channel}`;
      if (!c) continue;
      await chat.clientOf(p.poster).invoke(new Api.channels.DeleteMessages({ channel: new Api.InputChannel({ channelId: bigInt(c.channel_id), accessHash: bigInt(c.access_hash) }), id: [p.id] })).catch(() => {});
    }
    await sql`update pl_swaps set status = 'done' where id = ${s.id}`;
  }
  // Suivi : vues des posts (relues à la demande) et arrivées par le lien de suivi.
  async function swapStats(id, seen) {
    const [s] = await sql`select * from pl_swaps where id = ${Number(id)}`;
    if (!s) throw new Error("Échange introuvable");
    seeAcc(seen, s.a); seeAcc(seen, s.b);
    const out = [];
    for (const p of s.posts || []) {
      let views = null;
      const [c] = await sql`select * from trk_channels where id = ${p.channel}`;
      try {
        const r = await chat.clientOf(p.poster).invoke(new Api.messages.GetMessagesViews({ peer: peer(c), id: [p.id], increment: false }));
        views = r.views?.[0]?.views ?? null;
      } catch {}
      const [l] = await sql`select usage, requested from trk_links where id = ${p.link}`;
      const [j] = await sql`select count(*)::int as n from trk_events where link_id = ${p.link} and kind = 'join'`;
      out.push({ ...p, channelTitle: c?.title, views, joins: Math.max(l?.usage || 0, j?.n || 0) });
    }
    return { posts: out };
  }

  // ---------- Chaque minute ----------
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const s = await settings(), zone = await tz();
      const now = partsIn(zone);
      // Tirage du jour à l'heure réglée (une seule fois par jour et par modèle).
      if (mins(now.hm) >= mins(s.drawAt)) {
        const ms = await sql`select account_id from pl_models where not paused`;
        for (const m of ms) await drawDay(m.account_id, now.day).catch((e) => console.error("planning tirage", m.account_id, e?.message));
      }
      if (s.auto) {
        const due = await sql`select * from pl_posts where status = 'planned' and at <= now() and at > now() - interval '3 hours' order by at limit 10`;
        for (const p of due) await publish(p).catch((e) => console.error("planning publier", p.id, e?.message));
        await sql`update pl_posts set status = 'skipped', error = 'heure passée (publication coupée ou compte absent)' where status = 'planned' and at <= now() - interval '3 hours'`;
      }
      const old = await sql`select * from pl_posts where status = 'sent' and delete_at <= now() and deleted_at is null limit 20`;
      for (const p of old) await unpublish(p).catch((e) => console.error("planning auto-delete", p.id, e?.errorMessage || e?.message));
      const swaps = await sql`select * from pl_swaps where status = 'planned' and at <= now()`;
      for (const w of swaps) await runSwap(w);
      const ends = await sql`select * from pl_swaps where status = 'sent' and delete_hours > 0 and at + make_interval(hours => delete_hours) <= now()`;
      for (const w of ends) await removeSwap(w).catch(() => {});
      await welcomeTick().catch((e) => console.error("bienvenue", e?.message));
    } finally {
      busy = false;
    }
  }

  return {
    SCHEMA, settings, saveSettings, models, saveModel, removeModel, bankList, bankSet, messages, saveMessage, removeMessage,
    stories, saveStory, drawDay, simulate, plan, editPost, publishNow, publishNext, deletePosted, welcomeLog,
    promos, savePromo, launchSwap, cancelSwap, swapStats, tick,
  };
};
