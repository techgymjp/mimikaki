import { CONFIG as C } from './config.js';
import { TEXT, LANGS, pickLang } from './i18n.js';
import { Sound } from './audio.js';
import { THREE } from './models.js';
import { Ear, R } from './ear.js';
import { Ads, NATIVE, plugin } from './ads.js';
import { APP_VERSION } from './build-info.js';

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
  if (C.picks && $('modes')) drawPicks();
  $('steps').replaceChildren(...steps().map(s => Object.assign(document.createElement('li'), { textContent: s })));
  $('lang').setAttribute('aria-label', T.lg); $('quit').setAttribute('aria-label', T.pa); about();
}
const steps = () => touchDevice ? [T.w1, T.w2, T.w3, T.w4] : [T.wm, T.w1, T.w2, T.w3, T.w4];
for (const [k, v] of Object.entries(LANGS)) $('lang').add(new Option(v, k));
$('lang').onchange = e => { setLang(e.target.value); store.set('lang', lang); };

// ---------- 画面 ----------
let renderer, sound, ear, screen = 'load', ratio, W = 1, H = 1, entering = false;
const show = s => { screen = s; document.body.dataset.screen = s; if (!entering) Ads.banner(s === 'title' || s === 'result'); };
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
  if (text) { const e = $('say'); e.textContent = text; for (let f = 15; f > 10; f--) { e.style.fontSize = f + 'px'; if (e.offsetHeight <= 46) break; } } // 帯からはみ出す長い文は、字を縮める
  if (hold) sayTimer = setTimeout(() => say(hint()), hold);
}
const sayBusy = () => performance.now() < busyUntil;
function tell(text, ms = 1700) { busyUntil = performance.now() + ms; say(text, ms); }
function buzz(p) { try { if (touchDevice) navigator.vibrate?.(p); } catch {} }

// ---------- 客と絵 ----------
const saved = parseInt(params.get('guest') ?? store.get('guest'), 10);
let guest = saved >= 0 && saved < C.guests.length ? saved : 0;
const pics = new Map(), FLAKES = ['a', 'b', 'c', 'h1', 'h2', 'big', 'powder', 'core'], tex = {};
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
function lay() { // 懐紙の上に、取れたものを山に積む
  const at = (kind, x, y, w, r) => { const i = new Image(); i.src = `img/flake-${kind}.webp`; i.alt = ''; i.style.cssText = `left:${x - w / 2}%;top:${y}%;width:${w}%;transform:translateY(-50%) rotate(${r}deg)`; return i; };
  const L = g.got.filter(p => p.kind !== 'chip').sort((p, q) => q.mm - p.mm), e = [];
  L.forEach((p, i) => { const k = Math.sqrt(i / Math.max(8, L.length)), a = i * 2.4; e.push([66.8 - (1 - k) * 2.5 + Math.sin(a) * k * 4.2, at(p.pic, 34 + Math.cos(a) * k * 13, 66.8 - (1 - k) * 2.5 + Math.sin(a) * k * 4.2, 8 + p.mm * 0.9, p.rot * 57)]); });
  e.sort((p, q) => p[0] - q[0]); const n = e.map(q => q[1]);
  if (g.core.out) { const m = g.core.mm, w = 15 + m * 0.3, up = Math.max(0, w - 24) * 0.2; n.push(at('core', 64 - w * 0.26, 67.2 - up, w * 0.62, 20), at('core', 64 + w * 0.02, 66.8 - up, w * 0.56, 130), at('core', 64 + w * 0.28, 66.2 - up, w * 0.44, 250), Object.assign(document.createElement('b'), { textContent: Math.round(m) + 'mm' })); }
  $('items').replaceChildren(...n);
}
// ---------- 花と耳かき ---------- 1回で花4つまで：1=全部取れた 2=崩さなかった 4=びくっとさせなかった 8=大物が30mm以上
let mode = 'guest'; // guest=客の耳 blind=目を閉じて puff=梵天だけ
const bits = id => parseInt(store.get('f.' + id), 10) & 15 || 0, tally = b => (b & 1) + (b >> 1 & 1) + (b >> 2 & 1) + (b >> 3 & 1);
const flowers = () => [...C.guests, C.blind].reduce((s, q) => s + tally(bits(q.id)), 0);
const flower = on => `<svg class="fl${on ? ' on' : ''}" viewBox="-12 -12 24 24">${[0, 72, 144, 216, 288].map(r => `<circle cy="-6" r="4.6" transform="rotate(${r})"/>`).join('')}<circle r="2.4" class="c"/></svg>`;
const row = b => [1, 2, 4, 8].map(k => flower(b & k)).join('');
let held = clamp(parseInt(store.get('pick'), 10) || 0, 0, C.picks.length - 1); if (C.picks[held].need > flowers()) held = 0;
function usePick(i) { held = i; store.set('pick', i); ear?.use(C.picks[i]); if (sound) sound.tone = C.picks[i]; }
const pickArt = p => `<svg class="pk" viewBox="0 0 120 26"><g transform="rotate(-6 60 13)"><path d="M4 9q-3 4 0 8q9 3 15-2L116 16V11L19 11.500q-6-5-15-2.500z" fill="${p.color}" stroke="#2a1a1055"/><path d="M72 9.500h4v8h-4z" fill="${p.node}"/>${p.bands ? `<path d="M34 11.300h12v4.200H34zM100 11h12v5h-12z" fill="${p.node}"/>` : ''}${p.speck ? [30, 38, 47, 55, 64, 82, 93, 104].map((x, i) => `<circle cx="${x}" cy="${12.500 + i % 3}" r="1.200" fill="${p.speck}"/>`).join('') : ''}${p.deco === 'bell' ? '<circle cx="96" cy="19" r="5" fill="#d9a12c"/><path d="M91.500 20h9" stroke="#6a4510"/>' : p.deco === 'paw' ? '<circle cx="96" cy="17" r="6.500" fill="#fff6e6" stroke="#2a1a1033"/><circle cx="96" cy="19" r="2.500" fill="#d98a86"/><circle cx="92.500" cy="14.500" r="1.200" fill="#d98a86"/><circle cx="96" cy="13.500" r="1.200" fill="#d98a86"/><circle cx="99.500" cy="14.500" r="1.200" fill="#d98a86"/>' : ''}</g></svg>`;
function drawPicks() {
  const n = flowers();
  $('sum').innerHTML = `${flower(1)}<b>${n}</b> / 24`;
  $('shelf').replaceChildren(...C.picks.map((p, i) => {
    const b = document.createElement('button'), open = n >= p.need; b.disabled = !open; b.className = i === held ? 'on' : ''; b.setAttribute('aria-pressed', i === held);
    b.innerHTML = open ? pickArt(p) + '<span></span>' : `<span class="need">${flower(0)} ${p.need}</span>`; if (open) b.querySelector('span').textContent = T['k' + i];
    b.onclick = () => { usePick(i); sound.unlock(); sound.play('hook', { vol: 0.7 }); if (p.deco === 'bell') sound.play('suzu', { vol: 0.8 }); drawPicks(); }; return b;
  }));
  $('tiles').replaceChildren(...[...C.guests, C.blind].map((q, i) => {
    const b = document.createElement('button'), dark = q === C.blind; if (!dark && screen === 'modes') b.style.backgroundImage = `url(img/${q.id}-room.webp)`; b.className = dark ? 'dark' : '';
    b.innerHTML = `<span></span><i>${row(bits(q.id))}</i>`; b.firstChild.textContent = dark ? T.bl : T['g' + q.n];
    b.onclick = () => { mode = dark ? 'blind' : 'guest'; if (!dark) guest = i; begin(); }; return b;
  }));
}
function about() { // アプリ版だけ：遊び方のいちばん下に、版の番号、プライバシーポリシー、広告の設定
  if (!NATIVE) return;
  let e = $('about'); if (!e) { e = document.createElement('p'); e.id = 'about'; $('howto').append(e); }
  const a = Object.assign(document.createElement('a'), { href: lang === 'ja' ? 'https://techgym.jp/privacy-policy/' : 'https://techgym.jp/privacy-policy-en/', target: '_blank', rel: 'noopener', textContent: T.pv });
  e.replaceChildren(a); if (Ads.privacy) e.append(Object.assign(document.createElement('button'), { textContent: T.as, onclick: () => Ads.options() })); e.append(Object.assign(document.createElement('small'), { textContent: APP_VERSION }));
}
setLang(lang); $('lang').value = lang;

