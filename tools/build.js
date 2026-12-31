// src/ → 単体で動く index.html（three.js を内蔵。外部ファイルなし）
const fs = require('fs'), path = require('path'), esbuild = require('esbuild'), at = p => path.join(__dirname, '..', p);
const app = esbuild.buildSync({ entryPoints: [at('src/main.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none', charset: 'utf8' }).outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').trim();
const lic = '/* three.js (c) 2010-' + new Date().getFullYear() + ' three.js authors, MIT License */\n', logic = fs.readFileSync(at('src/logic.js'), 'utf8').trim();
const html = fs.readFileSync(at('src/template.html'), 'utf8').replace('/*LOGIC*/', () => logic).replace('/*APP*/', () => lic + app);
fs.writeFileSync(at('index.html'), html); console.log('index.html', (html.length / 1024).toFixed(0) + 'KB', '/ gzip', (require('zlib').gzipSync(html).length / 1024).toFixed(0) + 'KB');

// 公開用：https://game.chozo.net/goal-escape/ が dist/goal-escape/ に対応する。dist/ は毎回空にするので直接編集しない
// ルートの index.html は外部参照なしの単一ファイルのままにし、favicon・OGP のタグ（src/publish-head.html）は公開用だけに足す
const dist = at('dist/goal-escape');
if (html.split('</title>').length !== 2) throw new Error('</title> が1つではない');
fs.rmSync(at('dist'), { recursive: true, force: true }); fs.cpSync(at('public'), dist, { recursive: true, filter: f => !f.endsWith('.DS_Store') });
fs.writeFileSync(path.join(dist, 'index.html'), html.replace('</title>', () => '</title>\n' + fs.readFileSync(at('src/publish-head.html'), 'utf8').trim()));
for (const f of ['favicon.svg', 'ogp.png']) if (!fs.existsSync(path.join(dist, f))) console.warn('注意: public/' + f + ' がありません');
console.log('dist/goal-escape/');
