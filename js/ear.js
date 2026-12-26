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
    this.load = sprite(null, 0.6, { depthTest: false }); this.load.renderOrder = 3; this.load.visible = false; this.scene.add(this.load);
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
    this.load.position.copy(p); this.load.position.y += 0.1; this.load.material.rotation = rock * 0.5;
    this.puff.position.copy(p); this.puff.position.y += 0.35; this.puff.material.rotation = Math.sin(time * 2) * 0.08 + a * 0.4;
    const s = 1.75 * (1 + Math.sin(time * 5) * 0.015); this.puff.scale.set(s * (1 + tremble * 0.12), s * (1 - tremble * 0.1), 1);
  }
  carry(map, size = 0.6) { this.load.visible = !!map; if (map) { this.load.material.map = map; this.load.material.needsUpdate = true; this.load.scale.set(size, size, 1); } }
  brush(on) { this.puff.visible = on; this.blob.scale.setScalar(on ? 1.9 : 0.8); }
}
