# Blender 5.2 headless: build assets/town/town_kit.glb from CC0 source packs (see assets/town/CREDITS.md).
#   D:\blender.exe -b --factory-startup --python tools/town/build_town_kit.py -- <dl_dir> <out_raw_glb>
#   npx @gltf-transform/cli@4 meshopt <out_raw_glb> assets/town/town_kit.glb --level medium
# <dl_dir> layout (all CC0):
#   medieval_village_megakitstandard/  Quaternius Medieval Village MegaKit (Standard)  opengameart.org/content/medieval-village-megakit
#   stylized_nature_megakitstandard/   Quaternius Stylized Nature MegaKit (Standard)   opengameart.org/content/stylized-nature-megakit
#   fantasy_props_megakitstandard/     Quaternius Fantasy Props MegaKit (Standard)     opengameart.org/content/fantasy-props-megakit
#                                       (copy Textures/*.png next to Exports/glTF/*.gltf first)
#   kk/hex/                            KayKit Medieval Hexagon Pack 1.0 (git clone github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0)
# Output: one node per kit piece (name = key below), materials de-duplicated, only base-color textures kept
# (toon shading in the game), textures downscaled for the web.
import bpy, sys, os, re
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
DL, OUT = args[0], args[1]
QV = DL + '/medieval_village_megakitstandard/glTF/'
QN = DL + '/stylized_nature_megakitstandard/glTF/'
QP = DL + '/fantasy_props_megakitstandard/Exports/glTF/'
KH = DL + '/kk/hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf/'

