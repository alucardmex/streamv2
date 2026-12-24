# StreamV2 — Granada cine: una granada entra rodando, se le cae la palanca, echa chispas y explota.
# La foto de la alerta sale de la explosión (el video va detrás de la foto).
import os, sys, math
os.environ.setdefault('CINE_FEND', '84')
os.environ.setdefault('CINE_SEED', '11')
sys.path.insert(0, '/home/claude/blend')
from blib import *

BOOM = 45
# ---------------------------------------------------------------------------------------------
# Granada (cuerpo con gajos, espoleta, palanca y aro)
def grenade_mat():
    m, n, l, b = mat('GrenadeBody')
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sep.inputs[0])
    at = n.new('ShaderNodeMath'); at.operation = 'ARCTAN2'; l.new(sep.outputs['Y'], at.inputs[0]); l.new(sep.outputs['X'], at.inputs[1])
    m1 = n.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'; m1.inputs[1].default_value = 5; l.new(at.outputs[0], m1.inputs[0])
    s1 = n.new('ShaderNodeMath'); s1.operation = 'SINE'; l.new(m1.outputs[0], s1.inputs[0])
    a1 = n.new('ShaderNodeMath'); a1.operation = 'ABSOLUTE'; l.new(s1.outputs[0], a1.inputs[0])
    m2 = n.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = 15; l.new(sep.outputs['Z'], m2.inputs[0])
    s2 = n.new('ShaderNodeMath'); s2.operation = 'SINE'; l.new(m2.outputs[0], s2.inputs[0])
    a2 = n.new('ShaderNodeMath'); a2.operation = 'ABSOLUTE'; l.new(s2.outputs[0], a2.inputs[0])
    mn = n.new('ShaderNodeMath'); mn.operation = 'MINIMUM'; l.new(a1.outputs[0], mn.inputs[0]); l.new(a2.outputs[0], mn.inputs[1])
    pw = n.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 0.35; l.new(mn.outputs[0], pw.inputs[0])
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6; bump.inputs['Distance'].default_value = 0.03
    l.new(pw.outputs[0], bump.inputs['Height']); l.new(bump.outputs[0], b.inputs['Normal'])
    nz = noise(n, 9, 6, 0.6)
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (0.1, 0.13, 0.05, 1); ramp.color_ramp.elements[1].color = (0.2, 0.24, 0.1, 1)
    l.new(nz.outputs['Fac'], ramp.inputs[0])
    dark = n.new('ShaderNodeMix'); dark.data_type = 'RGBA'; dark.inputs['B'].default_value = (0.03, 0.035, 0.02, 1)
    inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; l.new(pw.outputs[0], inv.inputs[1])
    l.new(inv.outputs[0], dark.inputs['Factor']); l.new(ramp.outputs['Color'], dark.inputs['A'])
    l.new(dark.outputs['Result'], b.inputs['Base Color'])
    setp(b, rough=0.55, metal=0.3)
    return m
GBODY = grenade_mat()
gr = empty('Grenade')
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.2, segments=48, ring_count=32)
body = bpy.context.object; body.scale = (1, 1, 1.2); body.data.materials.append(GBODY); body.parent = gr
for p in body.data.polygons: p.use_smooth = True
cyl('Neck', 0.065, 0.06, (0, 0, 0.255), STEEL, gr)
cyl('Fuze', 0.05, 0.09, (0, 0, 0.31), STEEL, gr)
spoon = empty('Spoon', (0, 0, 0), gr)
cube('SpoonTop', (0.06, 0.13, 0.014), (0, 0.02, 0.36), OLIVE, spoon, 0.004)
sd = cube('SpoonDown', (0.06, 0.014, 0.3), (0, 0.1, 0.22), OLIVE, spoon, 0.004); sd.rotation_euler = (0.32, 0, 0)
bpy.ops.mesh.primitive_torus_add(major_radius=0.055, minor_radius=0.008, location=(-0.11, 0, 0.31), rotation=(0, math.pi / 2, 0))
ring = bpy.context.object; ring.data.materials.append(ALU); ring.parent = gr
fuse_tip = empty('FuseTip', (0, 0, 0.36), gr)

