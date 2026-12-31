// 画面：進行・カメラ・HUD・入力。ルールは logic.js（window.GE）が持つ
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Cast, Wipe, INTRO, KICK, IN } from './cast.js';
import { MARK } from './person.js';
import { Snd } from './sfx.js';
import { clamp, mix, smooth, FONT } from './util.js';
const GE = window.GE, CFG = GE.CFG, W = 360, H = 640, $ = id => document.getElementById(id), rnd = () => Math.random(), DEBUG = /[?&]debug\b/.test(location.search);
const app = $('app'), hudC = $('hud'), g = hudC.getContext('2d');
let S = GE.create(1), C = GE.camPlace(GE.camCreate(S)), phase = 'title', ready = false, paused = false, manual = false, clock = 0, acc = 0, T = 0, endT = 0, mood = 0, shake = 0, flash = 0, pulse = 0;
let banner = null, nextBanner = null, pops = [], bits = [], says = [], sayCd = 1, events = [], result = null, fired = {}, liveN = 0, liveT = 0, liveS = null, best = 0, orbit = 0, step = 0;
try { best = +localStorage.getItem('goalEscapeBest') || 0; Snd.muted = localStorage.getItem('goalEscapeMute') === '1'; } catch (_) { }
const sfx = n => Snd.play(n);

/* ---------- 3D の準備 ---------- */
let R = null, scene, cam, world, cast, wipe, conf, ratio = 1, wipeOn = null;
try { R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch (_) { $('nogl').classList.remove('hide'); $('title').classList.add('hide'); }
function* setup() {
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95; R.autoClear = false;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(CFG.cam.fov, CFG.cam.aspect, 0.15, 260); yield;
  world = buildWorld(R, scene); yield; cast = new Cast(scene, world); cast.reset(); yield* cast.prewarm(); wipe = new Wipe(world.env); yield;
  const N = 260; conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 }), N); conf.frustumCulled = false; const col = [0xffd23f, 0xe0202c, 0xffffff, 0x4aa3ff].map(c => new THREE.Color(c)); for (let i = 0; i < N; i++) conf.setColorAt(i, col[i % 4]); conf.userData.a = 0; scene.add(conf);
  // 笑顔と必死の顔を両方とも先に送っておく（転換の瞬間に止まらないように）
  for (const f of ['desp', 'joy']) { for (let i = 0; i < 7; i++) { const c = { id: 900 + i, kind: 'mate', h: 0 }; const p = cast.person(c).p; p.setFace(f); p.g.visible = true; } for (let i = 0; i < 3; i++) { const p = cast.person({ id: 960 + i, kind: 'foe', h: 0 }).p; p.setFace(f === 'joy' ? 'stern' : f); p.g.visible = true; } { const p = cast.person({ id: 970, kind: 'keeper', h: 0 }).p; p.setFace(f === 'joy' ? 'stern' : f); p.g.visible = true; } cast.person({ id: 950, kind: 'coach', h: 0 }).p.setFace(f); cast.hero.setFace(f === 'joy' ? 'joy' : 'panic'); R.compile(scene, cam); scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m)) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) R.initTexture(m[k]); }); yield; }
  wipe.update('shift', 0, 0, 0); R.compile(wipe.scene, wipe.cam); cast.reset(); yield;
}

