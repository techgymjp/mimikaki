// ホーム画面に出る名前を、ゲームの20言語の題名（js/i18n.js の t）から作る。使い方: node scripts/android-names.mjs
import fs from 'node:fs';
import { TEXT } from '../js/i18n.js';
const res = new URL('../android/app/src/main/res/', import.meta.url), DIR = { id: 'in', 'zh-Hant': 'zh-rTW' }; // Android での書き方が違うもの
const ADMOB_APP_ID = 'ca-app-pub-3940256099942544~3347511713'; // Google 公式のテスト用。AdMob でアプリを作ったら、その ID に替える
const esc = s => s.replace(/&/g, '&amp;').replace(/'/g, "\\'");
const write = (dir, t, more = '') => { fs.mkdirSync(new URL(dir, res), { recursive: true }); fs.writeFileSync(new URL(dir + '/strings.xml', res), `<?xml version='1.0' encoding='utf-8'?>\n<resources>\n    <string name="app_name">${esc(t)}</string>\n    <string name="title_activity_main">${esc(t)}</string>\n${more}</resources>\n`); };
for (const l in TEXT) write('values-' + (DIR[l] || l), l === 'en' ? 'Ear Cleaning' : TEXT[l].t);
write('values', 'Ear Cleaning', `    <string name="package_name">jp.techgym.mimikaki</string>\n    <string name="custom_url_scheme">jp.techgym.mimikaki</string>\n    <string name="admob_app_id">${ADMOB_APP_ID}</string>\n`);
