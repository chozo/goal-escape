// 配役：ルール層の状態 → 3D人物の位置・ポーズ・表情。ゴールシーンとワイプ（顔のアップ）の芝居もここ
import * as THREE from 'three';
import { Person } from './person.js';
import { ball, GOAL } from './world.js';
import { clamp, mix, smooth } from './util.js';

const pool = new Map();
const actor = (scene, kind, i) => { const k = kind + i; let p = pool.get(k); if (!p) { p = new Person(kind, i); p.g.visible = false; scene.add(p.g); pool.set(k, p); } return p; };
export const INTRO = 6.6, KICK = 1.75, IN = 2.2;   // ゴールシーンの長さ・シュート・ゴールの時刻
const FOES = [[25.2, 21.2], [18.5, 13], [31, 11]], FOEH = [1.2, 0.4, 2.6], WAKE = window.GE.CFG.foeWake, KEEP = [24.8, GOAL.z + 0.7];

export class Cast {
  constructor(scene, world) { this.scene = scene; this.world = world; this.ball = ball(); scene.add(this.ball); this.hero = actor(scene, 'hero', 0); this.used = new Set(); this.spots = []; this.info = new Map(); this.cam = new THREE.Vector3(); }
  // 使う人物を先に全部作り、最初の登場で止まらないようにする
  *prewarm() { for (let i = 0; i < 7; i++) { actor(this.scene, 'mate', i); yield; } for (const [k, n] of [['coach', 1], ['ref', 1], ['line', 2], ['foe', 3], ['keeper', 1]]) for (let i = 0; i < n; i++) { actor(this.scene, k, i); yield; } for (let i = 0; i < 20; i++) { actor(this.scene, 'fan', i); if (i % 4 === 3) yield; } }
  begin() { this.used.clear(); this.spots.length = 0; this.far = 19; }
  put(p, x, z, h, dt, name, o, k) {
    const cd = Math.hypot(x - this.cam.x, z - this.cam.z), near = cd < 40; p.setLod(cd > this.far + (p.lod === 0 ? 0 : 1.5)); p.shade(cd < 34); const fresh = !p.g.visible; p.g.visible = true; this.used.add(p); p.place(x, z, h, fresh ? 0 : dt, name, o, k); if (near) this.spots.push([x, z]); return p;
  }
  end() { for (const p of pool.values()) if (!this.used.has(p)) p.g.visible = false; this.world.blobs(this.spots); }
  reset() { this.info.clear(); this.side = []; this.nth = {}; }
  person(c) { let q = this.info.get(c.id); if (!q) { const n = this.nth[c.kind] = (this.nth[c.kind] ?? -1) + 1; q = { n, p: actor(this.scene, c.kind, c.kind === 'fan' ? n % 20 : n), h: c.st !== 'wake' ? c.h : c.kind === 'keeper' ? Math.PI / 2 : FOEH[n], was: '', at: 0, desp: c.desp, flash: c.st === 'wake' ? WAKE : 0 }; this.info.set(c.id, q); } return q; }

