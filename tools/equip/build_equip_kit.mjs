// Build assets/equip/equip_kit.glb from CC0 packs (see assets/equip/CREDITS.md).
//
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer   (any scratch folder)
//   Quaternius FBX → GLB first:  blender -b --factory-startup --python C:/ai/arpg_tools/fbx2glb.py -- <fbx dir> <qglb dir>
//   node <scratch>/build_equip_kit.mjs <arpg_assets_dir> <qglb dir> <repo_dir>
//
// Output: one root node per part (named below), skins stripped (helmets/capes come from skinned KayKit characters,
// baked in rest pose), textures downsized to 256 px (they are colour-palette atlases), meshopt compressed.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, weld, mergeDocuments, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const [SRC, QGLB, REPO] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const FWB = path.join(SRC, 'KayKit-FantasyWeaponsBits-itch/KayKit_FantasyWeaponsBits_1.0_FREE/KayKit_FantasyWeaponsBits_1.0_FREE/Assets/gltf');
const TOOLS = path.join(SRC, 'KayKit-RPGToolsBits-itch/KayKit_RPGToolsBits_1.0_FREE/KayKit_RPGToolsBits_1.0_FREE/Assets/gltf');
const ADV = path.join(SRC, 'KayKit-Adventurers-2.0-itch/KayKit_Adventurers_2.0_FREE/KayKit_Adventurers_2.0_FREE/Characters/gltf');
const MB1 = path.join(SRC, 'KayKit-MixedBag1-itch/KayKit_Mixed_Bag_1_FREE/KayKit_Mixed_Bag_1_FREE/Assets/gltf');
const QMW = path.join(SRC, 'Quaternius-MedievalWeapons-OGA/glb_converted');

// [output name, file, node names to keep (null = whole scene)]
const PARTS = [
  ['w_dagger', path.join(FWB, 'dagger_A.gltf')],
  ['w_sword', path.join(FWB, 'sword_B.gltf')],
  ['w_sword_slim', path.join(FWB, 'sword_C.gltf')],
  ['w_rapier', path.join(FWB, 'sword_D.gltf')],
  ['w_great', path.join(FWB, 'sword_E.gltf')],
  ['w_axe', path.join(FWB, 'axe_B.gltf')],
  ['w_spear', path.join(FWB, 'spear_A.gltf')],
  ['s_round', path.join(FWB, 'shield_A.gltf')],
  ['s_heater', path.join(FWB, 'shield_B.gltf')],
  ['s_spiked', path.join(FWB, 'shield_C.gltf')],
  ['h_club', path.join(FWB, 'hammer_A.gltf')],
  ['h_star', path.join(FWB, 'hammer_B.gltf')],
  ['h_sledge', path.join(FWB, 'hammer_C.gltf')],
  ['h_claw', path.join(TOOLS, 'hammer.gltf')],
  ['h_mallet', path.join(TOOLS, 'mallet.gltf')],
  ['h_small', path.join(QMW, 'Hammer_Small.glb')],
  ['h_double', path.join(QMW, 'Hammer_Double.glb')],
  ['h_double_gold', path.join(QGLB, 'Hammer_Double_Golden.glb')],
  ['a_plate', path.join(QGLB, 'Armor_Metal.glb')],
  ['a_leather', path.join(QGLB, 'Armor_Leather.glb')],
  ['a_gold', path.join(QGLB, 'Armor_Golden.glb')],
  ['c_crown', path.join(QGLB, 'Crown.glb')],
  ['c_tiara', path.join(QGLB, 'Crown2.glb')],
  ['hat_knight', path.join(ADV, 'Knight.glb'), ['Knight_Helmet', 'Knight_HelmetVisor']],
  ['hat_witch', path.join(ADV, 'Mage.glb'), ['Mage_Hat']],
  ['hat_bear', path.join(ADV, 'Barbarian.glb'), ['Barbarian_BearHat']],
  ['cape_knight', path.join(ADV, 'Knight.glb'), ['Knight_Cape']],
  ['cape_mage', path.join(ADV, 'Mage.glb'), ['Mage_Cape']],
  ['cape_ranger', path.join(ADV, 'Ranger.glb'), ['Ranger_Cape']],
  ['hat_miner', path.join(MB1, 'mining_helmet.gltf')],
  ['acc_flower', path.join(MB1, 'flax_flower_A.gltf')],
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eqkit-'));
let out = null;
for (const [name, file, keep] of PARTS) {
  if (!fs.existsSync(file)) { console.warn('missing', file); continue; }
  const d = await io.read(file);
  const root = d.getRoot(), sc = root.listScenes()[0];
  const group = d.createNode(name);
  const take = [];
  const walk = (n) => { if (!keep || keep.includes(n.getName())) { if (n.getMesh()) take.push(n); } n.listChildren().forEach(walk); };
  sc.listChildren().forEach(walk);
  for (const n of take) {
    // skinned → static rest pose. Non-skinned parts keep their world transform.
    const skinned = !!n.getSkin();
    const wm = n.getWorldMatrix();
    n.setSkin(null);
    for (const p of n.getMesh().listPrimitives()) for (const s of p.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(s)) p.setAttribute(s, null);
    n.listChildren().forEach(c => n.removeChild(c));
    const parent = n.getParentNode(); if (parent) parent.removeChild(n); else sc.removeChild(n);
    if (skinned) { n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); }
    else n.setMatrix(wm);
    group.addChild(n);
  }
  for (const c of sc.listChildren()) sc.removeChild(c);
  for (const s of root.listSkins()) s.dispose();
  for (const a of root.listAnimations()) a.dispose();
  sc.addChild(group);
  await d.transform(prune());
  console.log(name, take.map(n => n.getName()).join(','));
  if (!out) out = d; else mergeDocuments(out, d);
}
const root = out.getRoot(), [s0, ...rest] = root.listScenes();
for (const s of rest) { for (const c of s.listChildren()) s0.addChild(c); s.dispose(); }
// textures: palette atlases → 256 px
for (const t of root.listTextures()) {
  const img = t.getImage(); if (!img) continue;
  const ext = t.getMimeType() === 'image/jpeg' ? '.jpg' : '.png';
  const a = path.join(tmp, t.getName() + Math.random().toString(36).slice(2) + ext), b = a + '.out.png';
  fs.writeFileSync(a, img);
  execFileSync('python', ['-I', '-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGBA");im.thumbnail((256,256),Image.LANCZOS);im.save(sys.argv[2],optimize=True)', a, b]);
  t.setImage(fs.readFileSync(b)).setMimeType('image/png');
}
await out.transform(unpartition(), dedup(), prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const dst = path.join(REPO, 'assets/equip/equip_kit.glb');
fs.mkdirSync(path.dirname(dst), { recursive: true });
await io.write(dst, out);
console.log('wrote', dst, fs.statSync(dst).size, 'bytes; parts', s0.listChildren().map(n => n.getName()).join(' '));
