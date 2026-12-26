# 耳の中の背景と、かけらの絵を作る。使い方: python tools/render-parts.py canal|flake <種類> <出力> [細かさ] [縮尺]
import bpy, sys, os, math, random
from mathutils import Vector, noise
what, kind, out = sys.argv[1:4]; samples = int(sys.argv[4]) if len(sys.argv) > 4 else 32; scale = float(sys.argv[5]) if len(sys.argv) > 5 else .5
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; P = T.nodes['Principled BSDF']; L = T.links.new
def N(k, src=None, **a):
    x = T.nodes.new(k)
    for p, v in a.items(): x.inputs[p.replace('_', ' ')].default_value = v
    if src: L(src, x.inputs['Vector'])
    return x
def ramp(f, *st):
    x = T.nodes.new('ShaderNodeValToRGB'); e = x.color_ramp.elements
    while len(e) < len(st): e.new(.5)
    for q, (p, c) in zip(e, st): q.position = p; q.color = (*c, 1)
    L(f, x.inputs[0]); return x.outputs[0]
def mix(f, a, b, mode='MIX'):
    x = T.nodes.new('ShaderNodeMixRGB'); x.blend_type = mode
    for i, v in enumerate((f, a, b)):
        if hasattr(v, 'links'): L(v, x.inputs[i])
        else: x.inputs[i].default_value = v if i == 0 else (*v, 1)
    return x.outputs[0]
def bump(h, s, d, prev=None):
    x = N('ShaderNodeBump', Strength=s, Distance=d); L(h, x.inputs['Height'])
    if prev: L(prev, x.inputs['Normal'])
    L(x.outputs[0], P.inputs['Normal']); return x.outputs[0]
tc = T.nodes.new('ShaderNodeTexCoord').outputs['Object']
def mapped(*s): x = T.nodes.new('ShaderNodeMapping'); x.inputs['Scale'].default_value = s; L(tc, x.inputs[0]); return x.outputs[0]
def mesh(v, f, smooth=True):
    me = bpy.data.meshes.new('o'); me.from_pydata(v, [], f); me.polygons.foreach_set('use_smooth', [smooth] * len(f)); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); me.materials.append(m); return o
def light(kind, loc, e, c, size, tgt=None):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = c; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc
    if kind == 'AREA': l.size = size; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    else: l.shadow_soft_size = size
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.sensor_fit = 'VERTICAL'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background'].inputs
if what == 'canal':  # js/ear.js と同じ形・同じカメラ（半径2の筒、高さ1.7、下向き42度、縦の画角62度）
    s = {'granny': (.60, .34, .22), 'carpenter': (.47, .25, .15), 'young': (.64, .38, .27), 'oni': (.40, .13, .085), 'cat': (.62, .33, .27)}[kind]; sd = {'granny': 0, 'carpenter': 9, 'young': 21, 'oni': 33, 'cat': 47}[kind]
    S, Q = 200, 330; v = []; f = []
    for j in range(Q + 1):
        z = -3 + 19 * j / Q
        for i in range(S):
            a = i / S * 2 * math.pi; d = Vector((math.sin(a) * 1.1, z * .55 + sd, math.cos(a) * 1.1))
            r = 2.03 + .17 * noise.noise(d) + .07 * noise.noise(d * 2.7) + .035 * math.sin(z * 3.1 + 1.6 * noise.noise(d * 1.2)) * (.5 + .5 * noise.noise(d * 1.7)) - .10 * max(0, z - 7)
            v.append((math.sin(a) * r, z, -math.cos(a) * r))
            if j < Q: f.append((j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i))
    mesh(v, f)
    P.inputs['Roughness'].default_value = .62; P.inputs['Specular IOR Level'].default_value = .25; P.inputs['Subsurface Weight'].default_value = .25; P.inputs['Subsurface Scale'].default_value = .18; P.inputs['Subsurface Radius'].default_value = (1, .35, .18)
    n1 = N('ShaderNodeTexNoise', tc, Scale=1.3, Detail=7, Roughness=.6).outputs[0]; n2 = N('ShaderNodeTexNoise', tc, Scale=6, Detail=6, Roughness=.7).outputs[0]
    c = mix(ramp(n1, (.32, (0, 0, 0)), (.7, (1, 1, 1))), tuple(a * .74 for a in s), tuple(min(1, a * 1.14) for a in s)); c = mix(ramp(n2, (.5, (0, 0, 0)), (.78, (.55, .55, .55))), c, (s[0] * .86, s[1] * .62, s[2] * .55)); L(c, P.inputs['Base Color'])
    vo = N('ShaderNodeTexVoronoi', mapped(1, .7, 1), Scale=17).outputs[0]
    b = bump(vo, .16, .02); b = bump(N('ShaderNodeTexNoise', mapped(1, 1.7, 1), Scale=2.2, Detail=8, Roughness=.62).outputs[0], .22, .06, b); bump(N('ShaderNodeTexNoise', tc, Scale=38, Detail=4).outputs[0], .18, .01, b)
    light('POINT', (.9, -.4, 1.25), 150, (1, .62, .33), .35); light('POINT', (-1.1, .3, 1.4), 45, (1, .5, .25), .5)
    bg[0].default_value = (0, 0, 0, 1); co.location = (0, 0, 1.7); co.rotation_euler = (math.radians(48), 0, 0); cam.angle_y = math.radians(62); W, H = 1000, 1612; sc.view_settings.exposure = .1
