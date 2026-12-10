const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe8({ account, proxy, creatorId }) {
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
    h.res = (await r.text().catch(() => '')).slice(0, 2000);
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '?tab=fans');
    await page.waitForTimeout(8000);
    const info = await page.evaluate(() => {
      const cands = [...document.querySelectorAll('button,a,span,div')].filter((e) => (e.textContent || '').trim() === 'Messages');
      if (!cands.length) return { n: 0, chain: ['introuvable'] };
      const el = cands.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
      const c = []; let e = el;
      for (let i = 0; i < 6 && e; i++) { c.push(e.tagName + '|class=' + String(e.className || '').slice(0, 100) + '|href=' + (e.getAttribute('href') || '') + '|role=' + (e.getAttribute('role') || '')); e = e.parentElement; }
      el.click();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return { n: cands.length, chain: c, outer: el.outerHTML.slice(0, 300) };
    }).catch((e) => ({ n: -1, chain: ['err ' + e.message] }));
    await page.waitForTimeout(10000);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.innerText || '').trim()).filter((t) => t && t.length < 40).slice(0, 80)).catch(() => []);
    const inputs = await page.evaluate(() => [...document.querySelectorAll('textarea,input')].map((e) => e.tagName + (e.placeholder ? ':' + e.placeholder : '')).slice(0, 15)).catch(() => []);
    const text = String(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(-1200);
    return { ...info, url: page.url(), buttons, inputs, text, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe8 };
