import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// 竹の耳かき。さじの先が原点、柄が +z へのびる。変形0 = くびのしなり
export function pick(length = 7) {
  const S = 16, pos = [], bend = [], col = [], idx = [], c = new THREE.Color();
  const zs = [0, 0.012, 0.03, 0.055, 0.085, 0.12, 0.16, 0.2, 0.25, 0.3, 0.36, 0.44, 0.55, 0.7, 0.9, 1.15, 1.5, 2, 2.6, 2.98, 3.02, 3.06, 3.1, 3.14, 4, 5, 6, length];
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  zs.forEach((z, i) => {
    const spoon = 0.105 * Math.sqrt(Math.min(1, z / 0.085)) * (1 - 0.68 * smooth(0.13, 0.36, z)), node = z > 3 && z < 3.12 ? 1.14 : 1;
    const w = (Math.max(0.01, spoon) + 0.026 * smooth(0.4, 1.4, z)) * node, h = (0.017 + 0.02 * smooth(0.2, 0.9, z) + 0.016 * smooth(1, 2.6, z)) * node;
    const y = 0.2 * Math.sin(Math.min(1, z / 0.3) * Math.PI / 2), cup = 0.03 * (1 - smooth(0.05, 0.2, z)) ;
    for (let k = 0; k < S; k++) {
      const a = k / S * Math.PI * 2, x = Math.cos(a) * w;
      const py = y + Math.sin(a) * h + cup * (x / 0.1) ** 2;
      pos.push(x, py, z);
      bend.push(0, 0.34 * smooth(0.15, 1.6, z) * (1 - smooth(1.6, 6, z)), 0); // 変形の量
      const grain = Math.sin(k * 5.3) * 0.028 + Math.sin(k * 11.7 + z * 2) * 0.016, dark = node > 1 ? -0.2 : 0;
      c.setHSL(0.098 + Math.sin(k * 3.1) * 0.006, 0.52, 0.47 + grain + dark - 0.1 * (1 - smooth(0, 0.3, z)) * (Math.sin(a) > 0 ? 1 : 0));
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