  play(S, dt, t, over) {
    this.begin(); if (S.ch.length > 12) this.far = 14; const P = S.p; let near = null, nd = 99, cl = 0;
    for (const c of S.ch) { const d = Math.hypot(c.x - P.x, c.y - P.y); if (c.st === 'cling') cl++; else if (c.st !== 'down' && d < nd) { nd = d; near = c; } }
    for (const c of S.ch) {
      const q = this.person(c), d = Math.hypot(c.x - P.x, c.y - P.y), sp = Math.hypot(c.vx, c.vy); if (q.was !== c.st) { q.was = c.st; q.at = t; } if (c.desp && !q.desp) { q.desp = true; q.flash = 1.1; } q.flash = Math.max(0, q.flash - dt);
      const a = Math.atan2(Math.sin(c.h - q.h), Math.cos(c.h - q.h)), age = t - q.at; q.h += a * (1 - Math.exp(-12 * dt)); const o = { sp, t, roll: -a * 0.6, desp: c.desp };
      let n, k = 14, x = c.x, z = c.y; const fixed = c.kind === 'ref' || c.kind === 'line'; q.p.setFace(fixed ? 'stern' : c.desp ? 'desp' : 'joy');
      if (over) { n = c.st === 'cling' ? 'cling' : o.sp > 1.5 ? (c.desp ? 'grabRun' : 'hugRun') : 'huddle'; o.sp = c.sp > 1 ? c.sp : 0; }
      else if (c.st === 'cling') n = 'cling';
      else if (c.st === 'wake') { // うなだれていた相手選手が顔を上げて構える。押されてずれていた分はここで戻す
        const s = c.kind === 'keeper' ? [KEEP[0] - c.x, KEEP[1] - c.y] : this.side[q.n], u = 1 - smooth(0, 1, 1 - c.t / WAKE); if (s) { x += s[0] * u; z += s[1] * u; } n = c.t > WAKE * 0.65 ? 'sad' : 'stopRun'; k = 9;
      }
      else if (c.st === 'tele') n = 'tele';
      else if (c.st === 'dive') { n = 'dive'; o.air = Math.max(0, Math.sin(clamp(age / 0.4) * Math.PI)) * 0.42 + 0.25; k = 22; }
      else if (c.st === 'down') { if (c.t < 0.45) n = 'getup'; else if (c.hit && age < 0.6) { n = 'tumble'; o.spin = age * 260; o.air = Math.max(0, Math.sin(age / 0.6 * Math.PI)) * 0.7; k = 24; } else { n = 'down'; k = 12; } }
      else if (c.kind === 'ref') n = 'whistleRun'; else if (c.kind === 'line') n = d < 4 ? 'grabRun' : 'flagRun'; else if (c.kind === 'fan') n = d < 5 ? 'hugRun' : 'waveRun';
      else if (c.desp) n = q.flash > 0 ? 'stopRun' : d < 5.5 ? 'grabRun' : c.id % 3 === 0 ? 'crossRun' : c.id % 3 === 1 ? 'grabRun' : 'stopRun';
      else n = d > 11 && c.id % 2 ? 'waveRun' : 'hugRun';
      this.put(q.p, x, z, q.h, dt, n, o, k);
    }
    // 主人公：転換までは喜んで走り回り、そのあとは必死に逃げる
    const h = this.hero, sp = Math.hypot(P.vx, P.vy), a = Math.atan2(Math.sin(P.h - (this.hh ?? P.h)), Math.cos(P.h - (this.hh ?? P.h))); this.hh = (this.hh ?? P.h) + a * (1 - Math.exp(-20 * dt)); const joy = !S.shifted; h.setFace(over ? 'panic' : joy && cl < 2 ? 'joy' : 'panic');
    let n = 'run', o = { sp, t, roll: -a * 1.2 }; if (over) { n = 'caught'; o.sp = 0; } else if (cl) n = 'struggle'; else if (sp < 0.5) n = joy ? 'armsUp' : 'stand';
    else if (joy) n = ['armsUp', 'plane', 'fist', 'plane'][Math.floor(S.t / 2.4) % 4];
    else if (near && nd < 9 && (S.t % 3.4) < 1.1) { const b = Math.atan2(near.y - P.y, near.x - P.x) - P.h; if (Math.cos(b) < 0.3) { n = 'lookBack'; o.side = Math.sin(b) > 0 ? -1 : 1; } }
    this.put(h, P.x, P.y, this.hh, dt, n, o, 13); this.foes(dt, t, 9, P, S.nFoe); if (!S.nKeeper) this.keeper(dt, t, 9); this.ball.position.set(26.9, 0.11, 2.2); this.end();
  }
  // 60秒までは負けてうなだれている飾り。S に加わった人（先頭から on 人）は play が動かす
  foes(dt, t, T, P, on = 0) { FOES.forEach((f, i) => { if (i < on) return; const p = actor(this.scene, 'foe', i); p.setFace('stern'); if (T > IN + 0.4) { const q = this.side[i] ||= [0, 0], X = f[0] + (i ? 0 : -1.6); if (P) { const dx = X + q[0] - P.x, dz = f[1] + q[1] - P.y, d = Math.hypot(dx, dz) || 1, u = Math.max(0, 1.9 - d) * 9 * dt; q[0] += dx / d * u - q[0] * dt * 0.3; q[1] += dz / d * u - q[1] * dt * 0.3; } this.put(p, X + q[0], f[1] + q[1], [1.2, 0.4, 2.6][i], dt, 'sad', { t }); } else if (i === 0) { const k = clamp((T - 0.75) / 0.55), s = T > 0.75 && T < 1.9; this.put(p, mix(21.2, 25.6, smooth(0, 1, k)), f[1], 0.05, dt, s ? 'slide' : T <= 0.75 ? 'run' : 'getup', { t, sp: T < 0.75 ? 6 : 0 }, 20); } else this.put(p, f[0], f[1] + T * 0.6, Math.atan2(16 - f[1], 26 - f[0]), dt, 'run', { t, sp: 2 }); }); }
  keeper(dt, t, T) { const p = actor(this.scene, 'keeper', 0), k = clamp((T - KICK - 0.1) / 0.45), z = KEEP[1]; p.setFace('stern'); if (T > IN + 1.6) this.put(p, KEEP[0], z, Math.PI / 2, dt, 'sad', { t }); else if (k > 0) this.put(p, mix(24, 25.4, k), z, Math.PI / 2, dt, T < IN + 0.35 ? 'gkDive' : 'down', { t, side: -1, air: Math.sin(k * Math.PI * 0.85) * 0.9 }, 16); else this.put(p, 24 + Math.sin(T * 3) * 0.2, z, Math.PI / 2, dt, 'stand', { t }); }

