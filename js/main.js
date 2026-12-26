import { CONFIG as C } from './config.js';
import { TEXT, LANGS, pickLang } from './i18n.js';
import { Sound } from './audio.js';
import { THREE } from './models.js';
import { Ear, R } from './ear.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { get(k) { try { return localStorage.getItem('mimikaki.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('mimikaki.' + k, v); } catch {} } };
const params = new URLSearchParams(location.search);
const touchDevice = matchMedia('(hover: none), (pointer: coarse)').matches; // スマホやタブレット
const frame = $('frame'), canvas = $('view');

// ---------- 言葉 ----------
let lang = pickLang(), T = TEXT[lang];
function setLang(l) {
  lang = l; T = TEXT[l];
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' || l === 'ur' ? 'rtl' : 'ltr';
  document.title = T.t;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  $('steps').replaceChildren(...steps().map(s => Object.assign(document.createElement('li'), { textContent: s })));
  $('lang').setAttribute('aria-label', T.lg); $('quit').setAttribute('aria-label', T.ti);
}
const steps = () => touchDevice ? [T.c1, T.c2, T.c3] : [T.p1, T.p2, T.p3];
for (const [k, v] of Object.entries(LANGS)) $('lang').add(new Option(v, k));
setLang(lang); $('lang').value = lang;
$('lang').onchange = e => { setLang(e.target.value); store.set('lang', lang); };

// ---------- 画面 ----------
let renderer, sound, ear, screen = 'load', ratio, W = 1, H = 1;
const show = s => { screen = s; document.body.dataset.screen = s; };
const wait = ms => new Promise(r => setTimeout(r, ms));
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  W = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); ear.resize(W / H);
}
let sayTimer, busyUntil = 0;
function say(text, hold = 0) {
  clearTimeout(sayTimer);
  $('say').classList.toggle('on', !!text);
  if (text) $('say').textContent = text;
  if (hold) sayTimer = setTimeout(() => say(hint()), hold);
}
const sayBusy = () => performance.now() < busyUntil;
function tell(text, ms = 1700) { busyUntil = performance.now() + ms; say(text, ms); }
function buzz(p) { try { if (touchDevice) navigator.vibrate?.(p); } catch {} }

// ---------- 客と絵 ----------
const saved = parseInt(params.get('guest') ?? store.get('guest'), 10);
let guest = saved >= 0 && saved < C.guests.length ? saved : 0;
const pics = new Map(), FLAKES = ['a', 'b', 'c', 'h1', 'h2', 'big', 'powder'], tex = {};
function picture(src) { // 読み込んで、すぐ出せる形に開き終えるまで待つ
  if (!pics.has(src)) pics.set(src, new Promise((ok, ng) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => { pics.delete(src); ng(new Error(src)); }; i.src = src; }));
  return pics.get(src);
}
const views = ['room', 'ear', 'canal', 'result'];
const loadGuest = n => Promise.all(views.map(v => picture(`img/${C.guests[n].id}-${v}.webp`)));
async function dress(n) {
  await loadGuest(n);
  for (const v of views) { const e = $('i-' + v), src = `img/${C.guests[n].id}-${v}.webp`; if (e.getAttribute('src') !== src) e.src = src; }
  await Promise.all(views.map(v => $('i-' + v).decode?.().catch(() => {})));
}
function lay(done) { // 懐紙の上に、取れたものを並べる
  const at = (kind, x, y, w, r) => { const i = new Image(); i.src = `img/flake-${kind}.webp`; i.alt = ''; i.style.cssText = `left:${x - w / 2}%;top:${y}%;width:${w}%;transform:translateY(-50%) rotate(${r}deg)`; return i; };
  $('items').replaceChildren(...done.flatMap((s, i) => {
    const x = 30 + i * 18, y = 69.5 - i * 0.7, r = (s.seed % 40) - 20;
    return s.split ? [at('h1', x - 4.5, y - 1.5, 13, r), at('h2', x + 4.5, y + 2, 13, -r)] : [at(pic(s), x, y, s.kind === 'big' ? 22 : s.kind === 'powder' ? 17 : 18, r)];
  }));
}
const pic = p => p.half ? (p.seed % 2 ? 'h1' : 'h2') : p.kind === 'flake' ? 'abc'[p.seed % 3] : p.kind;

