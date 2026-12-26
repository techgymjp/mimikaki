# 耳かき

奥まで溜まった耳垢を、音をたよりにかき出し、最後に大物をすっぽり引き抜く、縦画面の3Dゲームです。

遊ぶ: https://techgymjp.github.io/mimikaki/

- 組み立ては不要です。`main` に入れたものが、そのまま GitHub Pages で公開されます
- 手元で動かす: `python3 -m http.server` を実行し、http://localhost:8000 を開く
- 音の変わる距離、引く速さの限度、押す強さの限度、客ごとの内容: `js/config.js`
- 文章と20言語の訳: `js/i18n.js`、`js/i18n2.js`、`js/i18n3.js`、`js/i18n4.js`（`?lang=en` のように付けると、その言語で開く）
- 客を選んで始める: `?guest=0`（おばあさん）、`1`（大工）、`2`（三毛猫）、`3`（若旦那）、`4`（鬼）
- 音の出どころ: `SOUNDS.md`
- 3D表示: three.js 0.180.0（MITライセンス、`vendor/three-LICENSE.txt`）
- 絵の出どころ: `IMAGES.md`
- 花（1回4つまで、全部で24）と集めた耳かきは、遊んだ端末の中（localStorage）にだけ残る。耳かきが届く数は `js/config.js` の `picks`
