# StreamV2 — Airdrop cinemático: escena de Blender hecha con código (caja de suministros, paracaídas,
# bengala de humo rojo, botín) y animada para renderizarse con fondo transparente.
import bpy, bmesh, math, random, sys
from mathutils import Vector, Euler, Matrix

R = random.Random(7)
D = '/home/claude/blend/'
FPS, F_END = 30, 92
LAND = 40        # aterriza
OPEN = 50        # se abre
W, H, T, BH = 1.3, 1.02, 0.07, 0.12
HANG = 0.7       # de la tapa al punto donde se juntan las cuerdas

# ---------------------------------------------------------------------------------------------
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, F_END
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 640
sc.render.use_persistent_data = True
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.45
sc.cycles.samples = 12
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2
sc.cycles.use_denoising = True
sc.cycles.transparent_max_bounces = 28
sc.cycles.max_bounces = 4
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'
sc.view_settings.exposure = -0.9
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'

# ---------------------------------------------------------------------------------------------
# Luz: cielo de tarde + sol
world = bpy.data.worlds.new('W'); sc.world = world
world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
bg = wn['Background']
try:
    sky = wn.new('ShaderNodeTexSky')
    types = [i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items]
    sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in types else ('NISHITA' if 'NISHITA' in types else types[0])
    try: sky.sun_elevation = math.radians(28); sky.sun_rotation = math.radians(-35)
    except Exception: pass
    try: sky.sun_disc = False
    except Exception: pass
    wl.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 0.12
