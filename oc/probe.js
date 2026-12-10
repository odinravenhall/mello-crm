const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe({ account, proxy }) {
  const hits = [];
  const { ctx, page } = await open(account, proxy);
  try {
    page.on('request', (r) => {
      if (!r.url().startsWith(API)) return;
      hits.push({ m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 1200), status: null, res: null });
    });
    page.on('response', async (r) => {
      if (!r.url().startsWith(API)) return;
      const h = hits.find((x) => x.u === r.url().slice(API.length) && x.status === null);
      if (!h) return;
      h.status = r.status();
      h.res = (await r.text().catch(() => '')).slice(0, 800);
    });
    await goto(page, SITE + '/');
    await page.waitForTimeout(6000);
    const links = await page.evaluate(() =>
      [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))]
        .filter((h) => h && h.startsWith('/') && !h.startsWith('//')).slice(0, 25)
    ).catch(() => []);
    for (const l of links) {
      await page.goto(SITE + l, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
      await page.waitForTimeout(4000);
    }
    return { links, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe };
