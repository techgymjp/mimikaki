# 香箱を組んで眠る三毛猫。形は数式（なめらかにつないだ楕円体）で作り、毛を1本ずつ生やす。外部の素材は使っていない
import bpy, math, random, numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes

def build(sc, Mat, obj, tube, strands, ground, view):
    rs = np.random.RandomState(3); random.seed(3)
    O = np.array([-.15, -.35, ground]); yaw = math.radians(-9); cy, sy = math.cos(yaw), math.sin(yaw)
    def W(p): p = np.asarray(p, float); x, y = p[..., 0], p[..., 1]; return np.stack([x * cy - y * sy + O[0], x * sy + y * cy + O[1], p[..., 2] + O[2]], -1)
    E = [((.72, 1.35, .98), (1.18, 1.75, 1.02)), ((.12, .10, .72), (.86, .78, .70)), ((1.40, 2.15, .75), (.78, .95, .78)), ((-.05, .9, .8), (.8, 1.0, .75)),
         ((0, -.72, .95), (.73, .64, .60)), ((-.33, -.98, .77), (.37, .33, .30)), ((.33, -.98, .77), (.37, .33, .30)),
         ((-.13, -1.31, .72), (.20, .18, .15)), ((.13, -1.31, .72), (.20, .18, .15)), ((0, -1.25, .59), (.17, .16, .10)), ((0, -1.20, .89), (.14, .25, .13)),
         ((-.28, -1.17, 1.00), (.17, .12, .12)), ((.28, -1.17, 1.00), (.17, .12, .12))]
    C = [((-.42, -.3, .24), (-.40, -1.55, .17), .20), ((.42, -.3, .24), (.33, -1.60, .17), .20)]
    tl = [(1.75, 2.7, .3), (2.35, 1.9, .24), (2.45, .8, .22), (2.05, -.3, .20), (1.45, -1.0, .19), (.95, -1.32, .18)]
    C += [(a, b, .21 - .012 * i) for i, (a, b) in enumerate(zip(tl, tl[1:]))]
    def field(P):
        d = None
        for i, (c, r) in enumerate(E):
            q = P - np.array(c); r = np.array(r); k0 = np.linalg.norm(q / r, axis=-1); e = k0 * (k0 - 1) / np.maximum(np.linalg.norm(q / r ** 2, axis=-1), 1e-6)
            k = .22 if i < 5 else .10
            d = e if d is None else (lambda h: d * h + e * (1 - h) - k * h * (1 - h))(np.clip(.5 + .5 * (e - d) / k, 0, 1))
        for a, b, r in C:
            a, b = np.array(a), np.array(b); t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); e = np.linalg.norm(P - a - t[..., None] * (b - a), axis=-1) - r; k = .10
            h = np.clip(.5 + .5 * (e - d) / k, 0, 1); d = d * h + e * (1 - h) - k * h * (1 - h)
        return d
    lo, hi, st = np.array([-1.3, -2.0, -.1]), np.array([3.0, 3.6, 2.3]), .045
    ax = [np.arange(lo[i], hi[i], st) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    v, f, _, _ = marching_cubes(field(P), 0); v = v * st + lo; f = f[:, ::-1]
    def soft(x, a, b): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
    def pattern(p):  # 0 白 / 1 茶 / 2 黒
        x, y, z = p; n = noise.noise(Vector((x * 2.1, y * 2.1, z * 2.1))) ; fine = random.gauss(0, .025)
        if y < -.25 and z > .42 and abs(x) < 1.05:  # 頭
            blaze = .07 + .55 * soft(1.02 - z, 0, .30) + .08 * n + fine
            if abs(x + .04) < blaze or z < .70 + .1 * n + fine: return 0
            return 1 if x < 0 else 2
        if z < .42 + .2 * n + fine and y < 2: return 0
        if x > 1.6 and z < .5: return 2 if y > -.2 + fine * 4 else 1
        m = noise.noise(Vector((x * .95 + 4, y * .8, z * .9 + 2))) + fine
        return 1 if m > .10 else 2 if m < -.13 else 0
    TINT = [(.62, .56, .48), (.42, .17, .045), (.012, .010, .009)]
    skin = Mat('catskin').set(Roughness=.9); at = skin.n('ShaderNodeVertexColor'); at.layer_name = 'Col'; skin.color(at.outputs[0])
    body = obj('cat', W(v), [tuple(map(int, q)) for q in f], skin); ca = body.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    cl_ = np.array([TINT[pattern(p)] for p in v]); e_ = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    for _ in range(6):  # 地肌の色の境目をぼかす
        acc = cl_.copy(); cnt = np.ones(len(v)); np.add.at(acc, e_[:, 0], cl_[e_[:, 1]]); np.add.at(acc, e_[:, 1], cl_[e_[:, 0]]); np.add.at(cnt, e_.ravel(), 1); cl_ = acc / cnt[:, None]
    ca.data.foreach_set('color', np.concatenate([cl_ * .8, np.ones((len(v), 1))], 1).astype(np.float32).ravel())
    bvh = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(map(int, q)) for q in f])

    # 耳。前へ開いた、薄い三角の筒
    pink = Mat('earin').set(Roughness=.6, Subsurface_Weight=.4, Subsurface_Scale=.08); pn = pink.noise(pink.co(), 6, 5); pink.color(pink.ramp(pn, (.3, (.62, .30, .22)), (.7, (.74, .42, .32))))
    H = [[], [], []]; info = {}
    for sd in (-1, 1):
        base = Vector((sd * .42, -.62, 1.28)); up = Vector((sd * .30, -.06, 1)).normalized(); right = Vector((1, sd * .32, -sd * .30)).normalized(); right = (right - up * right.dot(up)).normalized(); back = up.cross(right) * -1
        if back.y < 0: back = -back
        def ear(u, t, off=0):
            r = .31 * (1 - t) ** .72 + .012; a = u * 2.05
            return base + right * math.sin(a) * (r + off) + back * (math.cos(a) * (r * .62 + off) - .06 + .10 * t * t) + up * (.70 * t - .10)
        NU, NV = 36, 26; vv = [ear(-1 + 2 * i / NU, j / NV) for j in range(NV + 1) for i in range(NU + 1)]
        ff = [(j * (NU + 1) + i, j * (NU + 1) + i + 1, (j + 1) * (NU + 1) + i + 1, (j + 1) * (NU + 1) + i) for j in range(NV) for i in range(NU)]
        o = obj('ear', W(np.array([tuple(p) for p in vv])), ff, pink); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .035; m.offset = 0; info[sd] = (base, up, right, back, ear)
        k = 1 if sd < 0 else 2
        for _ in range(9000):  # 外側の毛
            u, t = random.uniform(-1, 1), random.random() ** 1.25; p = ear(u, t, .02); q = ear(u, min(1, t + .05), .02); n = (ear(u, t, .06) - p).normalized(); d = (q - p).normalized(); L = random.uniform(.07, .12) * (1 - .4 * t)
            H[k].append([p + d * L * s + n * .028 * math.sin(s * 2) for s in (0, .2, .4, .6, .8, 1)])
        for _ in range(300):  # 内側の、ふちから伸びる白い毛
            s_ = random.choice((-1, 1)); t = random.uniform(0, .55); p = ear(s_ * random.uniform(.80, 1), t); d = (-right * s_ * .8 - back * .35 + up * random.uniform(.3, 1.0)).normalized(); L = random.uniform(.10, .30)
            H[0].append([p + d * L * s - back * .05 * s * s for s in (0, .2, .4, .6, .8, 1)])

    # 体の毛
    tri = v[f]; nr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); ar = np.linalg.norm(nr, axis=1); nr /= ar[:, None]; ctr = tri.mean(1)
    w = ar * np.where(ctr[:, 1] < -.2, 2.6, 1) * (ctr[:, 2] > .03); N = 190000 if view != 'ear' else 300000
    ix = rs.choice(len(f), N, p=w / w.sum()); a, b = rs.rand(2, N); m = a + b > 1; a[m], b[m] = 1 - a[m], 1 - b[m]
    R = tri[ix, 0] + (tri[ix, 1] - tri[ix, 0]) * a[:, None] + (tri[ix, 2] - tri[ix, 0]) * b[:, None]; nose = Vector((0, -1.5, .82))
    eye = [Vector((s * .28, -1.27, .99)) for s in (-1, 1)]
    for i in range(N):
        p = Vector(R[i]); n = Vector(nr[ix[i]]); hd = 1 - soft(p.y, -.45, .15) if p.z > .42 else 0; dn = (p - nose).length
        if dn < .085: continue
        flow = (p - nose).normalized() * hd + Vector((.15, 1, -.25)) * (1 - hd)
        paw = p.y < -.6 and p.z < .40 and abs(p.x) < .8
        if paw: flow = Vector((0, -1, -.3))
        if p.x > 1.5 and p.z < .5: flow = Vector((.2, -1, 0)) if p.x > 1.9 else Vector((-1, -.6, 0))
        d = flow - n * flow.dot(n); d = d.normalized() if d.length > 1e-4 else n
        L = (.045 + .17 * soft(dn, .15, .95)) * hd + .27 * (1 - hd)
        if paw: L = .075
        if min((p - e).length for e in eye) < .16: L *= .45
        cl = noise.noise_vector(p * 7) * .34 + noise.noise_vector(p * 23) * (.22 if view != 'ear' else .10); L *= random.uniform(.7, 1.2); g = Vector((random.gauss(0, .10), random.gauss(0, .10), random.gauss(0, .10)))
        dr = (d + n * .42 + cl + g).normalized(); H[pattern(R[i])].append([p + dr * L * s - n * L * .20 * s * s for s in (0, .2, .4, .6, .8, 1)])
    for k, name in enumerate(('white', 'orange', 'black')):
        hm = bpy.data.materials.new(name); hm.use_nodes = True; t = hm.node_tree; t.nodes.clear(); hb = t.nodes.new('ShaderNodeBsdfHairPrincipled'); hb.parametrization = 'COLOR'; hb.inputs['Color'].default_value = (*[(.72, .68, .62), (.52, .235, .075), (.020, .016, .014)][k], 1); hb.inputs['Roughness'].default_value = .38; hb.inputs['Radial Roughness'].default_value = .6
        for q in hb.inputs:
            if q.name == 'Random Color': q.default_value = .35
        t.links.new(hb.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); strands(name, [[tuple(x) for x in W(np.array([tuple(p) for p in s]))] for s in H[k]], hm, .0052 if view != 'ear' else .0046)
        if k == 0: whm = hm

    # 顔
    def face(x, z, out): h = bvh.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0))); return Vector((x, h[0].y - out, z))
    dark = Mat('line').set(Roughness=.45); dark.b.inputs['Base Color'].default_value = (.02, .011, .008, 1)
    for s in (-1, 1):  # 閉じた目
        pt = [face(s * .28 + .165 * t, .985 + .075 * t * t + s * t * .022, .035) for t in np.linspace(-1, 1, 21)]; tube('eye', [tuple(x) for x in W(np.array([tuple(p) for p in pt]))], [.006 + .013 * (1 - abs(t) ** 3) for t in np.linspace(-1, 1, 21)], dark)
        pt = [face(s * (.005 + .16 * t), .655 - .055 * math.sin(t * math.pi) + .02 * t, .035) for t in np.linspace(0, 1, 15)]; tube('mouth', [tuple(x) for x in W(np.array([tuple(p) for p in pt]))], .008, dark)
    np_ = Mat('nose').set(Roughness=.42, Subsurface_Weight=.3, Subsurface_Scale=.05); np_.b.inputs['Base Color'].default_value = (.60, .24, .19, 1)
    c0 = face(0, .80, .0); vv, ff = [], []; A, B = 28, 14
    for j in range(B + 1):
        for i in range(A):
            th, ph = i / A * 2 * math.pi, j / B * math.pi; x, z = math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th); wd_ = .098 * (.62 + .38 * z); vv.append((c0.x + x * wd_, c0.y - math.cos(ph) * .045 - .012, c0.z + z * .058))
            if j < B: ff.append((j * A + i, j * A + (i + 1) % A, (j + 1) * A + (i + 1) % A, (j + 1) * A + i))
    obj('nose', W(np.array(vv)), ff, np_); tube('philtrum', [tuple(x) for x in W(np.array([tuple(face(0, z, .035)) for z in np.linspace(.75, .655, 8)]))], .007, dark)
    wk = []
    for s in (-1, 1):
        for i in range(9):
            p = face(s * (.14 + .035 * (i % 3)), .70 + .035 * (i // 3), .02); d = Vector((s, -.28 + .16 * (i % 3), -.18 + .17 * (i // 3))).normalized(); L = random.uniform(.75, 1.05); wk.append([p + d * L * t + Vector((0, .1, -.16)) * t * t * L for t in np.linspace(0, 1, 6)])
        for i in range(4): p = face(s * (.22 + .03 * i), 1.10, .02); wk.append([p + Vector((s * (.12 + .1 * i), -.25, .5)) * t + Vector((s * .1, .1, 0)) * t * t for t in np.linspace(0, 1, 6)])
    strands('whisker', [[tuple(x) for x in W(np.array([tuple(p) for p in s]))] for s in wk], whm, .0085)
    base, up, right, back, _ = info[-1]
    return Vector(W(np.array(tuple(base + up * .16 - back * .02))))
