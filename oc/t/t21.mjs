const H = { 'content-type': 'application/json' };
const base = 'http://127.0.0.1:' + (process.env.PORT || 3600);
const acc = { account: 'test1', proxy: 'http://193.30.103.243:12323' };
const C = 'cmvvsll2y22x701n2pvw5alyd', F = 'cmqmai50j0zbn2dqcn6sig70z', O = 'cmuwpu46w1gc3zw01r0056q72';
const B = '/telegram-bridge/creator/' + C;
const call = async (label, path, method = 'GET', body) => {
  await new Promise((r) => setTimeout(r, 2500));
  const r = await (await fetch(base + '/call', { method: 'POST', headers: H, body: JSON.stringify({ ...acc, path, method, body }) })).json();
  console.log(label, '→', r.status, String(r.body || '').slice(0, 260));
};
await call('creators', '/telegram-bridge/creator?organizationId=' + O + '&pageIndex=0&pageSize=20&search=');
await call('messages', B + '/follows/fan/' + F + '/messages?organizationId=' + O + '&pageIndex=0&pageSize=3');
await call('stats', '/stats?startDate=2026-12-04T00:00:00.000%2B01:00&endDate=2026-12-10T23:59:59.999%2B01:00&timezone=Europe%2FParis');