// ---------- 1回の遊び ----------
let g = null;
const known = new Set(); // もう分かっている操作は、くり返し教えない
const pointer = { on: false, down: false, mouse: false, x: 0, y: 0 };
const gap = (p, q) => Math.hypot((p.a - q.a) * R, p.z - q.z);
function newGame() {
  const G = C.guests[guest], P = C.place, kinds = [...G.kinds, ...Array(G.chips).fill('chip')], list = [];
  for (let tries = 0; list.length < kinds.length; tries++) {
    if (tries > 60) { list.length = 0; tries = 0; } // 残りを置けない並びになったら、初めから置き直す
    const p = { a: (Math.random() * 2 - 1) * P.angle, z: P.deep + Math.random() * (P.near - P.deep), seed: 1 + Math.floor(Math.random() * 999), group: list.length, kind: kinds[list.length] };
    const need = p.kind === 'chip' ? 1 : C.minGap;
    if (list.every(q => gap(p, q) > (q.kind === 'chip' ? 1 : need))) list.push(p);
  }
  g = { G, list, slots: list.filter(p => p.kind !== 'chip').map(p => ({ seed: p.seed, kind: p.kind, split: false, left: 1 })), done: [], phase: 'search',
    x: 0, y: 0, vy: 0, vx: 0, fresh: true, a: 0, z: -4, speed: 0, still: 0, seated: false, near: 0, kind: '', held: null, strain: 0, stall: 0, bend: 0,
    rub: 0, flinch: 0, jolt: 0, t: 0, over: false, turn: G.turn ? { state: 'sleep', t: G.turn * (0.7 + Math.random() * 0.5) } : null, sway: 0, puff: 0 };
  ear.carry(null); ear.brush(false); drawMarks(); say(hint());
}
function hint() {
  if (!g || g.over) return '';
  if (g.turn && g.turn.state !== 'sleep') return T.tr;
  if (g.phase === 'bonten') return g.puff < 3 ? T.bo : '';
  if (g.phase === 'rock') return T.kb;
  if (g.phase === 'pull') return known.has('pull') ? '' : steps()[2];
  if (g.phase !== 'search') return '';
  if (g.near > 0.45) return g.kind === 'powder' ? (known.has('powder') ? '' : T.kp) : known.has('pull') ? '' : steps()[1];
  return known.has('pull') ? '' : steps()[0];
}
function drawMarks(fresh = -1) {
  $('paper').innerHTML = g.slots.map((s, i) => `<svg viewBox="0 0 36 36" class="${i === fresh ? 'new' : ''}">${s.left ? '<circle cx="18" cy="18" r="5" fill="none" stroke="#f3e6cc" stroke-width="2.5" opacity=".6"/>' : '<circle cx="18" cy="18" r="7" fill="#e0a95c"/>'}</svg>`).join('');
}

