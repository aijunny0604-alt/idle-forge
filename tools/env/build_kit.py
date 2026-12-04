# Blender 5.2 headless: build assets/env/env_kit.glb from CC0 source packs.
# D:\blender.exe -b --factory-startup --python tools/env/build_kit.py -- <dl_dir> <out_glb>   (see assets/env/CREDITS.md)
import bpy, bmesh, sys, os, re, math
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
DL, OUT = args[0], args[1]
QP = DL + '/quat_props/Exports/glTF/'
QV = DL + '/quat_village/glTF/'
QN = DL + '/quat_nature/glTF/'
KF = DL + '/kk_Furniture-Bits/addons/kaykit_furniture_bits/Assets/gltf/'
KH = DL + '/kk_Halloween-Bits/addons/kaykit_halloween_bits/Assets/gltf/'
KD = DL + '/kk_Dungeon-Remastered/addons/kaykit_dungeon_remastered/Assets/gltf/'

# name: (file, decimate_ratio or None)
ITEMS = {
  # --- Quaternius Medieval Village MegaKit (CC0)
  'Wall_Plaster': (QV + 'Wall_Plaster_Straight_Base.gltf', None),
  'Wall_Plaster_Window': (QV + 'Wall_Plaster_Window_Wide_Round.gltf', None),
  'Window_Round': (QV + 'Window_Wide_Round1.gltf', None),
  'Wall_Brick': (QV + 'Wall_UnevenBrick_Straight.gltf', None),
  'Wall_Brick_Window': (QV + 'Wall_UnevenBrick_Window_Wide_Flat.gltf', None),
  'Shutters_Closed': (QV + 'WindowShutters_Wide_Flat_Closed.gltf', None),
  'Post_Interior': (QV + 'Corner_Interior_Big.gltf', None),
  'Post_Exterior': (QV + 'Corner_ExteriorWide_Wood.gltf', None),
  'Floor_WoodLight': (QV + 'Floor_WoodLight.gltf', None),
  'Floor_WoodDark': (QV + 'Floor_WoodDark.gltf', None),
  'Floor_Cobble': (QV + 'Floor_UnevenBrick.gltf', None),
  'Floor_Brick': (QV + 'Floor_Brick.gltf', None),
  'Chimney': (QV + 'Prop_Chimney.gltf', None),
  'Support': (QV + 'Prop_Support.gltf', None),
  'Bracket': (QV + 'Roof_Support2.gltf', None),
  'Box_Crate': (QV + 'Prop_Crate.gltf', None),
  'Vine1': (QV + 'Prop_Vine1.gltf', None),
  'Vine4': (QV + 'Prop_Vine4.gltf', None),
  'Vine5': (QV + 'Prop_Vine5.gltf', None),
  'Fence': (QV + 'Prop_WoodenFence_Single.gltf', None),
  'Brick1': (QV + 'Prop_Brick1.gltf', None),
  'Brick2': (QV + 'Prop_Brick2.gltf', None),
  'Brick3': (QV + 'Prop_Brick3.gltf', None),
  'Brick4': (QV + 'Prop_Brick4.gltf', None),
  'Border': (QV + 'Prop_ExteriorBorder_Straight1.gltf', None),
  'Wagon': (QV + 'Prop_Wagon.gltf', None),
  # --- Quaternius Fantasy Props MegaKit (CC0)
  'Anvil_Log': (QP + 'Anvil_Log.gltf', 0.6),
  'Anvil': (QP + 'Anvil.gltf', None),
  'Workbench': (QP + 'Workbench.gltf', None),
  'Drawers': (QP + 'Workbench_Drawers.gltf', None),
  'WeaponStand': (QP + 'WeaponStand.gltf', None),
  'Peg_Rack': (QP + 'Peg_Rack.gltf', None),
  'Barrel': (QP + 'Barrel.gltf', None),
  'Barrel_Holder': (QP + 'Barrel_Holder.gltf', 0.6),
  'Bucket_Metal': (QP + 'Bucket_Metal.gltf', None),
  'Bucket_Wood': (QP + 'Bucket_Wooden_1.gltf', None),
  'Cabinet': (QP + 'Cabinet.gltf', None),
  'Shelf': (QP + 'Shelf_Simple.gltf', None),
  'Shelf_Bottles': (QP + 'Shelf_Small_Bottles.gltf', None),
  'Lantern_Wall': (QP + 'Lantern_Wall.gltf', 0.6),
  'Chandelier': (QP + 'Chandelier.gltf', 0.45),
  'Whetstone': (QP + 'Whetstone.gltf', None),
  'Crate': (QP + 'Crate_Wooden.gltf', None),
  'Crate_Metal': (QP + 'Crate_Metal.gltf', 0.6),
  'Sack': (QP + 'Bag.gltf', None),
  'Banner': (QP + 'Banner_1.gltf', None),
  'Banner_Cloth': (QP + 'Banner_2_Cloth.gltf', None),
  'Cauldron': (QP + 'Cauldron.gltf', 0.6),
  'Table': (QP + 'Table_Large.gltf', None),
  'Coins': (QP + 'Coin_Pile.gltf', None),
  'Coins2': (QP + 'Coin_Pile_2.gltf', None),
  'Vase': (QP + 'Vase_4.gltf', None),
  'Vase_Big': (QP + 'Vase_2.gltf', None),
  'Pot': (QP + 'Pot_1.gltf', None),
  'Torch': (QP + 'Torch_Metal.gltf', None),
  'Shield': (QP + 'Shield_Wooden.gltf', None),
  'Sword': (QP + 'Sword_Bronze.gltf', None),
  'Axe': (QP + 'Axe_Bronze.gltf', None),
  'Pickaxe': (QP + 'Pickaxe_Bronze.gltf', None),
  'Chain': (QP + 'Chain_Coil.gltf', 0.4),
  'Rope': (QP + 'Rope_1.gltf', 0.5),
  'Stool': (QP + 'Stool.gltf', None),
  'Books': (QP + 'Book_Stack_1.gltf', None),
  'Candles': (QP + 'CandleStick_Triple.gltf', 0.5),
  'Mug': (QP + 'Mug.gltf', None),
  'Rubble': (QP + 'Vase_Rubble_Medium.gltf', None),
  'FarmCrate': (QP + 'FarmCrate_Empty.gltf', 0.6),
  'Pouch': (QP + 'Pouch_Large.gltf', None),
  'Scroll': (QP + 'Scroll_1.gltf', None),
  'Bottle': (QP + 'Bottle_1.gltf', None),
  # --- Quaternius Stylized Nature MegaKit (CC0)
  'Plant1': (QN + 'Plant_1.gltf', None),
  'Plant7': (QN + 'Plant_7.gltf', None),
  'Fern': (QN + 'Fern_1.gltf', None),
  'Bush': (QN + 'Bush_Common.gltf', None),
  'Bush_Flowers': (QN + 'Bush_Common_Flowers.gltf', None),
  'Flowers3': (QN + 'Flower_3_Group.gltf', None),
  'Flowers4': (QN + 'Flower_4_Group.gltf', None),
  'Grass': (QN + 'Grass_Wispy_Short.gltf', None),
  'Grass2': (QN + 'Grass_Common_Short.gltf', None),
  'Rock': (QN + 'Rock_Medium_1.gltf', None),
  'Rock2': (QN + 'Rock_Medium_2.gltf', None),
  'Pebble1': (QN + 'Pebble_Round_1.gltf', None),
  'Pebble2': (QN + 'Pebble_Round_2.gltf', None),
  'Pebble3': (QN + 'Pebble_Square_3.gltf', None),
  'Mushroom': (QN + 'Mushroom_Common.gltf', None),
  'Tree': (QN + 'CommonTree_1.gltf', 0.5),
  'Clover': (QN + 'Clover_1.gltf', None),
  # --- KayKit (CC0, Kay Lousberg)
  'Rug_Oval': (KF + 'rug_oval_A.gltf', None),
  'Rug_Stripes': (KF + 'rug_rectangle_stripes_A.gltf', None),
  'Rug_Blue': (KF + 'rug_rectangle_stripes_B.gltf', None),
  'Pillow': (KF + 'pillow_B.gltf', None),
  'Cactus': (KF + 'cactus_medium_A.gltf', None),
  'Lantern_Hanging': (KH + 'lantern_hanging.gltf', None),
  'Lamp_Post': (KH + 'post_lantern.gltf', None),
  'Bedroll': (KD + 'bed_floor.gltf.glb', None),
  'Shield_Banner': (KD + 'banner_shield_red.gltf.glb', None),
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link_objs(objs):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

COL = 'Col0'
def ensure_color(me):
    # one color attribute (CORNER, BYTE) named Col0; white if missing
    ca = me.color_attributes
    src = ca[0] if len(ca) else None
    if src is not None and src.name != COL:
        src.name = COL
    for extra in [c for c in ca if c.name != COL]:
        ca.remove(extra)
    if not len(ca):
        a = ca.new(COL, 'BYTE_COLOR', 'CORNER')
        for d in a.data: d.color = (1, 1, 1, 1)
    me.color_attributes.active_color = me.color_attributes[COL]
    me.color_attributes.render_color_index = 0

def strip_uv(me):
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(me.uv_layers[-1])

mat_canon = {}  # stripped name -> material
def canon_mat(m):
    if m is None: return None
    base = re.sub(r'\.\d{3}$', '', m.name)
    if base in mat_canon: return mat_canon[base]
    m.name = base
    mat_canon[base] = m
    return m

KEEP = {'Wall_Plaster', 'Wall_Plaster_Window', 'Window_Round', 'Wall_Brick', 'Wall_Brick_Window', 'Shutters_Closed'}
def finish(obj, name, origin='bottom'):
    me = obj.data
    ensure_color(me)
    if name in KEEP: origin = 'keep'
    # origin -> bottom center
    bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
    mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z if origin == 'bottom' else (mn.z + mx.z) / 2))
    if origin == 'keep': c = Vector((0, 0, 0))
    me.transform(Matrix.Translation(-c))
    obj.location = (0, 0, 0)
    obj.name = name; me.name = name
    for i, s in enumerate(me.materials):
        me.materials[i] = canon_mat(s)
    return obj

