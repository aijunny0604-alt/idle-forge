// assets/monsters/c_*.glb — CC0 Quaternius creatures (Cute Animated Monsters 2020, Animated Monster Pack, Easy Enemy Pack)
// Source GLBs: Blender FBX→GLB conversions kept in C:/ai/arpg_assets (see assets/monsters/CREDITS.md).
// Run from a folder that has @gltf-transform/* + sharp installed (C:/ai/anim/gt):  node build_monsters3.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const SRC = 'C:/ai/arpg_assets/';
const CUTE = SRC + 'Quaternius-CuteAnimatedMonsters-OGA/glb_converted/', CUTE_TEX = SRC + 'Quaternius-CuteAnimatedMonsters-OGA/cute_animated_monsters/Cute Animated Monsters - Aug 2020/Textures/';
const AMP = SRC + 'Quaternius-AnimatedMonsterPack-OGA/glb_converted/', EASY = SRC + 'Quaternius-EasyEnemies/glb_converted/';
const OUT = 'C:/tmp/idle-forge/assets/monsters/';
const LIST = [
  ['c_slime', AMP + 'Slime.glb'], ['c_dragon', AMP + 'Dragon.glb'],
  ['c_spider', EASY + 'Spider.glb'], ['c_rat', EASY + 'Rat.glb'], ['c_frog', EASY + 'Frog.glb'], ['c_snake', EASY + 'Snake_angry.glb'],
  ...['Mushroom', 'Bat', 'Bee', 'Ghost', 'Cactus', 'Crab', 'Cyclops', 'Tree', 'Yeti', 'Demon'].map(n => ['c_' + n.toLowerCase(), CUTE + n + '.glb', CUTE_TEX + n + '_Texture.png']),
];
for (const [name, src, tex] of LIST) {
  const d = await io.read(src), r = d.getRoot();
  let t = null;
  if (tex) t = d.createTexture(name + '_tex').setImage(fs.readFileSync(tex)).setMimeType('image/png');
  for (const m of r.listMaterials()) {
    const c = m.getBaseColorFactor(); m.setBaseColorFactor(t ? [1, 1, 1, 1] : [c[0], c[1], c[2], 1]);
    m.setAlphaMode('OPAQUE'); m.setMetallicFactor(0); m.setRoughnessFactor(0.85);
    if (t) m.setBaseColorTexture(t);
  }
  await d.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }));
  await io.write(OUT + name + '.glb', d);
  console.log(name, fs.statSync(OUT + name + '.glb').size);
}
