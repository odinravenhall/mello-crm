const { chromium } = require('playwright');
const { rm } = require('node:fs/promises');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const SITE = 'https://app.only-chat.ai';

function proxyCfg(p) {
  if (!p) return {};
  const u = new URL(p);
  const o = { server: u.protocol + '//' + u.host };
  if (u.username) { o.username = decodeURIComponent(u.username); o.password = decodeURIComponent(u.password); }
  return { proxy: o };
}

async function open(account, proxy) {
  const dir = '/data/oc/' + String(account || 'x');
  let ctx = null;
  for (let i = 0; i < 6 && !ctx; i++) {
    try {
      ctx = await chromium.launchPersistentContext(dir, {
        headless: false, ...proxyCfg(proxy), locale: 'fr-FR', timezoneId: 'Europe/Paris',
        userAgent: UA, viewport: { width: 1280, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
    } catch {
      for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) await rm(dir + '/' + f, { force: true }).catch(() => { });
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  if (!ctx) throw new Error('Profil verrouillé.');
  const page = ctx.pages()[0] || (await ctx.newPage());
  return { ctx, page };
}

async function inject(page, cookies, storage) {
  if (cookies) {
    const list = String(cookies).split(/;\s*/).filter(Boolean).map((kv) => {
      const i = kv.indexOf('=');
      return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: '.only-chat.ai', path: '/' };
    }).filter((c) => c.name && c.value);
    if (list.length) await page.context().addCookies(list).catch(() => { });
  }
  if (storage) await page.addInitScript((s) => {
    try { for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); } catch { }
  }, storage);
}

module.exports = { open, inject, proxyCfg, UA, SITE };
