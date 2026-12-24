# StreamV2 — piezas de los overlays hechas en Blender (fondo transparente). Uso:
#   python3 ovscenes.py <pieza>   (cargador | boost | boostpop | podio | sarten | placas | placaswing)
# Cada pieza guarda un .blend y un .json con dónde van las cosas de HTML (fotos, números) en la imagen.
import os, sys, math, json
PIECE = sys.argv[-1]
os.environ['CINE_FEND'] = {'cargador': '31', 'boostpop': '36', 'placaswing': '44'}.get(PIECE, '1')
sys.path.insert(0, '/home/claude/blend')
import blib
from blib import *
from bpy_extras.object_utils import world_to_camera_view

sc.render.use_motion_blur = PIECE in ('boostpop', 'placaswing')
sc.cycles.samples = 32
sc.view_settings.exposure = -0.6
# luz de estudio: principal suave, contra y relleno (el sol queda bajito)
sun.data.energy = 1.6
key_l = bpy.data.objects.new('Key', bpy.data.lights.new('Key', 'AREA')); key_l.data.energy = 600; key_l.data.size = 4
key_l.location = (-4, -5, 6); look(key_l, (0, 0, 1)); sc.collection.objects.link(key_l)
fill = bpy.data.objects.new('Fill', bpy.data.lights.new('Fill', 'AREA')); fill.data.energy = 160; fill.data.size = 5; fill.data.color = (0.85, 0.9, 1)
fill.location = (5, -4, 2); look(fill, (0, 0, 1)); sc.collection.objects.link(fill)
rim.data.energy = 420

def frame_cam(loc, target, lens, rx, ry):
    cam.location = loc; look(cam, target); cam.data.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    blib.CAM_Q = cam.rotation_euler.to_quaternion()
    bpy.context.view_layer.update()
def scr(p):
    v = world_to_camera_view(sc, cam, Vector(p)); return [round(v.x, 4), round(1 - v.y, 4)]
def save(meta=None):
    finish(f'/home/claude/blend/ov_{PIECE}.blend')
    if meta is not None: json.dump(meta, open(f'/home/claude/blend/ov_{PIECE}.json', 'w'), indent=1)
    print('ok', PIECE, meta)
def rot_to(o, d):
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(d).normalized().to_track_quat('Z', 'Y')

# ---------------------------------------------------------------------------------------------
def cartridge(parent=None, case_m=BRASS, tip_m=COPPER):
    g = empty('Round', (0, 0, 0), parent)
    cyl('Rim', 0.1, 0.03, (0, 0, 0.015), case_m, g, verts=24, bevel=0.006)
    cyl('Case', 0.094, 0.5, (0, 0, 0.28), case_m, g, verts=24, bevel=0.01)
    bpy.ops.mesh.primitive_cone_add(radius1=0.094, radius2=0.064, depth=0.07, location=(0, 0, 0.565), vertices=24); o = bpy.context.object; o.data.materials.append(case_m); o.parent = g
    cyl('Neck', 0.064, 0.09, (0, 0, 0.64), case_m, g, verts=24, bevel=0.004)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.064, segments=24, ring_count=16, location=(0, 0, 0.7)); o = bpy.context.object; o.scale = (1, 1, 2.6); o.data.materials.append(tip_m); o.parent = g
    for c in g.children:
        for p in c.data.polygons: p.use_smooth = True
    return g

