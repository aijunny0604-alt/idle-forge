# assets/equip — 출처·라이선스 (sources & licenses)

All meshes are **CC0 1.0** (public domain). Licenses were checked against the License.txt inside each pack and the source page
(recorded in `C:\ai\arpg_assets\SOURCES.md`, downloaded 2026-12-05). Only the parts listed here were copied into the repo.

| equip_kit.glb part | 원본 파일 | 팩 | 제작자 | 라이선스 | 주소 |
|---|---|---|---|---|---|
| w_dagger, w_sword, w_sword_slim, w_rapier, w_great, w_axe, w_spear, s_round, s_heater, s_spiked, h_club, h_star, h_sledge | dagger_A, sword_B, sword_C, sword_D, sword_E, axe_B, spear_A, shield_A/B/C, hammer_A/B/C (.gltf) | KayKit Fantasy Weapons Bits 1.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/fantasy-weapons-bits |
| h_claw, h_mallet | hammer.gltf, mallet.gltf | KayKit RPG Tools Bits 1.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/rpg-tools-bits |
| hat_knight, hat_witch, hat_bear, cape_knight, cape_mage, cape_ranger | Knight_Helmet + Knight_HelmetVisor, Mage_Hat, Barbarian_BearHat, Knight_Cape, Mage_Cape, Ranger_Cape (meshes cut out of the character GLBs, skin removed, rest pose) | KayKit Adventurers 2.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers |
| hat_miner, acc_flower | mining_helmet.gltf, flax_flower_A.gltf | KayKit Mixed Bag 1 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/kaykit-mixed-bag |
| h_small, h_double | Hammer_Small, Hammer_Double (FBX → GLB with Blender) | Quaternius Medieval Weapons Pack (Sept 2018) | Quaternius | CC0 1.0 | https://opengameart.org/content/lowpoly-medieval-weapons |
| h_double_gold, a_plate, a_leather, a_gold, c_crown, c_tiara | Hammer_Double_Golden, Armor_Metal, Armor_Leather, Armor_Golden, Crown, Crown2 (FBX → GLB with Blender 5) | Quaternius Ultimate RPG Items Pack (Aug 2019) | Quaternius | CC0 1.0 | https://opengameart.org/content/low-poly-rpg-pack |

Processing: `tools/equip/build_equip_kit.mjs` (glTF-Transform 4: pick nodes → strip skins → merge → textures downsized to 256 px → dedup → prune → weld → meshopt).
Quaternius FBX were converted with `C:\ai\arpg_tools\fbx2glb.py` (Blender, headless). Nothing else from the packs was copied.

Procedural (made in code, original): ribbons, bows, straw hat, beret, maid headband, flower crown, hair pins, horseshoe (js/models.js), the default forge hammer fallback.

## 오리지널 (이 프로젝트 코드)
- 무기 6종·망치 9종 3D 모델, 금속/가죽/나무/룬 텍스처 — `js/equip/forgeart.js` 에서 코드로 생성 (외부 에셋 없음, 프로젝트 라이선스).
- 세트·장신구·칭호 이름과 설정 — 오리지널.

## Sketchfab 무기 메쉬 (`assets/equip/sf/*.glb`) — CC BY 4.0, 저작자 표시 필수
License: Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Checked on each model's Sketchfab API record (`/v3/models/{uid}` → license "CC Attribution"), downloaded 2026-12-05.

| 파일 | 원작 (title) | 제작자 (author) | 주소 | 라이선스 |
|---|---|---|---|---|
| sf/dagger.glb | Stiletto | Arnold Konrad (@akonrad) | https://sketchfab.com/3d-models/04e112cbf3ae4473bcd82549de8ca7b3 | CC BY 4.0 |
| sf/sword.glb | Chevalier Sword | rubenve | https://sketchfab.com/3d-models/b2662f2666a844e8a1bd0e7c4a7672d8 | CC BY 4.0 |
| sf/great.glb | Stylized Big Sword | Agata Wilczek (@a_wilczek) | https://sketchfab.com/3d-models/5eaf1c40861648a98c20c53b4967667d | CC BY 4.0 |
| sf/axe.glb | Dwarven Axe | zhixson | https://sketchfab.com/3d-models/27f3fa3562c2442bbfcbbd278d7b94bf | CC BY 4.0 |
| sf/spear.glb | Spear | DafVader | https://sketchfab.com/3d-models/6e48245075af4dd792a5449007407585 | CC BY 4.0 |
| sf/shield.glb | DRAGON SHIELD | Adriancgmask | https://sketchfab.com/3d-models/c3c301cfbf4a48589db6793d77b2c646 | CC BY 4.0 |

Changes made (all models): re-oriented (blade/head along +Y, grip at the origin, front +Z) and rescaled to game size; faces split into
material slots `sf_metal` / `sf_trim` / `sf_grip` so the game's metal-tier toon materials replace the original metal; metal textures
re-baked to a neutral grey detail map (original albedo kept for grip/wood/leather and the whole shield face, tinted per tier);
added a rune-strip mesh copied from the blade surface (`sf_rune`), a `gem_socket` empty and a `sf_tip` empty; JPEG textures; meshopt compressed.
Per model: Stylized Big Sword decimated 11k → 7k tris; Spear widened 1.6× across its width for readability; others keep their original topology.
Tools: `C:\ai\sketchfab\tool\bl_adapt.py` (Blender 5.2, headless) + `compress.mjs` (glTF-Transform 4). Shortlist: `C:\ai\sketchfab\shortlist.md`.
In code: `js/equip/sfart.js` (loads these, applies tier materials, gem sockets, runes). The game has no in-game credits screen yet — when one is added, list these six entries there.

## Armor (Sketchfab, CC BY 4.0) — `assets/equip/armor/` (loaded by `js/equip/skinarmor.js`)

| Piece | Model | Author | Source |
|---|---|---|---|
| Low boots | Stylised Casual Boots l Game Ready l Handpainted | brokenthumbstudio | https://sketchfab.com/3d-models/83ebfa4f45074e24b31cc13edc6e9d64 |
| Mid chest (dress armor) | Female Noble Knight Armor | mert16art | https://sketchfab.com/3d-models/5b40c2e4b40d48378d595268d2db69bb |
| Mid gauntlets; low leather bracers (cuff cut, re-tinted) | Worn Old Gauntlet | ithesus | https://sketchfab.com/3d-models/6b671f7a01804602ae66232dbcbfdfec |
| High chest + pauldrons; low leather corset (bodice cut, re-tinted brown) | Valerya - Fantasy Queen (armor pieces only) | AoG.01 | https://sketchfab.com/3d-models/271fa806eeac44d5a0c03101d7ce2096 |
| High gauntlets | Gauntlet | dnte | https://sketchfab.com/3d-models/5a24a0dae1274a5f9ec3ccae26fc5b70 |

License: Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: armor separated from source bodies,
decimated (2.4k–12k tris), refit to the rine.vrm proportions (per-bone affine + body push-out), skinned to VRM J_Bip bones,
single gauntlets/boots mirrored to make pairs, textures downscaled to 1024 JPEG, ornament trim/rune geometry added, textures toon-filtered (median, posterize, ink lines; `toonify.py`).
Mid/high boots are original geometry generated from rine's own VRoid leg mesh (no third-party asset).
Tools: `C:\ai\sketchfab\tool\bl_fit.py`, `bl_boots.py`.
