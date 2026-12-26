import { CONFIG as C } from './config.js';
import { TEXT, LANGS, pickLang } from './i18n.js';
import { Sound } from './audio.js';
import { THREE } from './models.js';
import { Ear, R, NEAR } from './ear.js';
import { Room } from './room.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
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
$('lang').onchange = e => { setLang(e.target.value); try { localStorage.setItem('mimikaki.lang', lang); } catch {} };

// ---------- 画面 ----------
let renderer, sound, ear, room, screen = 'load', ratio, W = 1, H = 1;
const show = s => { screen = s; document.body.dataset.screen = s; };
const wait = ms => new Promise(r => setTimeout(r, ms));
function resize() {
  const w = frame.clientWidth, h = frame.clientHeight;
  if (!w || !h) return;
  W = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
  ear.resize(W / H); room.resize(W / H);
}
let sayTimer;
function say(text, hold = 0) {
  clearTimeout(sayTimer);
  $('say').classList.toggle('on', !!text);
  if (text) $('say').textContent = text;
  if (hold) sayTimer = setTimeout(() => say(hint()), hold);
}

// ---------- 1回の遊び ----------
let g = null, learned = 0;
const pointer = { on: false, down: false, mouse: false, x: 0, y: 0 };
function newGame() {
  const list = [], P = C.place;
  for (let tries = 0; list.length < C.pieces; tries++) {
    if (tries > 60) { list.length = 0; tries = 0; } // 残りを置けない並びになったら、初めから置き直す
    const p = { a: (Math.random() * 2 - 1) * P.angle, z: P.deep + Math.random() * (P.near - P.deep), seed: 1 + Math.floor(Math.random() * 999), group: list.length };
    if (list.every(q => gap(p, q) > C.minGap)) list.push(p);
  }
  g = { list, slots: list.map(p => ({ seed: p.seed, split: false, left: 1 })), done: [], phase: 'search', x: 0, y: 0, vx: 0, vy: 0, fresh: true,
    a: 0, z: -4, speed: 0, still: 0, seated: false, near: 0, held: null, strain: 0, stall: 0, rub: 0, flinch: 0, jolt: 0, t: 0, over: false };
  ear.carry(null); drawPaper(); say(hint());
}
const gap = (p, q) => Math.hypot((p.a - q.a) * R, p.z - q.z);
const hint = () => !g || g.over || learned >= 2 ? '' : g.phase === 'pull' ? steps()[2] : g.phase === 'search' ? (g.near > 0.45 ? steps()[1] : steps()[0]) : '';
function buzz(p) { try { if (touchDevice) navigator.vibrate?.(p); } catch {} }

function drawPaper(fresh = -1) {
  const shape = (seed, cx, r) => { let d = ''; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, k = r * (0.75 + 0.35 * Math.abs(Math.sin(seed * (i + 1) * 1.7))); d += (i ? 'L' : 'M') + (cx + Math.cos(a) * k).toFixed(1) + ' ' + (18 + Math.sin(a) * k * .8).toFixed(1); } return `<path d="${d}Z" fill="#b98545" stroke="#8a5c2a"/>`; };
  $('paper').innerHTML = g.slots.map((s, i) => `<svg viewBox="0 0 36 36" class="${i === fresh ? 'new' : ''}">${s.left ? '<circle cx="18" cy="18" r="5" fill="none" stroke="#f3e6cc" stroke-width="2.5" opacity=".6"/>' : s.split ? shape(s.seed, 10, 7) + shape(s.seed + 3, 26, 7) : shape(s.seed, 18, 13)}</svg>`).join('');
}

function step(dt) {
  g.t += dt; g.jolt = Math.max(0, g.jolt - dt * 2.2);
  if (g.phase === 'lift') return lift(dt);
  if (g.phase !== 'search' && g.phase !== 'pull') { sound.quiet(); return; }
  if (!pointer.on) { // 指を離した
    if (g.phase === 'pull') letGo();
    g.speed = 0; g.still = 0; g.rub = 0; g.fresh = true; g.near = 0; sound.quiet(); return;
  }
  // 指の少し上を、わずかに遅れてついてくる（画面の高さ=1 の単位）
  const tx = pointer.x / H, ty = (pointer.y - (pointer.mouse ? C.mouseOffset : C.fingerOffset)) / H;
  if (g.fresh) { g.fresh = false; g.x = tx; g.y = ty; g.speed = 0; g.vy = 0; }
  const k = 1 - Math.exp(-dt / C.follow), ox = g.x, oy = g.y;
  g.x += (tx - g.x) * k; g.y += (ty - g.y) * k;
  const s = 1 - Math.exp(-dt / 0.05), v = Math.hypot(g.x - ox, g.y - oy) / dt;
  g.speed += (v - g.speed) * s; g.vy += ((g.y - oy) / dt - g.vy) * s;
  const at = ear.locate(g.x * H / W * 2 - 1, 1 - g.y * 2);
  if (g.phase === 'pull') pull(dt, at); else search(dt, at);
}

