# assets/town — credits & licenses

All third-party assets below are **CC0 1.0 (public domain)**. Credit is given voluntarily.
Downloads were treated as data only (no pack scripts run). Build: `tools/town/build_town_kit.py` (Blender, headless) → `gltf-transform meshopt`.

## 3D — `town_kit.glb` (baked kit: houses, roofs, props, trees, plants, rocks, vista)
| Pack | Author | License | Source |
|---|---|---|---|
| Medieval Village MegaKit (Standard) | Quaternius | CC0 | https://opengameart.org/sites/default/files/medieval_village_megakitstandard.zip |
| Stylized Nature MegaKit (Standard) | Quaternius | CC0 | https://opengameart.org/sites/default/files/stylized_nature_megakitstandard.zip |
| Fantasy Props MegaKit (Standard) | Quaternius | CC0 | https://opengameart.org/sites/default/files/fantasy_props_megakitstandard.zip |
| Medieval Hexagon Pack 1.0 (mountains, hills, clouds, far buildings, well, tent, flags) | KayKit / Kay Lousberg | CC0 | https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0 |

Changes: pieces joined, origins set, foliage decimated, PBR maps stripped (toon look), textures downscaled to WEBP.

## 3D — field monsters
Field monsters reuse the dungeon models (js/dungeon/assets.js: puglin, imp, orc), already credited there. No extra monster files ship in assets/town.

## Audio — `audio/` (trimmed, loop-crossfaded, loudness-normalised; .ogg + .m4a)
| File | Freesound | Author | License |
|---|---|---|---|
| amb_meadow | https://freesound.org/people/richwise/sounds/815552/ "Summer meadow - Houghton Lodge" | richwise | CC0 |
| amb_stream | https://freesound.org/people/soundandmelodies/sounds/643519/ "AMB-Stream, Ghelung, Mustang, Nepal" | soundandmelodies | CC0 |

## Code / technique (original, no third-party code)
- Terrain, river/lake water, sky dome, wind-grass shader: written for this project (instanced blade clumps, technique widely documented).
- Town BGM: reuses the game's existing `shop` track (`js/audio.js`, scene `town`).
- No Juggernaut XL / Hunyuan3D / generated textures used.
