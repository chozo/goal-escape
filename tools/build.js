// src/ → 単体で動く index.html（three.js を内蔵。外部ファイルなし）
const fs = require('fs'), path = require('path'), esbuild = require('esbuild'), at = p => path.join(__dirname, '..', p);
const app = esbuild.buildSync({ entryPoints: [at('src/main.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none', charset: 'utf8' }).outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').trim();
const lic = '/* three.js (c) 2010-' + new Date().getFullYear() + ' three.js authors, MIT License */\n', logic = fs.readFileSync(at('src/logic.js'), 'utf8').trim();
const html = fs.readFileSync(at('src/template.html'), 'utf8').replace('/*LOGIC*/', () => logic).replace('/*APP*/', () => lic + app);
fs.writeFileSync(at('index.html'), html); console.log('index.html', (html.length / 1024).toFixed(0) + 'KB', '/ gzip', (require('zlib').gzipSync(html).length / 1024).toFixed(0) + 'KB');