except Exception as e:
    print('sky', e); bg.inputs[0].default_value = (0.55, 0.62, 0.75, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
sun.data.energy = 3.2; sun.data.angle = math.radians(3); sun.data.color = (1, 0.93, 0.82)
sun.rotation_euler = Euler((math.radians(52), 0, math.radians(-38)))
sc.collection.objects.link(sun)
rim = bpy.data.objects.new('Rim', bpy.data.lights.new('Rim', 'AREA'))
rim.data.energy = 260; rim.data.size = 3; rim.data.color = (0.75, 0.85, 1)
rim.location = (3.5, 4, 3.5); rim.rotation_euler = Euler((math.radians(-60), 0, math.radians(140)))
sc.collection.objects.link(rim)

cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
cam.data.lens = 50
cam.location = (0, -7.2, 2.15)
sc.collection.objects.link(cam); sc.camera = cam
def look(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
look(cam, (0, 0, 1.55))

# piso que solo recibe sombras
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
floor = bpy.context.object; floor.name = 'Floor'; floor.is_shadow_catcher = True

# ---------------------------------------------------------------------------------------------
# Materiales
def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']
def setp(b, **kw):
    names = {'base': 'Base Color', 'metal': 'Metallic', 'rough': 'Roughness', 'alpha': 'Alpha', 'emit': 'Emission Color', 'emit_s': 'Emission Strength', 'coat': 'Coat Weight', 'sheen': 'Sheen Weight', 'trans': 'Transmission Weight'}
    for k, v in kw.items():
        b.inputs[names[k]].default_value = v
def noise(n, scale=8, detail=6, rough=0.6):
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough
    return t

def painted(name, c1, c2, wear=0.55):
    """Pintura militar con manchas, mugre en las esquinas y metal pelado en las orillas."""
    m, n, l, b = mat(name)
    nz = noise(n, 6, 8, 0.65)
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = c1; ramp.color_ramp.elements[1].color = c2
    l.new(nz.outputs['Fac'], ramp.inputs[0])
    # orillas gastadas: diferencia entre la normal biselada y la real
    bev = n.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = 0.025
    geo = n.new('ShaderNodeNewGeometry')
    dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    l.new(bev.outputs[0], dot.inputs[0]); l.new(geo.outputs['Normal'], dot.inputs[1])
    edge = n.new('ShaderNodeMath'); edge.operation = 'SUBTRACT'; edge.inputs[0].default_value = 1; l.new(dot.outputs['Value'], edge.inputs[1])
    emul = n.new('ShaderNodeMath'); emul.operation = 'MULTIPLY'; emul.inputs[1].default_value = 14; l.new(edge.outputs[0], emul.inputs[0])
    nz2 = noise(n, 40, 6, 0.7)
    wmask = n.new('ShaderNodeMath'); wmask.operation = 'MULTIPLY'; l.new(emul.outputs[0], wmask.inputs[0]); l.new(nz2.outputs['Fac'], wmask.inputs[1])
    wthr = n.new('ShaderNodeMath'); wthr.operation = 'GREATER_THAN'; wthr.inputs[1].default_value = wear; l.new(wmask.outputs[0], wthr.inputs[0])
    # mugre en lo hundido
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.25
    grime = n.new('ShaderNodeMix'); grime.data_type = 'RGBA'; grime.inputs['B'].default_value = (0.09, 0.07, 0.04, 1)
    inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; l.new(ao.outputs['AO'], inv.inputs[1])
    l.new(inv.outputs[0], grime.inputs['Factor']); l.new(ramp.outputs['Color'], grime.inputs['A'])
    metal = n.new('ShaderNodeMix'); metal.data_type = 'RGBA'; metal.inputs['B'].default_value = (0.55, 0.55, 0.52, 1)
    l.new(wthr.outputs[0], metal.inputs['Factor']); l.new(grime.outputs['Result'], metal.inputs['A'])
    l.new(metal.outputs['Result'], b.inputs['Base Color'])
    mm = n.new('ShaderNodeMapRange'); mm.inputs['To Min'].default_value = 0.25; mm.inputs['To Max'].default_value = 1.0
    l.new(wthr.outputs[0], mm.inputs[0]); l.new(mm.outputs[0], b.inputs['Metallic'])
    rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.62; rr.inputs['To Max'].default_value = 0.32
    l.new(wthr.outputs[0], rr.inputs[0]); l.new(rr.outputs[0], b.inputs['Roughness'])
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.08; l.new(nz2.outputs['Fac'], bump.inputs['Height']); l.new(bump.outputs[0], b.inputs['Normal'])
    return m

OLIVE = painted('Olive', (0.12, 0.15, 0.06, 1), (0.2, 0.23, 0.1, 1), 0.5)
STEEL = painted('Steel', (0.035, 0.038, 0.035, 1), (0.07, 0.07, 0.065, 1), 0.42)
def simple(name, col, metal=0.0, rough=0.5, emit=None, es=0.0, coat=0.0):
    m, n, l, b = mat(name)
    setp(b, base=col, metal=metal, rough=rough, coat=coat)
    if emit: setp(b, emit=emit, emit_s=es)
    return m
BONE = None
def stencil_mat():
    m, n, l, b = mat('Stencil')
    setp(b, base=(0.82, 0.78, 0.66, 1), rough=0.7)
    nz = noise(n, 55, 4, 0.6)
    th = n.new('ShaderNodeMath'); th.operation = 'GREATER_THAN'; th.inputs[1].default_value = 0.4; l.new(nz.outputs['Fac'], th.inputs[0])
    l.new(th.outputs[0], b.inputs['Alpha'])
    return m
BONE = stencil_mat()
def hazard_mat():
    m, n, l, b = mat('Hazard')
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sep.inputs[0])
    add = n.new('ShaderNodeMath'); add.operation = 'ADD'; l.new(sep.outputs['X'], add.inputs[0]); l.new(sep.outputs['Z'], add.inputs[1])
    mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 9; l.new(add.outputs[0], mul.inputs[0])
    fr = n.new('ShaderNodeMath'); fr.operation = 'FRACT'; l.new(mul.outputs[0], fr.inputs[0])
    gt = n.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5; l.new(fr.outputs[0], gt.inputs[0])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (0.9, 0.55, 0.02, 1); mix.inputs['B'].default_value = (0.02, 0.02, 0.018, 1)
    l.new(gt.outputs[0], mix.inputs['Factor']); l.new(mix.outputs['Result'], b.inputs['Base Color'])
    setp(b, rough=0.55, metal=0.2)
    return m
HAZ = hazard_mat()
INNER = simple('Inner', (0.03, 0.035, 0.02, 1), 0.2, 0.9)
ALU = simple('Alu', (0.8, 0.8, 0.82, 1), 1, 0.25)
RED = simple('Red', (0.7, 0.03, 0.02, 1), 0, 0.4, coat=0.5)
WHITE = simple('White', (0.85, 0.83, 0.78, 1), 0, 0.5)
BEACON = simple('Beacon', (1, 0.1, 0.05, 1), 0, 0.3, (1, 0.1, 0.04, 1), 0)
FLARE_TIP = simple('FlareTip', (1, 0.2, 0.1, 1), 0, 0.3, (1, 0.15, 0.05, 1), 40)
GLOW = simple('Glow', (1, 0.8, 0.4, 1), 0, 0.5, (1, 0.72, 0.3, 1), 0)
BRASS = simple('Brass', (0.85, 0.6, 0.25, 1), 1, 0.25)
COPPER = simple('Copper', (0.8, 0.38, 0.2, 1), 1, 0.3)
GOLD = simple('Gold', (1, 0.72, 0.2, 1), 1, 0.2)
GREEN = simple('Green', (0.06, 0.32, 0.1, 1), 0, 0.4, coat=0.8)
CORD = simple('Cord', (0.05, 0.045, 0.035, 1), 0, 0.8)

def chute_mat():
    m, n, l, b = mat('Chute')
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sep.inputs[0])
    at = n.new('ShaderNodeMath'); at.operation = 'ARCTAN2'; l.new(sep.outputs['Y'], at.inputs[0]); l.new(sep.outputs['X'], at.inputs[1])
    mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 12 / (2 * math.pi) / 2; l.new(at.outputs[0], mul.inputs[0])
    fr = n.new('ShaderNodeMath'); fr.operation = 'FRACT'; l.new(mul.outputs[0], fr.inputs[0])
    gt = n.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5; l.new(fr.outputs[0], gt.inputs[0])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (1.0, 0.22, 0.02, 1); mix.inputs['B'].default_value = (0.86, 0.83, 0.74, 1)
    l.new(gt.outputs[0], mix.inputs['Factor']); l.new(mix.outputs['Result'], b.inputs['Base Color'])
    setp(b, rough=0.85, sheen=0.5)
    b.inputs['Subsurface Weight'].default_value = 0.0
    # tela delgada: deja pasar luz
    tr = n.new('ShaderNodeBsdfTranslucent'); l.new(mix.outputs['Result'], tr.inputs['Color'])
    ms = n.new('ShaderNodeMixShader'); ms.inputs['Fac'].default_value = 0.3
    l.new(b.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2])
    # se desvanece al final (alfa en un nodo Valor que se anima)
    val = n.new('ShaderNodeValue'); val.name = 'Fade'; val.outputs[0].default_value = 1
    tp = n.new('ShaderNodeBsdfTransparent'); ms2 = n.new('ShaderNodeMixShader')
    l.new(val.outputs[0], ms2.inputs['Fac']); l.new(tp.outputs[0], ms2.inputs[1]); l.new(ms.outputs[0], ms2.inputs[2])
    out = n['Material Output']; l.new(ms2.outputs[0], out.inputs['Surface'])
    return m