// ---------- 1回の遊び ---------- かき出す（sweep）→ 奥の大物をゆらす（rock）→ 引き抜く（pull）→ 仕上げの梵天（bonten）
let g = null;
const known = new Set(); // もう分かっている操作は、くり返し教えない
const pointer = { on: false, down: false, mouse: false, x: 0, y: 0 };
const gap = (p, q) => Math.hypot((p.a - q.a) * R, p.z - q.z), rand = (a, b) => a + (b - a) * Math.random();
const load = () => g.load.reduce((s, p) => s + p.mm, 0);
function newGame() {
  shut();
  const G = mode === 'blind' ? C.blind : mode === 'puff' ? { pieces: 0, powder: 0, chips: 0, hitch: 0, shy: 1 } : C.guests[guest], P = C.place, list = [];
  const kinds = [...Array(G.pieces).fill('flake').fill('powder', 0, G.powder), ...Array(G.chips).fill('chip')];
  kinds.forEach(kind => { // 奥ほど多い。すき間の取れる所を探し、なければ重なってよい
    let p; for (let i = 0; i < 40; i++) { p = { a: rand(-P.angle, P.angle), z: P.deep + (P.near - P.deep) * Math.random() ** 1.35 }; if (list.every(q => gap(p, q) > P.gap)) break; }
    const mm = kind === 'chip' ? 1 : kind === 'powder' ? 2 : 2 + Math.floor(Math.random() ** 1.5 * 6);
    list.push({ ...p, kind, mm, rot: rand(0, 6.28), size: kind === 'powder' ? 0.95 : kind === 'chip' ? 0.4 : 0.52 + mm * 0.055, pic: kind === 'powder' ? 'powder' : kind === 'chip' ? 'chip' : ['a', 'b', 'c', 'h1', 'h2'][Math.floor(Math.random() * 5)] });
  });
  const every = G.turn || G.purr;
  g = { G, list, count: G.pieces, load: [], got: [], total: 0, broken: 0, open: false, first: mode === 'guest' && !store.get('taught4'), lost: 0, undone: 0, safe: null, paused: false,
    core: mode === 'puff' ? null : { a: rand(-0.45, 0.45), z: C.coreZ, loose: 0, mm: C.coreBase, hitch: Array.from({ length: G.hitch }, (_, i) => ({ z: C.coreZ + (C.pullExit - C.coreZ) * (i + 1 + rand(-0.2, 0.2)) / (G.hitch + 1) - C.hitchLong / 2 })) },
    phase: 'sweep', x: 0, y: 0, vy: 0, vx: 0, fresh: true, a: 0, z: -4, speed: 0, still: 0, seated: false, near: 0, kind: '', strain: 0, stall: 0, bend: 0, tilt: 0,
    rub: 0, flinch: 0, jolt: 0, t: 0, over: false, turn: every ? { state: 'sleep', t: every * rand(0.7, 1.2) } : null, sway: 0, puff: 0, lim: 0, streak: 0, tick: 0 };
  ear.fill(list, tex); ear.core(g.core && { ...g.core, k: 0 }); ear.brush(false); busyUntil = 0; sound.clear(mode === 'puff' ? 1 : 0, 0.1); light(mode === 'puff' ? 1 : 0); strip();
  if (mode === 'puff') { g.phase = 'bonten'; ear.brush(true); }
  if (mode === 'blind') tell(T.bd, 3500); else say(hint());
}
const light = k => { $('i-canal').style.filter = `brightness(${(0.86 + k * 0.26).toFixed(2)})`; }; // 詰まりが取れるほど明るくなる
function hint() {
  if (!g || g.over) return '';
  if (g.turn && g.turn.state !== 'sleep' && g.phase !== 'bonten') return g.G.purr ? T.ct : T.tr;
  if (g.phase === 'bonten') return g.puff < 3 ? (mode === 'puff' ? T.bt : T.bo) : '';
  if (g.phase === 'rock') return T.kb;
  if (g.phase === 'pull') return known.has('core') ? '' : T.wz;
  if (g.phase !== 'sweep') return '';
  if (g.open) return known.has('core') && g.lost < C.lostTime ? '' : g.near > 0.6 ? T.w3 : T.wo;
  if (known.has('scoop') && g.lost < C.lostTime) return '';
  return g.load.length || g.z < -4.6 ? T.w2 : pointer.mouse || !touchDevice ? T.wm : T.w1;
}
let shown = '';
function strip() { // 下の帯：取れた量と、速さの目盛り
  const n = g.phase === 'pull' || g.big && !g.core.out ? Math.round(g.core.mm) : g.load.length ? load() : g.total, on = !g.big && g.phase !== 'lift' && (g.phase === 'pull' || g.load.length);
  const html = mode === 'puff' ? '' : `<b class="${on ? 'on' : ''}">${n}</b><small>mm</small>`; if (html !== shown) $('paper').innerHTML = shown = html;
  $('meter').hidden = !on || mode === 'blind'; if (!on) return;
  const full = g.phase === 'pull' ? C.coreLimit * 1.7 : 0.75, lim = g.lim || full, pc = v => clamp(v / full, 0, 1) * 100 + '%';
  $('zone').style.left = pc(g.phase === 'pull' ? lim * C.coreSweet : 0); $('zone').style.right = 100 - clamp(lim / full, 0, 1) * 100 + '%';
  $('zone').className = g.phase === 'pull' ? 'gold' : ''; $('needle').style.left = pc(g.phase === 'pull' ? Math.max(0, g.vy) : g.speed); $('meter').classList.toggle('hot', g.strain > 0.15);
}

