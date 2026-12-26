# 耳かき

奥まで溜まった耳垢を、音をたよりにかき出し、最後に大物をすっぽり引き抜く、縦画面の3Dゲームです。

遊ぶ: https://techgymjp.github.io/mimikaki/

- Web 版は組み立て不要です。`main` に入れたものが、そのまま GitHub Pages で公開されます
- 手元で動かす: `python3 -m http.server` を実行し、http://localhost:8000 を開く
- 音の変わる距離、引く速さの限度、押す強さの限度、客ごとの内容: `js/config.js`
- 文章と20言語の訳: `js/i18n.js`、`js/i18n2.js`、`js/i18n3.js`、`js/i18n4.js`、`js/i18n5.js`（`?lang=en` のように付けると、その言語で開く）
- 客を選んで始める: `?guest=0`（おばあさん）、`1`（大工）、`2`（三毛猫）、`3`（若旦那）、`4`（鬼）
- 音の出どころ: `SOUNDS.md`
- 3D表示: three.js 0.180.0（MITライセンス、`vendor/three-LICENSE.txt`）
- 絵の出どころ: `IMAGES.md`
- 花（1回4つまで、全部で24）と集めた耳かきは、遊んだ端末の中（localStorage）にだけ残る。耳かきが届く数は `js/config.js` の `picks`

## Android アプリ

[Capacitor](https://capacitorjs.com/) で、ゲームのファイルをアプリの中に入れています。通信がなくても遊べます（広告とシェアは通信が必要）。パッケージ名は `jp.techgym.mimikaki` です（Google Play に一度出すと変えられません）。

- 動作確認用の APK: https://github.com/techgymjp/mimikaki/releases/tag/android-latest
- 直接ダウンロード: https://github.com/techgymjp/mimikaki/releases/latest/download/mimikaki.apk

<img src="docs/apk-qr.png" alt="APK のページの QR コード" width="180">

`main` へ入れるたびに `.github/workflows/android.yml` が APK を作り、上のページに載せます。GitHub Secrets に `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` があれば、Google Play 用の署名付き AAB も作ります（Actions の Artifacts の `mimikaki-release-aab`）。

- 縦向き固定、全画面。遊んでいる間は画面が暗くならない
- 戻るボタンと、別のアプリへの切り替えで「ひと休み」。タイトルと結果では、戻るボタンで終了
- ホーム画面の名前（20言語）: `node scripts/android-names.mjs`
- アイコン: `assets/icon-only.png` を元に `python3 scripts/make-icons.py`
- ストアの画像と文章: `docs/store/`

### 広告（アプリだけ。Web 版には出ない）

| 種類 | 出す場面 |
| --- | --- |
| バナー | タイトル（遊び方を含む）、ひと休み、結果。遊んでいる間は出さない |
| 全画面 | 始めるとき、ひと休みから再開するとき、もう一度・次の客、タイトルへ戻るとき |
| 動画（見るかは自由） | 大物が途中で割れたとき、最後まで見ると割れる前に戻る。1回の遊びで3回まで |

- 広告ユニットの ID は `js/ads.js` の `PRODUCTION`、AdMob のアプリ ID は `scripts/android-names.mjs` の `ADMOB_APP_ID`。空の種類は、本番では出ません
- 確認用の APK は、いつも Google のテスト広告です。本番の広告を自分でタップしてはいけません
- 静かなゲームなので、広告の音量は3割にしています（`js/ads.js` の `VOLUME`）

## ライセンス

著作権はテックジム株式会社にあります。許可なく、複製、改変、再配布、公開、販売をすることはできません。テックジムの受講生が学習のために複製・改変することは認めます（商用利用は不可）。詳しくは `LICENSE`。