def import_item(name, path, dec):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    print('IMPORT', name, len(new), [o.type for o in new])
    for o in meshes:
        ensure_color(o.data); strip_uv(o.data)
    # apply transforms (bake hierarchy)
    link_objs(meshes)
    for o in meshes:
        o.data = o.data.copy() if o.data.users > 1 else o.data
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        link_objs(meshes); bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    keep = obj.name
    for o in list(bpy.data.objects):
        try:
            if o in before or o.name == keep: continue
        except ReferenceError:
            continue
        bpy.data.objects.remove(o, do_unlink=True)
    if dec:
        m = obj.modifiers.new('dec', 'DECIMATE'); m.ratio = dec
        link_objs([obj]); bpy.ops.object.modifier_apply(modifier='dec')
    return finish(obj, name)

# ---------- custom geometry helpers ----------
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o

def box_uv(obj, scale=0.5, rect=None, axis_rot=False):
    """planar box projection; uv = world coords * scale (tiling) or fit into rect (u0,v0,u1,v1)."""
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify()
    mn = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
    mx = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
    sz = mx - mn
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            if ax == 0: a, b, sa, sb, oa, ob = p.y, p.z, sz.y, sz.z, mn.y, mn.z
            elif ax == 1: a, b, sa, sb, oa, ob = p.x, p.z, sz.x, sz.z, mn.x, mn.z
            else: a, b, sa, sb, oa, ob = p.x, p.y, sz.x, sz.y, mn.x, mn.y
            if rect:
                u = (a - oa) / max(sa, 1e-6); v = (b - ob) / max(sb, 1e-6)
                if axis_rot: u, v = v, u
                l[uv].uv = (rect[0] + u * (rect[2] - rect[0]), rect[1] + v * (rect[3] - rect[1]))
            else:
                l[uv].uv = (a * scale, b * scale)
    bm.to_mesh(me); bm.free()