function step(dt) {
  g.t += dt; g.jolt = Math.max(0, g.jolt - dt * 2.2);
  if (g.phase === 'lift') return lift(dt);
  if (g.phase === 'offer') return offer(dt);
  if (g.phase === 'wince' || g.phase === 'end' || g.phase === 'ad') { sound.quiet(); return; }
  if (g.turn && g.phase !== 'bonten') sleeper(dt);
  if (g.phase === 'wince') return;
  if (!pointer.on) { // 指を離した
    if (g.phase === 'rock' || g.phase === 'pull') letGo(); else if (g.load.length) putDown();
    g.speed = 0; g.still = 0; g.seated = false; g.rub = 0; g.bend *= 0.8; g.fresh = true; g.near = 0; sound.quiet(); return;
  }
  // 指の少し上を、わずかに遅れてついてくる（画面の高さ=1 の単位）
  const tx = pointer.x / H, ty = (pointer.y - (pointer.mouse ? C.mouseOffset : C.fingerOffset)) / H;
  if (g.fresh) { g.fresh = false; g.x = tx; g.y = ty; g.speed = 0; g.vy = g.vx = 0; }
  const k = 1 - Math.exp(-dt / C.follow), ox = g.x, oy = g.y;
  g.x += (tx - g.x) * k; g.y += (ty - g.y) * k;
  const s = 1 - Math.exp(-dt / 0.05), v = Math.hypot(g.x - ox, g.y - oy) / dt;
  g.speed += (v - g.speed) * s; g.vy += ((g.y - oy) / dt - g.vy) * s; g.vx += ((g.x - ox) / dt - g.vx) * s;
  const at = ear.locate(g.x * H / W * 2 - 1, 1 - g.y * 2);
  if (g.phase === 'bonten') bonten(dt, at); else if (g.phase === 'pull') pull(dt, at); else if (g.phase === 'rock') rock(dt); else sweep(dt, at);
}