CHUTE = chute_mat()

def puff_mat(k):
    m, n, l, b = mat(f'Puff{k}')
    img = n.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(D + f'puff{k}.png'); img.extension = 'CLIP'
    oi = n.new('ShaderNodeObjectInfo')
    mulc = n.new('ShaderNodeMix'); mulc.data_type = 'RGBA'; mulc.blend_type = 'MULTIPLY'; mulc.inputs['Factor'].default_value = 1
    l.new(img.outputs['Color'], mulc.inputs['A']); l.new(oi.outputs['Color'], mulc.inputs['B'])
    am = n.new('ShaderNodeMath'); am.operation = 'MULTIPLY'; l.new(img.outputs['Alpha'], am.inputs[0]); l.new(oi.outputs['Alpha'], am.inputs[1])
    # humo: difuso translúcido (lo ilumina el sol) + un poco de emisión para que no se vea negro
    dif = n.new('ShaderNodeBsdfDiffuse'); l.new(mulc.outputs['Result'], dif.inputs['Color'])
    tr = n.new('ShaderNodeBsdfTranslucent'); l.new(mulc.outputs['Result'], tr.inputs['Color'])
    em = n.new('ShaderNodeEmission'); l.new(mulc.outputs['Result'], em.inputs['Color']); em.inputs['Strength'].default_value = 0.35
    m1 = n.new('ShaderNodeMixShader'); m1.inputs['Fac'].default_value = 0.4; l.new(dif.outputs[0], m1.inputs[1]); l.new(tr.outputs[0], m1.inputs[2])
    ad = n.new('ShaderNodeAddShader'); l.new(m1.outputs[0], ad.inputs[0]); l.new(em.outputs[0], ad.inputs[1])
    tp = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader')
    l.new(am.outputs[0], mx.inputs['Fac']); l.new(tp.outputs[0], mx.inputs[1]); l.new(ad.outputs[0], mx.inputs[2])
    l.new(mx.outputs[0], n['Material Output'].inputs['Surface'])
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m
PUFFS = [puff_mat(k) for k in range(3)]