  /* ---------- オープニング：ドリブル → かわす → シュート → ゴール → 歓喜 → みんなが来る ---------- */
  intro(S, T, dt, t) {
    this.begin(); const h = this.hero, B = this.ball.position, st = [S.p.x, S.p.y]; let x, z, H, n, o = { t };
    const path = q => { const k = clamp(q / 1.55); return [mix(30.5, 25.4, k) + Math.sin(smooth(0.35, 0.8, k) * Math.PI) * 1.5, mix(28.5, 15.4, k)]; };
    if (T < 1.5) { const a = path(T), b = path(T + 0.05); [x, z] = a; H = Math.atan2(b[1] - a[1], b[0] - a[0]); n = 'dribble'; o.sp = 8; }
    else if (T < 2.25) { [x, z] = path(1.5); H = -1.42; const k = clamp((T - 1.5) / 0.5); z -= k * 0.5; n = 'kick'; o.k = k; }
    else { const k = clamp((T - 2.25) / (INTRO - 2.6)), a = k * 1.35 * Math.PI, s = path(1.5); const f = q => { const e = smooth(0, 1, q); return [mix(s[0], st[0], e) - Math.sin(e * Math.PI) * 4.6, mix(s[1] - 0.5, st[1], e) - Math.sin(e * Math.PI * 1.15) * 1.6]; }; const c = f(k), d = f(Math.min(1, k + 0.02)); [x, z] = c; const mv = Math.hypot(d[0] - c[0], d[1] - c[1]) * 50 / (INTRO - 2.6); H = k < 0.97 && mv > 0.4 ? Math.atan2(d[1] - c[1], d[0] - c[0]) : Math.PI / 2; o.sp = Math.max(mv * 1.25, 0); n = T < 3.7 ? 'armsUp' : T < 5 ? 'plane' : 'fist'; void a; }
    h.setFace(T < IN ? 'stern' : 'joy'); this.hh = this.hh === undefined || T < 0.05 ? H : this.hh + Math.atan2(Math.sin(H - this.hh), Math.cos(H - this.hh)) * (1 - Math.exp(-10 * dt)); this.put(h, x, z, this.hh, dt, n, o, n === 'kick' ? 26 : 12); this.heroAt = [x, z];
    S.ch.forEach(c => { const q = this.person(c), k = clamp((T - 2.35) / (INTRO - 2.35)), e = k, hx = mix(c.x + (c.x - 24) * 0.5, c.x, e), hz = mix(c.y + 9, c.y, e), d = Math.atan2(15 - hz, 24 - hx); q.p.setFace('joy'); this.put(q.p, hx, hz, d, dt, T < 2.35 ? 'run' : c.id === 1 ? 'waveRun' : 'hugRun', { t, sp: T < 2.35 ? 1 : 6 }); });
    this.foes(dt, t, T); this.keeper(dt, t, T);
    if (T < KICK) { const a = path(Math.min(T, 1.5) + 0.11); B.set(a[0] + 0.05, 0.11, a[1] - 0.35); this.ball.rotation.x -= dt * 26; } else { const k = (T - KICK) / (IN - KICK), s = path(1.61); if (k < 1) B.set(mix(s[0], 27.1, k) + Math.sin(k * 3.14) * 0.5, mix(0.11, 1.95, Math.sin(k * 1.45)), mix(s[1] - 0.35, 1.75, k)); else { const f = T - IN; B.set(27.1, Math.max(0.11, 1.9 - f * f * 4.5), 1.75 + Math.min(0.5, f * 0.5)); } this.ball.rotation.x -= dt * 20; }
    const f = T - IN; this.world.goal.userData.bulge(f > 0 ? Math.exp(-f * 2.6) * Math.cos(f * 9) : 0, 3.1, 1.9); this.end();
  }
  // タイトル：両手を広げた味方たちに追われる
  title(dt, t, z0) {
    this.begin(); const sp = 5.6; this.hero.setFace('panic'); this.hh = Math.PI / 2; this.put(this.hero, 24.0, z0, Math.PI / 2, dt, (t % 5) < 3.4 ? 'run' : 'lookBack', { t, sp, side: 1 }, 8);
    [[-1.35, -2.0], [1.15, -2.5], [-0.2, -3.9], [2.5, -4.3], [-2.7, -4.0]].forEach(([x, z], i) => { const p = actor(this.scene, 'mate', i); p.setFace('joy'); this.put(p, 24 + x, z0 + z + Math.sin(t * 0.9 + i) * 0.25, Math.PI / 2 - x * 0.05, dt, i === 2 ? 'waveRun' : 'hugRun', { t, sp }); }); const c = actor(this.scene, 'coach', 0); c.setFace('joy'); this.put(c, 24.9, z0 - 5.6, Math.PI / 2, dt, 'hugRun', { t, sp: 5 }); this.ball.position.set(26.9, 0.11, 2.2); this.end();
  }
}

