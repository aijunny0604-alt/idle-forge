# Character models & animation credits

## Animation clips
- `anims_a.glb` — selected clips from **Universal Animation Library** (Standard) by **Quaternius**,
  CC0 1.0 (public domain). https://quaternius.com/packs/universalanimationlibrary.html
  (downloaded from https://opengameart.org/content/universal-animation-library). Mesh removed, finger/scale tracks stripped.
  Clips: Idle_Loop, Walk_Loop, Jog_Fwd_Loop, Dance_Loop, Interact, Hit_Head, Idle_Talking_Loop, Sword_Attack,
  PickUp_Table, Fixing_Kneeling, Idle_Torch_Loop, Jump_Loop, Spell_Simple_Shoot, Punch_Cross.
  At load time these are retargeted onto the UAL2 skeleton (js/chars.js `convertClip`).
- `anims_b.glb` — selected clips from **Universal Animation Library 2** (Standard) by **Quaternius**, CC0 1.0.
  https://quaternius.com/packs/universalanimationlibrary2.html
  (downloaded from https://opengameart.org/content/universal-animation-library-2). Mesh removed.
  Clips: TreeChopping_Loop (hammer strike), Walk_Carry_Loop, Idle_Lantern_Loop, Yes, Idle_No_Loop,
  Idle_FoldArms_Loop, Farm_Harvest, Melee_Hook, Sword_Regular_A, Consume, Chest_Open, A_TPose.

## Character models (`<name>.vrm`, anime avatars)
Runtime: **@pixiv/three-vrm 3.6.1** (MIT) — `vendor/three-vrm/` (MToon toon shading, spring bones, expressions, LookAt).

Base models: **VRoid Project (pixiv) sample avatars**, officially released as **CC0** by pixiv
("Do VRoid Studio's sample models come with conditions of use?", vroid.pixiv.help article 4402614652569:
Base models, HairSample_Male/Female and AvatarSample_D/E/F/G are CC0). Mirror used for download:
https://opengameart.org/content/vroid-studio-cc0-models (License: CC0). VRM meta fields read from each file:

| file | VRM title | licenseName | commercialUssage | allowedUser | modification / redistribution (otherLicenseUrl) |
|---|---|---|---|---|---|
| AvatarSample_D.vrm | 千駄ヶ谷渋 | Other (CC0 per pixiv) | Allow | Everyone | allow / allow, credit unnecessary |
| AvatarSample_D_Darkness.vrm | AvatarSample_D | CC0 | Allow | Everyone | allow / allow |
| AvatarSample_E.vrm | ビビ | Other (CC0 per pixiv) | Allow | Everyone | allow / allow |
| AvatarSample_F.vrm | ヴィータ | Other (CC0 per pixiv) | Allow | Everyone | allow / allow |
| AvatarSample_G.vrm | ヴィクトリア・ルービン | Other (CC0 per pixiv) | Allow | Everyone | allow / allow |
| Base_Female.vrm / Base_Male.vrm | Base_* | CC0 | Allow | Everyone | allow / allow |
| HairSample_Female.vrm / HairSample_Male.vrm | HairSample_* | CC0 | Allow | Everyone | allow / allow |
| Sakurada Fumiriya.vrm | 桜田 史利矢 | Other (CC0 sample) | Allow | Everyone | allow / allow |
| Sendagaya Shino.vrm | 千駄ヶ谷篠 | Other (CC0 sample) | Allow | Everyone | allow / allow |

(AvatarSample_A/B/C — not CC0, own terms — are NOT used.)

Per-character edits (scripts in C:irm: customize.py, proportion.py, accessory.py, cast.json), done locally with Python/numpy:
hair transplanted between CC0 bases (hairswap.py), recoloured hair/eyes/clothes textures, face tweak (sharper eyes, narrower jaw), rest-pose re-proportioning (longer legs, smaller head → adult figure),
painted stockings/lining on the body texture, procedural goggles mesh (own work, CC0), outfit meshes renamed
`outfit_<id>_<part>` for the wardrobe (js/equip/README.md §6). No AI-generated textures used so far.

| character | body base (CC0) | hair from (CC0) | wardrobe meshes |
|---|---|---|---|
| rine.vrm | AvatarSample_E | AvatarSample_D_Darkness | outfit_apron_dress, acc_goggles |
| mia.vrm | AvatarSample_F | Sendagaya Shino | - |
| gwen.vrm | AvatarSample_D_Darkness | Sendagaya Shino | - |
| hilda.vrm | AvatarSample_G | Sendagaya Shino | - |
| sera.vrm | AvatarSample_F | AvatarSample_F | - |
| dan.vrm | AvatarSample_D | AvatarSample_D | - |
| adventurer.vrm | AvatarSample_F | AvatarSample_D | - |
| noble.vrm | AvatarSample_G | AvatarSample_G | - |
| appr_girl.vrm | AvatarSample_E | AvatarSample_D | - |
| luka.vrm | HairSample_Male | Sakurada Fumiriya | - |
| bram.vrm | Sakurada Fumiriya | HairSample_Male | - |
| kael.vrm | Sakurada Fumiriya | Sakurada Fumiriya | - |
| oswin.vrm | Base_Male | HairSample_Male | - |
| dork.vrm | Base_Male | HairSample_Male | - |
| appr_boy.vrm | HairSample_Male | Sakurada Fumiriya | - |
| farmer.vrm | Base_Male | HairSample_Male | - |
| wanderer.vrm | HairSample_Male | HairSample_Male | - |
| guard.vrm | Sakurada Fumiriya | HairSample_Male | - |
| soldier.vrm | HairSample_Male | Sakurada Fumiriya | - |
| merc.vrm | Sakurada Fumiriya | HairSample_Male | - |
| knight.vrm | Sakurada Fumiriya | Sakurada Fumiriya | - |
| collector.vrm | Base_Male | HairSample_Male | - |
| prince.vrm | Sakurada Fumiriya | Sakurada Fumiriya | - |

The earlier TRELLIS.2 / Animagine experiment (`rine.glb`) was removed and is not shipped.

## anims_combat.glb (던전 전투 동작)
- 원본: Quaternius **Universal Animation Library 2** (C:/ai/anim/ual2.glb), CC0 1.0 — https://quaternius.com/packs/universalanimationlibrary2.html
- 클립: Sword_Regular_A/B/C, Sword_Regular_Combo, Sword_Dash_RM, Sword_Block, Idle_Shield_Loop, Shield_OneShot, Melee_Hook, OverhandThrow, NinjaJump_Start/Land, Slide_Start, Hit_Knockback
- 메쉬 없이 클립만 추출 (tools/dungeon/build_dungeon_assets.mjs)

### 2026-12-05 update (outfit variety / size)
- Extra pieces (belts, scarves, hats, helmet, crown, headband, beards, mustaches, monocles) are procedural meshes authored for this project (`C:\ai\vrm\accessory.py`), no third-party assets. Dork is bald (hair removed).
- Face, eye and hair textures keep their original resolution (lossless); other textures JPEG q92 (1024, generic NPCs 512), normal maps 512. Unused morph targets and data removed. Same CC0 VRoid sources as above.
- Per-character in-game height lives in `index.json` `models.<name>.height` (overrides the caller's height in chars.js).
- Hairstyles: hair meshes mixed between the CC0 VRoid samples listed above; extra ponytails/twintails/side locks/ahoge are procedural locks authored for this project (`C:\ai\vrm\accessory.py`, textured with each model's own CC0 hair texture). BOOTH community hair presets were not used (most forbid redistribution).

## NPC 추가 (2026-12-05)
- `cust_baker`, `cust_merchant`, `cust_granny`, `cust_fisher`, `cust_miner`, `cust_elder`, `cust_girl`, `cust_boy`, `appr_boy2`
  — 같은 VRoid 공식 CC0 샘플(BF/Dd/G/BM/HM/SF/E)에 다른 샘플 머리 이식 + 재채색 + 절차 소품(베레모·안전모·수염·스카프). 라이선스는 위와 동일(CC0).
- 일반 손님은 역할(능력치)은 그대로 두고 절반 확률로 이 마을 사람 외형을 쓴다(world.js CUST_VARIANTS). 세 번째 도제는 appr_boy2.

## NPC fantasy outfits (2026-12-05, `npcwear_*` meshes baked into the NPC VRMs)
All CC BY 4.0. Refitted to each VRoid body, reskinned, recoloured and smoothed (modified). Baked by C:/ai/vrm/outfit_bake.py (config C:/ai/vrm/outfits.json).
- "Gambeson" by Leon Steiner — https://sketchfab.com/3d-models/gambeson-0fc44d2876ed449ca9473e78c83a8d39
- "Tunic - medieval - for animation" by Andy Woodhead (used as guard tabard; heraldry recoloured) — https://sketchfab.com/3d-models/tunic-medieval-for-animation-b3cf100c7fed4468a193e0133002cc03
- "Apron" by Alexander Kurmanin (badge painted out) — https://sketchfab.com/3d-models/apron-5b59f689e825446d8a8f4b77d47a6b18
- "Kazakh shapan" by karaman.arman (coat + shirt) — https://sketchfab.com/3d-models/kazakh-shapan-9dc71e54dbe14b87b4188a8a3826c95c
- "Leather Trench Coat Low Poly" by park — https://sketchfab.com/3d-models/leather-trench-coat-low-poly-c57d4ecfb52744bcb445725514ee76c1
- "Free Pirate Coat" by Filip (used as noble coat) — https://sketchfab.com/3d-models/free-pirate-coat-55fb79a97e014c80a8b4fc81c8883d8b

## 대장장이 작업복 리페인트 (2026-12-17)
- `rine.vrm`: 원피스(F00_002_Onepiece) 텍스처를 메이드풍 → 대장장이 작업복으로 다시 칠함 — 레이스 앞치마 → 가죽 작업 앞치마(스티치·리벳·공구 주머니·작은 망치/집게 그림), 남색 → 가죽 갈색 멜빵/짙은 작업 치마, 허리 흰 띠 → 가죽 벨트+황동 버클, 커프 → 가죽 손목 밴드, 살짝 그을음.
  몸 텍스처(F00_002_Body): 손 → 가죽 장갑색, 스타킹 → 짙은 갈색. 얼굴·머리·고글은 그대로.
- `appr_girl.vrm`: 같은 레이아웃의 원피스 텍스처를 캔버스 작업 앞치마 + 녹회색 치마로 다시 칠함.
- `appr_boy.vrm`, `appr_boy2.vrm` (2026-12-18): 튜닉(npcwear_tabard) 텍스처 앞판에 가죽 작업 앞치마(가슴받이·목끈·점선 스티치·주머니·허리끈+황동 버클)를 그림. 메시 삼각형의 3D 위치로 앞판 UV를 찾아 칠해서 몸에 붙어 함께 움직인다.
- 전부 이 프로젝트에서 Python/numpy로 직접 칠한 것(외부 에셋·AI 생성 이미지 없음). 원본 베이스는 위의 VRoid CC0 샘플 그대로라 라이선스 CC0 유지.

## 달빛 숲의 린 `rine_blade` (2026-12-25)
- 몸·코트·얼굴: VRoid 공식 샘플 AvatarSample_D (Darkness), 머리: AvatarSample_F — 둘 다 CC0. 비율·얼굴·머리 다발을 고치고 코트·부츠·장갑·옷깃을 직접 다시 칠했다 (C:/ai/vrm/customize.py, rk_extra.py).
- 장검과 어깨 갑옷: 이 프로젝트에서 코드로 만든 모델 (js3d/gear.js). 외부 에셋 없음.
