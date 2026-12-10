import { writeFileSync } from 'node:fs';
const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const o = await (await fetch(base + '/probe3', { method: 'POST', headers: H, body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323', creatorId: 'cmvvsll2y22x701n2pvw5alyd' }) })).json();
writeFileSync('/data/probe3.json', JSON.stringify(o, null, 1));
console.log('hits', (o.hits || []).length, 'avec corps', (o.hits || []).filter((h) => h.res).length);
