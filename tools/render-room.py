# 和室と客の絵を、光の広がりを計算して作る（Blender の Python 版 bpy を使う）
# 人体の形は MakeHuman の base.obj と targets（CC0）。質感と小物はすべてこの中で作る。
# 使い方: MH=<makehuman/data の場所> python tools/render-room.py <客> <場面> <出力> [細かさ] [縮尺]
import bpy, sys, os, math, random, numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
D = os.environ['MH'].rstrip('/') + '/'
guest, view, out = sys.argv[1:4]; samples = int(sys.argv[4]) if len(sys.argv) > 4 else 32; scale = float(sys.argv[5]) if len(sys.argv) > 5 else .5
random.seed(4); np.random.seed(4)
U = 'expression/units/asian/'
SLEEP = {U + 'eye-left-closure': 1, U + 'eye-right-closure': 1}
G = {
 'granny': dict(w={'macrodetails/asian-female-old': .5, 'macrodetails/asian-female-young': .5, 'macrodetails/universal-female-old-averagemuscle-averageweight': .5, 'macrodetails/universal-female-young-averagemuscle-averageweight': .5, 'head/head-round': .6, 'head/head-fat-incr': .7, **{f'cheek/{q}-cheek-{k}': v for q in 'lr' for k, v in (('volume-incr', .8), ('inner-incr', .5), ('trans-up', .3))}, **{f'eyes/{q}-eye-bag-decr': .6 for q in 'lr'}, U + 'mouth-corner-puller': .9, 'mouth/mouth-angles-up': .4}, skin=(.70, .43, .30), hair=(.52, .50, .47), wrinkle=.35, soft=True, cloth=((.23, .085, .10), (.62, .42, .28)), style='bun', brow=.5),
 'carpenter': dict(w={'macrodetails/asian-male-young': .45, 'macrodetails/asian-male-old': .55, 'macrodetails/universal-male-young-averagemuscle-averageweight': .45, 'macrodetails/universal-male-old-averagemuscle-averageweight': .55, U + 'mouth-corner-puller': .75, 'head/head-fat-incr': .3, 'mouth/mouth-angles-up': .3}, skin=(.54, .29, .17), hair=(.022, .018, .016), wrinkle=.35, soft=True, cloth=((.025, .04, .075), (.09, .12, .18)), style='short', brow=.8, band=True, beard=True),
 'young': dict(w={'macrodetails/asian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-averageweight': 1, U + 'mouth-corner-puller': .6, 'head/head-fat-incr': .3, 'head/head-round': .3, 'cheek/l-cheek-volume-incr': .5, 'cheek/r-cheek-volume-incr': .5}, skin=(.70, .43, .29), soft=True, hair=(.012, .010, .010), wrinkle=.08, cloth=((.10, .15, .12), (.32, .38, .28)), style='topknot', brow=.55),
 'oni': dict(w={'macrodetails/asian-male-old': .5, 'macrodetails/asian-male-young': .5, 'macrodetails/universal-male-old-averagemuscle-averageweight': .5, 'macrodetails/universal-male-young-averagemuscle-averageweight': .5, 'ears/l-ear-scale-incr': 1, 'ears/l-ear-shape-pointed': 1, 'ears/r-ear-scale-incr': 1, 'ears/r-ear-shape-pointed': 1, U + 'mouth-corner-puller': .9, 'head/head-round': .5, 'cheek/l-cheek-volume-incr': .6, 'cheek/r-cheek-volume-incr': .6}, skin=(.42, .075, .045), hair=(.20, .10, .05), wrinkle=.3, soft=True, cloth=((.42, .27, .06), (.03, .02, .015)), style='wild', brow=1.1, horns=True),
 'cat': dict(w={}, style='', hair=(.5, .5, .5)),
}[guest]
G['w'].update(SLEEP)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
# ---------- 質感を作る道具 ----------
class Mat:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear()
        s.b = s.n('ShaderNodeBsdfPrincipled'); o = s.n('ShaderNodeOutputMaterial'); s.l(s.b.outputs[0], o.inputs[0]); s.out = o
    def n(s, k, **a):
        x = s.t.nodes.new(k)
        for p, v in a.items():
            if hasattr(x, p) and p not in x.inputs: setattr(x, p, v)
            else: x.inputs[p.replace('_', ' ')].default_value = v
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def set(s, **a):
        for k, v in a.items(): s.b.inputs[k.replace('_', ' ')].default_value = v
        return s
    def co(s, scale=(1, 1, 1), rot=(0, 0, 0), kind='Object'):
        c = s.n('ShaderNodeTexCoord'); m = s.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = scale; m.inputs['Rotation'].default_value = rot; s.l(c.outputs[kind], m.inputs[0]); return m.outputs[0]
    def noise(s, co, scale, detail=4, rough=.5):
        x = s.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; s.l(co, x.inputs['Vector']); return x.outputs[0]
    def ramp(s, f, *stops):
        x = s.n('ShaderNodeValToRGB'); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1) if len(c) == 3 else c
        s.l(f, x.inputs[0]); return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('ShaderNodeMixRGB'); x.blend_type = mode
        for i, v in enumerate((f, a, b)):
            if hasattr(v, 'links'): s.l(v, x.inputs[i])
            else: x.inputs[i].default_value = v if i == 0 or len(v) == 4 else (*v, 1)
        return x.outputs[0]
    def bump(s, h, strength, dist=.02, prev=None):
        x = s.n('ShaderNodeBump'); x.inputs['Strength'].default_value = strength; x.inputs['Distance'].default_value = dist; s.l(h, x.inputs['Height'])
        if prev: s.l(prev, x.inputs['Normal'])
        s.l(x.outputs[0], s.b.inputs['Normal']); return x.outputs[0]
    def color(s, c): s.l(c, s.b.inputs['Base Color'])