# ---------------------------------------------------------------------------------------------
# Trayectoria: entra volando por la izquierda, rebota, rueda y se queda quieta
GZ = 0.24
A = Vector((-3.4, -0.8, 2.3)); P1 = Vector((-0.95, -0.35, GZ)); P2 = Vector((-0.32, -0.22, GZ)); P3 = Vector((0, -0.15, GZ))
def gr_at(f):
    if f <= 16:
        k = (f - 1) / 15; p = A.lerp(P1, k); p.z += 4 * 1.25 * k * (1 - k) - (A.z - GZ) * 0
        p.z = A.z + (GZ - A.z) * k + 4 * 1.0 * k * (1 - k)
        return p, Euler((f * 0.25, -f * 0.55, 0))
    if f <= 25:
        k = (f - 16) / 9; p = P1.lerp(P2, k); p.z = GZ + 4 * 0.32 * k * (1 - k)
        return p, Euler((16 * 0.25 + (f - 16) * 0.15, -16 * 0.55 - (f - 16) * 0.4, 0))
    if f <= 34:
        k = (f - 25) / 9; e = 1 - (1 - k) ** 2; p = P2.lerp(P3, e)
        return p, Euler((16 * 0.25 + 9 * 0.15, -16 * 0.55 - 9 * 0.4 - e * 1.5, 0))
    w = math.sin((f - 34) * 1.3) * 0.05 * max(0, 1 - (f - 34) / 10)
    return P3.copy(), Euler((16 * 0.25 + 9 * 0.15 + w, -16 * 0.55 - 9 * 0.4 - 1.5, 0))
for f in range(1, BOOM + 1):
    p, r = gr_at(f)
    gr.location = p; gr.rotation_euler = r
    gr.keyframe_insert('location', frame=f); gr.keyframe_insert('rotation_euler', frame=f)
gr.scale = (1, 1, 1); gr.keyframe_insert('scale', frame=BOOM - 1)
gr.scale = (0.001, 0.001, 0.001); gr.keyframe_insert('scale', frame=BOOM)
# la palanca sale volando
def world_of(obj_local, f):
    p, r = gr_at(f)
    return Matrix.Translation(p) @ r.to_matrix().to_4x4() @ Vector(obj_local)
sp0 = world_of((0, 0.06, 0.3), 5)
spoon.parent = None
spoon.location = (0, 0, 0)
key(spoon, 'scale', 1, (0.001, 0.001, 0.001)); key(spoon, 'scale', 4, (0.001, 0.001, 0.001)); key(spoon, 'scale', 5, (1, 1, 1))
p = sp0 - Vector((0, 0.06, 0.3)); v = Vector((-1.2, -0.6, 3.6)); rot = Vector((0, 0, 0))
for f in range(5, 40):
    spoon.location = p; spoon.rotation_euler = rot
    spoon.keyframe_insert('location', frame=f); spoon.keyframe_insert('rotation_euler', frame=f)
    v.z -= 9.8 / FPS; p = p + v / FPS; rot = rot + Vector((14, 6, 9)) / FPS
key(spoon, 'scale', 39, (1, 1, 1)); key(spoon, 'scale', 40, (0.001, 0.001, 0.001))
# chispas y humito de la mecha
for f in range(5, BOOM, 1):
    tip = world_of((0, 0, 0.37), f)
    for _ in range(2):
        puff(f, R.uniform(0.18, 0.32), tip, (R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(0.6, 2.2)), 0.05, 0.015, (1, 0.75, 0.3), 1, up=-6, mats=FIRES, step=1)
    if f % 2 == 0:
        puff(f, R.uniform(0.6, 0.9), tip, (R.uniform(-0.1, 0.1), R.uniform(-0.1, 0.1), 0.5), 0.05, 0.28, (0.55, 0.55, 0.52), 0.35)