function sweep(dt, at) {
  const wall = g.core.z, hit = at.z < wall; // 奥は大物でふさがっている
  if (hit && !g.hit && g.speed > 0.15) sound.play('tap', { vol: 0.45, rate: 0.8 });
  g.hit = hit; g.a = at.a; g.z = Math.max(at.z, wall);
  const held = !pointer.mouse || pointer.down, core = g.open ? g.core : null;
  let best = null, dist = 99, n = 0;
  for (const p of g.list) { const d = gap(p, g); if (d < dist) { dist = d; best = p; } }
  if (best) n = clamp(1 - (dist - 0.2) / (C.hearRadius - 0.2), 0, 1) * (core ? 0.3 : 0.85);
  let side = best ? best.a - g.a : 0, kind = best?.kind || '';
  if (core) { const d = gap(core, g), m = clamp(1 - (d - C.catchRadius * 0.4) / (C.hearCore - C.catchRadius * 0.4), 0, 1); if (m > Math.min(n, 0.12)) { n = m; side = core.a - g.a; kind = 'big'; } }
  g.near = n; g.kind = kind; const lost = g.lost; g.lost = n > 0.35 || g.load.length ? 0 : g.lost + dt;

  // 手前へ動かすと、触れたかけらがさじに乗る
  if (held && g.vy > C.scoopSpeed) for (const p of g.list.filter(p => gap(p, g) < C.scoopRadius)) {
    g.list.splice(g.list.indexOf(p), 1); g.load.push(p); const i = g.load.length, pan = clamp(g.a / 0.95, -1, 1); buzz(9);
    if (p.kind === 'chip') { sound.play('koku', { vol: 0.9, rate: 0.85, pan }); tell(T.ch, 900); }
    else if (p.kind === 'powder') sound.play('kona', { vol: 0.5, rate: 1.1, pan, len: 0.35 });
    else { sound.play(i % 3 ? 'kari' + (1 + i % 6) : 'hook', { vol: 0.75 + p.mm * 0.03, rate: 0.82 + Math.min(i, 12) * 0.045, pan }); }
    if (i === 1) say(hint());
  }
  // 乗せすぎて速く動かすと、崩れる
  const mm = load(); g.lim = mm ? Math.max(C.loadLimit[2], C.loadLimit[0] - mm * C.loadLimit[1]) : 0;
  const rel = mm ? g.speed / g.lim : 0; g.strain = clamp(g.strain + (rel > 1 ? (rel - 1) / C.loadStrain : -2.5) * dt, 0, 1);
  if (rel > 0.95 && g.t > (g.creak || 0)) { g.creak = g.t + 0.5; sound.play('mishi', { vol: 0.5, pan: g.a / 0.95 }); }
  if (g.strain >= 1) return crumble();
  sound.search(dt, { near: n, side: clamp(side * R / C.panWidth, -1, 1), tipPan: g.a / 0.95, move: clamp(g.speed / 0.3, 0, 1), kind, drag: mm ? clamp(rel, 0, 1) * Math.min(1, 0.4 + mm / 40) : 0 });
  if ((lost < C.lostTime && g.lost >= C.lostTime || g.near > 0.6 !== g.was || g.z < -4.6 !== g.in) && !sayBusy()) say(hint());
  g.was = g.near > 0.6; g.in = g.z < -4.6;

  // 強くこする・壁を押す → くびがしなり、続けると身をすくめる
  const shy = g.G.shy, hard = Math.max(g.speed / C.rubSpeed, g.speed > 0.05 && !hit ? at.over / C.pushLimit : 0) * (1 + (shy - 1) * 0.4);
  g.rub = hard > 1 ? g.rub + dt / C.rubTime * Math.min(2, hard) * shy : Math.max(0, g.rub - dt);
  const bend = clamp((hard - 0.45) * 0.9 + Math.min(0.4, mm / 60), 0, 1); if (hard > 1 && g.bend <= 0.55 && bend > 0.55) sound.play('mishi', { vol: 0.5, pan: g.a / 0.95 });
  g.bend += (bend - g.bend) * Math.min(1, dt * 14);
  if (g.rub >= 1) return flinch();

  if (g.load.length && g.z >= C.pullExit) return dump();
  // 大物は、いちばん響く所で止めて押さえる
  const quiet = g.speed < C.stillSpeed && held; g.still = quiet ? g.still + dt : 0; if (!quiet) g.seated = false;
  if (!g.seated && g.still > (pointer.mouse ? C.seatTimeMouse : C.seatTime)) {
    g.seated = true;
    if (core && gap(core, g) < C.catchRadius) {
      g.near = 0; g.strain = 0; g.stall = -C.startGrace; core.a = g.a; buzz(18);
      if (core.loose < C.rockTimes) { g.phase = 'rock'; g.edge = g.lo = g.hi = g.x; g.side = 0; g.tilt = 0; sound.play('gori', { vol: 0.8 }); } else startPull();
      say(hint());
    } else if (core && g.z < -5.4) sound.play('tap', { vol: 0.6, pan: g.a / 0.95 });
  }
}
function startPull() { g.phase = 'pull'; g.strain = 0; g.stall = -C.startGrace; g.tilt = 0; g.streak = 0; g.lim = C.coreLimit; sound.play('hook', { vol: 0.8, rate: 0.75 }); }
function putDown() { // さじを離した。その場に置いておく
  for (const p of g.load) { p.a = clamp(g.a + rand(-0.25, 0.25), -C.place.angle, C.place.angle); p.z = clamp(g.z - rand(0, 0.5), C.place.deep, C.pullExit - 0.35); g.list.push(p); }
  g.load.length = 0; g.strain = 0; sound.play('tap', { vol: 0.5 });
}
function crumble() { // 崩れた。ばらばらと奥へ戻る
  for (const p of g.load) { p.a = clamp(g.a + rand(-0.5, 0.5), -C.place.angle, C.place.angle); p.z = clamp(g.z - rand(0.3, 1.8), C.place.deep, C.place.near); g.list.push(p); }
  g.load.length = 0; g.strain = 0; g.broken++; sound.quiet(); sound.play('crack', { vol: 0.8 }); sound.play('dosa', { vol: 0.35, rate: 1.2 }); buzz(30); tell(T.wf);
}
function dump() { // 手前まで来た。懐紙の上へ
  g.phase = 'lift'; g.liftT = 0; g.dropped = false; g.near = 0; g.lost = 0; sound.quiet(); known.add('scoop'); buzz([12, 60, 12]);
  if (C.picks[held].deco === 'bell') sound.play('suzu', { vol: 0.7 });
}

