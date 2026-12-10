const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const o = await (await fetch(base + '/probe7', { method: 'POST', headers: H, body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323', creatorId: 'cmvvsll2y22x701n2pvw5alyd' }) })).json();
console.log('CHAIN\n' + (o.chain || []).join('\n'));
console.log('OUTER', o.outer);
console.log('HREFS', (o.hrefs || []).join(' '));
console.log('ALL', (o.allHrefs || []).join(' '));