# ---------------------------------------------------------------------------------------------
# Explosión
C = Vector((0, -0.15, 0.5))
boom = bpy.data.objects.new('BoomLight', bpy.data.lights.new('BoomLight', 'POINT'))
boom.data.color = (1, 0.6, 0.25); boom.data.shadow_soft_size = 0.6; sc.collection.objects.link(boom); boom.location = C + Vector((0, -0.4, 0.4))
for f, e in [(1, 0), (BOOM - 1, 0), (BOOM, 3200), (BOOM + 3, 1800), (BOOM + 10, 400), (BOOM + 18, 0)]:
    boom.data.energy = e; boom.data.keyframe_insert('energy', frame=f)
# destello y bola de fuego
puff(BOOM, 0.16, C, (0, 0, 0), 0.4, 2.6, (1, 0.7, 0.3), 1, mats=FIRES, step=1)
puff(BOOM, 0.4, C, (0, 0, 0.5), 0.6, 3.0, (1, 0.45, 0.06), 1, mats=FIRES, step=1, col1=(0.8, 0.14, 0.02))
for i in range(28):
    d = Vector((R.uniform(-1, 1), R.uniform(-0.6, 0.6), R.uniform(-0.15, 1))).normalized()
    puff(BOOM + R.randint(0, 2), R.uniform(0.4, 0.75), C + d * 0.15, d * R.uniform(3, 6.5), R.uniform(0.45, 0.8), R.uniform(1.4, 2.2), (1, 0.42, 0.05), 1,
         up=2.5, mats=FIRES, drag=0.86, step=1, col1=(0.7, 0.1, 0.02))
# humo negro que se abre hacia los lados y sube
for i in range(32):
    a = i / 32 * math.pi * 2
    d = Vector((math.cos(a), math.sin(a) * 0.5, R.uniform(0.1, 0.8))).normalized()
    g = R.uniform(0.035, 0.07)
    puff(BOOM + R.randint(2, 7), R.uniform(1.0, 1.5), C + d * R.uniform(0.3, 0.6), d * R.uniform(2, 3.6), R.uniform(0.6, 0.9), R.uniform(2.0, 2.9), (g, g * 0.95, g * 0.9), 0.9,
         up=0.9, drag=0.9, col1=(0.16, 0.15, 0.14))
# chispas rápidas (con el desenfoque de movimiento se ven como rayitas)
for i in range(40):
    d = Vector((R.uniform(-1, 1), R.uniform(-0.8, 0.5), R.uniform(0.1, 1.3))).normalized()
    puff(BOOM, R.uniform(0.35, 0.8), C, d * R.uniform(6, 12), 0.07, 0.02, (1, 0.8, 0.35), 1, up=-10, mats=FIRES, drag=0.985, step=1)
# polvo a ras del piso
for i in range(18):
    a = i / 18 * math.pi * 2
    puff(BOOM + 1, R.uniform(0.9, 1.3), (math.cos(a) * 0.5, -0.15 + math.sin(a) * 0.4, 0.15), (math.cos(a) * 2.6, math.sin(a) * 1.6, 0.15), 0.3, 1.2, (0.55, 0.46, 0.36), 0.65)
# onda expansiva en el piso
sm, sn, sl, sb = mat('Shock')
setp(sb, base=(1, 0.5, 0.15, 1), emit=(1, 0.45, 0.1, 1), emit_s=3)
fade = sn.new('ShaderNodeValue'); fade.name = 'Fade'
tp = sn.new('ShaderNodeBsdfTransparent'); mx = sn.new('ShaderNodeMixShader')
sl.new(fade.outputs[0], mx.inputs['Fac']); sl.new(tp.outputs[0], mx.inputs[1]); sl.new(sb.outputs[0], mx.inputs[2]); sl.new(mx.outputs[0], sn['Material Output'].inputs['Surface'])
bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.025, location=(0, -0.15, 0.03))
shock = bpy.context.object; shock.data.materials.append(sm); shock.visible_shadow = False
for f, s, a in [(1, 0.001, 0), (BOOM - 1, 0.001, 0), (BOOM, 0.2, 0.8), (BOOM + 12, 3.2, 0)]:
    shock.scale = (s, s, s); shock.keyframe_insert('scale', frame=f)
    fade.outputs[0].default_value = a; fade.outputs[0].keyframe_insert('default_value', frame=f)