/* ---------- ワイプ：顔のアップを別カメラで同時中継する ---------- */
export class Wipe {
  constructor(env) {
    const s = this.scene = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.7; const l = new THREE.DirectionalLight(0xfff0dc, 2.9); l.position.set(1.6, 2.6, 3); const b = new THREE.DirectionalLight(0xbcd2ff, 1.8); b.position.set(-2, 2, -2); s.add(l, b); this.bg = s.background = new THREE.Color(0x24532b);
    this.cam = new THREE.PerspectiveCamera(24, 1.2, 0.1, 30); this.p = {};
    const add = (k, kind, i) => { const p = this.p[k] = new Person(kind, i); p.g.visible = false; s.add(p.g); return p; }; add('a', 'mate', 0); add('b', 'mate', 2); add('ref', 'ref', 0); add('f0', 'fan', 1); add('f1', 'fan', 3); add('f2', 'fan', 6); add('e0', 'foe', 0); add('e1', 'foe', 1);
    const card = this.card = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.15, 0.004), new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.45, emissive: 0x332a00 })); card.position.set(0, -0.15, 0.02); this.p.ref.b[12].add(card);
  }
  update(k, T, dt, t) {
    const P = this.p; for (const q in P) P[q].g.visible = false; const on = (p, x, z, n, o, f) => { const first = !p.g.visible && T < 0.05; p.g.visible = true; p.setFace(f); p.place(x, z, Math.PI / 2, first ? 0 : dt, n, { t, sp: 0, ...o }, 12); };
    const c = this.cam, first = T < 0.05 || this.ay === undefined;
    if (k === 'shift') { // 笑顔 → 0.75秒で真顔 → 制止
      const d = T > 0.75; this.bg.set(d ? 0x3a1014 : 0x2f7a3c); on(P.a, -0.13, 0, d ? 'stopRun' : 'hugRun', { sp: d ? 2.4 : 3.2 }, d ? 'desp' : 'joy'); on(P.b, 0.24, -0.55, d ? 'grabRun' : 'waveRun', { sp: 2.4 }, d ? 'desp' : 'joy');
      const v = P.a.headPos(new THREE.Vector3()), z = d ? 1.75 - Math.min(0.3, (T - 0.75) * 0.8) : 2.1; this.ay = first ? v.y : mix(this.ay, v.y, 0.12); c.position.set(0.05, this.ay + 0.06, z); c.lookAt(0.01, this.ay - 0.04, 0);
    } else if (k === 'foe') { // 相手チーム：赤い2人が、止まれの手と掴みかかる手で迫る
      this.bg.set(0x1d3a2a); on(P.e0, -0.16, 0, 'stopRun', { sp: 2.4 }, 'desp'); on(P.e1, 0.36, -0.5, 'grabRun', { sp: 2.4 }, 'desp'); const v = P.e0.headPos(new THREE.Vector3()); this.ay = first ? v.y : mix(this.ay, v.y, 0.12); c.position.set(0.08, this.ay - 0.02, 2.5 - Math.min(0.3, T * 0.3)); c.lookAt(0.06, this.ay - 0.14, 0);
    } else if (k === 'crowd') { this.bg.set(0x6b4a18); on(P.f0, -0.5, 0, 'waveRun', { sp: 5 }, 'joy'); on(P.f1, 0.15, -0.5, 'hugRun', { sp: 5 }, 'joy'); on(P.f2, 0.6, 0.1, 'waveRun', { sp: 5 }, 'joy'); c.position.set(0.05, 1.75, 3.6); c.lookAt(0.05, 1.62, 0); }
    else { this.bg.set(k === 'red' ? 0x4a1216 : 0x3f3b14); this.card.material.color.set(k === 'red' ? 0xe01818 : 0xffd400); this.card.material.emissive.set(k === 'red' ? 0x400404 : 0x3a3000); on(P.ref, 0, 0, T < 0.25 ? 'stand' : 'card', {}, 'stern'); c.position.set(-0.1, 1.75, 3.1); c.lookAt(-0.12, 1.86, 0); }
  }
}
