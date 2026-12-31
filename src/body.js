// 人体：断面（リング）をつないだ筒を骨に重み付けしたスキンメッシュ。単位 m、正面 +Z、本人の左 +X
import * as THREE from 'three';
import { D, TAU, clamp, mix, smooth, gauss, noise } from './util.js';

export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, fingL: 8, armR: 9, foreR: 10, handR: 11, fingR: 12, thighL: 13, shinL: 14, footL: 15, toeL: 16, thighR: 17, shinR: 18, footR: 19, toeR: 20 };
const REST = 46 * D, SH = [0.167, 1.408, -0.008], HIP = [0.09, 0.93, 0];
export const LEN = { arm: 0.285, fore: 0.262, thigh: 0.43, shin: 0.42 };
const JOINT = [ // [親, 親からの位置]
  [-1, 0, 0.96, 0], [0, 0, 0.09, 0], [1, 0, 0.19, 0], [2, 0, 0.226, -0.012], [3, 0, 0.050, 0.010],
  [2, SH[0], 0.168, SH[2]], [5, 0, -LEN.arm, 0], [6, 0, -LEN.fore, 0], [7, 0, -0.085, 0],
  [2, -SH[0], 0.168, SH[2]], [9, 0, -LEN.arm, 0], [10, 0, -LEN.fore, 0], [11, 0, -0.085, 0],
  [0, HIP[0], -0.03, 0], [13, 0, -LEN.thigh, 0], [14, 0, -LEN.shin, 0], [15, 0, -0.05, 0.1],
  [0, -HIP[0], -0.03, 0], [17, 0, -LEN.thigh, 0], [18, 0, -LEN.shin, 0], [19, 0, -0.05, 0.1]];
let INV = null;
export function skeleton() {
  const b = JOINT.map(() => new THREE.Bone());
  JOINT.forEach((j, i) => { b[i].position.set(j[1], j[2], j[3]); if (j[0] >= 0) b[j[0]].add(b[i]); });
  for (const i of [5, 9, 13, 17]) b[i].rotation.order = 'XZY';
  if (!INV) { b[5].rotation.z = REST; b[9].rotation.z = -REST; b[0].updateMatrixWorld(true); INV = b.map(x => x.matrixWorld.clone().invert()); b[5].rotation.z = b[9].rotation.z = 0; }
  return new THREE.Skeleton(b, INV);
}

/* ---- テクスチャ配置（512 基準） ---- */
export const RECT = { torso: [0, 0, 512, 228], sleeve: [0, 232, 252, 328], shorts: [256, 232, 512, 352], arm: [0, 332, 252, 410], leg: [256, 356, 512, 410], sock: [0, 414, 252, 512], boot: [256, 414, 400, 512], skin: [404, 414, 512, 512] };

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.si = []; this.sw = []; this.ix = []; }
  // rings: {c:[x,y,z], a:横軸, b:前軸, rx, rz, n:角ばり, v:0..1, w:[[骨,重み]..], f:(角度)=>半径の増減}
  loft(rings, seg, rect, o = {}) {
    const S = seg + 1, P = [], base = this.p.length / 3; let L = [0];
    rings.forEach((r, j) => {
      const a = r.a || [1, 0, 0], b = r.b || [0, 0, 1], e = 2 / (r.n || 2);
      for (let i = 0; i < S; i++) {
        const t = i / seg * TAU, ct = Math.cos(t), st = Math.sin(t), k = 1 + (r.f ? r.f(t) : 0), x = Math.sign(ct) * Math.abs(ct) ** e * r.rx * k, z = Math.sign(st) * Math.abs(st) ** e * r.rz * k;
        let q = [r.c[0] + a[0] * x + b[0] * z, r.c[1] + a[1] * x + b[1] * z, r.c[2] + a[2] * x + b[2] * z]; if (o.warp) q = o.warp(q, t, j); P.push(q);
      }
      if (j) { const p = rings[j - 1].c; L.push(L[j - 1] + Math.hypot(r.c[0] - p[0], r.c[1] - p[1], r.c[2] - p[2]) + Math.abs(r.rx - rings[j - 1].rx) * 0.5); }
    });
    const R = rings.length, tot = L[R - 1] || 1, sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]]; let out = 0; const N = [];
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
      const at = (jj, ii) => P[jj * S + ((ii + seg) % seg)], du = sub(at(j, i + 1), at(j, i - 1)), dv = sub(at(Math.min(R - 1, j + 1), i), at(Math.max(0, j - 1), i));
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
      const c = rings[j].c, q = P[j * S + i]; out += n[0] * (q[0] - c[0]) + n[1] * (q[1] - c[1]) + n[2] * (q[2] - c[2]); N.push(n);
    }
    const sg = out < 0 ? -1 : 1;
    rings.forEach((r, j) => {
      const v = r.v ?? L[j] / tot;
      for (let i = 0; i < S; i++) {
        const q = P[j * S + i], n = N[j * S + i], u = 1 - i / seg; this.p.push(...q); this.n.push(n[0] * sg, n[1] * sg, n[2] * sg);
        this.u.push(mix(rect[0] + 1, rect[2] - 1, u) / 512, 1 - mix(rect[1] + 1, rect[3] - 1, v) / 512);
        let w = (o.wf ? o.wf(q, r, i / seg * TAU) : r.w).filter(x => x[1] > 0.001).sort((x, y) => y[1] - x[1]).slice(0, 4); const s = w.reduce((t, x) => t + x[1], 0);
        for (let k = 0; k < 4; k++) { this.si.push(w[k] ? w[k][0] : 0); this.sw.push(w[k] ? w[k][1] / s : 0); }
        if (j && i) { const A = base + (j - 1) * S + i - 1, Bb = A + 1, C = A + S, E = C + 1; sg > 0 ? this.ix.push(A, Bb, C, Bb, E, C) : this.ix.push(A, C, Bb, Bb, C, E); }
      }
    });
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.ix); return g;
  }
}
const bl = (a, b, k) => [[a, 1 - k], [b, k]];

