# StreamV2 — Avión cine: un avión de carga cruza el cielo y suelta la caja; se abre el paracaídas,
# la caja baja hasta la foto, aterriza, se abre y suelta el botín. La foto sale de la caja.
import os, sys, math
os.environ.setdefault('CINE_FEND', '100')
os.environ.setdefault('CINE_SEED', '5')
sys.path.insert(0, '/home/claude/blend')
from blib import *

DROP, POP, LAND, OPEN = 16, 23, 56, 64
# ---------------------------------------------------------------------------------------------
# Avión de carga (verde olivo, cuatro motores, ala alta)
plane = empty('Plane')
def pcube(name, size, loc, m=OLIVE, bev=0.04):
    return cube(name, size, loc, m, plane, bev, 3)
bpy.ops.mesh.primitive_cylinder_add(radius=0.5, depth=4.6, vertices=40, rotation=(0, math.pi / 2, 0))
fus = bpy.context.object; fus.data.materials.append(OLIVE); fus.parent = plane
for p in fus.data.polygons: p.use_smooth = True
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, segments=40, ring_count=20, location=(2.3, 0, 0))
nose = bpy.context.object; nose.scale = (1.3, 1, 0.95); nose.data.materials.append(OLIVE); nose.parent = plane
for p in nose.data.polygons: p.use_smooth = True
bpy.ops.mesh.primitive_cone_add(radius1=0.5, radius2=0.14, depth=2.2, vertices=40, location=(-3.4, 0, 0.22), rotation=(0, -math.pi / 2 + 0.2, 0))
tail = bpy.context.object; tail.data.materials.append(OLIVE); tail.parent = plane
for p in tail.data.polygons: p.use_smooth = True
# cabina (vidrio oscuro)
glass = simple('Glass', (0.02, 0.03, 0.04, 1), 0.2, 0.05, coat=1)
pcube('Cockpit', (0.5, 0.78, 0.22), (2.55, 0, 0.3), glass, 0.06)
pcube('Wing', (1.15, 7.4, 0.12), (0.6, 0, 0.46))
pcube('Fin', (1.2, 0.1, 1.5), (-4.0, 0, 1.15)).rotation_euler = (0, -0.35, 0)
pcube('Stab', (0.8, 2.8, 0.08), (-4.1, 0, 0.42))
prop_m, pn, pl, pb = mat('Prop')
setp(pb, base=(0.05, 0.05, 0.05, 1), alpha=0.35, rough=0.6)
for y in (-2.7, -1.4, 1.4, 2.7):
    cyl('Engine', 0.17, 0.9, (0.95, y, 0.3), OLIVE, plane, (0, math.pi / 2, 0), 24, 0.02)
    cyl('Spinner', 0.07, 0.12, (1.45, y, 0.3), STEEL, plane, (0, math.pi / 2, 0), 16, 0.01)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.62, depth=0.01, vertices=40, location=(1.5, y, 0.3), rotation=(0, math.pi / 2, 0))
    d = bpy.context.object; d.data.materials.append(prop_m); d.parent = plane; d.visible_shadow = False
# letras
text('V2', 0.7, (-4.0, -0.06, 1.15), (math.pi / 2, 0, 0.0), plane)
text('V2 AIRLIFT', 0.26, (0.2, -0.505, 0.05), (math.pi / 2, 0, 0), plane)
plane.scale = (1, 1, 1)
# cruza de izquierda a derecha, atrás y arriba
PY, PZ = 8.0, 3.45
def plane_x(f): return -9.5 + (f - 1) * 0.5
for f in (1, F_END):
    plane.location = (plane_x(f), PY, PZ + (f - 1) * 0.008); plane.rotation_euler = (0.04, -0.03, 0)
    plane.keyframe_insert('location', frame=f); plane.keyframe_insert('rotation_euler', frame=f)
try:
    for fc in plane.animation_data.action.fcurves:
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
except Exception:
    pass
plane.hide_render = False; plane.keyframe_insert('hide_render', frame=46)
plane.hide_render = True; plane.keyframe_insert('hide_render', frame=47)
for o in plane.children_recursive:
    o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False; o.visible_transmission = False