# ---------------------------------------------------------------------------------------------
# Ayudas de geometría
def cube(name, size, loc=(0, 0, 0), m=None, parent=None, bevel=0.012, segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'
    o.data.materials.append(m or STEEL)
    if parent: o.parent = parent
    for p in o.data.polygons: p.use_smooth = True
    return o
def cyl(name, r, h, loc, m, parent=None, rot=(0, 0, 0), verts=32, bevel=0.006):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o
def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); e.location = loc; sc.collection.objects.link(e)
    if parent: e.parent = parent
    return e
FONT = bpy.data.fonts.load(D + 'blackops.ttf')
FONT2 = bpy.data.fonts.load(D + 'saira.ttf')
def text(body, size, loc, rot, parent, font=FONT, m=None):
    cu = bpy.data.curves.new('T', 'FONT'); cu.body = body; cu.font = font; cu.size = size; cu.extrude = 0.0012
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    o = bpy.data.objects.new('Txt', cu); sc.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; o.parent = parent
    o.data.materials.append(m or BONE)
    return o

# ---------------------------------------------------------------------------------------------
# La caja
rig = empty('Rig')
crate = empty('Crate', (0, 0, -(HANG + H + BH + 0.1)), rig)
cube('Base', (W + 0.14, W + 0.14, BH), (0, 0, BH / 2), STEEL, crate, 0.02)
for x in (-0.45, 0.45): cube('Skid', (0.16, W + 0.1, 0.06), (x, 0, -0.03), STEEL, crate)
walls = []
# 0 frente (mira a la cámara, -y), 1 atrás, 2 izquierda, 3 derecha
for i, rz in enumerate([0, math.pi, -math.pi / 2, math.pi / 2]):
    front = i < 2
    width = W if front else W - 2 * T
    holder = empty(f'WH{i}', (0, 0, 0), crate); holder.rotation_euler = (0, 0, rz)
    piv = empty(f'Wall{i}', (0, -W / 2, BH), holder)    # bisagra abajo, en la orilla de afuera
    cube('Panel', (width, T, H), (0, T / 2, H / 2), OLIVE, piv, 0.008)
    for z in (0.05, H - 0.05): cube('Beam', (width, 0.06, 0.1), (0, -0.02, z), STEEL, piv)
    if not front:
        for z in (0.32, 0.55, 0.78): cube('Rib', (width - 0.2, 0.035, 0.07), (0, -0.012, z * H), OLIVE, piv, 0.012)
    if front:
        for sx in (-1, 1):
            cube('Post', (0.1, 0.07, H), (sx * (width / 2 - 0.05), -0.025, H / 2), STEEL, piv)
            for z in (0.06, H - 0.06): cube('Cap', (0.17, 0.17, 0.17), (sx * (width / 2 - 0.04), 0, z), STEEL, piv, 0.03, 3)
    for bx in (-0.3, 0, 0.3):
        for bz in (0.05, H - 0.05): cyl('Bolt', 0.018, 0.02, (bx * width, -0.055, bz), ALU, piv, (math.pi / 2, 0, 0), 10, 0)
    face = (math.pi / 2, 0, 0)
    if i == 0:
        text('V2', 0.42, (0, -0.0015, 0.58), face, piv)
        text('SUPPLY', 0.15, (0, -0.0015, 0.3), face, piv)
        text('LOT 26-12 · NSN 8970', 0.045, (-0.36, -0.0015, 0.88), face, piv, FONT2)
        cube('Hazard', (width - 0.22, 0.012, 0.09), (0, -0.004, 0.16), HAZ, piv, 0)
    elif i == 1:
        text('V2', 0.3, (0, -0.0015, 0.55), face, piv)
    else:
        text('AIR DROP', 0.11, (0, -0.02, 0.9 * H), face, piv)
        text('V2', 0.26, (0, -0.02, 0.43 * H + 0.02), face, piv)
    walls.append(piv)
