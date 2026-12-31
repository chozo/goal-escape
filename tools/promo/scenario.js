// 告知動画の台本。つかみ（全員に追われる）→ 題名 → ゴール → お祝いから逃走 → 味方がキレる → 審判・敵・観客まで増える → 確保 → エンドカード。
// 使える操作は record.mjs の createDirector。
import fs from 'node:fs';
import { makeBgm, saveCues } from './make-bgm.mjs';

const src = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');

export const config = {
  slug: 'goal-escape',
  url: 'https://game.chozo.net/goal-escape/',
  game: { width: 450, height: 800 },
  serveDir: 'dist',
  gamePath: '/goal-escape/',
  gameQuery: 'debug', // window.__game を使う
  music: { file: 'tools/promo/bgm.wav', volume: 0.45 }, // ゲーム内の BGM（make-bgm.mjs で書き出す）
};

export default async function scenario(p) {
  const cues = [], music = (lv, desp, on = true) => cues.push({ t: p.time, on, lv, desp });
  const cap = (text, o = {}) => p.caption(text, { y: .235, size: 48, dur: 1.5, ...o });
  const low = (text, o = {}) => p.caption(text, { y: .355, size: 48, dur: 1.25, ...o }); // ゲームの速報の下

  // 撮影用の準備。逃げ方は tests/bot.js の人間寄りボットに任せる（ドラッグと同じ関数で動かす）。
  // 後半の場面を見せるため、ハグゲージに上限をかけて捕まらないようにする（tests/play.js と同じ）。
  for (let i = 0; !(await p.state()).ready; i++) { if (i > 300) throw new Error('ゲームの準備が終わらない'); await new Promise(r => setTimeout(r, 100)); }
  await p.seed(1);
  await p.eval((bot, w) => {
    const st = w.document.createElement('style'); st.textContent = '#mute{display:none!important}.front #hud{visibility:hidden}'; w.document.head.append(st);
    w.eval(bot);
    const G = w.__game, GE = w.GE, step = G.step, app = w.document.getElementById('app'); let S0 = null, b = null, seed = 1, hd = null; const Z = w.innerWidth / 360;
    const pilot = () => {
      const S = G.raw(), C = G.cam(); if (S !== S0) { S0 = S; b = w.BOT.make(GE, 'skilled', seed); G.touchUp(); }
      const a = G.steer === undefined ? b(S, C) : G.steer; if (a !== null) { G.touchUp(); G.touchDown(180 * Z, 500 * Z); G.touchMove((180 + Math.sin(a) * 40) * Z, (500 - Math.cos(a) * 40) * Z); }
      if (G.safe) S.p.hug = Math.min(S.p.hug, .4);
    };
    G.safe = true; G.auto = true;
    // 主人公の正面へ回したカメラ（つかみと終盤のスロー用）
    const front = dt => {
      const { cam, scene, R } = G.three(), q = G.raw().p; hd = hd === null ? q.h : hd + GE.wrap(q.h - hd) * (1 - Math.exp(-5 * dt));
      const c = Math.cos(hd), s = Math.sin(hd); cam.fov = 58; cam.position.set(q.x + c * 3.6 - s * .5, 1.15, q.y + s * 3.6 + c * .5); cam.lookAt(q.x - c * 2, 1.25, q.y - s * 2);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld(); R.setScissorTest(false); R.setViewport(0, 0, app.clientWidth, app.clientHeight); R.clear(); R.render(scene, cam);
    };
    G.step = dt => { if (G.auto && G.raw().t !== undefined && G.state().phase === 'play') pilot(); step(dt); app.classList.toggle('front', !!G.front); if (G.front) front(dt); else hd = null; };
    // 本編の t 秒まで、描かずに進める
    G.scene = (t, sd) => {
      seed = sd; G.front = false; G.steer = undefined; G.safe = true; G.auto = true;
      const rnd = w.Math.random; w.Math.random = () => sd / 4294967296; G.start(); w.Math.random = rnd; // 試合の種を sd に固定する
      G.update(.3); G.touchDown(9, 9); G.touchUp();
      for (let i = 0; i < 20000 && G.raw().t < t && !G.raw().over; i++) { pilot(); G.update(1 / 60); }
      G.audio.drain(); G.drainEvents(); const s = G.state(); return { t: s.t, over: s.over, n: s.chasers.length };
    };
    G.set = o => Object.assign(G, o);
  }, src('tests/bot.js'));
  const scene = async (t, seed) => { await p.seed(seed); const s = await p.call('scene', t, seed); if (s.over) throw new Error(`${t}秒の前に捕まった`); };

  // つかみ：正面から。10番の後ろに、味方も敵も審判も観客も
  music(0, false);
  await scene(133.45, 21); await p.call('set', { front: true });
  p.speed(.42, { badge: false });
  p.caption('ゴール決めたら…', { y: .13, dur: 1.2, size: 46 });
  await p.wait(1.25);
  p.caption('全員、追ってきた。', { y: .13, dur: 1.5, size: 42, color: '#ffe04a' }); p.shake(10, .4); p.zoom(1.12, 1.4, { x: .5, y: .5 });
  await p.wait(1.55);
  p.speed(1); p.zoom(1, .01);

  p.title({ title: 'ゴール決めたら、\n逃げまくれ！', sub: '祝福おことわり！', dur: 2.2 });
  await p.wait(2.05);

  // ゴール
  await p.seed(5); await p.call('set', { front: false, auto: false }); await p.call('start'); await p.skip(1.25); p.flash({ dur: .2, strength: .7 });
  await p.wait(1.75); // シュート → ゴール（文字はゲームのもの）
  await p.skip(.9);
  await p.wait(.9);
  await p.skip(.45);
  await p.wait(1.05); // 決めたぞー！

  // お祝いから逃げる → ハグ → 振り払う
  await scene(3, 245);
  p.flash({ dur: .2, strength: .6 });
  cap('ハグから逃げろ！', { dur: 1.45 });
  let shed = false;
  p.on('grab', () => { p.off('grab'); p.fx('むぎゅっ', { x: .5, y: .36, size: 74, color: '#ff8fc0', dur: .7 }); p.speed(.6, { badge: false }); });
  p.on('shed', () => { p.off('shed'); shed = true; p.speed(1); p.fx('スポーン！', { x: .5, y: .36, size: 78, dur: .9 }); p.shake(10, .3); });
  await p.until(() => shed, { max: 5 });
  await p.wait(.95);
  p.off('grab'); p.off('shed');

  // 味方がキレる
  await scene(14.6, 22);
  await p.wait(.4); music(0, true);
  await p.wait(1.0);
  low('みんなキレた。', { size: 52, color: '#ff6a5c' }); p.shake(14, .5);
  await p.wait(1.5);

  // どんどん増える
  await scene(30.1, 22); music(1, true); p.flash({ dur: .15, strength: .6 });
  low('喜びすぎ注意');
  await p.wait(1.4);
  await scene(60.1, 13); music(2, true); p.flash({ dur: .15, strength: .6 });
  low('まだ逃げる');
  await p.wait(1.3);
  await scene(63, 13); p.flash({ dur: .15, strength: .6 });
  low('なぜか敵チームも', { size: 44, dur: 1.6 });
  await p.wait(1.75);
  await scene(120.1, 13); music(3, true); p.flash({ dur: .15, strength: .6 });
  low('お客さんまで！？', { size: 44, dur: 1.6, color: '#ffe04a' }); p.shake(16, .5);
  await p.wait(1.75);

  // もみくちゃ → 確保
  await scene(141, 9); p.flash({ dur: .15, strength: .6 });
  cap('もう試合に\nならない！', { size: 44, dur: 1.5 });
  await p.wait(1.6);
  await p.eval((_, w) => { const G = w.__game; G.safe = G.auto = false; G.touchUp(); G.raw().p.hug = .97; });
  p.on('caught', () => { p.fx('むぎゅーーっ', { x: .5, y: .7, size: 66, color: '#ff8fc0', dur: 2 }); p.shake(18, .6); music(3, true, false); });
  await p.until(s => s.phase === 'caught', { max: 3 });
  await p.wait(1.1); music(0, false);
  await p.wait(1.2);

  p.endCard({ logo: '/goal-escape/favicon.svg', title: 'ゴール決めたら、\n逃げまくれ！', sub: '何秒逃げ切れる？', dur: 3 });
  await p.wait(3);

  const q = { cues, len: p.time + 4 }; // 動画より長くする（同じ長さだと書き出しの ffmpeg がループ待ちで止まる）
  saveCues(q); await makeBgm(q);
}
