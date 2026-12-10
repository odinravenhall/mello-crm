const { chromium } = require('playwright');
const { rm } = require('node:fs/promises');
const { bridgeFor } = require('./bridge');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const SITE = 'https://app.only-chat.ai';

// IP whitelistée : on ne transmet pas les identifiants.
function proxyCfg(p) {
  if (!p) return {};
  const u = new URL(p);
  return { proxy: { server: 'http://127.0.0.1:' + bridgeFor(u.protocol + '//' + u.host) } };
}

async function open(account, proxy) {
  const dir = '/data/oc/' + String(account || 'x');
  let ctx = null;
  for (let i = 0; i < 6 && !ctx; i++) {
    try {
      ctx = await chromium.launchPersistentContext(dir, {
        headless: false, ...proxyCfg(proxy), locale: 'fr-FR', timezoneId: 'Europe/Paris',
        userAgent: UA, viewport: { width: 1280, height: 900 },
      });
    } catch {
      for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) await rm(dir + '/' + f, { force: true }).catch(() => { });
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  if (!ctx) throw new Error('Profil verrouillé.');
  const page = ctx.pages()[0] || (await ctx.newPage());
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
  return { ctx, page };
}

async function goto(page, url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }); return true; }
    catch (e) { if (i === tries - 1) throw e; await page.waitForTimeout(2500); }
  }
}

module.exports = { open, goto, proxyCfg, UA, SITE };
