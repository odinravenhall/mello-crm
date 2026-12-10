const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const o = await (await fetch(base + '/probe10', { method: 'POST', headers: H, body: JSON.stringify({ account: 'test1', proxy: 'http://193.30.103.243:12323', creatorId: 'cmvvsll2y22x701n2pvw5alyd', fanId: 'cmqmai50j0zbn2dqcn6sig70z', text: 'test mello' }) })).json();
console.log('note:', o.n1, o.n2, 'ai:', o.a1, 'send:', o.s1, o.s2);
for (const h of o.hits || []) console.log(h.status, h.step, h.m, h.u, '\n  body:', h.body, '\n  res:', h.res);
