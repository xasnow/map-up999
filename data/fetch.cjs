// 通用下载脚本：node fetch.cjs <url> <outPath>
// 用 Node 自带 https/http（OpenSSL CA），绕过 Windows schannel 的凭据问题。
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const [url, outPath] = process.argv.slice(2);
if (!url || !outPath) {
  console.error('usage: node fetch.cjs <url> <outPath>');
  process.exit(2);
}

function get(u, redirects) {
  redirects = redirects || 0;
  if (redirects > 6) { console.error('too many redirects'); process.exit(1); }
  const lib = u.startsWith('https') ? https : http;
  const req = lib.get(u, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
  }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      const next = new URL(res.headers.location, u).toString();
      return get(next, redirects + 1);
    }
    if (res.statusCode !== 200) {
      console.error('HTTP', res.statusCode, u);
      res.resume();
      process.exit(1);
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tmp = outPath + '.part';
    const ws = fs.createWriteStream(tmp);
    let bytes = 0;
    res.on('data', (c) => { bytes += c.length; });
    res.pipe(ws);
    ws.on('finish', () => {
      fs.renameSync(tmp, outPath);
      console.log('OK', bytes, outPath);
    });
    ws.on('error', (e) => { console.error('write err', e.message); process.exit(1); });
  });
  req.on('error', (e) => { console.error('req err', e.message); process.exit(1); });
  req.setTimeout(120000, () => { req.destroy(new Error('timeout')); });
}

get(url);
