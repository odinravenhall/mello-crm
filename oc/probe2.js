const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe2({ account, proxy }) {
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
    h.res = (await r.text().catch(() => '')).slice(0, 800);
  });
  try {
    await goto(page, SITE + '/creators');
    await page.waitForTimeout(6000);
    const rows = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="/creator"]')].map((e) => e.getAttribute('href')).filter(Boolean))]).catch(() => []);
    const clicked = await page.evaluate(() => {
      const el = document.querySelector('a[href*="/creator"]') || document.querySelector('tbody tr') || document.querySelector('[role="row"]');
      if (!el) return false;
      el.click(); return true;
    }).catch(() => false);
    await page.waitForTimeout(9000);
    const detailUrl = page.url();
    const tabs = await page.evaluate(() => [...document.querySelectorAll('button,[role="tab"],a[role="tab"]')].map((e) => (e.innerText || '').trim()).filter((t) => t && t.length < 40).slice(0, 40)).catch(() => []);
    for (const t of tabs) {
      await page.evaluate((label) => {
        const el = [...document.querySelectorAll('button,[role="tab"],a')].find((e) => (e.innerText || '').trim() === label);
        if (el) el.click();
      }, t).catch(() => {});
      await page.waitForTimeout(3500);
    }
    return { rows, clicked, detailUrl, tabs, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe2 };
