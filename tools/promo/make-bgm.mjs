// 告知動画の BGM（tools/promo/bgm.wav）を、ゲーム内の BGM から書き出す。外部の音源は使わない。
// src/sfx.js の Snd.music（ゲームが普段鳴らしている関数）を、そのまま OfflineAudioContext で鳴らすので曲も音色も同じ。
// 場面の切り替えは bgm-cues.json（scenario.js が撮影のたびに書き出す）に従う：[{ t: 秒, on, lv: 0〜3, desp }]
//   desp=false お祝いの明るい長調 ／ desp=true 追われる短調。lv が上がるほどテンポと音程が上がる
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL('../../' + p, import.meta.url));
const require = createRequire(import.meta.url), esbuild = require('esbuild'), pw = require('../../tests/pw.js');
const CUES = at('tools/promo/bgm-cues.json'), OUT = at('tools/promo/bgm.wav');

export async function makeBgm({ cues, len }) {
  const js = esbuild.buildSync({ entryPoints: [at('src/sfx.js')], bundle: true, write: false, format: 'iife', globalName: 'SFX' }).outputFiles[0].text;
  const browser = await pw.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<body></body>');
    await page.addScriptTag({ content: js });
    const { b64, peak } = await page.evaluate(async ({ cues, len }) => {
      const { Snd } = SFX, SR = 44100, c = new OfflineAudioContext(1, Math.ceil(SR * len), SR); let now = 0;
      // music() は「今の時刻」を見て少し先の音を予約する。時刻だけ差し替えて、全体を一気に予約させる
      Snd.ctx = new Proxy(c, { get: (o, k) => k === 'currentTime' ? now : typeof o[k] === 'function' ? o[k].bind(o) : o[k] });
      Snd.out = c.createGain(); Snd.out.connect(c.destination); Snd.crowd = c.createGain(); // 歓声のざわめきは入れない（つながない）
      for (; now < len - 0.2; now += 0.02) { const q = cues.filter(x => x.t <= now + 1e-6).at(-1); if (q) Snd.music(q.on, q.lv, false, q.desp, false); }
      const d = (await c.startRendering()).getChannelData(0); let peak = 0; for (const x of d) peak = Math.max(peak, Math.abs(x));
      const pcm = new Int16Array(d.length); for (let i = 0; i < d.length; i++) pcm[i] = d[i] / peak * 0.8 * 32767;
      const u = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { b64: btoa(s), peak };
    }, { cues, len });
    const pcm = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
    h.writeUInt32LE(44100, 24); h.writeUInt32LE(88200, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(OUT, Buffer.concat([h, pcm])); console.log(`\n  BGM: ${len.toFixed(1)}秒、元の最大値 ${peak.toFixed(2)}`);
  } finally { await browser.close(); }
}
export const saveCues = q => fs.writeFileSync(CUES, JSON.stringify(q, null, 1) + '\n');
// 直接実行したときは、前回の撮影の切り替え時刻で作る（初回は仮の1曲）
if (process.argv[1] === fileURLToPath(import.meta.url)) await makeBgm(fs.existsSync(CUES) ? JSON.parse(fs.readFileSync(CUES, 'utf8')) : { cues: [{ t: 0, on: true, lv: 0, desp: false }], len: 32 });
