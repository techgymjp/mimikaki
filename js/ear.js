// 耳の中。背景は作っておいた絵で、ここでは動く耳かきだけを重ねて描く。
// 形とカメラは tools/render-parts.py と同じ（半径2の筒を、高さ1.7から下向き42度、縦の画角62度で見る）
import { THREE, pick, charm, puffTexture, shadowTexture } from './models.js';
export const R = 2, CAM_Y = 1.7, NEAR = -2.3, DEEP = -7.6, WALL = 0.95;

export class Ear {
  constructor() {
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0x140803, 3.2, 10.5);
    this.camera = new THREE.PerspectiveCamera(62, 0.5, 0.1, 14);
    this.camera.position.set(0, CAM_Y, 0); this.camera.rotation.x = -42 * Math.PI / 180;
    this.scene.add(new THREE.HemisphereLight(0xffcf9a, 0x4a2410, 0.85));
    const lamp = new THREE.PointLight(0xffb469, 17, 12, 1.5); lamp.position.set(0.9, 1.25, 0.4); this.scene.add(lamp);
    const g = pick(9);
    this.tool = new THREE.Group(); this.tool.scale.setScalar(1.15); this.scene.add(this.tool);
    this.stick = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 42, specular: 0x5a3a1c }));
    this.dark = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c0400, transparent: true, opacity: 0.3, depthWrite: false, fog: false })); // 壁に落ちる影
    this.dark.position.set(-0.16, -0.13, -0.06); this.dark.renderOrder = -1; this.tool.add(this.dark, this.stick);
    const sprite = (map, size, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, ...o })); s.scale.set(size, size, 1); return s; };
    this.blob = sprite(shadowTexture(), 0.8, { opacity: 0.6, fog: false }); this.blob.renderOrder = -2; this.scene.add(this.blob);
    this.heap = new THREE.Group(); this.plug = new THREE.Group(); this.bits = []; this.scene.add(this.heap, this.plug); this.flat = new THREE.PlaneGeometry(1, 1); this.mats = {};
    this.puff = sprite(puffTexture(), 1.75, { depthTest: false }); this.puff.renderOrder = 2; this.puff.visible = false; this.scene.add(this.puff);
    this.grip = new THREE.Vector3(1.1, -0.2, 2.2); this.v = new THREE.Vector3(); this.size = 0.6;
  }
  use(style) { // 耳かきを持ち替える
    const g = pick(9, style); this.stick.geometry.dispose(); this.stick.geometry = this.dark.geometry = g; this.stick.material.shininess = style.shine || 42; this.stick.material.specular.set(style.shine ? 0x9a8a78 : 0x5a3a1c);
    this.stick.updateMorphTargets(); this.dark.updateMorphTargets();
    if (this.deco) this.tool.remove(this.deco); this.deco = style.deco ? charm(style.deco) : null; if (this.deco) this.tool.add(this.deco);
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(); }
  // 画面の位置（-1..1）→ 筒の床の位置。over は、壁や奥の向こうへ指が出ている量（画面の高さ=1）
  locate(nx, ny) {
    const d = this.v.set(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const A = d.x * d.x + d.y * d.y, B = CAM_Y * d.y, K = CAM_Y * CAM_Y - R * R;
    let t = (-B + Math.sqrt(B * B - A * K)) / A, z = d.z * t, a;
    if (z < DEEP || d.y > -0.05) { z = DEEP; t = DEEP / d.z; a = Math.asin(Math.max(-1, Math.min(1, d.x * t / R))); }
    else a = Math.atan2(d.x * t, -(CAM_Y + d.y * t));
    z = Math.min(NEAR, z); a = Math.max(-WALL, Math.min(WALL, a));
    const s = this.project(a, z), dx = (nx - s.x) / 2 * this.camera.aspect, dy = Math.max(0, (ny - s.y) / 2);
    return { a, z, over: Math.hypot(dx, dy) };
  }
  point(a, z, out = new THREE.Vector3()) { return out.set(Math.sin(a) * (R - 0.06), -Math.cos(a) * (R - 0.06), z); }
  project(a, z) { const s = this.point(a, z).project(this.camera); return { x: s.x, y: s.y }; }
  // lift: 0 = 壁に触れている、1 = 手前へ持ち上げた / bend: くびのしなり 0..1 / rock: 大物の傾き
  setTool(a, z, tremble, time, { lift = 0, bend = 0, rock = 0 } = {}) {
    const p = this.point(a, z, this.tool.position), f = 38 + tremble * 90, k = tremble * tremble;
    this.blob.position.copy(p); this.blob.material.opacity = 0.6 * (1 - lift);
    p.x += Math.sin(time * f) * 0.05 * k; p.y += Math.abs(Math.sin(time * f * 1.31)) * 0.05 * k;
    p.lerp(this.v.set(0.1, 0.1, -2.6), lift); p.y -= bend * 0.05;
    this.tool.lookAt(this.grip); this.tool.rotation.z += a * 0.6 + rock * 0.25; this.dark.visible = lift < 0.3;
    this.stick.morphTargetInfluences[0] = this.dark.morphTargetInfluences[0] = bend;
    this.puff.position.copy(p); this.puff.position.y += 0.35; this.puff.material.rotation = Math.sin(time * 2) * 0.08 + a * 0.4;
    const s = 1.75 * (1 + Math.sin(time * 5) * 0.015); this.puff.scale.set(s * (1 + tremble * 0.12), s * (1 - tremble * 0.1), 1);
  }
  // ---- 溜まったもの ---- かけらは薄い板。壁に貼りつく向きに置き、下に影を敷く
  mat(name, dark = 0) {
    const map = this.tex[name === 'chip' ? 'h1' : name], key = name + dark;
    return this.mats[key] ||= new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, alphaTest: 0.05, color: dark ? 0x120500 : name === 'chip' ? 0xffd9a0 : 0xe8c79a, opacity: dark ? 0.5 : 1, fog: !dark });
  }
  piece(name, size) { const m = new THREE.Group(), top = new THREE.Mesh(this.flat, this.mat(name)), low = new THREE.Mesh(this.flat, this.mat(name, 1)); low.position.set(-0.05 / size, -0.07 / size, -0.02); low.renderOrder = 9; top.renderOrder = 10; m.add(low, top); m.scale.setScalar(size); return m; }
  lay(p) { // 壁に貼りつける
    const m = p.mesh; this.point(p.a, p.z, m.position); this.v.set(-Math.sin(p.a), Math.cos(p.a), 0.9).add(m.position); m.lookAt(this.v); m.rotateZ(p.rot); m.scale.setScalar(p.size);
    const o = 10 + (p.z + 8) * 4; m.children[1].renderOrder = o; m.children[0].renderOrder = o - 1; p.at = `${p.a},${p.z}`;
  }
  fill(list, tex) { this.tex = tex; this.heap.clear(); this.bits.length = 0; this.list = list; for (const p of list) { p.mesh = this.piece(p.pic, p.size); this.heap.add(p.mesh); this.lay(p); } }
  // さじの上に積む。壁にもどったものは、置き直す
  carryAll(load, t) {
    const b = this.tool.position; load.forEach((p, i) => {
      const m = p.mesh, r = 0.1 + 0.085 * Math.sqrt(i), a = i * 2.4 + 0.6; this.v.set(b.x + Math.cos(a) * r * 1.5, b.y + 0.12 + Math.sin(a) * r * 0.55 + i * 0.012, b.z + 0.05 + Math.sin(a) * r * 0.4);
      if (p.at) p.at = ''; m.position.lerp(this.v, 0.35); m.lookAt(this.camera.position); m.rotateZ(p.rot + a); m.scale.setScalar(p.size * 0.86); m.children[0].renderOrder = 60 + i * 2; m.children[1].renderOrder = 61 + i * 2;
    });
    for (const p of this.list || []) if (p.at !== `${p.a},${p.z}` && !load.includes(p)) this.lay(p);
    for (let i = this.bits.length; i--;) { const q = this.bits[i]; q.v.y -= 0.12; q.m.position.addScaledVector(q.v, 0.016); q.m.rotateZ(0.12); if (++q.n > 45) { this.scene.remove(q.m); this.bits.splice(i, 1); } }
  }
  drop() { for (const m of [...this.heap.children]) if (m.children[1].renderOrder >= 60) this.heap.remove(m); }
  crumbs(a, z) { for (let i = 0; i < 7; i++) { const m = this.piece('h' + (1 + i % 2), 0.12 + Math.random() * 0.12); this.point(a, z, m.position).y += 0.5; m.lookAt(this.camera.position); this.scene.add(m); this.bits.push({ m, n: 0, v: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.6 + Math.random(), 0.8 + Math.random()) }); } }
  // 奥をふさぐ大物。k=1 で引き出されている間は、先について来て、後ろに長くつながる
  core(o) {
    const G = this.plug; G.visible = !!o; if (!o) { this.tail?.forEach(m => { m.visible = false; }); return; }
    if (!G.children.length) {
      this.lump = this.piece('core', 1); this.lump.children[0].renderOrder = 2; this.lump.children[1].renderOrder = 3; G.add(this.lump);
      this.tail = Array.from({ length: 7 }, (_, i) => { const m = this.piece('core', 0.9); m.children[0].renderOrder = 44 - i * 2; m.children[1].renderOrder = 45 - i * 2; this.scene.add(m); return m; });
    }
    const k = o.k, L = o.loose / 5, p = this.tool.position, grow = Math.min(1.4, o.mm / 26);
    this.lump.lookAt(this.camera.position); this.lump.children[0].renderOrder = k ? 46 : 2; this.lump.children[1].renderOrder = k ? 47 : 3;
    if (k) { G.position.set(p.x, p.y + 0.36, p.z - 0.05); G.scale.setScalar(1.25 + grow * 0.35); this.lump.rotateZ(Math.sin(o.t * 40) * 0.05 * o.strain + p.x * 0.3); }
    else { const u = Math.min(1, Math.max(0, (o.z + 6.25) / 1.5)); G.position.set(Math.sin(o.a) * 1.6 * u + (o.tilt || 0) * 0.12, -0.2 - u * 1.2 + L * 0.05, o.z - 0.5 + L * 0.3); G.scale.setScalar(4.7 - u * 3); this.lump.rotateZ((o.tilt || 0) * 0.08); }
    this.tail.forEach((m, i) => { const on = k && o.mm > 9 + i * 4; m.visible = !!on; if (!on) return; const f = (i + 1) / 7; m.position.set(p.x * (1 - f * 0.4) + Math.sin(i * 1.9) * 0.08, p.y + 0.3 - f * 0.1 - (o.lift || 0) * f * 0.9, p.z - 0.42 * (i + 1)); m.lookAt(this.camera.position); m.rotateZ(i * 1.3); m.scale.setScalar(1.2 - f * 0.45); });
  }
  brush(on) { this.puff.visible = on; this.blob.scale.setScalar(on ? 1.9 : 0.8); }
}