if PIECE == 'cargador':
    # Cargador curvo transparente con 30 balas (un cuadro por cada cantidad de balas: 0 a 30)
    Rr, A, Wd, D, CAP = 6, 0.52, 0.95, 0.62, 30
    def P(t, off):
        a = A * t; r = Rr + off
        return Vector((Rr - r * math.cos(a), -r * math.sin(a)))
    def outline_obj(name, o1, o2, depth, m, bev=0.03, n=40):
        cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
        cu.extrude = depth / 2; cu.bevel_depth = bev; cu.bevel_resolution = 3
        sp = cu.splines.new('POLY')
        pts = [P(i / n, o1) for i in range(n + 1)] + [P(1 - i / n, o2) for i in range(n + 1)]
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts): sp.points[i].co = (p.x, p.y, 0, 1)
        sp.use_cyclic_u = True
        o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); o.data.materials.append(m)
        o.rotation_euler = (math.pi / 2, 0, 0)
        return o
    mag = empty('Mag')
    poly, pn, pl, pb = mat('Polymer')
    setp(pb, base=(0.16, 0.13, 0.09, 1), rough=0.22, coat=1, alpha=0.32)
    edge = simple('Edge', (0.02, 0.02, 0.022, 1), 0.1, 0.45)
    shell = outline_obj('Shell', Wd / 2, -Wd / 2, D, poly, 0.035); shell.parent = mag
    for o1, o2 in [(Wd / 2 + 0.01, Wd / 2 - 0.09), (-Wd / 2 + 0.09, -Wd / 2 - 0.01)]:
        outline_obj('Spine', o1, o2, D + 0.1, edge, 0.02).parent = mag
    for sz in (-1, 1): cube('Lip', (Wd - 0.16, 0.08, 0.06), (0.02, sz * (D / 2 - 0.02), 0.06), STEEL, mag)
    e = P(1, 0)
    plate = cube('Plate', (Wd + 0.24, D + 0.2, 0.2), (e.x + math.sin(A) * 0.1, 0, e.y - math.cos(A) * 0.1), edge, mag, 0.05, 3)
    plate.rotation_euler = (0, -A, 0)
    t = text('V2 · 30', 0.17, (0, -(D + 0.2) / 2 - 0.002, 0), (math.pi / 2, 0, 0), plate, FONT, simple('Amber', (1, 0.62, 0.05, 1), 0, 0.5))
    follower = cube('Follower', (Wd - 0.16, D - 0.12, 0.08), (0, 0, 0), simple('Orange', (1, 0.35, 0.03, 1), 0, 0.4, coat=0.6), mag, 0.02)
    slots = []
    for i in range(CAP):
        tt = 0.955 - (i * 0.9) / (CAP - 1); side = 1 if i % 2 else -1
        p = P(tt, side * 0.035)
        r = cartridge(mag)
        a = A * tt
        r.location = (p.x - math.cos(a) * 0.4 * 0.84, side * 0.115, p.y - math.sin(a) * 0.4 * 0.84)
        rot_to(r, (math.cos(a), 0, math.sin(a))); r.scale = (0.84, 0.84, 0.84)
        slots.append((r, tt))
    # cuadro n = n balas
    for f in range(0, CAP + 1):
        fr = f + 1
        for i, (r, tt) in enumerate(slots):
            r.hide_render = i >= f; r.keyframe_insert('hide_render', frame=fr)
            for c in r.children: c.hide_render = i >= f; c.keyframe_insert('hide_render', frame=fr)
        if f < CAP:
            tt = 0.985 if f == 0 else slots[f - 1][1] - 0.05
            p = P(tt, 0); a = A * tt
            follower.location = (p.x, 0, p.y); follower.rotation_euler = (0, -a, 0); follower.hide_render = False
        else: follower.hide_render = True
        follower.keyframe_insert('location', frame=fr); follower.keyframe_insert('rotation_euler', frame=fr); follower.keyframe_insert('hide_render', frame=fr)
    mag.rotation_euler = (0, 0.04, -0.2)
    mag.location = (-0.15, 0, 3.3)
    floor.location.z = 0
    frame_cam((0.55, -9.2, 1.9), (0.55, 0, 1.75), 62, 840, 860)
    sc.frame_start, sc.frame_end = 1, CAP + 1
    save({})

