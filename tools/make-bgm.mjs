// 背景の曲を計算で作る。都節音階（D Eb G A Bb）の、琴と尺八を思わせるゆっくりした曲。外部の素材は使っていない。
// 使い方: node tools/make-bgm.mjs 出力.wav  → ffmpeg -i 出力.wav -b:a 96k sounds/bgm.mp3
import { writeFileSync } from 'node:fs';
const SR = 44100, LEN = 64, N = SR * LEN;
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const L = new Float32Array(N), R = new Float32Array(N), hz = m => 440 * 2 ** ((m - 69) / 12);
// 琴：弦をはじく音（カープラス・ストロング法）
function koto(t, m, v = 1, pan = 0, dec = 0.9965) {
  t += (rnd() - 0.5) * 0.025;
  const f = hz(m), D = SR / f - 1.38, n = Math.floor(D), fr = D - n, b = new Float32Array(n + 2);
  let lp = 0; for (let i = 0; i < b.length; i++) { lp += ((rnd() * 2 - 1) - lp) * (0.35 + 0.3 * v); b[i] = lp; }
  const pick = Math.floor(n * 0.17), c = b.slice(); for (let i = 0; i < b.length; i++) b[i] = c[i] - 0.8 * c[(i + pick) % b.length];
  let p = 0, last = 0; const s0 = Math.floor(t * SR), g = dec ** (220 / f * 0.9);
  for (let i = 0; i < SR * 5 && s0 + i < N; i++) {
    const a = b[p], q = b[(p + 1) % b.length], y = a + (q - a) * (1 - fr) ;
    const w = (y * 0.62 + last * 0.38) * g; last = y; b[p] = w; p = (p + 1) % b.length;
    const e = Math.min(1, i / 40) * v * 0.5 * Math.min(1, (SR * 5 - i) / SR); if (s0 + i < 0) continue;
    L[s0 + i] += y * e * (1 - pan * 0.5); R[s0 + i] += y * e * (1 + pan * 0.5);
  }
}
// 尺八：息の混じった、ゆっくり揺れる音
function flute(t, m, dur, v) {
  const s0 = Math.floor(t * SR), n = Math.floor(dur * SR); let ph = 0, bp = 0, bl = 0;
  for (let i = 0; i < n && s0 + i < N; i++) {
    const x = i / SR, env = Math.min(1, x / 0.7) ** 1.5 * Math.min(1, (dur - x) / 1.4) ** 1.5;
    const vib = Math.sin(x * 2 * Math.PI * 4.6) * 0.006 * Math.min(1, Math.max(0, x - 1) / 1.5), bend = -0.035 * Math.exp(-x / 0.18);
    const f = hz(m) * (1 + vib + bend); ph += 2 * Math.PI * f / SR;
    const q = 0.06, F = 2 * Math.sin(Math.PI * f / SR); bl += F * bp; bp += F * ((rnd() * 2 - 1) - bl - q * bp);
    const y = (Math.sin(ph) + 0.22 * Math.sin(ph * 2) + 0.08 * Math.sin(ph * 3) + bp * 0.10) * env * v * 0.11;
    L[s0 + i] += y * 0.9; R[s0 + i] += y * 1.1;
  }
}
// 1拍 = 1秒。[拍, 音, 強さ]
const D3 = 50, G3 = 55, A3 = 57, Bb3 = 58, D4 = 62, Eb4 = 63, G4 = 67, A4 = 69, Bb4 = 70, D5 = 74, Eb5 = 75;
const notes = [[0.5,D3,.7],[1,A3,.6],[1.5,D4,.8],[3,Eb4,.6],[3.5,D4,.7],[5.5,A4,.7],[6.5,Bb4,.5],[7,A4,.6],
 [9,G3,.7],[9.5,D4,.6],[10,G4,.8],[12,A4,.6],[12.5,G4,.5],[13,Eb4,.6],[14,D4,.7],
 [17,D3,.7],[17.5,D4,.6],[18,A4,.7],[19.5,D5,.7],[21,Eb5,.5],[21.5,D5,.6],[23,Bb4,.5],[23.5,A4,.6],
 [25.5,G3,.6],[26,Bb3,.5],[26.5,D4,.6],[28,Eb4,.5],[28.25,D4,.5],[29.5,A3,.7],
 [33,D3,.7],[33.5,A3,.5],[34,Eb4,.5],[34.5,D4,.7],[36.5,G4,.6],[37,A4,.7],[38.5,Bb4,.5],[39,A4,.5],[39.5,G4,.5],[40,Eb4,.6],[41,D4,.7],
 [43.5,A3,.6],[44,D4,.6],[44.5,A4,.7],[46.5,D5,.7],[48,Bb4,.5],[48.5,A4,.6],[50,G4,.5],[50.5,Eb4,.5],[51.5,D4,.7],
 [54,D3,.6],[54.5,A3,.5],[55,D4,.5],[55.5,A4,.4],[57,D5,.35]];
notes.forEach(([t, m, v], i) => koto(t, m, v, ((i * 5) % 7 - 3) / 5));
[[7.5,A4,6,.8],[15,D4+12-12,5,.7],[24,A4,3.5,.8],[29.8,D4,5,.7],[41.5,G4,3,.7],[44,A4,5,.8],[52,D4,6,.7]].forEach(a => flute(...a));
// 部屋の響き。終わりの余韻は頭へ回し、くり返しをつなげる
function hall(x, taps) {
  const out = Float32Array.from(x);
  for (const [d, g] of taps) { const n = Math.floor(d * SR), b = new Float32Array(n); let lp = 0;
    for (let i = 0; i < N * 1.15; i++) { const k = i % N, y = b[i % n]; lp += (y - lp) * 0.32; b[i % n] = (i < N ? x[k] : 0) + lp * g; if (i < N) out[k] += y * 0.11; else out[k] += y * 0.11; } }
  return out;
}
const l = hall(L, [[.0431,.86],[.0577,.85],[.0713,.84],[.0897,.82]]), r = hall(R, [[.0449,.86],[.0559,.85],[.0733,.84],[.0869,.82]]);
let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(l[i]), Math.abs(r[i]));
const o = Buffer.alloc(44 + N * 4); o.write('RIFF'); o.writeUInt32LE(36 + N * 4, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 4, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { o.writeInt16LE(l[i] / m * 26000 | 0, 44 + i * 4); o.writeInt16LE(r[i] / m * 26000 | 0, 46 + i * 4); }
writeFileSync(process.argv[2], o);
