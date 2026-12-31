// 人間寄りボット：遅れた情報だけを見て、一定間隔でしか判断せず、向きを間違え、ときどき見落とす。
// 三人称カメラ版：カメラに映っている追手だけが正確に見える。画面外は「矢印」の分だけ、ぼんやり分かる。
// 出力はスティックの角度（画面の上=0、時計回り）。カメラが回ると、反応遅延の分だけ向きが流れる。
(function (root) {
  const LEVELS = {
    beginner: { delay: 0.36, every: 0.34, err: 0.50, lapse: 0.22, look: 1.0, wig: 0.24, react: 0.50 },
    average:  { delay: 0.27, every: 0.25, err: 0.32, lapse: 0.12, look: 1.5, wig: 0.19, react: 0.36 },
    skilled:  { delay: 0.20, every: 0.17, err: 0.18, lapse: 0.05, look: 2.2, wig: 0.15, react: 0.26 },
  };
  function make(GE, level, seed) {
    const L = typeof level === 'string' ? LEVELS[level] : level, r = GE.rng(seed ^ 0x5bd1e995);
    const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
    const hist = []; let next = L.react, want = null, base = Math.PI / 2, stick = 0, sign = 1, nextWig = 0;
    return function (S, C) {
      const t = S.t;
      hist.push({ t, px: S.p.x, py: S.p.y, yaw: C.yaw, w: GE.weight(S), ch: S.ch.map(c => ({ x: c.x, y: c.y, vx: c.vx, vy: c.vy, st: c.st, vis: GE.visible(C, c, 1.05) })) });
      while (hist.length > 2 && hist[1].t <= t - L.delay) hist.shift();
      const O = hist[0];
      if (t < L.react) return null;
      if (t >= next) {
        next = t + L.every * (0.75 + r() * 0.5);
        if (r() > L.lapse) base = choose(O);
      }
      stick = GE.wrap(base - O.yaw); // 行きたい先を画面で見ながら指を直し続ける（ただし反応遅延の分だけ古い画面）
      if (O.w > 0) { // 振り払い：左右に振る
        if (t >= nextWig) { sign = -sign; nextWig = t + L.wig * (0.8 + r() * 0.5); want = stick + sign * (1.25 + gauss() * L.err); }
        return want;
      }
      return (want = stick);
    };
    function choose(O) {
      const C = GE.CFG, V = C.speed; let bv = -1e9, bh = base;
      const seen = [];
      for (const c of O.ch) {
        if (c.st === 'down' || c.st === 'cling') continue; const d = Math.hypot(c.x - O.px, c.y - O.py);
        if (c.vis && d < 30) seen.push(c);
        else if (d < GE.CFG.arrow) { const e = 0.12 * d + 0.6; seen.push({ x: c.x + gauss() * e, y: c.y + gauss() * e, vx: (O.px - c.x) / d * 4, vy: (O.py - c.y) / d * 4 }); }
      }
      for (let i = 0; i < 16; i++) {
        const h = i * Math.PI / 8; let v = 0;
        for (const T of [0.25, 0.5, 1.0, 1.5, 2.2]) {
          if (T > L.look + 1e-6) break;
          const rx = O.px + Math.cos(h) * V * T, ry = O.py + Math.sin(h) * V * T, x = Math.min(C.W - 1, Math.max(1, rx)), y = Math.min(C.H - 1, Math.max(1, ry));
          v -= Math.hypot(rx - x, ry - y) * 0.6;
          if (x > 18 && x < 30 && y < 5) v -= 4;
          // 追手も寄ってくる前提で「その場所に先に着けるか」を見る
          for (const c of seen) { const m = Math.hypot(c.x - x, c.y - y) - Math.min(8, Math.hypot(c.vx, c.vy)) * T * 0.75; v -= 4 / (1 + Math.exp((m - 1.2) * 1.3)); }
          v -= (Math.max(0, 8 - x) + Math.max(0, x - 40) + Math.max(0, 10 - y) + Math.max(0, y - 62)) * 0.08;
        }
        v -= Math.abs(GE.wrap(h - base)) * 0.25;
        if (v > bv) { bv = v; bh = h; }
      }
      return GE.wrap(bh + gauss() * L.err);
    }
  }
  // 0.3秒遅れて気づき、±80度を0.18秒ごとに振る（人間の親指なみ）
  const shaky = (GE, f) => { let since = -1; return (S, C) => { if (!GE.weight(S)) { since = -1; return f(S, C); } if (since < 0) since = S.t; return S.t - since < 0.3 ? f(S, C) : f(S, C) + (Math.floor(S.t / 0.18) % 2 ? 1.4 : -1.4); }; };
  const dumb = {
    still: () => () => null,
    up: () => () => 0,                                   // 画面の奥へ直進
    oneway: (GE, s) => { const h = GE.rng(s)() * 6.28; return (S, C) => h - C.yaw; },
    holdRight: () => () => 1.57, holdHalf: () => () => 0.7, holdBack: () => () => 3.0,  // 倒しっぱなし（円を描く）
    spin: () => S => S.t * 10,
    wiggle: () => S => (Math.floor(S.t / 0.17) % 2 ? 1.4 : -1.4),
    lap: () => { let k = 0; const P = [[42, 10], [42, 64], [6, 64], [6, 10]]; return (S, C) => { const q = P[k % 4]; if (Math.hypot(S.p.x - q[0], S.p.y - q[1]) < 3) k++; return Math.atan2(P[k % 4][1] - S.p.y, P[k % 4][0] - S.p.x) - C.yaw; }; },
    lapShake: (GE) => shaky(GE, dumb.lap()),
    circleShake: (GE) => shaky(GE, () => 0.7),
    mash: (GE, s) => { const r = GE.rng(s); let n = 0, h = 0; return S => { if (S.t > n) { n = S.t + 0.15; h = r() * 6.28; } return h; }; },
  };
  const api = { LEVELS, make, dumb };
  if (typeof module !== 'undefined') module.exports = api; else root.BOT = api;
})(typeof window !== 'undefined' ? window : globalThis);
