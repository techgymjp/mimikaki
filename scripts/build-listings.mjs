// ストアの掲載文（docs/store/listings/<言語>.txt：1行目=アプリ名、2行目=簡単な説明、空行、詳しい説明）を listings.json にまとめ、文字数を調べる
import fs from 'node:fs';
const dir = new URL('../docs/store/listings/', import.meta.url), out = {}; let bad = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
  const [title, short, , ...rest] = fs.readFileSync(new URL(f, dir), 'utf8').split('\n'), full = rest.join('\n').trim(), n = [title, short, full].map(s => s.length);
  const e = []; if (n[0] > 30) e.push('アプリ名が長い'); if (n[1] > 80) e.push('簡単な説明が長い'); if (n[2] < 3000 || n[2] > 4000) e.push('詳しい説明は3000〜4000字に'); if (/\p{Extended_Pictographic}/u.test(title + short + full)) e.push('絵文字');
  console.log(f, n.join(' / '), e.join('、')); bad += e.length; out[f.slice(0, -4)] = { title, short, full };
}
fs.writeFileSync(new URL('listings.json', dir), JSON.stringify(out, null, 2) + '\n'); process.exitCode = bad ? 1 : 0;
