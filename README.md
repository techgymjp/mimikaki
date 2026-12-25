# 耳かき

音だけを頼りに探して、そっとすくう、縦画面の3Dゲームです（段階1の試作）。

遊ぶ: https://techgymjp.github.io/mimikaki/

- 組み立ては不要です。`main` に入れたものが、そのまま GitHub Pages で公開されます
- 手元で動かす: `python3 -m http.server` を実行し、http://localhost:8000 を開く
- 音の変わる距離、引く速さの限度、押す強さの限度: `js/config.js`
- 文章と20言語の訳: `js/i18n.js`（`?lang=en` のように付けると、その言語で開く）
- 音の出どころ: `SOUNDS.md`
- 3D表示: three.js 0.180.0（MITライセンス、`vendor/three-LICENSE.txt`）