# ---------------------------------------------------------------------------------------------
# La caja con su paracaídas
rig = empty('Rig')
C = build_crate(rig, (0, 0, -(HANG + H + BH + 0.1)))
crate, walls, lid, beacon, flare_tip, glow_l = C['crate'], C['walls'], C['lid'], C['beacon'], C['flare_tip'], C['glow_l']
CH = build_chute(rig)
chute, can, lines = CH['chute'], CH['can'], CH['lines']
rest_z = HANG + H + BH + 0.1
D0 = Vector((plane_x(DROP) - 3.0, PY, PZ - 0.25))
D1 = Vector((D0.x + 2.0, PY - 0.6, PZ - 1.6))
END = Vector((0, 0, rest_z))
def rig_at(f):
    if f < DROP: return D0.copy(), 0.0, 0.0, 0.001
    if f <= POP:
        k = (f - DROP) / (POP - DROP)
        p = D0.lerp(D1, k); p.z = D0.z + (D1.z - D0.z) * k * k
        return p, 0.0, k * 0.4, 1.0
    if f >= LAND: return END.copy(), 0.0, 0.25, 1.0
    k = (f - POP) / (LAND - POP); e = 1 - (1 - k) ** 2.0
    p = D1.lerp(END, e)
    return p, math.sin(f * 0.33) * 0.14 * (1 - e), 0.4 - 0.15 * e, 1.0
for f in range(1, F_END + 1):
    p, sway, yaw, s = rig_at(f)
    rig.location = p; rig.rotation_euler = (0, sway, yaw); rig.scale = (s, s, s)
    rig.keyframe_insert('location', frame=f); rig.keyframe_insert('rotation_euler', frame=f); rig.keyframe_insert('scale', frame=f)
# el paracaídas se abre de golpe
for f, s in [(1, (0.02, 0.02, 0.2)), (POP, (0.02, 0.02, 0.2)), (POP + 3, (0.7, 0.7, 1.3)), (POP + 6, (1.12, 1.12, 0.9)), (POP + 9, (1, 1, 1))]:
    chute.scale = s; chute.keyframe_insert('scale', frame=f)
for o in lines:
    o.hide_render = True; o.keyframe_insert('hide_render', frame=1)
    o.hide_render = False; o.keyframe_insert('hide_render', frame=POP + 2)
    o.hide_render = True; o.keyframe_insert('hide_render', frame=LAND + 1)
# aterriza
for f, s in [(LAND, 1), (LAND + 2, 0.9), (LAND + 5, 1.03), (LAND + 8, 1)]:
    crate.scale = (1 + (1 - s) * 0.5, 1 + (1 - s) * 0.5, s); crate.keyframe_insert('scale', frame=f)
cf = CHUTE.node_tree.nodes['Fade'].outputs[0]
cf.default_value = 1; cf.keyframe_insert('default_value', frame=LAND)
cf.default_value = 0; cf.keyframe_insert('default_value', frame=LAND + 18)
key(chute, 'location', LAND, (0, 0, 0)); key(chute, 'location', LAND + 20, (2.4, 3.2, 1.6))
key(chute, 'rotation_euler', LAND, (0, 0, 0)); key(chute, 'rotation_euler', LAND + 20, (-0.25, 0.5, 0))
key(can, 'scale', LAND, (1, 1, 1)); key(can, 'scale', LAND + 20, (1.15, 1.1, 0.35))
can.visible_shadow = False
bm_ = BEACON.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
for f in range(1, OPEN + 1, 4):
    bm_.default_value = 25; bm_.keyframe_insert('default_value', frame=f)
    bm_.default_value = 0; bm_.keyframe_insert('default_value', frame=f + 2)
