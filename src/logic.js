var GE = (function () {
  'use strict';
  var CFG = {
    W: 48, H: 72, M: 1,                      // フィールド(m)と外周の余白
    goal: { x0: 19.2, x1: 28.8, y1: 3.4 },   // ゴールの箱（入れない）
    start: { x: 24, y: 15 },
    speed: 8, accel: 26, turn: 11,           // 主人公
    ambush: { dist: 10, sec: 2, center: 0.5, mod: 2 }, // 先回り役（味方の半数とコーチ）。残りは必ず直接追う
    cutAng: 1.1, cutSlow: 0.74,              // 急な切り返しの減速
    clingSlow: [1, 0.8, 0.62, 0.45, 0.35],   // しがみつかれた重さごとの速さ
    hugRate: [0, 0.24, 0.85, 1.9, 2.6],      // 重さごとのゲージの増え方(/秒)
    hugDecay: 0.045,
    grip: [[0, 0.95], [15, 0.95], [60, 1.15], [120, 1.5]],  // 必死になるほど、しがみつきが固くなる（振り払いに要る量の倍率）
    grabGrace: 0.3, shedGrace: 0.55,
    yellow: 30, red: 60, crowd: 120, arrow: 16,  // arrow: この距離までの画面外の追手を矢印で知らせる
    shift: 15, shiftSpread: 1.4,             // 喜び→必死の転換。1人ずつ少しずれて顔が変わる
    // 三人称カメラ：主人公の後ろ・斜め上。遠さは近くの追手に合わせて変わる
    cam: { fov: 62, aspect: 9 / 16, dist: [6.2, 11.5], hgt: [4.0, 8.2], ahead: 2.4, lookY: 1.0,
           gain: 1.15, maxYaw: 1.7, back: 0.45, cling: 0.2, ease: 7, follow: 9, zoom: 2.2 },
    dive: { range: 3.6, tele: 0.34, time: 0.4, speed: 13, down: 1.25, cdMin: 4, cdMax: 7, max: 2 },
    mateTimes: [0, 0, 0, 6, 12, 24, 45],
    coachTime: 12, refTime: 60, lineTimes: [61, 63],
    // 60秒から止めに入る相手チーム。ゴール前でうなだれていた所から起き上がる（wake 秒は動かず、掴まない）
    foeTimes: [60, 60, 60], foeHome: [[23.6, 21.2], [18.5, 13], [31, 11]], foeWake: 1.4,
    keeperTime: 60, keeperHome: [24.8, 3.9], // 相手キーパーも同時に、ゴールの口から（wake は foeWake と同じ）
    fanFirst: 2, fanStep: 10, fanMax: 20,    // 観客：120秒ちょうどに2人、以降10秒ごとに1人（300秒で上限）
    ramp: [[0, 0.64], [4, 0.76], [20, 0.80], [32, 0.71], [60, 0.71], [120, 0.74], [180, 1.0]],
    kinds: {
      mate:  { sp: 1.00, turn: 4.2, reach: 1.0,  weight: 1, hold: 4.4, dive: true },
      coach: { sp: 0.86, turn: 3.6, reach: 1.45, weight: 1, hold: 6.0 },
      ref:   { sp: 0.97, turn: 4.8, reach: 1.1,  weight: 2, hold: 6.0 },
      line:  { sp: 0.95, turn: 4.4, reach: 1.15, weight: 1, hold: 4.5 },
      foe:   { sp: 0.90, turn: 3.6, reach: 1.0,  weight: 1, hold: 4.4 },
      keeper: { sp: 0.90, turn: 3.6, reach: 1.0, weight: 1, hold: 4.4 }, // foe と同じ
      fan:   { sp: 0.95, turn: 2.8, reach: 1.0,  weight: 1, hold: 4.5 }
    }
  };
  var DT = 1 / 60;

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerpTable(tb, t) {
    if (t <= tb[0][0]) return tb[0][1];
    for (var i = 1; i < tb.length; i++) if (t < tb[i][0]) { var a = tb[i - 1], b = tb[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); }
    return tb[tb.length - 1][1];
  }

  function create(seed) {
    var S = {
      t: 0, rnd: rng(seed), over: false, ev: [],
      p: { x: CFG.start.x, y: CFG.start.y, h: Math.PI / 2, sp: 0, vx: 0, vy: 0, moved: false, hug: 0, grace: 0, shake: 0, sheds: 0, dodges: 0 },
      ch: [], id: 0, nMate: 0, nCoach: 0, nRef: 0, nLine: 0, nFoe: 0, nKeeper: 0, nFan: 0, mile: 0, shifted: false
    };
    spawnDue(S);
    return S;
  }

  function add(S, kind, x, y, o) {
    var r = S.rnd;
    var c = { id: S.id++, kind: kind, x: x, y: y, h: Math.atan2(S.p.y - y, S.p.x - x), sp: 0, vx: 0, vy: 0,
      st: 'run', t: 0, cd: 1.5 + r() * 2.5, k: 0.94 + r() * 0.12, lead: r(), side: r() < 0.5 ? -1 : 1, wob: r() * 6.28, look: r(), slot: 0, hold: 0, hit: false, desp: false, flip: 0 };
    if (o) for (var q in o) c[q] = o[q];
    c.flip = CFG.shift + (c.id % 5) * CFG.shiftSpread / 4; c.desp = feels(c, S.t); S.ch.push(c); return c;
  }
  // 必死（止めに来ている）か。審判団と相手選手は最初から止める側、観客はずっとお祭り気分
  function feels(c, t) { return c.kind === 'ref' || c.kind === 'line' || c.kind === 'foe' || c.kind === 'keeper' || (c.kind !== 'fan' && t >= c.flip); }
  // 見えない所（主人公から遠い外周）から入ってくる
  function farEdge(S) {
    var best = null, bd = -1;
    for (var i = 0; i < 6; i++) {
      var u = S.rnd(), e = Math.floor(S.rnd() * 4), x, y;
      if (e === 0) { x = 2; y = 6 + u * 62; } else if (e === 1) { x = CFG.W - 2; y = 6 + u * 62; } else if (e === 2) { x = 3 + u * 42; y = CFG.H - 2; } else { x = u < 0.5 ? 3 + u * 26 : 32 + u * 13; y = 2; }
      var dx = Math.abs(x - S.p.x) / 13, dy = Math.abs(y - S.p.y) / 27, d = Math.max(dx, dy);
      if (d >= 1.02 && d < 1.7) return { x: x, y: y };
      if (d > bd) { bd = d; best = { x: x, y: y }; }
    }
    return best;
  }
  // その時刻までに乱入しているべき観客の人数。1e-6 は shown() と同じ端数よけ（表示が120.0になったコマで入る）
  function fansDue(t) { t += 1e-6; return t < CFG.crowd ? 0 : Math.min(CFG.fanMax, CFG.fanFirst + Math.floor((t - CFG.crowd) / CFG.fanStep)); }
  var OPEN = [[14, 27], [24, 34], [34, 26]];
  function spawnDue(S) {
    var p, c;
    while (S.nMate < CFG.mateTimes.length && CFG.mateTimes[S.nMate] <= S.t) {
      if (S.nMate < 3) p = { x: OPEN[S.nMate][0], y: OPEN[S.nMate][1] }; else p = farEdge(S);
      add(S, 'mate', p.x, p.y, { amb: S.nMate % CFG.ambush.mod !== 0 }); S.nMate++;
    }
    if (!S.nCoach && S.t >= CFG.coachTime) { S.nCoach = 1; add(S, 'coach', S.p.x > CFG.W / 2 ? 2 : CFG.W - 2, 36, { amb: true }); S.ev.push({ type: 'coach' }); }
    if (!S.nRef && S.t >= CFG.refTime) { S.nRef = 1; p = farEdge(S); add(S, 'ref', p.x, p.y, { lead: 1 }); S.ev.push({ type: 'ref' }); }
    while (S.nLine < 2 && S.t >= CFG.lineTimes[S.nLine]) { add(S, 'line', S.nLine ? CFG.W - 1.5 : 1.5, clamp(S.p.y + (S.p.y > 36 ? -20 : 20), 4, 68), { side: S.nLine ? 1 : -1 }); S.nLine++; }
    while (S.nFoe < CFG.foeTimes.length && S.t >= CFG.foeTimes[S.nFoe]) {
      p = CFG.foeHome[S.nFoe]; add(S, 'foe', p[0], p[1], { st: 'wake', t: CFG.foeWake });
      if (!S.nFoe++) S.ev.push({ type: 'foe' });
    }
    if (!S.nKeeper && S.t >= CFG.keeperTime) { S.nKeeper = 1; p = CFG.keeperHome; add(S, 'keeper', p[0], p[1], { st: 'wake', t: CFG.foeWake }); }
    for (var due = fansDue(S.t); S.nFan < due; S.nFan++) {
      var left = S.rnd() < 0.5, u = S.rnd();
      if (S.rnd() < 0.7) p = { x: left ? 0.2 : CFG.W - 0.2, y: clamp(S.p.y + (u - 0.5) * 44, 5, 70) };
      else p = { x: 4 + u * 40, y: S.p.y < 36 ? CFG.H - 0.2 : 0.2 };
      if (p.y < 1 && p.x > 17 && p.x < 31) p.x = left ? 15 : 33;
      c = add(S, 'fan', p.x, p.y, { st: 'enter', t: 0.6, k: 0.8 + S.rnd() * 0.35 });
      c.canDive = S.rnd() < 0.25;
    }
  }

  function bounds(o, r) {
    o.x = clamp(o.x, r, CFG.W - r); o.y = clamp(o.y, r, CFG.H - r);
    var g = CFG.goal, q = 0.5;
    if (o.x > g.x0 - q && o.x < g.x1 + q && o.y < g.y1 + q) {
      var a = o.x - (g.x0 - q), b = (g.x1 + q) - o.x, c = (g.y1 + q) - o.y, m = Math.min(a, b, c);
      if (m === c) o.y = g.y1 + q; else if (m === a) o.x = g.x0 - q; else o.x = g.x1 + q;
    }
  }
  function weight(S) { var w = 0; for (var i = 0; i < S.ch.length; i++) if (S.ch[i].st === 'cling') w += CFG.kinds[S.ch[i].kind].weight; return w; }

  // want: 走りたい向き(rad) または null（直前の向きのまま）
  function step(S, want) {
    if (S.over) return;
    var dt = DT, p = S.p, i, j, c, K, d, dx, dy, a;
    S.t += dt;
    spawnDue(S);
    if (!S.shifted && S.t >= CFG.shift) { S.shifted = true; S.ev.push({ type: 'shift' }); }
    if (S.mile < 1 && S.t >= CFG.yellow) { S.mile = 1; S.ev.push({ type: 'yellow' }); }
    if (S.mile < 2 && S.t >= CFG.red) { S.mile = 2; S.ev.push({ type: 'red' }); }
    if (S.mile < 3 && S.t >= CFG.crowd) { S.mile = 3; S.ev.push({ type: 'crowd' }); }

    // --- 主人公
    var w = weight(S), wi = Math.min(w, 4), dh = 0, cut = 1;
    if (want !== null && want !== undefined) {
      if (!p.moved) { p.moved = true; p.h = want; }
      a = wrap(want - p.h); if (Math.abs(a) > CFG.cutAng) cut = CFG.cutSlow;
      dh = clamp(a, -CFG.turn * dt, CFG.turn * dt); p.h = wrap(p.h + dh);
    }
    var top = p.moved ? CFG.speed * CFG.clingSlow[wi] * cut : 0;
    p.sp += clamp(top - p.sp, -CFG.accel * dt, CFG.accel * dt);
    var ox = p.x, oy = p.y;
    p.x += Math.cos(p.h) * p.sp * dt; p.y += Math.sin(p.h) * p.sp * dt;
    bounds(p, CFG.M);
    p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
    p.grace = Math.max(0, p.grace - dt);

    // --- 振り払い：向きを変えた量だけ、先にしがみついた人から剥がれる
    if (w > 0) {
      var first = null;
      for (i = 0; i < S.ch.length; i++) if (S.ch[i].st === 'cling' && (!first || S.ch[i].t > first.t)) first = S.ch[i];
      first.hold -= Math.abs(dh);
      p.shake = 1 - clamp(first.hold / (first.hold0 || CFG.kinds[first.kind].hold), 0, 1);
      if (first.hold <= 0) {
        first.st = 'down'; first.t = 1.7; first.h = wrap(p.h + Math.PI + (S.rnd() - 0.5) * 1.6); first.sp = 11; first.cd = 2 + S.rnd() * 3; first.hit = true;
        p.grace = CFG.shedGrace; p.shake = 0; p.sheds++;
        S.ev.push({ type: 'shed', kind: first.kind, x: first.x, y: first.y });
      }
    } else p.shake = 0;

    // --- 追手
    var ramp = lerpTable(CFG.ramp, S.t) * CFG.speed, diving = 0;
    for (i = 0; i < S.ch.length; i++) if (S.ch[i].st === 'tele' || S.ch[i].st === 'dive') diving++;
    for (i = 0; i < S.ch.length; i++) {
      c = S.ch[i]; K = CFG.kinds[c.kind];
      dx = p.x - c.x; dy = p.y - c.y; d = Math.hypot(dx, dy) || 1e-6;
      ox = c.x; oy = c.y; if (!c.desp && feels(c, S.t)) c.desp = true;
      if (c.st === 'cling') {
        c.t += dt;
        a = p.h + Math.PI + c.slot; c.x = p.x + Math.cos(a) * 0.62; c.y = p.y + Math.sin(a) * 0.5; c.h = wrap(a + Math.PI);
        c.vx = p.vx; c.vy = p.vy; continue;
      }
      if (c.st === 'down') { c.t -= dt; c.sp *= Math.pow(0.02, dt); if (c.t <= 0) { c.st = 'run'; c.sp = 0; c.h = Math.atan2(dy, dx); } }
      else if (c.st === 'enter') { c.t -= dt; c.sp = 3; c.h = Math.atan2(clamp(c.y, 6, 66) - c.y, (c.x < 24 ? 1 : -1) * (c.y < 1 || c.y > 71 ? 0 : 1)); if (c.t <= 0) c.st = 'run'; }
      else if (c.st === 'wake') { c.t -= dt; c.sp = 0; c.h = wrap(c.h + clamp(wrap(Math.atan2(dy, dx) - c.h), -K.turn * dt, K.turn * dt)); if (c.t <= 0) c.st = 'run'; }
      else if (c.st === 'dive') {
        c.t -= dt; c.sp = CFG.dive.speed;
        if (c.t <= 0) { c.st = 'down'; c.t = CFG.dive.down; c.hit = false; c.cd = CFG.dive.cdMin + S.rnd() * (CFG.dive.cdMax - CFG.dive.cdMin); if (d < 4) { p.dodges++; S.ev.push({ type: 'dodge', x: c.x, y: c.y }); } }
      } else {
        // 遠い間は回り込み、近づいたら先読みして詰める
        var lead = clamp(d / CFG.speed, 0, 1.3) * (0.25 + 0.65 * c.lead), tx = p.x + p.vx * lead, ty = p.y + p.vy * lead;
        if (c.amb && d > CFG.ambush.dist) { // 外周を回るだけの相手には先回りする
          lead = clamp(d / CFG.speed * 1.6, 0, CFG.ambush.sec); var ce = CFG.ambush.center * clamp(Math.hypot(p.vx, p.vy) / 4 - 1, 0, 1) * clamp((d - CFG.ambush.dist) / 8, 0, 1);
          tx = clamp(p.x + p.vx * lead, 3, CFG.W - 3) * (1 - ce) + CFG.W / 2 * ce; ty = clamp(p.y + p.vy * lead, 3, CFG.H - 3) * (1 - ce) + CFG.H / 2 * ce;
        }
        if (c.kind === 'fan') { tx = p.x + p.vx * 0.15; ty = p.y + p.vy * 0.15; }
        else if (d > 5) {
          var off = (c.kind === 'line' ? 6 : 3.2) * Math.min(1, (d - 5) / 6) * c.side;
          tx += -dy / d * off; ty += dx / d * off;
        }
        a = wrap(Math.atan2(ty - c.y, tx - c.x) - c.h);
        c.h = wrap(c.h + clamp(a, -K.turn * dt, K.turn * dt));
        top = ramp * K.sp * c.k * (Math.abs(a) > 1.2 ? 0.6 : 1);
        if (c.st === 'tele') {
          top *= 0.55; c.t -= dt;
          if (c.t <= 0) { var l2 = d / CFG.dive.speed; c.st = 'dive'; c.t = CFG.dive.time; c.h = Math.atan2(p.y + p.vy * l2 * 0.8 - c.y, p.x + p.vx * l2 * 0.8 - c.x); S.ev.push({ type: 'dive', kind: c.kind }); }
        } else {
          c.cd -= dt;
          if ((K.dive || c.canDive) && c.cd <= 0 && d < CFG.dive.range && d > 1.6 && Math.abs(a) < 0.9 && diving < CFG.dive.max) { c.st = 'tele'; c.t = CFG.dive.tele; diving++; S.ev.push({ type: 'tele', id: c.id }); }
        }
        c.sp += clamp(top - c.sp, -20 * dt, 14 * dt);
      }
      c.x += Math.cos(c.h) * c.sp * dt; c.y += Math.sin(c.h) * c.sp * dt;
      if (c.st !== 'enter') bounds(c, 0.8);
      c.vx = (c.x - ox) / dt; c.vy = (c.y - oy) / dt;
    }
    // 重なりすぎないように離す
    for (i = 0; i < S.ch.length; i++) for (j = i + 1; j < S.ch.length; j++) {
      var A = S.ch[i], B = S.ch[j]; if (A.st !== 'run' || B.st !== 'run') continue;
      dx = B.x - A.x; dy = B.y - A.y; d = Math.hypot(dx, dy);
      if (d < 1.5 && d > 1e-6) { a = (1.5 - d) * 0.12 / d; A.x -= dx * a; A.y -= dy * a; B.x += dx * a; B.y += dy * a; }
    }
    // --- 抱きつき
    if (p.grace <= 0) for (i = 0; i < S.ch.length; i++) {
      c = S.ch[i]; if (c.st !== 'run' && c.st !== 'dive' && c.st !== 'tele') continue;
      if (Math.hypot(p.x - c.x, p.y - c.y) < CFG.kinds[c.kind].reach) {
        var n = 0; for (j = 0; j < S.ch.length; j++) if (S.ch[j].st === 'cling') n++;
        c.st = 'cling'; c.t = 0; c.hold = c.hold0 = CFG.kinds[c.kind].hold * lerpTable(CFG.grip, S.t); c.slot = [0, 1.25, -1.25, 2.5, -2.5][n % 5];
        p.grace = CFG.grabGrace; S.ev.push({ type: 'grab', kind: c.kind, x: c.x, y: c.y }); break;
      }
    }
    // --- ハグゲージ（満タンだけが終了条件）
    w = Math.min(weight(S), 4);
    p.hug = w ? p.hug + CFG.hugRate[w] * dt : Math.max(0, p.hug - CFG.hugDecay * dt);
    if (p.hug >= 1) {
      p.hug = 1; S.over = true; S.by = [];
      for (i = 0; i < S.ch.length; i++) if (S.ch[i].st === 'cling') S.by.push(S.ch[i]);
      S.by.sort(function (x, y) { return y.t - x.t; }); S.by = S.by.map(function (x) { return x.kind; });
      S.ev.push({ type: 'caught' });
    }
  }


  /* ---------- カメラとスティック ----------
     カメラの向き yaw は、主人公が走る向きを遅れて追う。スティックは「いま見えている画面」が基準：
     上＝画面の奥、右＝画面の右。走る向き = yaw + スティックの角度（上が0、時計回り）。            */
  function camCreate(S) { return { x: S.p.x, y: S.p.y, yaw: S.p.h, yv: 0, z: 0.25, dist: 0, hgt: 0, pitch: 0 }; }
  function camPlace(C) { var K = CFG.cam; C.dist = K.dist[0] + (K.dist[1] - K.dist[0]) * C.z; C.hgt = K.hgt[0] + (K.hgt[1] - K.hgt[0]) * C.z; C.pitch = Math.atan2(C.hgt - K.lookY, C.dist + K.ahead); return C; }
  function camStep(C, S, dt) {
    var K = CFG.cam, p = S.p, a = wrap(p.h - C.yaw), m = Math.abs(a);
    // 真後ろへ走る間はゆっくり、しがみつかれて振っている間はほぼ止める（画面が振り回されない）
    var g = m > 2.1 ? 1 - (1 - K.back) * clamp((m - 2.1) / 0.7, 0, 1) : 1, go = p.moved ? 1 : 0;
    var v = clamp(a * K.gain, -K.maxYaw, K.maxYaw) * g * go * (weight(S) ? K.cling : 1);
    C.yv += (v - C.yv) * (1 - Math.exp(-K.ease * dt)); C.yaw = wrap(C.yaw + C.yv * dt);
    var f = 1 - Math.exp(-K.follow * dt); C.x += (p.x - C.x) * f; C.y += (p.y - C.y) * f;
    // 近い2人が画面に入る所まで引く
    var near = S.ch.filter(function (c) { return c.st !== 'down'; }).map(function (c) { return { c: c, d: Math.hypot(c.x - p.x, c.y - p.y) }; }).sort(function (x, y) { return x.d - y.d; }).slice(0, 2), z = 0;
    near.forEach(function (n) {
      if (n.d > 11) return; var dx = n.c.x - p.x, dy = n.c.y - p.y, fw = dx * Math.cos(C.yaw) + dy * Math.sin(C.yaw), lat = Math.abs(-dx * Math.sin(C.yaw) + dy * Math.cos(C.yaw));
      z = Math.max(z, clamp((-fw - 2.2) / 3.6, 0, 1), clamp((lat - 2.6 - Math.max(0, fw) * 0.33) / 2.6, 0, 1));
    });
    C.z += (z - C.z) * (1 - Math.exp(-K.zoom * dt)); return camPlace(C);
  }
  // 画面上の位置（-1〜1、上が+）。front=false はカメラの後ろ。表示側の three.js カメラと同じ式
  function project(C, x, y, h) {
    var K = CFG.cam, dx = x - C.x, dy = y - C.y, f = dx * Math.cos(C.yaw) + dy * Math.sin(C.yaw) + C.dist, r = -dx * Math.sin(C.yaw) + dy * Math.cos(C.yaw), u = h - C.hgt;
    var cp = Math.cos(C.pitch), sp = Math.sin(C.pitch), dep = f * cp - u * sp, up = f * sp + u * cp, t = Math.tan(K.fov * Math.PI / 360);
    return { x: r / (Math.max(dep, 0.1) * t * K.aspect), y: up / (Math.max(dep, 0.1) * t), dep: dep, front: dep > 0.3 };
  }
  function visible(C, c, m) { var q = project(C, c.x, c.y, 1.1); m = m || 1; return q.front && Math.abs(q.x) < m && Math.abs(q.y) < m; }
  function stickToWorld(C, a) { return a === null || a === undefined ? null : wrap(C.yaw + a); }
  // 1コマ：入力の解釈 → ルール → カメラ。画面もテストのボットもこれを通す
  function tick(S, C, stick) { step(S, stickToWorld(C, stick)); camStep(C, S, DT); }

  // 捕獲後の「もみくちゃ」。結果には影響しない
  function pile(S, dt) {
    var p = S.p, n = 0;
    S.ch.forEach(function (c) {
      if (c.st === 'cling') return;
      n++; var R = 1.5 + Math.floor(n / 7) * 1.1, dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1;
      c.st = 'run'; c.h = Math.atan2(dy, dx); c.sp = d > R ? 9 : 0;
      if (d > R) { c.x += dx / d * c.sp * dt; c.y += dy / d * c.sp * dt; }
      var an = n * 0.9; if (d < R + 1) { c.x += (p.x + Math.cos(an) * R - c.x) * 4 * dt; c.y += (p.y + Math.sin(an) * R * 0.8 - c.y) * 4 * dt; }
    });
  }

  function shown(t) { return Math.floor(t * 10 + 1e-6) / 10; }           // 表示も判定もこの値
  function card(t) { t = shown(t); return t >= CFG.red ? 'red' : t >= CFG.yellow ? 'yellow' : 'none'; }
  function ban(t) { t = shown(t); return t >= 90 ? Math.floor(t / 30) - 2 : 0; }   // 結果画面だけに出す出場停止の試合数

  function tender(t) { return shown(t) < CFG.shift; }                    // 捕獲シーンにハートを舞わせるか（15秒からは星）

  var NAMES = { mate: '味方の選手', coach: 'コーチ', ref: '主審', line: '線審', foe: '相手チームの選手', keeper: '相手チームのキーパー', fan: '観客' };

  /* ---------- 実況（プレイ中）：お祝い → ざわつき → 「誰か止めてくれ」 ---------- */
  var LIVE = [
    { to: 6, mood: 'joy', s: ['決めたーっ！ 歓喜のランニング！', '仲間たちが祝福に駆け寄ります！', 'さあ、熱い抱擁の時間です！'] },
    { to: 11, mood: 'joy', s: ['よほど嬉しいのでしょう、まだ走ります！', 'みんな笑顔！ 最高のお祝いです！', '仲間の両手が、大きく開いています！'] },
    { to: 15, mood: 'joy', s: ['…おや？ まだ誰も抱きつけていません', 'そろそろ止まっても、いいのでは…？'] },
    { to: 22, mood: 'desp', s: ['もうお祝いではない！ 誰か止めてくれ！', '味方の目が本気だ！ 止めにきている！'] },
    { to: 30, mood: 'desp', s: ['これは暴走です！ 誰か止めてくれ！', 'チームメイト、必死の制止！', '笑っている選手が、もう一人もいません！'] },
    { to: 60, mood: 'desp', s: ['警告が出ても止まらない！', '味方がタックルに行った！ 味方に！', '試合再開のめどが立ちません！'] },
    { to: 120, mood: 'desp', s: ['相手チームまで止めに来た！', '審判団も全力疾走！ 止まりません！', '敵も味方も、目的はひとつ！', '退場なのに退場しない！', '誰でもいい、あの10番を止めて！'] },
    { to: 1e9, mood: 'desp', s: ['観客まで乱入！ もう収拾がつかない！', 'スタジアム全員で追いかけています！', '警備員さんも走ってください！'] }
  ];
  function live(t, n) { for (var i = 0; i < LIVE.length; i++) if (t < LIVE[i].to) return { mood: LIVE[i].mood, s: LIVE[i].s[n % LIVE[i].s.length], band: i }; }

  return { CFG: CFG, camCreate: camCreate, camPlace: camPlace, camStep: camStep, project: project, visible: visible, stickToWorld: stickToWorld, tick: tick, feels: feels, live: live, LIVE: LIVE,  DT: DT, rng: rng, wrap: wrap, clamp: clamp, create: create, step: step, pile: pile, weight: weight, shown: shown, card: card, ban: ban, tender: tender, NAMES: NAMES };
})();
if (typeof module !== 'undefined') module.exports = GE;
