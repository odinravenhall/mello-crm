const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe14({ account, proxy, creatorId, fanId }) {
  const hits = [];
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API) || r.method() === 'GET') return;
    hits.push({ m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 800) });
  });
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(14000);
    const ctxs = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e, i) => {
      let c = e; for (let k = 0; k < 4 && c.parentElement; k++) c = c.parentElement;
      return i + ' :: ' + (c.innerText || '').replace(/\s+/g, ' ').slice(0, 200);
    }));
    const before = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e) => e.getAttribute('aria-checked')));
    await page.locator('[role="switch"]').nth(1).click();
    await page.waitForTimeout(6000);
    const after = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e) => e.getAttribute('aria-checked')));
    await page.locator('[role="switch"]').nth(1).click();
    await page.waitForTimeout(5000);
    const restored = await page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e) => e.getAttribute('aria-checked')));
    return { ctxs, before, after, restored, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe14 };
