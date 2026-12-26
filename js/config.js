// 手ざわりを決める数値は、すべてここにまとめる。
// 長さの単位：耳の中は「1 = 耳の穴の半径の半分」。H は画面の高さ（1 = 画面いっぱい）。
export const CONFIG = {
  url: 'https://techgymjp.github.io/mimikaki/',

  // --- 客 --- kinds: flake=かけら powder=粉 big=大物 / chips=まぎらわしい木くずの数
  // turn=寝返りの間隔（秒） / shy=身をすくめやすさ（1が普通）
  guests: [
    { id: 'granny', kinds: ['flake', 'flake', 'flake'], chips: 0, turn: 0, shy: 1 },
    { id: 'carpenter', kinds: ['flake', 'powder', 'flake'], chips: 2, turn: 0, shy: 0.8 },
    { id: 'young', kinds: ['powder', 'flake', 'big'], chips: 0, turn: 9, shy: 1 },
    { id: 'oni', kinds: ['big', 'powder', 'big'], chips: 0, turn: 0, shy: 1.7 },
  ],

  minGap: 1.45,         // かけら同士の最低距離
  place: { angle: 0.7, near: -4.2, deep: -6.7 }, // 置く範囲（左右の角度、手前、奥）

  // --- 音の変わる距離 ---
  hearRadius: 1.9,      // この距離から「カリカリ」が混じり始める
  catchRadius: 0.45,    // この距離なら、さじが掛かる
  panWidth: 0.9,        // 左右にこれだけずれると、音が完全に片側へ寄る

  // --- 動き ---
  fingerOffset: 92,     // 指より何px上を動くか（タッチ）
  mouseOffset: 0,
  follow: 0.085,        // 遅れてついてくる時間（秒）

  // --- 当てる ---
  stillSpeed: 0.045,    // これより遅ければ「止めた」（H/秒）
  seatTime: 0.32,       // 止めてから当たるまで（秒）
  seatTimeMouse: 0.1,

  // --- 粉をなでる ---
  brushRadius: 0.75,    // この距離の中をなでると取れる
  brushLength: 0.75,    // 全部でこれだけなでる（H）
  brushMax: 0.75,       // これより速いと、なでたことにならない（H/秒）

  // --- 大物をゆらす ---
  rockWidth: 0.024,     // 片側へこれだけ動かすと1回（H）
  rockTimes: 5,
  rockMax: 0.55,        // これより速いと、1回分もどる（H/秒）

  // --- 寝返り ---
  turnWarn: 2.0,        // 前ぶれから寝返りまで（秒）
  turnTime: 1.3,        // 寝返りの長さ。この間に動かすと身をすくめる

  // --- 梵天 ---
  puffTime: 10,

  // --- 引く速さの限度 ---
  pullLimit: 0.2,       // これを超えると割れ始める（H/秒）
  strainTime: 0.22,     // 限度の2倍で引いたとき、割れるまで（秒）
  pullExit: -2.7,       // ここまで引けば取れる
  stallSpeed: 0.012,    // これより遅いと「途中で止まった」（H/秒）
  stallTime: 1.4,
  startGrace: 1.6,      // 掛かった直後、引き始めを待つ時間（秒）

  // --- 押す強さの限度 ---
  rubSpeed: 1.5,        // これより速いと、強くこすったことになる（H/秒）
  pushLimit: 0.09,      // 壁の向こうへこれだけ指が出ると、強く押したことになる（H）
  rubTime: 0.45,        // 限度を超え続けて、身をすくめるまで（秒）
  flinches: 3,          // 何回で「今日はここまで」か

  // --- 音量 ---
  volume: { master: 0.85, sara: 0.34, kari: 0.75, pull: 0.5, fadeIn: 1.8,
    bgm: 0.5,         // タイトルと結果の曲
    bgmSearch: 0.07 } // 探している間の曲。かけらに近づくほど、さらに消えていく,
};
