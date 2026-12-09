// Règles de l'agence (Gestion → Agence et Mots-clés), appliquées par le service au moment d'envoyer ou de recevoir :
// rythme d'envoi des chatteurs, filigrane sur les photos, mots interdits, alertes sur les mots des fans.
// Les réglages vivent dans la table « settings » du site (clés « agency » et « keywords »).
"use strict";

const SCHEMA = `
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
create table if not exists tg_alerts (
  id serial primary key,
  kind text not null,
  account_id int,
  user_id text,
  word text,
  text text,
  by_id int,
  by_name text,
  created_at timestamptz not null default now(),
  seen boolean not null default false
);
create index if not exists tg_alerts_at on tg_alerts(created_at desc);
alter table tg_fans add column if not exists alert_word text;
alter table tg_fans add column if not exists alert_at timestamptz;
`;

const AGENCY = { tz: "Europe/Paris", pace: { enabled: false, perMin: 8, mode: "pause" }, watermark: { enabled: false, style: "tile" } };
const KEYWORDS = { forbidden: [], alerts: [], webhook: "" };
const PAUSES = [5, 15, 60]; // minutes : 1re, 2e, 3e fois (et plus) sur 24 h

// « Appel », « appel » et « APPÉL » sont le même mot ; on cherche le mot entier, pas un bout d'un autre mot.
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function findWord(text, words) {
  const t = " " + norm(text).replace(/[^a-z0-9]+/g, " ") + " ";
  for (const w of words) {
    const n = norm(w).replace(/[^a-z0-9]+/g, " ").trim();
    if (!n) continue;
    // « snap* » : tout mot qui commence par snap (snap, snapchat…).
    if (/\*\s*$/.test(w) ? t.includes(" " + n) : t.includes(" " + n + " ")) return w.replace(/\*\s*$/, "");
  }
  return null;
}