/* ---------- カメラ ---------- */
const V = new THREE.Vector3(), eye = new THREE.Vector3(), at = new THREE.Vector3(), eye2 = new THREE.Vector3(), at2 = new THREE.Vector3(); let fov = 62;
function chase(e, a) { const c = Math.cos(C.yaw), s = Math.sin(C.yaw), K = CFG.cam; e.set(C.x - c * C.dist, C.hgt, C.y - s * C.dist); a.set(C.x + c * K.ahead, K.lookY, C.y + s * K.ahead); }
function aim() {
  if (phase === 'title') { const k = Math.floor(clock / 7) % 3, z = titleZ(); fov = [40, 34, 44][k]; eye.set(...[[25.1, 1.55, z + 5.0], [20.4, 1.3, z + 4.4], [23.0, 2.6, z + 5.6]][k]); at.set(24.0, [1.28, 1.15, 1.15][k], z - 1.2); }
  else if (phase === 'intro') {
    const [x, z] = cast.heroAt || [30, 28]; fov = 50;
    if (T < 2.02) { eye.set(x + 1.7, 1.35, z + 4.6); at.set(x - 0.6, 1.0, z - 4); }
    else if (T < 2.95) { eye.set(21.6, 0.75, -0.9); at.set(26.2, 1.5, 6); fov = 58; }
    else if (T < 5.0) { const a = (cast.hh || 0) + 0.42; eye.set(x + Math.cos(a) * 4.1, 1.45, z + Math.sin(a) * 4.1); at.set(x, 1.22, z); fov = 44; /* 顔の正面から並走 */ }
    else { chase(eye, at); const k = smooth(5.15, INTRO, T); fov = mix(54, CFG.cam.fov, k); eye2.set(x + 0.7, 2.1, z - 3.6); at2.set(x, 1.3, z + 4); eye.lerpVectors(eye2, eye, k); at.lerpVectors(at2, at, k); }
  } else {
    chase(eye, at); fov = CFG.cam.fov; if (phase === 'caught' || phase === 'result') { const k = smooth(0, 0.8, endT), p = S.p, a = Math.atan2(36 - p.y, 24 - p.x) - 0.4 + orbit * 0.12; /* 必ずピッチの内側から写す（看板に隠れない） */ eye2.set(p.x + Math.cos(a) * 5.4, 3.0, p.y + Math.sin(a) * 5.4); at2.set(p.x, phase === 'result' ? 0.6 : 1.0, p.y); eye.lerp(eye2, k); at.lerp(at2, k); fov = mix(fov, 46, k); }
  }
  if (shake > 0) { eye.x += Math.sin(clock * 83) * shake * 0.22; eye.y += Math.cos(clock * 71) * shake * 0.2; }
  cam.fov = fov; cam.position.copy(eye); cam.lookAt(at); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cast.cam.copy(eye);
}
const titleZ = () => 14 + (clock % 7) * 5.6;
// 3D の点 → HUD の座標（360x640）。z>0 はカメラの前
const P2 = (x, y, h) => { V.set(x, h, y).applyMatrix4(cam.matrixWorldInverse); const f = V.z < 0; V.applyMatrix4(cam.projectionMatrix); return { x: (V.x + 1) * W / 2, y: (1 - V.y) * H / 2, f }; };