def obj(name, v, f, mat, smooth=True, sub=0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if mat: me.materials.append(mat.m)
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = sub
    return o
def box(name, c, s, mat, bevel=.02):
    x, y, z = [a / 2 for a in s]
    o = obj(name, [(c[0] + i * x, c[1] + j * y, c[2] + k * z) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, False)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2
    return o
def light(kind, loc, energy, color, size=1, target=None):
    l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = color
    if kind == 'AREA': l.size = size
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc
    if target is not None: o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def fabric(name, base, pat=None, kind='plain', thread=60):
    m = Mat(name).set(Roughness=.88, Specular_IOR_Level=.15, Sheen_Weight=.25)
    uv = m.co(kind='UV') if kind != 'obj' else m.co()
    big = m.noise(uv, 5, 5)
    c = m.mix(m.ramp(big, (.3, (0, 0, 0)), (.75, (1, 1, 1))), tuple(a * .72 for a in base), tuple(min(1, a * 1.25) for a in base))
    if pat:
        v = m.n('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 22; v.inputs['Randomness'].default_value = 0; m.l(uv, v.inputs['Vector'])
        if kind == 'stripe':
            v = m.n('ShaderNodeTexWave'); v.inputs['Scale'].default_value = 9; m.l(uv, v.inputs['Vector']); f = m.ramp(v.outputs[1], (.80, (0, 0, 0)), (.86, (1, 1, 1)))
        elif kind == 'tiger':
            v = m.n('ShaderNodeTexWave'); v.inputs['Scale'].default_value = 1.6; v.inputs['Distortion'].default_value = 9; v.inputs['Detail Scale'].default_value = 1.4; m.l(uv, v.inputs['Vector']); f = m.ramp(v.outputs[1], (.62, (0, 0, 0)), (.70, (1, 1, 1)))
        else: f = m.ramp(v.outputs[0], (.20, (1, 1, 1)), (.25, (0, 0, 0)))
        c = m.mix(f, c, pat)
    m.color(c)
    w1 = m.n('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = thread; m.l(uv, w1.inputs['Vector'])
    w2 = m.n('ShaderNodeTexWave', bands_direction='Y'); w2.inputs['Scale'].default_value = thread; m.l(uv, w2.inputs['Vector'])
    b = m.bump(m.mix(.5, w1.outputs[1], w2.outputs[1]), .25, .01); m.bump(m.noise(uv, 14, 6), .25, .03, b)
    return m
def grid(name, x0, x1, y0, y1, nx, ny, zf, mat):
    v = [(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, zf(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    o = obj(name, v, f, mat); u = o.data.uv_layers.new(name='UVMap')
    for l in o.data.loops: i = l.vertex_index; u.data[l.index].uv = ((i % (nx + 1)) / nx * (x1 - x0) / 6, (i // (nx + 1)) / ny * (y1 - y0) / 6)
    return o
def drape(o, colliders, frames=45, stiff=8, mass=.35, thick=.05):
    cache = os.path.join(os.environ['CACHE'], o.name + '.npy') if os.environ.get('CACHE') else ''  # 布の形は客によらないので使い回す
    def finish():
        for p in o.data.polygons: p.use_smooth = True
        s = o.modifiers.new('so', 'SOLIDIFY'); s.thickness = thick; s.offset = 1
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
    if cache and os.path.exists(cache) and len(np.load(cache)) == 3 * len(o.data.vertices): o.data.vertices.foreach_set('co', np.load(cache)); o.data.update(); return finish()
    for c in colliders:
        if 'col' not in c.modifiers: m = c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = .03; c.collision.cloth_friction = 25
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = mass; s.tension_stiffness = 25; s.compression_stiffness = 25; s.bending_stiffness = stiff; s.air_damping = 2
    m.collision_settings.distance_min = .03; m.collision_settings.collision_quality = 4; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    if cache: a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); np.save(cache, a)
    finish()

# ---------- 人体 ----------
if guest != 'cat':
    V, F, g = [], [], ''
    for l in open(D + '3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g = l.split()[1]
        elif l.startswith('f ') and g == 'body': F.append([int(p.split('/')[0]) - 1 for p in l.split()[1:]])
    V = np.array(V)
    for n, k in G['w'].items():
        for l in open(D + 'targets/' + n + '.target'):
            a = l.split()
            if len(a) == 4 and a[0][0] != '#': V[int(a[0])] += k * np.array([float(x) for x in a[1:4]])
    top = V[sorted({i for f in F for i in f})][:, 1].max()
    # 耳を基準に、頭の大きさと位置をそろえる
    body_v = {i for f in F for i in f}
    earv = set()
    for sd in 'lr':  # 耳を大きくする変形で、よく動く点 = 耳そのもの
        d = {int(a[0]): sum(float(x) ** 2 for x in a[1:]) ** .5 for a in (l.split() for l in open(D + f'targets/ears/{sd}-ear-scale-incr.target')) if len(a) == 4 and a[0][0] != '#'}
        hi = max(d.values()); earv |= {i for i, v in d.items() if v > hi * .22 and i in body_v}
    el = [i for i in earv if V[i][0] > 0]; tip = max(el, key=lambda i: V[i][0]); K = 1.45
    V = (V - np.array([0, V[tip][1] - .06, V[tip][2] - .02])) * K
    # 腕を体に沿って下ろす
    for sd in (-1, 1):
        for i in range(len(V)):
            x, y, z = V[i]
            if x * sd > 1.5 and y < -1:
                t = min(1, (x * sd - 1.5) / 1.1); a = t * t * (3 - 2 * t) * math.radians(42); dx, dy = x * sd - 1.75, y + 1.75
                V[i][0] = sd * (1.75 + dx * math.cos(a) + dy * math.sin(a)); V[i][1] = -1.75 + dy * math.cos(a) - dx * math.sin(a)
    # 横に寝かせる: 立った姿勢の (右, 上, 前) → (x, y, z)
    def lie(p): x, y, z = p; q = Vector((-y, -z, x)); return Matrix.Rotation(math.radians(TILT), 3, 'X') @ q
    TILT = 2  # 顔を少し上へ向ける
    W = np.array([lie(p) for p in V])
    def part(keep):
        fs = [f for f in F if all(keep(V[i]) for i in f)]; us = sorted({i for f in fs for i in f}); m = {o: i for i, o in enumerate(us)}
        return us, [[m[i] for i in f][::-1] if False else [m[i] for i in f] for f in fs]
    sk = Mat('skin').set(Roughness=.52, Specular_IOR_Level=.35, Subsurface_Weight=.22, Subsurface_Scale=.09)
    sk.b.inputs['Subsurface Radius'].default_value = (1, .35, .18)
    c0 = sk.co(); s = G['skin']; wr = G['wrinkle']
    col = sk.mix(sk.ramp(sk.noise(c0, 2.2, 6), (.35, (0, 0, 0)), (.68, (1, 1, 1))), tuple(a * .84 for a in s), (min(1, s[0] * 1.10), s[1] * 1.04, s[2] * 1.02))
    red = sk.ramp(sk.noise(c0, 11, 5, .7), (.52, (0, 0, 0)), (.75, (.5, .5, .5))); col = sk.mix(red, col, (s[0] * .95, s[1] * .72, s[2] * .66))
    if wr > .4: col = sk.mix(sk.ramp(sk.noise(c0, 5.5, 2), (.68, (0, 0, 0)), (.76, (.42, .42, .42))), col, (s[0] * .55, s[1] * .45, s[2] * .4))
    sk.color(col)
    vo = sk.n('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 42; sk.l(c0, vo.inputs['Vector'])
    b = sk.bump(vo.outputs[0], .10, .012)
    b = sk.bump(sk.noise(sk.co((9, 2.2, 2.6)), 1.5, 5, .65), .17 * wr + .02, .05, b); sk.bump(sk.noise(c0, 26, 8, .7), .22, .02, b)
    if G.get('soft'):  # 頬・鼻先・耳の血色と、くちびる、生え際のなじみ
        tint = sk.n('ShaderNodeVertexColor'); tint.layer_name = 'Tint'; sp = sk.n('ShaderNodeSeparateColor'); sk.l(tint.outputs[0], sp.inputs[0])
        col = sk.mix(sp.outputs[0], col, (.80, .27, .19) if guest != 'oni' else (.62, .05, .035)); col = sk.mix(sp.outputs[1], col, (.66, .20, .16)); col = sk.mix(sp.outputs[2], col, tuple(a * .9 for a in G['hair'])); sk.color(col)
        def moved(names):  # 変形で動く点の重心と広がり
            q = {}
            for n in names:
                for l in open(D + 'targets/' + n + '.target'):
                    a = l.split()
                    if len(a) == 4 and a[0][0] != '#' and int(a[0]) in body_v: q[int(a[0])] = q.get(int(a[0]), 0) + sum(float(x) ** 2 for x in a[1:]) ** .5
            i = np.array(list(q)); k = np.array([q[j] for j in i]); return i, k / k.max(), (V[i] * k[:, None]).sum(0) / k.sum()
        EYE = {1: moved([U + 'eye-left-closure'])[2], -1: moved([U + 'eye-right-closure'])[2]}
        if EYE[1][0] < 0: EYE = {1: EYE[-1], -1: EYE[1]}
        lip_i, lip_k, LIP = moved(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr']); print('EYE', EYE, 'LIP', LIP)
        TINT_ = np.zeros((len(V), 4)); TINT_[:, 3] = 1
        for sd in (-1, 1): c_ = EYE[sd] + np.array([sd * .14, -.36, 0]); TINT_[:, 0] = np.maximum(TINT_[:, 0], .50 * np.exp(-(((V[:, 0] - c_[0]) / .30) ** 2 + ((V[:, 1] - c_[1]) / .22) ** 2)) * (V[:, 2] > .3))
        TINT_[lip_i, 1] = np.clip(lip_k * 1.4 - .3, 0, .55)
    us, fs = part(lambda p: p[1] > -2.7 and abs(p[0]) < 1.9)
    body = obj('skin', W[us], fs, sk, sub=2 if view == 'room' else 3)
    if G.get('soft'): TA = body.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    bvh = BVHTree.FromPolygons([tuple(p) for p in W[us]], fs)

    # 着物。体の面を少しふくらませて布にする
    kind = {'granny': 'dots', 'carpenter': 'plain', 'young': 'stripe', 'oni': 'tiger'}[guest]
    km = fabric('kimono', *G['cloth'], kind=kind)
    def collar(p, up=0): return -1.12 + up - .62 * max(0, min(1, (p[2] - .1) / .8)) * max(0, 1 - abs(p[0]) / .9)
    def neckline(p, up=0): return p[1] < collar(p, up) and p[0] > -2.2  # 襟は首元まで。腕は掛け布の下なので省く
    def garment(up, low):
        us, fs = part(lambda p: neckline(p, up) and p[1] > low)
        n = {}
        for f in fs:
            for a, b_ in zip(f, f[1:] + f[:1]): n[frozenset((a, b_))] = n.get(frozenset((a, b_)), 0) + 1
        P = V[us].copy(); full = BVHTree.FromPolygons([tuple(p) for p in V], F)
        for e in [e for e, c in n.items() if c == 1]:   # 襟の縁を、なめらかな線にそろえる
            for i in e:
                if P[i][1] > collar(P[i], up) - .45 and abs(P[i][0]) < 1.6:
                    q = P[i].copy(); q[1] = collar(q, up); P[i] = full.find_nearest(Vector(q))[0]
        return us, fs, np.array([lie(p) for p in P])
    us2, fs2, P2 = garment(0, -9)
    gm = obj('garment', P2, fs2, km, sub=2); u = gm.data.uv_layers.new(name='UVMap')
    for l in gm.data.loops: p = V[us2[l.vertex_index]]; u.data[l.index].uv = (p[0] / 5 + p[2] / 9, p[1] / 5)
    m = gm.modifiers.new('d', 'DISPLACE'); m.strength = .13; m.mid_level = 0
    m = gm.modifiers.new('so', 'SOLIDIFY'); m.thickness = .07; m.offset = 1
    us3, fs3, P3 = garment(.15, -2.6)
    eri = obj('eri', P3, fs3, fabric('eri', (.74, .70, .62), kind='obj', thread=30), sub=2)
    m = eri.modifiers.new('d', 'DISPLACE'); m.strength = .07; m.mid_level = 0
    m = eri.modifiers.new('so', 'SOLIDIFY'); m.thickness = .05; m.offset = 1

    # 上から掛けた布（体の上に落として、しわを作る）
floor_z = -2.75
def tube(name, path, r, mat):
    v, f, S = [], [], 20
    for i, p in enumerate(path):
        p = Vector(p); d = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized(); a = d.cross(Vector((0, 0, 1))).normalized(); bb = d.cross(a); k = r[i] if isinstance(r, list) else r
        v += [p + (a * math.cos(t) + bb * math.sin(t)) * k for t in [j / S * 2 * math.pi for j in range(S)]]
        if i: f += [((i - 1) * S + j, (i - 1) * S + (j + 1) % S, i * S + (j + 1) % S, i * S + j) for j in range(S)]
    n = len(path) - 1; f += [tuple(range(S)), tuple(n * S + j for j in range(S))[::-1]]
    return obj(name, v, f, mat)
hid = tube('torso', [(2.35, .25, -.3), (2.7, .25, .2), (3.4, .3, .5), (4.6, .3, .2), (6, .35, -.35), (8, .4, -.5), (10, .5, -.8), (15, .3, -1.3)], [.5, 1.5, 2.15, 2.1, 1.7, 1.7, 1.5, 1.0], None); hid.hide_render = True
fl = box('floorcol', (0, 0, floor_z - .5), (60, 60, 1), None, 0); fl.hide_render = True
if guest != 'cat':
    cover = grid('cover', 2.2, 13.6, -6.6, 6.0, 116, 124, lambda x, y: 2.9 + .05 * noise.noise((x, y, 0)), fabric('cover', *{'granny': ((.09, .12, .22), (.5, .52, .5)), 'carpenter': ((.10, .08, .065), None), 'young': ((.27, .10, .055), None), 'oni': ((.05, .05, .055), None)}[guest], kind='dots' if guest == 'granny' else 'plain'))
    drape(cover, [hid, fl], 55, 1.2)

# 職人の膝（藍の前掛け）と、頭の下の手ぬぐい
kn = [tube('k', [(x * .8, -5.5, -1.95), (x * .85, -3, -1.9), (x, 0, -1.95), (x * 1.05, 3, -2.0), (x * 1.0, 4.6, -2.1), (x, 5.1, -2.25)], [1.15, 1.2, 1.2, 1.15, 1.0, .5], None) for x in (-1.45, 1.4)]
for k in kn: k.hide_render = True
apron = grid('apron', -4.4, 4.2, -6.5, 6.3, 96, 130, lambda x, y: -.55 + .04 * noise.noise((x * 1.3, y, 3)), fabric('indigo', (.022, .045, .095), kind='plain', thread=45))
drape(apron, kn + [fl], 48, .5)
top_z = max((apron.matrix_world @ v.co).z for v in apron.data.vertices)
towel = grid('towel', -2.3, 1.95, -2.2, 1.9, 70, 66, lambda x, y: top_z + .12, fabric('towel', (.70, .66, .58), (.10, .17, .30), kind='stripe', thread=70)); drape(towel, [apron], 36, 1, thick=.03)
if guest != 'cat':
    low = min(p[2] for p in W[us] if p[0] < 1.3); lift = top_z + .05 - low
    for o in (body, gm, eri): o.location.z = lift - .10
    OFF = Vector((0, 0, lift - .10))

# ---------- 髪 ----------
def strands(name, S, mat, r0):
    c = bpy.data.hair_curves.new(name); n = len(S[0]); c.add_curves([n] * len(S)); a = np.array(S, dtype=np.float32).reshape(-1)
    c.attributes['position'].data.foreach_set('vector', a) if 'position' in c.attributes else c.position_data.foreach_set('vector', a)
    at = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); t = np.linspace(0, 1, n); at.data.foreach_set('value', np.tile(r0 * (1 - .65 * t ** 3), len(S)).astype(np.float32))
    o = bpy.data.objects.new(name, c); sc.collection.objects.link(o); c.materials.append(mat); return o
hm = bpy.data.materials.new('hair'); hm.use_nodes = True; t = hm.node_tree; t.nodes.clear(); hb = t.nodes.new('ShaderNodeBsdfHairPrincipled'); hb.parametrization = 'COLOR'; hb.inputs['Color'].default_value = (*G['hair'], 1); hb.inputs['Roughness'].default_value = .32; hb.inputs['Radial Roughness'].default_value = .45
for i in hb.inputs:
    if i.name in ('Random Color', 'Random', 'Random Roughness') and i.type == 'VALUE' and i.name != 'Random': i.default_value = .6

t.links.new(hb.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
if guest != 'cat':
    tris = []; bald = G['style'] == 'topknot'
    def scalp(p, soft=0):  # 髪の生え際（x:横 y:上 z:前。耳が原点の高さ）
        x, y, z = abs(p[0]), p[1], p[2]
        line = np.interp(z, [-.45, -.30, -.12, .10, .16, .36, .42, .75, 1.1, 1.4], [-.85, -.70, .42, .42, .02, .02, .42, .88, 1.0, 1.0])
        if soft: line += .05 * noise.noise(Vector(p) * 6) + abs(random.gauss(0, .045))  # 生え際は、ばらつかせる
        return y > line - (0 if soft else .22) and not (x > 1.0 and -.3 < z < .3 and y < .45)
    if G.get('soft'):
        for i in us if G['style'] in ('bun', 'topknot') else []: TINT_[i, 2] = .9 * max(0, min(1, (V[i][1] - np.interp(V[i][2], [-.45, -.30, -.12, .10, .16, .36, .42, .75, 1.1, 1.4], [-.85, -.70, .42, .42, .02, .02, .42, .88, 1.0, 1.0]) + .02) / .1)) if i not in earv and not (abs(V[i][0]) > 1.0 and V[i][1] < .45) else 0
        TA.data.foreach_set('color', TINT_[us].astype(np.float32).ravel())
    hv = [f for f in F if all(scalp(V[i]) and i not in earv and math.dist(V[i], (np.sign(V[i][0]) * V[tip][0], 0, .1)) > .62 for i in f)]
    for f in hv:
        for a, b_, c_ in ((f[0], f[1], f[2]), (f[0], f[2], f[-1])): tris.append((V[a], V[b_], V[c_]))
    tris = np.array(tris); area = np.linalg.norm(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]), axis=1) * np.where(np.abs(tris[:, 0, 0]) > .55, 2.6, 1)
    FE = [f for f in F if not any(i in earv for i in f)]  # 髪は耳をよけて流す
    stand = BVHTree.FromPolygons([tuple(p) for p in V[sorted({i for f in F for i in f})]] if False else [tuple(p) for p in V], FE)
    def roots(n):
        i = np.random.choice(len(tris), n, p=area / area.sum()); a, b_ = np.random.rand(2, n); sw = a + b_ > 1; a[sw], b_[sw] = 1 - a[sw], 1 - b_[sw]
        q = tris[i]; r = q[:, 0] + (q[:, 1] - q[:, 0]) * a[:, None] + (q[:, 2] - q[:, 0]) * b_[:, None]; return [p for p in r if scalp(p, 1)]
    def world(ps): return [tuple(lie(p) + OFF) for p in ps]
    def comb(p, target, n, lift_, wob=.02):  # 頭の丸みに沿って target へとかす
        r = []; ph = random.random() * 6; k0 = random.uniform(.6, 1.3); cl = noise.noise(Vector(p) * 5)
        for i in range(n):
            t = i / (n - 1); q = Vector(p).lerp(Vector(target), t); loc, nor, _, _ = stand.find_nearest(q)
            q = loc + nor * (.012 + lift_ * k0 * math.sin(min(1, t * 1.15) * math.pi * .62)); q += Vector((math.sin(t * 7 + ph), math.cos(t * 6 + ph), 0)) * wob * t * .5 + nor * cl * .05 * math.sin(t * math.pi); r.append(q)
        return r
    NS = 1 if view == 'room' else 1.6
    H = []
    if G['style'] in ('bun', 'topknot'):
        knot = Vector((0, 1.42, -.78)) if G['style'] == 'bun' else Vector((0, 1.62, -.35)); 
        for p in roots(int(46000 * NS)):
            if G['style'] == 'topknot' and abs(p[0]) < .42 and p[2] > -.35 and p[1] > .5 and False: continue
            H.append(comb(p, knot + Vector((random.gauss(0, .07), random.gauss(0, .07), random.gauss(0, .05))), 14, .10))
        R = .50 if G['style'] == 'bun' else .17; ax = (knot - Vector((0, .1, 0))).normalized()
        for i in range(int(9000 * NS)):  # 結った髷
            th = random.random() * 6.283; r = R * (.50 + .5 * random.random() ** .4); z0 = random.uniform(-1, 1); L = random.uniform(1.6, 3.2); st = []
            for k in range(14):
                a = th + L * k / 13; zz = max(-1, min(1, z0 + .35 * math.sin(a))); rr = (R * .42 + R * .55 * math.sqrt(max(0, 1 - zz * zz)) * (.85 + .15 * r / R)) * (1 + .07 * math.sin(zz * 9 + a * 1.5 + 2 * noise.noise((zz * 3, a, 0))))
                e1 = ax.cross(Vector((1, 0, 0))).normalized(); e2 = ax.cross(e1)
                st.append(knot + ax * (.20 + zz * R * .5) + (e1 * math.cos(a) + e2 * math.sin(a)) * rr)
            H.append(st)
    else:
        wild = G['style'] == 'wild'
        for p in roots(int((24000 if wild else 30000) * NS)):
            L = random.uniform(.5, 1.0) if wild else random.uniform(.14, .26); loc, nor, _, _ = stand.find_nearest(Vector(p)); d = Vector((0, -.35, -.9)); d = (d - nor * d.dot(nor)).normalized(); cv = noise.noise_vector(Vector(p) * 2.6); st = []; q = Vector(p); 
            for k in range(14):
                st.append(q.copy()); t = k / 13; v = (nor * (.75 - t * .6) + d * (.5 + t) + cv * (1.1 if wild else .35)).normalized(); q = q + v * L / 13
            H.append(st)
    strands('hair', [world(s) for s in H], hm, .0036 if view != 'ear' else .003)
    # 眉（目のすぐ上）
    BROW = .36
    B = []
    for i in range(int(420 * G['brow'])):
        sd = random.choice((-1, 1)); t = random.random(); x = .22 + t * .52; loc, nor, _, _ = stand.find_nearest(Vector((sd * x, BROW + .09 * math.sin(t * 2.6) + random.gauss(0, .02), 1.7)))
        d = (Vector((sd, .25 - t * .7, 0))).normalized(); B.append([loc + (d * k / 13 + nor * (.08 if G.get('soft') else .3) * math.sin(k / 13 * 1.4)) * (.10 if G.get('soft') else .13) for k in range(14)])
    if G.get('beard'):
        for i in range(3600):
            a = random.uniform(-1.25, 1.25); y = random.uniform(-1.35, -.45); loc, nor, _, _ = stand.find_nearest(Vector((math.sin(a) * 1.2, y, math.cos(a) * 1.5 + .2)))
            if loc.z > .30 and (loc.y < -.98 or abs(loc.x) > .50) and loc.y > -1.4: B.append([loc + (nor + Vector((0, -.8, 0))) * .05 * k / 13 for k in range(14)])
    bm = hm.copy(); [setattr(n.inputs['Color'], 'default_value', (*[a * .45 for a in G['hair']], 1)) for n in bm.node_tree.nodes if n.type == 'BSDF_HAIR_PRINCIPLED']
    if G.get('soft'):  # にっこり閉じた目。上へふくらむ、やわらかい弧
        lm = Mat('lash').set(Roughness=.6); lm.b.inputs['Base Color'].default_value = (.055, .026, .017, 1)
        for sd in (-1, 1):
            pt = []
            for t_ in np.linspace(-1, 1, 25):
                x = EYE[sd][0] + sd * .02 + .235 * t_; y = EYE[sd][1] - .075 + .085 * (1 - t_ * t_) - .015 * t_ * sd; h = stand.ray_cast(Vector((x, y, 4)), Vector((0, 0, -1)))[0]; pt.append(tuple(lie((x, y, h.z + .012)) + OFF))
            tube('smile', pt, [.005 + .013 * (1 - abs(t_) ** 2.5) for t_ in np.linspace(-1, 1, 25)], lm)
    strands('brow', [world(s) for s in B], bm, .0055 if guest == 'granny' else .0038)

if guest == 'cat':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cat
    earw = cat.build(sc, Mat, obj, tube, strands, max((towel.matrix_world @ v.co).z for v in towel.data.vertices if -1 < v.co.x < .8 and -1.6 < v.co.y < 1) - .02, view)
wood = Mat('wood').set(Roughness=.5); cw = wood.co((1, 1, 9)); wd = wood.noise(cw, 2.2, 8, .6); wood.color(wood.ramp(wd, (.3, (.035, .016, .008)), (.7, (.13, .06, .028)))); wood.bump(wd, .3, .02)
if G['style'] == 'bun':  # かんざし
    red = Mat('kanzashi').set(Roughness=.2, Coat_Weight=.6); red.b.inputs['Base Color'].default_value = (.30, .02, .012, 1)
    a, b_ = [lie(p) + OFF for p in ((-.95, 1.72, -1.15), (1.05, 1.92, -.98))]; tube('kz', [a, a.lerp(b_, .5), b_], .032, red)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.10, location=b_, segments=32, ring_count=20); bpy.context.object.data.materials.append(red.m); bpy.ops.object.shade_smooth()
if G.get('band'):  # ねじり鉢巻
    tm = fabric('band', (.68, .64, .56), kind='obj', thread=30)
    for q in (0, math.pi):
        pt = []
        for i in range(97):
            a = i / 96 * 2 * math.pi; o0 = Vector((math.sin(a) * 1.6, (.80 + .10 * math.cos(a)), math.cos(a) * 1.9 + .2)); loc, nor, _, _ = stand.find_nearest(o0); tw = i * .75 + q; pt.append(lie(loc + nor * (.10 + .045 * math.cos(tw)) + Vector((0, .06 * math.sin(tw), 0))) + OFF)
        tube('band', pt, .062, tm)
if G.get('horns'):
    hr = Mat('horn').set(Roughness=.38); hn = hr.noise(hr.co((1, 1, 1)), 7, 6); hr.color(hr.ramp(hn, (.3, (.30, .19, .09)), (.7, (.62, .47, .28)))); hr.bump(hn, .4, .03)
    for x in (-.5, .5):
        loc, nor, _, _ = stand.find_nearest(Vector((x, 1.45, 1.25))); d = (nor + Vector((0, .5, .1))).normalized()
        tube('horn', [lie(loc + d * (t * .95 - .08) + Vector((x * .25 * t * t, .1 * t * t, -.12 * t * t))) + OFF for t in [i / 12 for i in range(13)]], [.19 * (1 - (i / 12) ** 1.5) + .012 + .008 * math.sin(i * 2.4) for i in range(13)], hr)

# ---------- 部屋 ----------
tt = Mat('tatami').set(Roughness=.62, Specular_IOR_Level=.3); u0 = tt.co(kind='Object')
wv = tt.n('ShaderNodeTexWave', bands_direction='Y'); wv.inputs['Scale'].default_value = 3.3; wv.inputs['Distortion'].default_value = .4; tt.l(u0, wv.inputs['Vector'])
br = tt.n('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 4; br.inputs['Mortar Size'].default_value = .012; tt.l(tt.co((1, 2.2, 1)), br.inputs['Vector'])
cc = tt.ramp(tt.noise(tt.co((1.2, 22, 1)), 2.5, 6, .7), (.3, (.20, .155, .062)), (.7, (.40, .32, .145))); cc = tt.mix(.35, cc, br.outputs[0], 'MULTIPLY'); tt.color(cc)
tt.bump(br.outputs[1], .4, .02, tt.bump(wv.outputs[1], .5, .03))
heri = fabric('heri', (.012, .018, .014), (.05, .06, .035), kind='dots', thread=40)
for i in range(-3, 4):
    for j in range(-1, 4):
        X, Y = i * 9.1 + 3.2, j * 18.2 - 2
        box('tatami', (X, Y, floor_z - .25), (9.0, 18.1, .5), tt, .03)
        for s_ in (-1, 1): box('heri', (X + s_ * 4.35, Y, floor_z - .24), (.32, 18.1, .52), heri, .03)
paper = Mat('paper').set(Roughness=.9); pn = paper.noise(paper.co((1, 1, 1)), 3, 8, .7); paper.color(paper.ramp(pn, (.3, (.50, .42, .31)), (.7, (.66, .58, .46))))
back = 21
box('shoji', (0, back, 7), (70, .1, 24), paper, 0)
for i in range(-22, 23): box('ko', (i * 1.55, back - .15, 7), (.12 if i % 6 else .55, .2 if i % 6 else .5, 24), wood, 0)
for k in range(9): box('yo', (0, back - .13, floor_z + 2.4 * k), (70, .18, .12 if k else .9), wood, 0)
ap = Mat('andon'); ap.set(Roughness=.9, Emission_Strength=1); ap.b.inputs['Base Color'].default_value = (.8, .65, .42, 1)
gr = ap.n('ShaderNodeTexGradient', gradient_type='SPHERICAL'); ap.l(ap.co((.30, .30, .22)), gr.inputs[0]); fib = ap.noise(ap.co((1, 1, 1)), 9, 8, .75)
ap.l(ap.mix(.28, ap.ramp(gr.outputs[0], (0, (1.6, .50, .12)), (.45, (2.4, 1.05, .34)), (1, (4.6, 2.7, 1.2))), ap.ramp(fib, (.35, (.2, .2, .2)), (.7, (1, 1, 1))), 'MULTIPLY'), ap.b.inputs['Emission Color'])
AX, AY, AZ = 3.4, 9.5, floor_z + 3.6
def at(o): o.data.transform(Matrix.Translation((-AX, -AY, -AZ))); o.location = (AX, AY, AZ); o.rotation_euler = (0, 0, .5)
at(box('andon', (AX, AY, AZ), (3.0, 3.0, 4.6), ap, 0))
for x in (-1, 1):
    for y in (-1, 1): at(box('p', (AX + x * 1.55, AY + y * 1.55, AZ - .5), (.2, .2, 6.6), wood, .03))
for z in (-2.35, -.8, .8, 2.35):
    for a in (-1, 1): th = .18 if abs(z) > 2 else .07; at(box('r', (AX, AY + a * 1.55, AZ + z), (3.2, th, th), wood, .02)); at(box('r', (AX + a * 1.55, AY, AZ + z), (th, 3.2, th), wood, .02))
at(box('base', (AX, AY, floor_z + .25), (3.9, 3.9, .3), wood, .05))

# 懐紙（結果の画面で使う）
if view == 'result':
    pp = Mat('kaishi').set(Roughness=.95); pf = pp.noise(pp.co(), 8, 8, .7); pp.color(pp.ramp(pf, (.3, (.72, .66, .55)), (.7, (.84, .79, .69)))); pp.bump(pf, .15, .02)
    for k in range(3): o = grid('kaishi', -1.75, 1.75, -1.02, 1.02, 40, 24, lambda x, y, k=k: .018 * k + .05 * max(0, abs(x) - 1.1) ** 2 + .02 * noise.noise((x, y, k)), pp); o.location = (-.1 + .03 * k, -3.35 + .02 * k, top_z + .10); o.rotation_euler = (0, 0, .06 - .035 * k)

# ---------- 明かりとカメラ ----------
light('POINT', (AX - .5, AY - 4, AZ + 1.5), 3000, (1, .58, .28), 1.3)
light('AREA', (-5.5, -3.5, 8.5), 1150, (1, .74, .50), 3.2, (0, 0, 0))   # 手もとの行灯（画面の外）
if G.get('soft'): light('AREA', (-1.5, -9, 4.5), 420, (1, .80, .62), 5, (0, -.5, .3))  # 顔の影をやわらげる
light('AREA', (7, 5, 9), 260, (1, .52, .24), 3, (0, 0, .4))              # 髪と肩のふち
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.020, .022, .034, 1)
if guest != 'cat': earw = lie(V[el].mean(0)) + OFF
# 竹の耳かき（共有画像で使う）。さじの先を耳の手前に置き、梵天のついた柄を左上へのばす。耳垢は描かない
if view == 'ogp':
    q = earw + Vector((-.17, .03, .10)); ax = Vector((-.92, -.17, .30)).normalized(); sx = ax.cross(Vector((0, -.38, 1))).normalized(); up = sx.cross(ax); K = .56; LEN = 5.1
    st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
    zs = [0, .006, .02, .04, .07, .1, .14, .18, .23, .28, .34, .42, .52, .66, .85, 1.05, 1.3, 1.6, 2, 2.5, 2.98, 3.02, 3.06, 3.1, 3.14, 4, 5, LEN]; vv, ff, N = [], [], 28
    for i, z in enumerate(zs):
        node = 1.14 if 3 < z < 3.12 else 1; sp = .26 * math.sqrt(1 - (1 - min(1, z / .13)) ** 2) * (1 - .8 * st(.14, .5, z))
        wd_ = (max(.01, sp) + .06 * st(.4, 1.4, z)) * node; h_ = (.03 + .045 * st(.2, .9, z) + .04 * st(1, 2.6, z)) * node; y = .34 * math.sin(min(1, z / .3) * math.pi / 2); lz = z * 2.6 if z < .36 else .936 + (z - .36) * .495 if z < 1.5 else z
        for k in range(N): c_, s_ = math.cos(k / N * 2 * math.pi), math.sin(k / N * 2 * math.pi); vv.append(q + (sx * c_ * wd_ + up * (y + s_ * h_ + .05 * (1 - st(.05, .2, z)) * (c_ * wd_ / .3) ** 2) + ax * lz) * K)
        if i: ff += [((i - 1) * N + k, (i - 1) * N + (k + 1) % N, i * N + (k + 1) % N, i * N + k) for k in range(N)]
    bb_ = Mat('bamboo').set(Roughness=.6, Specular_IOR_Level=.25); bn = bb_.noise(bb_.co((1, 7, 7)), 1.6, 4, .5); bb_.color(bb_.ramp(bn, (.3, (.30, .135, .035)), (.7, (.48, .25, .08)))); bb_.bump(bn, .15, .01)
    obj('pick', vv, ff, bb_)
    end = q + (ax * LEN + up * .34) * K; fl_ = []
    for i in range(16000):
        d = Vector(np.random.normal(size=3)).normalized(); e_ = Vector(np.random.normal(size=3)) * .16; r_ = random.uniform(.40, .50); fl_.append([end + ax * .28 + (d + e_ * (t / 7) ** 2).normalized() * r_ * (.25 + .75 * t / 7) for t in range(8)])
    wf = bpy.data.materials.new('puff'); wf.use_nodes = True; wf.node_tree.nodes.clear(); wd2 = wf.node_tree.nodes.new('ShaderNodeBsdfHairPrincipled'); wd2.parametrization = 'COLOR'; wd2.inputs['Color'].default_value = (.93, .88, .78, 1); wd2.inputs['Roughness'].default_value = .5
    wf.node_tree.links.new(wd2.outputs[0], wf.node_tree.nodes.new('ShaderNodeOutputMaterial').inputs[0]); strands('puff', fl_, wf, .0042)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36
if view in ('room', 'result'): pos, tgt, lens = Vector((-.7, -13.2, 8.6)), Vector((.42, .2, 1.1 if view == 'room' else -.45)), 60
elif view == 'ogp': pos, tgt, lens = earw + Vector((-.5, -6.2, 7.6)), earw + Vector((-.93, -.40, .0)), 107
elif view == 'icon': pos, tgt, lens = Vector((-.7, -11.5, 8)), Vector((.05, 0, .55)), 98
else: pos, tgt, lens = earw + Vector((-.25, -2.6, 5.4)), earw + Vector((.03, 0, -.05)), 82
if guest == 'cat':
    if view == 'ear': pos, tgt, lens = earw + Vector((-.3, -4.9, 2.7)), earw + Vector((.03, 0, .02)), 74
    else: pos, tgt, lens = Vector((-.7, -13.2, 8.6)), Vector((.42, .2, 1.1 if view == 'room' else -.45)), 60
co.location = pos; co.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
cam.dof.use_dof = True; cam.dof.focus_distance = (earw - pos).length - (.0 if view == 'ear' else .1); cam.dof.aperture_fstop = {'ear': .5, 'ogp': 1.1}.get(view, .35)
sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
W_, H_ = {'ogp': (1200, 630), 'icon': (512, 512)}.get(view, (1000, 1612)); sc.render.resolution_x = int(W_ * scale); sc.render.resolution_y = int(H_ * scale); sc.render.filepath = os.path.abspath(out)
bpy.ops.render.render(write_still=True)
from bpy_extras.object_utils import world_to_camera_view as wv_
print('EAR', guest, view, [round(x, 4) for x in wv_(sc, co, earw)[:2]])
