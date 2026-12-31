// ページ内でボットに遊ばせる（window.__play）。bot.js のあとに読み込む。cheat はゲージに上限をかけて後半の場面を見るため
window.__playQuiet = (until, cheat, seed = 3) => {
  const g = __game, S = g.raw(), C = g.cam(); if (window.__S !== S) { window.__S = S; window.__b = BOT.make(GE, 'skilled', seed); g.touchUp(); }
  while (S.t < until && !S.over) { const w = __b(S, C); if (w !== null) { g.touchUp(); g.touchDown(180, 520); g.touchMove(180 + Math.sin(w) * 40, 520 - Math.cos(w) * 40); } if (cheat) S.p.hug = Math.min(S.p.hug, 0.4); g.update(1 / 60); }
};
window.__play = (...a) => { __playQuiet(...a); __game.draw(); return __game.state(); };
