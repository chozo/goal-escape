// ブラウザの起動はここだけ。GPU の無い環境でも WebGL が動くよう SwiftShader（CPU描画）を許可する。
const { chromium } = require('playwright'), path = require('path');
const url = 'file://' + path.join(__dirname, '..', 'index.html') + '?debug';
// PW_CHROME_PATH → Playwright の Chromium → インストール済みの Google Chrome の順
exports.launch = async () => { const o = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }; if (process.env.PW_CHROME_PATH) return chromium.launch({ ...o, executablePath: process.env.PW_CHROME_PATH }); try { return await chromium.launch(o); } catch (_) { return chromium.launch({ ...o, channel: 'chrome' }); } };
exports.open = async (w = 360, h = 640, scale = 1.5, manual = true) => {
  const browser = await exports.launch();
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: true })).newPage(); page.setDefaultTimeout(60000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => (m.type() === 'error' || /THREE/.test(m.text())) && errors.push(m.text())); page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push('外部通信: ' + r.url()); });
  await page.goto(url); if (manual) await page.evaluate(() => { let a = 12345; Math.random = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; __game.manual(true); });
  await page.waitForFunction(() => __game.state().ready, null, { timeout: 60000 }).catch(e => { throw new Error(errors.join('\n') || e); }); return { browser, page, errors };
};