function step(dt) {
  g.t += dt; g.jolt = Math.max(0, g.jolt - dt * 2.2);
  if (g.phase === 'lift') return lift(dt);
  if (g.phase === 'wince' || g.phase === 'end') { sound.quiet(); return; }
  if (g.turn && g.phase !== 'bonten') sleeper(dt);
  if (g.phase === 'wince') return;
  if (!pointer.on) { // 指を離した
    if (g.held) letGo();
    g.speed = 0; g.still = 0; g.rub = 0; g.bend *= 0.8; g.fresh = true; g.near = 0; sound.quiet(); return;
  }
  // 指の少し上を、わずかに遅れてついてくる（画面の高さ=1 の単位）
  const tx = pointer.x / H, ty = (pointer.y - (pointer.mouse ? C.mouseOffset : C.fingerOffset)) / H;
  if (g.fresh) { g.fresh = false; g.x = tx; g.y = ty; g.speed = 0; g.vy = g.vx = 0; }
  const k = 1 - Math.exp(-dt / C.follow), ox = g.x, oy = g.y;
  g.x += (tx - g.x) * k; g.y += (ty - g.y) * k;
  const s = 1 - Math.exp(-dt / 0.05), v = Math.hypot(g.x - ox, g.y - oy) / dt;
  g.speed += (v - g.speed) * s; g.vy += ((g.y - oy) / dt - g.vy) * s; g.vx += ((g.x - ox) / dt - g.vx) * s;
  const at = ear.locate(g.x * H / W * 2 - 1, 1 - g.y * 2);
  if (g.phase === 'bonten') bonten(dt, at); else if (g.phase === 'pull') pull(dt, at); else if (g.phase === 'rock') rock(dt); else search(dt, at);
}

function search(dt, at) {
  g.a = at.a; g.z = at.z;
  let best = null, dist = 99;
  for (const p of g.list) { const d = gap(p, g); if (d < dist) { dist = d; best = p; } }
  const n = clamp(1 - (dist - C.catchRadius * 0.5) / (C.hearRadius - C.catchRadius * 0.5), 0, 1), was = g.near > 0.45;
  g.near = n; g.kind = best?.kind || ''; sound.music(C.volume.bgmSearch * (1 - n));
  if (was !== n > 0.45 && !sayBusy()) say(hint());
  const move = clamp(g.speed / 0.3, 0, 1);
  sound.search(dt, { near: n, side: best ? clamp((best.a - g.a) * R / C.panWidth, -1, 1) : 0, tipPan: g.a / 0.95, move, kind: g.kind });

  // 強くこする・壁を押す → くびがしなり、続けると身をすくめる
  const shy = g.G.shy, hard = Math.max(g.speed / C.rubSpeed, g.speed > 0.05 ? at.over / C.pushLimit : 0) * (1 + (shy - 1) * 0.4);
  g.rub = hard > 1 ? g.rub + dt / C.rubTime * Math.min(2, hard) * shy : Math.max(0, g.rub - dt * 2);
  const bend = clamp((hard - 0.45) * 0.9, 0, 1); if (bend > 0.55 && g.bend <= 0.55) sound.play('mishi', { vol: 0.5, pan: g.a / 0.95 });
  g.bend += (bend - g.bend) * Math.min(1, dt * 14);
  if (g.rub >= 1) return flinch();

  // 粉は、押さえずに軽くなでる
  if (best?.kind === 'powder' && dist < C.brushRadius) {
    if (g.speed > C.stillSpeed && g.speed < C.brushMax) best.brushed = (best.brushed || 0) + g.speed * dt / C.brushLength;
    if (best.brushed >= 1) { known.add('powder'); g.held = best; g.list.splice(g.list.indexOf(best), 1); return take(); }
  }
  // 止めて押さえる
  const quiet = g.speed < C.stillSpeed && (!pointer.mouse || pointer.down);
  g.still = quiet ? g.still + dt : 0;
  if (!quiet) g.seated = false;
  if (!g.seated && g.still > (pointer.mouse ? C.seatTimeMouse : C.seatTime)) {
    g.seated = true;
    if (best && dist < C.catchRadius && best.kind === 'chip') { // 木くずだった
      g.list.splice(g.list.indexOf(best), 1); sound.play('koku', { vol: 0.9, rate: 0.8 }); buzz(8); tell(T.ch);
    } else if (best && dist < C.catchRadius && best.kind !== 'powder') {
      g.held = best; g.list.splice(g.list.indexOf(best), 1); g.near = 0; g.strain = 0; g.stall = -C.startGrace; sound.music(0);
      const big = best.kind === 'big' && !best.half;
      ear.carry(tex[pic(best)], best.half ? 0.5 : big ? 0.95 : 0.62);
      if (big && (best.loose || 0) < C.rockTimes) { g.phase = 'rock'; g.edge = g.lo = g.hi = g.x; g.side = 0; g.tilt = 0; sound.play('gori', { vol: 0.8 }); } else { g.phase = 'pull'; sound.play('hook', { vol: 0.8 }); }
      buzz(18); say(hint());
    } else sound.play('tap', { vol: 0.5, pan: g.a / 0.95 });
  }
}

