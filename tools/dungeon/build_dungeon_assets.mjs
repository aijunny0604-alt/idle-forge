// Build the dungeon-mode asset kits from CC0 KayKit packs (see assets/dungeon/CREDITS.md, assets/monsters/CREDITS.md).
//
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer   (in any scratch folder)
//   node <that folder>/build_dungeon_assets.mjs <arpg_assets_dir> <repo_dir>
//
// Output
//   assets/dungeon/dungeon_kit.glb  : one root node per part (KayKit Dungeon Remastered + skeleton weapons), meshopt
//   assets/monsters/skel_<name>.glb : skinned KayKit skeletons, animations stripped (unquantized)
//   assets/monsters/skel_anims.glb  : animation clips only (shared Rig_Medium bone names), meshopt
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, weld, resample, mergeDocuments, unpartition, flatten } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import path from 'node:path';
import fs from 'node:fs';

const [SRC, REPO] = process.argv.slice(2);
const KD = path.join(SRC, 'KayKit-Dungeon-Remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf');
const KS = path.join(SRC, 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const PARTS = [
  'floor_tile_large', 'floor_tile_large_rocks', 'floor_tile_big_grate', 'floor_tile_big_spikes', 'floor_dirt_large', 'floor_dirt_large_rocky',
  'floor_tile_small', 'floor_tile_small_broken_A', 'floor_tile_small_weeds_A', 'floor_tile_small_decorated',
  'wall', 'wall_cracked', 'wall_broken', 'wall_arched', 'wall_doorway', 'wall_corner', 'wall_half', 'wall_pillar', 'wall_shelves', 'wall_window_closed', 'wall_endcap', 'wall_gated',
  'pillar', 'pillar_decorated', 'column', 'barrier_column',
  'torch_mounted', 'torch_lit', 'candle_triple', 'candle_lit',
  'barrel_large', 'barrel_small', 'barrel_small_stack', 'box_large', 'box_small', 'box_stacked', 'crates_stacked',
  'chest', 'chest_gold', 'coin_stack_large', 'coin_stack_medium', 'trunk_large_A', 'keg',
  'banner_red', 'banner_patternA_red', 'banner_thin_red', 'banner_triple_red', 'banner_shield_red',
  'rubble_large', 'rubble_half', 'table_medium_broken', 'shelf_small_candles', 'sword_shield_broken', 'keyring_hanging', 'bed_floor', 'stairs',
];
const WEAPONS = ['Skeleton_Blade', 'Skeleton_Axe', 'Skeleton_Staff', 'Skeleton_Shield_Large_A', 'Skeleton_Shield_Small_A', 'Skeleton_Crossbow'];
const CLIPS = ['Idle', 'Unarmed_Idle', '2H_Melee_Idle', 'Walking_A', 'Walking_D_Skeletons', 'Running_A', 'Running_B',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Stab', '1H_Melee_Attack_Jump_Chop', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Slice',
  'Spellcast_Shoot', 'Spellcast_Raise', 'Spellcast_Summon', 'Spellcasting', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B', 'Death_A_Pose', 'Death_B_Pose',
  'Skeletons_Awaken_Floor', 'Skeletons_Awaken_Floor_Long', 'Skeletons_Awaken_Standing', 'Skeletons_Inactive_Floor_Pose', 'Taunt', 'Block', 'Cheer', 'Dodge_Forward'];

/* ---------- 1) dungeon kit ---------- */
{
  const files = [...PARTS.map(p => [p, fs.existsSync(path.join(KD, p + '.gltf.glb')) ? path.join(KD, p + '.gltf.glb') : path.join(KD, p + '.glb')]),
    ...WEAPONS.map(w => [w, path.join(KS, 'Assets/gltf', w + '.gltf')])];
  const out = await io.read(files[0][1]);
  const named = (doc, name) => { const sc = doc.getRoot().listScenes()[0]; const kids = sc.listChildren(); const n = kids[0]; n.setName(name); return n; };
  named(out, files[0][0]);
  for (const [name, f] of files.slice(1)) {
    if (!fs.existsSync(f)) { console.warn('missing', f); continue; }
    const d = await io.read(f);
    named(d, name);
    mergeDocuments(out, d);
  }
  // collapse all scenes into the first
  const root = out.getRoot(), [s0, ...rest] = root.listScenes();
  for (const s of rest) { for (const c of s.listChildren()) s0.addChild(c); s.dispose(); }
  await out.transform(unpartition(), dedup(), prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const dst = path.join(REPO, 'assets/dungeon/dungeon_kit.glb');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  await io.write(dst, out);
  console.log('kit', dst, fs.statSync(dst).size, 'nodes', s0.listChildren().map(n => n.getName()).length);
}

/* ---------- 2) monsters ---------- */
const CH = path.join(KS, 'Characters/gltf');
for (const name of ['Minion', 'Warrior', 'Rogue', 'Mage']) {
  const d = await io.read(path.join(CH, `Skeleton_${name}.glb`));
  for (const a of d.getRoot().listAnimations()) { for (const sm of a.listSamplers()) { sm.getInput()?.dispose(); sm.getOutput()?.dispose(); } a.dispose(); }
  await d.transform(dedup(), prune()); // no quantization: keeps outline/flash shaders in real units
  const dst = path.join(REPO, `assets/monsters/skel_${name.toLowerCase()}.glb`);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  await io.write(dst, d);
  console.log('mon', dst, fs.statSync(dst).size);
}
{
  const d = await io.read(path.join(CH, 'Skeleton_Minion.glb'));
  const root = d.getRoot();
  for (const a of root.listAnimations()) if (!CLIPS.includes(a.getName())) { for (const sm of a.listSamplers()) { const i = sm.getInput(), o = sm.getOutput(); a.removeSampler(sm); sm.dispose(); if (i && i.listParents().length <= 1) i.dispose(); if (o && o.listParents().length <= 1) o.dispose(); } a.dispose(); }
  for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); }
  await d.transform(prune({ keepLeaves: true }), resample(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const dst = path.join(REPO, 'assets/monsters/skel_anims.glb');
  await io.write(dst, d);
  console.log('anims', dst, fs.statSync(dst).size, root.listAnimations().map(a => a.getName()).join(','));
}

/* ---------- 3) player combat clips (Quaternius UAL2, already in the UAL2 skeleton format chars.js uses) ---------- */
{
  const UAL2 = process.argv[4] || 'C:/ai/anim/ual2.glb';
  const KEEP = ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'Sword_Regular_Combo', 'Sword_Dash_RM', 'Sword_Block', 'Shield_OneShot', 'Idle_Shield_Loop',
    'Hit_Knockback', 'Melee_Hook', 'OverhandThrow', 'NinjaJump_Start', 'NinjaJump_Land', 'Slide_Start'];
  const d = await io.read(UAL2);
  const root = d.getRoot();
  for (const a of root.listAnimations()) if (!KEEP.includes(a.getName())) { for (const sm of a.listSamplers()) { const i = sm.getInput(), o = sm.getOutput(); a.removeSampler(sm); sm.dispose(); if (i && i.listParents().length <= 1) i.dispose(); if (o && o.listParents().length <= 1) o.dispose(); } a.dispose(); }
  for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); }
  await d.transform(prune({ keepLeaves: true }), resample(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const dst = path.join(REPO, 'assets/chars/anims_combat.glb');
  await io.write(dst, d);
  console.log('combat clips', dst, fs.statSync(dst).size, root.listAnimations().map(a => a.getName()).join(','));
}
