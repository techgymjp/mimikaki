import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// 竹の耳かき。さじの先が原点、柄が +z へのびる。変形0 = くびのしなり
export function pick(length = 7, style = {}) {
  const S = 16, pos = [], bend = [], col = [], idx = [], c = new THREE.Color(), base = new THREE.Color(style.color || '#bd8a45'), knot = new THREE.Color(style.node || '#8a5c28'), speck = new THREE.Color(style.speck || '#000');
  const zs = [0, 0.012, 0.03, 0.055, 0.085, 0.12, 0.16, 0.2, 0.25, 0.3, 0.36, 0.44, 0.55, 0.7, 0.9, 1.09, 1.11, 1.3, 1.5, 1.61, 1.8, 2, 2.3, 2.6, 2.98, 3.02, 3.06, 3.1, 3.14, 4, 5, 6, length];
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const long = z => z < 0.36 ? z * 2.6 : z < 1.5 ? 0.936 + (z - 0.36) * 0.495 : z; // さじを大きくした分、先のほうを長くする
  zs.forEach((z, i) => {
    const spoon = 0.31 * Math.sqrt(1 - (1 - Math.min(1, z / 0.13)) ** 2) * (1 - 0.8 * smooth(0.14, 0.5, z)), node = z > 3 && z < 3.12 ? 1.14 : 1;
    const w = (Math.max(0.01, spoon) + 0.05 * smooth(0.4, 1.4, z)) * node, h = (0.03 + 0.045 * smooth(0.2, 0.9, z) + 0.032 * smooth(1, 2.6, z)) * node;
    const y = 0.34 * Math.sin(Math.min(1, z / 0.3) * Math.PI / 2), cup = 0.05 * (1 - smooth(0.05, 0.2, z)) ;
    for (let k = 0; k < S; k++) {
      const a = k / S * Math.PI * 2, x = Math.cos(a) * w;
      const py = y + Math.sin(a) * h + cup * (x / 0.3) ** 2;
      pos.push(x, py, long(z));
      bend.push(0, 0.34 * smooth(0.15, 1.6, z) * (1 - smooth(1.6, 6, z)), 0); // 変形の量
      const grain = Math.sin(k * 5.3) * 0.028 + Math.sin(k * 11.7 + z * 2) * 0.016, dark = node > 1 ? -0.2 : 0;
const band = style.bands && ((z > 1.1 && z < 1.6) || z > 3.9);
      c.copy(node > 1 || band ? knot : base).multiplyScalar(1 + grain * 2 - 0.2 * (1 - smooth(0, 0.3, z)) * (Math.sin(a) > 0 ? 1 : 0));
      if (style.speck && z > 0.4 && (k * 7 + i * 5) % 11 < 3) c.lerp(speck, 0.7);
      col.push(c.r, c.g, c.b);
      if (i) { const p = (i - 1) * S + k, q = (i - 1) * S + (k + 1) % S; idx.push(p, q, p + S, q, q + S, p + S); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(bend, 3)]; g.morphTargetsRelative = true;
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// 耳かきの飾り（鈴・猫の手）
export function charm(kind) {
  const g = new THREE.Group(), ball = (r, color, x, y, z, sx = 1, sy = 1, sz = 1, shine = 30) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshPhongMaterial({ color, shininess: shine, specular: 0x886644 })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); };
  if (kind === 'bell') { ball(0.17, 0xd9a12c, 0, 0.28, 0, 1, 1, 1, 90); ball(0.177, 0x6a4510, 0, 0.28, 0, 1.0, 1.0, 0.08); ball(0.06, 0xb3261a, 0, 0.12, 0, 1.3, 0.8, 1.3); }
  if (kind === 'paw') { ball(0.2, 0xf3e6d2, 0, 0.16, 0, 1, 0.62, 1.1, 8); for (const x of [-0.12, 0, 0.12]) { ball(0.08, 0xf3e6d2, x, 0.2, -0.2 + Math.abs(x) * 0.3, 1, 0.8, 1, 8); ball(0.035, 0xd98a86, x, 0.265, -0.21 + Math.abs(x) * 0.3, 1, 0.5, 1, 8); } ball(0.085, 0xd98a86, 0, 0.27, 0.02, 1.15, 0.4, 0.9, 8); }
  g.scale.setScalar(0.9); g.position.set(0, 0.24, 2.3); return g;
}

// 梵天。水鳥の羽毛のような、やわらかい玉の絵
export function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), R = Math.random;
  const g = x.createRadialGradient(118, 108, 10, 128, 128, 100); g.addColorStop(0, 'rgba(255,240,214,.95)'); g.addColorStop(.55, 'rgba(226,190,146,.75)'); g.addColorStop(1, 'rgba(160,110,70,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const a = R() * 6.283, r0 = R() * 60, l = 28 + R() * 38, r1 = Math.min(124, r0 + l), k = (R() - .5) * .5, sh = .5 + .5 * Math.cos(a + 2.4);
    x.strokeStyle = `rgba(${200 + sh * 55 | 0},${160 + sh * 75 | 0},${115 + sh * 90 | 0},${.10 + R() * .28})`; x.lineWidth = .5 + R() * .9;
    x.beginPath(); x.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); x.quadraticCurveTo(128 + Math.cos(a + k * .5) * (r0 + r1) / 2, 128 + Math.sin(a + k * .5) * (r0 + r1) / 2, 128 + Math.cos(a + k) * r1, 128 + Math.sin(a + k) * r1); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(12,4,0,.75)'); g.addColorStop(1, 'rgba(12,4,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
