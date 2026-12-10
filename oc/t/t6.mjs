import { writeFileSync } from 'node:fs';
const r = await fetch('http://127.0.0.1:' + (process.env.PORT || 3600) + '/probe2', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323' }),
});
const o = await r.json();
writeFileSync('/data/probe2.json', JSON.stringify(o, null, 1));
console.log('HTTP', r.status, 'clicked:', o.clicked, 'url:', o.detailUrl);
console.log('rows:', (o.rows || []).join(' '));
console.log('tabs:', (o.tabs || []).join(' | '));
for (const h of o.hits || []) console.log(h.status, h.m, h.u);
