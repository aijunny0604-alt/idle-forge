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

## Character meshes (`<name>.glb`)
Generated locally for this project with open models, no paid services:
1. Full-body A-pose reference: **Animagine XL 4.0** (cagliostrolab, CreativeML Open RAIL++-M) +
   **IP-Adapter Plus SDXL** (h94, Apache-2.0) conditioned on the game's own dialogue portraits;
   background cut with **rembg / isnet-anime** (MIT).
2. Image → textured mesh: **TRELLIS.2** (Microsoft, MIT).
3. Clean-up, decimation, humanoid armature + automatic skin weights: **Blender** 5.2 (GPL, tool only;
   output assets are not GPL). Script: C:\ai\rig\rig.py
