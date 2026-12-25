// 暗い耳の中。筒の内側の床を、手前（画面の下）から奥（画面の上）へ見る
import { THREE, rng, pick, flake } from './models.js';
export const R = 2, CAM_Y = 1.7, NEAR = -2.3, DEEP = -7.6, WALL = 0.95;

export class Ear {
  constructor(lite) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0503);
    this.scene.fog = new THREE.Fog(0x0a0503, 3.6, 10.5);
    this.camera = new THREE.PerspectiveCamera(62, 0.5, 0.1, 14);
    this.camera.position.set(0, CAM_Y, 0);
    this.camera.rotation.x = -42 * Math.PI / 180;
    this.scene.add(new THREE.HemisphereLight(0xffc890, 0x402010, 0.6));
    const lamp = new THREE.PointLight(0xffa550, 11, 11, 1.7); lamp.position.set(0.7, 1.3, -0.6); this.scene.add(lamp);

    this.world = new THREE.Group(); this.scene.add(this.world);
    const seg = lite ? 28 : 44, g = new THREE.CylinderGeometry(R, R, 14, seg, lite ? 34 : 56, true), p = g.attributes.position, r = rng(3), col = [];
    g.rotateX(Math.PI / 2); g.translate(0, 0, -5.5);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, -y);
      const w = 1 + 0.035 * Math.sin(a * 3 + z * 1.7) + 0.03 * Math.sin(z * 2.9 + Math.cos(a) * 2) + 0.015 * Math.sin(a * 7 - z * 4);
      p.setXY(i, x * w, y * w);
      c.setHSL(0.052, 0.5, 0.42 + 0.05 * Math.sin(a * 4 + z * 2.3) + (r() - 0.5) * 0.02); col.push(c.r, c.g, c.b);
    }
    // 筒の継ぎ目をそろえる
    for (let row = 0, S = seg + 1; row * S < p.count; row++) for (const k of [0, 1, 2]) col[(row * S + seg) * 3 + k] = col[row * S * 3 + k];
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    for (let row = 0, S = seg + 1, n = g.attributes.normal; row * S < p.count; row++) {
      const i = row * S, j = i + seg, q = new THREE.Vector3().fromBufferAttribute(n, i).add(new THREE.Vector3().fromBufferAttribute(n, j)).normalize();
      n.setXYZ(i, q.x, q.y, q.z); n.setXYZ(j, q.x, q.y, q.z);
    }
    this.world.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide })));

    this.tool = new THREE.Group(); this.stick = pick(9); this.stick.scale.setScalar(1.15); this.tool.add(this.stick); this.scene.add(this.tool);
    this.load = new THREE.Group(); this.load.position.set(0, 0.16, 0.08); this.tool.add(this.load);
    this.grip = new THREE.Vector3(1.1, -0.2, 2.2);
    this.v = new THREE.Vector3();
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(); }
  // 画面の位置（-1..1）→ 筒の床の位置。over は、壁や奥の向こうへ指が出ている量（画面の高さ=1）
  locate(nx, ny) {
    const d = this.v.set(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const A = d.x * d.x + d.y * d.y, B = CAM_Y * d.y, K = CAM_Y * CAM_Y - R * R;
    let t = (-B + Math.sqrt(B * B - A * K)) / A;
    let z = d.z * t, a;
    if (z < DEEP || d.y > -0.05) { z = DEEP; t = DEEP / d.z; a = Math.asin(Math.max(-1, Math.min(1, d.x * t / R))); }
    else a = Math.atan2(d.x * t, -(CAM_Y + d.y * t));
    z = Math.min(NEAR, z); a = Math.max(-WALL, Math.min(WALL, a));
    const s = this.project(a, z), dx = (nx - s.x) / 2 * this.camera.aspect, dy = Math.max(0, (ny - s.y) / 2);
    return { a, z, over: Math.hypot(dx, dy) };
  }
  point(a, z, out = new THREE.Vector3()) { return out.set(Math.sin(a) * (R - 0.06), -Math.cos(a) * (R - 0.06), z); }
  project(a, z) { const s = this.point(a, z).project(this.camera); return { x: s.x, y: s.y }; }
  // lift: 0 = 壁に触れている、1 = 手前へ持ち上げた
  setTool(a, z, tremble, time, lift = 0) {
    const p = this.point(a, z, this.tool.position), f = 38 + tremble * 90, k = tremble * tremble;
    p.x += Math.sin(time * f) * 0.05 * k; p.y += Math.abs(Math.sin(time * f * 1.31)) * 0.05 * k;
    p.lerp(this.v.set(0.1, 0.1, -2.6), lift);
    this.tool.lookAt(this.grip); this.tool.rotation.z += a * 0.6;
  }
  carry(piece) { this.load.clear(); if (piece) { const m = flake(piece.seed, piece.half ? 0.19 : 0.27); m.rotation.set(0.3, piece.seed, 0.1); this.load.add(m); } }
}
