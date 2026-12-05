# assets/dungeon — 출처·라이선스

| 파일 | 원본 | 제작자 | 라이선스 | 주소 |
|---|---|---|---|---|
| dungeon_kit.glb | KayKit : Dungeon Remastered 1.0 (바닥·벽·기둥·횃불·상자·통·깃발·잔해 등 약 60개 부품) | Kay Lousberg | CC0 1.0 | https://kaylousberg.com/game-assets/dungeon-remastered · https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| dungeon_kit.glb (무기 부품 Skeleton_Blade/Axe/Staff/Shield_Large_A/Shield_Small_A/Crossbow) | KayKit : Character Pack Skeletons 1.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.com/game-assets/skeletons · https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |

가공: tools/dungeon/build_dungeon_assets.mjs (glTF-Transform 4: merge → dedup → prune → weld → meshopt 압축). 원본 라이선스 파일: C:\ai\arpg_assets\KayKit-Dungeon-Remastered-1.0\LICENSE.txt

| hero_rogue.glb | KayKit Adventurers 2.0 (Rogue) by Kay Lousberg | https://kaylousberg.itch.io/kaykit-adventurers | CC0 |
| kk_anims.glb | KayKit Character Animations 1.1 (Rig_Medium) by Kay Lousberg | https://kaylousberg.itch.io/kaykit-character-animations | CC0 |
| ual1_combat.glb | Quaternius Universal Animation Library (UAL1): Roll, Hit_Chest, Death01, Sprint_Loop, Punch_Jab, Spell_Simple_*, Walk/Jog (clips only) | https://quaternius.com/packs/universalanimationlibrary.html | CC0 |
| ual2_combat2.glb | Quaternius Universal Animation Library 2: LayToIdle, Hit_Knockback, *_Rec recoveries, Slide_Exit, Idle_Shield_Break, Shield_Dash_RM (clips only) | https://quaternius.com/packs/universalanimationlibrary2.html | CC0 |

KayKit Character Animations 1.1 melee/dodge/cast clips (kk_anims.glb) are also retargeted at runtime onto Rine's VRM by humanoid bone name (js/chars.js `addRetargetClips`). The build script is tools/dungeon/build_combat2.mjs.
