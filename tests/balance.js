// 難易度の計測：node tests/balance.js [人数] [ボット名,…]
// 試合は種ごとに独立なので、CPU のコア数だけ手分けする（結果は1本で走らせたときと同じ）
const { fork } = require('child_process'), os = require('os'), { GE } = require('./load'), BOT = require('./bot');
// 調整の試行用：TUNE='CFG.speed=8.2' のように上書きできる
if (process.env.TUNE) new Function('CFG', process.env.TUNE)(GE.CFG);
const CAP = 300;
function play(name, s) {
  const S = GE.create(s), C = GE.camPlace(GE.camCreate(S)), b = BOT.LEVELS[name] ? BOT.make(GE, name, s) : BOT.dumb[name](GE, s); let vt = 0, vn = 0;
  while (!S.over && S.t < CAP) { GE.tick(S, C, b(S, C)); if (!GE.weight(S)) { const n = S.ch.filter(c => c.st !== 'down').sort((x, y) => Math.hypot(x.x - S.p.x, x.y - S.p.y) - Math.hypot(y.x - S.p.x, y.y - S.p.y))[0]; if (n && Math.hypot(n.x - S.p.x, n.y - S.p.y) < 9) { vt++; if (GE.visible(C, n, 1)) vn++; } } S.ev.length = 0; }
  return { s, t: S.t, sh: S.p.sheds, dg: S.p.dodges, by: S.by && S.by[0], vt, vn };
}
function report(name, Q) {
  const N = Q.length, R = Q.map(q => q.t).sort((a, b) => a - b), sum = k => Q.reduce((a, q) => a + q[k], 0), by = {}; for (const q of Q.sort((a, b) => a.s - b.s)) if (q.by) by[q.by] = (by[q.by] || 0) + 1;
  const P = x => (100 * R.filter(t => t >= x).length / N).toFixed(1).padStart(5) + '%', q = p => R[Math.floor(p * (N - 1))].toFixed(1).padStart(6), L = R.filter(t => t >= 60);
  console.log(name.padEnd(12), 'p10', q(.1), 'med', q(.5), 'p90', q(.9), 'max', q(1), '| 30s', P(30), '60s', P(60), '75s', P(75), '90s', P(90), '120s', P(120), '150s', P(150), '| 60秒到達者のその後の中央値', L.length ? '+' + (L[L.length >> 1] - 60).toFixed(1) + '秒' : '-', '| 振払', (sum('sh') / N).toFixed(1), 'かわし', (sum('dg') / N).toFixed(1), '最寄りの追手が画面内', (100 * sum('vn') / sum('vt')).toFixed(0) + '%', JSON.stringify(by));
}
if (process.send) process.on('message', m => process.send(m.seeds.map(s => play(m.name, s))));
else {
  const N = +process.argv[2] || 400, all = [...Object.keys(BOT.LEVELS), ...Object.keys(BOT.dumb)], pick = process.argv[3] ? process.argv[3].split(',') : process.env.QUICK ? Object.keys(BOT.LEVELS) : all;
  const jobs = [], out = {}; for (const name of pick) { out[name] = []; for (let s = 1; s <= N; s += 25) jobs.push({ name, seeds: Array.from({ length: Math.min(25, N - s + 1) }, (_, i) => (s + i) * 7919) }); }
  for (let i = 0; i < Math.min(os.availableParallelism(), jobs.length); i++) { const w = fork(__filename); let cur; const next = () => { cur = jobs.shift(); if (cur) w.send(cur); else w.disconnect(); }; w.on('message', r => { out[cur.name].push(...r); if (out[cur.name].length === N) report(cur.name, out[cur.name]); next(); }); w.on('exit', c => { if (c) process.exitCode = 1; }); next(); }
}
