const { open, goto, SITE } = require('./browser');

async function state({ account, proxy }) {
  const { ctx, page } = await open(account, proxy);
  try {
    await goto(page, SITE + '/');
    await page.waitForTimeout(5000);
    return { url: page.url(), ls: await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage)))).catch(() => '{}') };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { state };
