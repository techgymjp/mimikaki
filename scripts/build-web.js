// ゲームのファイルを www/ にまとめる。アプリ（Android）用は --app を付ける
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js', 'img', 'sounds', 'vendor']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'js', 'ads-config.js'), `// ビルド時に生成\nexport const AD_MODE = '${mode}';\n`);
// 遊び方の画面に出すバージョン（CI では VERSION_NAME / VERSION_CODE を使う）
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || require('../package.json').version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(path.join(out, 'js', 'build-info.js'), `// ビルド時に生成\nexport const APP_VERSION = '${version}';\n`);
// アプリには、Web 版だけのもの（確認用の仕組みなど）を入れない
const app = process.argv.includes('--app');
if (app) {
  const f = path.join(out, 'js', 'main.js'), lines = fs.readFileSync(f, 'utf8').split('\n'), kept = lines.filter(l => !l.includes('@web-only'));
  if (kept.length === lines.length) throw new Error('@web-only not found in js/main.js');
  fs.writeFileSync(f, kept.join('\n'));
  fs.rmSync(path.join(out, 'img', 'ogp.jpg'));
}
console.log(`built web assets into www/ (${app ? 'app' : 'web'}, ads: ${mode}, version: ${version})`);