/* ---------- 進行 ---------- */
const show = (id, on) => $(id).classList.toggle('hide', !on);
function resetFx() { banner = nextBanner = null; pops = []; bits = []; says = []; sayCd = 1; shake = flash = pulse = 0; liveN = 0; liveT = 0; liveS = null; orbit = 0; endT = 0; cast.reset(); cast.hh = undefined; }
function start() {
  if (!ready) return; Snd.init(); sfx('tap'); S = GE.create((rnd() * 4294967296) >>> 0); C = GE.camPlace(GE.camCreate(S)); resetFx(); fired = {}; T = 0; acc = 0; result = null; mood = 0; touchUp(); world.ad('intro'); conf.userData.a = 0;
  phase = 'intro'; show('title', false); show('result', false); sfx('whistle');
}
function beginPlay() { phase = 'play'; acc = 0; T = INTRO; world.ad('joy'); conf.userData.a = 1; cast.world.goal.userData.bulge(0, 0, 0); pops.push({ s: '逃げろ！！', mid: 1, y: 250, t: 0, life: 1.1, size: 46, col: '#ffe04a' }); events.push({ type: 'play' }); }
function finish() {
  const t = GE.shown(S.t), nb = t > best; if (nb) { best = t; try { localStorage.setItem('goalEscapeBest', String(best)); } catch (_) { } }
  const by = S.by[0]; result = { time: t, card: GE.card(S.t), ban: GE.ban(S.t), by, count: S.by.length, newBest: nb, best }; phase = 'result';
  const sm = document.createElement('small'); sm.textContent = '秒'; $('rTime').replaceChildren(t.toFixed(1), sm); $('rBest').textContent = nb ? '自己ベスト更新！' : '自己ベスト ' + best.toFixed(1) + '秒';
  $('rCard')?.remove(); // 30秒未満（none）は表示欄ごと出さない
  if (result.card !== 'none') { const rc = document.createElement('div'), sp = document.createElement('span'); rc.id = 'rCard'; rc.className = result.card; sp.innerText = { yellow: 'イエロー\nカード', red: 'レッド\nカード' }[result.card]; rc.append(sp); if (result.ban) { const b = document.createElement('b'); b.textContent = '＋' + result.ban + '試合出場停止'; sp.className = 'up'; rc.append(b); } $('rWhy').before(rc); }
  $('rWhy').textContent = '捕まえた人：' + GE.NAMES[by] + (S.by.length > 1 ? 'ほか' + (S.by.length - 1) + '人' : ''); show('result', true); events.push({ type: 'result' });
}
function toTitle() { phase = 'title'; S = GE.create(1); C = GE.camPlace(GE.camCreate(S)); resetFx(); mood = 0; world.ad('intro'); conf.userData.a = 0; show('result', false); show('title', true); bestText(); }
const bestText = () => { $('bestT').textContent = best ? '自己ベスト ' + best.toFixed(1) + '秒' : ''; };
const burst = (x, y, n, c, k) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, v = 40 + rnd() * 120; bits.push({ wx: x, wy: y, x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 4 + rnd() * 4, c, life: 0.6 + rnd() * 0.35, k }); } };
const LINES = {
  joy: { mate: ['おめでと〜！', 'ナイスゴール！', '待って〜！', 'ぎゅっとさせて〜！'], coach: ['感動したぞ！', '来い！胸に！'] },
  desp: { mate: ['止まれーっ！！', 'もう十分だろ！', '試合に戻れ！', 'そっち塞いで！', '誰か止めろ！'], coach: ['言うことを聞けぇ！', 'もういい！戻れ！'], ref: ['止まりなさい！', '時間です！'], line: ['旗！旗見て！', '戻りなさい！'], foe: ['もう止まれよ！', '早く試合させろ！', '俺たちも止める！'], keeper: ['もう止まれよ！', '早く試合させろ！', '俺たちも止める！'], fan: ['サインくれ〜！', '最高だ〜！', '握手だけ！'] }
};
function onEvents() {
  const ev = S.ev; S.ev = [];
  for (const e of ev) {
    events.push(e); const d = S.shifted;
    if (e.type === 'grab') { sfx('grab'); shake = Math.max(shake, 0.4); burst(e.x, e.y, d ? 6 : 9, d ? '#fff' : '#ff7aa8', d ? 'star' : 'heart'); pops.push({ s: d ? 'ガシッ！' : 'ぎゅっ♥', hero: 1, t: 0, life: 0.7, size: 22, col: d ? '#fff' : '#ffb3cf' }); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { } }
    else if (e.type === 'shed') { sfx('shed'); shake = Math.max(shake, 0.25); burst(e.x, e.y, 10, '#ffe04a', 'star'); pops.push({ s: '振り払った！', hero: 1, t: 0, life: 0.8, size: 22, col: '#ffe04a' }); }
    else if (e.type === 'dive') sfx('dive');
    else if (e.type === 'dodge') { sfx('dodge'); if (!GE.weight(S) && !pops.some(q => q.s === 'スカッ')) pops.push({ s: 'スカッ', x: e.x, y: e.y, t: 0, life: 0.7, size: 19, col: '#fff' }); }
    else if (e.type === 'shift') { sfx('shift'); world.ad('desp'); conf.userData.a = 0; pulse = 1; shake = 0.6; liveT = 0; says = []; banner = { k: 'shift', t: 0, life: 3.0, a: '空気が変わった…', a2: '味方が本気だ！', b: 'お祝い終了。全員で止めにくる' }; }
    else if (e.type === 'yellow') { sfx('card'); banner = { k: 'yellow', t: 0, life: 2.3, a: 'イエローカード！', b: '30秒逃走：祝福の受け取り拒否' }; }
    else if (e.type === 'red') { sfx('card'); flash = 0.3; banner = { k: 'red', t: 0, life: 2.3, a: 'レッドカード！', b: '60秒逃走：審判団も追ってくる' }; }
    else if (e.type === 'foe') { nextBanner = { k: 'foe', t: 0, life: 2.6, a: '相手チームも来た！', b: '赤い選手たちまで止めにくる' }; liveT = 3.4; liveN = 0; liveS = GE.live(S.t, liveN++); liveS.t = 0; }
    else if (e.type === 'crowd') { sfx('crowd'); flash = 0.4; shake = 0.8; banner = { k: 'crowd', t: 0, life: 2.3, a: '観客乱入！！', b: '120秒逃走：もう誰にも止められない' }; }
    else if (e.type === 'caught') { sfx('caught'); phase = 'caught'; endT = 0; acc = 0; banner = nextBanner = null; flash = 0.5; shake = 0.7; touchUp(); if (!GE.tender(S.t)) { bits = bits.filter(b => b.k !== 'heart'); pops = pops.filter(q => q.s !== 'ぎゅっ♥'); } /* 直前に出たハートも持ち込まない */ }
  }
}
function talk(dt) {
  sayCd -= dt; says = says.filter(s => (s.t += dt) < 1.5 && s.c.st === 'run'); if (sayCd > 0 || says.length > 1) return; sayCd = 0.8 + rnd() * 0.8;
  const near = S.ch.filter(c => c.st === 'run' && GE.visible(C, c, 0.8) && Math.hypot(c.x - S.p.x, c.y - S.p.y) > 2.5 && Math.hypot(c.x - S.p.x, c.y - S.p.y) < 18 && !says.some(s => s.c === c));
  if (near.length) { const c = near[Math.floor(rnd() * near.length)], L = ((c.desp || c.kind === 'fan') ? LINES.desp : LINES.joy)[c.kind]; if (L) says.push({ c, s: L[Math.floor(rnd() * L.length)], t: 0, d: c.desp }); }
}
const once = (k, f) => { if (!fired[k]) { fired[k] = 1; f(); } };
function update(dt) {
  if (paused || !ready) return; clock += dt; step = dt; shake = Math.max(0, shake - dt * 1.6); flash = Math.max(0, flash - dt * 1.8); pulse = Math.max(0, pulse - dt * 0.55); if (banner && (banner.t += dt) > banner.life) { banner = nextBanner; nextBanner = null; if (banner) sfx('shift'); }
  pops = pops.filter(p => (p.t += dt) < p.life); bits = bits.filter(b => { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 260 * dt; return b.life > 0; }); world.update(dt);
  if (phase === 'title') { cast.title(dt, clock, titleZ()); }
  else if (phase === 'intro') {
    T += dt; if (T > KICK) once('kick', () => sfx('kick')); if (T > IN) once('goal', () => { sfx('net'); sfx('goal'); shake = 0.7; flash = 0.35; world.ad('joy'); conf.userData.a = 1; }); cast.intro(S, T, dt, clock); if (T >= INTRO) beginPlay();
  } else {
    if (phase === 'play') { acc += dt; let n = 0; while (acc >= GE.DT - 1e-9 && !S.over && n++ < 6) { acc -= GE.DT; GE.tick(S, C, stick.a); } onEvents(); if (phase === 'play') { talk(dt); if ((liveT -= dt) <= 0) { liveT = 3.4; liveS = GE.live(S.t, liveN++); liveS.t = 0; } } }
    if (phase === 'caught' || phase === 'result') { endT += dt; orbit += dt; GE.pile(S, dt); if (phase === 'caught') { if (rnd() < dt * 14) { const h = GE.tender(S.t); burst(S.p.x + (rnd() - 0.5) * 2, S.p.y, 1, h ? '#ff7aa8' : '#fff', h ? 'heart' : 'star'); } if (endT > 2.6) finish(); } }
    if (liveS) liveS.t += dt; mood += clamp((S.shifted ? 1 : 0) - mood, -dt / 1.1, dt / 1.1); cast.play(S, dt, clock, S.over);
  }
  if (banner) wipe.update(banner.k, banner.t, dt, clock); world.mood(mood); aim(); confetti(dt);
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1); let ca = 0;
function confetti(dt) { // 目の前に舞う紙吹雪。転換と同時に止む
  ca += clamp(conf.userData.a - ca, -dt * 0.8, dt * 3); conf.visible = ca > 0.01; if (!conf.visible) return; conf.count = Math.floor(260 * ca);
  for (let i = 0; i < conf.count; i++) { const a = i * 12.9898, f = v => v - Math.floor(v), sp = 0.8 + f(a * 3.1) * 0.8, y = 7 - ((clock * sp + f(a) * 7) % 7), x = at.x + (f(a * 7.3 - at.x / 18) - 0.5) * 18, z = at.z + (f(a * 5.7 - at.z / 18) - 0.5) * 18; V.set(x + Math.sin(clock * 2 + a) * 0.3, y, z); Q.setFromEuler(EU.set(clock * 5 + a, clock * 3 + a * 2, a)); conf.setMatrixAt(i, M4.compose(V, Q, one)); } conf.instanceMatrix.needsUpdate = true;
}

