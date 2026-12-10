const { open, goto, SITE } = require('./browser');

async function probe13({ account, proxy, creatorId, fanId }) {
  const { ctx, page } = await open(account, proxy);
  const read = () => page.evaluate(() => [...document.querySelectorAll('[role="switch"]')].map((e) => e.getAttribute('aria-checked')));
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(14000);
    const before = await read();
    await page.locator('[role="switch"]').nth(1).click();
    await page.waitForTimeout(6000);
    const after = await read();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(12000);
    const reloaded = await read();
    await page.locator('[role="switch"]').nth(1).click();
    await page.waitForTimeout(5000);
    return { before, after, reloaded };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe13 };