// o: { q:細かさ(1=主要人物 0=観客), long:長袖, pants:長ズボン, jacket:上着, belly:腹 }
export function buildBody(o) {
  const G = new Geo(), hi = o.q > 0.5, S = hi ? 22 : 10, sl = hi ? 14 : 7, bel = o.belly || 0, jk = o.jacket ? 1 : 0;
  /* 上半身の服 */
  const tw = (q) => {
    const y = q[1], ax = Math.abs(q[0]); let w;
    if (y < 1.0) w = bl(B.hips, B.spine, smooth(0.94, 1.02, y) * 0.5); else if (y < 1.13) w = bl(B.hips, B.spine, 0.5 + 0.5 * smooth(1.0, 1.1, y)); else w = bl(B.spine, B.chest, smooth(1.13, 1.28, y));
    const s = smooth(0.12, 0.19, ax) * smooth(1.3, 1.42, y) * 0.45; if (s > 0) { w = w.map(x => [x[0], x[1] * (1 - s)]); w.push([q[0] > 0 ? B.armL : B.armR, s]); }
    if (y < 1.0) { const h = smooth(1.0, 0.86, y) * smooth(0.03, 0.1, ax) * 0.4; w.push([q[0] > 0 ? B.thighL : B.thighR, h]); } return w;
  };
  const chestF = t => 0.05 * gauss(Math.abs(Math.cos(t)) - 0.45, 0.3) * (Math.sin(t) > 0 ? 1 : 0.6) - 0.05 * gauss(Math.cos(t), 0.16) * (Math.sin(t) < 0 ? 1 : 0.35);
  const hem = o.jacket ? 0.80 : 0.875, T = [
    [hem + 0.004, 0.160, 0.120, -0.004, 0], [hem, 0.184, 0.144, -0.004, 0.004], [0.93, 0.180, 0.138, -0.004, 0.12], [0.99, 0.166, 0.124, 0, 0.25], [1.05, 0.151, 0.110, 0.004, 0.36], [1.12, 0.150, 0.110, 0.006, 0.48], [1.19, 0.158, 0.116, 0.006, 0.6],
    [1.26, 0.170, 0.122, 0.004, 0.71, chestF], [1.32, 0.179, 0.124, 0, 0.8, chestF], [1.38, 0.181, 0.116, -0.004, 0.88, chestF], [1.42, 0.180, 0.106, -0.008, 0.93], [1.454, 0.163, 0.094, -0.014, 0.955], [1.482, 0.122, 0.082, -0.017, 0.975], [1.502, 0.085, 0.073, -0.013, 0.988], [1.512, 0.074, 0.070, -0.010, 0.995], [1.500, 0.066, 0.063, -0.010, 1]];
  G.loft(T.map(r => ({ c: [0, r[0], r[3] + bel * 0.03 * gauss(r[0] - 1.05, 0.13)], rx: r[1] * (1 + jk * 0.05) + bel * 0.03 * gauss(r[0] - 1.03, 0.16), rz: r[2] * (1 + jk * 0.06) + bel * 0.045 * gauss(r[0] - 1.05, 0.13), n: 2.5, v: 1 - r[4], f: r[5] })), S, RECT.torso,
    { wf: tw, warp: (q, t, j) => { const k = hi && j > 1 && j < 9 ? 0.0045 * noise(q[0] * 14 + 3, q[1] * 9, q[2] * 14 + (q[2] > 0 ? 9 : 0)) + 0.003 * Math.sin(q[1] * 60 + Math.cos(t) * 5) * smooth(1.2, 1.0, q[1]) : 0; const y = q[1] + (j < 2 ? -0.012 * Math.sin(t) ** 2 : 0); return [q[0] * (1 + k * 6), y, q[2] * (1 + k * 8)]; } });
  for (const sd of [1, -1]) {
    const L = sd > 0, bA = L ? B.armL : B.armR, bF = L ? B.foreL : B.foreR, bH = L ? B.handL : B.handR, bG = L ? B.fingL : B.fingR, cA = Math.cos(REST), sA = Math.sin(REST);
    const a = [cA, sd * sA, 0], d = [sd * sA, -cA, 0], at = (s, x = 0, z = 0) => [sd * SH[0] + d[0] * s + a[0] * x, SH[1] + d[1] * s + a[1] * x, SH[2] + z];
    const aw = s => s < 0.05 ? bl(B.chest, bA, 0.45 + 0.55 * smooth(-0.06, 0.05, s)) : s < 0.4 ? bl(bA, bF, smooth(LEN.arm - 0.04, LEN.arm + 0.04, s)) : bl(bF, bH, smooth(0.52, 0.56, s));
    const ring = (s, rx, rz, x = 0, z = 0, f) => ({ c: at(s, x * sd, z), a, rx, rz, w: aw(s), n: 2.1, f });
    // 袖
    const SL = o.long ? [[-0.054, 0.004, 0.006], [-0.05, 0.026, 0.034], [-0.036, 0.044, 0.053], [-0.008, 0.058, 0.066], [0.03, 0.063, 0.071], [0.09, 0.061, 0.066], [0.17, 0.056, 0.060], [0.25, 0.052, 0.055], [0.285, 0.052, 0.055], [0.32, 0.051, 0.054], [0.4, 0.045, 0.048], [0.48, 0.038, 0.042], [0.54, 0.035, 0.039], [0.538, 0.028, 0.031]]
      : [[-0.054, 0.004, 0.006], [-0.05, 0.026, 0.034], [-0.036, 0.042, 0.051], [-0.008, 0.054, 0.064], [0.03, 0.060, 0.070], [0.08, 0.064, 0.072], [0.13, 0.067, 0.073], [0.18, 0.070, 0.075], [0.21, 0.072, 0.077], [0.212, 0.062, 0.066], [0.19, 0.050, 0.054]];
    G.loft(SL.map((r, i) => ring(r[0], r[1], r[2], 0, 0, hi ? t => 0.035 * Math.sin(t * 3 + r[0] * 40 + sd) * smooth(0, 0.15, r[0]) : null)), sl, RECT.sleeve);
    if (!o.long) G.loft([[0.13, 0.049, 0.053], [0.18, 0.049, 0.054], [0.22, 0.046, 0.050], [0.26, 0.041, 0.045], [0.285, 0.040, 0.043], [0.31, 0.042, 0.045], [0.345, 0.044, 0.047], [0.39, 0.041, 0.043], [0.44, 0.035, 0.037], [0.49, 0.029, 0.033], [0.53, 0.026, 0.031], [0.56, 0.024, 0.032]].map(r => ring(r[0], r[1], r[2], 0, r[0] > 0.17 && r[0] < 0.26 ? 0.004 : 0)), sl, RECT.arm);
    // 手：手のひら＋指4本＋親指。力の抜けた曲がり
    const hw = s => bl(bH, bG, smooth(0.625, 0.64, s));
    G.loft([[0.535, 0.024, 0.030], [0.56, 0.020, 0.034], [0.59, 0.0185, 0.042], [0.62, 0.0165, 0.044], [0.64, 0.013, 0.043], [0.648, 0.006, 0.036]].map(r => ({ c: at(r[0]), a, rx: r[1], rz: r[2], n: 2.6, w: r[0] < 0.56 ? aw(r[0]) : hw(r[0]) })), hi ? 12 : 6, RECT.skin);
    const fs = hi ? 6 : 4, fing = (z, l, r) => { const c = [[0, 0], [0.4, -0.003], [0.75, -0.012], [1, -0.023]]; G.loft(c.map((k, i) => ({ c: at(0.638 + k[0] * l, sd * k[1], z), a, rx: r * [1, 1, 0.9, 0.55][i], rz: r * [1, 1, 0.9, 0.6][i], w: hw(0.66) })), fs, RECT.skin); };
    if (hi) { fing(0.0315, 0.072, 0.0088); fing(0.0105, 0.082, 0.0092); fing(-0.0105, 0.077, 0.0088); fing(-0.0305, 0.060, 0.0076); } else fing(0, 0.075, 0.03);
    G.loft([[0.565, 0.026, 0.013], [0.59, 0.045, 0.0125], [0.615, 0.058, 0.0105], [0.637, 0.066, 0.0085], [0.645, 0.068, 0.004]].map(r => ({ c: at(r[0], -sd * 0.006, r[1]), a, rx: r[2], rz: r[2], w: [[bH, 1]] })), fs, RECT.skin);
    /* 脚 */
    const hx = sd * HIP[0], tB = L ? B.thighL : B.thighR, sB = L ? B.shinL : B.shinR, fB = L ? B.footL : B.footR, oB = L ? B.toeL : B.toeR;
    const lw = y => y > 0.8 ? bl(B.hips, tB, smooth(0.99, 0.84, y)) : y > 0.3 ? bl(sB, tB, smooth(0.45, 0.55, y)) : bl(fB, sB, smooth(0.07, 0.13, y));
    const lr = (y, rx, rz, z = 0, x = 0, f) => ({ c: [hx + sd * x, y, z], rx, rz, w: lw(y), n: 2.15, f });
    if (o.pants) {
      G.loft([[0.99, 0.05, 0.09, 0, -0.01], [0.93, 0.082, 0.112, -0.004], [0.86, 0.089, 0.108], [0.76, 0.088, 0.1], [0.65, 0.078, 0.088], [0.55, 0.07, 0.08], [0.5, 0.068, 0.079, 0.003], [0.45, 0.066, 0.076], [0.35, 0.064, 0.076, -0.006], [0.22, 0.059, 0.07, -0.003], [0.11, 0.057, 0.072, 0.004], [0.055, 0.058, 0.078, 0.01], [0.06, 0.04, 0.05]].map(r => lr(r[0], r[1], r[2], r[3] || 0, r[4] || 0, hi ? t => 0.03 * Math.sin(t * 2 + r[0] * 45) : null)), sl + (hi ? 2 : 0), RECT.shorts);
    } else {
      G.loft([[1.0, 0.04, 0.08, 0, -0.02], [0.94, 0.068, 0.106, -0.004, -0.008], [0.88, 0.083, 0.115, -0.002, -0.002], [0.8, 0.097, 0.112], [0.72, 0.098, 0.109], [0.65, 0.101, 0.111], [0.605, 0.104, 0.114], [0.603, 0.092, 0.1], [0.64, 0.07, 0.08]].map(r => lr(r[0], r[1], r[2], r[3] || 0, r[4] || 0.002, hi ? t => 0.045 * Math.sin(t * 4 + r[0] * 18 + sd) * smooth(0.9, 0.62, r[0]) : null)), sl + (hi ? 4 : 0), RECT.shorts);
      G.loft([[0.74, 0.076, 0.085], [0.66, 0.071, 0.08], [0.6, 0.065, 0.073, 0.002], [0.555, 0.058, 0.064, 0.003], [0.525, 0.054, 0.062, 0.006], [0.5, 0.053, 0.063, 0.007], [0.475, 0.051, 0.058, 0.004], [0.45, 0.05, 0.055, -0.001], [0.42, 0.052, 0.056, -0.004]].map(r => lr(r[0], r[1], r[2], r[3] || 0)), sl + (hi ? 2 : 0), RECT.leg);
      const calf = k => t => Math.sin(t) < 0 ? k * Math.abs(Math.sin(t)) : 0;
      G.loft([[0.452, 0.050, 0.055, -0.001], [0.45, 0.0555, 0.0605, -0.002], [0.43, 0.056, 0.061, -0.004], [0.39, 0.058, 0.063, -0.006, 0, calf(0.16)], [0.34, 0.057, 0.062, -0.006, 0, calf(0.22)], [0.28, 0.052, 0.057, -0.004, 0, calf(0.16)], [0.21, 0.044, 0.049, -0.002, 0, calf(0.05)], [0.15, 0.038, 0.044, 0], [0.11, 0.037, 0.046, 0.002], [0.075, 0.038, 0.05, 0.006]].map(r => lr(r[0], r[1], r[2], r[3] || 0, 0, r[5])), sl + (hi ? 2 : 0), RECT.sock);
    }
    // 靴（かかと→つま先）
    const bw = z => bl(fB, oB, smooth(0.07, 0.115, z));
    G.loft([[-0.074, 0.012, 0.062, 0.035], [-0.068, 0.028, 0.092, 0.016], [-0.045, 0.036, 0.110, 0.009], [-0.01, 0.0385, 0.112, 0.008], [0.03, 0.040, 0.098, 0.010], [0.07, 0.044, 0.080, 0.009], [0.11, 0.0475, 0.066, 0.008], [0.15, 0.045, 0.055, 0.009], [0.18, 0.035, 0.045, 0.012], [0.197, 0.018, 0.034, 0.018], [0.2, 0.004, 0.028, 0.024]].map(r => ({ c: [hx + sd * (0.004 + Math.max(0, r[0]) * 0.05), (r[2] + r[3]) / 2, r[0]], b: [0, 1, 0], rx: r[1], rz: (r[2] - r[3]) / 2, n: 2.7, w: bw(r[0]) })), hi ? 16 : 8, RECT.boot);
    if (hi && !o.pants) for (const [x, z] of [[-0.024, -0.045], [0.024, -0.045], [-0.03, 0.06], [0.03, 0.06], [-0.032, 0.105], [0.032, 0.105], [-0.018, 0.15], [0.018, 0.15]]) // スタッド
      G.loft([[0.011, 0.0075], [0.0, 0.0055], [-0.0005, 0.0005]].map(r => ({ c: [hx + x, r[0], z], rx: r[1], rz: r[1], w: bw(z), v: 0.1 })), 5, [300, 480, 310, 490]);
  }
  // 股まわり
  G.loft([[1.03, 0.146, 0.106], [0.97, 0.148, 0.108], [0.91, 0.152, 0.114], [0.86, 0.146, 0.112], [0.825, 0.10, 0.09], [0.81, 0.03, 0.05]].map(r => ({ c: [0, r[0], -0.002], rx: r[1], rz: r[2] * 1.0, n: 2.6 })), S, [RECT.shorts[0], RECT.shorts[1], RECT.shorts[2], RECT.shorts[1] + 40], { wf: q => { const k = smooth(0.97, 0.84, q[1]) * smooth(0.02, 0.12, Math.abs(q[0])) * 0.55; return [[B.hips, 1 - k], [q[0] > 0 ? B.thighL : B.thighR, k]]; } });
  // 首
  G.loft([[1.44, 0.082, 0.074, -0.016], [1.49, 0.069, 0.068, -0.014], [1.52, 0.061, 0.064, -0.010], [1.55, 0.058, 0.063, -0.004], [1.60, 0.058, 0.064, 0.002]].map(r => ({ c: [0, r[0], r[3]], rx: r[1], rz: r[2], w: r[0] < 1.5 ? bl(B.chest, B.neck, smooth(1.44, 1.5, r[0]) * 0.7) : bl(B.neck, B.head, smooth(1.52, 1.6, r[0])) })), hi ? 16 : 8, RECT.skin);
  return G.build();
}

