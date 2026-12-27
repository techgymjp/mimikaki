# Google Play の掲載情報

`techgymjp/play-publisher` の Actions で登録します（手順はそちらの README）。

| 内容 | 場所 |
| --- | --- |
| 掲載文（20言語） | `listings/<言語コード>.txt`。1行目＝アプリ名、2行目＝簡単な説明、空行のあとが詳しい説明 |
| 登録に使うファイル | `listings/listings.json`。文を直したら `node scripts/build-listings.mjs` で作り直す（文字数も調べる） |
| スクリーンショット、フィーチャーグラフィック、アイコン | `play/` |
| リリースノート | `release-notes.json` |

画像には、耳垢の絵を入れません（企画書の決まり）。
