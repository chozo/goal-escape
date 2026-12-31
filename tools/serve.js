// 手元で遊ぶためのサーバー。公開用の dist/goal-escape/ を返す（同じ Wi-Fi のスマホからも開ける）
// PORT でポート、HOST で待ち受けアドレスを変えられる（このマシンだけにするなら HOST=127.0.0.1）
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..', 'dist', 'goal-escape'), port = +process.env.PORT || 8080, host = process.env.HOST || '0.0.0.0';
const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('dist/goal-escape/ がありません。先に npm run build を実行してください'); process.exit(1); }
http.createServer((q, r) => {
  // dist/goal-escape/ 直下のファイル名だけを受け付ける
  const name = q.url.split('?')[0].slice(1) || 'index.html', type = types[path.extname(name)];
  if (!type || !/^[\w-]+\.\w+$/.test(name)) { r.writeHead(404); return r.end('Not found'); }
  fs.readFile(path.join(root, name), (e, body) => { r.writeHead(e ? 404 : 200, { 'Content-Type': e ? 'text/plain' : type, 'Cache-Control': 'no-store' }); r.end(e ? 'Not found' : body); });
}).listen(port, host, () => {
  console.log('http://localhost:' + port + '/');
  if (host === '0.0.0.0') for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log('http://' + a.address + ':' + port + '/');
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'ポート ' + port + ' は使用中です。PORT=8081 npm run serve のように変えてください' : e.message); process.exit(1); });