function rock(dt) { // 大物：左右から少しずつ浮かせる
  if (pointer.mouse && !pointer.down) return letGo();
  const p = g.held, d = g.x - g.edge, dir = Math.sign(d);
  g.tilt += (clamp(g.vx / 0.2, -1, 1) - g.tilt) * Math.min(1, dt * 8);
  sound.pull(dt, { speed: clamp(Math.abs(g.vx) / 0.25, 0, 1) * 0.6, strain: 0, pan: g.tilt });
  if (!g.side) { // 最初のひとゆれは、どちら向きでもよい
    g.lo = Math.min(g.lo ?? g.x, g.x); g.hi = Math.max(g.hi ?? g.x, g.x);
    if (g.x - g.lo > C.rockWidth) turnRock(1); else if (g.hi - g.x > C.rockWidth) turnRock(-1);
  } else if (dir === g.side) g.edge = g.x; else if (Math.abs(d) > C.rockWidth) turnRock(dir);
  function turnRock(side) {
    g.side = side; g.edge = g.x;
    if (g.speed > C.rockMax) { p.loose = Math.max(0, (p.loose || 0) - 1); sound.play('tap', { vol: 0.7, pan: side * 0.7 }); return; }
    p.loose = (p.loose || 0) + 1; sound.play('gori', { vol: 0.55 + p.loose * 0.07, pan: side * 0.75, rate: 0.85 + p.loose * 0.07 }); buzz(14);
    if (p.loose >= C.rockTimes) { g.phase = 'pull'; g.strain = 0; g.stall = -C.startGrace; g.tilt = 0; sound.play('hook', { vol: 0.8, rate: 0.75 }); known.delete('pull'); say(hint()); }
  }
}