lid = empty('Lid', (0, 0, BH + H), crate)
cube('LidTop', (W + 0.06, W + 0.06, 0.09), (0, 0, 0.045), OLIVE, lid, 0.01)
for (sx, sy, x, y) in [(W + 0.1, 0.1, 0, (W + 0.04) / 2), (W + 0.1, 0.1, 0, -(W + 0.04) / 2), (0.1, W, (W + 0.04) / 2, 0), (0.1, W, -(W + 0.04) / 2, 0)]:
    cube('LidRim', (sx, sy, 0.08), (x, y, 0.1), STEEL, lid)
text('V2', 0.36, (0, 0, 0.0915), (0, 0, 0), lid)
bpy.ops.mesh.primitive_torus_add(major_radius=0.1, minor_radius=0.022, location=(0, 0, 0.2), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.object; ring.data.materials.append(ALU); ring.parent = lid
cube('Mount', (0.22, 0.12, 0.06), (0, 0, 0.12), STEEL, lid)
cyl('BeaconBase', 0.055, 0.06, (W / 2 - 0.12, -(W / 2 - 0.12), 0.17), STEEL, lid)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=(W / 2 - 0.12, -(W / 2 - 0.12), 0.23))
beacon = bpy.context.object; beacon.data.materials.append(BEACON); beacon.parent = lid
# bengala en la esquina de adelante
flare = empty('Flare', (W / 2 + 0.17, -(W / 2 - 0.05), BH), crate); flare.rotation_euler = (0, 0.28, 0)
cyl('FlareBody', 0.06, 0.28, (0, 0, 0.14), RED, flare)
cyl('FlareBand', 0.062, 0.05, (0, 0, 0.2), WHITE, flare)
cyl('FlareCap', 0.052, 0.04, (0, 0, 0.3), STEEL, flare)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.035, location=(0, 0, 0.33)); ft = bpy.context.object; ft.data.materials.append(FLARE_TIP); ft.parent = flare
flare_tip = empty('FlareTip', (0, 0, 0.34), flare)
# luz de adentro (se prende al abrir)
glow_l = bpy.data.objects.new('InGlow', bpy.data.lights.new('InGlow', 'POINT'))
glow_l.data.energy = 0; glow_l.data.color = (1, 0.72, 0.32); glow_l.data.shadow_soft_size = 0.4
sc.collection.objects.link(glow_l); glow_l.parent = crate; glow_l.location = (0, 0, BH + H * 0.75)
cube('GlowPlane', (W - 0.15, W - 0.15, 0.01), (0, 0, BH + 0.02), GLOW, crate, 0)

# ---------------------------------------------------------------------------------------------
# Paracaídas
CR, CL, TH0, TH1, G = 1.75, 1.9, 0.12, 1.18, 12
bpy.ops.mesh.primitive_uv_sphere_add(radius=CR, segments=96, ring_count=40, location=(0, 0, 0))
can = bpy.context.object; can.name = 'Canopy'
bm = bmesh.new(); bm.from_mesh(can.data)
kill = [v for v in bm.verts if math.acos(max(-1, min(1, v.co.z / CR))) > TH1 or math.acos(max(-1, min(1, v.co.z / CR))) < TH0]
bmesh.ops.delete(bm, geom=kill, context='VERTS')
for v in bm.verts:
    th = math.acos(max(-1, min(1, v.co.z / CR))); ph = math.atan2(v.co.y, v.co.x)
    s = abs(math.sin(G / 2 * ph)); t = (th - TH0) / (TH1 - TH0)
    k = 1 + 0.05 * s * math.sin(t * math.pi)
    v.co.x *= k; v.co.y *= k
    v.co.z = v.co.z * 0.72 + (t ** 4) * 0.2 * CR * s