elif PIECE in ('boost', 'boostpop'):
    # Lata de bebida de energía (y su barra de boost en 4 partes: vacía y llena)
    can_g = empty('CanG', (-0.95, 0.1, 0))
    lab, ln, ll, lb = mat('Label')
    tc = ln.new('ShaderNodeTexCoord'); sep = ln.new('ShaderNodeSeparateXYZ'); ll.new(tc.outputs['Object'], sep.inputs[0])
    at = ln.new('ShaderNodeMath'); at.operation = 'ARCTAN2'; ll.new(sep.outputs['Y'], at.inputs[0]); ll.new(sep.outputs['X'], at.inputs[1])
    # franjas diagonales naranjas sobre negro
    ad = ln.new('ShaderNodeMath'); ad.operation = 'ADD'; ll.new(at.outputs[0], ad.inputs[0]); ll.new(sep.outputs['Z'], ad.inputs[1])
    mu = ln.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 1.6; ll.new(ad.outputs[0], mu.inputs[0])
    fr_ = ln.new('ShaderNodeMath'); fr_.operation = 'FRACT'; ll.new(mu.outputs[0], fr_.inputs[0])
    gt = ln.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.78; ll.new(fr_.outputs[0], gt.inputs[0])
    mx = ln.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (0.02, 0.018, 0.016, 1); mx.inputs['B'].default_value = (1, 0.3, 0.02, 1)
    ll.new(gt.outputs[0], mx.inputs['Factor']); ll.new(mx.outputs['Result'], lb.inputs['Base Color'])
    setp(lb, metal=0.65, rough=0.28, coat=0.6)
    body = cyl('CanBody', 0.5, 1.6, (0, 0, 0.88), lab, can_g, verts=64, bevel=0.0)
    cyl('Bottom', 0.48, 0.08, (0, 0, 0.04), ALU, can_g, verts=64, bevel=0.03)
    bpy.ops.mesh.primitive_cone_add(radius1=0.5, radius2=0.41, depth=0.16, vertices=64, location=(0, 0, 1.76)); o = bpy.context.object; o.data.materials.append(ALU); o.parent = can_g
    for p in o.data.polygons: p.use_smooth = True
    cyl('Lid', 0.42, 0.04, (0, 0, 1.86), ALU, can_g, verts=64, bevel=0.015)
    tabp = empty('TabPivot', (0, 0.08, 1.885), can_g)
    tab = cube('Tab', (0.16, 0.26, 0.015), (0, -0.07, 0.0), ALU, tabp, 0.006)
    # letras de la etiqueta
    t1 = text('BOOST', 0.36, (0, -0.505, 0.95), (math.pi / 2, math.pi / 2, 0), can_g, FONT, simple('Bone', (0.95, 0.9, 0.8, 1), 0, 0.5))
    t1.data.extrude = 0.004
    sw = bpy.data.objects[t1.name].modifiers.new('Bend', 'SIMPLE_DEFORM'); sw.deform_method = 'BEND'; sw.angle = math.radians(-50); sw.deform_axis = 'Y'
    text('ENERGY · V2', 0.11, (0.0, -0.505, 0.32), (math.pi / 2, 0, 0), can_g, FONT2, simple('Amber2', (1, 0.45, 0.05, 1), 0, 0.5))
    can_g.rotation_euler = (0, 0, 0.35)
    # barra de 4 partes
    SEG, SW, GAP = 4, 0.86, 0.1
    total = SEG * SW + (SEG - 1) * GAP
    bar = empty('Bar', (-total / 2, -1.25, 0.32))
    frame_m = simple('BarFrame', (0.03, 0.033, 0.03, 1), 0.6, 0.4)
    cube('Plate', (total + 0.3, 0.42, 0.46), (total / 2, 0.08, 0), frame_m, bar, 0.08, 3)
    glass, gn, gl, gb = mat('BarGlass'); setp(gb, base=(0.25, 0.27, 0.3, 1), rough=0.08, coat=1, alpha=0.25)
    core_m = simple('Core', (1, 0.3, 0.0, 1), 0, 0.4, (1, 0.22, 0.0, 1), 0.7)
    cores = []
    for i in range(SEG):
        x = i * (SW + GAP) + SW / 2
        cube('Cap', (SW, 0.3, 0.3), (x, -0.12, 0), glass, bar, 0.07, 3)
        cores.append(cube('CoreSeg', (SW - 0.1, 0.2, 0.2), (x, -0.12, 0), core_m, bar, 0.04, 2))
    frame_cam((0, -7.6, 2.0), (-0.05, 0, 0.78), 52, 800, 680)
    meta = {'bar': [scr((-total / 2, -1.37, 0.32)), scr((total / 2, -1.37, 0.32))]}
    if PIECE == 'boost':
        # solo la barra (la lata va aparte: es el primer cuadro de boostpop)
        for o in [can_g] + list(can_g.children_recursive): o.hide_render = True
        # cuadro 1: barra vacía (sin carga) · cuadro 2: barra llena
        for c in cores:
            c.hide_render = True; c.keyframe_insert('hide_render', frame=1)
            c.hide_render = False; c.keyframe_insert('hide_render', frame=2)
        sc.frame_start, sc.frame_end = 1, 2
    else:
        # se abre la lata: tiembla, la lengüeta se levanta y sale espuma
        for c in cores: c.hide_render = True
        for o in bar.children: o.hide_render = True
        bar.hide_render = True
        for f in range(1, 37):
            k = f / 36
            can_g.rotation_euler = (math.sin(f * 1.7) * 0.03 * (1 - k), math.sin(f * 2.3) * 0.05 * max(0, 1 - f / 14), 0.35)
            can_g.location = (-0.95, 0.1, abs(math.sin(f * 0.9)) * 0.06 * max(0, 1 - f / 14))
            can_g.keyframe_insert('rotation_euler', frame=f); can_g.keyframe_insert('location', frame=f)
            tabp.rotation_euler = (-min(1, max(0, (f - 12) / 5)) * 1.3, 0, 0); tabp.keyframe_insert('rotation_euler', frame=f)
        top = can_g.matrix_world @ Vector((0, 0, 1.9))
        for f in range(14, 30):
            for _ in range(4):
                d = Vector((R.uniform(-0.5, 0.5), R.uniform(-0.5, 0.3), 1)).normalized()
                puff(f, R.uniform(0.5, 0.9), top, d * R.uniform(2.5, 5), 0.12, R.uniform(0.35, 0.6), (0.98, 0.95, 0.9), 0.9, up=-6, drag=0.93)
            for _ in range(3):
                d = Vector((R.uniform(-0.6, 0.6), R.uniform(-0.6, 0.3), 1)).normalized()
                puff(f, R.uniform(0.3, 0.6), top, d * R.uniform(4, 8), 0.05, 0.02, (1, 0.5, 0.08), 1, up=-9, mats=FIRES, step=1)
        sc.frame_start, sc.frame_end = 1, 36
    save(meta)

