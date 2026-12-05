// 던전 영웅(대체 플레이어) + KayKit 전투 클립 묶음 만들기 (CC0, assets/dungeon/CREDITS.md)
//   node build_hero_assets.mjs <arpg_assets_dir> <repo_dir>      (gltf-transform 4 + meshoptimizer 가 설치된 폴더에서)
// 출력
//   assets/dungeon/hero_rogue.glb : KayKit Adventurers 2.0 Rogue (Rig_Medium, 애니메이션 없음)
//   assets/dungeon/kk_anims.glb   : KayKit Character Animations 1.1 Rig_Medium 클립(메쉬 없음) — 영웅과 해골 몬스터가 같은 뼈 이름이라 그대로 공유
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, mergeDocuments, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import path from 'node:path';
import fs from 'node:fs';

const [SRC, REPO] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const ADV = path.join(SRC, 'KayKit-Adventurers-2.0-itch/KayKit_Adventurers_2.0_FREE/KayKit_Adventurers_2.0_FREE');
const ANI = path.join(SRC, 'KayKit-CharacterAnimations-1.1-itch/KayKit_Character_Animations_1.1/KayKit_Character_Animations_1.1/Animations/gltf/Rig_Medium');

const dropAnims = (d, keep = () => false) => {
  for (const a of d.getRoot().listAnimations()) if (!keep(a.getName())) {
    for (const sm of a.listSamplers()) { const i = sm.getInput(), o = sm.getOutput(); a.removeSampler(sm); sm.dispose(); if (i && i.listParents().length <= 1) i.dispose(); if (o && o.listParents().length <= 1) o.dispose(); }
    a.dispose();
  }
};
{
  const d = await io.read(path.join(ADV, 'Characters/gltf/Rogue.glb'));
  dropAnims(d);
  await d.transform(dedup(), prune());
  const dst = path.join(REPO, 'assets/dungeon/hero_rogue.glb');
  await io.write(dst, d); console.log('hero', dst, fs.statSync(dst).size);
}
{
  const KEEP = {
    'Rig_Medium_CombatMelee.glb': n => n !== 'T-Pose',
    'Rig_Medium_General.glb': n => ['Death_A', 'Death_B', 'Hit_A', 'Hit_B', 'Idle_A', 'Idle_B', 'PickUp', 'Spawn_Ground', 'Throw', 'Use_Item', 'Interact'].includes(n),
    'Rig_Medium_MovementBasic.glb': n => ['Running_A', 'Running_B', 'Walking_A', 'Walking_B', 'Jump_Start', 'Jump_Land', 'Jump_Full_Short'].includes(n),
    'Rig_Medium_MovementAdvanced.glb': n => n.startsWith('Dodge_') || n.startsWith('Running_Strafe'),
    'Rig_Medium_CombatRanged.glb': n => n.startsWith('Ranged_Magic_'),
  };
  let out = null;
  for (const [f, keep] of Object.entries(KEEP)) {
    const d = await io.read(path.join(ANI, f));
    dropAnims(d, keep);
    for (const a of d.getRoot().listAnimations()) a.setName('KK_' + a.getName());
    for (const n of d.getRoot().listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); }
    if (!out) out = d; else mergeDocuments(out, d);
  }
  await out.transform(unpartition(), prune({ keepLeaves: true }), resample(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const dst = path.join(REPO, 'assets/dungeon/kk_anims.glb');
  await io.write(dst, out);
  console.log('kk anims', dst, fs.statSync(dst).size, out.getRoot().listAnimations().map(a => a.getName()).join(','));
}
