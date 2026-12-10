const { open, goto, SITE } = require('./browser');

async function probe11({ account, proxy, creatorId, fanId }) {
  const { ctx, page } = await open(account, proxy);
  try {
    await goto(page, SITE + '/creators/telegram/' + creatorId + '/follows/fan/' + fanId);
    await page.waitForTimeout(14000);
    return await page.evaluate(() => {
      const out = {};
      out.switches = [...document.querySelectorAll('[role="switch"],input[type="checkbox"],button[aria-checked]')].map((e) => e.outerHTML.slice(0, 220)).slice(0, 20);
      out.buttons = [...document.querySelectorAll('button')].map((e) => (e.innerText || '').trim() + ' :: ' + e.outerHTML.slice(0, 120)).filter((t) => /AI|IA/i.test(t)).slice(0, 20);
      const t = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^(Enable AI|Disable AI|AI)$/i.test((e.innerText || '').trim()));
      out.aiLabels = t.map((e) => { const c = []; let x = e; for (let i = 0; i < 4 && x; i++) { c.push(x.tagName + '|' + (x.getAttribute('role') || '') + '|' + (x.getAttribute('aria-checked') || '') + '|' + String(x.className || '').slice(0, 60)); x = x.parentElement; } return c.join(' > '); }).slice(0, 10);
      return out;
    });
  } finally { await ctx.close().catch(() => {}); }
}
module.exports = { probe11 };
