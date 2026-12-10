const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const body = JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323' });
const s = await (await fetch(base + '/state', { method: 'POST', headers: H, body })).json();
let logged = false;
try { logged = JSON.parse(JSON.parse(s.ls).auth).state.isLoggedIn === true; } catch {}
console.log('URL', s.url, 'connecté:', logged);
if (!logged) {
  const l = await (await fetch(base + '/login', { method: 'POST', headers: H, body })).json();
  console.log('ticket', l.ticket);
  for (let i = 0; i < 150; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const j = await (await fetch(base + '/result?t=' + l.ticket)).json();
    console.log(j.state, j.url, (j.text || '').slice(0, 120));
    if (j.state !== 'waiting') break;
  }
}
