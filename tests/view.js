// 人物モデルの確認用：node tests/view.js 出力.png '<show の引数の式>' [幅 高さ]
const path = require('path'), fs = require('fs'), esbuild = require('esbuild');
(async () => {
  const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../src/viewer.js')], bundle: true, write: false, format: 'iife' }).outputFiles[0].text;
  const b = await require('./pw').launch();
  const p = await b.newPage({ viewport: { width: +process.argv[4] || 900, height: +process.argv[5] || 700 } }); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log(String(e)));
  await p.setContent('<body></body>'); await p.addScriptTag({ content: js }); console.log('三角形', await p.evaluate(process.argv[3])); await p.screenshot({ path: process.argv[2] }); await b.close();
})();
