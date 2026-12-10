const { open, inject, SITE } = require('./browser');

async function call({ account, path, method = 'GET', body, proxy, cookies, storage }) {
  const { ctx, page } = await open(account, proxy);
  try {
    await inject(page, cookies, storage);
    await page.goto(SITE + '/', { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => { });
    await page.waitForTimeout(2500);
    return await page.evaluate(async ({ url, method, body }) => {
      const r = await fetch(url, {
        method, credentials: 'include',
        headers: { accept: 'application/json, text/plain, */*', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: r.status, body: await r.text() };
    }, { url: SITE + path, method, body });
  } finally { await ctx.close().catch(() => { }); }
}

module.exports = { call };
