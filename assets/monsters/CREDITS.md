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
