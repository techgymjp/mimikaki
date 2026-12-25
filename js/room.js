// 行灯の明かりの和室。おばあさんが、膝に頭をのせて横になっている
import { THREE, lam, flake, pick, rng } from './models.js';
const ball = (m, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
const arc = (m, r, tube, len, x, y, z, rz) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 18, len), m); o.position.set(x, y, z); o.rotation.z = rz; return o; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export class Room {
  constructor() {
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x120a07);
    this.camera = new THREE.PerspectiveCamera(40, 0.5, 0.1, 60);
    s.add(new THREE.HemisphereLight(0xffe0bd, 0x5a3a3a, 1.15));
    const lamp = new THREE.PointLight(0xffa860, 34, 30, 1.6); lamp.position.set(2.4, 3.6, 0.6); s.add(lamp);
    const front = new THREE.DirectionalLight(0xffd9b0, 0.8); front.position.set(-3, 4, 7); s.add(front);

    // 畳
    const tatami = canvasTex(256, 256, (c, w, h) => { const r = rng(9); c.fillStyle = '#8f8550'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(${r() < .5 ? '60,50,20' : '190,175,110'},${r() * .22})`; c.fillRect(0, y, w, 1); } c.fillStyle = '#26301f'; c.fillRect(0, 0, 12, h); });
    tatami.wrapS = tatami.wrapT = THREE.RepeatWrapping; tatami.repeat.set(3, 4); tatami.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), lam(0xffffff, { map: tatami })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.55; s.add(floor);
    // 障子
    const shoji = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c9b48f'; c.fillRect(0, 0, w, h); c.fillStyle = '#3b2415'; for (let i = 0; i <= 4; i++) c.fillRect(i * w / 4 - 3, 0, 6, h); for (let i = 0; i <= 5; i++) c.fillRect(0, i * h / 5 - 3, w, 6); c.fillRect(0, 0, 12, h); c.fillRect(w - 12, 0, 12, h); });
    shoji.wrapS = THREE.RepeatWrapping; shoji.repeat.set(4, 1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 7), lam(0x7d7068, { map: shoji })); wall.position.set(0, 1.9, -5.5); s.add(wall);

    // 行灯
    const andon = new THREE.Group(), wood = lam(0x2b170c);
    const glow = canvasTex(64, 128, (c, w, h) => { const g = c.createRadialGradient(32, 72, 4, 32, 72, 80); g.addColorStop(0, '#fff2c8'); g.addColorStop(.5, '#ffc46a'); g.addColorStop(1, '#d9803a'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    andon.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 1.1), new THREE.MeshBasicMaterial({ map: glow })));
    for (const x of [-.57, .57]) for (const z of [-.57, .57]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.09, 2.7, .09), wood); b.position.set(x, -.2, z); andon.add(b); }
    for (const y of [-.98, .98]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.26, .09, 1.26), wood); b.position.y = y; andon.add(b); }
    andon.position.set(1.75, 0, -3.2); andon.rotation.y = .4; s.add(andon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,180,90,.55)'); g.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(6, 6, 1); halo.position.set(1.75, .1, -2.6); s.add(halo);

    // 職人の膝（藍の前掛け）
    const indigo = lam(0x2c4468);
    for (const x of [-.75, .6]) { const k = new THREE.Mesh(new THREE.CapsuleGeometry(.72, 3, 6, 20), indigo); k.rotation.x = Math.PI / 2; k.position.set(x, -1.02, -1.3); s.add(k); }

    // おばあさん。まっすぐ立てて作り、横に寝かせる
    this.granny = new THREE.Group(); this.granny.position.set(0, .42, 0); s.add(this.granny);
    const head = this.head = new THREE.Group(), skin = lam(0xeab88c), hair = lam(0xcfcac4), line = lam(0x5a3420), blush = lam(0xf0a08c, { emissive: 0x3a1410 });
    head.add(ball(skin, 1, 0, 0, 0, .9, 1.02, .95));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5), hair); cap.scale.set(.93, 1.06, .99); cap.rotation.x = -.62; cap.position.set(0, .04, -.04); head.add(cap);
    head.add(ball(hair, .42, 0, 1.12, -.55), ball(hair, .82, 0, -.05, -.32, 1, 1, .9));
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.3, 8), lam(0xb03a2a)); pin.rotation.z = 1.35; pin.position.set(0, 1.14, -.5); head.add(pin);
    for (const x of [-.34, .34]) {
      head.add(arc(line, .15, .022, Math.PI * .8, x, -.02, .9, Math.PI * 1.1 ));          // 閉じた目
      head.add(arc(hair, .17, .028, Math.PI * .5, x, .12, .9, Math.PI * .25));             // 眉
      head.add(ball(blush, .16, x * 1.35, -.3, .76, 1, .7, .3));
    }
    head.add(ball(skin, .1, 0, -.17, .95, 1, .9, .9));
    head.add(arc(line, .17, .02, Math.PI * .6, 0, -.38, .87, Math.PI * 1.2));              // 口もと
    // 耳
    const ear = this.ear = new THREE.Group(), inner = lam(0xc98a62);
    ear.add(ball(skin, .3, 0, 0, 0, .95, 1.3, .35));
    const rim = arc(skin, .27, .065, Math.PI * 1.55, 0, .03, .08, -.9); rim.scale.y = 1.3; ear.add(rim);
    ear.add(ball(skin, .13, .02, -.36, .05, 1, 1, .7), ball(inner, .19, .02, .02, .06, .95, 1.35, .35));
    ear.add(ball(lam(0x4a2413), .085, .06, -.03, .13, 1, 1.2, .3), ball(skin, .07, .17, -.05, .11, .8, 1.3, .8));
    ear.position.set(.82, -.06, .2); ear.rotation.y = Math.PI / 2 - .55; ear.scale.setScalar(1.15); head.add(ear);
    head.rotation.set(0, 0, Math.PI / 2); // 右の耳が上
    this.granny.add(head); this.granny.rotation.x = -.22;
    // 体と着物
    const cloth = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#7a4a52'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9b48c'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 12, 3, 0, 7); c.fill(); } });
    cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(5, 4);
    this.body = ball(lam(0xffffff, { map: cloth }), 1.5, 2.75, -.35, -.35, 1.35, .8, .85); s.add(this.body);
    s.add(ball(lam(0xf0e2cc), .5, 1.12, .12, -.1, .55, 1, 1.05));

    // 懐紙と、取れたもの
    this.paper = new THREE.Group(); this.paper.position.set(-.1, -1.5, 2.2); s.add(this.paper);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.3, .03, 1.25), lam(0xfff6e4, { emissive: 0x3a3026 })); this.paper.add(sheet); this.paper.rotation.y = .06;
    this.items = new THREE.Group(); this.paper.add(this.items);
    this.stick = pick(4.2); this.stick.rotation.set(0, 1.35, 0); this.stick.position.set(-1.5, -1.6, 1.35); this.stick.scale.setScalar(.75); s.add(this.stick);
    // 耳の穴の位置と向き。始めるとき、カメラがここへ近づく
    s.updateMatrixWorld(true);
    this.hole = ear.localToWorld(new THREE.Vector3(.06, -.03, .1)); this.above = ear.localToWorld(new THREE.Vector3(.06, -.12, 1.15));
    this.look = new THREE.Vector3(); this.far = new THREE.Vector3(-.5, 3.1, 9.6);
  }
  setItems(list) {
    this.items.clear(); this.paper.visible = !!list;
    (list || []).forEach((it, i) => {
      const n = it.split ? 2 : 1;
      for (let k = 0; k < n; k++) { const m = flake(it.seed + k * 11, n > 1 ? .13 : .2); m.position.set(-.7 + i * .7 + (n > 1 ? (k - .5) * .3 : 0), .07, (k - .5) * (n > 1 ? .22 : 0)); m.rotation.y = it.seed; this.items.add(m); }
    });
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
  // enter: 0 = 部屋、1 = 耳のすぐ上
  update(time, enter) {
    const e = enter * enter * (3 - 2 * enter), breath = Math.sin(time * 1.3);
    this.granny.position.y = .42 + breath * .012; this.body.scale.y = .8 + breath * .014;
    this.camera.position.lerpVectors(this.far, this.above, e);
    this.look.set(.05, this.paper.visible ? -.95 : -.05, -.4).lerp(this.hole, Math.min(1, e * 1.3));
    this.camera.lookAt(this.look);
  }
}
