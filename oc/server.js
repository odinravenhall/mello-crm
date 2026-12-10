const http = require('node:http');
const { probe14 } = require('./probe14');
const { probe13 } = require('./probe13');
const { probe12 } = require('./probe12');
const { probe11 } = require('./probe11');
const { probe10 } = require('./probe10');
const { probe9 } = require('./probe9');
const { probe8 } = require('./probe8');
const { probe7 } = require('./probe7');
const { probe6 } = require('./probe6');
const { probe5 } = require('./probe5');
const { probe4 } = require('./probe4');
const { save, restore } = require('./auth');
const { state } = require('./state');
const { probe3 } = require('./probe3');
const { probe2 } = require('./probe2');
const { probe } = require('./probe');
const { start } = require('./login');
const { call } = require('./call');

const jobs = new Map();
const read = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const t = u.searchParams.get('t');
  const j = t ? jobs.get(t) : null;
  try {
    if (req.method === 'POST' && u.pathname === '/login') return json(res, 200, { ticket: start(await read(req), jobs) });
    if (req.method === 'GET' && u.pathname === '/result') {
      if (!j) return json(res, 404, { state: 'error', error: 'Connexion inconnue' });
      return json(res, 200, { state: j.state, cookies: j.cookies, storage: j.storage, text: j.text, url: j.url, error: j.error });
    }
    if (req.method === 'POST' && u.pathname === '/code') {
      if (!j) return json(res, 404, {});
      j.link = String((await read(req)).link || '');
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && u.pathname === '/shot') {
      if (!j?.page) return json(res, 404, {});
      const b = await j.page.screenshot({ type: 'jpeg', quality: 65 });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' });
      return res.end(b);
    }
    if (req.method === 'POST' && u.pathname === '/probe') return json(res, 200, await probe(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe2') return json(res, 200, await probe2(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe3') return json(res, 200, await probe3(await read(req)));
    if (req.method === 'POST' && u.pathname === '/state') return json(res, 200, await state(await read(req)));
    if (req.method === 'POST' && u.pathname === '/auth/save') return json(res, 200, await save(await read(req)));
    if (req.method === 'POST' && u.pathname === '/auth/restore') return json(res, 200, await restore(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe4') return json(res, 200, await probe4(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe5') return json(res, 200, await probe5(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe6') return json(res, 200, await probe6(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe7') return json(res, 200, await probe7(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe8') return json(res, 200, await probe8(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe9') return json(res, 200, await probe9(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe10') return json(res, 200, await probe10(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe11') return json(res, 200, await probe11(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe12') return json(res, 200, await probe12(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe13') return json(res, 200, await probe13(await read(req)));
    if (req.method === 'POST' && u.pathname === '/probe14') return json(res, 200, await probe14(await read(req)));
    if (req.method === 'POST' && u.pathname === '/call') return json(res, 200, await call(await read(req)));
    if (req.method === 'POST' && u.pathname === '/close') {
      if (j) { await j.ctx?.close().catch(() => { }); jobs.delete(t); }
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Introuvable' });
  } catch (e) { json(res, 500, { error: e.message }); }
}).listen(Number(process.env.PORT) || 3600, '0.0.0.0', () => console.log('oc prêt'));