function pull(dt, at) {
  g.z = Math.max(g.z, at.z); g.a += (at.a - g.a) * Math.min(1, dt * 3);
  const v = Math.max(0, g.vy), rel = v / C.pullLimit;
  g.strain = clamp(g.strain + (rel > 1 ? (rel - 1) / C.strainTime : -2.5) * dt, 0, 1);
  g.bend += (clamp(rel * 0.35 + g.strain * 0.5, 0, 1) - g.bend) * Math.min(1, dt * 10);
  sound.pull(dt, { speed: rel, strain: g.strain, pan: g.a / 0.95 });
  if (g.strain >= 1) return snap();
  if (pointer.mouse && !pointer.down) return letGo();
  const waiting = g.turn && g.turn.state !== 'sleep'; // 寝返りを待つ間は、止まっていてよい
  g.stall = v < C.stallSpeed && !waiting ? g.stall + dt : Math.min(0, g.stall);
  if (g.stall > C.stallTime) return letGo();
  if (g.z >= C.pullExit) { known.add('pull'); take(); }
}
function take() { g.phase = 'lift'; g.liftT = 0; g.dropped = false; g.near = 0; sound.quiet(); buzz([12, 60, 12]); say(''); if (g.held.kind === 'powder') ear.carry(tex.powder, 0.7); }
function letGo() { // 途中で離れた。その場に残る
  const p = g.held; p.a = g.a; p.z = Math.min(g.z, C.pullExit - 0.5); g.list.push(p); g.held = null; g.phase = 'search'; g.seated = true; g.tilt = 0;
  ear.carry(null); sound.quiet(); sound.play('tap', { vol: 0.6 }); tell(T.sl);
}
function snap() {
  const p = g.held, P = C.place; g.held = null; g.phase = 'search'; g.seated = true; sound.quiet(); sound.play(p.half ? 'tap' : 'crack', { vol: 0.8 }); buzz(30);
  const z = clamp(g.z, P.deep, P.near);
  if (p.half) g.list.push({ ...p, a: clamp(g.a + (Math.random() - 0.5), -P.angle, P.angle), z: clamp(z - 0.8, P.deep, P.near) });
  else {
    const s = g.slots[p.group]; s.split = true; s.left = 2;
    for (const k of [0, 1]) g.list.push({ ...p, half: true, kind: 'flake', seed: p.seed * 2 + k, a: clamp(g.a * 0.5 + (k * 2 - 1) * 0.42, -P.angle, P.angle), z: clamp(z - 0.5 - Math.random() * 0.9, P.deep, P.near) });
  }
  ear.carry(null); tell(p.half ? T.sl : T.sp);
}
function lift(dt) {
  g.liftT += dt / 0.95; g.bend *= 0.85; sound.quiet();
  if (g.liftT > 0.6 && !g.dropped) {
    g.dropped = true; const s = g.slots[g.held.group]; s.left--;
    ear.carry(null); sound.play('drop', { vol: 0.8, rate: s.kind === 'big' ? 0.75 : 1 });
    if (!s.left) { g.done.push(s); drawMarks(g.held.group); }
    tell(T.fu, 1500); g.held = null;
  }
  if (g.liftT < 1) return;
  if (g.list.some(p => p.kind !== 'chip')) { g.phase = 'search'; g.fresh = true; g.seated = true; } else {
    g.phase = 'bonten'; g.fresh = true; g.puff = 0; ear.brush(true); sound.sleep(0); sound.music(C.volume.bgm * 0.45); $('i-canal').style.transform = ''; busyUntil = 0; say(hint());
  }
}
function bonten(dt, at) { // 仕上げの梵天。何をしても失敗しない
  g.a = at.a; g.z = at.z; const before = g.puff; g.puff += dt;
  sound.puff(clamp(g.speed / 0.35, 0, 1), g.a / 0.95);
  if (before < 3 && g.puff >= 3) say('');
  if (g.puff >= C.puffTime) { g.done.length = 0; g.done.push(...g.slots); finish(); }
}
function sleeper(dt) { // 若旦那の寝返り。寝息が変わったら、動きを止めて待つ
  const u = g.turn; u.t -= dt;
  if (u.state === 'sleep') { sound.sleep(0.16); if (u.t <= 0 && g.phase !== 'rock') { u.state = 'warn'; u.t = C.turnWarn; sound.play('ngo', { vol: 0.7 }); buzz([20, 80, 20]); busyUntil = 0; say(hint()); } } else if (u.state === 'warn') {
    sound.sleep(0.26, 1.7); g.sway = Math.sin(g.t * 9) * 0.12; if (u.t <= 0) { u.state = 'turn'; u.t = C.turnTime; u.dir = Math.random() < 0.5 ? -1 : 1; sound.sleep(0); sound.play('rustle', { vol: 0.7, rate: 0.7, pan: u.dir * 0.4 }); }
  } else {
    g.sway = u.dir * Math.sin((1 - u.t / C.turnTime) * Math.PI);
    if (u.t <= 0) { g.sway = 0; u.state = 'sleep'; u.t = C.guests[guest].turn * (0.8 + Math.random() * 0.6); say(hint()); } else if (pointer.on && g.speed > C.stillSpeed * 1.6 && u.t < C.turnTime * 0.85) { g.sway = 0; u.state = 'sleep'; u.t = C.guests[guest].turn; if (g.held) { const p = g.held; p.a = g.a; p.z = Math.min(g.z, C.pullExit - 0.5); g.list.push(p); g.held = null; ear.carry(null); } flinch(); }
  }
}
function flinch() {
  g.rub = 0; g.bend = 0; g.flinch++; g.jolt = 1; g.phase = 'wince'; g.near = 0;
  sound.quiet(); sound.play('rustle', { vol: 0.6 }); buzz(45); tell(T.nn, 1500);
  const me = g;
  setTimeout(() => { if (g !== me || g.over) return; if (g.flinch >= C.flinches) finish(true); else { g.phase = 'search'; g.fresh = true; } }, 850);
}
async function finish(early = false) {
  const me = g; g.over = true; g.phase = 'end'; sound.sleep(0);
  await wait(early ? 700 : 500); if (g !== me) return;
  $('shade').classList.add('on'); await wait(480); if (g !== me) return;
  say(''); lay(g.done); ear.brush(false);
  const w = $('words'), split = g.slots.some(s => s.split);
  w.textContent = early ? T.r4 : guest ? T['q' + guest] : split ? T.r2 : T.r1;
  if (early) w.prepend(Object.assign(document.createElement('span'), { textContent: T.r3 }));
  onward = !early; $('next').textContent = early ? T.ag : T.nx; $('again').hidden = early;
  if (!early) store.set('guest', (guest + 1) % C.guests.length);
  show('result'); sound.music(C.volume.bgm); $('shade').classList.remove('on'); sound.play('furin', { vol: 0.35, pan: 0.5 });
}
let onward = false;

