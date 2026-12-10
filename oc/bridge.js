// Relais local : Chromium parle à 127.0.0.1 sans auth, on ajoute Proxy-Authorization vers IPRoyal.
const net = require('node:net');

const ports = new Map();
let next = 7300;

function bridgeFor(upstream) {
  if (ports.has(upstream)) return ports.get(upstream);
  const u = new URL(upstream);
  const auth = u.username
    ? 'Basic ' + Buffer.from(decodeURIComponent(u.username) + ':' + decodeURIComponent(u.password)).toString('base64')
    : null;
  const srv = net.createServer((c) => {
    c.once('data', (buf) => {
      const first = buf.toString('latin1').split('\r\n')[0];
      console.log('[br] client:', first);
      const m = /^CONNECT ([^\s]+) HTTP/.exec(first);
      if (!m) return c.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      const up = net.connect(Number(u.port || 80), u.hostname);
      up.on('error', () => c.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
      up.on('connect', () => up.write(
        'CONNECT ' + m[1] + ' HTTP/1.1\r\nHost: ' + m[1] + '\r\n' +
        (auth ? 'Proxy-Authorization: ' + auth + '\r\n' : '') + '\r\n'));
      let done = false;
      up.on('data', (d) => {
        if (done) return;
        done = true;
        const head = d.toString('latin1');
        const code = Number((/^HTTP\/1\.\d (\d+)/.exec(head) || [])[1] || 0);
        console.log('[br] amont:', code);
        if (code !== 200) { c.end('HTTP/1.1 ' + (code || 502) + ' Bad\r\n\r\n'); up.destroy(); return; }
        c.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        up.removeAllListeners('data');
        const rest = d.subarray(head.indexOf('\r\n\r\n') + 4);
        if (rest.length) c.write(rest);
        up.pipe(c); c.pipe(up);
      });
      c.on('error', () => up.destroy());
      c.on('close', () => up.destroy());
    });
  });
  const port = next++;
  srv.listen(port, '127.0.0.1');
  ports.set(upstream, port);
  return port;
}

module.exports = { bridgeFor };
