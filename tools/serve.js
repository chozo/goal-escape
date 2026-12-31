// 手元で遊ぶためのサーバー（同じ Wi-Fi のスマホからも開ける）
const http = require('http'), fs = require('fs'), path = require('path'), port = +process.env.PORT || 8080;
http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(path.join(__dirname, '..', 'index.html'))); }).listen(port, () => console.log('http://localhost:' + port + '/'));
