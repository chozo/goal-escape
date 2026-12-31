// 人物：衣装テクスチャ・素材・ポーズ（走る／喜ぶ／抱きつく／掴みかかる…）
import * as THREE from 'three';
import { B, RECT, skeleton, buildBody, buildHead, buildHair, paintFace } from './body.js';
import { D, TAU, clamp, mix, smooth, noise, canvas, FONT, rng } from './util.js';

const SKINS = [[236, 188, 156], [214, 160, 122], [160, 106, 72], [118, 76, 52]];
export const HAIRC = [0x1b1310, 0x3a2416, 0x0e0c0c, 0x6b4522, 0x9a9ea3];
const NAMES = { 10: 'NIGERU', 7: 'HAGUTA', 9: 'DAKITA', 5: 'GYUUTA', 4: 'MATTE', 8: 'OIKAWA', 6: 'TSUKAMI', 11: 'HASHIRI', 2: 'KAKAE', 3: 'YORIO' };

/* ---------- 共有する凹凸・粗さ ---------- */
let NORM = null, ROUGH = null;
function shared() {
  if (NORM) return; const N = 512, h = new Float32Array(N * N), inR = (r, x, y) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    if (inR(RECT.torso, x, y)) { const k = smooth(60, 200, y), w = Math.abs(noise(x / 46 + y / 90, y / 26, 1)), w2 = Math.abs(noise(x / 22 - y / 40, y / 34, 5)); v = (1 - w) ** 3 * mix(0.9, 2.6, k) + (1 - w2) ** 4 * mix(0.6, 1.2, k); }
    else if (inR(RECT.sleeve, x, y)) v = (1 - Math.abs(noise(x / 30 + y / 30, y / 16, 2))) ** 3 * 1.5 + (y > 316 ? 0.7 : 0);
    else if (inR(RECT.shorts, x, y)) v = (1 - Math.abs(noise(x / 22, y / 48, 3))) ** 3 * 2.2 + (1 - Math.abs(noise(x / 40 + y / 25, y / 30, 8))) ** 4 * 1.2 + (y > 345 ? 0.5 : 0);
    else if (inR(RECT.sock, x, y)) v = (x % 5 < 2 ? 0.35 : 0) + noise(x / 20, y / 6, 4) * 0.4; else v = noise(x / 6, y / 6, 7) * 0.03;
    h[y * N + x] = v;
  }
  const d = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x), gx = h[y * N + Math.min(N - 1, x + 1)] - h[y * N + Math.max(0, x - 1)], gy = h[Math.min(N - 1, y + 1) * N + x] - h[Math.max(0, y - 1) * N + x], j = ((N - 1 - y) * N + x) * 4, s = 1.5, l = Math.hypot(gx * s, gy * s, 1);
    d[j] = (-gx * s / l * 0.5 + 0.5) * 255; d[j + 1] = (gy * s / l * 0.5 + 0.5) * 255; d[j + 2] = (0.5 / l + 0.5) * 255; d[j + 3] = 255;
    const k = inR(RECT.boot, x, y) ? 0.36 : inR(RECT.arm, x, y) || inR(RECT.leg, x, y) || inR(RECT.skin, x, y) ? 0.52 : inR(RECT.sock, x, y) ? 0.92 : 0.74; r[j] = r[j + 3] = 255; r[j + 1] = k * 255; r[j + 2] = 0;
  }
  const mk = a => { const t = new THREE.DataTexture(a, N, N); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; NORM = mk(d); ROUGH = mk(r);
}
function tex(c, aniso = 4) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }

/* ---------- 衣装 ---------- */
export const KITS = {
  // 自チーム＝青シャツ・白パンツ・青ソックス。相手＝赤シャツ・赤パンツ・白ソックス（色だけでなく明暗の並びも変える）
  home: { shirt: '#1549b8', dark: '#0e3484', trim: '#ffffff', shorts: '#efeee9', shortTrim: '#1549b8', sock: '#1549b8', boot: '#15161a', sole: '#c9ccd2' },
  hero: { shirt: '#1549b8', dark: '#0e3484', trim: '#ffffff', shorts: '#efeee9', shortTrim: '#1549b8', sock: '#1549b8', boot: '#e8d11c', sole: '#23262c' },
  away: { shirt: '#c3141f', dark: '#860a14', trim: '#ffffff', shorts: '#a9101a', shortTrim: '#ffffff', sock: '#f1eeea', boot: '#15161a', sole: '#e8e8e8' },
  keeper: { shirt: '#a30f1a', dark: '#6d0810', trim: '#ffffff', shorts: '#1c1d20', shortTrim: '#ffffff', sock: '#a30f1a', boot: '#f2f2f2', sole: '#333', gloves: '#e9ecef' },
  ref: { shirt: '#17191d', dark: '#0e0f12', trim: '#d8e021', shorts: '#15171a', shortTrim: '#15171a', sock: '#15171a', boot: '#0e0e10', sole: '#444', ref: 1 },
  line: { shirt: '#c9dc1c', dark: '#a9ba12', trim: '#17191d', shorts: '#15171a', shortTrim: '#15171a', sock: '#15171a', boot: '#0e0e10', sole: '#444', ref: 1 },
  coach: { shirt: '#1b418f', dark: '#122d66', trim: '#f0f2f6', shorts: '#173777', shortTrim: '#173777', sock: '#173777', boot: '#2a1a12', sole: '#111', suit: 1 }
};
// 画面外の追手を知らせる矢印。衣装と同じ色分け
export const MARK = { mate: '#2a6bf0', coach: '#16357a', foe: '#e0202c', keeper: '#e0202c', ref: '#17191d', line: '#b9cc12', fan: '#ff9a2e' };
// 観客は自チーム（青）のサポーター。乱入したときに赤い相手選手と見間違えないよう、赤は使わない
export const FANC = [['#1549b8', '#f4f2ee'], ['#d8d5cd', '#1549b8'], ['#1549b8', '#0e3484'], ['#37506f', '#d8d5cd'], ['#4e5a3c', '#c9c2a8'], ['#22252b', '#1549b8'], ['#c79a2e', '#333'], ['#1549b8', '#ffffff']];
function paintBody(K, skin, num, size) {
  const c = canvas(size), g = c.getContext('2d'), k = size / 512; g.scale(k, k); const R = RECT, sk = (m, a = 1) => `rgba(${skin.map(v => clamp(v * m, 0, 255) | 0).join()},${a})`, r = rng(num * 77 + 5);
  const box = (q, f) => { g.fillStyle = f; g.fillRect(q[0] - 2, q[1] - 2, q[2] - q[0] + 4, q[3] - q[1] + 4); };
  box([0, 0, 512, 512], sk(1)); box([R.torso[0], 0, 512, 230], K.shirt); box(R.sleeve, K.shirt); box(R.shorts, K.shorts); box(R.sock, K.sock); box(R.boot, K.boot); box(R.skin, sk(0.97));
  // 上着：v=0 が襟、下端が裾
  if (K.suit) {
    g.fillStyle = K.trim; g.beginPath(); g.moveTo(356, 0); g.lineTo(412, 0); g.lineTo(386, 112); g.fill(); g.fillStyle = '#2f7be0'; g.beginPath(); g.moveTo(380, 6); g.lineTo(388, 6); g.lineTo(391, 96); g.lineTo(384, 108); g.lineTo(377, 96); g.fill();
    g.fillStyle = K.dark; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(384 + s * 26, 0); g.lineTo(384 + s * 44, 26); g.lineTo(384 + s * 34, 40); g.lineTo(384 + s * 3, 112); g.lineTo(384 + s * 14, 60); g.fill(); } g.strokeStyle = '#141820'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(385, 110); g.lineTo(385, 230); g.moveTo(128, 120); g.lineTo(128, 230); g.stroke(); g.fillStyle = '#0c0e12'; for (const y of [126, 152]) { g.beginPath(); g.arc(389, y, 2.6, 0, 7); g.fill(); }
  } else if (!K.fan) {
    for (let x = 0; x < 512; x += 16) { g.fillStyle = K.dark; g.globalAlpha = 0.33; g.fillRect(x, 0, 8, 230); g.globalAlpha = 1; }
    g.fillStyle = K.trim; g.fillRect(0, 0, 512, 5); for (const x of [2, 258]) { g.fillRect(x - 5, 40, 3, 190); g.fillRect(x, 40, 3, 190); } g.fillRect(0, 222, 512, 4); g.fillRect(0, 320, 252, 5);
    if (K.ref) { g.fillStyle = K.trim; g.fillRect(412, 62, 20, 24); g.fillStyle = '#1c1c1c'; g.font = '900 9px ' + FONT; g.textAlign = 'center'; g.fillText('REF', 422, 78); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.2; g.strokeRect(338, 60, 24, 28); }
    else {
      const T = (s, x, y, px, w, sx = 1) => { g.save(); g.translate(x, y); g.scale(sx, 1); g.font = `${w} ${px}px "Arial Narrow","Helvetica Neue",Arial,${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = px * 0.09; g.strokeStyle = K.dark; g.strokeText(s, 0, 0); g.fillStyle = K.trim; g.fillText(s, 0, 0); g.restore(); };
      T(NAMES[num] || '', 128, 50, 21, 800, 1.05); T(String(num), 128, 110, 92, 900, 1.0); T(String(num), 384, 104, 38, 900, 1.05); T('ハグミ製菓', 384, 134, 15, 900, 1.05);
      g.fillStyle = K.trim; g.beginPath(); g.moveTo(410, 64); g.lineTo(430, 64); g.lineTo(430, 78); g.quadraticCurveTo(428, 88, 420, 92); g.quadraticCurveTo(412, 88, 410, 78); g.fill(); g.fillStyle = K.dark; g.fillRect(418, 67, 4, 20); g.fillRect(412, 73, 16, 4);
    }
  } else {
    g.fillStyle = K.trim; if (K.fan % 3 === 0) for (let y = 20; y < 230; y += 34) g.fillRect(0, y, 512, 14); else if (K.fan % 3 === 1) { g.fillRect(300, 90, 160, 34); g.fillRect(0, 0, 512, 8); } else { g.fillRect(0, 0, 512, 26); }
  }
  if (!K.suit && !K.fan) { g.fillStyle = K.shortTrim; for (const x of [260, 500]) g.fillRect(x, 262, 7, 90); g.fillRect(256, 346, 256, 4); if (!K.ref) { g.font = '900 20px Arial'; g.textAlign = 'center'; g.fillText(String(num), 420, 330); } g.fillStyle = K.trim; g.globalAlpha = 0.95; g.fillRect(0, 420, 252, 7); g.fillRect(0, 431, 252, 4); g.globalAlpha = 1; }
  // 靴：ソール（裏側）と紐
  g.fillStyle = K.sole; const bw = R.boot[2] - R.boot[0]; g.fillRect(R.boot[0] + bw * 0.08, R.boot[1] - 2, bw * 0.34, 102); g.fillStyle = 'rgba(255,255,255,.85)'; if (!K.suit) { g.fillRect(R.boot[0] + bw * 0.52, 455, 12, 26); g.fillRect(R.boot[0] + bw * 0.93, 455, 8, 26); for (let y = 452; y < 480; y += 5) g.fillRect(R.boot[0] + bw * 0.69, y, bw * 0.12, 1.8); } g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(R.boot[0] - 2, R.boot[1] - 2, bw + 4, 6);
  if (K.gloves) box([R.skin[0], R.skin[1], R.skin[2], R.skin[3]], K.gloves);
  // 肌のむら・ひざ・ひじ
  for (let i = 0; i < 240; i++) { const a = i % 2 ? R.arm : R.leg, x = mix(a[0], a[2], r()), y = mix(a[1], a[3], r()); g.fillStyle = sk(0.8 + r() * 0.4, 0.10); g.beginPath(); g.arc(x, y, 3 + r() * 9, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(150,60,40,.16)'; g.fillRect(420, 368, 60, 24); g.fillStyle = sk(0.62, 0.5); g.fillRect(256, 356, 256, 6); g.fillRect(0, 332, 252, 10);
  // 布の陰：わき・腰・股・裾の内側
  const grad = (x0, y0, x1, y1, a, b, q) => { const G = g.createLinearGradient(x0, y0, x1, y1); G.addColorStop(0, a); G.addColorStop(1, b); g.fillStyle = G; g.fillRect(...q); };
  grad(0, 150, 0, 228, 'rgba(0,0,0,0)', 'rgba(0,0,0,.20)', [0, 150, 512, 80]); for (const x of [0, 256, 512]) grad(x, 0, x + 28, 0, 'rgba(0,0,0,.26)', 'rgba(0,0,0,0)', [x, 40, 28, 190]), grad(x, 0, x - 28, 0, 'rgba(0,0,0,.26)', 'rgba(0,0,0,0)', [x - 28, 40, 28, 190]);
  grad(0, 262, 0, 232, 'rgba(0,0,0,0)', 'rgba(0,0,0,.35)', [256, 232, 256, 30]);
  if (!K.fan) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(62,74,28,${0.05 + r() * 0.10})`; const q = r() < 0.5 ? R.shorts : R.sock; g.beginPath(); g.ellipse(mix(q[0], q[2], r()), mix(q[1] + 30, q[3], r()), 4 + r() * 14, 3 + r() * 8, r() * 3, 0, 7); g.fill(); }
  return tex(c);
}

/* ---------- 形と素材の使い回し ---------- */
const cache = new Map(), memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const bodyGeo = (type, q) => memo('b' + type + q, () => buildBody({ q, long: type === 'suit' || type === 'keeper' || type === 'fanL', pants: type === 'suit' || type[0] === 'f', jacket: type === 'suit', belly: type === 'suit' ? 1 : 0 }));
const headGeo = (e, q) => memo('h' + e + q, () => buildHead(e, q)), hairGeo = (s, q) => memo('r' + s + q, () => buildHair(s, q));
const faceMat = (e, skin, o, key, size) => memo('f' + e + skin + key + size, () => { const c = canvas(512); paintFace(c.getContext('2d'), e, SKINS[skin], o); let q = c; if (size < 512) { q = canvas(size); const g = q.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, size, size); } return new THREE.MeshStandardMaterial({ map: tex(q), roughness: e === 'desp' || e === 'panic' ? 0.40 : 0.52 }); });
const hairMat = i => memo('hm' + i, () => new THREE.MeshStandardMaterial({ color: HAIRC[i], vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));

export function lookOf(kind, id) {
  const s = [1, 0, 2, 3, 1, 2, 0, 3][id % 8];
  if (kind === 'hero') return { kit: 'hero', num: 10, skin: 0, hair: 'hero', hc: 2, geo: 'player', beard: '', scale: 1.0 };
  if (kind === 'mate') return { kit: 'home', num: [7, 9, 5, 4, 8, 6, 11, 2, 3][id % 9], skin: s, hair: ['crop', 'swept', 'curly', 'crop', 'bun', 'bald', 'swept', 'curly'][id % 8], hc: [0, 3, 2, 2, 1, 0, 0, 2][id % 8], geo: 'player', beard: id % 3 === 0 ? '40,26,20' : '', scale: 0.98 + (id * 37 % 10) * 0.008 };
  if (kind === 'coach') return { kit: 'coach', num: 0, skin: 0, hair: 'bald', hc: 4, geo: 'suit', beard: '150,150,150', brow: '120,118,116', scale: 0.97 };
  if (kind === 'ref') return { kit: 'ref', num: 0, skin: 1, hair: 'crop', hc: 2, geo: 'player', beard: '', scale: 1.0 };
  if (kind === 'line') return { kit: 'line', num: 0, skin: id % 2 ? 0 : 2, hair: id % 2 ? 'bald' : 'crop', hc: 0, geo: 'player', beard: '', scale: 0.98 };
  if (kind === 'keeper') return { kit: 'keeper', num: 1, skin: 1, hair: 'swept', hc: 1, geo: 'keeper', beard: '', scale: 1.06 };
  if (kind === 'foe') return { kit: 'away', num: [4, 6, 3][id % 3], skin: s, hair: ['crop', 'swept', 'curly'][id % 3], hc: id % 3, geo: 'player', beard: '', scale: 1 };
  const f = id % 8; return { kit: 'fan' + f, num: 0, skin: s, hair: ['crop', 'long', 'swept', 'bun', 'curly', 'long', 'bald', 'crop'][(id * 5 + (id >> 3)) % 8], hc: id * 3 % 4, geo: id % 2 ? 'fan' : 'fanL', beard: '', scale: 0.92 + (id * 31 % 10) * 0.012, low: 1 };
}

/* ---------- ポーズ ----------
   角度は度。腕 [前へ上げる, 横へ開く, 内ひねり, ひじ, 手首, 指の曲げ]、脚 [前へ上げる, 横へ開く, ひざ, 足首(つま先上げ+)] */
const N0 = 38;
const flat = p => [p.lift || 0, ...p.h, ...p.s, ...p.c, ...p.n, ...p.L, ...p.R, ...p.l, ...p.r, p.x || 0, p.z || 0];
const base = () => ({ lift: 0, h: [0, 0, 0], s: [0, 0, 0], c: [0, 0, 0], n: [0, 0, 0], L: [4, 8, 10, 16, 0, 22], R: [4, 8, 10, 16, 0, 22], l: [2, 4, 4, 0], r: [2, 4, 4, 0] });
const cyc = K => ph => { ph = ph - Math.floor(ph); let i = 0; while (i < K.length - 1 && K[i + 1][0] <= ph) i++; const a = K[i], b = K[(i + 1) % K.length], t = (ph - a[0]) / ((b[0] <= a[0] ? b[0] + 1 : b[0]) - a[0]), p0 = K[(i + K.length - 1) % K.length][1], p3 = K[(i + 2) % K.length][1], p1 = a[1], p2 = b[1]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
// 短距離走の1周期（0=接地）：もも・ひざ・足首
const THI = cyc([[0, 30], [0.14, 6], [0.32, -26], [0.46, -14], [0.6, 22], [0.76, 62], [0.9, 50]]), KNE = cyc([[0, 20], [0.14, 34], [0.32, 14], [0.46, 78], [0.6, 116], [0.76, 84], [0.9, 24]]), ANK = cyc([[0, 4], [0.14, 14], [0.32, -30], [0.46, -28], [0.64, 0], [0.9, 8]]);
function run(ph, v, lean, skip = 0) { // v:速さ 0..1
  const p = base(), a = mix(0.35, 1, v), s = Math.sin(ph * TAU), leg = q => [THI(q) * a + skip * 14 * Math.max(0, Math.sin(q * TAU - 1.4)), 2, KNE(q) * mix(0.5, 1, v) + 4, ANK(q) * a];
  p.l = leg(ph); p.r = leg(ph + 0.5); const w = Math.sin((ph + 0.02) * TAU); // 左脚が後ろ→左腕が前
  p.h = [lean * 0.6, w * 9 * a, Math.cos(ph * TAU) * 3 * a]; p.s = [lean * 0.4, -w * 13 * a, 0]; p.c = [2, -w * 12 * a, 0]; p.n = [-lean * 0.8, w * 12 * a, 0];
  const arm = k => [-8 + 48 * k * a, 12, 8 + 10 * k, 88 + 18 * k, 0, 52]; p.L = arm(-Math.cos((ph + 0.04) * TAU)); p.R = arm(Math.cos((ph + 0.04) * TAU)); p.lift = (0.03 + skip * 0.09) * v * Math.max(0, Math.sin((ph * 2 - 0.62) * TAU) * 0.8 + 0.2); return p;
}
export const POSE = {
  run: (c) => run(c.ph, c.v, 14 * c.v),
  stand: c => { const p = base(), b = Math.sin(c.t * 2.2 + c.sd); p.s = [2 + b, 0, 0]; p.L[1] = p.R[1] = 11 + b; return p; },
  dribble: c => { const p = run(c.ph, c.v * 0.85, 10); p.n[0] = 14; return p; },
  // 主人公の喜び：飛行機／両手上げ／拳
  plane: c => { const p = run(c.ph, c.v, 9, 0.5), b = Math.sin(c.t * 3.1) * 13; p.L = [0, 88 + b, 0, 8, 0, 2]; p.R = [0, 88 - b, 0, 8, 0, 2]; p.h[2] += -b * 0.7; p.n = [-12, 0, b * 0.5]; return p; },
  armsUp: c => { const p = run(c.ph, c.v, 4, 0.7), b = Math.sin(c.t * 13) * 7; p.L = [-172 + b, 26, 0, 16, 0, 4]; p.R = [-172 - b, 26, 0, 16, 0, 4]; p.c[0] = -9; p.n = [-16, 0, 0]; return p; },
  fist: c => { const p = run(c.ph, c.v, 5, 0.6), b = Math.sin(c.t * 14); p.R = [-150 + b * 14, 14, 0, 46 - b * 34, 0, 88]; p.L = [30, 16, 0, 100, 0, 88]; p.n = [-10, -12, 0]; return p; },
  // 味方の喜び：満面の笑みで両手を大きく広げ、弾むように走る
  hugRun: c => { const p = run(c.ph, c.v, 2, 1), b = Math.sin(c.t * 6 + c.sd) * 10; p.L = [-72 + b, 62, -40, 24, -10, 4]; p.R = [-72 - b, 62, -40, 24, -10, 4]; p.c = [-8, p.c[1] * 0.4, b * 0.5]; p.n = [-8, 0, b * 0.8]; return p; },
  waveRun: c => { const p = run(c.ph, c.v, 2, 1), b = Math.sin(c.t * 9 + c.sd) * 20; p.L = [-168, 22 + b, 0, 20, 0, 2]; p.R = [-168, 22 - b, 0, 20, 0, 2]; p.c = [-8, 0, b * 0.25]; p.n = [-12, 0, 0]; return p; },
  // 味方の必死：低く前のめり、片手ずつ掴みにいく
  grabRun: c => { const p = run(c.ph, c.v, 27), k = Math.sin(c.ph * TAU), f = (a) => [-84 - 12 * a, 6 - 4 * a, -18, 30 - 26 * a, 16, 46 + 10 * a]; p.L = f(k); p.R = f(-k); p.s[1] = -k * 16; p.c = [8, -k * 12, 0]; p.n = [-26, k * 6, 0]; return p; },
  // 止まれ！：両手のひらを突き出す／頭上で×
  stopRun: c => { const p = run(c.ph, c.v, 15), b = Math.sin(c.t * 11 + c.sd) * 8; p.L = [-96 + b, 13, 0, 10, -72, -4]; p.R = [-96 - b, 13, 0, 10, -72, -4]; p.n = [-15, 0, b * 0.8]; return p; },
  crossRun: c => { const p = run(c.ph, c.v, 13), b = 0.5 + 0.5 * Math.sin(c.t * 9 + c.sd), o = mix(-26, 34, b); p.L = [-164, o, 0, 22, 0, 4]; p.R = [-164, o, 0, 22, 0, 4]; p.n = [-16, 0, 0]; return p; },
  tele: c => { const p = run(c.ph, c.v * 0.6, 32); p.L = [40, 26, 0, 30, 0, 30]; p.R = [40, 26, 0, 30, 0, 30]; p.l[2] += 34; p.r[2] += 34; p.l[0] += 22; p.r[0] += 22; p.n = [-34, 0, 0]; return p; },
  dive: c => { const p = base(), k = Math.sin(c.t * 24) * 5; p.h = [74, 0, 0]; p.c = [-8, 0, 0]; p.n = [-42, 0, 0]; p.L = [-166, c.desp ? 6 : 30, 0, 10, 0, 26]; p.R = [-166, c.desp ? 6 : 30, 0, 10, 0, 26]; p.l = [-6 + k, 6, 26, -36]; p.r = [-2 - k, 6, 12, -36]; p.lift = c.air; return p; },
  down: c => { const p = base(), k = Math.sin(c.t * 5 + c.sd) * 5; p.h = [86, 0, 6]; p.n = [-24, 24, 0]; p.L = [-150, 34, 0, 62, 0, 20]; p.R = [-118, 40, 0, 84, 0, 20]; p.l = [-2, 9, 14 + k, -34]; p.r = [8, 14, 46 - k, -34]; return p; },
  tumble: c => { const p = base(); p.h = [-60 - c.spin, 0, 14]; p.L = [-100, 70, 0, 30, 0, 10]; p.R = [-60, 80, 0, 40, 0, 10]; p.l = [50, 14, 60, -10]; p.r = [24, 18, 80, -10]; p.n = [18, 0, 0]; p.lift = c.air; return p; },
  getup: c => { const p = base(); p.h = [48, 0, 0]; p.n = [-26, 0, 0]; p.L = [-70, 14, 0, 14, -40, 6]; p.R = [-64, 14, 0, 14, -40, 6]; p.l = [96, 6, 100, 0]; p.r = [10, 6, 82, -30]; return p; },
  // しがみつき：腰に両腕を回してぶら下がる
  cling: c => { const p = run(c.ph, c.v * 0.7, 30), k = Math.sin(c.t * 13 + c.sd) * 7; p.h[0] = 30; p.h[2] = k; p.s[0] = 8; p.c = [6, k, 0]; p.L = [-78, 14, -70, 62, 0, 48]; p.R = [-74, 14, -70, 66, 0, 48]; p.n = [-18, 30, 0]; p.l[0] -= 16; p.r[0] -= 16; return p; },
  struggle: c => { const p = run(c.ph, c.v, 16), k = Math.sin(c.t * 15); p.s = [6, k * 24, k * 9]; p.c = [4, k * 16, k * 6]; p.L = [-34 - k * 40, 54, 0, 84, 0, 60]; p.R = [-34 + k * 40, 54, 0, 84, 0, 60]; p.n = [-8, -k * 28, 0]; return p; },
  lookBack: c => { const p = run(c.ph, c.v, 15); p.n = [-8, c.side * 56, 0]; p.c[1] += c.side * 14; return p; },
  cheer: c => { const p = base(), j = Math.abs(Math.sin(c.t * 6.4 + c.sd)), b = Math.sin(c.t * 11 + c.sd) * 10; p.L = [-168, 24 + b, 0, 14, 0, 4]; p.R = [-168, 24 - b, 0, 14, 0, 4]; p.c = [-8, 0, 0]; p.n = [-12, 0, 0]; p.l = [12 - j * 10, 7, 26 - j * 20, -j * 26]; p.r = [12 - j * 10, 7, 26 - j * 20, -j * 26]; p.lift = j * 0.26; return p; },
  kick: c => { const k = clamp(c.k), a = mix(-52, 78, smooth(0.25, 0.75, k)), p = base(); p.h = [mix(4, -12, k), mix(-16, 18, k), 8]; p.s = [10, mix(14, -20, k), 0]; p.L = [mix(20, -84, k), 58, 0, 26, 0, 14]; p.R = [mix(-50, 44, k), 52, 0, 34, 0, 14]; p.r = [a, 10, mix(92, 10, smooth(0.25, 0.6, k)), -30]; p.l = [mix(18, -6, k), 5, mix(28, 10, k), 0]; p.n = [16, 0, 0]; return p; },
  slide: c => { const p = base(); p.h = [-64, 14, -16]; p.s = [18, 0, 0]; p.n = [30, 0, 0]; p.L = [46, 52, 0, 26, 0, 10]; p.R = [30, 60, 0, 40, 0, 10]; p.l = [68, 6, 8, -10]; p.r = [48, 18, 96, -20]; return p; },
  gkDive: c => { const p = base(); p.h = [6, 0, 78 * c.side]; p.L = [-162, 14, 0, 12, 0, 2]; p.R = [-150, 14, 0, 18, 0, 2]; p.l = [22, 10, 44, -20]; p.r = [-8, 12, 14, -30]; p.lift = c.air; return p; },
  sad: c => { const p = base(), b = Math.sin(c.t * 1.8 + c.sd) * 2; p.h = [16, 0, 0]; p.s = [22 + b, 0, 0]; p.c = [18, 0, 0]; p.n = [34, 0, 0]; p.L = [-48, 10, -20, 22, 0, 20]; p.R = [-48, 10, -20, 22, 0, 20]; p.l = [22, 9, 26, 6]; p.r = [22, 9, 26, 6]; return p; },
  huddle: c => { const p = base(), j = Math.abs(Math.sin(c.t * 7 + c.sd)); p.h = [16, 0, 0]; p.s = [8, 0, 0]; p.L = [-88 + j * 10, 34, -40, 34, 0, 20]; p.R = [-92 - j * 10, 34, -40, 34, 0, 20]; p.l = [18 - j * 12, 7, 26 - j * 14, -j * 18]; p.r = [18 - j * 12, 7, 26 - j * 14, -j * 18]; p.n = [-8, 0, 0]; p.lift = j * 0.13; return p; },
  caught: c => { const p = base(), k = Math.sin(c.t * 8); p.s = [2, k * 7, k * 5]; p.L = [-150 + k * 12, 34, 0, 34, 0, 6]; p.R = [-150 - k * 12, 34, 0, 34, 0, 6]; p.n = [-22, k * 10, 0]; p.l = [10, 9, 16, 0]; p.r = [10, 9, 16, 0]; return p; },
  whistleRun: c => { const p = run(c.ph, c.v, 13); p.R = [-104, 26, -60, 118, 0, 60]; p.L = [-150, 24, 0, 8, 0, 3]; return p; },
  card: c => { const p = base(), b = Math.sin(c.t * 7) * 3; p.R = [-172 + b, 8, 0, 5, 0, 12]; p.L = [6, 14, 10, 70, 0, 40]; p.c = [-3, 0, 0]; p.n = [-3, 0, 0]; return p; },
  flagRun: c => { const p = run(c.ph, c.v, 13); p.R = [-160, 18 + Math.sin(c.t * 14) * 26, 0, 10, 0, 80]; return p; }
};
const PTS = [[B.footL, 0, -0.08, -0.05, 0], [B.footL, 0, -0.08, 0.05, 0], [B.toeL, 0, -0.03, 0.085, 0], [B.footR, 0, -0.08, -0.05, 0], [B.footR, 0, -0.08, 0.05, 0], [B.toeR, 0, -0.03, 0.085, 0], [B.shinL, 0, 0, 0, 0.065], [B.shinR, 0, 0, 0, 0.065], [B.hips, 0, 0, 0, 0.14], [B.chest, 0, 0.1, 0, 0.13], [B.head, 0, 0.12, 0, 0.11], [B.foreL, 0, 0, 0, 0.045], [B.foreR, 0, 0, 0, 0.045], [B.fingL, 0, -0.05, 0, 0.02], [B.fingR, 0, -0.05, 0, 0.02]];
const V = new THREE.Vector3();

export class Person {
  constructor(kind, id) {
    shared(); const L = this.L = lookOf(kind, id), q = L.low ? 0 : 1; this.kind = kind; this.sd = id * 2.4; this.q = q;
    const K = L.kit.startsWith('fan') ? (() => { const f = FANC[+L.kit.slice(3)]; return { shirt: f[0], dark: f[1], trim: f[1], shorts: ['#2b3850', '#1d1f24', '#56503f', '#39465c'][+L.kit.slice(3) % 4], shortTrim: '#222', sock: '#eee', boot: ['#e9e9e9', '#222', '#8a2b22'][+L.kit.slice(3) % 3], sole: '#ddd', fan: +L.kit.slice(3) + 1 }; })() : KITS[L.kit];
    const map = memo('t' + L.kit + L.num + L.skin, () => paintBody(K, SKINS[L.skin], L.num, L.low ? 256 : kind === 'hero' ? 1024 : 512));
    const mat = memo('m' + L.kit + L.num + L.skin, () => new THREE.MeshStandardMaterial({ map, normalMap: L.low ? null : NORM, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: ROUGH, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
    this.g = new THREE.Group(); this.sk = skeleton(); const b = this.b = this.sk.bones; this.mesh = new THREE.SkinnedMesh(bodyGeo(L.geo, q), mat); this.mesh.add(b[0]); this.mesh.bind(this.sk, new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.g.add(this.mesh); this.g.scale.setScalar(L.scale);
    this.head = new THREE.Mesh(); this.head.position.set(0, 0.112, 0.012); this.head.castShadow = this.head.receiveShadow = true; b[B.head].add(this.head); this.setFace(kind === 'ref' || kind === 'line' || kind === 'foe' || kind === 'keeper' ? 'stern' : 'joy');
    this.hair = new THREE.Mesh(hairGeo(L.hair, q), hairMat(L.hc)); this.hair.castShadow = !!q; this.head.add(this.hair);
    if (kind === 'line') { const f = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x222222 })), c = canvas(64), x = c.getContext('2d'); x.fillStyle = '#ff5a1f'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#ffe04a'; x.fillRect(32, 0, 32, 32); x.fillRect(0, 32, 32, 32); const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.3, 6, 1), new THREE.MeshStandardMaterial({ map: tex(c), side: THREE.DoubleSide })), pa = cl.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin(pa.getX(i) * 16) * 0.03); cl.geometry.computeVertexNormals(); cl.position.set(0.18, -0.42, 0); st.position.y = -0.26; f.add(st, cl); f.position.set(0, -0.08, 0.02); f.rotation.x = -0.2; b[B.handR].add(f); st.castShadow = cl.castShadow = true; }
    this.cur = flat(POSE.stand({ t: 0, sd: 0 })); this.ph = (id * 0.37) % 1; this.roll = 0; this.y = 0;
  }
  shade(on) { this.mesh.castShadow = this.head.castShadow = on; }
  setLod(far) { const q = far ? 0 : this.q; if (q === (this.lod ?? this.q)) return; this.lod = q; this.mesh.geometry = bodyGeo(this.L.geo, q); this.head.geometry = headGeo(this.expr, q); this.hair.geometry = hairGeo(this.L.hair, q); }
  setFace(e) { if (this.expr === e) return; this.expr = e; const L = this.L, o = { beard: L.beard, brow: L.brow || null, iris: this.kind === 'hero' ? '60,92,120' : null }; this.head.geometry = headGeo(e, this.lod ?? this.q); this.head.material = faceMat(e, L.skin, o, (L.beard ? 'b' : '') + (L.brow || '') + this.kind[0], this.q ? 512 : 128); }
  // x,z:位置 h:向き(ルール層の角度) name:ポーズ k:なじむ速さ
  place(x, z, h, dt, name, o = {}, k = 14) {
    const sp = o.sp || 0, v = clamp(sp / 7.5); this.ph = (this.ph + (sp > 0.2 ? sp / (1.5 + 0.27 * sp) : 0) * 0.5 * dt * 1.18) % 1;
    const c = { ph: this.ph, v, t: o.t || 0, sd: this.sd, air: 0, spin: 0, side: 1, k: 0, ...o }; c.v = v; const p = flat(POSE[name](c)), a = dt > 0 ? 1 - Math.exp(-k * dt) : 1, q = this.cur; for (let i = 0; i < N0; i++) q[i] += (p[i] - q[i]) * a;
    this.roll += (clamp(o.roll || 0, -0.3, 0.3) - this.roll) * (1 - Math.exp(-7 * dt)); this.g.position.set(x, 0, z); this.g.rotation.y = Math.PI / 2 - h; this.apply();
  }
  apply() {
    const q = this.cur, b = this.b, r = (i, x, y, z) => b[i].rotation.set(x * D, y * D, z * D); let i = 1;
    b[0].position.set(0, 0.96, 0); b[0].rotation.set(q[1] * D, q[2] * D, q[3] * D + this.roll); const lean = clamp(q[1], -40, 40); i = 4; r(B.spine, q[i], q[i + 1], q[i + 2]); r(B.chest, q[i + 3], q[i + 4], q[i + 5]); r(B.neck, q[i + 6] * 0.45, q[i + 7] * 0.45, q[i + 8] * 0.5); r(B.head, q[i + 6] * 0.55, q[i + 7] * 0.55, q[i + 8] * 0.5);
    const arm = (o, s, a, f, h, g) => { r(a, q[o], q[o + 2] * s, q[o + 1] * s); r(f, -q[o + 3], 0, 0); r(h, q[o + 4], 0, 0); r(g, 0, 0, -q[o + 5] * s); }; arm(13, 1, B.armL, B.foreL, B.handL, B.fingL); arm(19, -1, B.armR, B.foreR, B.handR, B.fingR);
    const leg = (o, s, a, f, h, t) => { r(a, -q[o] - lean, 0, q[o + 1] * s); r(f, Math.max(0, q[o + 2]), 0, 0); r(h, -q[o + 3], 0, 0); r(t, q[o + 3] < 0 ? q[o + 3] * 0.7 : 0, 0, 0); }; leg(25, 1, B.thighL, B.shinL, B.footL, B.toeL); leg(29, -1, B.thighR, B.shinR, B.footR, B.toeR);
    this.g.position.y = 0; this.g.updateMatrixWorld(true); let m = 9; const s = this.g.scale.y; for (const p of PTS) { V.set(p[1], p[2], p[3]).applyMatrix4(b[p[0]].matrixWorld); m = Math.min(m, V.y - p[4] * s); }
    this.y = -m + q[0]; this.g.position.y = this.y; this.g.updateMatrixWorld(true);
  }
  headPos(v) { return v.set(0, 0.12, 0.05).applyMatrix4(this.b[B.head].matrixWorld); }
}
export { SKINS };
