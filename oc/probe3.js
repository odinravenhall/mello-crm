const { open, goto, SITE } = require('./browser');
const API = 'https://api.app.only-chat.ai';
const TABS = ['overview', 'fans', 'medias', 'scripts', 'settings', 'spenders', 'relances', 'stories', 'telegram-notifications', 'dropp'];

async function probe3({ account, proxy, creatorId }) {
  const hits = []; const seen = new Set(); let tab = 'init';
  const { ctx, page } = await open(account, proxy);
  page.on('request', (r) => {
    if (!r.url().startsWith(API)) return;
    const k = tab + r.method() + r.url();
    if (seen.has(k)) return; seen.add(k);
    hits.push({ tab, m: r.method(), u: r.url().slice(API.length), body: (r.postData() || '').slice(0, 1200), status: null, res: null });
  });
  page.on('response', async (r) => {
    if (!r.url().startsWith(API)) return;
    const h = hits.find((x) => x.tab === tab && x.u === r.url().slice(API.length) && x.status === null);
    if (!h) return;
    h.status = r.status();
    h.res = (await r.text().catch(() => '')).slice(0, 800);
  });
  try {
    for (tab of TABS) {
      await goto(page, SITE + '/creators/telegram/' + creatorId + '?tab=' + tab);
      await page.waitForTimeout(6000);
    }
    return { hits };
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe3 };
