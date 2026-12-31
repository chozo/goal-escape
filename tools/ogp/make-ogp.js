// OGP 画像（public/ogp.png、1200×630）を作る：npm run ogp
//  1. ビルド済みの index.html を ?debug で開き、tests/ のボットに逃げさせて、追手に迫られる場面まで進める
//  2. カメラを主人公の前へ回して撮り、題名・遊び方・公開URLを重ねる
// 乱数の種は固定（tests/pw.js）。OGP_AT=秒 で場面を変え、OGP_OUT=ファイル で別の場所へ試し撮りできる
const fs = require('fs'), path = require('path'), pw = require('../../tests/pw'), at = p => path.join(__dirname, '..', '..', p);
const W = 1200, H = 630, T = +process.env.OGP_AT || 20, OUT = process.env.OGP_OUT || at('public/ogp.png');
(async () => {
  const { browser, page, errors } = await pw.open(360, 640, 1);
  try {
    for (const f of ['bot', 'play']) await page.addScriptTag({ path: at('tests/' + f + '.js') });
    const bg = await page.evaluate(([T, W, H]) => {
      const g = __game, { cam, scene, R } = g.three();
      g.start(); g.update(0.3); g.touchDown(9, 9); g.touchUp(); __play(T, true);
      const { x, y, h } = g.raw().p, fx = Math.cos(h), fz = Math.sin(h), side = 1.1;
      cam.aspect = W / H; cam.fov = 40; cam.position.set(x + fx * 4.4 - fz * side, 1.25, y + fz * 4.4 + fx * side);
      // 主人公が右寄りに来るよう、注視点を画面の左へずらす
      const back = 1.5, left = 1.15; cam.lookAt(x - fx * back + fz * -left, 1.25, y - fz * back - fx * -left);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      R.setPixelRatio(1); R.setSize(W, H, false); R.setScissorTest(false); R.setViewport(0, 0, W, H); R.clear(); R.render(scene, cam);
      return document.getElementById('c').toDataURL('image/png');
    }, [T, W, H]);
    const card = await browser.newPage({ viewport: { width: W, height: H } });
    await card.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0}
      body{position:relative;width:${W}px;height:${H}px;overflow:hidden;color:#fff;font-family:"Hiragino Sans","Noto Sans CJK JP",sans-serif;font-weight:900}
      img{position:absolute;inset:0}
      .shade{position:absolute;inset:0;background:linear-gradient(90deg,#06180fd9,#06180f99 42%,#06180f00 66%)}
      h1{position:absolute;left:46px;top:62px;font-weight:900;transform:rotate(-4deg);transform-origin:0 50%;white-space:nowrap;line-height:1.15;paint-order:stroke;-webkit-text-stroke:14px #7d1010}
      h1 span{display:block}.a{font-size:72px}.b{font-size:112px;color:#ffe04a}
      p{position:absolute;left:54px;top:356px;font-size:36px;line-height:1.5;text-shadow:0 2px 10px #04200f}
      .url{position:absolute;left:54px;bottom:36px;font-size:28px;text-shadow:0 2px 10px #04200f}
    </style><img src="${bg}"><div class="shade"></div>
    <h1><span class="a">ゴール決めたら、</span><span class="b">逃げまくれ！</span></h1>
    <p>祝福おことわり！<br>抱きつかれたら振り払え</p>
    <div class="url">game.chozo.net/goal-escape</div></html>`);
    await card.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]).then(() => 0));
    await card.screenshot({ path: OUT }); if (errors.length) throw new Error(errors.join('\n'));
    console.log(`${OUT}（${W}×${H}、${Math.round(fs.statSync(OUT).size / 1024)} KB）`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
