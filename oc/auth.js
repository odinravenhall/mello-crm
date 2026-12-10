const { open, goto, SITE } = require('./browser');
const { writeFile, readFile } = require('node:fs/promises');
const F = (a) => '/data/auth-' + a + '.json';

async function save({ account, proxy }) {
  const { ctx, page } = await open(account, proxy);
  try {
    await goto(page, SITE + '/');
    await page.waitForTimeout(4000);
    const auth = await page.evaluate(() => localStorage.getItem('auth'));
    const cookies = await ctx.cookies();
    await writeFile(F(account), JSON.stringify({ auth, cookies }));
    return { ok: !!auth, len: (auth || '').length, cookies: cookies.length };
  } finally { await ctx.close().catch(() => {}); }
}

async function restore({ account, proxy }) {
  const raw = JSON.parse(await readFile(F(account), 'utf8'));
  const { ctx, page } = await open(account, proxy);
  try {
    await goto(page, SITE + '/');
    await ctx.addCookies(raw.cookies);
    await page.evaluate((a) => localStorage.setItem('auth', a), raw.auth);
    await goto(page, SITE + '/');
    await page.waitForTimeout(5000);
    const cur = await page.evaluate(() => localStorage.getItem('auth') || '');
    return { url: page.url(), logged: /isLoggedIn":true/.test(cur) };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { save, restore };