function rock(dt) { // 大物：左右から少しずつ浮かせる
  if (pointer.mouse && !pointer.down) return letGo();
  const p = g.core, d = g.x - g.edge, dir = Math.sign(d);
  g.tilt += (clamp(g.vx / 0.2, -1, 1) - g.tilt) * Math.min(1, dt * 8);
  sound.pull(dt, { speed: clamp(Math.abs(g.vx) / 0.25, 0, 1) * 0.6, strain: 0, pan: g.tilt });
  if (!g.side) { // 最初のひとゆれは、どちら向きでもよい
    g.lo = Math.min(g.lo, g.x); g.hi = Math.max(g.hi, g.x);
    if (g.x - g.lo > C.rockWidth) turnRock(1); else if (g.hi - g.x > C.rockWidth) turnRock(-1);
  } else if (dir === g.side) g.edge = g.x; else if (Math.abs(d) > C.rockWidth) turnRock(dir);
  function turnRock(side) {
    g.side = side; g.edge = g.x;
    if (g.speed > C.rockMax) { p.loose = Math.max(0, p.loose - 1); sound.play('tap', { vol: 0.7, pan: side * 0.7 }); return; }
    p.loose++; sound.play('gori', { vol: 0.55 + p.loose * 0.07, pan: side * 0.75, rate: 0.85 + p.loose * 0.07 }); buzz(14); ear.crumbs(p.a + side * 0.3, C.coreZ + 0.5);
    if (p.loose >= C.rockTimes) { startPull(); say(hint()); }
  }
}