# se abre
key(lid, 'location', OPEN, (0, 0, BH + H)); key(lid, 'rotation_euler', OPEN, (0, 0, 0))
key(lid, 'location', OPEN + 4, (0.1, 0.15, BH + H + 1.0)); key(lid, 'rotation_euler', OPEN + 4, (-0.4, 0.3, 0.2))
key(lid, 'location', OPEN + 22, (0.9, 1.6, BH + H + 4.4)); key(lid, 'rotation_euler', OPEN + 22, (-2.6, 1.2, 1.1))
lid.hide_render = False; lid.keyframe_insert('hide_render', frame=OPEN + 21)
lid.hide_render = True; lid.keyframe_insert('hide_render', frame=OPEN + 22)
for i, w in enumerate(walls):
    d = [0, 2, 1, 1][i]; a = -1.25
    key(w, 'rotation_euler', OPEN + d, (0, 0, 0)); key(w, 'rotation_euler', OPEN + d + 7, (a, 0, 0))
    key(w, 'rotation_euler', OPEN + d + 10, (a * 0.9, 0, 0)); key(w, 'rotation_euler', OPEN + d + 13, (a, 0, 0))
gp = GLOW.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
for f, e, g in [(OPEN - 1, 0, 0), (OPEN + 2, 420, 10), (OPEN + 10, 220, 6), (OPEN + 30, 120, 4), (F_END, 100, 3.5)]:
    glow_l.data.energy = e; glow_l.data.keyframe_insert('energy', frame=f)
    gp.default_value = g; gp.keyframe_insert('default_value', frame=f)
# botín
top = Vector((0, 0, BH + H * 0.8))
for i, o in enumerate(make_loot()):
    t0 = OPEN + 1 + (i % 5)
    ang = (i / 14) * math.pi * 2 + R.uniform(-0.2, 0.2)
    v = Vector((math.cos(ang) * R.uniform(1.4, 2.8), math.sin(ang) * R.uniform(0.8, 2.0) - 0.9, R.uniform(4.2, 6.2)))
    spn = Vector((R.uniform(-9, 9), R.uniform(-9, 9), R.uniform(-9, 9)))
    p = top + Vector((R.uniform(-0.25, 0.25), R.uniform(-0.25, 0.25), 0)); rot = Vector((0, 0, 0))
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=1); o.keyframe_insert('scale', frame=t0 - 1)
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=t0)
    bounced = False
    for f in range(t0, F_END + 1):
        o.location = p; o.rotation_euler = rot
        o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        v.z -= 9.8 / FPS; p = p + v / FPS; rot = rot + spn / FPS
        if p.z < 0.06:
            p.z = 0.06
            if not bounced: v.z = -v.z * 0.35; v.x *= 0.6; v.y *= 0.6; spn *= 0.5; bounced = True
            else: v = Vector((v.x * 0.8, v.y * 0.8, 0)); spn *= 0.8
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=F_END - 14)
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=F_END - 4)
# humo de bengala (desde que se abre el paracaídas) y polvo al aterrizar
def flare_world(f):
    p, sway, yaw, s = rig_at(f)
    M = Matrix.Translation(p) @ Euler((0, sway, yaw)).to_matrix().to_4x4() @ Matrix.Scale(s, 4)
    local = Vector((W / 2 + 0.17 + math.sin(0.28) * 0.34, -(W / 2 - 0.05), -(HANG + H + BH + 0.1) + BH + math.cos(0.28) * 0.34))
    return M @ local
for f in range(POP, 82):
    for _ in range(1 if f % 2 else 2):
        c = (0.85 + R.uniform(-0.05, 0.1), 0.12 + R.uniform(0, 0.12), 0.08 + R.uniform(0, 0.06))
        puff(f, R.uniform(1.3, 2.0), flare_world(f), (R.uniform(-0.45, 0.55) + 0.3, R.uniform(-0.3, 0.4), R.uniform(0.6, 1.2)), 0.15, R.uniform(1.2, 2.1), c, 0.65, 0.12)
for i in range(18):
    a = i / 18 * math.pi * 2
    puff(LAND, R.uniform(0.9, 1.3), (math.cos(a) * 0.7, math.sin(a) * 0.7, 0.15), (math.cos(a) * 1.6, math.sin(a) * 1.0, 0.12), 0.3, 1.0, (0.62, 0.52, 0.4), 0.6)

finish('/home/claude/blend/avion.blend')
print('ok avion')
