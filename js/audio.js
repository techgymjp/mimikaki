import { CONFIG as C } from './config.js';
const NAMES = ['bgm', 'sara', 'pull', 'hook', 'crack', 'drop', 'tap', 'rustle', 'furin', 'kari1', 'kari2', 'kari3', 'kari4', 'kari5', 'kari6', 'kona', 'gori', 'koku', 'mishi', 'fuwa', 'neiki', 'ngo', 'goro', 'pata', 'koto', 'suzu', 'dosa', 'supo', 'sou'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Sound {
  constructor() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.buf = {};
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.attack.value = 0.002;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(this.ctx.destination);
    this.tone = { rate: 1, cut: 1 }; // 使っている耳かきの音色
    this.tick = 0;
    this.out = { sara: 0, kari: 0, pan: 0, pull: 0 }; // いま鳴らしている内容（確認用）
  }
  // すべて読み込み、すぐ鳴らせる形に開き終えてから戻る
  async load(progress) {
    let done = 0;
    await Promise.all(NAMES.map(async n => {
      const r = await fetch(`sounds/${n}.${n === 'bgm' ? 'mp3' : 'wav'}`);
      if (!r.ok) throw new Error(n);
      const data = await r.arrayBuffer();
      this.buf[n] = await new Promise((ok, ng) => this.ctx.decodeAudioData(data, ok, ng));
      progress(++done / NAMES.length);
    }));
    this.sara = this.loop('sara');
    this.pullLoop = this.loop('pull'); this.kona = this.loop('kona'); this.fuwa = this.loop('fuwa'); this.neiki = this.loop('neiki'); this.goro = this.loop('goro');
    this.ear = this.ctx.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 18000; this.ear.connect(this.master); // 耳の詰まり具合
    this.bgm = this.loop('bgm', this.ear); this.bgm.g.value = C.volume.bgm;
  }
  // open: 0=詰まっている 1=すっきり
  clear(open, time = 0.4) { this.ear.frequency.setTargetAtTime(260 * Math.pow(70, open), this.ctx.currentTime, time); }
  loop(name, to = this.master) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.buf[name]; s.loop = true; g.gain.value = 0;
    s.connect(g).connect(p).connect(to); s.start();
    return { s, g: g.gain, p: p.pan };
  }
  // 画面に触れた瞬間に呼ぶ。音量は急に上げない
  unlock() {
    this.ctx.resume?.().catch(() => {});
    if (this.opened) return;
    this.opened = true;
    const g = this.master.gain, t = this.ctx.currentTime;
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(C.volume.master, t + C.volume.fadeIn);
  }
  music(v) { if (v !== this.bgmTo) { this.bgmTo = v; this.bgm.g.setTargetAtTime(v, this.ctx.currentTime, 0.5); } }
  play(name, { vol = 1, pan = 0, rate = 1, cut = 0, len = 0 } = {}) {
    if (this.ctx.state !== 'running') return;
    if (/^(kari|hook|gori|tap)/.test(name)) { rate *= this.tone.rate; cut *= this.tone.cut; }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.buf[name]; s.playbackRate.value = rate; g.gain.value = vol; p.pan.value = clamp(pan, -1, 1);
    let node = s;
    if (cut) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; s.connect(f); node = f; }
    node.connect(g).connect(p).connect(this.master); if (len) { const t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t + len * 0.4, len * 0.2); s.start(t, Math.random()); s.stop(t + len * 1.6); } else s.start();
  }
  // near: 0..1 近さ / side: かけらのある側 -1..1 / tipPan: 先の位置 / move: 0..1 動きの大きさ
  search(dt, { near, side, tipPan, move, kind, drag = 0 }) {
    const o = this.out, t = this.ctx.currentTime;
    o.sara = move * (1 - 0.8 * near) * C.volume.sara;
    o.kari = near; o.pan = side; o.pull = 0;
    this.sara.g.setTargetAtTime(o.sara, t, 0.04);
    this.sara.p.setTargetAtTime(tipPan * 0.6, t, 0.04);
    this.pullLoop.g.setTargetAtTime(drag * C.volume.pull * 0.8, t, 0.04); this.pullLoop.p.setTargetAtTime(tipPan * 0.5, t, 0.04); this.pullLoop.s.playbackRate.setTargetAtTime(0.75 + drag * 0.4, t, 0.05);
    // 粉は、しゅわしゅわと続く音。ほかは粒で鳴る
    this.kona.g.setTargetAtTime(kind === 'powder' ? near * near * (0.12 + 0.5 * move) : 0, t, 0.05); this.kona.p.setTargetAtTime(side, t, 0.05);
    if (kind === 'powder') { this.tick = 0; return; }
    if (near <= 0) { this.tick = 0; return; }
    // 近いほど、粒が多く、大きく、明るくなる。止まっていても、すぐ近くなら小さく鳴る
    this.tick += dt * near * (2.5 + 5 * near + 20 * move * (0.25 + near));
    if (this.tick >= 1) {
      this.tick = Math.random() * 0.35;
      this.play(kind === 'chip' ? 'koku' : 'kari' + (1 + Math.floor(Math.random() * 6)), {
        vol: C.volume.kari * (0.12 + 0.88 * near * near) * (0.45 + 0.55 * move) * (0.75 + Math.random() * 0.25),
        pan: side, rate: (kind === 'big' ? 0.62 : 0.85) + near * 0.25 + Math.random() * 0.1, cut: 1800 + near * near * 12000,
      });
    }
  }
  // speed: 限度に対する速さ / strain: 割れるまでの近さ 0..1
  pull(dt, { speed, strain, pan }) {
    const t = this.ctx.currentTime;
    this.out = { sara: 0, kari: 0, pan, pull: Math.min(1, speed) };
    this.sara.g.setTargetAtTime(0, t, 0.03); this.kona.g.setTargetAtTime(0, t, 0.03);
    this.pullLoop.g.setTargetAtTime(C.volume.pull * Math.min(1, speed * 1.3), t, 0.04);
    this.pullLoop.p.setTargetAtTime(pan * 0.5, t, 0.04);
    this.pullLoop.s.playbackRate.setTargetAtTime(0.8 + Math.min(speed, 2) * 0.35 + strain * 0.4, t, 0.05);
  }
  puff(move, pan) { const t = this.ctx.currentTime; this.fuwa.g.setTargetAtTime(0.06 + move * 0.5, t, 0.12); this.fuwa.p.setTargetAtTime(pan * 0.8, t, 0.08); }
  purr(v) { this.goro.g.setTargetAtTime(v, this.ctx.currentTime, 0.12); }
  sleep(v, rate = 1) { const t = this.ctx.currentTime; if (!v) this.purr(0); this.neiki.g.setTargetAtTime(v, t, 0.25); this.neiki.s.playbackRate.setTargetAtTime(rate, t, 0.2); }
  quiet() {
    const t = this.ctx.currentTime;
    this.out = { sara: 0, kari: 0, pan: 0, pull: 0 };
    this.sara?.g.setTargetAtTime(0, t, 0.05); for (const l of [this.pullLoop, this.kona, this.fuwa]) l?.g.setTargetAtTime(0, t, 0.05);
  }
}
