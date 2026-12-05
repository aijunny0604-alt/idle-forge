# js/equip — 장비 비주얼 · 망치 · 옷장 (Equipment visuals, forge hammers, wardrobe)

Shared by the forge (`js/world.js`), the town (`js/town/`) and the dungeon (`js/dungeon/`).
Everything here is plain ES modules; no build step. Assets: `assets/equip/equip_kit.glb` (CC0, see `assets/equip/CREDITS.md`).

| file | what |
|---|---|
| `data.js` | pure data: `HAMMERS`, `OUTFITS`, `HATS`, `DYES`, `CLOTH` (tailoring materials), `TAILOR` (recipes), `EQUIP_DROPS` (boss drop tables), `OUTFIT_SHOP`, `QUEST_REWARDS`. No imports — `game.js` may import it. |
| `state.js` | save-state helpers + the change event: `equipItem`, `equipHammer`, `wearOutfit`, `wearHat`, `setDye`, `grantOutfit`, `grantHammer`, `rollBossDrops`, `tailor`, `buyOutfit`, `hammerBonus` |
| `visual.js` | 3D: `equipReady`, `buildItemMesh`, `attachEquip`, `detachEquip`, `equipPerson`, `itemFxColors`, `findBone`, `slotOf` |
| `outfit.js` | 3D: `setOutfit(person, outfitId, {hat, dye})` + the VRM/GLB authoring convention (below) |
| `wardrobe.js` | 옷장 UI tab (모험 panel → 👗 옷장) with a live 3D preview |

---

## 1. Change event (live updates)

```js
import * as G from '../game.js';
G.on('equipChanged', e => { /* e.slot: 'w' | 'a' | 'hammer' | 'outfit' | 'hat' | 'dye' ; e.id */ });
```
Fired by every setter in `state.js` (and by the 모험 panel "최고 장비 자동" button). Re-run `equipPerson(person, {mode})` on it.

## 2. Visual API (`js/equip/visual.js`)

```js
import { equipReady, attachEquip, detachEquip, equipPerson, itemFxColors, buildItemMesh } from '../equip/visual.js';
await equipReady;                          // kit GLB loaded (resolves even if loading failed → procedural fallback)
```

### `equipPerson(person, { mode = 'forge' | 'town' | 'dungeon', drawn })` → `{ mainHand, offHand, head, back, body }`
One call that dresses a person from the save: weapon `S.equip.w`, armor `S.equip.a`, hammer `S.wardrobe.ham`, outfit/hat/dye.
- `forge`  : hammer in right hand, weapon + shield sheathed on the back.
- `town`   : weapon sheathed on the back (`drawn:true` → in hand), hammer hidden.
- `dungeon`: weapon in right hand (none → the equipped forge hammer), shield in left hand, hammer hidden.
Each value is a handle (see below) or null. Safe to call repeatedly (it replaces what was attached before).

### `attachEquip(person, slot, item, opts?)` → handle | null
- `slot`: `'mainHand' | 'offHand' | 'head' | 'back' | 'body'` (aliases: `'shield'` = offHand, `'hand'` = mainHand).
- `item`:
  - a game item from `S.inv` (`{ bp, metal, gem, g, en }`), e.g. `G.equipOf().w`
  - a hammer: `{ ham: 'mithril' }` (ids in `HAMMERS`)
  - a bare descriptor works too: `{ bp: 'great', metal: 'star', gem: 'ruby', g: 4 }`
  - `null` → same as `detachEquip`.