bm.to_mesh(can.data); bm.free()
for p in can.data.polygons: p.use_smooth = True
sol = can.modifiers.new('S', 'SOLIDIFY'); sol.thickness = 0.012
can.data.materials.append(CHUTE)
rimz = CR * math.cos(TH1) * 0.72
chute = empty('Chute', (0, 0, 0), rig)
can.parent = chute; can.location = (0, 0, CL - rimz)
def cord(a, b, parent, r=0.006):
    cu = bpy.data.curves.new('C', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(1)
    sp.points[0].co = (*a, 1); sp.points[1].co = (*b, 1)
    o = bpy.data.objects.new('Cord', cu); sc.collection.objects.link(o); o.parent = parent
    o.data.materials.append(CORD)
    return o
lines = []
for k in range(G):
    ph = k * 2 * math.pi / G
    p = (CR * math.sin(TH1) * math.cos(ph), CR * math.sin(TH1) * math.sin(ph), CL)
    lines.append(cord(p, (0, 0, 0), chute))
lidz = -(HANG)
for sx in (-1, 1):
    for sy in (-1, 1): lines.append(cord((0, 0, 0), (sx * W * 0.42, sy * W * 0.42, lidz), rig, 0.01))

# ---------------------------------------------------------------------------------------------
# Botín que sale al abrir
def can_obj(c):
    o = cyl('Can', 0.12, 0.42, (0, 0, 0), simple('Lbl', c, 0.6, 0.3), None, (0, 0, 0), 24, 0.01)
    cyl('Top', 0.112, 0.02, (0, 0, 0.215), ALU, o, verts=24, bevel=0.004); return o
def medkit_obj():
    o = cube('Med', (0.42, 0.16, 0.3), (0, 0, 0), GREEN, None, 0.03, 3)
    cube('X1', (0.18, 0.02, 0.055), (0, -0.085, 0), WHITE, o, 0.005); cube('X2', (0.055, 0.02, 0.18), (0, -0.085, 0), WHITE, o, 0.005); return o
def bullet_obj():
    o = cyl('Case', 0.045, 0.3, (0, 0, 0), BRASS, None, verts=16, bevel=0.004)
    bpy.ops.mesh.primitive_cone_add(radius1=0.03, radius2=0.004, depth=0.11, location=(0, 0, 0.2), vertices=16)
    t = bpy.context.object; t.data.materials.append(COPPER); t.parent = o
    for p in t.data.polygons: p.use_smooth = True
    return o
def coin_obj():
    o = cyl('Coin', 0.11, 0.025, (0, 0, 0), GOLD, None, (math.pi / 2, 0, 0), 32, 0.006); return o
def gem_obj():
    bpy.ops.mesh.primitive_cone_add(radius1=0.11, radius2=0, depth=0.16, vertices=8)
    o = bpy.context.object; o.data.materials.append(simple('Gem', (0.3, 0.8, 1, 1), 0.2, 0.05, (0.1, 0.5, 0.8, 1), 1.5)); return o
LOOT = []
makers = [lambda: can_obj((0.9, 0.3, 0.02, 1)), medkit_obj, bullet_obj, coin_obj, gem_obj, bullet_obj, lambda: can_obj((0.3, 0.85, 0.1, 1)), coin_obj, gem_obj, medkit_obj, bullet_obj, coin_obj, lambda: can_obj((0.1, 0.5, 0.95, 1)), gem_obj]
for i, mk in enumerate(makers):
    o = mk(); o.name = f'Loot{i}'
    LOOT.append(o)

# ---------------------------------------------------------------------------------------------
# Animación
def key(o, path, f, v=None, idx=-1):
    if v is not None:
        if idx >= 0: getattr(o, path)[idx] = v
        else: setattr(o, path, v)
    o.keyframe_insert(path, frame=f, index=idx)

rest_z = HANG + H + BH + 0.1     # el punto de las cuerdas cuando la caja toca el piso
start = Vector((1.6, 7.5, 9.2))  # lejos, arriba y a la derecha
end = Vector((0, 0, rest_z))
def rig_at(f):
    if f >= LAND: return end.copy(), 0.0, 0.25
    k = (f - 1) / (LAND - 1)
    e = 1 - (1 - k) ** 2.2
    p = start.lerp(end, e)
    sway = math.sin(f * 0.33) * 0.13 * (1 - e)
    return p, sway, 0.25 + 0.35 * (1 - e)
for f in range(1, F_END + 1):
    p, sway, yaw = rig_at(f)
    rig.location = p; rig.rotation_euler = (0, sway, yaw)
    rig.keyframe_insert('location', frame=f); rig.keyframe_insert('rotation_euler', frame=f)
# golpe al aterrizar
for f, s in [(LAND, 1), (LAND + 2, 0.9), (LAND + 5, 1.03), (LAND + 8, 1)]:
    crate.scale = (1 + (1 - s) * 0.5, 1 + (1 - s) * 0.5, s); crate.keyframe_insert('scale', frame=f)
# el paracaídas se suelta y se va
cf = CHUTE.node_tree.nodes['Fade'].outputs[0]
cf.default_value = 1; cf.keyframe_insert('default_value', frame=LAND)
cf.default_value = 0; cf.keyframe_insert('default_value', frame=LAND + 20)
key(chute, 'location', LAND, (0, 0, 0)); key(chute, 'location', LAND + 22, (2.4, 3.2, 1.6))
key(chute, 'rotation_euler', LAND, (0, 0, 0)); key(chute, 'rotation_euler', LAND + 22, (-0.25, 0.5, 0))
key(can, 'scale', LAND, (1, 1, 1)); key(can, 'scale', LAND + 22, (1.15, 1.1, 0.35))
can.visible_shadow = False
for o in lines:
    o.hide_render = False; o.keyframe_insert('hide_render', frame=LAND)
    o.hide_render = True; o.keyframe_insert('hide_render', frame=LAND + 1)
# baliza que parpadea
bm_ = BEACON.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
for f in range(1, OPEN + 1, 4):
    bm_.default_value = 25; bm_.keyframe_insert('default_value', frame=f)
    bm_.default_value = 0; bm_.keyframe_insert('default_value', frame=f + 2)
# se abre: la tapa sale volando, las paredes caen hacia afuera
key(lid, 'location', OPEN, (0, 0, BH + H)); key(lid, 'rotation_euler', OPEN, (0, 0, 0))
key(lid, 'location', OPEN + 4, (0.1, 0.15, BH + H + 1.0)); key(lid, 'rotation_euler', OPEN + 4, (-0.4, 0.3, 0.2))
key(lid, 'location', OPEN + 22, (0.9, 1.6, BH + H + 4.4)); key(lid, 'rotation_euler', OPEN + 22, (-2.6, 1.2, 1.1))
lid.hide_render = False; lid.keyframe_insert('hide_render', frame=OPEN + 21)
lid.hide_render = True; lid.keyframe_insert('hide_render', frame=OPEN + 22)
for i, w in enumerate(walls):
    d = [0, 2, 1, 1][i]
    a = -1.25   # se abre hacia afuera (su "afuera" es -y local)
    key(w, 'rotation_euler', OPEN + d, (0, 0, 0))
    key(w, 'rotation_euler', OPEN + d + 7, (a * 1.0, 0, 0))
    key(w, 'rotation_euler', OPEN + d + 10, (a * 0.9, 0, 0))
    key(w, 'rotation_euler', OPEN + d + 13, (a, 0, 0))
gp = GLOW.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
for f, e, g in [(OPEN - 1, 0, 0), (OPEN + 2, 420, 10), (OPEN + 10, 220, 6), (OPEN + 30, 120, 4), (F_END, 100, 3.5)]:
    glow_l.data.energy = e; glow_l.data.keyframe_insert('energy', frame=f)
    gp.default_value = g; gp.keyframe_insert('default_value', frame=f)

# botín volando (física sencilla, un cuadro a la vez)
GR = -9.8
top = Vector((0, 0, BH + H * 0.8))
for i, o in enumerate(LOOT):
    t0 = OPEN + 1 + (i % 5)
    ang = (i / len(LOOT)) * math.pi * 2 + R.uniform(-0.2, 0.2)
    v = Vector((math.cos(ang) * R.uniform(1.4, 2.8), math.sin(ang) * R.uniform(0.8, 2.0) - 0.9, R.uniform(4.2, 6.2)))
    sp = Vector((R.uniform(-9, 9), R.uniform(-9, 9), R.uniform(-9, 9)))
    p = top + Vector((R.uniform(-0.25, 0.25), R.uniform(-0.25, 0.25), 0)); rot = Vector((R.uniform(0, 6), R.uniform(0, 6), R.uniform(0, 6)))
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=1); o.keyframe_insert('scale', frame=t0 - 1)
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=t0)
    dt = 1 / FPS; bounced = False
    for f in range(t0, F_END + 1):
        o.location = p; o.rotation_euler = rot
        o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        v.z += GR * dt; p = p + v * dt; rot = rot + sp * dt
        if p.z < 0.06:
            p.z = 0.06
            if not bounced: v.z = -v.z * 0.35; v.x *= 0.6; v.y *= 0.6; sp *= 0.5; bounced = True
            else: v = Vector((v.x * 0.8, v.y * 0.8, 0)); sp *= 0.8
    # se va al final (se encoge)
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=F_END - 14)
    o.scale = (0.001, 0.001, 0.001); o.keyframe_insert('scale', frame=F_END - 4)

