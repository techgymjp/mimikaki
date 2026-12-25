import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });

// 乾いた木の皮のような、薄いかけら
export function flake(seed, size = 0.3) {
  const r = rng(seed * 977 + 5), n = 9, top = [], pos = [], col = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, k = size * (0.65 + r() * 0.5);
    top.push([Math.cos(a) * k * 1.25, (r() - 0.5) * size * 0.3, Math.sin(a) * k * 0.85]);
  }
  const h = size * 0.17, c = new THREE.Color();
  const tri = (a, b, d) => { c.setHSL(0.085 + r() * 0.02, 0.5, 0.56 + r() * 0.16); for (const p of [a, b, d]) { pos.push(...p); col.push(c.r, c.g, c.b); } };
  const low = top.map(p => [p[0] * 0.9, p[1] - h, p[2] * 0.9]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri([0, h * 0.8, 0], top[j], top[i]); tri(top[i], top[j], low[i]); tri(low[i], top[j], low[j]); tri([0, -h, 0], low[i], low[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a1a0c }));
}

// 竹の耳かき。さじの先が原点、柄が +z へのびる
export function pick(length = 7) {
  const zs = [0, 0.015, 0.05, 0.1, 0.17, 0.24, 0.34, 0.46, 0.7, 1.2, 2, 3, 3.04, 3.1, 3.14, 5, length], pos = [], col = [], idx = [], S = 10;
  const at = z => z < 0.24 ? [0.012 + 0.108 * Math.sqrt(Math.min(1, z / 0.1)), 0.02, 0.2 * Math.sin(z / 0.24 * Math.PI / 2)]
    : z < 0.46 ? [0.12 - 0.082 * (z - 0.24) / 0.22, 0.022 + 0.012 * (z - 0.24) / 0.22, 0.2] : [0.038 + Math.min(0.025, (z - 0.46) * 0.02), 0.032 + Math.min(0.02, (z - 0.46) * 0.02), 0.2];
  const c = new THREE.Color();
  zs.forEach((z, i) => {
    let [w, h, y] = at(z); if (z > 3.02 && z < 3.12) { w *= 1.15; h *= 1.15; }
    for (let k = 0; k < S; k++) {
      const a = k / S * Math.PI * 2;
      pos.push(Math.cos(a) * w, y + Math.sin(a) * h, z);
      c.setHSL(0.105, 0.58, (z > 3.02 && z < 3.12 ? 0.3 : 0.56) + Math.sin(k * 5.3) * 0.03); col.push(c.r, c.g, c.b);
      if (i) { const p = (i - 1) * S + k, q = (i - 1) * S + (k + 1) % S; idx.push(p, p + S, q, q, p + S, q + S); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x1c1006 }));
}