elif PIECE == 'podio':
    # Cajas militares de madera apiladas: 1º al centro (dos cajas), 2º izquierda, 3º derecha
    def wood_mat(name):
        m, n, l, b = mat(name)
        tc = n.new('ShaderNodeTexCoord')
        wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 1.4; wv.inputs['Distortion'].default_value = 11; wv.inputs['Detail'].default_value = 3
        l.new(tc.outputs['Object'], wv.inputs['Vector'])
        ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (0.27, 0.15, 0.065, 1); ramp.color_ramp.elements[1].color = (0.37, 0.22, 0.1, 1)
        l.new(wv.outputs['Fac'], ramp.inputs[0]); l.new(ramp.outputs['Color'], b.inputs['Base Color'])
        bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.15; l.new(wv.outputs['Fac'], bump.inputs['Height']); l.new(bump.outputs[0], b.inputs['Normal'])
        setp(b, rough=0.75)
        return m
    WOOD = wood_mat('Wood'); WOOD2 = wood_mat('Wood2')
    WOOD2.node_tree.nodes['Color Ramp'].color_ramp.elements[1].color = (0.33, 0.19, 0.08, 1)
    INK = simple('Ink', (0.02, 0.018, 0.012, 1), 0, 0.8)
    def wcrate(w, h, d, loc, label='', sub='', rz=0.0):
        g = empty('WC', loc); g.rotation_euler = (0, 0, rz)
        cube('Body', (w - 0.08, d - 0.08, h - 0.08), (0, 0, h / 2), WOOD, g, 0.01)
        # tablas del marco
        for z in (0.05, h - 0.05): cube('Board', (w, d, 0.1), (0, 0, z), WOOD2, g, 0.012)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cube('Post', (0.1, 0.1, h), (sx * (w / 2 - 0.05), sy * (d / 2 - 0.05), h / 2), WOOD2, g, 0.012)
                for z in (0.07, h - 0.07): cube('Corner', (0.15, 0.15, 0.15), (sx * (w / 2 - 0.04), sy * (d / 2 - 0.04), z), STEEL, g, 0.025, 3)
        for z in (h * 0.36, h * 0.64): cube('Slat', (w - 0.12, 0.012, 0.01), (0, -d / 2 + 0.035, z), INK, g, 0)
        if label: text(label, h * 0.62, (0, -d / 2 + 0.03, h * 0.5 + (0.04 if not sub else 0.08)), (math.pi / 2, 0, 0), g, FONT, INK)
        if sub: text(sub, 0.1, (0, -d / 2 + 0.03, 0.2), (math.pi / 2, 0, 0), g, FONT, INK)
        for sx in (-1, 1):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.12, minor_radius=0.022, location=(sx * (w / 2 + 0.01), 0, h * 0.62), rotation=(0, math.pi / 2, 0))
            t = bpy.context.object; t.data.materials.append(simple('Rope', (0.35, 0.27, 0.15, 1), 0, 0.9)); t.parent = g
        return g
    X = [0, -2.08, 2.08]; Hs = [1.75, 1.2, 0.85]
    wcrate(1.95, 0.95, 1.5, (0, 0, 0), '', 'V2 · AMMO 7.62')
    wcrate(1.7, 0.8, 1.3, (0, 0, 0.95), '1', '', 0.05)
    wcrate(1.85, 1.2, 1.45, (X[1], 0, 0), '2', '', 0.06)
    wcrate(1.85, 0.85, 1.45, (X[2], 0, 0), '3', '', -0.07)
    for i, o in enumerate(make_loot()):
        if i in (0, 1, 2, 5, 10):
            o.location = [(-3.05, -0.95, 0.21), (2.95, -1.0, 0.15), (-0.9, -1.05, 0.05), (-0.72, -1.1, 0.05), (-1.05, -1.15, 0.05)][[0, 1, 2, 5, 10].index(i)]
            o.rotation_euler = [(0, 0, 0.6), (0, 0, 0.5), (math.pi / 2, 0, 0.4), (math.pi / 2, 0, 0.9), (math.pi / 2, 0, 1.4)][[0, 1, 2, 5, 10].index(i)]
            o.scale = (1.3, 1.3, 1.3) if i < 2 else (1, 1, 1)
        else:
            for c in list(o.children): bpy.data.objects.remove(c, do_unlink=True)
            bpy.data.objects.remove(o, do_unlink=True)
    frame_cam((0, -11, 2.6), (0, 0, 1.25), 56, 1064, 760)
    save({'spots': [{'top': scr((X[i], 0, Hs[i])), 'face': scr((X[i], -0.75, Hs[i] / 2))} for i in range(3)]})

