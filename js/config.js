// 手ざわりを決める数値は、すべてここにまとめる。
// 長さの単位：耳の中は「1 = 耳の穴の半径の半分」。H は画面の高さ（1 = 画面いっぱい）。
export const CONFIG = {
  url: 'https://techgymjp.github.io/mimikaki/',

  // --- 客 --- pieces=溜まったかけらの数 / powder=そのうち粉の数 / chips=混じった木くずの数 / hitch=大物の引っかかりの数
  // turn=寝返りの間隔（秒） / purr=耳がぴくっと動く間隔（秒） / shy=身をすくめやすさ（1が普通） / n=名前の文の番号（i18nの g0〜）
  guests: [
    { id: 'granny', n: 0, pieces: 24, powder: 2, chips: 0, hitch: 2, shy: 0.8 },
    { id: 'carpenter', n: 1, pieces: 26, powder: 4, chips: 5, hitch: 2, shy: 0.8 },
    { id: 'cat', n: 4, pieces: 25, powder: 3, chips: 0, hitch: 2, purr: 7, shy: 1.1 },
    { id: 'young', n: 2, pieces: 28, powder: 4, chips: 0, hitch: 3, turn: 11, shy: 1 },
    { id: 'oni', n: 3, pieces: 38, powder: 5, chips: 0, hitch: 4, shy: 1.4 },
  ],
  blind: { id: 'blind', pieces: 12, powder: 2, chips: 0, hitch: 2, shy: 0.7 }, // 目を閉じて

  // --- 集める耳かき --- need=届くまでの花の数（全部で24） / rate=音の高さ / cut=音の明るさ
  picks: [
    { need: 0, color: '#bd8a45', node: '#8a5c28', rate: 1, cut: 1 },
    { need: 2, color: '#5a2f1a', node: '#2e160c', rate: 0.9, cut: 0.8, shine: 80 },
    { need: 5, color: '#c79a58', node: '#7a5128', rate: 1.05, cut: 1.1, speck: '#4a2a14' },
    { need: 8, color: '#b3261a', node: '#7c140d', rate: 0.96, cut: 0.7, shine: 120 },
    { need: 12, color: '#c08f4c', node: '#8a5c28', rate: 1, cut: 1, deco: 'bell' },
    { need: 16, color: '#b9bcc0', node: '#85888e', rate: 1.22, cut: 1.7, shine: 160 },
    { need: 20, color: '#1d1714', node: '#d9a636', rate: 0.86, cut: 0.9, shine: 140, bands: true },
    { need: 24, color: '#cfa36a', node: '#8a5c28', rate: 1.1, cut: 0.75, deco: 'paw' },
  ],

  place: { angle: 0.85, near: -3.4, deep: -6.1, gap: 0.36 }, // かけらの溜まる範囲（左右の角度、手前、奥、間隔）

  // --- かき出す ---
  scoopRadius: 0.4,     // さじに乗る幅
  scoopSpeed: 0.025,    // 手前へこれ以上の速さで動かすと乗る（H/秒）
  loadLimit: [0.6, 0.012, 0.16], // 崩れ始める速さ = 最初の値 - 乗せたmm×2番目（3番目より下がらない）
  loadStrain: 0.3,      // 限度の2倍で動かしたとき、崩れるまで（秒）

  // --- 奥の大物 ---
  coreAt: 0.3,         // かけらがこの割合まで減ると、大物に届く
  coreZ: -6.25,
  coreLimit: 0.21,      // これを超えると割れ始める（H/秒）
  coreSweet: 0.55,      // 限度のこの割合より速ければ「金色の速さ」
  coreBase: 11, coreGrow: 54, coreSlow: 12, // 初めの長さmm、金色の速さ・遅いときに H あたり伸びる長さ
  coreGoal: 30,         // 花になる長さmm
  hitchSlow: 0.45,      // 引っかかりでは、限度がこの割合に下がる
  hitchWarn: 0.75, hitchLong: 0.4, // 手前のどこで鳴るか、続く長さ

  // --- 音の変わる距離 ---
  hearRadius: 1.2,      // かけら
  hearCore: 1.9,        // 大物の、いちばん響く所
  catchRadius: 0.5,     // 大物に掛かる距離
  panWidth: 0.9,        // 左右にこれだけずれると、音が完全に片側へ寄る

  // --- 動き ---
  fingerOffset: 92,     // 指より何px上を動くか（タッチ）
  mouseOffset: 0,
  follow: 0.085,        // 遅れてついてくる時間（秒）

  // --- 当てる ---
  stillSpeed: 0.045,    // これより遅ければ「止めた」（H/秒）
  seatTime: 0.32,       // 止めてから当たるまで（秒）
  seatTimeMouse: 0.1,

  // --- 大物をゆらす ---
  rockWidth: 0.024,     // 片側へこれだけ動かすと1回（H）
  rockTimes: 5,
  rockMax: 0.55,        // これより速いと、1回分もどる（H/秒）

  // --- 寝返り ---
  turnWarn: 2.0,        // 前ぶれから寝返りまで（秒）
  turnTime: 1.3,        // 寝返りの長さ。この間に動かすと身をすくめる

  // --- 三毛猫の耳 ---
  purrWarn: 1.6,        // ゴロゴロが止まってから、耳が動くまで（秒）
  purrTime: 0.7,        // 動いている長さ。この間に動かすと驚かせる
  purrShift: 0.7,       // 残りのかけらがずれる大きさ

  lostTime: 7,          // 見つからないまま、これだけたつと、やり方をもう一度出す（秒）

  // --- 梵天 ---
  puffTime: 10,

  // --- 引く ---
  strainTime: 0.22,     // 限度の2倍で引いたとき、割れるまで（秒）
  pullExit: -2.7,       // ここまで引けば取れる
  stallSpeed: 0.012,    // これより遅いと「途中で止まった」（H/秒）
  stallTime: 1.4,
  startGrace: 1.8,      // 掛かった直後、引き始めを待つ時間（秒）

  // --- 押す強さの限度 ---
  rubSpeed: 1.15,       // これより速いと、強くこすったことになる（H/秒）
  pushLimit: 0.09,      // 壁の向こうへこれだけ指が出ると、強く押したことになる（H）
  rubTime: 0.45,        // 限度を超え続けて、身をすくめるまで（秒）
  undoMax: 3,           // アプリ版：広告を見て、大物が割れる前へ戻せる回数（1回の遊びで）
  undoWait: 2,          // 割れてから、案内を出すまでの秒数
  undoTime: 6,          // 案内を出しておく秒数
  flinches: 3,          // 何回で「今日はここまで」か

  // --- 音量 ---
  volume: { master: 0.85, sara: 0.34, kari: 0.75, pull: 0.5, fadeIn: 1.8,
    bgm: 0.5,         // タイトルと結果の曲
    bgmSearch: 0.16 } // 遊んでいる間の曲。耳が詰まっている間は、こもって聞こえる
};
