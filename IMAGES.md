# 絵の出どころ

`img/` の絵は、すべてこのリポジトリの道具で作った3DCGです。写真や、絵を生成するAIは使っていません。

- 描く道具: Blender 5.3.1 の Python 版（`bpy`）
- 和室と客: `tools/render-room.py`
- 耳の中と、かけら: `tools/render-parts.py`
- 三毛猫: `tools/cat.py`（形も毛も模様も計算で作ったもの。外部の素材は使っていない）
- 人体の形: [MakeHuman](https://github.com/makehumancommunity/makehuman) の `base.obj` と `targets`（CC0。権利が放棄されていて、商用でも使える）
- 髪、着物、角、部屋、質感は、すべて上の道具の中で作ったもの。実在の人をもとにしていない

作り直すとき:

```bash
MH=<makehumanの場所>/makehuman/data python tools/render-room.py granny room granny-room.png 28 .72
```

場面は `room`（タイトル）、`ear`（耳へ寄る）、`result`（結果）、`icon`、`ogp`。できた絵は WebP に直して `img/` に置きます。

`img/ogp.jpg`（シェアしたときの画像）は全言語共通の1枚です。題名などの文字、ボタン、得点は入れません。場面 `ogp` を縮尺1で描き、JPEGに直しただけのものです。耳かき棒も同じ道具の中で作っています。