function search(dt, at) {
  g.a = at.a; g.z = at.z;
  let best = null, dist = 99;
  for (const p of g.list) { const d = gap(p, g); if (d < dist) { dist = d; best = p; } }
  const n = clamp(1 - (dist - C.catchRadius * 0.5) / (C.hearRadius - C.catchRadius * 0.5), 0, 1), was = g.near > 0.45;
  g.near = n; sound.music(C.volume.bgmSearch * (1 - n));
  if (was !== n > 0.45 && !sayBusy()) say(hint());
  const move = clamp(g.speed / 0.3, 0, 1);
  sound.search(dt, { near: n, side: best ? clamp((best.a - g.a) * R / C.panWidth, -1, 1) : 0, tipPan: g.a / 0.95, move });

  // 強くこする・壁を押す
  const hard = Math.max(g.speed / C.rubSpeed, g.speed > 0.05 ? at.over / C.pushLimit : 0);
  g.rub = hard > 1 ? g.rub + dt / C.rubTime * Math.min(2, hard) : Math.max(0, g.rub - dt * 2);
  if (g.rub >= 1) return flinch();

  // 止めて押さえる
  const quiet = g.speed < C.stillSpeed && (!pointer.mouse || pointer.down);
  g.still = quiet ? g.still + dt : 0;
  if (!quiet) g.seated = false;
  if (!g.seated && g.still > (pointer.mouse ? C.seatTimeMouse : C.seatTime)) {
    g.seated = true;
    if (best && dist < C.catchRadius) {
      g.held = best; g.list.splice(g.list.indexOf(best), 1); g.phase = 'pull';
      g.strain = 0; g.stall = -C.startGrace; g.near = 0; g.pullA = g.a;
      ear.carry(best); sound.music(0); sound.play('hook', { vol: 0.8 }); buzz(18); say(hint());
    } else sound.play('tap', { vol: 0.5, pan: g.a / 0.95 });
  }
}
let busyUntil = 0;
const sayBusy = () => performance.now() < busyUntil;
function tell(text, ms = 1700) { busyUntil = performance.now() + ms; say(text, ms); }

function pull(dt, at) {
  g.z = Math.max(g.z, at.z); g.a += (at.a - g.a) * Math.min(1, dt * 3);
  const v = Math.max(0, g.vy), rel = v / C.pullLimit;
  g.strain = clamp(g.strain + (rel > 1 ? (rel - 1) / C.strainTime : -2.5) * dt, 0, 1);
  sound.pull(dt, { speed: rel, strain: g.strain, pan: g.a / 0.95 });
  if (g.strain >= 1) return snap();
  if (pointer.mouse && !pointer.down) return letGo();
  g.stall = v < C.stallSpeed ? g.stall + dt : Math.min(0, g.stall);
  if (g.stall > C.stallTime) return letGo();
  if (g.z >= C.pullExit) { // 取れた
    g.phase = 'lift'; g.liftT = 0; g.dropped = false; sound.quiet(); buzz([12, 60, 12]); say('');
  }
}
function letGo() { // 途中で離れた。その場に残る
  const p = g.held; p.a = g.a; p.z = Math.min(g.z, C.pullExit - 0.5); g.list.push(p); g.held = null; g.phase = 'search'; g.seated = true;
  ear.carry(null); sound.quiet(); sound.play('tap', { vol: 0.6 }); tell(T.sl);
}
function snap() {
  const p = g.held; g.held = null; g.phase = 'search'; g.seated = true; sound.quiet(); sound.play(p.half ? 'tap' : 'crack', { vol: 0.8 }); buzz(30);
  const z = clamp(g.z, C.place.deep, C.place.near);
  if (p.half) g.list.push({ ...p, a: clamp(g.a + (Math.random() - 0.5), -C.place.angle, C.place.angle), z: clamp(z - 0.8, C.place.deep, C.place.near) });
  else {
    const s = g.slots[p.group]; s.split = true; s.left = 2;
    for (const k of [-1, 1]) g.list.push({ ...p, half: true, seed: p.seed + k, a: clamp(g.a * 0.5 + k * 0.42, -C.place.angle, C.place.angle), z: clamp(z - 0.5 - Math.random() * 0.9, C.place.deep, C.place.near) });
  }
  ear.carry(null); tell(p.half ? T.sl : T.sp);
}
function lift(dt) {
  g.liftT += dt / 0.95; sound.quiet();
  if (g.liftT > 0.6 && !g.dropped) {
    g.dropped = true; const s = g.slots[g.held.group]; s.left--;
    ear.carry(null); sound.play('drop', { vol: 0.8 });
    if (!s.left) { learned++; g.done.push(s); drawPaper(g.held.group); }
    tell(T.fu, 1500); g.held = null;
  }
  if (g.liftT >= 1) { if (g.list.length) { g.phase = 'search'; g.fresh = true; g.seated = true; } else finish(); }
}
function flinch() {
  g.rub = 0; g.flinch++; g.jolt = 1; g.phase = 'wince'; g.near = 0;
  sound.quiet(); sound.play('rustle', { vol: 0.6 }); buzz(45); tell(T.nn, 1500);
  const me = g;
  setTimeout(() => { if (g !== me || g.over) return; if (g.flinch >= C.flinches) finish(true); else { g.phase = 'search'; g.fresh = true; } }, 850);
}
async function finish(early = false) {
  const me = g; g.over = true; g.phase = 'end';
  await wait(early ? 700 : 900); if (g !== me) return;
  $('shade').classList.add('on'); await wait(480); if (g !== me) return;
  say(''); room.setItems(g.done); enter = 0;
  const w = $('words');
  w.textContent = early ? T.r4 : g.slots.some(s => s.split) ? T.r2 : T.r1;
  if (early) w.prepend(Object.assign(document.createElement('span'), { textContent: T.r3 }));
  show('result'); sound.music(C.volume.bgm); $('shade').classList.remove('on'); sound.play('furin', { vol: 0.35, pan: 0.5 });
}

