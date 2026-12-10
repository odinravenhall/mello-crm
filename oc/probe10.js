const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';

async function probe10({ account, proxy, creatorId, fanId, text }) {
  const hits = []; let step = 'init';
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API) || r.method() === 'GET') return;
    hits.push({ step, m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 1500), status: null, res: null });
  });
  page.on('response', async (r) => {
    if (!r.url().startsWith(API) || r.request().method() === 'GET') return;
    const h = hits[hits.length - 1];
    if (!h) return;
    h.status = r.status();
    h.res = (await r.text().catch(() => '')).slice(0, 800);
  });
  const clickText = (re) => page.evaluate((src) => {
    const rx = new RegExp(src);
    const b = [...document.querySelectorAll('button')].find((e) => rx.test((e.innerText || '').trim()));
    if (!b) return false; b.click(); return true;
  }, re.source).catch(() => false);
  const fill = (ph, v) => page.evaluate(([p, val]) => {
    const el = [...document.querySelectorAll('textarea')].find((e) => (e.placeholder || '').includes(p));
    if (!el) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }, [ph, v]).catch(() => false);
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(12000);
    step = 'note'; const n1 = await fill('Notes about this fan', 'note test mello'); await page.waitForTimeout(1200); const n2 = await clickText(/^Save$/); await page.waitForTimeout(5000);
    step = 'ai'; const a1 = await clickText(/^(Enable AI|Disable AI)$/); await page.waitForTimeout(5000);
    step = 'send'; const s1 = await fill('Type your message', text); await page.waitForTimeout(1200); const s2 = await clickText(/^Send$/); await page.waitForTimeout(8000);
    return { n1, n2, a1, s1, s2, hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe10 };