elif PIECE == 'sarten':
    # La sartén (negra con aro dorado) clavada en una caja de madera
    wood = simple('WoodS', (0.32, 0.19, 0.08, 1), 0, 0.75)
    g = empty('Crate', (0, 0, 0))
    cube('Body', (2.2, 1.3, 0.8), (0, 0, 0.4), wood, g, 0.02)
    for z in (0.05, 0.75): cube('Board', (2.3, 1.4, 0.1), (0, 0, z), simple('WoodD', (0.22, 0.12, 0.05, 1), 0, 0.7), g, 0.012)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for z in (0.07, 0.73): cube('Corner', (0.15, 0.15, 0.15), (sx * 1.1, sy * 0.65, z), STEEL, g, 0.025, 3)
    text('V2 · MVP', 0.16, (0, -0.652, 0.42), (math.pi / 2, 0, 0), g, FONT, simple('InkS', (0.03, 0.02, 0.01, 1), 0, 0.8))
    IRON = simple('Iron', (0.025, 0.025, 0.028, 1), 0.7, 0.38)
    pan = empty('Pan', (0, 0, 0))
    bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=0.05, vertices=96, location=(0, 0, 0.025)); o = bpy.context.object; o.data.materials.append(IRON); o.parent = pan
    bpy.ops.mesh.primitive_cone_add(radius1=1.0, radius2=1.12, depth=0.28, vertices=96, end_fill_type='NOTHING', location=(0, 0, 0.16)); o = bpy.context.object; o.data.materials.append(IRON); o.parent = pan
    sol = o.modifiers.new('S', 'SOLIDIFY'); sol.thickness = 0.04
    for p in o.data.polygons: p.use_smooth = True
    bpy.ops.mesh.primitive_torus_add(major_radius=1.12, minor_radius=0.035, location=(0, 0, 0.3)); o = bpy.context.object; o.data.materials.append(GOLD); o.parent = pan
    for p in o.data.polygons: p.use_smooth = True
    cyl('Handle', 0.11, 1.2, (1.7, 0, 0.18), IRON, pan, (0, math.pi / 2 - 0.1, 0), 24, 0.02)
    cyl('Grip', 0.14, 0.6, (1.95, 0, 0.2), simple('GripW', (0.12, 0.05, 0.02, 1), 0, 0.6), pan, (0, math.pi / 2 - 0.1, 0), 24, 0.03)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.1, minor_radius=0.035, location=(2.4, 0, 0.24)); o = bpy.context.object; o.data.materials.append(GOLD); o.parent = pan
    # de frente, inclinada hacia atrás y con el mango hacia abajo a la derecha, metido en la caja
    pan.rotation_euler = (math.pi / 2 - 0.5, 0.72, 0)
    pan.scale = (0.85, 0.85, 0.85)
    pan.location = (-0.55, 0, 2.05)
    frame_cam((0, -10, 1.7), (0, 0, 1.3), 78, 800, 620)
    bpy.context.view_layer.update()
    c = pan.matrix_world @ Vector((0, 0, 0.06))
    save({'photo': scr(c), 'squash': round(math.cos(0.5), 3)})

