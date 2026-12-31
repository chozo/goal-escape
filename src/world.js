// スタジアム：芝・ライン・ゴール・看板・観客席・照明・空。座標は x=横(0..48) z=縦(0..72) y=高さ
import * as THREE from 'three';
import { Person } from './person.js';
import { TAU, clamp, mix, smooth, noise, canvas, rng, FONT } from './util.js';

export const FW = 48, FH = 72, GOAL = { x0: 20, x1: 28, z: 3.4, h: 2.5, d: 2.1 };
const srgb = (c, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };

/* ---------- 芝 ---------- */
function bladeTextures() { // 芝の葉を1本ずつ描いた、つなぎ目のない模様
  const N = 512, c = canvas(N), g = c.getContext('2d', { willReadFrequently: true }), r = rng(4); g.fillStyle = 'rgb(108,108,108)'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 15000; i++) {
    const x = r() * N, y = r() * N, a = -Math.PI / 2 + (r() - 0.5) * 1.9, l = 7 + r() * 15, v = 66 + (i / 15000) * 80 + r() * 52 | 0, w = 1 + r() * 1.2;
    g.strokeStyle = `rgba(${v + (r() * 14 | 0)},${v},${v * 0.86 | 0},.85)`; g.lineWidth = w;
    for (const ox of [0, x < 24 ? N : x > N - 24 ? -N : 0]) for (const oy of [0, y < 24 ? N : y > N - 24 ? -N : 0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.6, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); if (!ox && !oy) continue; }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return { t };
}
function grass(mat, B, k = 1) { // 近くは葉、遠くは刈り跡。繰り返しが見えないよう大小2倍率を混ぜる
  mat.onBeforeCompile = s => {
    s.uniforms.uBlade = { value: B.t };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D uBlade;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 b1=texture2D(uBlade,vWp.xz*.62).rgb, b2=texture2D(uBlade,vWp.zx*.171+.37).rgb;
        diffuseColor.rgb*=mix(vec3(1.),b1*2.05,${k.toFixed(2)})*mix(vec3(1.),b2*2.05,.22);`);
  };
  mat.customProgramCacheKey = () => 'grass' + k; return mat;
}
function pitchColor() {
  const w = 512, h = 704, c = canvas(w, h), g = c.getContext('2d'), I = g.createImageData(w, h); // 64m x 88m
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x / 8 - 8, Z = y / 8 - 8, st = smooth(-0.06, 0.06, Math.sin(Z / 72 * Math.PI * 14)), n = noise(X * 0.22, Z * 0.22) * 0.5 + noise(X * 0.9, Z * 0.9, 3) * 0.3 + noise(X * 4, Z * 4, 5) * 0.12;
    let v = mix(0.86, 1.14, st) * (1 + n * 0.16), wear = 0; const dz = Math.min(Math.abs(Z - 5.5), Math.abs(Z - 68.6));
    wear = Math.exp(-((X - 24) ** 2 / 14 + dz * dz / 3.5)) * 0.85 + Math.exp(-((X - 24) ** 2 + (Z - 36) ** 2) / 3) * 0.4; wear = clamp(wear * (0.7 + noise(X * 2.2, Z * 2.2, 9) * 0.9));
    const i = (y * w + x) * 4; I.data[i] = mix(78, 126, wear) * v; I.data[i + 1] = mix(104, 106, wear) * v; I.data[i + 2] = mix(50, 70, wear) * v; I.data[i + 3] = 255;
  }
  g.putImageData(I, 0, 0); return c;
}
function lines() {
  const P = [], I = [], quad = (x0, z0, x1, z1) => { const b = P.length / 3; P.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); I.push(b, b + 2, b + 1, b, b + 3, b + 2); }, W = 0.11;
  const hl = (x0, x1, z) => quad(x0, z - W / 2, x1, z + W / 2), vl = (z0, z1, x) => quad(x - W / 2, z0, x + W / 2, z1);
  const arc = (cx, cz, r, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) * 14); for (let i = 0; i < n; i++) { const a = mix(a0, a1, i / n), b = mix(a0, a1, (i + 1) / n), q = P.length / 3; for (const [t, R] of [[a, r - W / 2], [b, r - W / 2], [b, r + W / 2], [a, r + W / 2]]) P.push(cx + Math.cos(t) * R, 0, cz + Math.sin(t) * R); I.push(q, q + 1, q + 2, q, q + 2, q + 3); } };
  const T = GOAL.z, Bz = FH - GOAL.z; hl(1.2, FW - 1.2, T); hl(1.2, FW - 1.2, Bz); vl(T, Bz, 1.2); vl(T, Bz, FW - 1.2); hl(1.2, FW - 1.2, 36); arc(24, 36, 7, 0, TAU); arc(24, 36, 0.09, 0, TAU);
  for (const [z, s] of [[T, 1], [Bz, -1]]) {
    const y = v => z + s * v, vv = (a, b, x) => vl(Math.min(a, b), Math.max(a, b), x);
    vv(z, y(12.5), 9.5); vv(z, y(12.5), 38.5); hl(9.45, 38.55, y(12.5)); vv(z, y(4.4), 16.5); vv(z, y(4.4), 31.5); hl(16.45, 31.55, y(4.4)); arc(24, y(8.6), 0.09, 0, TAU); const a = Math.asin(3.9 / 6.6); s > 0 ? arc(24, y(8.6), 6.6, a, Math.PI - a) : arc(24, y(8.6), 6.6, Math.PI + a, TAU - a);
    for (const [x, q] of [[1.2, 1], [FW - 1.2, -1]]) arc(x, z, 0.9, s > 0 ? (q > 0 ? 0 : Math.PI / 2) : (q > 0 ? -Math.PI / 2 : Math.PI), s > 0 ? (q > 0 ? Math.PI / 2 : Math.PI) : (q > 0 ? 0 : Math.PI * 1.5));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1), 2)); g.setIndex(I); return g;
}

/* ---------- ゴール ---------- */
function goal(flip) {
  const G = new THREE.Group(), W = GOAL.x1 - GOAL.x0, H = GOAL.h, dp = GOAL.d, m = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.35 }), back = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.4 });
  const bar = (a, b, r, mt) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12), mt); q.position.copy(A).add(B).multiplyScalar(0.5); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); q.castShadow = true; G.add(q); };
  bar([-W / 2, 0, 0], [-W / 2, H, 0], 0.06, m); bar([W / 2, 0, 0], [W / 2, H, 0], 0.06, m); bar([-W / 2 - 0.06, H, 0], [W / 2 + 0.06, H, 0], 0.06, m);
  for (const s of [-1, 1]) { bar([s * W / 2, H, 0], [s * W / 2, H, -0.8], 0.025, back); bar([s * W / 2, H, -0.8], [s * W / 2, 0.03, -dp], 0.025, back); bar([s * W / 2, 0.03, 0], [s * W / 2, 0.03, -dp], 0.025, back); } bar([-W / 2, 0.03, -dp], [W / 2, 0.03, -dp], 0.025, back);
  const c = canvas(64), g = c.getContext('2d'); g.strokeStyle = 'rgba(250,250,250,.95)'; g.lineWidth = 4.5; g.strokeRect(0, 0, 64, 64);
  const t = srgb(c), nm = new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8, alphaTest: 0.04 });
  const net = (f, nu, nv, ru, rv) => { const q = new THREE.PlaneGeometry(1, 1, nu, nv), p = q.attributes.position, u = q.attributes.uv; for (let i = 0; i < p.count; i++) { const a = u.getX(i), b = u.getY(i), v = f(a, b); p.setXYZ(i, ...v); u.setXY(i, a * ru, b * rv); } q.computeVertexNormals(); const M = new THREE.Mesh(q, nm); M.renderOrder = 3; G.add(M); return M; };
  const bk = net((a, b) => [(a - 0.5) * W, H * b + 0.0, mix(-dp, -0.8, b) - Math.sin(b * Math.PI) * 0.14], 24, 10, W / 0.14, H / 0.14), rest = bk.geometry.attributes.position.array.slice();
  net((a, b) => [(a - 0.5) * W, H - 0.05 * Math.sin(b * Math.PI), -0.8 * b], 12, 3, W / 0.14, 0.8 / 0.14);
  for (const s of [-1, 1]) net((a, b) => [s * W / 2 + s * 0.05 * Math.sin(b * Math.PI) * a, H * b, -a * mix(dp, 0.8, b)], 4, 6, dp / 0.14, H / 0.14);
  G.position.set(24, 0, flip ? FH - GOAL.z : GOAL.z); if (flip) G.rotation.y = Math.PI;
  G.userData.bulge = (k, x, y) => { const p = bk.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const X = rest[i * 3], Y = rest[i * 3 + 1], e = Math.exp(-((X - x) ** 2 + (Y - y) ** 2) / 1.1); p.setZ(i, rest[i * 3 + 2] - k * e * 0.7); } p.needsUpdate = true; };
  return G;
}

/* ---------- ボール（五角形12枚の切頂二十面体もよう） ---------- */
export function ball() {
  const w = 256, h = 128, c = canvas(w, h), g = c.getContext('2d'), I = g.createImageData(w, h), p = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-p, p]) V.push([0, a, b], [a, b, 0], [b, 0, a]); const L = Math.hypot(1, p);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = (y + 0.5) / h * Math.PI, t = x / w * TAU, d = [Math.sin(f) * Math.cos(t), Math.cos(f), Math.sin(f) * Math.sin(t)]; const s = V.map(v => (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / L).sort((a, b) => b - a), e = Math.min(1, Math.abs(s[0] - s[1]) * 40), k = s[0] > 0.935 ? 0.07 : 0.93 * (0.75 + 0.25 * e), i = (y * w + x) * 4; I.data[i] = I.data[i + 1] = I.data[i + 2] = k * 255; I.data[i + 3] = 255; }
  g.putImageData(I, 0, 0); const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), new THREE.MeshStandardMaterial({ map: srgb(c), roughness: 0.4 })); m.castShadow = true; return m;
}

/* ---------- 観客：実際の3D人物モデルを撮った絵を、席の数だけ立てる ---------- */
function crowdAtlas(r, env) {
  const CW = 96, CH = 128, C = 8, R = 4, t = new THREE.WebGLRenderTarget(CW * C, CH * R, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace });
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.8; const l = new THREE.DirectionalLight(0xfff0dd, 2.4); l.position.set(2, 4, 4); const l2 = l.clone(); l2.position.set(-2, 4, -4); s.add(l, l2);
  const cam = new THREE.OrthographicCamera(-0.66, 0.66, 2.36, 0.6, 0.1, 10), sv = [r.toneMapping, r.shadowMap.enabled]; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false; r.setRenderTarget(t); r.setClearColor(0x3a2a2a, 0); r.clear();
  for (let i = 0; i < C; i++) { const p = new Person('fan', i); s.add(p.g); for (let j = 0; j < R; j++) { const up = j % 2; p.place(0, 0, Math.PI / 2, 0, up ? 'cheer' : 'stand', { t: up ? 0.12 : 0 }); p.g.position.y = 0; cam.position.set(0, 0, j < 2 ? 5 : -5); cam.rotation.set(0, j < 2 ? 0 : Math.PI, 0); t.viewport.set(i * CW, j * CH, CW, CH); t.scissor.set(i * CW, j * CH, CW, CH); t.scissorTest = true; r.setRenderTarget(t); r.render(s, cam); } s.remove(p.g); }
  r.setRenderTarget(null); [r.toneMapping, r.shadowMap.enabled] = sv; return t.texture;
}
function crowd(r, env, seats) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1.32, 1.76); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const n = seats.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), R = rng(77);
  seats.forEach((s, i) => { a.set([s[0], s[1], s[2], s[3]], i * 4); b.set([Math.floor(R() * 8), R() * 6.28, R(), s[4]], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: crowdAtlas(r, env) }, t: { value: 0 }, joy: { value: 1 }, lit: { value: new THREE.Color(1, 1, 1) } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aP,aQ; uniform float t,joy; varying vec2 vU; varying float vS;
      void main(){ vec2 d=normalize(cameraPosition.xz-aP.xz); vec2 f=vec2(sin(aP.w),cos(aP.w)); float back=step(dot(d,f),0.), s=sin(t*(3.4+aQ.z*2.4)+aQ.y), up=step(1.-joy*.85,fract(aQ.z*7.3+floor(t*.45+aQ.y)*.37));
      vec3 p=aP.xyz+vec3(d.y,0.,-d.x)*position.x+vec3(0.,position.y+.95+abs(s)*.16*up,0.); vU=vec2((aQ.x+.02+uv.x*.96)/8.,(back*2.+up+uv.y)/4.); vS=(.62+.5*fract(aQ.z*13.7))*aQ.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 lit; varying vec2 vU; varying float vS; void main(){ vec4 c=texture2D(map,vU); if(c.a<.45) discard; gl_FragColor=vec4(c.rgb/max(c.a,.6)*vS*lit*.8,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; return M;
}

/* ---------- 看板（電光掲示）：雰囲気が変わると文も変わる ---------- */
const ADS = { joy: ['ゴーーール！！', 'おめでとう 10番！', 'ハグミ製菓', 'みんなで抱きしめよう'], desp: ['誰か止めてくれ！', '10番 暴走中', '試合が再開できません', '制止にご協力ください'], intro: ['ハグミ製菓', 'ハグミカップ 決勝', 'だきつきグミ', '笑顔で90分'] };
function adTex(k) {
  const c = canvas(2048, 64), g = c.getContext('2d'), col = { joy: ['#c1121f', '#fff', '#ffd23f', '#7a0b14'], desp: ['#101114', '#ff3b30', '#ffcf33', '#26282d'], intro: ['#0c3b8c', '#fff', '#f2f2f2', '#b5121f'] }[k];
  ADS[k].forEach((s, i) => { g.fillStyle = i % 2 ? col[2] : col[0]; g.fillRect(i * 512, 0, 512, 64); g.fillStyle = i % 2 ? col[3] : col[1]; g.font = '900 44px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, i * 512 + 256, 34, 490); });
  g.fillStyle = 'rgba(0,0,0,.20)'; for (let x = 0; x < 2048; x += 4) g.fillRect(x, 0, 1, 64); for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 2048, 1); return srgb(c);
}

export function buildWorld(r, scene) {
  const W = { t: 0 };
  /* 空と環境光 */
  const sky = (() => { const c = canvas(512, 256), g = c.getContext('2d'), I = g.createImageData(512, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const e = 1 - y / 128, a = x / 512 * TAU, X = Math.cos(a), Z = Math.sin(a), i = (y * 512 + x) * 4; let R, G, B; if (e > 0) { const k = e ** 0.55, k2 = 1 / (e + 0.16), cl = smooth(0.02, 0.55, noise(X * k2 * 1.5, Z * k2 * 1.5, 2) * 0.62 + noise(X * k2 * 4, Z * k2 * 4, 5) * 0.3 + noise(X * k2 * 10, Z * k2 * 10, 8) * 0.14) * smooth(0.02, 0.2, e) * 0.85; const w = Math.max(0, X * 0.8 - Z * 0.6) ** 2; R = mix(mix(214, 250, w), 62, k); G = mix(mix(214, 206, w), 112, k); B = mix(mix(214, 158, w), 176, k); R = mix(R, 246, cl); G = mix(G, 232, cl); B = mix(B, 220, cl); } else { R = 74; G = 78; B = 66; } I.data[i] = R; I.data[i + 1] = G; I.data[i + 2] = B; I.data[i + 3] = 255; } g.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t; })();
  scene.background = sky; const pm = new THREE.PMREMGenerator(r); W.env = scene.environment = pm.fromEquirectangular(sky).texture; pm.dispose(); scene.environmentIntensity = 0.55; scene.fog = new THREE.Fog(0xcfd0cc, 60, 190);
  const sun = W.sun = new THREE.DirectionalLight(0xffe2ba, 3.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const hemi = W.hemi = new THREE.HemisphereLight(0xc4d6ff, 0x5a6250, 0.75); scene.add(hemi); const rim = W.rim = new THREE.DirectionalLight(0xdbe7ff, 0.9); rim.position.set(-20, 25, -30); scene.add(rim, rim.target);
  /* ピッチ */
  const B = bladeTextures(), pt = srgb(pitchColor()), pg = new THREE.PlaneGeometry(64, 88).rotateX(-Math.PI / 2), pitch = new THREE.Mesh(pg, grass(new THREE.MeshStandardMaterial({ map: pt, roughness: 0.92 }), B)); pitch.position.set(24, 0, 36); pitch.receiveShadow = true; scene.add(pitch);
  const wt = canvas(4), wg = wt.getContext('2d'); wg.fillStyle = '#fff'; wg.fillRect(0, 0, 4, 4); const lm = grass(new THREE.MeshStandardMaterial({ map: srgb(wt), color: 0xe9ece4, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), B, 0.4), ln = new THREE.Mesh(lines(), lm); ln.position.y = 0.006; ln.receiveShadow = true; scene.add(ln);
  W.goal = goal(0); scene.add(W.goal, goal(1));
  for (const [x, z] of [[1.2, GOAL.z], [FW - 1.2, GOAL.z], [1.2, FH - GOAL.z], [FW - 1.2, FH - GOAL.z]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0xf5e663 })), f = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.28), new THREE.MeshStandardMaterial({ color: 0xd3202a, side: THREE.DoubleSide })); p.position.set(x, 0.75, z); f.position.set(0.2, 0.6, 0); p.add(f); p.castShadow = f.castShadow = true; scene.add(p); }
  /* 看板 */
  const ads = { intro: adTex('intro'), joy: adTex('joy'), desp: adTex('desp') }, am = new THREE.MeshBasicMaterial({ map: ads.intro, color: 0xe2e2e2 }), bm = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.7 }), E = 1.6;
  const board = (x, z, len, ry) => { const q = new THREE.PlaneGeometry(len, 0.85), u = q.attributes.uv, n = Math.max(1, Math.round(len / 27.2)); for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n); const m = new THREE.Mesh(q, am), b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.12), bm); m.position.set(x, 0.5, z); m.rotation.y = ry; b.position.set(0, -0.03, -0.075); b.castShadow = true; m.add(b); scene.add(m); };
  board(24, -E, FW + 2 * E, 0); board(24, FH + E, FW + 2 * E, Math.PI); board(-E, 36, FH + 2 * E, Math.PI / 2); board(FW + E, 36, FH + 2 * E, -Math.PI / 2);
  /* 観客席：下段（ゆるい段）＋上段＋屋根。カメラが席の上へ下がっても選手が隠れない低さにする */
  const seats = [], R = rng(12), con = new THREE.MeshStandardMaterial({ color: 0x8d9095, roughness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x3c4148, roughness: 0.9 }), red = new THREE.MeshStandardMaterial({ color: 0x8f1f28, roughness: 0.8 });
  const ring = (o0, y0, n, dr, dy, lit) => { // 外周を1周する段
    const pos = [], ix = [], loop = (o, y) => { const c = 4, L = []; for (const [cx, cz, a0] of [[FW + o - c, FH + o - c, 0], [-o + c, FH + o - c, 1], [-o + c, -o + c, 2], [FW + o - c, -o + c, 3]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i / 4) * Math.PI / 2; L.push([cx + Math.cos(a) * c, y, cz + Math.sin(a) * c]); } return L; }, strip = (A, B) => { const m = A.length; for (let i = 0; i < m; i++) { const j = (i + 1) % m, b = pos.length / 3; pos.push(...A[i], ...A[j], ...B[j], ...B[i]); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } };
    strip(loop(o0, 0), loop(o0, y0)); for (let i = 0; i < n; i++) { strip(loop(o0 + i * dr, y0 + i * dy), loop(o0 + (i + 1) * dr, y0 + i * dy)); strip(loop(o0 + (i + 1) * dr, y0 + i * dy), loop(o0 + (i + 1) * dr, y0 + (i + 1) * dy)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, con.clone()); m.material.side = THREE.DoubleSide; m.material.color.multiplyScalar(lit); scene.add(m);
    for (let i = 0; i < n; i++) { const o = o0 + (i + 0.5) * dr, y = y0 + i * dy, sides = [[-o + 4, -o, FW + 2 * o - 8, 1, 0, 0], [-o + 4, FH + o, FW + 2 * o - 8, 1, 0, Math.PI], [-o, -o + 4, FH + 2 * o - 8, 0, 1, Math.PI / 2], [FW + o, -o + 4, FH + 2 * o - 8, 0, 1, -Math.PI / 2]]; for (const [x, z, len, ux, uz, f] of sides) for (let d = 0.4; d < len; d += 0.66) { const sec = (d + 2) % 13; if (sec < 1.1 || R() > 0.93) continue; seats.push([x + ux * (d + R() * 0.1), y - 0.05, z + uz * (d + R() * 0.1), f, lit * (0.92 + 0.1 * R())]); } }
  };
  ring(5, 0.9, 13, 0.85, 0.42, 1); ring(17, 8.4, 12, 0.85, 0.62, 0.72);
  const box = (x, y, z, w, h, d, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); scene.add(q); return q; };
  for (const [o, y, h, m] of [[4.95, 0.45, 0.95, red], [16.9, 7.6, 1.7, dark], [27.4, 14, 13, dark]]) { box(24, y, -o, FW + 2 * o, h, 0.2, m); box(24, y, FH + o, FW + 2 * o, h, 0.2, m); box(-o, y, 36, 0.2, h, FH + 2 * o, m); box(FW + o, y, 36, 0.2, h, FH + 2 * o, m); }
  const roof = new THREE.MeshStandardMaterial({ color: 0x8b9197, roughness: 0.75, envMapIntensity: 0.35 }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.3) });
  for (const [x, z, w, d] of [[24, -21.5, 103, 13], [24, FH + 21.5, 103, 13], [-21.5, 36, 13, 102], [FW + 21.5, 36, 13, 102]]) box(x, 20.6, z, w, 0.5, d, roof);
  const lampG = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.5, 0.2), lamp, 176), M4 = new THREE.Matrix4(); let k = 0; for (let i = 0; i < 44; i++) { const a = i * 1.55 - 9.3; for (const p of [[a, -15.1], [a, FH + 15.1]]) lampG.setMatrixAt(k++, M4.makeTranslation(p[0], 20, p[1])); } for (let i = 0; i < 44; i++) { const a = i * 2.1 - 9; for (const x of [-15.1, FW + 15.1]) lampG.setMatrixAt(k++, M4.makeRotationY(Math.PI / 2).setPosition(x, 20, a)); } scene.add(lampG);
  W.crowd = crowd(r, W.env, seats); scene.add(W.crowd); W.seats = seats.length;
  /* 足元の接地の影 */
  const bc = canvas(64), bg = bc.getContext('2d'), G = bg.createRadialGradient(32, 32, 0, 32, 32, 32); G.addColorStop(0, 'rgba(0,0,0,.62)'); G.addColorStop(0.5, 'rgba(0,0,0,.28)'); G.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = G; bg.fillRect(0, 0, 64, 64);
  const blob = W.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: srgb(bc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 64); blob.frustumCulled = false; blob.renderOrder = 1; blob.position.y = 0.012; blob.count = 0; scene.add(blob);
  W.blobs = L => { blob.count = Math.min(64, L.length); for (let i = 0; i < blob.count; i++) blob.setMatrixAt(i, M4.makeTranslation(L[i][0], 0, L[i][1])); blob.instanceMatrix.needsUpdate = true; };
  /* 雰囲気：0=喜び（夕方の暖かい光） 1=必死（冷たく硬い光） */
  const c0 = new THREE.Color(0xffdfb2), c1 = new THREE.Color(0xe6edff), h0 = new THREE.Color(0xc9d6f5), h1 = new THREE.Color(0x8fa9d8), f0 = new THREE.Color(0xd6d0c4), f1 = new THREE.Color(0x98a5b8);
  W.mood = (m) => { sun.color.lerpColors(c0, c1, m); sun.intensity = mix(3.7, 3.2, m); hemi.color.lerpColors(h0, h1, m); scene.fog.color.lerpColors(f0, f1, m); scene.environmentIntensity = mix(0.6, 0.42, m); scene.backgroundIntensity = mix(1, 0.55, m); W.crowd.material.uniforms.joy.value = mix(0.95, 0.3, m); W.crowd.material.uniforms.lit.value.setRGB(mix(1.05, 0.7, m), mix(1, 0.75, m), mix(0.92, 0.85, m)); };
  W.ad = k => { am.map = ads[k]; }; W.ads = ads;
  W.focus = (x, z) => { sun.target.position.set(x, 0, z); sun.position.set(x + 21, 27, z - 15); };
  W.update = dt => { W.t += dt; W.crowd.material.uniforms.t.value = W.t; for (const q in ads) ads[q].offset.x = Math.floor(W.t * 60) / 60 * 0.018 % 1; };
  W.mood(0); W.focus(24, 20); return W;
}