function pull(dt, at) { // 大物を引き抜く。割れるぎりぎりの速さほど、長くつながって出てくる
  const p = g.core;
  g.z = Math.max(g.z, Math.min(at.z, g.z + dt * 3)); g.a += (at.a * 0.5 - g.a) * Math.min(1, dt * 3);
  let slow = false;
  for (const h of p.hitch) {
    if (!h.warn && g.z > h.z - C.hitchWarn) { h.warn = true; sound.play('mishi', { vol: 0.95 }); buzz([8, 30, 8]); tell(T.wh, 1100); }
    if (g.z > h.z - 0.12 && g.z < h.z + C.hitchLong) slow = true;
    if (!h.done && g.z >= h.z + C.hitchLong) { h.done = true; p.mm += 2; g.streak += 3; sound.play('gori', { vol: 0.7, rate: 1.15 }); buzz(14); }
  }
  g.lim += (C.coreLimit * (slow ? C.hitchSlow : 1) - g.lim) * Math.min(1, dt * 7);
  const v = Math.max(0, g.vy), rel = v / g.lim;
  g.strain = clamp(g.strain + (rel > 1 ? (rel - 1) / C.strainTime : -2.5) * dt, 0, 1);
  g.bend += (clamp(rel * 0.45 + g.strain * 0.5, 0, 1) - g.bend) * Math.min(1, dt * 10);
  sound.pull(dt, { speed: rel, strain: g.strain, pan: g.a / 0.95 });
  if (rel >= C.coreSweet && rel <= 1.05) { // 金色の速さ。ぺりぺり、と音が上がっていく
    p.mm += v * dt * C.coreGrow; g.tick += v * dt;
    if (g.tick > 0.02) { g.tick = 0; g.streak++; sound.play('kari' + (1 + g.streak % 6), { vol: 0.8, rate: 0.8 + Math.min(g.streak, 24) * 0.028, pan: g.a / 0.95 }); if (g.streak % 3 === 0) buzz(6); }
  } else { p.mm += v * dt * C.coreSlow; if (rel < 0.35) g.streak = 0; }
  p.z = g.z; p.a = g.a;
  if (g.strain === 0) g.safe = { mm: p.mm, z: p.z, a: p.a, hitch: p.hitch.map(h => ({ ...h })) }; // 割れる前の形
  if (g.strain >= 1) { // 途中で割れた。少し奥へもどる
    p.mm = Math.max(C.coreBase - 3, p.mm * 0.6); p.z = Math.max(C.coreZ, g.z - 0.5); p.a = clamp(p.a, -0.45, 0.45); if (g.load.length) putDown(); g.phase = 'sweep'; g.seated = true; g.strain = 0; g.broken++;
    sound.quiet(); sound.play('crack', { vol: 0.9 }); buzz(30); ear.crumbs(p.a, g.z); tell(T.wf); if (g.safe && g.undone < C.undoMax && Ads.rewardReady) { g.phase = 'offer'; g.offerT = 0; } return;
  }
  if (pointer.mouse && !pointer.down) return letGo();
  const waiting = g.turn && g.turn.state !== 'sleep'; // 寝返りを待つ間は、止まっていてよい
  g.stall = v < C.stallSpeed && !waiting ? g.stall + dt : Math.min(0, g.stall);
  if (g.stall > C.stallTime) return letGo();
  if (g.z >= C.pullExit) out();
}
// アプリ版だけ：大物が割れたら、少し待ってから下の帯で案内する。広告を最後まで見ると、割れる前に戻る
function offer(dt) {
  sound.quiet(); g.near = 0; g.fresh = true; g.offerT += dt;
  if ($('offer').hidden && g.offerT > C.undoWait) { say(''); $('offer').hidden = false; $('play').classList.add('ask'); }
  $('offer').style.setProperty('--left', clamp(1 - (g.offerT - C.undoWait) / C.undoTime, 0, 1));
  if (g.offerT > C.undoWait + C.undoTime) decline();
}
function shut() { $('offer').hidden = true; $('play').classList.remove('ask'); }
function decline() { shut(); if (g?.phase !== 'offer') return; g.phase = 'sweep'; g.fresh = true; g.seated = true; busyUntil = 0; say(hint()); }
$('skip').onclick = decline;
$('undo').onclick = async () => {
  if (g?.phase !== 'offer') return;
  const me = g; g.phase = 'ad'; shut(); const seen = await Ads.reward(); if (g !== me) return;
  g.phase = 'offer';
  if (seen) { Object.assign(g.core, g.safe); g.core.z = Math.min(g.core.z, C.pullExit - 0.5); g.broken--; g.undone++; sound.play('koto', { vol: 0.5 }); }
  decline();
};
function letGo() { // 途中で離れた。その場に残る
  if (g.load.length) putDown();
  g.phase = 'sweep'; g.seated = true; g.tilt = 0; g.core.z = Math.min(g.core.z, C.pullExit - 0.5); sound.quiet(); sound.play('tap', { vol: 0.6 }); tell(T.sl);
}
function out() { // すぽっ。残りのかけらも、いっしょに出てくる
  known.add('core'); store.set('taught4', 1); g.phase = 'lift'; g.big = true; g.liftT = 0; g.dropped = false; g.near = 0; g.strain = 0;
  g.load.push(...g.list.splice(0)); sound.quiet(); sound.sleep(0); sound.play('supo', { vol: 1 }); sound.play('sou', { vol: 0.8 }); sound.clear(1, 0.5); sound.music(C.volume.bgm * 0.7); buzz([40, 40, 90]); light(1);
  busyUntil = 0; tell(`${Math.round(g.core.mm)}mm ${T.wg}`, 2600);
}
function lift(dt) {
  g.liftT += dt / (g.big ? 2 : 0.7); g.bend *= 0.85; if (!g.big) sound.quiet();
  if (g.liftT > 0.6 && !g.dropped) {
    g.dropped = true; const n = g.load.length, mm = load(); g.got.push(...g.load); g.load.length = 0; g.total += mm + (g.big ? Math.round(g.core.mm) : 0);
    sound.play('dosa', { vol: clamp(0.35 + n * 0.08, 0, 0.95), rate: 1.12 - Math.min(n, 12) * 0.02 }); ear.drop();
    if (g.big) { g.core.out = true; ear.core(null); [1, 4 / 3, 3 / 2, 2].forEach((r, i) => setTimeout(() => sound.play('koto', { vol: 0.5, rate: r }), 250 + i * 150)); }
    else {
      tell(`+${mm}mm` + (n > 4 ? ' ' + T.ok : ''), 1300); if (n > 4) sound.play('koto', { vol: 0.5, rate: n > 7 ? 3 / 2 : 1 });
      const left = g.list.filter(p => p.kind !== 'chip').length / g.count; sound.clear(0.35 * (1 - left), 0.6); light(0.4 * (1 - left));
      if (!g.open && left <= C.coreAt) { g.open = true; g.lost = 0; setTimeout(() => { if (g?.phase === 'sweep') { sound.play('gori', { vol: 0.7, rate: 0.7, pan: g.core.a }); tell(T.wo, 3000); } }, 1300); }
    }
  }
  if (g.liftT < 1) return;
  if (g.big) { g.phase = 'bonten'; g.fresh = true; g.puff = 0; ear.brush(true); $('i-canal').style.transform = ''; busyUntil = 0; say(hint()); } else { g.phase = 'sweep'; g.fresh = true; g.seated = true; }
}
function bonten(dt, at) { // 仕上げの梵天。何をしても失敗しない
  g.a = at.a; g.z = at.z; const before = g.puff; g.puff += dt;
  sound.puff(clamp(g.speed / 0.35, 0, 1), g.a / 0.95);
  if (before < 3 && g.puff >= 3) say('');
  if (g.puff >= C.puffTime && mode !== 'puff') finish();
}
function sleeper(dt) { // 若旦那の寝返りと、猫の耳。寝息やゴロゴロが変わったら、動きを止めて待つ
  const u = g.turn, cat = g.G.purr, every = cat || g.G.turn, long = cat ? C.purrTime : C.turnTime; u.t -= dt;
  const calm = () => { g.sway = 0; u.state = 'sleep'; u.t = every * (0.8 + Math.random() * 0.6); };
  if (u.state === 'sleep') {
    if (cat) sound.purr(0.3); else sound.sleep(0.16);
    if (u.t <= 0 && g.phase !== 'rock') { u.state = 'warn'; u.t = cat ? C.purrWarn : C.turnWarn; if (cat) sound.purr(0); else sound.play('ngo', { vol: 0.7 }); buzz([20, 80, 20]); busyUntil = 0; say(hint()); }
  } else if (u.state === 'warn') {
    if (!cat) sound.sleep(0.26, 1.7); g.sway = Math.sin(g.t * (cat ? 30 : 9)) * (cat ? 0.05 : 0.12);
    if (u.t <= 0) { u.state = 'turn'; u.t = long; u.dir = Math.random() < 0.5 ? -1 : 1; sound.sleep(0); if (cat) sound.play('pata', { vol: 0.7, pan: u.dir * 0.4 }); else sound.play('rustle', { vol: 0.7, rate: 0.7, pan: u.dir * 0.4 }); }
  } else {
    const k = 1 - u.t / long; g.sway = cat ? u.dir * Math.sin(k * Math.PI * 5) * (1 - k) * 0.55 : u.dir * Math.sin(k * Math.PI);
    if (u.t <= 0) {
      calm();
      if (cat && g.list.length) { const P = C.place; for (const p of g.list) { const o = { a: p.a, z: p.z }; for (let i = 0; i < 20; i++) { p.a = clamp(o.a + (Math.random() - 0.5) * C.purrShift, -P.angle, P.angle); p.z = clamp(o.z + (Math.random() - 0.5) * 2 * C.purrShift, P.deep, P.near); if (g.list.every(q => q === p || gap(p, q) > 0.45)) break; } } tell(T.mv); } else say(hint());
    } else if (pointer.on && g.speed > C.stillSpeed * 1.6 && k > 0.15) { calm(); if (g.load.length) putDown(); g.core.z = Math.min(g.core.z, C.pullExit - 0.5); flinch(true); }
  }
}
function flinch(moved = false) {
  if (g.load.length) putDown();
  g.rub = 0; g.bend = 0; g.flinch++; g.jolt = 1; g.phase = 'wince'; g.near = 0;
  const left = C.flinches - g.flinch;
  sound.quiet(); sound.play('rustle', { vol: 0.6 }); buzz(45); tell(moved || !left ? T.nn : T.fl.replace('{n}', left), 2000);
  const me = g;
  setTimeout(() => { if (g !== me || g.over) return; if (!left) finish(true); else { g.phase = 'sweep'; g.fresh = true; } }, 850);
}
async function finish(early = false) {
  const me = g; g.over = true; g.phase = 'end'; sound.sleep(0);
  await wait(early ? 700 : 500); if (g !== me) return;
  $('shade').classList.add('on'); await wait(480); if (g !== me) return;
  say(''); lay(); ear.brush(false);
  const w = $('words'), split = g.broken > 0, big = Math.round(g.core.mm), best = parseInt(store.get('mm.' + g.G.id), 10) || 0, record = !early && big > best;
  if (record) store.set('mm.' + g.G.id, big);
  const n = mode === 'blind' ? 0 : C.guests[guest].n;
  w.textContent = early ? (n === 4 ? '' : T.r4) : n ? T['q' + n] : split ? T.r2 : T.r1;
  if (early) w.prepend(Object.assign(document.createElement('span'), { textContent: T.r3 }));
  // 花をつける。増えて、新しい耳かきが届いたら、すぐ持ち替える
  const got = early ? 0 : 1 | (split ? 0 : 2) | (g.flinch ? 0 : 4) | (big >= C.coreGoal ? 8 : 0), before = flowers(); store.set('f.' + g.G.id, bits(g.G.id) | got);
  const now = flowers(), fresh = C.picks.map((p, i) => i).filter(i => C.picks[i].need > before && C.picks[i].need <= now), next = C.picks.find(p => p.need > now);
  $('score').innerHTML = [T.s1, T.s2, T.s3, T.s4].map((t, i) => `<li class="${got >> i & 1 ? 'on' : ''}" style="--i:${i}">${flower(got >> i & 1)}<span>${t}</span></li>`).join('');
  $('gift').classList.toggle('new', !!fresh.length); $('gift').textContent = undos('　') + (record && best ? T.wr + ' ' + big + 'mm　' : '') + (fresh.length ? T.nw + fresh.map(i => T['k' + i]).join(lang === 'ja' || lang === 'zh-Hant' ? '・' : ', ') : next ? T.lf.replace('{n}', next.need - now) : `${T.pk} ${C.picks.length}/${C.picks.length}`);
  if (fresh.length) usePick(fresh.at(-1)); drawPicks();
  onward = !early && mode === 'guest'; $('next').textContent = onward ? T.nx : T.ag; $('again').hidden = !onward;
  if (onward) store.set('guest', (guest + 1) % C.guests.length);
  show('result'); sound.clear(1); sound.music(C.volume.bgm); $('shade').classList.remove('on'); sound.play('furin', { vol: 0.35, pan: 0.5 });
  if (fresh.length) setTimeout(() => { if (screen === 'result') [1, 4 / 3, 3 / 2, 2].forEach((r, i) => setTimeout(() => sound.play('koto', { vol: 0.5, rate: r }), i * 140)); }, 900);
}
let onward = false;
const undos = end => g?.undone ? T.rc.replace('{n}', g.undone) + end : '';

