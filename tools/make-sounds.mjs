// 効果音をすべて計算で作る。外部の録音素材は使っていない。
// 使い方: node tools/make-sounds.mjs   → sounds/*.wav を書き出す
import { writeFileSync } from 'node:fs';
const SR = 32000;
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();
const buf = s => new Float32Array(Math.round(s * SR));

// 帯域を絞った短い雑音の粒を、輪になった入れ物へ足す（wrap=true なら継ぎ目なくくり返せる）
function grain(out, at, { f, q = 2, dur, amp, attack = 0.0006, wrap = false }) {
  const n = Math.round(dur * 5 * SR), s0 = Math.round(at * SR);
  const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, env = Math.min(1, t / attack) * Math.exp(-t / dur);
    const x = (rnd() * 2 - 1) * env, y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    let k = s0 + i;
    if (wrap) k %= out.length; else if (k >= out.length) break;
    out[k] += y * amp * Math.sqrt(q) * 2;
  }
}
// 減っていく響き（木や竹の胴鳴り、ガラス）
function ring(out, at, { f, f2 = f, dur, amp, attack = 0.0008 }) {
  const s0 = Math.round(at * SR); let ph = 0;
  for (let i = 0; s0 + i < out.length && i < dur * 7 * SR; i++) {
    const t = i / SR;
    ph += 2 * Math.PI * (f2 + (f - f2) * Math.exp(-t / 0.03)) / SR;
    out[s0 + i] += Math.sin(ph) * amp * Math.min(1, t / attack) * Math.exp(-t / dur);
  }
}
function crack(out, at, amp, body = 1) {
  grain(out, at, { f: range(3200, 5200), q: 1.2, dur: 0.0035, amp: amp * 1.6, attack: 0.0002 });
  grain(out, at, { f: range(1500, 2300), q: 3, dur: 0.009, amp: amp * 0.9, attack: 0.0003 });
  ring(out, at, { f: range(1100, 1500) * body, dur: 0.008, amp: amp * 0.22 });
}
function save(name, d, peak) {
  let m = 0; for (const v of d) m = Math.max(m, Math.abs(v));
  const b = Buffer.alloc(44 + d.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(d.length * 2, 40);
  d.forEach((v, i) => b.writeInt16LE(Math.round(v / m * peak * 32767), 44 + i * 2));
  writeFileSync(new URL(`../sounds/${name}.wav`, import.meta.url), b);
  console.log(name, d.length / SR + 's');
}
let d;
// さらさら：紙をなでるような、細かい高い粒。くり返し用
d = buf(3); for (let i = 0; i < 2600; i++) grain(d, rnd() * 3, { f: range(3000, 8500), q: 1.2, dur: range(0.004, 0.016), amp: range(0.2, 1), attack: 0.003, wrap: true });
save('sara', d, 0.6);
// カリ：乾いた木の皮を爪で弾くような粒。6種を混ぜて使う
for (let k = 1; k <= 6; k++) {
  d = buf(0.11); let t = 0.001;
  for (let i = 0, n = 2 + (k % 3); i < n; i++) { crack(d, t, range(0.5, 1) * (1 - i * 0.18)); t += range(0.009, 0.022); }
  save('kari' + k, d, 0.8);
}
// カリッ：さじが掛かった合図
d = buf(0.35); crack(d, 0.002, 0.6); crack(d, 0.05, 1.2, 0.8); ring(d, 0.05, { f: 820, dur: 0.03, amp: 0.35 }); grain(d, 0.066, { f: 2600, q: 2, dur: 0.02, amp: 0.4 });
save('hook', d, 0.85);
// ずずっ：引いているあいだの、低めのこすれ。くり返し用
d = buf(2.4);
for (let t = 0; t < 2.36; t += range(0.014, 0.036)) { grain(d, t, { f: range(900, 2300), q: 1.6, dur: range(0.006, 0.016), amp: range(0.4, 1), wrap: true }); if (rnd() < 0.3) grain(d, t, { f: range(3500, 5500), q: 2, dur: 0.004, amp: 0.5, wrap: true }); }
save('pull', d, 0.65);
// ぱきっ：割れた
d = buf(0.5); [0, 0.022, 0.05].forEach((t, i) => crack(d, 0.002 + t, [1, 0.9, 0.6][i], 1.3)); for (let i = 0; i < 14; i++) grain(d, 0.08 + rnd() * 0.25, { f: range(3000, 6000), q: 2, dur: 0.004, amp: range(0.1, 0.35) });
save('crack', d, 0.75);
// ぽろっ：懐紙の上に落ちる
d = buf(0.7);
[[0.004, 560, 1], [0.12, 740, 0.75], [0.2, 700, 0.3]].forEach(([t, f, a]) => { ring(d, t, { f: f * 1.25, f2: f, dur: 0.035, amp: a }); grain(d, t, { f: 2400, q: 0.9, dur: 0.012, amp: a * 0.8 }); grain(d, t + 0.004, { f: 5200, q: 1, dur: 0.02, amp: a * 0.3 }); });
save('drop', d, 0.75);
// とん：何もない所に当てた
d = buf(0.2); ring(d, 0.002, { f: 300, f2: 210, dur: 0.022, amp: 1, attack: 0.004 }); save('tap', d, 0.4);
// 衣ずれ：身をすくめた
d = buf(0.8); for (let i = 0; i < 420; i++) { const t = rnd() * 0.7; grain(d, t, { f: range(700, 2600), q: 0.8, dur: range(0.01, 0.03), amp: Math.sin(Math.PI * t / 0.7) * range(0.3, 1), attack: 0.006 }); }
save('rustle', d, 0.5);
// 風鈴：遠くで一度だけ
d = buf(3.2); [[0, 1], [0.38, 0.45]].forEach(([t, a]) => [[2093, 0.7, 1], [2111, 0.6, 0.5], [4380, 0.35, 0.35], [6950, 0.16, 0.15]].forEach(([f, dur, amp]) => ring(d, t, { f, dur, amp: amp * a, attack: 0.002 })));
for (let i = 0; i < 3200; i++) d[d.length - 1 - i] *= i / 3200;
save('furin', d, 0.4);
// しゅわ：粉。細かく乾いた粒だけの、軽い音。くり返し用
d = buf(2.5); for (let i = 0; i < 900; i++) grain(d, rnd() * 2.5, { f: range(5200, 9500), q: 3, dur: range(0.0015, 0.004), amp: range(0.3, 1), attack: 0.0004, wrap: true });
save('kona', d, 0.6);
// ゴリッ：大物がゆるむ。低い胴鳴りつき
d = buf(0.5); [[0.002, 0.7], [0.045, 1], [0.11, 0.8]].forEach(([t, a]) => { crack(d, t, a * 0.7, 0.45); ring(d, t, { f: 310, f2: 240, dur: 0.035, amp: a * 0.8, attack: 0.002 }); grain(d, t, { f: 900, q: 1.5, dur: 0.02, amp: a }); });
save('gori', d, 0.85);
// こつ：木くず。澄んだ木の音で、かけらと聞き分けられる
d = buf(0.16); ring(d, 0.002, { f: 1180, f2: 1150, dur: 0.014, amp: 1 }); ring(d, 0.002, { f: 2760, dur: 0.007, amp: 0.4 }); grain(d, 0.002, { f: 3000, q: 1, dur: 0.002, amp: 0.4 });
save('koku', d, 0.7);
// みしっ：くびがしなる
d = buf(0.5); for (let i = 0, t = 0.005; i < 9; i++) { ring(d, t, { f: 420 + i * 28, dur: 0.012, amp: 0.4 + i * 0.05 }); grain(d, t, { f: 1500 + i * 60, q: 4, dur: 0.006, amp: 0.5 }); t += 0.052 - i * 0.003; }
save('mishi', d, 0.55);
// ふわふわ：梵天。角のない、やわらかい音。くり返し用
d = buf(4); for (let i = 0; i < 1500; i++) grain(d, rnd() * 4, { f: range(500, 2600), q: 0.8, dur: range(0.03, 0.07), amp: range(0.3, 1) * (0.65 + 0.35 * Math.sin(i / 1500 * Math.PI * 2 * 8)), attack: 0.03, wrap: true });
save('fuwa', d, 0.6);
// 寝息：吸って、吐いて。くり返し用
d = buf(4); for (let i = 0; i < 1500; i++) { const t = rnd() * 4, a = t < 1.4 ? Math.sin(Math.PI * t / 1.4) * 0.6 : t > 1.8 && t < 3.6 ? Math.sin(Math.PI * (t - 1.8) / 1.8) : 0; if (a) grain(d, t, { f: t < 1.4 ? range(700, 1500) : range(350, 900), q: 1.1, dur: 0.03, amp: a * range(0.5, 1), attack: 0.02, wrap: true }); }
save('neiki', d, 0.45);
// んごっ：寝返りの前ぶれ
d = buf(0.9); for (let i = 0; i < 26; i++) { const t = 0.02 + i * 0.026; ring(d, t, { f: 95, f2: 78, dur: 0.012, amp: Math.sin(Math.PI * i / 26), attack: 0.003 }); grain(d, t, { f: 520, q: 2, dur: 0.01, amp: Math.sin(Math.PI * i / 26) * 0.8, attack: 0.003 }); }
save('ngo', d, 0.5);
// ゴロゴロ：三毛猫。低いふるえを、吸う息と吐く息で少し変える。くり返し用
d = buf(3.2); for (let t = 0; t < 3.18; t += 1 / 25) { const inn = t < 1.4, a = inn ? 0.55 + 0.35 * Math.sin(Math.PI * t / 1.4) : 0.7 + 0.3 * Math.sin(Math.PI * (t - 1.4) / 1.8); grain(d, t, { f: inn ? 260 : 190, q: 1.3, dur: 0.008, amp: a, attack: 0.002, wrap: true }); grain(d, t + 0.004, { f: inn ? 620 : 480, q: 1.5, dur: 0.006, amp: a * 0.55, attack: 0.002, wrap: true }); }
save('goro', d, 0.55);
// ぱたっ：猫の耳が動く
d = buf(0.45); for (const t of [0.01, 0.13, 0.21]) for (let i = 0; i < 26; i++) grain(d, t + rnd() * 0.045, { f: range(600, 2200), q: 0.8, dur: range(0.006, 0.014), amp: range(0.3, 1), attack: 0.003 });
save('pata', d, 0.5);
// ぽろん：きれいに取れた。弦を1本はじく
d = buf(1.8); for (let h = 1; h <= 7; h++) ring(d, 0.002, { f: 587.3 * h * (1 + h * h * 0.00012), dur: 0.26 / Math.sqrt(h) / (1 + h * 0.12), amp: 0.7 / h ** 1.25, attack: 0.0015 }); grain(d, 0.002, { f: 2600, q: 1, dur: 0.004, amp: 0.25 });
save('koto', d, 0.5);
// ちりん：鈴つきの耳かき
d = buf(1.0); [[0, 1], [0.07, 0.5], [0.13, 0.25]].forEach(([t, a]) => [[3320, 0.10, 1], [4870, 0.07, 0.5], [6410, 0.04, 0.3]].forEach(([f, dur, amp]) => ring(d, t, { f, dur, amp: a * amp, attack: 0.001 })));
save('suzu', d, 0.35);
// ばらばらっ：かき出した山が、懐紙に落ちる
d = buf(1.1); for (let i = 0; i < 34; i++) { const t = 0.004 + (i / 34) ** 1.6 * 0.75, a = range(0.35, 1) * (1 - t); crack(d, t, a * 0.6, range(0.7, 1.2)); ring(d, t, { f: range(520, 860), f2: range(460, 700), dur: 0.022, amp: a * 0.5 }); }
save('dosa', d, 0.8);
// すぽっ：奥の栓が抜ける。低い空洞の響きのあとに、細かいかけらが転がる
d = buf(1.6); [0, 0.03, 0.055].forEach((t, i) => crack(d, 0.002 + t, 0.6 + i * 0.2, 0.5)); ring(d, 0.09, { f: 150, f2: 330, dur: 0.06, amp: 1.5, attack: 0.006 }); ring(d, 0.09, { f: 300, f2: 620, dur: 0.035, amp: 0.5, attack: 0.005 });
for (let i = 0; i < 40; i++) grain(d, 0.2 + rnd() ** 1.7 * 1.1, { f: range(2400, 6000), q: 2, dur: 0.004, amp: range(0.1, 0.5) });
save('supo', d, 0.85);
// すーっ：耳が通る。外の空気の音が、ふわっと広がって静まる
d = buf(3.4); for (let i = 0; i < 1500; i++) { const t = rnd() * 3, e = Math.min(1, t / 0.7) * Math.exp(-Math.max(0, t - 0.7) / 0.8); grain(d, t, { f: range(900, 3200) + 3500 * Math.min(1, t), q: 0.8, dur: range(0.03, 0.08), amp: e * range(0.3, 1), attack: 0.03 }); }
save('sou', d, 0.4);