// ---------- 動かし続ける（絵だけの画面では、何も計算しない） ----------
let last = 0, slow = 0, count = 0, shifted = '';
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || screen !== 'play' || !g) { last = now; return; }
  const raw = (now - last) / 1000; last = now;
  const dt = clamp(raw, 0.001, 0.05), t = now / 1000;
  step(dt);
  if (raw < 0.2) { // 重い端末では、画面の細かさを自動で下げる
    slow += raw; if (++count === 45) { if (slow / 45 > 0.021 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); } slow = count = 0; }
  }
  const l = g.phase === 'lift' ? clamp(g.liftT / 0.6, 0, 1) : 0, back = g.phase === 'lift' ? clamp((g.liftT - 0.6) / 0.4, 0, 1) : 0;
  const warn = g.turn && g.turn.state !== 'sleep' && g.phase === 'search' ? 0 : g.near;
  ear.setTool(g.a, g.z, g.phase === 'search' ? warn : g.phase === 'pull' ? g.strain * 0.6 : 0, t, { lift: l * l * (3 - 2 * l) * (1 - back * 0.7), bend: g.bend, rock: g.phase === 'rock' ? g.tilt : 0 });
  const j = g.jolt * g.jolt, mv = j > 0.001 || g.sway ? `translate(${(Math.sin(t * 31) * 1.4 * j + g.sway * 2.2).toFixed(2)}%,${(-3 * j).toFixed(2)}%) rotate(${(3 * j + g.sway * 5).toFixed(2)}deg) scale(1.13)` : '';
  if (mv !== shifted) { $('i-canal').style.transform = mv; shifted = mv; }
  renderer.render(ear.scene, ear.camera);
}

// ---------- 操作 ----------
function place(e) { const b = canvas.getBoundingClientRect(); pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top; }
let activeId = null;
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); sound?.unlock();
  if (activeId !== null) return;
  activeId = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch {}
  pointer.mouse = e.pointerType === 'mouse'; pointer.on = pointer.down = true; place(e);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && activeId === null) { pointer.mouse = true; pointer.on = true; place(e); } else if (e.pointerId === activeId) place(e);
});
const up = e => { if (e.pointerId !== activeId) return; activeId = null; pointer.down = false; if (!pointer.mouse) pointer.on = false; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && activeId === null) pointer.on = false; });
for (const n of ['contextmenu', 'touchstart', 'touchmove']) canvas.addEventListener(n, e => e.preventDefault(), { passive: false });
addEventListener('pointerup', () => sound?.unlock()); // タイトルで最初に触れたときから曲を流す