# name: (file, decimate ratio | None, origin 'keep' | 'bottom')
K, B = 'keep', 'bottom'
ITEMS = {
  # --- Quaternius Medieval Village MegaKit: modular houses (origin kept = module grid)
  'W_Plaster': (QV + 'Wall_Plaster_Straight.gltf', None, K),
  'W_PlasterWin': (QV + 'Wall_Plaster_Window_Wide_Round.gltf', None, K),
  'W_PlasterWinThin': (QV + 'Wall_Plaster_Window_Thin_Round.gltf', None, K),
  'W_PlasterDoor': (QV + 'Wall_Plaster_Door_Round.gltf', None, K),
  'W_PlasterGrid': (QV + 'Wall_Plaster_WoodGrid.gltf', None, K),
  'W_Brick': (QV + 'Wall_UnevenBrick_Straight.gltf', None, K),
  'W_BrickWin': (QV + 'Wall_UnevenBrick_Window_Wide_Round.gltf', None, K),
  'W_BrickDoor': (QV + 'Wall_UnevenBrick_Door_Round.gltf', None, K),
  'Win_Wide': (QV + 'Window_Wide_Round1.gltf', None, K),
  'Win_Thin': (QV + 'Window_Thin_Round1.gltf', None, K),
  'Shutters': (QV + 'WindowShutters_Wide_Round_Open.gltf', None, K),
  'Door': (QV + 'Door_1_Round.gltf', None, K),
  'Corner_Wood': (QV + 'Corner_Exterior_Wood.gltf', None, K),
  'Corner_Brick': (QV + 'Corner_Exterior_Brick.gltf', None, K),
  'Floor_Cobble': (QV + 'Floor_UnevenBrick.gltf', None, K),
  'Floor_Brick': (QV + 'Floor_Brick.gltf', None, K),
  'Floor_WoodDark': (QV + 'Floor_WoodDark.gltf', None, K),
  'Roof_4x4': (QV + 'Roof_RoundTiles_4x4.gltf', None, K),
  'Roof_6x6': (QV + 'Roof_RoundTiles_6x6.gltf', None, K),
  'Roof_6x8': (QV + 'Roof_RoundTiles_6x8.gltf', None, K),
  'Roof_8x8': (QV + 'Roof_RoundTiles_8x8.gltf', None, K),
  'Roof_8x10': (QV + 'Roof_RoundTiles_8x10.gltf', None, K),
  'Gable_4': (QV + 'Roof_Front_Brick4.gltf', None, K),
  'Gable_6': (QV + 'Roof_Front_Brick6.gltf', None, K),
  'Gable_8': (QV + 'Roof_Front_Brick8.gltf', None, K),
  'Roof_Tower': (QV + 'Roof_Tower_RoundTiles.gltf', None, K),
  'Roof_Wood2x1': (QV + 'Roof_Wooden_2x1.gltf', None, K),
  'Chimney': (QV + 'Prop_Chimney.gltf', None, K),
  'Chimney2': (QV + 'Prop_Chimney2.gltf', None, K),
  'Arch': (QV + 'Wall_Arch.gltf', None, K),
  'Support': (QV + 'Prop_Support.gltf', None, K),
  'Balcony': (QV + 'Balcony_Simple_Straight.gltf', None, K),
  'BottomCover': (QV + 'Wall_BottomCover.gltf', None, K),
  'Border': (QV + 'Prop_ExteriorBorder_Straight1.gltf', None, K),
  'Border_Corner': (QV + 'Prop_ExteriorBorder_Corner.gltf', None, K),
  'Fence': (QV + 'Prop_WoodenFence_Single.gltf', None, B),
  'Fence_Ext': (QV + 'Prop_WoodenFence_Extension1.gltf', None, B),
  'MetalFence': (QV + 'Prop_MetalFence_Ornament.gltf', 0.5, B),
  'Wagon': (QV + 'Prop_Wagon.gltf', 0.6, B),
  'Vine1': (QV + 'Prop_Vine1.gltf', None, K),
  'Vine4': (QV + 'Prop_Vine4.gltf', None, K),
  'Vine5': (QV + 'Prop_Vine5.gltf', None, K),
  'Stairs': (QV + 'Stairs_Exterior_Straight.gltf', None, K),
  # --- Quaternius Fantasy Props MegaKit
  'Bench': (QP + 'Bench.gltf', None, B),
  'Barrel': (QP + 'Barrel.gltf', None, B),
  'Barrel_Apples': (QP + 'Barrel_Apples.gltf', 0.6, B),
  'Stall': (QP + 'Stall_Empty.gltf', None, B),
  'Stall_Cart': (QP + 'Stall_Cart_Empty.gltf', None, B),
  'Crate_Apple': (QP + 'FarmCrate_Apple.gltf', 0.5, B),
  'Crate_Carrot': (QP + 'FarmCrate_Carrot.gltf', 0.5, B),
  'Crate': (QP + 'Crate_Wooden.gltf', None, B),
  'Sack': (QP + 'Bag.gltf', None, B),
  'Banner': (QP + 'Banner_1.gltf', None, B),
  'Banner2': (QP + 'Banner_2.gltf', None, B),
  'Lantern': (QP + 'Lantern_Wall.gltf', 0.6, B),
  'Torch': (QP + 'Torch_Metal.gltf', None, B),
  'Bucket': (QP + 'Bucket_Wooden_1.gltf', None, B),
  'Table': (QP + 'Table_Large.gltf', None, B),
  'Stool': (QP + 'Stool.gltf', None, B),
  'Mug': (QP + 'Mug.gltf', None, B),
  'Pot': (QP + 'Pot_1.gltf', None, B),
  'Vase': (QP + 'Vase_2.gltf', None, B),
  'Anvil': (QP + 'Anvil.gltf', None, B),
  'WeaponStand': (QP + 'WeaponStand.gltf', None, B),
  'Chest': (QP + 'Chest_Wood.gltf', None, B),
  'Shield': (QP + 'Shield_Wooden.gltf', None, B),
  'Dummy': (QP + 'Dummy.gltf', 0.6, B),
  'Scroll': (QP + 'Scroll_1.gltf', None, B),
  'Scroll2': (QP + 'Scroll_2.gltf', None, B),
  'Books': (QP + 'Book_Stack_1.gltf', None, B),
  'Potion': (QP + 'Potion_1.gltf', None, B),
  'Potion2': (QP + 'Potion_2.gltf', None, B),
  'Coins': (QP + 'Coin_Pile.gltf', None, B),
  'Cauldron': (QP + 'Cauldron.gltf', 0.6, B),
  # --- Quaternius Stylized Nature MegaKit
  'Tree1': (QN + 'CommonTree_1.gltf', 0.75, B),
  'Tree2': (QN + 'CommonTree_2.gltf', 0.75, B),
  'Tree3': (QN + 'CommonTree_3.gltf', 0.75, B),
  'Tree4': (QN + 'CommonTree_4.gltf', 0.75, B),
  'Tree5': (QN + 'CommonTree_5.gltf', 0.75, B),
  'Pine1': (QN + 'Pine_1.gltf', 0.5, B),
  'Pine2': (QN + 'Pine_3.gltf', 0.5, B),
  'Willow': (QN + 'TwistedTree_1.gltf', 0.45, B),
  'Bush': (QN + 'Bush_Common.gltf', 0.6, B),
  'Bush_Flowers': (QN + 'Bush_Common_Flowers.gltf', 0.6, B),
  'Flowers3': (QN + 'Flower_3_Group.gltf', None, B),
  'Flowers4': (QN + 'Flower_4_Group.gltf', None, B),
  'Fern': (QN + 'Fern_1.gltf', None, B),
  'Plant1': (QN + 'Plant_1.gltf', None, B),
  'Plant7': (QN + 'Plant_7.gltf', None, B),
  'GrassTall': (QN + 'Grass_Common_Tall.gltf', None, B),
  'GrassWispy': (QN + 'Grass_Wispy_Tall.gltf', None, B),
  'Rock1': (QN + 'Rock_Medium_1.gltf', None, B),
  'Rock2': (QN + 'Rock_Medium_2.gltf', None, B),
  'Rock3': (QN + 'Rock_Medium_3.gltf', None, B),
  'Pebble1': (QN + 'Pebble_Round_1.gltf', None, B),
  'Pebble2': (QN + 'Pebble_Round_3.gltf', None, B),
  'Stepping': (QN + 'RockPath_Round_Wide.gltf', None, B),
  'Mushroom': (QN + 'Mushroom_Common.gltf', None, B),
  'Clover': (QN + 'Clover_1.gltf', None, B),
  # --- KayKit Medieval Hexagon Pack 1.0: vista (mountains, hills, clouds, far buildings) + small props
  'Mtn_A': (KH + 'decoration/nature/mountain_A_grass_trees.gltf', None, K),
  'Mtn_B': (KH + 'decoration/nature/mountain_B_grass_trees.gltf', None, K),
  'Mtn_C': (KH + 'decoration/nature/mountain_C_grass_trees.gltf', None, K),
  'Mtn_Bare': (KH + 'decoration/nature/mountain_B.gltf', None, K),
  'Hills_A': (KH + 'decoration/nature/hills_A_trees.gltf', None, K),
  'Hills_B': (KH + 'decoration/nature/hills_B_trees.gltf', None, K),
  'Hills_C': (KH + 'decoration/nature/hills_C_trees.gltf', None, K),
  'Cloud_Big': (KH + 'decoration/nature/cloud_big.gltf', None, K),
  'Cloud_Small': (KH + 'decoration/nature/cloud_small.gltf', None, K),
  'Lily_A': (KH + 'decoration/nature/waterlily_A.gltf', None, K),
  'Lily_B': (KH + 'decoration/nature/waterlily_B.gltf', None, K),
  'Reed': (KH + 'decoration/nature/waterplant_B.gltf', None, K),
  'Far_Windmill': (KH + 'buildings/green/building_windmill_green.gltf', None, K),
  'Far_Castle': (KH + 'buildings/blue/building_castle_blue.gltf', None, K),
  'Far_Church': (KH + 'buildings/blue/building_church_blue.gltf', None, K),
  'Far_Tower': (KH + 'buildings/red/building_tower_A_red.gltf', None, K),
  'Far_Home': (KH + 'buildings/yellow/building_home_A_yellow.gltf', None, K),
  'Far_Home2': (KH + 'buildings/red/building_home_B_red.gltf', None, K),
  'Tent': (KH + 'decoration/props/tent.gltf', None, K),
  'Flag_Red': (KH + 'decoration/props/flag_red.gltf', None, K),
  'Flag_Yellow': (KH + 'decoration/props/flag_yellow.gltf', None, K),
  'Wheelbarrow': (KH + 'decoration/props/wheelbarrow.gltf', None, K),
  'Lumber': (KH + 'decoration/props/resource_lumber.gltf', None, K),
  'Well': (KH + 'buildings/blue/building_well_blue.gltf', None, K),
  'Stone_Fence': (KH + 'buildings/neutral/fence_stone_straight.gltf', None, K),
}

