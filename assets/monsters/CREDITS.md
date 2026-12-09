# assets/monsters — 출처·라이선스

| 파일 | 원본 | 제작자 | 라이선스 | 주소 |
|---|---|---|---|---|
| skel_minion.glb · skel_warrior.glb · skel_rogue.glb · skel_mage.glb | KayKit : Character Pack Skeletons 1.0 (Skeleton_Minion/Warrior/Rogue/Mage) | Kay Lousberg | CC0 1.0 | https://kaylousberg.com/game-assets/skeletons · https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| skel_anims.glb (33개 클립: 깨어나기·달리기·공격·피격·사망·주문 등) | 같은 팩의 Skeleton_Minion 애니메이션 (메쉬 제거) | Kay Lousberg | CC0 1.0 | 위와 같음 |

가공: tools/dungeon/build_dungeon_assets.mjs (애니메이션 분리, dedup + prune, 스키닝 정밀도 때문에 양자화 없음).

## Dungeon monsters (2026-12-05)
| File | Source | License |
|---|---|---|
| q_imp.glb, q_puglin.glb | Quaternius, Bestiary – Dungeon Monsters Kit [Standard] (Imp, Puglin) — https://quaternius.itch.io/bestiary-dungeon-monsters-kit | QAL v1.0 (user-approved): may ship only inside the finished game, never redistributed on its own |
| q_orc.glb | Quaternius, Characters – Fantasy Races Kit [Standard] (Orc_Male) — https://quaternius.itch.io/characters-fantasy-races | QAL v1.0 (same terms) |

Changes: textures resized to 1024 px WebP, ORM/roughness maps dropped, meshopt-compressed (tools/dungeon/build_monsters2.mjs). All three use the UAL2 rig and are animated with Quaternius UAL1/UAL2 (CC0) and KayKit Character Animations 1.1 (CC0) clips, retargeted at runtime.

## Bestiary creatures (2026-12-09) — js/dungeon/bestiary.js
| File | Source | Author | License | URL |
|---|---|---|---|---|
| c_mushroom, c_bat, c_bee, c_ghost, c_cactus, c_crab, c_cyclops, c_tree, c_yeti, c_demon .glb | Cute Animated Monsters (Aug 2020): Mushroom, Bat, Bee, Ghost, Cactus, Crab, Cyclops, Tree, Yeti, Demon + their *_Texture.png | Quaternius | CC0 1.0 | https://opengameart.org/content/textured-cute-monster-pack · https://quaternius.com |
| c_slime.glb, c_dragon.glb | Animated Monster Pack: Slime, Dragon (License.txt inside pack) | Quaternius | CC0 1.0 | https://opengameart.org/content/lowpoly-animated-monsters · https://quaternius.com/packs/animatedmonster.html |
| c_spider, c_rat, c_frog, c_snake .glb | Easy Animated Enemy Pack (Jan 2019): Spider, Rat, Frog, Snake_angry | Quaternius | CC0 1.0 | https://quaternius.itch.io/animated-easy-enemies · https://quaternius.com/packs/easyenemy.html |

Processing: Blender FBX→GLB conversions from C:/ai/arpg_assets (see SOURCES.md there), then tools/dungeon/build_monsters3.mjs —
Cute-pack PNG atlas embedded as baseColor texture (512px WebP), material factors fixed (opaque, non-metal), prune + dedup, no quantization.
At runtime: toon material + outline, root-bone XZ motion stripped (in-place clips), tints/accessories (crown, ice/lava shards, leaf) and squash/hop/hover are procedural.
