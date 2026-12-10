const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe5({ account, proxy, creatorId, fanName }) {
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
    h.res = (await r.text().catch(() => '')).slice(0, 1200);
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '?tab=fans');
    await page.waitForTimeout(8000);
    const chain = await page.evaluate((name) => {
      const t = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && (e.innerText || '').trim() === name);
      if (!t) return 'introuvable';
      const out = []; let e = t;
      for (let i = 0; i < 8 && e; i++) { out.push(e.tagName + '|' + String(e.className || '').slice(0, 90) + '|role=' + (e.getAttribute('role') || '') + '|href=' + (e.getAttribute('href') || '')); e = e.parentElement; }
      return out.join('\n');
    }, fanName).catch((e) => 'err ' + e.message);
    const clicked = await page.evaluate((name) => {
      const t = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && (e.innerText || '').trim() === name);
      if (!t) return false;
      const row = t.closest('tr,[role="row"],li,a,div[class*="cursor"]');
      (row || t).click();
      return true;
    }, fanName).catch(() => false);
    await page.waitForTimeout(9000);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.innerText || '').trim()).filter((t) => t && t.length < 40).slice(0, 70)).catch(() => []);
    const inputs = await page.evaluate(() => [...document.querySelectorAll('textarea,input')].map((e) => e.tagName + (e.placeholder ? ':' + e.placeholder : '')).slice(0, 12)).catch(() => []);
    const text = String(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 900);
    return { chain, clicked, url: page.url(), buttons, inputs, text, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe5 };