COL = 'Col0'
def ensure_color(me):
    ca = me.color_attributes
    src = ca[0] if len(ca) else None
    if src is not None and src.name != COL: src.name = COL
    for extra in [c for c in ca if c.name != COL]: ca.remove(extra)
    if not len(ca):
        a = ca.new(COL, 'BYTE_COLOR', 'CORNER')
        for d in a.data: d.color = (1, 1, 1, 1)
    me.color_attributes.active_color = me.color_attributes[COL]
    me.color_attributes.render_color_index = 0

def strip_uv(me):
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])

def select(objs):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

def import_item(name, path, dec, origin):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    if not meshes: raise RuntimeError('no mesh')
    for o in meshes:
        if o.data.users > 1: o.data = o.data.copy()
        ensure_color(o.data); strip_uv(o.data)
    select(meshes)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1: select(meshes); bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    keep = obj.name
    for o in list(bpy.data.objects):
        try:
            if o in before or o.name == keep: continue
        except ReferenceError: continue
        bpy.data.objects.remove(o, do_unlink=True)
    if dec:
        m = obj.modifiers.new('dec', 'DECIMATE'); m.ratio = dec
        select([obj]); bpy.ops.object.modifier_apply(modifier='dec')
    me = obj.data
    if origin == 'bottom':
        bb = [Vector(c) for c in obj.bound_box]
        c = Vector(((min(v.x for v in bb) + max(v.x for v in bb)) / 2, (min(v.y for v in bb) + max(v.y for v in bb)) / 2, min(v.z for v in bb)))
        me.transform(Matrix.Translation(-c))
    obj.location = (0, 0, 0); obj.name = name; me.name = name
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    print('IMPORT', name, 'tris', tris)
    return obj

bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (path, dec, origin) in ITEMS.items():
    try: import_item(name, path, dec, origin)
    except Exception as e: print('IMPORT FAIL', name, e)

# material de-dup by stripped name (.001 suffixes from repeated imports)
first = {}
for m in list(bpy.data.materials):
    b = re.sub(r'\.\d{3}$', '', m.name)
    if b not in first or len(m.name) < len(first[b].name): first[b] = m
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    for i, sl in enumerate(o.data.materials):
        if sl is not None: o.data.materials[i] = first[re.sub(r'\.\d{3}$', '', sl.name)]
for b, m in first.items():
    if m.name != b: m.name = b
bpy.ops.outliner.orphans_purge(do_recursive=True)

# keep only base color (+ alpha) textures: toon shading needs no PBR maps
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    for inp in ('Metallic', 'Roughness', 'Normal'):
        for l in list(b.inputs[inp].links): nt.links.remove(l)
    b.inputs['Metallic'].default_value = 0.0; b.inputs['Roughness'].default_value = 0.85
    for n in list(nt.nodes):
        if n.type == 'NORMAL_MAP': nt.nodes.remove(n)
        elif n.type == 'TEX_IMAGE' and n.image and re.search(r'_ORM|Roughness|Occlusion|_Normal(.png)?$', n.image.name): nt.nodes.remove(n)
    # Nature kit drives Base Color through a vertex-color mix graph the glTF exporter cannot follow:
    # wire the colour texture straight into Base Color (+ Alpha for cut-out leaves) so it is exported.
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if tex and not any(l.from_node == tex for l in b.inputs['Base Color'].links):
        had_alpha = bool(b.inputs['Alpha'].links)
        for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
        nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        if had_alpha or re.search(r'Leaves|Leaf|Grass|Flowers|Vine', m.name, re.I):
            for l in list(b.inputs['Alpha'].links): nt.links.remove(l)
            nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
            try: m.surface_render_method = 'DITHERED'
            except Exception: pass
        print('  rewired', m.name, tex.image.name)
bpy.ops.outliner.orphans_purge(do_recursive=True)

# downscale textures for the web
for im in bpy.data.images:
    w, h = im.size
    if w == 0: continue
    t = 256 if 'Noise' in im.name else 512 if re.search(r'Leaves|Leaf|Grass|Flowers|Mushroom|Rocks|PathRocks|hexagons|Bark', im.name, re.I) else 1024
    if max(w, h) > t:
        im.scale(t, max(1, int(t * h / w)))

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('KIT objects', len(bpy.data.objects), 'tris', tris, 'materials', len(bpy.data.materials), 'images', len(bpy.data.images))
for m in bpy.data.materials: print('  mat', m.name)
for im in bpy.data.images: print('  img', im.name, tuple(im.size))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
    export_image_format='WEBP', export_image_quality=82, export_texcoords=True, export_normals=True,
    export_tangents=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
    export_materials='EXPORT', export_cameras=False, export_lights=False, export_extras=False,
    export_animations=False, export_skins=False, export_morph=False)
print('EXPORTED', OUT, os.path.getsize(OUT))