def add_mod_apply(obj, mod):
    link_objs([obj]); bpy.ops.object.modifier_apply(modifier=mod.name)

def cube(name, sx, sy, sz, loc=(0, 0, 0), bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + Vector(loc)
    o = new_obj(name, bm)
    if bevel:
        m = o.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'
        add_mod_apply(o, m)
    return o

def join(objs, name):
    link_objs(objs); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o

def set_mat(o, m):
    o.data.materials.clear(); o.data.materials.append(m)

def simple_mat(name, color, emissive=None, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 0.9
    if emissive:
        b.inputs['Emission Color'].default_value = (*emissive, 1); b.inputs['Emission Strength'].default_value = strength
    mat_canon[name] = m
    return m

# ---------- build ----------
reset()
for name, (path, dec) in ITEMS.items():
    try:
        import_item(name, path, dec)
    except Exception as e:
        print('IMPORT FAIL', name, e)

def mat(n): return mat_canon[n]

# Forge hearth (bricks): body with arched firebox, stone slab, tapered hood.  Blender: X right, -Y = three +Z (front), Z up
W, D, H = 2.0, 1.3, 1.05
body = cube('fb', W, D, H, (0, 0, H / 2), bevel=0.04)
# firebox cut: arch = box + cylinder
cut_b = cube('cb', 0.92, 1.0, 0.42, (0, -D / 2 + 0.38, 0.15 + 0.21))
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.46, radius2=0.46, depth=1.0)
for v in bm.verts: v.co = Matrix.Rotation(math.radians(90), 3, 'X') @ v.co + Vector((0, -D / 2 + 0.38, 0.57))
cut_c = new_obj('cc', bm)
for cutter in (cut_b, cut_c):
    m = body.modifiers.new('bool', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cutter; m.solver = 'EXACT'
    add_mod_apply(body, m)
    bpy.data.objects.remove(cutter, do_unlink=True)
box_uv(body, scale=0.55)
set_mat(body, mat('MI_Brick'))
slab = cube('slab', 2.25, 1.45, 0.16, (0, 0, H + 0.08), bevel=0.03)
box_uv(slab, scale=0.6); set_mat(slab, mat('MI_RockTrim'))
# hood: tapered block from slab to chimney
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    top = v.co.z > 0
    sx = 0.95 if top else 1.75; sy = 0.9 if top else 1.05
    v.co = Vector((v.co.x * sx, v.co.y * sy + (0.12 if top else 0.05), (H + 0.16) + (v.co.z + 0.5) * 0.85))
hood = new_obj('hood', bm)
m = hood.modifiers.new('bev', 'BEVEL'); m.width = 0.03; m.segments = 2; add_mod_apply(hood, m)
box_uv(hood, scale=0.55); set_mat(hood, mat('MI_Brick'))
# soot inside firebox
soot = simple_mat('M_Soot', (0.05, 0.03, 0.025))
inner = cube('inner', 0.9, 0.05, 0.8, (0, -D / 2 + 0.86, 0.55))
set_mat(inner, soot)
hearth = join([body, slab, hood, inner], 'Forge_Hearth')
finish(hearth, 'Forge_Hearth')

# Coal bed: pebbles, emissive material handled in JS by name M_Coal
coal = simple_mat('M_Coal', (0.08, 0.05, 0.04), emissive=(1.0, 0.28, 0.05), strength=1.0)
src = [bpy.data.objects.get(n) for n in ('Pebble1', 'Pebble2', 'Pebble3')]
pieces = []
import random
random.seed(7)
for i in range(26):
    s = src[i % 3]
    o = s.copy(); o.data = s.data.copy(); bpy.context.scene.collection.objects.link(o)
    k = random.uniform(0.45, 0.8)
    o.scale = (k, k, k * 0.8)
    o.rotation_euler = (random.uniform(0, 3), random.uniform(0, 3), random.uniform(0, 6))
    o.location = (random.uniform(-0.38, 0.38), random.uniform(-0.2, 0.2), random.uniform(0.0, 0.06))
    set_mat(o, coal); pieces.append(o)
link_objs(pieces); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
cb = join(pieces, 'Coal_Bed'); finish(cb, 'Coal_Bed')

# Plank board (wood trim plank region) for countertop / sign / stall top.
wt = mat('MI_WoodTrim')
board = cube('Board', 1.0, 1.0, 1.0, (0, 0, 0.5), bevel=0.02)
box_uv(board, rect=(0.0, 0.68, 1.0, 0.98))
set_mat(board, wt); finish(board, 'Board')

# final material dedupe by stripped name
first = {}
for m in list(bpy.data.materials):
    b = re.sub(r'\.\d{3}$', '', m.name)
    if b not in first or len(m.name) < len(first[b].name): first[b] = m
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    for i, sl in enumerate(o.data.materials):
        if sl is None: continue
        o.data.materials[i] = first[re.sub(r'\.\d{3}$', '', sl.name)]
for b, m in first.items():
    if m.name != b: m.name = b

# Woven rug: plane + painted rug texture (custom/T_Rug.png, alpha fringe)
rugm = bpy.data.materials.new('M_Rug'); rugm.use_nodes = True
nt = rugm.node_tree; bsdf = nt.nodes.get('Principled BSDF')
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(DL + '/custom/T_Rug.png')
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
mat_canon['M_Rug'] = rugm
bm = bmesh.new()
vs = [bm.verts.new(v) for v in ((-1.6, -1.0, 0.012), (1.6, -1.0, 0.012), (1.6, 1.0, 0.012), (-1.6, 1.0, 0.012))]
f = bm.faces.new(vs); uv = bm.loops.layers.uv.verify()
for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
rug = new_obj('Rug_Woven', bm); set_mat(rug, rugm)
finish(rug, 'Rug_Woven')

# strip PBR extras: keep base color (+normal), no metal/rough/occlusion textures
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    for inp in ('Metallic', 'Roughness'):
        for l in list(b.inputs[inp].links): nt.links.remove(l)
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Roughness'].default_value = 0.85
    for n in list(nt.nodes):
        if n.type == 'TEX_IMAGE' and n.image and re.search(r'ORM|Roughness|Occlusion', n.image.name):
            nt.nodes.remove(n)

USED = set("""Anvil Anvil_Log Axe Banner Banner_Cloth Barrel Bedroll Board Books Bottle Box_Crate Bracket Brick1 Brick2 Brick3
Bucket_Metal Bucket_Wood Bush_Flowers Cabinet Candles Cauldron Chain Chandelier Chimney Clover Coal_Bed Coins Coins2 Crate
Crate_Metal FarmCrate Fence Fern Floor_Brick Floor_WoodLight Flowers3 Flowers4 Forge_Hearth Grass Grass2 Lamp_Post
Lantern_Hanging Mug Mushroom Peg_Rack Pickaxe Plant1 Plant7 Post_Exterior Post_Interior Pot Pouch Rock Rock2 Rope Rubble
Rug_Blue Rug_Woven Sack Shelf Shelf_Bottles Shield Shutters_Closed Sword Vase Vase_Big Vine1 Vine4 Vine5 Wagon Wall_Brick
Wall_Brick_Window Wall_Plaster Wall_Plaster_Window WeaponStand Window_Round Workbench""".split())
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name not in USED:
        bpy.data.objects.remove(o, do_unlink=True)
missing = USED - set(o.name for o in bpy.data.objects)
print('MISSING', missing)
# remove unused objects (pebble sources stay, they are used for alley too)
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects)
print('KIT objects', len(bpy.data.objects), 'tris', tris, 'materials', len(bpy.data.materials), 'images', len(bpy.data.images))
for im in bpy.data.images: print('  img', im.name, tuple(im.size))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
    export_image_format='WEBP', export_image_quality=82, export_texcoords=True, export_normals=True,
    export_tangents=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
    export_materials='EXPORT', export_cameras=False, export_lights=False, export_extras=False,
    export_animations=False, export_skins=False, export_morph=False)
print('EXPORTED', OUT, os.path.getsize(OUT))