/* ---- 頭：楕円体を彫って作る。表情ごとに形とテクスチャを替える ---- */
const HX = 0.0785, HY = 0.118, HZ = 0.096, WARP = 0.62;
const lon = s => { const x = s - 0.5; return TAU * x - WARP * Math.sin(TAU * x); }, cosp = f => Math.max(0, Math.cos(f)) ** 0.82;
const face = (x, y) => { // 顔の位置(m) → テクスチャ(0..1)
  const f = Math.asin(clamp(y / HY, -1, 1)), t = Math.asin(clamp(x / (HX * Math.max(cosp(f), 0.05)), -0.999, 0.999)); let a = 0.5, b = t < 0 ? 0 : 1; if (t < 0) { b = 0.5; a = 0; } for (let i = 0; i < 24; i++) { const m = (a + b) / 2; lon(m) < t ? a = m : b = m; } return [(a + b) / 2, 0.5 - f / Math.PI];
};
export const EXPR = { // smile, open:口の開き, wide:口の横幅, brow:眉の寄り(+怒り), up:眉の高さ, lid:まぶた(度), low:下まぶた, teeth
  joy: { smile: 1, open: 0.55, wide: 1.55, brow: -0.25, up: 0.5, lid: 20, low: -17, teeth: 'up' },
  desp: { smile: 0, open: 0.95, wide: 1.2, brow: 1.5, up: -0.2, lid: 30, low: -30, teeth: 'up', sweat: 1 },
  stern: { smile: 0, open: 0.12, wide: 0.8, brow: 0.8, up: -0.3, lid: 24, low: -28, teeth: '' },
  panic: { smile: 0, open: 1.0, wide: 0.95, brow: -0.7, up: 1, lid: 40, low: -36, teeth: 'up', sweat: 1 },
  calm: { smile: 0.15, open: 0, wide: 0.9, brow: 0.1, up: 0, lid: 24, low: -28, teeth: '' }
};
function sculpt(t, f, E) {
  const c = cosp(f); let x = HX * c * Math.sin(t), y = HY * Math.sin(f), z = HZ * c * Math.cos(t); const y0 = y, fr = smooth(0.0, 0.05, z), ax = Math.abs(x), o = E.open, g = gauss;
  if (z < 0 && y > -0.02) z *= 1 + 0.08 * smooth(-0.02, 0.04, y);
  z += fr * (0.010 * (ax / 0.05) ** 2 + 0.0055 * g(y - 0.031, 0.010) * g(ax - 0.02, 0.03) - 0.0115 * g(ax - 0.0305, 0.0145) * g(y - 0.0135, 0.0125));
  const nk = clamp((0.024 - y) / 0.046), nh = y > -0.024 ? mix(0.004, 0.0215, nk ** 1.25) : 0.0215 * g(y + 0.024, 0.0075); z += fr * nh * g(x, mix(0.0065, 0.0112, nk)) * smooth(0.040, 0.018, y);
  z += fr * 0.0075 * g(ax - 0.0125, 0.0052) * g(y + 0.026, 0.0065);
  const ch = g(ax - 0.041, 0.016) * g(y + 0.012 - 0.008 * E.smile, 0.017); z += fr * ch * (0.004 + 0.007 * E.smile);
  z += fr * (0.007 * g(x, 0.028) * g(y + 0.055, 0.021) + 0.0048 * g(x, 0.019 * E.wide) * g(y + 0.0455 - o * 0.005, 0.0045) + 0.0052 * g(x, 0.017 * E.wide) * g(y + 0.0605 + o * 0.013, 0.0055));
  z -= fr * 0.017 * smooth(0, 0.3, o) * g(x, 0.017 * E.wide) * g(y + 0.0535 + o * 0.005, 0.004 + 0.0055 * o);
  z += fr * 0.0075 * g(x, 0.017) * g(y + 0.093, 0.012);
  z -= fr * 0.0025 * g(ax - 0.032 - (-0.045 - y) * 0.1, 0.004) * g(y + 0.042, 0.016) * (0.5 + E.smile);
  const k = smooth(0.0, -0.115, y); x *= 1 - 0.23 * k - 0.05 * smooth(0.03, 0.1, y); x *= 1 + 0.035 * g(y + 0.062, 0.02) * smooth(0.02, 0.05, ax); z += fr * 0.012 * k; if (z < 0) z *= 1 - 0.3 * k;
  if (y0 < -0.05) y -= o * 0.012 * smooth(-0.05, -0.08, y0) * smooth(-0.02, 0.05, z);
  return [x, y, z];
}
function gridGeo(nu, nv, f, uvf, flip) { // f(s,v)->[x,y,z]
  const p = [], u = [], ix = [], n = [], W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); u.push(...uvf(i / nu, j / nv)); if (i && j) { const a = (j - 1) * W + i - 1, b = a + 1, c = a + W, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } }
  return { p, u, ix, W, H: nv + 1 };
}
function merge(list) {
  const P = [], N = [], U = [], I = [], C = []; let b = 0, col = list.some(l => l.c);
  for (const l of list) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); g.setIndex(l.ix); g.computeVertexNormals(); const n = g.attributes.normal.array; if (l.wrap) for (let j = 0; j < l.H; j++) { const a = j * l.W * 3, e = a + (l.W - 1) * 3; let v = [0, 1, 2].map(k => n[a + k] + n[e + k]); const q = Math.hypot(...v) || 1; v.forEach((x, k) => { n[a + k] = n[e + k] = x / q; }); } P.push(...l.p); N.push(...n); U.push(...l.u); l.ix.forEach(i => I.push(i + b)); if (col) C.push(...l.c); b += l.p.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const MAIN = 440 / 512; // 上 440px が顔、下は眼球・まぶた・耳
