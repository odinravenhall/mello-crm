const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe12({ account, proxy, creatorId, fanId }) {
  const hits = [];
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API) || r.method() === 'GET') return;
    hits.push({ m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 800), status: null, res: null });
  });
  page.on('response', async (r) => {
    if (!r.url().startsWith(API) || r.request().method() === 'GET') return;
    const h = hits[hits.length - 1]; if (!h) return;
    h.status = r.status(); h.res = (await r.text().catch(() => '')).slice(0, 400);
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(14000);
    const ctxs = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e, i) => {
      let c = e; for (let k = 0; k < 3 && c.parentElement; k++) c = c.parentElement;
      return i + ' :: ' + (c.innerText || '').replace(/\s+/g, ' ').slice(0, 160);
    }));
    const sw = page.locator('[role="switch"]');
    const n = await sw.count();
    if (n) { await sw.nth(0).click(); await page.waitForTimeout(5000); await sw.nth(0).click(); await page.waitForTimeout(5000); }
    return { ctxs, n, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe12 };