else:  # 乾いた木の皮のような、かけら
    seed, big = {'a': (1, 1), 'b': (5, 1), 'c': (8, 1), 'h1': (3, .62), 'h2': (12, .62), 'big': (17, .98), 'powder': (30, 0), 'core': (40, 0)}[kind]; random.seed(seed)
    def flake(cx, cy, R, z0, sd):
        S, Q = 90, 26; v = []; f = []
        for sg in (1, -1):
            o = len(v)
            for j in range(Q + 1):
                for i in range(S):
                    a = i / S * 2 * math.pi; e = R * (.78 + .30 * noise.noise((math.cos(a) * 1.3 + sd, math.sin(a) * 1.3, sd)) + .13 * noise.noise((math.cos(a) * 5, math.sin(a) * 5, sd + 4)) + .05 * noise.noise((math.cos(a) * 16, math.sin(a) * 16, sd)))
                    t = j / Q; x, y = math.cos(a) * e * t * 1.25, math.sin(a) * e * t * .85; k = .16 * R * noise.noise((x * 1.7 / R + sd, y * 1.7 / R, 1)) + .30 * R * (t ** 2) * (.4 + .6 * noise.noise((math.cos(a) + sd, math.sin(a), 7)))
                    lay = .035 * R * round(3 * noise.noise((x * 2.2 / R, y * 5 / R, sd + 2))); v.append((cx + x, cy + y, z0 + k + sg * (.07 * R * (1 - t ** 6)) + (lay if sg > 0 else 0)))
                    if j < Q: q = (o + j * S + i, o + (j + 1) * S + i, o + (j + 1) * S + (i + 1) % S, o + j * S + (i + 1) % S); f.append(q if sg > 0 else q[::-1])
        return v, f
    if kind == 'core':  # 奥をふさぐ大物。でこぼこの塊に、かけらをびっしり貼り重ねる
        from mathutils import Matrix
        def lump(d): return 1 + .20 * noise.noise(d * 1.5 + Vector((3, 1, 2))) + .10 * noise.noise(d * 3.4)
        v, f = [], []; S, Q = 90, 40
        for j in range(Q + 1):
            for i in range(S):
                t, a = j / Q * math.pi * .55, i / S * 2 * math.pi; d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))); q = d * lump(d); v.append((q.x * 1.62, q.y * 1.50, q.z * 1.05))
                if j < Q: f.append((j * S + i, (j + 1) * S + i, (j + 1) * S + (i + 1) % S, j * S + (i + 1) % S))
        mesh(v, f)
        for i in range(210):
            t = math.acos(1 - random.random() * 1.02) ; a = random.random() * 6.283; d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))); q = d * (lump(d) + random.uniform(-.03, .07)); q = Vector((q.x * 1.62, q.y * 1.50, q.z * 1.05))
            n_ = Vector((d.x / 1.62, d.y / 1.50, d.z / 1.05)).normalized(); n_ = (n_ + Vector((random.gauss(0, .24), random.gauss(0, .24), random.gauss(0, .1)))).normalized()
            M = n_.to_track_quat('Z', 'Y').to_matrix() @ Matrix.Rotation(random.random() * 6.283, 3, 'Z'); vv, ff = flake(0, 0, random.choice((.18, .26, .34, .42, .50)) * random.uniform(.85, 1.15), .02, i * 2.3); mesh([tuple(M @ Vector(p) + q) for p in vv], ff)
    elif big: mesh(*flake(0, 0, big, .22, seed))
    else:
        for i in range(70): r = 1.0 * random.random() ** .7; a = random.random() * 6.283; mesh(*flake(math.cos(a) * r * 1.2, math.sin(a) * r * .75, random.uniform(.05, .16), .05, i * 3.7))
    P.inputs['Roughness'].default_value = .82; P.inputs['Subsurface Weight'].default_value = .15; P.inputs['Subsurface Scale'].default_value = .1
    n = N('ShaderNodeTexNoise', mapped(1.2, 6, 3), Scale=2.4, Detail=9, Roughness=.68).outputs[0]
    L(ramp(n, (.28, (.22, .11, .04)), (.5, (.52, .32, .14)), (.75, (.76, .56, .30))), P.inputs['Base Color']); b = bump(n, .8, .06); bump(N('ShaderNodeTexNoise', tc, Scale=16, Detail=6).outputs[0], .35, .02, b)
    light('AREA', (-4, -2, 6), 420, (1, .82, .60), 2.2, (0, 0, 0)); light('AREA', (5, 4, 4), 160, (1, .62, .34), 2, (0, 0, 0)); bg[0].default_value = (.12, .10, .08, 1)
    sc.render.film_transparent = True; co.location = (0, -5.2, 6.2); co.rotation_euler = (Vector((0, 0, .1)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 78; W = H = 256
    if kind == 'core': co.location = (0, -2.4, 9); co.rotation_euler = (Vector((0, 0, .2)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 51; W = H = 640
sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.resolution_x = int(W * scale); sc.render.resolution_y = int(H * scale); sc.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