export function buildHead(expr, q) {
  const E = EXPR[expr], hi = q > 0.5, L = [], nu = hi ? 60 : 24, nv = hi ? 52 : 20;
  const m = gridGeo(nu, nv, (s, v) => sculpt(lon(s), (0.5 - v) * Math.PI * 0.998, E), (s, v) => [s, 1 - v * MAIN]); m.wrap = 1; L.push(m);
  for (const sd of [1, -1]) {
    const c = [sd * 0.0305, 0.0135, 0.0725], R = 0.0148;
    if (hi) {
      const sph = (r, a0, a1, nu, nv, uvf) => gridGeo(nu, nv, (s, v) => { const b = s * Math.PI, a = mix(a0, a1, v) * D; return [c[0] - r * Math.cos(b), c[1] + r * Math.sin(b) * Math.sin(a), c[2] + r * Math.sin(b) * Math.cos(a)]; }, uvf);
      L.push(sph(R, 80, -80, 14, 12, (s, v) => { const b = s * Math.PI, a = mix(80, -80, v) * D; return [(32 - Math.cos(b) * 30) / 512, 1 - (480 - Math.sin(b) * Math.sin(a) * 30) / 512]; }));
      const lid = (s, v) => [(80 + s * 30) / 512, 1 - (466 + v * 28) / 512]; L.push(sph(R * 1.085, 115, E.lid, 14, 6, lid)); L.push(sph(R * 1.07, E.low, -110, 14, 5, lid));
    }
    const e = gridGeo(hi ? 14 : 6, hi ? 8 : 4, (s, v) => { const t = s * TAU, r = v, k = Math.sin(r * Math.PI * 0.5), y = Math.cos(t) * 0.031 * k * (1 + 0.12 * Math.cos(t)), z = Math.sin(t) * 0.0175 * k, out = 0.013 * (r < 0.62 ? 0.45 + 0.55 * smooth(0.3, 0.62, r) : Math.cos((r - 0.62) / 0.38 * Math.PI * 0.5)); return [sd * (0.0685 + out * 1.1 - z * 0.25), y - 0.004, z - 0.008]; }, (s, v) => [(150 + Math.cos(s * TAU) * v * 24) / 512, 1 - (478 + Math.sin(s * TAU) * v * 24) / 512], sd > 0); L.push(e);
  }
  return merge(L);
}
export const HAIR = ['crop', 'curly', 'swept', 'bun', 'hero', 'long', 'bald'];
export function buildHair(style, q) {
  if (style === 'bald') style = 'sides';
  const hi = q > 0.5, nu = hi ? 48 : 20, nv = hi ? 30 : 12, E = EXPR.calm, c = [];
  const line = t => { const a = Math.abs(t) / D; const K = [[0, 0.070], [22, 0.069], [42, 0.060], [58, 0.040], [70, 0.022], [80, -0.012], [90, -0.012], [100, 0.016], [116, -0.015], [140, -0.055], [180, -0.062]]; for (let i = 1; i < K.length; i++) if (a <= K[i][0]) return mix(K[i - 1][1], K[i][1], (a - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return -0.06; };
  const g = gridGeo(nu, nv, (s, v) => {
    const t = lon(s), f = (0.5 - v * 0.82) * Math.PI * 0.998, p = sculpt(t, f, E), y = HY * Math.sin(f), top = smooth(0.03, 0.095, y), n1 = noise(p[0] * 60 + 9, p[1] * 60, p[2] * 60), n2 = noise(p[0] * 170, p[1] * 90 + 4, p[2] * 170), front = smooth(-0.02, 0.07, p[2]);
    let low = line(t), th;
    if (style === 'curly') th = 0.030 + 0.007 * n1 + 0.008 * n2; else if (style === 'swept') th = mix(0.007, 0.020 + 0.012 * front, top) + 0.004 * n2; else if (style === 'bun') th = 0.007 + 0.002 * n2; else if (style === 'hero') th = mix(0.004, 0.020 + 0.010 * front, top) + top * 0.012 * n2; else if (style === 'long') { th = 0.014 + 0.003 * n2; if (Math.abs(t) > 95 * D) low = -0.2; } else if (style === 'sides') { th = 0.007 + 0.002 * n2; if (y > 0.045) th = -0.012; } else th = mix(0.0045, 0.012, top) + 0.002 * n2;
    const m = smooth(low - 0.004, low + 0.011, y + n2 * 0.004), l = Math.hypot(...p), k = 1 + (mix(-0.012, th, m)) / l; let q = [p[0] * k, p[1] * k, p[2] * k];
    if (style === 'long' && Math.abs(t) > 95 * D && y < 0) q = [q[0] * 1.12, q[1] - 0.05 * smooth(0, -0.09, y), -0.05 - 0.035 * Math.cos((Math.abs(t) - Math.PI))]; if (style === 'hero' || style === 'swept') { q[1] += top * front * 0.006; q[2] += top * front * 0.004; }
    const sh = 0.72 + 0.28 * noise(t * 26, y * 14, 3) + 0.25 * n2 + 0.12 * top, und = style === 'hero' ? mix(0.34, 1, smooth(0.045, 0.07, y)) : 1; c.push(sh * und, sh * und * (style === 'hero' ? mix(0.8, 1, und) : 1), sh * und * (style === 'hero' ? mix(0.7, 1, und) : 1)); return q;
  }, () => [0, 0]); g.wrap = 1; g.c = c; const L = [g];
  if (style === 'bun') { const cb = [], b = gridGeo(12, 8, (s, v) => { const t = s * TAU, f = (0.5 - v) * Math.PI, n = noise(s * 30, v * 20); cb.push(0.8 + n * 0.3, 0.8 + n * 0.3, 0.8 + n * 0.3); const r = 0.028 * (1 + n * 0.12); return [r * Math.cos(f) * Math.sin(t), 0.098 + r * Math.sin(f), -0.062 + r * Math.cos(f) * Math.cos(t)]; }, () => [0, 0]); b.c = cb; L.push(b); }
  return merge(L);
}

/* 顔を描く。g は 512x512 の 2D コンテキスト（テクスチャ用） */
export function paintFace(g, expr, skin, o = {}) {
  const E = EXPR[expr], P = (x, y) => { const q = face(x, y); return [q[0] * 512, q[1] * 440]; }, [r0, g0, b0] = skin, col = (k, a = 1, dr = 0) => `rgba(${clamp(r0 * k + dr, 0, 255) | 0},${clamp(g0 * k, 0, 255) | 0},${clamp(b0 * k, 0, 255) | 0},${a})`;
  g.fillStyle = col(1); g.fillRect(0, 0, 512, 512);
  const blob = (x, y, rx, ry, c0) => { const q = P(x, y), a = P(x + rx, y)[0] - P(x - rx, y)[0], b = P(x, y - ry)[1] - P(x, y + ry)[1]; g.save(); g.translate(q[0], q[1]); g.scale(Math.abs(a) / 2 || 1, Math.abs(b) / 2 || 1); const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, c0); G.addColorStop(1, c0.replace(/[\d.]+\)$/, '0)')); g.fillStyle = G; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  const poly = (pts, fill, stroke, w) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? g.lineTo(...q) : g.moveTo(...q); }); if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
  g.lineCap = g.lineJoin = 'round'; const dark = r0 < 150, fl = expr === 'desp' || expr === 'panic' ? 1.8 : 1;
  for (const s of [1, -1]) { blob(s * 0.042, -0.014, 0.02, 0.02, `rgba(${dark ? '150,50,30' : '214,84,64'},${0.24 * fl})`); blob(s * 0.0305, 0.013, 0.021, 0.018, col(0.7, 0.42)); blob(s * 0.03, 0.001, 0.014, 0.006, col(0.55, 0.35)); }
  blob(0, -0.022, 0.014, 0.012, `rgba(${dark ? '150,50,30' : '205,80,60'},${0.22 * fl})`); blob(0, -0.103, 0.035, 0.012, col(0.6, 0.5)); blob(0, 0.05, 0.05, 0.02, col(1.12, 0.35)); blob(0, 0.0, 0.006, 0.02, col(1.18, 0.45));
  for (const s of [1, -1]) { blob(s * 0.0072, -0.0312, 0.0036, 0.0017, 'rgba(50,16,10,0.75)'); poly([[s * 0.016, -0.026], [s * 0.026, -0.038], [s * 0.031, -0.052]], null, col(0.55, 0.28 + 0.3 * E.smile), 2.2); }
  if (o.beard) { for (let i = 0; i < 2600; i++) { const x = (Math.sin(i * 12.9898) * 43758.5453 % 1), y = (Math.sin(i * 78.233) * 12543.123 % 1), X = x * 0.06, Y = -0.075 + y * 0.036; if (Math.abs(X) < 0.026 && Y > -0.066 && Y < -0.038 && !(Y > -0.044)) continue; const q = P(X, Y); g.fillStyle = `rgba(${o.beard},${0.35})`; g.fillRect(q[0], q[1], 1.6, 2.6); } blob(0, -0.085, 0.05, 0.03, `rgba(${o.beard},0.3)`); }
  // 口
  const W = 0.0215 * E.wide, op = E.open, up = -0.0485 + op * 0.004, lo = -0.0575 - op * 0.013, cr = 0.0105 * E.smile - (expr === 'desp' ? 0.010 : expr === 'panic' ? 0.003 : 0), cy = -0.0525 + cr * 1.3, arc = (y, n = 14, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const x = -1 + 2 * i / n; return [x * W * k, mix(cy, y, (1 - Math.abs(x) ** 3))]; });
  const lip = dark ? 'rgba(120,52,44,0.95)' : 'rgba(178,82,74,0.92)', U = arc(up), Lw = arc(lo);
  poly([...arc(up + 0.0058, 14, 1.07), ...U.slice().reverse()], lip); poly([...arc(lo - 0.0066, 14, 1.03), ...Lw.slice().reverse()], lip);
  if (op > 0.05) {
    poly([...U, ...Lw.slice().reverse()], '#2a0a0a'); g.save(); g.beginPath();[...U, ...Lw.slice().reverse()].forEach((p, i) => { const q = P(...p); i ? g.lineTo(...q) : g.moveTo(...q); }); g.clip();
    const teeth = (y0, y1) => { poly([[-W, y0 + 0.004], [W, y0 + 0.004], [W * 0.86, y1], [-W * 0.86, y1]], '#efe9dc'); for (let i = -3; i <= 3; i++) poly([[i * 0.0056 + 0.0028, y0 + 0.004], [i * 0.0056 + 0.0028, y1]], null, 'rgba(120,95,80,0.35)', 0.8); };
    if (E.teeth === 'up') { teeth(up, up - 0.0075); blob(0, lo + 0.002, 0.014, 0.006, 'rgba(190,80,80,0.95)'); } if (E.teeth === 'grit') { teeth(up, up - 0.0076); teeth(lo + 0.0072, lo - 0.004); } g.restore();
  } else poly(arc(-0.0525), null, 'rgba(70,20,18,0.8)', 1.8);
  // 眉・目のふち
  for (const s of [1, -1]) {
    const b = E.brow, u = E.up * 0.006, h = [[0.0105, 0.0335 - b * 0.0065 + u], [0.021, 0.0395 - b * 0.002 + u], [0.034, 0.0415 + b * 0.0015 + u], [0.049, 0.034 + b * 0.002 + u * 0.6]], th = [0.0032, 0.0036, 0.003, 0.0012];
    poly([...h.map((p, i) => [s * p[0], p[1] + th[i]]), ...h.map((p, i) => [s * p[0], p[1] - th[i]]).reverse()], `rgba(${o.brow || '38,24,18'},0.92)`);
    poly([[s * 0.0165, 0.0095], [s * 0.024, 0.0215 + (E.lid - 24) * 0.0001], [s * 0.037, 0.0215 + (E.lid - 24) * 0.0001], [s * 0.0455, 0.0125]], null, 'rgba(40,18,14,0.55)', 2.2);
    if (E.brow > 0.5) poly([[s * 0.0045, 0.041], [s * 0.0055, 0.028]], null, col(0.5, 0.6), 2.4); if (E.smile > 0.5) for (const k of [-1, 0, 1]) poly([[s * 0.049, 0.012 + k * 0.004], [s * 0.057, 0.012 + k * 0.009]], null, col(0.55, 0.4), 1.4);
    if (E.up > 0.4 || b > 0.6) for (const k of [0, 1]) poly([[0, 0.054 + k * 0.008], [s * 0.016, 0.055 + k * 0.008], [s * 0.034, 0.052 + k * 0.008]], null, col(0.6, 0.4), 1.6);
  }
  if (E.sweat) for (const [x, y, l] of [[0.05, 0.05, 0.012], [-0.038, 0.056, 0.01], [-0.054, 0.01, 0.014], [0.057, -0.01, 0.013], [0.018, 0.063, 0.007], [-0.05, -0.035, 0.012]]) { poly([[x, y], [x, y - l]], null, 'rgba(235,248,255,0.5)', 2.6); blob(x, y - l, 0.0036, 0.0042, 'rgba(245,252,255,1)'); }
  // 眼球・まぶた・耳
  g.fillStyle = '#f1ece6'; g.fillRect(0, 442, 66, 70); let G = g.createRadialGradient(32, 480, 3, 32, 480, 15); const iris = o.iris || '74,44,22'; G.addColorStop(0, `rgb(${iris})`); G.addColorStop(0.8, `rgba(${iris},1)`); G.addColorStop(1, 'rgba(20,10,6,1)'); g.fillStyle = G; g.beginPath(); g.arc(32, 480, E.lid > 30 ? 12.5 : 14, 0, 7); g.fill(); g.fillStyle = '#050304'; g.beginPath(); g.arc(32, 480, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(37, 475, 2.8, 0, 7); g.fill();
  g.fillStyle = col(0.86); g.fillRect(68, 442, 52, 70); g.fillStyle = 'rgba(30,14,10,.8)'; g.fillRect(68, 492, 52, 4); g.fillRect(68, 464, 52, 3); G = g.createRadialGradient(150, 478, 2, 150, 478, 26); G.addColorStop(0, col(0.5)); G.addColorStop(0.5, col(0.82, 1, 12)); G.addColorStop(1, col(0.98, 1, 8)); g.fillStyle = G; g.fillRect(122, 442, 60, 70);
}
