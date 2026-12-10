const http = require('node:http');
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
    if (req.method === 'POST' && u.pathname === '/call') return json(res, 200, await call(await read(req)));
    if (req.method === 'POST' && u.pathname === '/close') {
      if (j) { await j.ctx?.close().catch(() => { }); jobs.delete(t); }
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Introuvable' });
  } catch (e) { json(res, 500, { error: e.message }); }
}).listen(Number(process.env.PORT) || 3600, '0.0.0.0', () => console.log('oc prêt'));
