const { open, goto, SITE } = require('./browser');

async function probe7({ account, proxy, creatorId }) {
  const { ctx, page } = await open(account, proxy);
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '?tab=fans');
    await page.waitForTimeout(8000);
    const info = await page.evaluate(() => {
      const out = {};
      const el = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && (e.innerText || '').trim() === 'Messages')[0];
      if (el) {
        const c = []; let e = el;
        for (let i = 0; i < 6 && e; i++) { c.push(e.tagName + '|class=' + String(e.className || '').slice(0, 100) + '|href=' + (e.getAttribute('href') || '') + '|role=' + (e.getAttribute('role') || '') + '|onclick=' + (e.getAttribute('onclick') || '')); e = e.parentElement; }
        out.chain = c;
        out.outer = el.outerHTML.slice(0, 400);
      } else out.chain = ['introuvable'];
      out.hrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))].filter((h) => h && /fan|message|chat/i.test(h)).slice(0, 30);
      out.allHrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))].slice(0, 40);
      return out;
    }).catch((e) => ({ chain: ['err ' + e.message] }));
    return info;
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe7 };