elif PIECE in ('placas', 'placaswing'):
    # Placas militares con cadena de bolitas
    STEELP = simple('TagSteel', (0.72, 0.73, 0.75, 1), 1, 0.3)
    def tag(name, lines, loc, rz, parent):
        g = empty(name, loc, parent); g.rotation_euler = (0, rz, 0)
        cu = bpy.data.curves.new('TagC', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = 0.018; cu.bevel_depth = 0.012; cu.bevel_resolution = 3
        w, h, r = 1.6, 1.0, 0.26
        pts = []
        for cx, cz, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
            for k in range(7):
                a = math.radians(a0 + k * 15); pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for i, (x, z) in enumerate(pts): sp.points[i].co = (x, z, 0, 1)
        sp.use_cyclic_u = True
        hole = cu.splines.new('POLY'); hole.points.add(15)
        for i in range(16): a = i / 16 * math.pi * 2; hole.points[i].co = (-w / 2 + 0.19 + math.cos(a) * 0.075, math.sin(a) * 0.075, 0, 1)
        hole.use_cyclic_u = True
        o = bpy.data.objects.new('Tag', cu); sc.collection.objects.link(o); o.data.materials.append(STEELP); o.parent = g; o.rotation_euler = (math.pi / 2, 0, 0)
        ink = simple('TagInk', (0.08, 0.085, 0.09, 1), 0.8, 0.45)
        for i, (txt, sz, z) in enumerate(lines):
            t = text(txt, sz, (-w / 2 + 0.42, -0.035, z), (math.pi / 2, 0, 0), g, FONT, ink); t.data.align_x = 'LEFT'; t.data.extrude = 0.004
        return g
    rig = empty('Rig', (0, 0, 1.0))
    piv = empty('Pivot', (-0.55, 0, 0.42), rig)
    back = tag('Back', [('V2 GAMING', 0.17, 0.2), ('SQUAD · 26', 0.13, 0.0), ('O POS', 0.13, -0.2)], (0.68, 0.09, -0.08), 0.32, piv)
    front = tag('Front', [('V2 GAMING', 0.17, 0.2), ('SEGUIDOR', 0.15, -0.0), ('NO. 0426 · MX', 0.11, -0.2)], (0.62, -0.03, -0.18), 0.22, piv)
    pts = [Vector(p) for p in [(-1.6, 0.2, 1.9), (-0.95, 0, 0.95), (-0.62, -0.03, 0.5), (-0.4, -0.02, 0.62), (0.2, 0.1, 1.6), (0.6, 0.2, 2.2)]]
    def cat(t):
        n = len(pts) - 1; i = min(int(t * n), n - 1); u = t * n - i
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
        return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
    for i in range(70):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.032, segments=10, ring_count=6, location=cat(i / 69) + Vector((0, 0, 1.0)))
        b = bpy.context.object; b.data.materials.append(ALU)
    rig.rotation_euler = (0, 0, 0.25)
    floor.hide_render = True
    frame_cam((0.12, -4.6, 1.4), (0.12, 0, 1.22), 72, 504, 396)
    if PIECE == 'placaswing':
        for f in range(1, 45):
            k = (f - 1) / 43; d = 1 - k
            piv.rotation_euler = (math.sin(k * math.pi * 3.3) * 0.5 * d, math.sin(k * math.pi * 5) * 0.45 * d * d, 0)
            piv.keyframe_insert('rotation_euler', frame=f)
            front.rotation_euler = (0, 0.22, math.sin(k * math.pi * 4 + 1) * 0.2 * d); front.keyframe_insert('rotation_euler', frame=f)
        sc.frame_start, sc.frame_end = 1, 44
    save({})