# mancha quemada en el piso
qm, qn, ql, qb = mat('Scorch')
grad = qn.new('ShaderNodeTexGradient'); grad.gradient_type = 'SPHERICAL'
tc = qn.new('ShaderNodeTexCoord'); ql.new(tc.outputs['Object'], grad.inputs['Vector'])
nz = noise(qn, 6, 4, 0.6)
mul = qn.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; ql.new(grad.outputs['Fac'], mul.inputs[0]); ql.new(nz.outputs['Fac'], mul.inputs[1])
mul2 = qn.new('ShaderNodeMath'); mul2.operation = 'MULTIPLY'; mul2.inputs[1].default_value = 1.6; ql.new(mul.outputs[0], mul2.inputs[0])
qv = qn.new('ShaderNodeValue'); qv.name = 'Fade'
mul3 = qn.new('ShaderNodeMath'); mul3.operation = 'MULTIPLY'; ql.new(mul2.outputs[0], mul3.inputs[0]); ql.new(qv.outputs[0], mul3.inputs[1])
setp(qb, base=(0.02, 0.015, 0.01, 1), rough=0.95)
ql.new(mul3.outputs[0], qb.inputs['Alpha'])
bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0, -0.15, 0.004))
scorch = bpy.context.object; scorch.data.materials.append(qm); scorch.visible_shadow = False
for f, a in [(1, 0), (BOOM, 0), (BOOM + 3, 0.75), (BOOM + 25, 0.75), (F_END - 2, 0)]:
    qv.outputs[0].default_value = a; qv.outputs[0].keyframe_insert('default_value', frame=f)
# escombros y botín que salen volando
rock = simple('Rock', (0.08, 0.06, 0.045, 1), 0, 0.95)
def fly(o, f0, p, v, spin, bounce=0.3):
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=1); o.keyframe_insert('scale', frame=f0 - 1)
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=f0)
    rot = Vector((0, 0, 0)); bounced = False
    for f in range(f0, F_END + 1):
        o.location = p; o.rotation_euler = rot
        o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        v.z -= 9.8 / FPS; p = p + v / FPS; rot = rot + spin / FPS
        if p.z < 0.05:
            p.z = 0.05
            if not bounced: v.z = -v.z * bounce; v.x *= 0.5; v.y *= 0.5; spin *= 0.5; bounced = True
            else: v = Vector((v.x * 0.7, v.y * 0.7, 0)); spin *= 0.7
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=F_END - 12)
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=F_END - 3)
for i in range(16):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=R.uniform(0.03, 0.07), subdivisions=1)
    o = bpy.context.object; o.data.materials.append(rock)
    d = Vector((R.uniform(-1, 1), R.uniform(-0.7, 0.4), R.uniform(0.3, 1.2))).normalized()
    fly(o, BOOM, C.copy(), d * R.uniform(3.5, 7), Vector((R.uniform(-15, 15), R.uniform(-15, 15), R.uniform(-15, 15))))
_loot = make_loot()
for o in _loot[9:]:
    for c in list(o.children): bpy.data.objects.remove(c, do_unlink=True)
    bpy.data.objects.remove(o, do_unlink=True)
for i, o in enumerate(_loot[:9]):
    d = Vector((math.cos(i / 9 * math.pi * 2) * 0.9, R.uniform(-0.8, 0.2), R.uniform(0.9, 1.4))).normalized()
    fly(o, BOOM + 1, C.copy(), d * R.uniform(4, 6), Vector((R.uniform(-9, 9), R.uniform(-9, 9), R.uniform(-9, 9))), 0.35)

finish('/home/claude/blend/granada.blend')
print('ok granada')
