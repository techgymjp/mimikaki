// Google AdMob の広告。Android アプリのときだけ動き、Web 版では何もしない
import { AD_MODE } from './ads-config.js';
const TEST = { interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/9214589741' }; // Google 公式のテスト用
const PRODUCTION = { interstitial: 'ca-app-pub-6411535997477460/9645312189', rewarded: 'ca-app-pub-6411535997477460/1944796464', banner: 'ca-app-pub-6411535997477460/8346553283' }; // AdMob の広告ユニット（Android）。空の種類は、本番では出さない
const RETRY_MS = 20000, VOLUME = 0.3; // 静かなゲームなので、広告の音は小さめにする

const cap = window.Capacitor;
export const NATIVE = !!cap?.isNativePlatform?.();
export const plugin = name => (NATIVE && cap.Plugins ? cap.Plugins[name] : null);
const AdMob = plugin('AdMob'), isTesting = AD_MODE !== 'production', ids = isTesting ? TEST : PRODUCTION;

let ready = false, showing = false, privacy = false, onSound = () => {};
const waiters = {}; // 表示中の広告が閉じたときに呼ぶ処理
const slots = {
  inter: { id: ids.interstitial, loaded: false, pending: null, load: () => AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting }) },
  reward: { id: ids.rewarded, loaded: false, pending: null, load: () => AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting }) },
};
function prepare(kind) { // 先に読み込んでおく。失敗したら、少し待って再挑戦する
  const s = slots[kind];
  if (!ready || !s.id || s.loaded || s.pending) return;
  s.pending = s.load().then(() => { s.loaded = true; }).catch(() => { setTimeout(() => prepare(kind), RETRY_MS); }).finally(() => { s.pending = null; });
}
function finish(kind, result) {
  const w = waiters[kind]; if (!w) return;
  waiters[kind] = null; showing = false; onSound(true); updateBanner(); prepare(kind); w(result);
}
function present(kind, call) {
  slots[kind].loaded = false; showing = true; updateBanner(); onSound(false);
  return new Promise(ok => { waiters[kind] = ok; call().catch(() => finish(kind, false)); });
}

// ---- バナー：タイトル（遊び方を含む）・ひと休み・結果だけ。遊んでいる間は出さない
let wanted = false, created = false, visible = false, height = 0;
const space = () => document.documentElement.style.setProperty('--banner-h', (visible ? height : 0) + 'px'); // 画面の下に、バナーの分の余白を取る
function updateBanner() {
  if (!ready || !ids.banner) return;
  const want = wanted && !showing; if (want === visible) return;
  visible = want; space();
  if (want && !created) {
    created = true;
    AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting }).catch(() => { created = visible = false; space(); });
  } else if (want) AdMob.resumeBanner().catch(() => {}); else AdMob.hideBanner().catch(() => {});
}

async function init() {
  const on = (name, f) => AdMob.addListener(name, f);
  let seen = false; // 最後まで見たか
  on('interstitialAdDismissed', () => finish('inter')); on('interstitialAdFailedToShow', () => finish('inter'));
  on('onRewardedVideoAdShowed', () => { seen = false; }); on('onRewardedVideoAdReward', () => { seen = true; });
  on('onRewardedVideoAdDismissed', () => finish('reward', seen)); on('onRewardedVideoAdFailedToShow', () => finish('reward', false));
  on('bannerAdSizeChanged', i => { height = i?.height || 0; space(); }); on('bannerAdFailedToLoad', () => { height = 0; space(); });
  try { await AdMob.initialize({ initializeForTesting: isTesting }); } catch { return; }
  AdMob.setApplicationVolume?.({ volume: VOLUME }).catch(() => {});
  // EU・英国などで必要な同意の確認。確認そのものに失敗したら、不要な地域とみなして続ける
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  prepare('inter'); prepare('reward'); updateBanner();
}

export const Ads = {
  start(sound) { onSound = sound; return AdMob ? init() : Promise.resolve(); },
  get showing() { return showing; },
  get privacy() { return privacy; }, // 「広告の設定」が必要な地域か
  get rewardReady() { return ready && slots.reward.loaded && !showing; },
  banner(v) { wanted = v; updateBanner(); },
  inter() { return ready && slots.inter.loaded && !showing ? present('inter', () => AdMob.showInterstitial()) : null; }, // 読み込めていなければ、出さずに先へ進む
  reward() { return this.rewardReady ? present('reward', () => AdMob.showRewardVideoAd()) : Promise.resolve(false); }, // 最後まで見たら true
  options() { return AdMob?.showPrivacyOptionsForm().catch(() => {}); },
};