# ---------------------------------------------------------------------------------------------
# Humo de bengala (y polvo del aterrizaje): planos con textura de bocanada que miran a la cámara
bpy.ops.mesh.primitive_plane_add(size=1)
puff_mesh = bpy.context.object.data; bpy.data.objects.remove(bpy.context.object)
cam_q = cam.rotation_euler.to_quaternion()
def flare_world(f):
    p, sway, yaw = rig_at(f)
    M = Matrix.Translation(p) @ Euler((0, sway, yaw)).to_matrix().to_4x4()
    sq = 1.0
    local = Vector((W / 2 + 0.17 + math.sin(0.28) * 0.34, -(W / 2 - 0.05), -(HANG + H + BH + 0.1) + BH + math.cos(0.28) * 0.34))
    return M @ local
puffs = []
def puff(f0, life, p0, vel, s0, s1, col, a, grow_up=0.0, mi=0):
    o = bpy.data.objects.new('Puff', puff_mesh.copy() if False else puff_mesh); sc.collection.objects.link(o)
    o.data = puff_mesh
    o.material_slots and None
    o.active_material = PUFFS[mi % 3] if False else None
    o.data.materials.clear() if False else None
    o.visible_shadow = False
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = cam_q @ Euler((0, 0, R.uniform(0, 6.28))).to_quaternion()
    o.color = (*col, 0)
    o.hide_render = True; o.keyframe_insert('hide_render', frame=1)
    o.hide_render = False; o.keyframe_insert('hide_render', frame=max(1, f0))
    n = max(2, int(life * FPS))
    p = Vector(p0); v = Vector(vel)
    for j in range(0, n + 1, 2):
        f = f0 + j; k = j / n
        o.location = p + v * (j / FPS) + Vector((0, 0, grow_up * (j / FPS) ** 2))
        s = s0 + (s1 - s0) * (1 - (1 - k) ** 2)
        o.scale = (s, s, s)
        al = a * min(1, k / 0.12) * min(1, (1 - k) / 0.55)
        o.color = (*col, max(0, al))
        o.keyframe_insert('location', frame=f); o.keyframe_insert('scale', frame=f); o.keyframe_insert('color', frame=f)
        v *= 0.97
    o.hide_render = True; o.keyframe_insert('hide_render', frame=f0 + n + 1)
    puffs.append((o, mi))
    return o