// ---------- 動かし続ける（絵だけの画面では、何も計算しない） ----------
let last = 0, slow = 0, count = 0, shifted = '';
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || screen !== 'play' || !g || g.paused) { last = now; return; }
  const raw = (now - last) / 1000; last = now;
  const dt = clamp(raw, 0.001, 0.05), t = now / 1000;
  step(dt);
  if (raw < 0.2) { // 重い端末では、画面の細かさを自動で下げる
    slow += raw; if (++count === 45) { if (slow / 45 > 0.021 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); } slow = count = 0; }
  }
  const l = g.phase === 'lift' ? clamp(g.liftT / 0.6, 0, 1) : 0, back = g.phase === 'lift' ? clamp((g.liftT - 0.6) / 0.4, 0, 1) : 0;
  const near = g.phase === 'sweep' ? (g.open && !(g.turn && g.turn.state !== 'sleep') ? (g.kind === 'big' ? g.near : 0) : 0) + g.strain * 0.7 : g.phase === 'pull' ? g.strain * 0.7 : 0;
  ear.setTool(g.a, g.z, clamp(near, 0, 1), t, { lift: l * l * (3 - 2 * l) * (1 - back * 0.7), bend: g.bend, rock: g.phase === 'rock' ? g.tilt : 0 });
  if (g.core && !g.core.out) ear.core({ ...g.core, k: g.phase === 'pull' || g.big ? 1 : 0, tilt: g.phase === 'rock' ? g.tilt : 0, lift: l, strain: g.strain, t });
  ear.carryAll(g.load, t); if (g.phase !== 'end') strip();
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
addEventListener('pointerup', () => { if (!g?.paused) sound?.unlock(); }); // タイトルで最初に触れたときから曲を流す

