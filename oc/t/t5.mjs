import { writeFileSync } from 'node:fs';
const r = await fetch('http://127.0.0.1:' + (process.env.PORT || 3600) + '/probe', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323' }),
});
const o = await r.json();
writeFileSync('/data/probe.json', JSON.stringify(o, null, 1));
console.log('HTTP', r.status, 'links:', (o.links || []).length, 'hits:', (o.hits || []).length);
console.log((o.links || []).join(' '));
for (const h of o.hits || []) console.log(h.status, h.m, h.u);
