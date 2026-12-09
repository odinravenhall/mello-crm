// Tracking → Réglages, comme Moby : alertes Telegram par le bot de l'agence (jeton chiffré, jamais réaffiché),
// et liaison automatique des fans au CRM (la fiche montre d'où vient le fan).
"use strict";

module.exports = function trkset({ sql, chat, botApi, seal, open }) {
  const KEY = "trk_settings";
  async function raw() {
    const [r] = await sql`select value from settings where key = ${KEY}`;
    return { enabled: false, chat: "", onError: true, onSale: true, linkFans: true, ...(r?.value || {}) };
  }
  async function store(v) {
    await sql`insert into settings (key, value) values (${KEY}, ${sql.json(v)}) on conflict (key) do update set value = excluded.value`;
  }
  async function get() {
    const v = await raw();
    const [c] = await sql`select count(*)::int as n, count(*) filter (where error is not null)::int as bad, max(synced_at) as last from trk_channels`.catch(() => [{ n: 0, bad: 0, last: null }]);
    return { enabled: !!v.enabled, chat: v.chat || "", hasToken: !!v.token_enc, bot: v.bot || null, onError: v.onError !== false, onSale: v.onSale !== false, linkFans: v.linkFans !== false, channels: c };
  }
  async function save(b) {
    const v = await raw();
    if (typeof b.token === "string" && b.token.trim()) {
      const t = b.token.trim();
      if (!/^\d+:[\w-]{30,}$/.test(t)) throw new Error("Jeton invalide (il ressemble à 123456789:AA…)");
      const me = await botApi(t, "getMe").catch(() => { throw new Error("Telegram refuse ce jeton."); });
      v.token_enc = seal(t);
      v.bot = me.username;
    }
    if (b.clearToken) { delete v.token_enc; delete v.bot; v.enabled = false; }
    if ("chat" in b) {
      const c = String(b.chat || "").trim();
      if (c && !/^-?\d{3,20}$/.test(c)) throw new Error("Identifiant de conversation invalide (des chiffres, ex. 123456789 ou -1001234567890)");
      v.chat = c;
    }
    for (const k of ["enabled", "onError", "onSale", "linkFans"]) if (k in b) v[k] = !!b[k];
    if (v.enabled && (!v.token_enc || !v.chat)) throw new Error("Pour activer les alertes, donne le jeton du bot et l’identifiant de la conversation.");
    await store(v);
    return get();
  }
  async function say(text, v) {
    v = v || (await raw());
    if (!v.token_enc || !v.chat) throw new Error("Jeton ou conversation manquant");
    await botApi(open(v.token_enc), "sendMessage", { chat_id: v.chat, text, disable_web_page_preview: true });
  }
  async function test() {
    await say("✅ Mello : les alertes du Tracking arrivent bien ici.");
    return { ok: true };
  }
  async function alert(kind, text) {
    const v = await raw();
    if (!v.enabled || (kind === "error" && v.onError === false) || (kind === "sale" && v.onSale === false)) return;
    await say(text, v).catch((e) => console.error("alerte tracking", e?.message));
  }

  // Une vente d'un fan venu par un lien de tracking.
  chat.hooks.paid.push(async (acc, ppvId) => {
    const [r] = await sql`select p.stars, a.name as model, l.name as link,
        coalesce(nullif(concat_ws(' ', f.first_name, f.last_name), ''), '@' || f.username, 'Un fan') as fan
      from tg_ppv p join tg_accounts a on a.id = p.account_id
      join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
      join trk_links l on l.id = f.src_link_id where p.id = ${ppvId}`.catch(() => []);
    if (r) await alert("sale", `💸 ${r.fan} a payé ${r.stars} ⭐ (${r.model}) — venu par le lien « ${r.link} »`);
  });

  // Un canal qui ne se synchronise plus (le compte n'y est plus admin, canal supprimé…) : une alerte par erreur.
  const told = new Map();
  async function watch() {
    const rows = await sql`select id, title, error from trk_channels where error is not null`.catch(() => []);
    const now = new Set();
    for (const c of rows) {
      now.add(c.id);
      if (told.get(c.id) === c.error) continue;
      told.set(c.id, c.error);
      await alert("error", `⚠️ Tracking : le canal « ${c.title || c.id} » ne se synchronise plus.\n${c.error}`);
    }
    for (const id of told.keys()) if (!now.has(id)) told.delete(id);
  }

  return { get, save, test, watch, raw };
};
