const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe4({ account, proxy, creatorId }) {
  const hits = []; const seen = new Set();
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API)) return;
    const k = r.method() + r.url();
    if (seen.has(k)) return; seen.add(k);
    hits.push({ m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 1200), status: null, res: null });
  });
  page.on('response', async (r) => {
    if (!r.url().startsWith(API)) return;
    const h = hits.find((x) => x.u === r.url().slice(API.length) && x.status === null);
    if (!h) return;
    h.status = r.status();
    h.res = (await r.text().catch(() => '')).slice(0, 1500);
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '?tab=fans');
    await page.waitForTimeout(7000);
    const clicked = await page.evaluate(() => {
      const el = document.querySelector('a[href*="fan"]') || document.querySelector('tbody tr') || document.querySelector('[data-fan-id]');
      if (!el) return false; el.click(); return true;
    }).catch(() => false);
    await page.waitForTimeout(9000);
    const url = page.url();
    const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.innerText || '').trim()).filter((t) => t && t.length < 40).slice(0, 60)).catch(() => []);
    const inputs = await page.evaluate(() => [...document.querySelectorAll('textarea,input[type=text]')].map((e) => e.tagName + (e.placeholder ? ':' + e.placeholder : '')).slice(0, 12)).catch(() => []);
    const text = String(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 700);
    return { clicked, url, buttons, inputs, text, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe4 };
