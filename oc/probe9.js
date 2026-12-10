const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe9({ account, proxy, creatorId, fanId }) {
  const hits = []; const seen = new Set();
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API)) return;
    const k = r.method() + r.url();
    if (seen.has(k)) return; seen.add(k);
    hits.push({ m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 1500), status: null, res: null });
  });
  page.on('response', async (r) => {
    if (!r.url().startsWith(API)) return;
    const h = hits.find((x) => x.u === r.url().slice(API.length) && x.status === null);
    if (!h) return;
    h.status = r.status();
    h.res = (await r.text().catch(() => '')).slice(0, 3000);
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(12000);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.innerText || '').trim()).filter((t) => t && t.length < 40).slice(0, 80)).catch(() => []);
    return { url: page.url(), buttons, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe9 };
