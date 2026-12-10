import { writeFileSync } from 'node:fs';
const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const o = await (await fetch(base + '/probe9', { method: 'POST', headers: H, body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323', creatorId: 'cmvvsll2y22x701n2pvw5alyd', fanId: 'cmqmai50j0zbn2dqcn6sig70z' }) })).json();
writeFileSync('/data/probe9.json', JSON.stringify(o, null, 1));
console.log('url', o.url, 'hits', (o.hits || []).length);
console.log('buttons:', (o.buttons || []).join(' | '));
for (const h of o.hits || []) console.log(h.status, h.m, h.u);
