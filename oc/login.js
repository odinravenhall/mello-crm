const { open, goto, SITE } = require('./browser');

function start({ account, email = 'enzo.calvet86@gmail.com', password = 'Enzo.CLT@1709!', proxy }, jobs) {
  const t = Math.random().toString(36).slice(2, 9);
  const j = { state: 'waiting', at: Date.now() };
  jobs.set(t, j);
  (async () => {
    try {
      const { ctx, page } = await open(account, proxy);
      j.ctx = ctx; j.page = page;
      await goto(page, SITE + '/');

      const MAIL = 'input[placeholder*="mail" i], input[type="email"], input[name="email"]';
      const fill = async () => {
        const m = page.locator(MAIL);
        if (await m.count() && !(await m.first().inputValue().catch(() => ''))) await m.first().fill(email).catch(() => { });
        const p = page.locator('input[type="password"]');
        if (await p.count() && !(await p.first().inputValue().catch(() => ''))) await p.first().fill(password).catch(() => { });
      };
      for (let i = 0; i < 60 && !(await page.locator(MAIL).count()); i++) await page.waitForTimeout(500);
      await fill();
      j.url = page.url();

      for (let i = 0; i < 600 && j.state !== 'done' && j.state !== 'error'; i++) {
        j.url = page.url();
        j.text = String(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400);
        if (j.link) { const l = j.link; j.link = null; await page.goto(l, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => { }); }
        await fill();
        const logged = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('auth') || '{}')?.state?.isLoggedIn === true; } catch { return false; } }).catch(() => false);
        if (logged) return done(j);
        await page.waitForTimeout(1000);
      }
      if (j.state !== 'done') throw new Error('Connexion non aboutie (captcha ou lien e-mail).');
    } catch (e) {
      j.state = 'error'; j.error = e.message;
      await j.ctx?.close().catch(() => { });
    }
  })();
  return t;
}

async function done(j) {
  j.cookies = (await j.ctx.cookies()).map((c) => c.name + '=' + c.value).join('; ');
  j.storage = await j.page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage)))).catch(() => '{}');
  await j.ctx?.close().catch(() => { });
  j.state = 'done';
}

module.exports = { start };
