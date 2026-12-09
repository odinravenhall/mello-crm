// Conversations, comme Moby : traduction des messages (fan → français, et ce qu'on écrit → langue du fan)
// et GIF (tendances via le bot @gif de Telegram, et GIF enregistrés du compte). Aucune clé à fournir.
"use strict";
const crypto = require("node:crypto");
const { Api } = require("telegram");

module.exports = function extras({ chat }) {
  // ---------- Traduction (service Google gratuit, sans clé) ----------
  const tCache = new Map();
  async function one(text, to) {
    const k = to + "\u0000" + text;
    if (tCache.has(k)) return tCache.get(k);
    const u = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=" + encodeURIComponent(to) + "&q=" + encodeURIComponent(text);
    const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("La traduction ne répond pas (" + r.status + ")");
    const j = await r.json();
    const out = { text: (j?.[0] || []).map((x) => x?.[0] || "").join(""), from: String(j?.[2] || "") };
    if (tCache.size > 5000) tCache.delete(tCache.keys().next().value);
    tCache.set(k, out);
    return out;
  }
  async function translate(b) {
    const to = /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(String(b.to || "")) ? String(b.to) : "fr";
    const texts = (Array.isArray(b.texts) ? b.texts : []).map((t) => String(t || "").slice(0, 3000)).slice(0, 40);
    const items = [];
    for (let i = 0; i < texts.length; i += 6) {
      items.push(...(await Promise.all(texts.slice(i, i + 6).map((t) => (t.trim() ? one(t, to) : { text: "", from: "" })))));
    }
    return { items };
  }

  // ---------- GIF ----------
  const gifs = new Map(); // clé → { acc, doc?, url?, thumb? }
  const keep = (v) => {
    const k = crypto.randomBytes(8).toString("hex");
    if (gifs.size > 3000) gifs.delete(gifs.keys().next().value);
    gifs.set(k, v);
    return k;
  };
  const size = (doc) => {
    const a = (doc.attributes || []).find((x) => x instanceof Api.DocumentAttributeVideo || x instanceof Api.DocumentAttributeImageSize);
    return { w: a?.w || 1, h: a?.h || 1 };
  };
  let gifBot = null;
  async function search(acc, q) {
    const client = chat.clientOf(acc);
    if (q === "@saved") {
      const r = await client.invoke(new Api.messages.GetSavedGifs({ hash: BigInt(0) }));
      return { items: (r.gifs || []).slice(0, 60).map((doc) => ({ key: keep({ acc, doc }), ...size(doc) })) };
    }
    gifBot = gifBot || (await client.getInputEntity("gif"));
    const r = await client.invoke(new Api.messages.GetInlineBotResults({ bot: gifBot, peer: new Api.InputPeerSelf(), query: String(q || "").slice(0, 60), offset: "" }));
    const items = [];
    for (const x of r.results || []) {
      if (x instanceof Api.BotInlineMediaResult && x.document) items.push({ key: keep({ acc, doc: x.document }), ...size(x.document) });
      else if (x instanceof Api.BotInlineResult && x.content?.url) {
        const a = (x.content.attributes || []).find((y) => y.w);
        items.push({ key: keep({ acc, url: x.content.url }), thumbUrl: x.thumb?.url || null, w: a?.w || 1, h: a?.h || 1 });
      }
      if (items.length >= 40) break;
    }
    return { items };
  }
  const thumbs = new Map();
  async function thumb(acc, key) {
    const g = gifs.get(key);
    if (!g || g.acc !== acc || !g.doc) return null;
    if (thumbs.has(key)) return thumbs.get(key);
    const client = chat.clientOf(acc);
    const sizes = (g.doc.thumbs || []).filter((t) => t instanceof Api.PhotoSize || t instanceof Api.PhotoSizeProgressive);
    const best = sizes.sort((a, b) => (b.w || 0) - (a.w || 0))[0];
    const buf = best
      ? await client.downloadMedia(new Api.MessageMediaDocument({ document: g.doc }), { thumb: best })
      : null;
    if (!buf?.length) return null;
    if (thumbs.size > 400) thumbs.delete(thumbs.keys().next().value);
    thumbs.set(key, buf);
    return buf;
  }
  async function sendGif(acc, uid, key, by) {
    const g = gifs.get(String(key || ""));
    if (!g || g.acc !== acc) throw new Error("Ce GIF n’est plus disponible : relance la recherche");
    return chat.sendDoc(acc, uid, g.doc || g.url, by);
  }

  return { translate, search, thumb, sendGif };
};