/* ---------- 描画 ---------- */
const PX = { x: 8, w: 118, h: 98, y: 116 };
function draw() {
  if (!ready) return; const c = Math.cos(C.yaw), s = Math.sin(C.yaw), f = phase === 'intro' || phase === 'title' ? [at.x, at.z] : [C.x + c * 5, C.y + s * 5]; world.focus(Math.round(f[0] * 4) / 4, Math.round(f[1] * 4) / 4);
  const w = app.clientWidth, h = app.clientHeight; R.setScissorTest(false); R.setViewport(0, 0, w, h); R.clear(); R.render(scene, cam); wipeOn = null;
  if (banner) { const k = w / W, ox = slide(banner), r = { x: (PX.x + ox) * k, y: h - (PX.y + PX.h) * k, w: PX.w * k, h: PX.h * k }; if (r.x < w && r.x + r.w > 0) { wipe.cam.aspect = PX.w / PX.h; wipe.cam.updateProjectionMatrix(); R.shadowMap.enabled = false; R.setViewport(r.x, r.y, r.w, r.h); R.setScissor(r.x, r.y, r.w, r.h); R.setScissorTest(true); R.clear(); R.render(wipe.scene, wipe.cam); R.setScissorTest(false); R.shadowMap.enabled = true; wipeOn = banner.k; } }
  hud();
}
const slide = b => (1 - smooth(0, 0.18, b.t)) * W - smooth(b.life - 0.25, b.life, b.t) * W * 1.1;
function text(s, x, y, size, col, edge, align) { g.font = '900 ' + size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle'; if (edge) { g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.2); g.strokeStyle = edge; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); }
const rr = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
function heart(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r); g.fill(); }
function star(x, y, r, c) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 1.57, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
function hud() {
  const sc = hudC.width / W; g.setTransform(sc, 0, 0, sc, 0, 0); g.clearRect(0, 0, W, H); const p = S.p;
  // 周辺減光。必死になると濃く、転換の瞬間は赤く脈打つ
  const vg = g.createRadialGradient(W / 2, H * 0.52, 200, W / 2, H * 0.52, 430); vg.addColorStop(0, 'rgba(6,10,20,0)'); vg.addColorStop(1, `rgba(${Math.round(6 + pulse * 170)},8,18,${0.36 + mood * 0.2 + pulse * 0.25})`); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (phase === 'title') return;
  for (const b of bits) { const q = P2(b.wx, b.wy, 1.2); if (!q.f) continue; g.globalAlpha = Math.min(1, b.life * 3); (b.k === 'heart' ? heart : star)(q.x + b.x, q.y + b.y, b.r, b.c); g.globalAlpha = 1; }
  if (phase === 'play') {
    for (const c of S.ch) { const q = cast.info.get(c.id); if (q && q.flash > 0.25 && (c.st === 'run' || c.st === 'wake')) { const o = P2(c.x, c.y, 2.35); if (o.f) text('！', o.x, o.y - 6 - Math.max(0, q.flash - 0.9) * 60, 34, '#ff3b30', '#fff'); } else if (c.st === 'tele') { const o = P2(c.x, c.y, 2.3); if (o.f) text('！', o.x, o.y, 28, '#ffe04a', '#7d1010'); } }
    says.forEach(bubble); arrows();
  }
  for (const q of pops) { const k = q.t / q.life, o = q.mid ? { x: W / 2, y: q.y, f: 1 } : q.hero ? P2(p.x, p.y, 0) : P2(q.x, q.y, 1.6); if (!o.f) continue; g.globalAlpha = Math.min(1, (1 - k) * 3); const z = q.size * (1 + Math.max(0, 0.12 - q.t) * 5); text(q.s, clamp(o.x, 76, W - 76), clamp(o.y + (q.hero ? 22 : 0) - k * 16, 225, q.hero ? H - 190 : H - 30), z, q.col, '#5e0d12'); g.globalAlpha = 1; }
  if (phase === 'intro') introText(); else if (phase === 'play' || phase === 'caught') { top(); gauge(); if (banner) drawBanner(); }
  if (phase === 'play') { if (!p.moved) { const a = clock * 1.3, k = Math.sin(a) * 0.9; ring(W / 2, 505, Math.sin(k) * 32, -Math.cos(k) * 32); text('ドラッグで走る', W / 2, 580, 24, '#fff', '#10131a'); } if (stick.on) ring(stick.x, stick.y, stick.kx, stick.ky); }
  if (phase === 'caught') text(S.shifted ? '確保！！' : 'つかまった！', W / 2, 190, 50 * (1 + Math.max(0, 0.2 - endT) * 6), '#fff', '#c2185b');
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.8, flash)})`; g.fillRect(0, 0, W, H); }
}
function top() {
  rr(10, 10, 264, 66, 9, 'rgba(12,15,22,.82)'); const t = GE.shown(S.t).toFixed(1); text(t, 22, 33, 34, '#fff', null, 'left'); const w = g.measureText(t).width; text('秒', 26 + w, 39, 15, '#fff', null, 'left');
  const nx = S.t < 30 ? ['イエローまで', 30] : S.t < 60 ? ['レッドまで', 60] : S.t < 120 ? ['観客乱入まで', 120] : null; text(nx ? nx[0] + 'あと' + Math.ceil(nx[1] - S.t) + '秒' : 'スタジアム全員が敵', 264, 31, 13, nx ? '#d5dbe6' : '#ffb52e', null, 'right');
  const x0 = 24, x1 = 258, X = v => x0 + (x1 - x0) * Math.min(1, v / 120); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x0, 59, x1 - x0, 5); g.fillStyle = S.t >= 60 ? '#ff5252' : S.t >= 30 ? '#ffd91f' : '#fff'; g.fillRect(x0, 59, X(S.t) - x0, 5);
  for (const [v, c] of [[30, '#ffd91f'], [60, '#e3231f']]) { g.fillStyle = S.t >= v ? c : 'rgba(255,255,255,.25)'; g.beginPath(); g.roundRect(X(v) - 5, 54, 10, 14, 2); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } g.fillStyle = S.t >= 120 ? '#ffb52e' : '#dfe3ea'; for (const d of [-5, 0, 5]) { g.beginPath(); g.arc(x1 + d, 58, 3, 0, 7); g.fill(); g.fillRect(x1 + d - 3, 61.5, 6, 4); }
  if (liveS && phase === 'play') { const d = liveS.mood === 'desp', k = smooth(0, 0.2, liveS.t); g.globalAlpha = k; rr(10, 81, 340, 26, 6, d ? 'rgba(20,8,10,.88)' : 'rgba(255,255,255,.93)'); rr(10, 81, 50, 26, 6, d ? '#e3231f' : '#ff5c93'); text(d ? '制止' : '祝福', 35, 94.5, 15, '#fff'); let z = 14.5; g.font = '900 14.5px ' + FONT; const mw = g.measureText(liveS.s).width; if (mw > 276) z *= 276 / mw; text(liveS.s, 68, 94.5, z, d ? '#ffd9d2' : '#7a1238', null, 'left'); g.globalAlpha = 1; }
}
function gauge() {
  const p = S.p, w = GE.weight(S); if (phase !== 'play') return; if (p.hug > 0.01) { const o = P2(p.x, p.y, 2.25), x = clamp(o.x, 50, W - 50), y = clamp(o.y - 8, 226, H - 60); rr(x - 38, y - 8, 80, 16, 8, 'rgba(40,6,18,.88)'); rr(x - 35, y - 5, 74 * p.hug, 10, Math.min(5, 37 * p.hug), p.hug > 0.65 && Math.sin(clock * 22) > 0 ? '#fff' : '#ff4f8b'); heart(x - 41, y, 9, '#ff4f8b'); if (w) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 35, y + 10, 74, 5); g.fillStyle = '#ffe04a'; g.fillRect(x - 35, y + 10, 74 * p.shake, 5); } }
  if (w) text('左右にブンブン！', W / 2 + Math.sin(clock * 20) * 9, H - 150, 28, '#ffe04a', '#7d1010');
}
function drawBanner() {
  const b = banner, ox = slide(b), y = PX.y, h = PX.h, x = PX.x + ox, d = b.k === 'shift' && b.t > 0.75, bg = { shift: d ? '#c3161c' : '#ff5c93', yellow: '#17191d', red: '#17191d', foe: '#a8101a', crowd: '#e08a12' }[b.k];
  g.fillStyle = bg; g.beginPath(); g.moveTo(x + PX.w, y); g.lineTo(W + ox - 8, y); g.lineTo(W + ox - 8, y + h); g.lineTo(x + PX.w, y + h); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x, y, W - 16, h); g.beginPath(); g.moveTo(x + PX.w, y); g.lineTo(x + PX.w, y + h); g.stroke(); rr(x, y, 34, 15, 0, '#e3231f'); text('LIVE', x + 17, y + 8, 10, '#fff');
  const s = b.k === 'shift' && d ? b.a2 : b.a, cx = x + PX.w + (W - 16 - PX.w) / 2, z = d ? 1 + Math.max(0, 0.95 - b.t) * 2 : 1; g.save(); g.beginPath(); g.rect(x + PX.w + 2, y + 2, W - 20 - PX.w, h - 4); g.clip(); text(s, cx, y + 40, (b.k === 'crowd' ? 34 : b.k === 'foe' ? 23 : 26) * z, b.k === 'yellow' ? '#ffd91f' : b.k === 'red' ? '#ff6a62' : '#fff', b.k === 'crowd' ? '#8a1010' : null); if (b.k !== 'shift' || d) { let q = 14; g.font = '900 14px ' + FONT; const mw = g.measureText(b.b).width; if (mw > 208) q *= 208 / mw; text(b.b, cx, y + 72, q, '#fff'); } g.restore();
}
function introText() {
  if (T > IN && T < 3.9) { const k = 1 + Math.max(0, 0.2 - (T - IN)) * 1.5; g.save(); g.translate(W / 2, 150); g.rotate(-0.08); text('ゴーーール！！', 0, 0, 47 * k, '#ffe04a', '#a01010'); g.restore(); } if (T >= 5.1) text('…え、全員来る？', W / 2, 150, 30, '#fff', '#10131a'); g.globalAlpha = 0.65 + Math.sin(clock * 5) * 0.25; text('タップでスキップ', W / 2, H - 30, 15, '#fff', '#10131a'); g.globalAlpha = 1;
}
function bubble(s) { const o = P2(s.c.x, s.c.y, 2.2); if (!o.f) return; const y = o.y - 14; if (y < (banner ? 235 : 130) || y > H || o.x < 0 || o.x > W) return; g.font = '900 13px ' + FONT; const w = g.measureText(s.s).width + 16, x = clamp(o.x, w / 2 + 4, W - w / 2 - 4); g.globalAlpha = Math.min(1, s.t * 8, (1.5 - s.t) * 5); g.fillStyle = s.d ? '#c3161c' : '#fff'; g.beginPath(); if (s.d) for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, k = i % 2 ? 1 : 1.18; g.lineTo(x + Math.cos(a) * (w / 2 + 3) * k, y + Math.sin(a) * 15 * k); } else { g.roundRect(x - w / 2, y - 12, w, 24, 11); g.moveTo(o.x - 5, y + 11); g.lineTo(o.x + 5, y + 11); g.lineTo(o.x, y + 18); } g.fill(); text(s.s, x, y + 0.5, 13, s.d ? '#fff' : '#a01548'); g.globalAlpha = 1; }
function arrows() { // 画面に映っていない近い追手：主人公から見た向きに矢印
  const o = P2(S.p.x, S.p.y, 0.9); for (const c of S.ch) { if (c.st === 'down' || c.st === 'cling') continue; const dx = c.x - S.p.x, dy = c.y - S.p.y, d = Math.hypot(dx, dy); if (d > CFG.arrow) continue; const q = P2(c.x, c.y, 1.1); if (q.f && q.x > 4 && q.x < W - 4 && q.y > 112 && q.y < H - 4) continue; const a = GE.wrap(Math.atan2(dy, dx) - C.yaw) - Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), t = Math.min(ux ? ((ux > 0 ? W - 18 : 18) - o.x) / ux : 1e9, uy ? ((uy > 0 ? H - 18 : 126) - o.y) / uy : 1e9), k = clamp(1.7 - d / 14, 0.65, 1.5); g.save(); g.translate(o.x + ux * t, o.y + uy * t); g.rotate(a); g.scale(k, k); g.fillStyle = MARK[c.kind]; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -9); g.lineTo(-7, 9); g.closePath(); g.stroke(); g.fill(); g.restore(); }
}
function ring(x, y, kx, ky) { g.fillStyle = 'rgba(255,255,255,.12)'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,224,74,.9)'; g.beginPath(); g.arc(x + kx, y + ky, 20, 0, 7); g.fill(); }

/* ---------- 入力：触れた所が中心のスティック。a = 画面の上を0とした角度（時計回り） ---------- */
const stick = { on: false, x: 0, y: 0, kx: 0, ky: 0, a: null };
const toG = (x, y) => { const r = hudC.getBoundingClientRect(); return [(x - r.left) * W / r.width, (y - r.top) * H / r.height]; };
function touchDown(x, y) { if (paused) { resume(); return; } if (phase === 'intro') { if (T > 0.25) beginPlay(); return; } if (phase !== 'play') return; const q = toG(x, y); stick.on = true; stick.x = q[0]; stick.y = q[1]; stick.kx = stick.ky = 0; }
function touchMove(x, y) { if (!stick.on) return; const q = toG(x, y); let dx = q[0] - stick.x, dy = q[1] - stick.y; const d = Math.hypot(dx, dy); if (d > 46) { stick.x += dx * (1 - 46 / d); stick.y += dy * (1 - 46 / d); dx *= 46 / d; dy *= 46 / d; } stick.kx = dx; stick.ky = dy; if (d > 7) stick.a = Math.atan2(dx, -dy); }
function touchUp() { stick.on = false; stick.a = null; }
let pid = null; hudC.addEventListener('pointerdown', e => { if (pid !== null) return; pid = e.pointerId; try { hudC.setPointerCapture(pid); } catch (_) { } Snd.init(); touchDown(e.clientX, e.clientY); }); hudC.addEventListener('pointermove', e => { if (e.pointerId === pid) touchMove(e.clientX, e.clientY); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) hudC.addEventListener(n, e => { if (e.pointerId === pid) { pid = null; touchUp(); } }); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
function pause() { if ((phase === 'play' || phase === 'intro') && !manual) { paused = true; touchUp(); show('pause', true); } try { Snd.ctx && Snd.ctx.suspend(); } catch (_) { } }
function resume() { paused = false; show('pause', false); Snd.init(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else if (!paused && Snd.ctx) try { Snd.ctx.resume(); } catch (_) { } });
$('pause').addEventListener('click', resume); $('go').addEventListener('click', start); $('again').addEventListener('click', start); $('toTitle').addEventListener('click', toTitle); const muteText = () => { $('mute').firstElementChild.textContent = Snd.muted ? '音 OFF' : '音 ON'; };
$('mute').addEventListener('click', () => { Snd.muted = !Snd.muted; try { localStorage.setItem('goalEscapeMute', Snd.muted ? '1' : '0'); } catch (_) { } muteText(); Snd.init(); });

/* ---------- 画面の大きさと、重い端末での自動調整 ---------- */
let cap = 2, slow = 0, seen = 0, level = 0;
function resize() { const r = app.getBoundingClientRect(), d = window.devicePixelRatio || 1; ratio = Math.min(d, cap); R.setPixelRatio(ratio); R.setSize(r.width, r.height, false); const h = Math.min(d, 2.5); hudC.width = Math.max(1, Math.round(r.width * h)); hudC.height = Math.max(1, Math.round(r.height * h)); if (ready && manual) draw(); }
function tune(ms) { // 平均が 24ms を超え続けたら 解像度 → 影 → 解像度 の順に落とす
  if (++seen < 40) return; slow = slow * 0.97 + ms * 0.03; if (seen < 130 || slow < 24 || level > 3) return; level++; seen = 0; slow = 0; const s = world.sun.shadow; if (level === 2) { s.mapSize.set(1024, 1024); if (s.map) { s.map.dispose(); s.map = null; } } else cap = [0, 1.5, 0, 1.15, 0.85][level]; resize();
}
if (R) {
  bestText(); muteText(); resize(); addEventListener('resize', resize); $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });
  const it = setup(); let last = 0;
  const loop = now => { const raw = now - last, dt = clamp(raw / 1000, 0, 0.05); last = now; if (!ready) { if (it.next().done) { ready = true; $('go').disabled = false; $('go').textContent = 'キックオフ'; seen = 0; } } else if (!manual) { update(dt); draw(); if (!paused && raw < 400) tune(raw); } if (!manual) Snd.music(phase === 'play', S.t >= 120 ? 3 : S.t >= 60 ? 2 : S.t >= 30 ? 1 : 0, phase === 'title', S.shifted, paused); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
if (DEBUG) window.__game = {
  manual: on => { manual = on; }, step: dt => { update(dt); draw(); }, advance: (s, dt = 1 / 60) => { for (let i = 0; i < Math.round(s / dt); i++) update(dt); draw(); }, update, draw,
  state: () => !ready ? { ready } : ({ ready, phase, t: S.t, introT: T, over: S.over, shifted: S.shifted, mood, hug: S.p.hug, weight: GE.weight(S), stick: { on: stick.on, a: stick.a }, cam: { yaw: C.yaw, dist: C.dist, hgt: C.hgt, x: C.x, y: C.y }, p: { x: S.p.x, y: S.p.y, h: S.p.h, moved: S.p.moved, sheds: S.p.sheds }, hero: P2(S.p.x, S.p.y, 1), chasers: S.ch.map(c => ({ kind: c.kind, st: c.st, desp: c.desp, x: c.x, y: c.y })), faces: S.ch.map(c => { const q = cast.info.get(c.id); return q && q.p.expr; }), heroFace: cast.hero.expr, live: liveS, banner: banner && banner.k, wipe: wipeOn, result, paused, best, level }),
  raw: () => S, bits: () => bits.map(b => b.k + b.c), pops: () => pops.map(q => q.s), cam: () => C, three: () => ({ cam, scene, R, world }), info: () => ({ tri: R.info.render.triangles, calls: R.info.render.calls, seats: world.seats }), start, toTitle, touchDown, touchMove, touchUp,
  drainEvents: () => { const e = events; events = []; return e; }, audio: { capture: on => { Snd.capture = on; }, drain: () => { const q = Snd.queue; Snd.queue = []; return q; }, render: Snd.render }
};
