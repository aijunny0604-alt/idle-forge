// assets/dungeon/ual1_combat.glb (UAL1 rig, converted to UAL2 at runtime) + ual2_combat2.glb (UAL2 rig) — Quaternius UAL1/UAL2, CC0
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
async function cut(src, keep, dst) {
  const d = await io.read(src), root = d.getRoot();
  for (const a of root.listAnimations()) if (!keep.includes(a.getName())) { for (const c of a.listChannels()) c.dispose(); for (const sm of a.listSamplers()) sm.dispose(); a.dispose(); }
  for (const a of root.listAnimations()) for (const sm of a.listSamplers()) if (!a.listChannels().some(c => c.getSampler() === sm)) sm.dispose();
  for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); } for (const a of root.listAnimations()) for (const c of a.listChannels()) { const path = c.getTargetPath(), nm = c.getTargetNode()?.getName() || ''; if (path === 'scale' || (path === 'translation' && !/^(pelvis|DEF-hips|root)$/.test(nm))) { const sm = c.getSampler(); c.dispose(); sm?.dispose(); } } for (const t of root.listTextures()) t.dispose(); for (const m of root.listMaterials()) m.dispose(); for (const m of root.listMeshes()) m.dispose();
  for (const x of root.listAccessors()) if (x.listParents().every(p => p === root)) x.dispose();
  await d.transform(prune({ keepLeaves: true }), resample(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(dst, d); console.log(dst, fs.statSync(dst).size, root.listAnimations().map(a => a.getName()).join(','));
}
const R = 'C:/tmp/idle-forge/assets/dungeon/';
await cut('C:/ai/anim/ual1.glb', ['Roll', 'Hit_Chest', 'Death01', 'Sprint_Loop', 'Punch_Jab', 'Spell_Simple_Enter', 'Spell_Simple_Shoot', 'Walk_Loop', 'Jog_Fwd_Loop'], R + 'ual1_combat.glb');
await cut('C:/ai/anim/ual2.glb', ['LayToIdle', 'Hit_Knockback', 'Sword_Regular_A_Rec', 'Sword_Regular_B_Rec', 'Melee_Hook_Rec', 'Slide_Exit', 'Idle_Shield_Break', 'Shield_Dash_RM'], R + 'ual2_combat2.glb');
