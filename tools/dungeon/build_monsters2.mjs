// assets/monsters/q_imp.glb, q_puglin.glb, q_orc.glb — Quaternius Bestiary [Standard] + Fantasy Races [Standard] (QAL v1.0, ships inside the game only)
// UAL2 rig (same bone names as js/chars.js CH.src) → driven by the same UAL1/UAL2/KayKit-retargeted clips as Rine.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [imp, pug, orc] = fs.readFileSync('paths.txt', 'utf8').trim().split(/\r?\n/);
const OUT = 'C:/tmp/idle-forge/assets/monsters/';
for (const [src, name, drop] of [[imp, 'q_imp', /ORM/], [pug, 'q_puglin', /ORM/], [orc, 'q_orc', /Roughness|Hair_Normal/]]) {
  const d = await io.read(src), r = d.getRoot();
  for (const m of r.listMaterials()) {
    const mr = m.getMetallicRoughnessTexture(); if (mr && drop.test(mr.getName())) { m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.8); m.setMetallicFactor(0); }
  }
  for (const t of r.listTextures()) if (drop.test(t.getName())) t.dispose();
  for (const a of r.listAnimations()) a.dispose();
  await d.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(OUT + name + '.glb', d);
  console.log(name, fs.statSync(OUT + name + '.glb').size);
}