# un material por variante: se asigna al objeto (no a la malla compartida)
puff_mesh.materials.clear()
SMOKE_END = 70
for f in range(1, SMOKE_END, 1):
    for _ in range(1 if f % 2 else 2):
        p = flare_world(f)
        c = (0.85 + R.uniform(-0.05, 0.1), 0.12 + R.uniform(0, 0.12), 0.08 + R.uniform(0, 0.06))
        puff(f, R.uniform(1.4, 2.2), p, (R.uniform(-0.45, 0.55) + 0.3, R.uniform(-0.3, 0.4), R.uniform(0.6, 1.2)), 0.15, R.uniform(1.2, 2.1), c, 0.65, 0.12, R.randint(0, 2))
for i in range(18):
    a = i / 18 * math.pi * 2
    puff(LAND, R.uniform(0.9, 1.3), (math.cos(a) * 0.7, math.sin(a) * 0.7, 0.15), (math.cos(a) * 1.6, math.sin(a) * 1.0, 0.12), 0.3, 1.0, (0.62, 0.52, 0.4), 0.6, 0, R.randint(0, 2))
# cada bocanada usa su material (vínculo por objeto)
for o, mi in puffs:
    o.data = puff_mesh
for o, mi in puffs:
    if not o.material_slots:
        pass
puff_mesh.materials.append(PUFFS[0])
for o, mi in puffs:
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = PUFFS[mi]

# todo con interpolación lineal en lo que se anima cuadro a cuadro
for o in [rig] + LOOT:
    if o.animation_data and o.animation_data.action:
        try:
            for fc in o.animation_data.action.fcurves:
                for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
        except Exception: pass
bpy.ops.wm.save_as_mainfile(filepath=D + 'airdrop.blend')
print('ok', len(puffs), 'puffs')
