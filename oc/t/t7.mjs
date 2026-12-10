import { writeFileSync } from 'node:fs';
const r = await fetch('http://127.0.0.1:' + (process.env.PORT || 3600) + '/probe3', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323', creatorId: 'cmvvsll2y22x701n2pvw5alyd' }),
});
const o = await r.json();
writeFileSync('/data/probe3.json', JSON.stringify(o, null, 1));
console.log('HTTP', r.status, 'hits:', (o.hits || []).length);
for (const h of o.hits || []) console.log(h.status, h.tab, h.m, h.u);