async function begin() {
  if (entering) return;
  entering = true; Ads.banner(false); const ad = Ads.inter(); if (ad) await ad; g = null; sound.unlock(); sound.play('furin', { vol: 0.4, pan: 0.6 });
  if (screen !== 'title') { $('shade').classList.add('on'); await wait(460); }
  try { await dress(guest); } catch (e) { entering = false; return fail(e); }
  $('who').textContent = mode === 'blind' ? T.bl : mode === 'puff' ? T.br : T['g' + C.guests[guest].n]; document.body.dataset.mode = mode; show('title'); void $('i-room').offsetWidth;
  $('shade').classList.remove('on'); show('enter');
  if (mode === 'guest') loadGuest((guest + 1) % C.guests.length).catch(() => {}); // 次の客の絵を、遊んでいる間に読んでおく
  await wait(1500); $('shade').classList.add('on'); await wait(480);
  entering = false; activeId = null; pointer.on = pointer.down = false; shifted = ''; $('i-canal').style.transform = '';
  show('play'); resize(); newGame(); ear.setTool(0, -4, 0, 0); sound.music(mode === 'puff' ? C.volume.bgm * 0.45 : C.volume.bgmSearch); $('shade').classList.remove('on');
}
async function home() {
  if (entering) return;
  if (screen !== 'modes') { entering = true; const ad = Ads.inter(); if (ad) await ad; entering = false; }
  g = null; shut(); if (sound.opened) sound.ctx.resume(); say(''); sound.quiet(); sound.sleep(0); sound.clear(1); sound.music(C.volume.bgm); const n = parseInt(store.get('guest'), 10); if (screen === 'result' && onward && n >= 0) guest = n;
  try { await dress(guest); } catch {} show('title');
}
$('start').onclick = () => { mode = 'guest'; begin(); }; $('pick').onclick = () => { show('modes'); drawPicks(); }; $('puff').onclick = () => { mode = 'puff'; begin(); };
$('coll').onclick = () => { drawPicks(); $('picks').showModal(); }; $('back').onclick = home; $('again').onclick = begin; $('home').onclick = home; $('quit').onclick = pause;
$('next').onclick = () => { if (entering) return; if (onward) guest = (guest + 1) % C.guests.length; onward = false; begin(); };
// ---------- ひと休み ----------
function pause() {
  if (screen !== 'play' || entering || !g || g.paused || g.over || g.phase === 'ad') return;
  g.paused = true; activeId = null; pointer.on = pointer.down = false; sound.quiet(); if (sound.opened) sound.ctx.suspend(); Ads.banner(true); $('pause').showModal();
}
let leaving = false;
async function resume() { // ひと休みの画面が閉じたら、続きから
  const me = g; if (!me?.paused) return;
  if (leaving) { leaving = false; return home(); }
  Ads.banner(false); const ad = Ads.inter(); if (ad) await ad;
  if (sound.opened) sound.ctx.resume(); if (g === me) { me.paused = false; me.fresh = true; if (document.hidden) pause(); }
}
$('pause').onclose = resume;
$('leave').onclick = () => { leaving = true; $('pause').close(); };
$('how').onclick = () => { $('howto').showModal(); $('howto').scrollTop = 0; };
$('howto').onclose = () => { Ads.inter(); }; // 遊び方からタイトルへ戻るとき
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// ---------- シェア ----------
const shareText = () => `${guest || mode !== 'guest' ? T.sg : T.sx}${undos('') && ` (${undos('')})`} #techgym\n${C.url}`;
$('share').onclick = async () => {
  if (plugin('Share')) { try { await plugin('Share').share({ text: shareText() }); } catch {} return; } // アプリでは Android の共有メニュー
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
    ear.fill([], tex); ear.core({ a: 0, z: -6, loose: 0, mm: 10, k: 0 }); ear.brush(true); ear.setTool(0, -4, 0, 0); renderer.render(ear.scene, ear.camera); ear.brush(false); ear.core(null);
    usePick(held); show('title'); requestAnimationFrame(loop);
  } catch (e) { fail(e); }
})();
document.addEventListener('visibilitychange', () => {
  if (!sound?.opened) return;
  if (document.hidden) { pause(); activeId = null; pointer.on = pointer.down = false; sound.ctx.suspend(); } else if (!g?.paused && !Ads.showing) sound.ctx.resume();
});
// Android の戻るボタン：開いている画面を閉じる → 遊んでいればひと休み → 選ぶ画面ならタイトルへ → それ以外は終了
plugin('App')?.addListener('backButton', () => {
  const d = document.querySelector('dialog[open]');
  if (d) d.close(); else if (entering || Ads.showing) return; else if (screen === 'play') pause(); else if (screen === 'modes') home(); else plugin('App').exitApp();
});
Ads.start(on => { if (!sound?.opened) return; if (on) { if (!document.hidden && !g?.paused) sound.ctx.resume(); } else sound.ctx.suspend(); }).then(about);
if (params.has('debug')) window.__debug = { get g() { return g; }, get sound() { return sound; }, get ear() { return ear; }, get ratio() { return ratio; }, get guest() { return guest; }, get mode() { return mode; }, finish, say, C }; // @web-only