- Returns `{ slot, holder, mesh, tip, len, fx }`:
  - `tip` is an `Object3D` at the blade tip / hammer head — read `tip.getWorldPosition(v)` for swing trails.
  - `len` = world length of the weapon in metres (the dungeon's old `wLen` table).
  - `fx` = `itemFxColors(item)`.
- Works on every person shape:
  1. procedural `buildPerson` → `P.arms[0|1].hand`, `P.head`, `P.hips`
  2. GLB `buildCharPerson` → `P.arms[].hand` attach points, `head` / `chest` bones found by name
  3. VRM person (`person.vrm`, three-vrm) → `humanoid.getNormalizedBoneNode('rightHand' | 'leftHand' | 'head' | 'chest')`
  4. anything else (e.g. KayKit `handslot.r`) → bone-name search, grip frame derived from the elbow→hand direction
- Grip offsets per weapon type are built in (dagger/sword/rapier one-hand, great sword lower grip, spear/axe shaft grip, shield on the forearm, hammers by the handle end).

### `detachEquip(person, slot)`

### `itemFxColors(item)` → `{ trail, core, spark, glow, gem, grade, elem, intensity }`
CSS hex strings for swing trails / hit sparks / auras, derived from metal (blade colour, star/abyss glow), gem (element colour) and grade.
`elem` is `'fire' | 'frost' | 'poison' | 'shock' | 'holy' | null`. `intensity` 0..1 grows with grade + enhance.

### `buildItemMesh(item)` → `THREE.Group`
Canonical item space: grip at origin, blade/head along +Y. `userData = { len, tip, kind, size }`. Cached per (model, metal, gem, grade) and cloned.
Auras: grade ≥ 2 or a gem adds a soft glow sprite + a three.quarks particle loop (via `js/fx.js`) that follows the mesh; it stops when the mesh is detached.

## 3. Outfit API (`js/equip/outfit.js`)

```js
import { setOutfit } from '../equip/outfit.js';
setOutfit(person, 'yukata', { hat: 'flower', dye: 'sakura' });   // or setOutfit(person) → read S.wardrobe
```

## 4. Save state (in `S.wardrobe`, migrated automatically for old saves)

```js
S.wardrobe = { own: { apron: 1, ... }, outfit: 'apron', hats: { ... }, hat: null, dyes: { ... }, dye: null,
               hams: { rusty: 1, ... }, ham: 'rusty', seen: { ... } }
```
`S.equip = { w, a }` (item ids) is unchanged; set it through `equipItem('w' | 'a', id)` so the event fires.

## 5. Boss drop hook (dungeon / hunts)

```js
import { rollBossDrops } from '../equip/state.js';
const got = rollBossDrops(huntId, { boss: true, luck: L.luck });   // grants into the save, returns what dropped
// got = [{ type: 'outfit' | 'hammer' | 'hat' | 'cloth', id, n, name, icon, isNew }]
```
Data shape (`EQUIP_DROPS` in `data.js`), keyed by hunt id (`sewer`, `forest`, `mine`, `swamp`, `frost`, `abyss`):
```js
EQUIP_DROPS.forest = [
  { type: 'outfit', id: 'ranger', p: 0.18, boss: true },     // boss-only
  { type: 'hammer', id: 'iron',   p: 0.12, boss: true },
  { type: 'cloth',  id: 'linen',  p: 0.6,  n: [1, 3] },      // any kill / run
];
```
Already-owned outfits/hammers/hats are re-rolled into cloth so a drop is never wasted.

---

## 6. Authoring outfits for the VRM / GLB characters (for the character agent)

`setOutfit(person, id)` looks for real outfit geometry first, then falls back to recolour + accessories.

**A. Parts inside the character file (preferred).** Name every outfit-specific mesh (or mesh primitive group node)
```
outfit_<outfitId>_<part>       e.g. outfit_apron_dress, outfit_apron_apron, outfit_yukata_robe, outfit_yukata_obi
```
- All `outfit_*` meshes are hidden except those whose `<outfitId>` matches. Meshes without the prefix (body, face, hair) are always shown.
- Shared base layers can be named `outfit_base_<part>`; they are shown unless the outfit's data says `hideBase: true`.
- Hair accessories / hats: `hat_<hatId>_<part>` — same rule, driven by the `hat` choice.
- Body-skin culling under tight clothes: name skin regions `skin_<region>` (`skin_arms`, `skin_legs`, `skin_torso`); an outfit may list `hideSkin: ['legs']` in `data.js`.
- Keep the VRM humanoid bones; outfit meshes must be skinned to the same skeleton (single file, one armature).

**B. Separate part files.** `assets/chars/outfits/<char>_<outfitId>.glb` (or `.vrm`): a skinned mesh bound to a skeleton whose bone names match the base model. `setOutfit` loads it, rebinds every SkinnedMesh to the base skeleton by bone name and hides base `outfit_*` meshes. Register it in `assets/chars/index.json` → `models.<char>.outfits: ["yukata", ...]` (optional; without it, the file is probed once and cached).

**C. Texture swap.** A material named `outfit_mat` (or `<anything>_outfit`) gets its `map` swapped to `assets/chars/outfits/<char>_<outfitId>.webp` if that file exists (same UV layout as the base texture).

**D. Dye.** Materials whose name contains `dye` (e.g. `cloth_dye`, `ribbon_dye`) are multiplied by the dye colour. Keep those textures light/neutral so the tint reads.

Fallback (what you see until A–D exist): the outfit's `palette` recolours the procedural person's top/bottom/apron, or tints the GLB/VRM cloth materials (materials whose name or texture name looks like cloth: `cloth|outfit|dress|shirt|skirt|coat|apron|top|bottom`), plus CC0 accessory meshes (hats, capes, ribbons) from the equip kit attached to the head/back bones.

## 7. Notes for other agents
- **Dungeon**: replace the hand-built `buildItem` + holder in `runDungeon` with
  `const H = equipPerson(person, { mode: 'dungeon' }); const wTip = H.mainHand?.tip; const fxc = itemFxColors(L.w);`
  and call `rollBossDrops(h.id, { boss: true })` on boss kill. Subscribe to `equipChanged` only if gear can change mid-run.
- **Town**: `equipPerson(player, { mode: 'town' })` after building the player, again on `equipChanged`.
- **Forge**: `js/world.js` already swaps `W.hammer` through `equipPerson(W.smith, { mode: 'forge' })`.
- Don't mutate meshes returned by `buildItemMesh` materials — they are shared from the cache (clone first).

## 7. 장비 아트 (forgeart.js) — 오리지널 절차 모델
- 무기 6종(dagger/sword/great/rapier/axe/spear)·망치 9종은 `forgeart.js` 가 레이어로 조립: 칼날(다이아몬드 단면·풀러) · 가드 · 가죽 감은 손잡이 · 폼멜 · 장식판 · 보석 소켓(브릴리언트 컷+발톱).
- 단계 `ornOf(item)` 0~5 = 금속 등급·품질 등급 합성 → 조잡(녹·이 빠짐) → 평범 → 정련 → 화려(금테·세공) → 영웅(이중 날개) → 전설(가시·반짝임 스윕).
- 강화 `en` 이 오를수록 풀러의 룬이 빛난다(emissiveMap). 별철=무지개빛 림, 심연=맥동.
- UI 아이콘도 같은 모델로 렌더(`iconModel`, world.js itemIcon). 방패·투구·갑옷·왕관은 CC0 키트 + 같은 금속 재질.

## 7b. Sketchfab 고정밀 무기 (sfart.js) — 1순위
- `buildItemMesh` 는 dagger·sword·great·axe·spear·shield 에 `assets/equip/sf/<bp>.glb` (CC BY 4.0, CREDITS.md) 를 먼저 쓰고, 없거나 로딩 실패면 forgeart.js(rapier·망치는 항상 forgeart).
- 슬롯 `sf_metal`/`sf_trim`/`sf_grip` 재질은 `paletteOf(item)` 등급 재질로 교체 → 금속색·림·무지개빛·반짝임, orn≥3 금테, `sf_rune` 띠는 강화 `en` 으로 발광, `gem_socket` 에 forgeart `gemSocket`.
- `equipReady` 는 키트 + sf 둘 다 기다린다. 새 모델: `C:i\sketchfab	ooll_adapt.py` → `compress.mjs`.

## 8. 장비 세트 (sets.js)
- `G.setBonuses(eq?)` → `{ mods:{win,q,luck,price,atk,def,hp,crit,critDmg,spell,blockC,aspd}, flags:{chain2,burst3,perfect2,stun3,reflect}, sets }`
- 던전: `buildLoadout` 끝에서 `applySetBonus(L)` → `L.setFlags`, `L.burst3={every,elem,pow}`, `L.spell.chain=2`, `L.stunEvery`, `L.reflect`, `L.sets`. **던전 전투 코드가 이 필드를 읽어 실제 발동해야 함.**
- 이벤트 `setComplete {set, first}` (연출: wardrobe.js). 저장: `S.wardrobe.{accs,acc,setBp,setDone,titles,title}`.
- 세트 조각 무기·방어구 = 인벤토리 아이템 `it.set`.
- VRM 갑옷: 판 메쉬 부착은 생략. `outfit_armor_<set>_*` 저작 메쉬를 넣으면 토글 규약으로 표시 가능.