// ---------- 動かし続ける ----------
let enter = 0, entering = false, last = 0, slow = 0, count = 0, drawn = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const inPlay = screen === 'play';
  if (!inPlay && !entering && now - drawn < 31) return; // 遊んでいない画面は毎秒30枚まで
  drawn = now;
  const raw = (now - last) / 1000; last = now;
  const dt = clamp(raw, 0.001, 0.05), t = now / 1000;
  if (inPlay) {
    step(dt);
    if (raw < 0.2) { // 重い端末では、画面の細かさを自動で下げる
      slow += raw; if (++count === 45) { if (slow / 45 > 0.021 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); } slow = count = 0; }
    }
    const l = g.phase === 'lift' ? clamp(g.liftT / 0.6, 0, 1) : 0, back = g.phase === 'lift' ? clamp((g.liftT - 0.6) / 0.4, 0, 1) : 0;
    const e = (l * l * (3 - 2 * l)) * (1 - back * 0.7);
    ear.setTool(g.a, g.z, g.phase === 'search' ? g.near : g.phase === 'pull' ? g.strain * 0.6 : 0, t, e);
    const j = g.jolt * g.jolt; ear.world.position.set(Math.sin(t * 31) * 0.05 * j, 0.22 * j, 0); ear.world.rotation.z = 0.09 * j;
    renderer.render(ear.scene, ear.camera);
  } else {
    if (entering) enter = Math.min(1, enter + dt / 1.5);
    room.update(t, enter); renderer.render(room.scene, room.camera);
  }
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
async function begin() {
  if (entering) return;
  sound.unlock(); sound.play('furin', { vol: 0.4, pan: 0.6 });
  document.body.dataset.screen = 'enter'; enter = 0; entering = true; room.setItems(null);
  await wait(1150); $('shade').classList.add('on'); await wait(480);
  entering = false; activeId = null; pointer.on = pointer.down = false; newGame(); show('play'); $('shade').classList.remove('on');
}
function home() { g = null; say(''); sound.quiet(); sound.music(C.volume.bgm); enter = 0; room.setItems(null); show('title'); }
$('start').onclick = begin; $('again').onclick = begin; $('home').onclick = home; $('quit').onclick = home;
$('how').onclick = () => $('howto').showModal();
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// ---------- シェア ----------
const shareText = () => `${T.sx} #techgym\n${C.url}`;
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
(async () => {
  try {
    const lite = touchDevice;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: lite ? 'default' : 'high-performance', stencil: false });
    ratio = Math.min(devicePixelRatio || 1, lite ? 1.4 : 2);
    ear = new Ear(lite); room = new Room(); room.setItems(null); sound = new Sound();
    resize(); new ResizeObserver(resize).observe(frame);
    await sound.load(p => { $('bar').style.width = p * 100 + '%'; });
    room.update(0, 0); renderer.compile(room.scene, room.camera); renderer.compile(ear.scene, ear.camera);
    ear.setTool(0, -4, 0, 0); renderer.render(ear.scene, ear.camera); // 初めの引っかかりを、ここで済ませる
    show('title'); requestAnimationFrame(loop);
  } catch (e) { console.error(e); document.querySelector('.bar').hidden = true; $('fail').hidden = false; }
})();
document.addEventListener('visibilitychange', () => {
  if (!sound?.opened) return;
  if (document.hidden) { activeId = null; pointer.on = pointer.down = false; sound.ctx.suspend(); } else sound.ctx.resume();
});
if (params.has('debug')) window.__debug = { get g() { return g; }, get sound() { return sound; }, get ear() { return ear; }, get ratio() { return ratio; }, renderer: () => renderer, room: () => room, finish, C };