let entering = false;
async function begin() {
  if (entering) return;
  entering = true; g = null; sound.unlock(); sound.play('furin', { vol: 0.4, pan: 0.6 });
  if (screen !== 'title') { $('shade').classList.add('on'); await wait(460); }
  try { await dress(guest); } catch (e) { entering = false; return fail(e); }
  $('who').textContent = T['g' + guest]; show('title'); void $('i-room').offsetWidth;
  $('shade').classList.remove('on'); show('enter');
  loadGuest((guest + 1) % C.guests.length).catch(() => {}); // 次の客の絵を、遊んでいる間に読んでおく
  await wait(1500); $('shade').classList.add('on'); await wait(480);
  entering = false; activeId = null; pointer.on = pointer.down = false; shifted = ''; $('i-canal').style.transform = '';
  show('play'); resize(); newGame(); ear.setTool(0, -4, 0, 0); sound.music(C.volume.bgmSearch); $('shade').classList.remove('on');
}
async function home() {
  g = null; say(''); sound.quiet(); sound.sleep(0); sound.music(C.volume.bgm); const n = parseInt(store.get('guest'), 10); if (screen === 'result' && onward && n >= 0) guest = n;
  try { await dress(guest); } catch {} show('title');
}
$('start').onclick = begin; $('again').onclick = begin; $('home').onclick = home; $('quit').onclick = home;
$('next').onclick = () => { if (entering) return; if (onward) guest = (guest + 1) % C.guests.length; onward = false; begin(); };
$('how').onclick = () => $('howto').showModal();
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// ---------- シェア ----------
const shareText = () => `${guest ? T.sg : T.sx} #techgym\n${C.url}`;
$('share').onclick = async () => {
  if (touchDevice && navigator.share) { try { await navigator.share({ text: shareText() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  $('sharetext').textContent = shareText(); $('copy').textContent = T.cp;
  $('tox').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText());
  $('sharebox').showModal();
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(shareText()); }
  catch { const r = document.createRange(); r.selectNodeContents($('sharetext')); getSelection().removeAllRanges(); getSelection().addRange(r); if (!document.execCommand('copy')) return; }
  $('copy').textContent = T.cd;
};

// ---------- 始まり ----------
$('retry').onclick = () => location.reload();
function fail(e) { console.error(e); $('shade').classList.remove('on'); show('load'); document.querySelector('.bar').hidden = true; $('fail').hidden = false; }
(async () => {
  try {
    const lite = touchDevice;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: lite ? 'default' : 'high-performance', stencil: false });
    renderer.setClearColor(0, 0);
    ratio = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
    ear = new Ear(); sound = new Sound(); resize(); new ResizeObserver(resize).observe(canvas);
    let a = 0, b = 0; const bar = () => { $('bar').style.width = (a * 0.6 + b * 0.4) * 100 + '%'; };
    await Promise.all([sound.load(p => { a = p; bar(); }), dress(guest).then(() => { b += 0.6; bar(); }),
      ...FLAKES.map(async k => { const t = tex[k] = new THREE.Texture(await picture(`img/flake-${k}.webp`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; b += 0.4 / FLAKES.length; bar(); })]);
    // 初めの引っかかりを、ここで済ませる
    for (const k of FLAKES) renderer.initTexture(tex[k]);
    ear.carry(tex.a); ear.brush(true); ear.setTool(0, -4, 0, 0); renderer.render(ear.scene, ear.camera); ear.carry(null); ear.brush(false);
    show('title'); requestAnimationFrame(loop);
  } catch (e) { fail(e); }
})();
document.addEventListener('visibilitychange', () => {
  if (!sound?.opened) return;
  if (document.hidden) { activeId = null; pointer.on = pointer.down = false; sound.ctx.suspend(); } else sound.ctx.resume();
});
if (params.has('debug')) window.__debug = { get g() { return g; }, get sound() { return sound; }, get ear() { return ear; }, get ratio() { return ratio; }, get guest() { return guest; }, finish, C };
