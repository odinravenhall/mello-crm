const { open, goto, SITE } = require('./browser');

const API = 'https://api.app.only-chat.ai';

async function call({ account, path, method = 'GET', body, proxy }) {
  let ctx = null, page = null;
  for (let i = 0; i < 5 && !ctx; i++) {
    try { ({ ctx, page } = await open(account, proxy)); }
    catch { await new Promise((r) => setTimeout(r, 2500)); }
  }
  if (!ctx) throw new Error('Profil verrouillé');
  try {
    await goto(page, SITE + '/').catch(() => { });
    await page.waitForTimeout(1500);
    const url = /^https?:/.test(path) ? path : API + path;
    return await page.evaluate(async ({ url, method, body }) => {
      const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      let tok = null;
      try { tok = JSON.parse(localStorage.getItem('auth')).state.accessToken; } catch { }
      const rec = await new Promise((ok) => {
        const r = indexedDB.open('onlychat-device', 1);
        r.onsuccess = () => {
          const t = r.result.transaction('keys', 'readonly').objectStore('keys').getAll();
          t.onsuccess = () => ok(t.result && t.result[0]);
          t.onerror = () => ok(null);
        };
        r.onerror = () => ok(null);
      });
      const h = { accept: 'application/json, text/plain, */*', 'x-client': 'only-chat' };
      if (tok) h.authorization = 'Bearer ' + tok;
      if (rec && rec.privateKey) {
        const ts = Math.round(Date.now());
        const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, rec.privateKey, new TextEncoder().encode('oc-device-v1|refresh|' + ts));
        h['X-Device-Id'] = rec.thumbprint;
        h['X-Device-Ts'] = String(ts);
        h['X-Device-Proof'] = b64(sig);
      }
      if (body) h['content-type'] = 'application/json';
      const r = await fetch(url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, body: await r.text() };
    }, { url, method, body });
  } finally { await ctx.close().catch(() => { }); }
}

module.exports = { call };