module.exports = function rules({ sql }) {
  let cache = null, cachedAt = 0;
  async function conf() {
    if (cache && Date.now() - cachedAt < 15_000) return cache;
    const rows = await sql`select key, value from settings where key in ('agency', 'keywords')`.catch(() => []);
    const get = (k) => rows.find((r) => r.key === k)?.value || {};
    const a = get("agency"), k = get("keywords");
    cache = {
      agency: { ...AGENCY, ...a, pace: { ...AGENCY.pace, ...a.pace }, watermark: { ...AGENCY.watermark, ...a.watermark } },
      keywords: { ...KEYWORDS, ...k },
    };
    cachedAt = Date.now();
    return cache;
  }
  const reload = () => { cache = null; };

  // ---------- Mots interdits (texte et légendes envoyés par l'équipe) ----------
  async function checkText(text) {
    if (!text) return;
    const { keywords } = await conf();
    const w = findWord(text, keywords.forbidden || []);
    if (w) throw new Error(`Mot interdit : « ${w} ». Reformule le message.`);
  }

  // ---------- Rythme d'envoi : nombre de fans différents par minute et par chatteur ----------
  const sent = new Map(); // id du chatteur -> Map(fan -> dernier envoi)
  const strikes = new Map(); // id -> dates des dépassements
  const paused = new Map(); // id -> { until, name, minutes }
  const warned = new Map(); // id -> dernière alerte (mode « alerte seulement »)

  async function pace(by, acc, uid) {
    if (!by?.id) return;
    const { agency } = await conf();
    const p = paused.get(by.id);
    if (p && p.until > Date.now()) {
      const at = new Date(p.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: agency.tz || "Europe/Paris" });
      throw new Error(`Pause de ${p.minutes} min : trop de fans différents en une minute. Reprise à ${at}.`);
    }
    if (p) paused.delete(by.id);
    if (!agency.pace.enabled) return;
    const key = acc + ":" + uid;
    const m = sent.get(by.id) ?? new Map();
    sent.set(by.id, m);
    for (const [k, t] of m) if (Date.now() - t > 60_000) m.delete(k);
    const limit = Math.max(1, Number(agency.pace.perMin) || 8);
    if (!m.has(key) && m.size >= limit) {
      if (agency.pace.mode === "alert") {
        if (Date.now() - (warned.get(by.id) || 0) > 10 * 60_000) {
          warned.set(by.id, Date.now());
          await alert({ kind: "pace", by, text: `${by.name} écrit à plus de ${limit} fans différents par minute.` });
        }
      } else {
        const list = (strikes.get(by.id) || []).filter((t) => Date.now() - t < 24 * 3600_000);
        list.push(Date.now());
        strikes.set(by.id, list);
        const minutes = PAUSES[Math.min(list.length, PAUSES.length) - 1];
        paused.set(by.id, { until: Date.now() + minutes * 60_000, name: by.name, minutes });
        await alert({ kind: "pace", by, text: `${by.name} mis en pause ${minutes} min : plus de ${limit} fans différents en une minute.` });
        throw new Error(`Pause de ${minutes} min : tu as écrit à plus de ${limit} fans différents en une minute.`);
      }
    }
    m.set(key, Date.now());
  }
  function pacing() {
    const out = [];
    for (const [id, p] of paused) if (p.until > Date.now()) out.push({ id, name: p.name, until: new Date(p.until).toISOString(), minutes: p.minutes });
    return out;
  }
  function unpause(id) {
    paused.delete(Number(id));
    strikes.delete(Number(id));
    return { ok: true };
  }

  // ---------- Alertes (mots des fans, rythme) : dans Mello, et sur Discord si un webhook est réglé ----------
  async function alert({ kind, acc = null, uid = null, word = null, text = null, by = null, fan = null, model = null }) {
    await sql`insert into tg_alerts (kind, account_id, user_id, word, text, by_id, by_name)
      values (${kind}, ${acc}, ${uid}, ${word}, ${text ? String(text).slice(0, 500) : null}, ${by?.id ?? null}, ${by?.name ?? null})`;
    const { keywords } = await conf();
    const hook = String(keywords.webhook || "");
    if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(hook)) return;
    const site = process.env.PUBLIC_URL || "https://mellocrm.fun";
    const content = kind === "keyword"
      ? `🔔 **${model || "Modèle"}** · ${fan || "un fan"} a écrit « ${word} » :\n> ${String(text || "").slice(0, 300).replace(/\n/g, "\n> ")}\n${site}/conversations?c=${acc}:${uid}`
      : `⏱️ ${text}`;
    fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(10_000) }).catch(() => {});
  }

  // Un fan écrit : on cherche les mots d'alerte (une seule alerte par fan et par mot toutes les 10 min).
  async function incoming(acc, uid, text) {
    if (!text) return;
    const { keywords } = await conf();
    const word = findWord(text, keywords.alerts || []);
    if (!word) return;
    const [dup] = await sql`select 1 from tg_alerts where kind = 'keyword' and account_id = ${acc} and user_id = ${uid} and word = ${word} and created_at > now() - interval '10 minutes'`;
    await sql`update tg_fans set alert_word = ${word}, alert_at = now() where account_id = ${acc} and user_id = ${uid}`;
    if (dup) return;
    const [f] = await sql`select f.first_name, f.last_name, f.username, a.name as model from tg_fans f join tg_accounts a on a.id = f.account_id where f.account_id = ${acc} and f.user_id = ${uid}`;
    const fan = f ? [f.first_name, f.last_name].filter(Boolean).join(" ") || (f.username ? "@" + f.username : null) : null;
    await alert({ kind: "keyword", acc, uid, word, text, fan, model: f?.model });
  }

  // Test du webhook depuis l'écran Mots-clés (c'est l'admin qui clique).
  async function testHook(url) {
    if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(String(url || ""))) throw new Error("Ce n’est pas un lien de webhook Discord.");
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: "✅ Mello : les alertes de mots-clés arriveront ici.", allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error("Discord refuse (" + r.status + ")");
    return { ok: true };
  }

  // ---------- Filigrane : le pseudo et l'ID du fan incrustés dans chaque photo envoyée ----------
  // Rend { buf, ext, type } pour une photo marquée, ou null (réglage coupé, vidéo, vocal…) : on envoie alors l'original.
  let sharp = null;
  try { sharp = require("sharp"); } catch {}
  async function watermark(buf, f) {
    const { agency } = await conf();
    if (!agency.watermark.enabled || !sharp || !buf?.length) return null;
    let meta;
    try { meta = await sharp(buf).metadata(); } catch { return null; }
    if (!["jpeg", "png", "webp"].includes(meta.format)) return null;
    const img = sharp(buf).rotate();
    const { width: w0, height: h0 } = meta;
    const turned = (meta.orientation || 1) >= 5;
    const w = turned ? h0 : w0, h = turned ? w0 : h0;
    const label = ((f.username ? "@" + f.username : [f.first_name, f.last_name].filter(Boolean).join(" ") || "fan") + " · " + f.user_id)
      .replace(/[<>&"']/g, "");
    const size = Math.max(14, Math.round(Math.min(w, h) * 0.035));
    let svg;
    if (agency.watermark.style === "tile") {
      const step = size * 14;
      let marks = "";
      for (let y = -h; y < h * 2; y += size * 7) for (let x = -w; x < w * 2; x += step) marks += `<text x="${x}" y="${y}">${label}</text>`;
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g transform="rotate(-30 ${w / 2} ${h / 2})" font-family="DejaVu Sans, sans-serif" font-size="${size}" fill="#fff" fill-opacity="0.16" stroke="#000" stroke-opacity="0.12" stroke-width="1">${marks}</g></svg>`;
    } else {
      const pad = Math.round(size * 0.8);
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="${w - pad}" y="${h - pad}" text-anchor="end" font-family="DejaVu Sans, sans-serif" font-size="${size}" fill="#fff" fill-opacity="0.75" stroke="#000" stroke-opacity="0.25" stroke-width="${Math.max(1, size / 14)}" paint-order="stroke">${label}</text></svg>`;
    }
    const out = img.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]);
    if (meta.format === "png") return { buf: await out.png().toBuffer(), ext: "png", type: "image/png" };
    return { buf: await out.jpeg({ quality: 90 }).toBuffer(), ext: "jpg", type: "image/jpeg" };
  }

  return { SCHEMA, conf, reload, checkText, pace, pacing, unpause, incoming, testHook, watermark, alert };
};
