const test = require('node:test'), assert = require('node:assert');
const { GE, src, html } = require('./load'), BOT = require('./bot'), C = GE.CFG;
const kinds = S => S.ch.reduce((o, c) => (o[c.kind] = (o[c.kind] || 0) + 1, o), {});
// 捕まらずに時間だけ進める（ゲージを毎回0に戻す）
function survive(sec, seed = 1, seen = []) { const S = GE.create(seed), K = GE.camPlace(GE.camCreate(S)), b = BOT.make(GE, 'average', seed); while (S.t < sec) { GE.tick(S, K, b(S, K)); S.p.hug = 0; seen.push(...S.ev.map(e => ({ ...e, t: S.t }))); S.ev.length = 0; } return S; }
function lone(kind, n = 1) { const S = GE.create(1); C.mateTimes.length; S.nMate = 99; S.nCoach = 1; S.ch.length = 0; for (let i = 0; i < n; i++) S.ch.push({ id: i, kind, x: S.p.x, y: S.p.y, h: 0, sp: 0, vx: 0, vy: 0, st: 'cling', t: 0, cd: 9, k: 1, lead: 0, side: 1, wob: 0, look: 0, slot: 0, hold: C.kinds[kind].hold }); return S; }

test('カードの境界：表示と判定が一致する', () => {
  for (const [t, c] of [[0, 'none'], [29.99, 'none'], [30, 'yellow'], [59.99, 'yellow'], [60, 'red'], [119.9, 'red'], [150, 'red']]) assert.equal(GE.card(t), c, String(t));
  for (let t = 29; t < 61; t += 0.013) { const s = +GE.shown(t).toFixed(1); assert.equal(GE.card(t), s >= 60 ? 'red' : s >= 30 ? 'yellow' : 'none'); }
});
test('結果画面の処分：30秒ごとの段階と境界', () => {
  for (const [t, c, n] of [[0, 'none', 0], [29.9, 'none', 0], [30, 'yellow', 0], [59.9, 'yellow', 0], [60, 'red', 0], [89.9, 'red', 0], [89.99, 'red', 0], [90, 'red', 1], [119.9, 'red', 1], [120, 'red', 2], [149.9, 'red', 2], [150, 'red', 3], [179.9, 'red', 3], [180, 'red', 4], [360, 'red', 10]]) assert.deepEqual([GE.card(t), GE.ban(t)], [c, n], String(t));
});
test('髪色：主人公は黒。ほかの全員は v3.1 のまま', async () => {
  const { HAIRC, lookOf } = await import('../src/person.js'), hc = (k, n) => Array.from({ length: n }, (_, i) => lookOf(k, i).hc);
  const rgb = HAIRC[lookOf('hero', 0).hc]; assert.ok([rgb >> 16, rgb >> 8 & 255, rgb & 255].every(v => v < 24), '主人公は黒');
  assert.deepEqual(HAIRC, [0x1b1310, 0x3a2416, 0x0e0c0c, 0x6b4522, 0x9a9ea3]); assert.deepEqual(hc('mate', 8), [0, 3, 2, 2, 1, 0, 0, 2]); assert.deepEqual(hc('foe', 3), [0, 1, 2]); assert.deepEqual(hc('fan', 4), [0, 3, 2, 1]);
  assert.deepEqual(['coach', 'ref', 'line', 'keeper'].map(k => lookOf(k, 0).hc), [4, 2, 0, 1]);
});
test('結果画面：「カードなし」の文言・空のカード枠が配布物にない', () => { assert.ok(!/カード(\s|\\n|<br>)*なし/.test(html)); assert.ok(!html.includes('#rCard.none')); assert.ok(!/<div id="rCard"/.test(html), 'カード欄は30秒以上のときだけ作る'); });
test('登場時刻：審判は60秒、観客は120秒より前に出ない', () => {
  let S = survive(59.9); assert.ok(!kinds(S).ref && !kinds(S).line && !kinds(S).fan); assert.equal(kinds(S).coach, 1); assert.equal(kinds(S).mate, C.mateTimes.length);
  S = survive(64); assert.equal(kinds(S).ref, 1); assert.equal(kinds(S).line, 2); assert.ok(!kinds(S).fan);
  S = survive(119.9); assert.ok(!kinds(S).fan); S = survive(126); assert.equal(kinds(S).fan, 2);
  S = survive(160); assert.equal(kinds(S).fan, 6);
});
test('観客の人数：120秒で2人、以降10秒ごとに1人、300秒で上限20人（画面の表示時刻で判定）', () => {
  const at = { 119.9: 0, 120: 2, 129.9: 2, 130: 3, 140: 4, 150: 5, 299.9: 19, 300: 20, 310: 20 }, got = {}, ev = [], S = GE.create(4), K = GE.camPlace(GE.camCreate(S)), b = BOT.make(GE, 'average', 4);
  while (S.t < 310.5) { // 毎コマ、式どおりの人数か。1/60秒ずつ足す端数があっても、表示が切り替わったコマで増える
    GE.tick(S, K, b(S, K)); S.p.hug = 0; ev.push(...S.ev.map(e => ({ ...e, t: S.t }))); S.ev.length = 0;
    const s = +GE.shown(S.t).toFixed(1), n = kinds(S).fan || 0; assert.equal(n, s < 120 ? 0 : Math.min(20, 2 + Math.floor((s - 120) / 10)), S.t + '秒'); if (s in at && !(s in got)) got[s] = n;
  }
  assert.deepEqual(got, at); assert.equal(ev.filter(e => e.type === 'crowd').length, 1, '節目の演出は1回だけ');
});
test('開始直後から味方がいる・触れる距離にはいない', () => { const S = GE.create(5); assert.equal(kinds(S).mate, 3); S.ch.forEach(c => assert.ok(Math.hypot(c.x - S.p.x, c.y - S.p.y) > 8)); });
test('節目の演出は各1回、正しい時刻', () => {
  const ev = []; survive(125, 2, ev);
  for (const [k, t] of [['shift', 15], ['yellow', 30], ['red', 60], ['crowd', 120]]) { const e = ev.filter(x => x.type === k); assert.equal(e.length, 1); assert.ok(Math.abs(e[0].t - t) < 0.03); }
});
test('接触＝即終了ではない／放置すると1人でも捕獲', () => { const S = lone('mate'); for (let i = 0; i < 60; i++) GE.step(S, 0); assert.ok(!S.over); while (!S.over && S.t < 9) GE.step(S, 0); assert.ok(S.over && S.t > 2 && S.t < 4.5, String(S.t)); assert.equal(S.by[0], 'mate'); });
test('人数が増えるほど早く捕まる', () => { const T = [1, 2, 3].map(n => { const S = lone('mate', n); while (!S.over) GE.step(S, 0); return S.t; }); assert.ok(T[0] > T[1] && T[1] > T[2]); });
test('左右に振れば剥がれ、直進では剥がれない', () => {
  let S = lone('mate'); for (let i = 0; i < 90; i++) GE.step(S, 0); assert.equal(S.p.sheds, 0);
  S = lone('mate'); for (let i = 0; i < 90; i++) GE.step(S, (Math.floor(i / 11) % 2 ? 1.4 : -1.4)); assert.equal(S.p.sheds, 1);
});
test('全員がフィールド内・数値が壊れない（30試合）', () => {
  for (let s = 1; s <= 30; s++) { const S = GE.create(s), K = GE.camPlace(GE.camCreate(S)), b = BOT.make(GE, 'skilled', s); while (!S.over && S.t < 400) { GE.tick(S, K, b(S, K)); assert.ok(Number.isFinite(K.x + K.y + K.yaw + K.dist)); S.ev.length = 0; assert.ok(Number.isFinite(S.p.x + S.p.y + S.p.hug)); assert.ok(S.p.x >= 1 && S.p.x <= C.W - 1 && S.p.y >= 1 && S.p.y <= C.H - 1); S.ch.forEach(c => assert.ok(c.x > -1 && c.x < C.W + 1 && c.y > -1 && c.y < C.H + 1, c.kind + c.st + c.x + ',' + c.y)); } assert.ok(S.over); }
});
test('同じ種なら同じ結果', () => { const f = () => { const S = GE.create(9), K = GE.camPlace(GE.camCreate(S)), b = BOT.make(GE, 'average', 9); while (!S.over) GE.tick(S, K, b(S, K)); return S.t; }; assert.equal(f(), f()); });
test('結果画面の一言実況（v3.5 で廃止）が配布物に残っていない。プレイ中の実況は残っている', () => {
  assert.equal(GE.comment, undefined); assert.equal(GE.SAY, undefined); for (const w of ['一言実況', 'rSay', 'BYSAY', 'わずか数秒！', '足し引きゼロ', '抱かれました', 'まさかのキーパー', '確保です']) assert.ok(!html.includes(w), w);
  for (const t of [0, 7, 12, 16, 25, 40, 70, 130]) for (let n = 0; n < 6; n++) assert.ok(GE.live(t, n).s && html.includes(GE.live(t, n).s));
});
test('配布物：外部参照なし・JS に <a href= なし', () => { const urls = (html.match(/https?:\/\/[^\s"'`)]+/g) || []).filter(u => !/^http:\/\/www\.w3\.org\//.test(u)); assert.deepEqual(urls, []); // w3.org は XML 名前空間の名前（通信しない）
  assert.ok(html.includes(src.trim()), 'npm run build が必要'); assert.ok(!/\bimport\s*\(|importScripts|\bfetch\(\s*["'`]/.test(html)); assert.ok(!/<a\s+href/i.test(html)); assert.ok(!/<(link|img|audio|script[^>]+src=)/i.test(html)); });
test('立ち止まる・一方向・その場で振るだけ、では30秒に届かない（各60試合）', () => {
  for (const k of ['still', 'up', 'oneway', 'holdRight', 'holdHalf', 'spin', 'wiggle', 'lap']) for (let s = 1; s <= 60; s++) { const S = GE.create(s), K = GE.camPlace(GE.camCreate(S)), b = BOT.dumb[k](GE, s); while (!S.over && S.t < 40) { GE.tick(S, K, b(S, K)); S.ev.length = 0; } assert.ok(S.over && S.t < 30, k + ' ' + S.t); }
});

test('喜び→必死：15秒で1人ずつ変わる。審判団は最初から止める側、観客は変わらない', () => {
  let S = survive(14.9); assert.ok(!S.shifted); assert.ok(S.ch.every(c => !c.desp)); S = survive(17); assert.ok(S.shifted); assert.ok(S.ch.every(c => c.desp)); S = survive(130); for (const c of S.ch) assert.equal(c.desp, c.kind !== 'fan', c.kind);
  assert.equal(GE.live(14.9, 0).mood, 'joy'); assert.equal(GE.live(15, 0).mood, 'desp');
});
test('相手選手：60秒前は止め側に1人もいない。60秒で3人加わり、最初から止める側', () => {
  for (const seed of [1, 2, 3]) {
    const ev = [], S = survive(59.95, seed, ev); assert.equal(kinds(S).foe, undefined); assert.equal(S.nFoe, 0); assert.ok(!ev.some(e => e.type === 'foe'));
    while (S.t < 60) GE.step(S, null); const F = S.ch.filter(c => c.kind === 'foe'); assert.equal(F.length, 3); assert.ok(F.every(c => c.desp && c.st === 'wake'), '喜びフェーズなし'); assert.equal(S.ev.filter(e => e.type === 'foe').length, 1); assert.equal(kinds(S).ref, 1, '主審も従来どおり60秒');
  }
  const S = survive(119, 2); assert.equal(kinds(S).foe, 3, '増え続けない'); assert.match(GE.live(60, 0).s, /相手チーム/);
});
test('相手選手：起き上がるまでは掴まない・動かない。そのあと追って、掴む', () => {
  const S = GE.create(1), [hx, hy] = C.foeHome[0]; S.nMate = 99; S.nCoach = S.nRef = 1; S.nLine = 2; S.ch.length = 0; S.t = 60; S.p.x = hx; S.p.y = hy + 0.5;
  GE.step(S, null); const f = S.ch[0]; for (let t = 0; t < C.foeWake - 0.1; t += GE.DT) { GE.step(S, null); assert.equal(f.st, 'wake'); assert.equal(f.x, hx); assert.equal(GE.weight(S), 0); }
  for (let i = 0; i < 30; i++) GE.step(S, null); assert.ok(S.ch.some(c => c.kind === 'foe' && c.st === 'cling'));
});
test('相手キーパー：59.9秒では追手にいない。60秒で1人だけ加わり、起き上がってから追って、掴む', () => {
  for (const seed of [1, 2, 3]) {
    const ev = [], S = survive(59.9, seed, ev), K = S.ch.filter(c => c.kind === 'keeper'); assert.ok(S.t < 60); assert.equal(K.length, 0); assert.equal(S.nKeeper, 0);
    S.ev.length = 0; while (S.t < 60) { assert.ok(!kinds(S).keeper); GE.step(S, null); } assert.equal(kinds(S).keeper, 1); assert.equal(kinds(S).foe, 3); const k = S.ch.find(c => c.kind === 'keeper'); assert.ok(k.desp && k.st === 'wake'); assert.deepEqual([k.x, k.y], C.keeperHome); assert.equal(S.ev.filter(e => e.type === 'foe').length, 1, '演出の回数は同じ');
  }
  assert.equal(kinds(survive(125, 2)).keeper, 1, '増えない'); const { sp, turn, reach, weight, hold } = C.kinds.keeper; assert.deepEqual({ sp, turn, reach, weight, hold }, C.kinds.foe, 'foe と同等');
  // 離れて立つ主人公へ実際に走って行って掴み、1人でも捕まえられる
  const S = GE.create(1); S.nMate = S.nFoe = 99; S.nCoach = S.nRef = 1; S.nLine = 2; S.ch.length = 0; S.t = 60; S.p.x = 24; S.p.y = 20; GE.step(S, null); const k = S.ch[0]; assert.equal(S.ch.length, 1);
  for (let t = 0; t < C.foeWake - 0.1; t += GE.DT) { GE.step(S, null); assert.equal(k.st, 'wake'); assert.deepEqual([k.x, k.y], C.keeperHome); }
  for (let i = 0; i < 60; i++) GE.step(S, null); assert.equal(k.st, 'run'); assert.ok(k.y > 6, '追っている'); while (!S.over && S.t < 80) GE.step(S, null); assert.ok(S.over); assert.deepEqual(S.by, ['keeper']);
  assert.match(GE.NAMES.keeper, /キーパー/);
});
test('捕獲シーンのハート：表示が15.0秒になる前まで。15.0秒からは出さない', () => { for (const [t, h] of [[3, true], [14, true], [14.99, true], [15 - 1e-9, false], [15, false], [15.1, false], [60, false], [150, false]]) assert.equal(GE.tender(t), h, String(t)); });
test('ユニフォーム：自チーム＝青、相手＝赤。審判団・観客は赤い相手と紛れない', async () => {
  const { KITS, FANC, MARK, lookOf } = await import('../src/person.js');
  const hsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; return { s: M ? d / M : 0, h: !d ? 0 : (60 * (M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360 }; };
  const blue = c => { const q = hsl(c); return q.s > 0.5 && q.h > 205 && q.h < 235; }, red = c => { const q = hsl(c); return q.s > 0.5 && (q.h > 345 || q.h < 15); }, kit = (k, i = 0) => KITS[lookOf(k, i).kit];
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0), con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.ok(blue(kit('hero').shirt)); for (let i = 0; i < C.mateTimes.length; i++) assert.ok(blue(kit('mate', i).shirt)); assert.ok(blue(kit('coach').shirt)); for (let i = 0; i < 3; i++) assert.ok(red(kit('foe', i).shirt)); assert.ok(red(kit('keeper').shirt));
  for (const k of ['hero', 'mate', 'foe', 'keeper']) { const K = kit(k); assert.ok(con(K.trim, K.shirt) >= 4.5, k + ' 背番号'); assert.ok(con(K.shortTrim, K.shorts) >= 4.5, k + ' パンツの番号'); }
  for (const k of ['ref', 'line']) assert.ok(!blue(kit(k).shirt) && !red(kit(k).shirt), k); for (const f of FANC) assert.ok(!f.some(c => c.length === 7 && red(c)), '観客に赤なし');
  assert.ok(blue(MARK.mate) && blue(MARK.coach) && red(MARK.foe) && red(MARK.keeper) && !red(MARK.ref) && !red(MARK.line) && !red(MARK.fan));
});
test('スティック：画面の上＝カメラの奥、右＝画面の右。結果が画面の動きと一致する', () => {
  for (const yaw of [0, 1, 2.5, -2]) for (const a of [0, 0.8, 1.57, 3, -1.2]) { const C = GE.camPlace({ x: 24, y: 36, yaw, yv: 0, z: 0.3 }), h = GE.stickToWorld(C, a), o = GE.project(C, 24, 36, 0), q = GE.project(C, 24 + Math.cos(h) * 0.3, 36 + Math.sin(h) * 0.3, 0), dx = q.x - o.x, dy = q.y - o.y; if (Math.abs(Math.sin(a)) > 0.1) assert.equal(Math.sign(dx), Math.sign(Math.sin(a))); if (Math.abs(Math.cos(a)) > 0.1) assert.equal(Math.sign(dy), Math.sign(Math.cos(a))); }
});
test('カメラ：後ろ斜め上から追い、走る向きの後ろへ回り込み、主人公を映し続ける', () => {
  const S = GE.create(1), C = GE.camPlace(GE.camCreate(S)); S.nMate = 99; S.nCoach = 1; S.ch.length = 0; S.p.y = 36; C.y = 36; for (let i = 0; i < 12; i++) { GE.step(S, 0); GE.camStep(C, S, GE.DT); } const lag = Math.abs(GE.wrap(S.p.h - C.yaw)); assert.ok(lag > 0.5, 'すぐには回らない（遅れて追う）' + lag); for (let i = 0; i < 150; i++) { GE.step(S, S.p.x > 40 ? Math.PI : 0); GE.camStep(C, S, GE.DT); }
  const T = GE.create(1), K = GE.camPlace(GE.camCreate(T)), b = BOT.make(GE, 'skilled', 4); T.nMate = T.nMate; let n = 0, ok = 0; while (T.t < 60) { GE.tick(T, K, b(T, K)); T.p.hug = 0; T.ev.length = 0; n++; const q = GE.project(K, T.p.x, T.p.y, 0.9); if (q.front && Math.abs(q.x) < 0.8 && q.y < 0.5 && q.y > -0.8) ok++; assert.ok(K.hgt > 3.5 && K.dist > 6); } assert.equal(ok, n, '主人公は常に画面の中');
});
