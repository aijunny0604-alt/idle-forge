/* =========================================================
   들판 재료 — 핵앤슬래시식 획득 (채집 클릭 없음)
   - 주 공급원: 들판 몬스터 드롭 (구역·종류·정예/두목별 표, 구역 레벨을 따라감)
   - 부술 수 있는 자원 덩이: 광맥 · 결정 · 약초 덤불 · 통나무 → 일반 공격/기술로 깨면 전리품이 터져 나온다
   - 깨진 덩이는 시간이 지나면 다시 생긴다 (S.town.nodes[id] = 다시 생기는 시각, 저장됨)
   - 시간대·날씨 보너스: 비 = 약초 2배 · 밤 = 달빛 꽃잎·자수정 · 아침 = 이슬 약초 +1 · 맑음 = 목재 +1
   - 얻은 것은 대장간 재료/창고와 같은 곳 (G.addGot → S.mats / S.gems / S.loot)
   ========================================================= */
import * as THREE from 'three';
import * as G from '../game.js';
import { LOOT, HUNTS } from '../game.js';
import { KIT, MATS } from './kit.js';

/* 새 들판 재료 (팔 수 있는 창고 재료로 등록) */
Object.assign(LOOT, {
  herb: LOOT.herb || { name: '약초', icon: '🌿', price: 10 },
  flower: LOOT.flower || { name: '들꽃 다발', icon: '🌼', price: 16 },
  moonpetal: LOOT.moonpetal || { name: '달빛 꽃잎', icon: '🌙', price: 140 },
  wood: LOOT.wood || { name: '목재', icon: '🪵', price: 8 },
  fish: LOOT.fish || { name: '물고기', icon: '🐟', price: 15 },
  goldfish: LOOT.goldfish || { name: '황금 잉어', icon: '🐠', price: 320 },
});

/* ---------- 저장 (마이그레이션) ----------
   v1(열린 들판 채집): nodes = {ore_3: 재생시각…}, stats{ore,herb,tree,fish,mob}, seen
   v2(핵앤슬래시 구역): nodes = {'meadow:log_2': 재생시각}, stats{kills,breaks}, at = 'town'|'forge', map */
export function townState() {
  const S = G.S;
  const t = S.town && typeof S.town === 'object' ? S.town : {};
  if (!t.v || t.v < 2) {
    const old = t.stats || {};
    t.nodes = {};   // 예전 노드 id 는 새 맵과 맞지 않으니 비운다 (모두 바로 다시 생김)
    t.stats = { kills: old.mob || 0, breaks: (old.ore || 0) + (old.herb || 0) + (old.tree || 0) };
    delete t.seen;
  }
  t.v = 2; t.nodes ||= {}; t.stats ||= {}; t.stats.kills ||= 0; t.stats.breaks ||= 0;
  if (t.at !== 'town') t.at = 'forge';
  return (S.town = t);
}

/* ---------- 시간·날씨 (실시간 기반, 저장 없이 모두 같게) ---------- */
const DAY_SEC = 1200;  // 하루 = 20분
const q = new URLSearchParams(location.search);
export function dayTime() { const o = q.get('tod'); return o != null ? +o % 1 : ((Date.now() / 1000 / DAY_SEC) + 0.3) % 1; }
export function phase(t = dayTime()) { return t < 0.2 || t >= 0.85 ? 'night' : t < 0.32 ? 'morning' : t < 0.68 ? 'day' : 'evening'; }
export function weather() {
  const o = q.get('weather'); if (o) return o;
  const k = Math.floor(Date.now() / 240000), h = Math.abs(Math.sin(k * 91.7) * 1e4) % 1;
  return h < 0.6 ? 'sunny' : h < 0.85 ? 'cloudy' : 'rain';
}
export const PHASE_KO = { night: '밤', morning: '아침', day: '낮', evening: '저녁' };
export const WEATHER_KO = { sunny: '맑음', cloudy: '흐림', rain: '비' };
export const PHASE_ICON = { night: '🌙', morning: '🌅', day: '☀️', evening: '🌇' };
export const WEATHER_ICON = { sunny: '☀️', cloudy: '☁️', rain: '🌧️' };
export function bonusText() {
  const p = phase(), w = weather(), out = [];
  if (w === 'rain') out.push('🌧️ 약초 2배');
  if (w === 'sunny') out.push('☀️ 목재 +1');
  if (p === 'night') out.push('🌙 달빛 꽃잎·자수정');
  if (p === 'morning') out.push('🌅 이슬 약초 +1');
  return out.join(' · ');
}

/* ---------- 구역 (레벨은 진행도를 따라 오른다) ---------- */
export const ZONES = {
  meadow: { id: 'meadow', name: '햇살 들판', sub: '속삭이는 숲', icon: '🌼', base: 0, hunt: ['sewer', 'forest'] },
  mine: { id: 'mine', name: '물소리 개울', sub: '바위골 광산', icon: '⛏️', base: 1, hunt: ['forest', 'mine'] },
};
export function zoneLevel(z) { const st = G.S.stage || 0; return 1 + z.base * 2 + st * 4; }
function zoneHunt(z) { const st = G.S.stage || 0; const id = z.hunt[Math.min(z.hunt.length - 1, st >= 1 ? 1 : 0)]; return HUNTS.find(h => h.id === id) || HUNTS[0]; }

/* ---------- 몬스터 표 (던전과 같은 모델·AI·전투, 더 쉬운 수치) ----------
   형식은 js/dungeon/index.js monsterDefs 와 같다 */
export function zoneDefs(z) {
  const h = zoneHunt(z);
  const F0 = h.foes[0], F1 = h.foes.find(f => !f.boss && f !== F0) || F0, FB = h.foes.find(f => f.boss) || h.foes[h.foes.length - 1];
  const meadow = z.id === 'meadow';
  const E = meadow ? 0.55 : 0.45;   // 들판 체력 (던전 대비)
  const EA = meadow ? 0.55 : 0.27;  // 들판 공격력 — 개울은 처음 와도 죽을 뻔하지 않게
  return {
    h,
    defs: {
      minion: { name: meadow ? '풀숲 퍼글린' : '광산 퍼글린', foe: F0, hp: F0.hp * 1.6 * E, atk: F0.atk * EA, spd: 2.5, r: 0.5, model: 'puglin', tint: meadow ? '#d8f0b8' : '#e8d4c0', weapons: [['Skeleton_Blade', 'handslot.r']],
        atkShape: { t: 'cone', r: 1.7, a: 1.7 }, range: 1.5, windup: 0.8, cd: 1.8, clips: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal'] },
      rogue: { name: meadow ? '숲 임프' : '개울 임프', foe: F0, hp: F0.hp * 1.3 * E, atk: F0.atk * 0.9 * EA, spd: 3.4, r: 0.42, model: 'imp', tint: meadow ? '#c8f0a8' : '#a8d8f0', weapons: [['Skeleton_Blade', 'handslot.r']],
        atkShape: { t: 'line', len: 3.2, w: 0.9 }, range: 2.8, windup: 0.65, cd: 2.4, lunge: 2.6, clips: ['1H_Melee_Attack_Stab'] },
      mage: { name: meadow ? '꽃가루 주술사' : '물안개 주술사', foe: F1, hp: F1.hp * 0.9 * E, atk: F1.atk * EA, spd: 2.2, r: 0.45, model: 'imp', tint: meadow ? '#ffc8e8' : '#c9a8ff', weapons: [['Skeleton_Staff', 'handslot.r']], ranged: true,
        atkShape: { t: 'circle', r: 1.8 }, range: 8, windup: 1.3, cd: 3.4, clips: ['Spellcast_Shoot', 'KK_Ranged_Magic_Shoot'] },
      warrior: { name: meadow ? '오크 나무꾼' : '오크 감독관', foe: F1, hp: F1.hp * 1.8 * E, atk: F1.atk * 1.2 * EA, spd: 2.0, r: 0.6, model: 'orc', weapons: [['Skeleton_Axe', 'handslot.r']], elite: true,
        atkShape: { t: 'circle', r: 2.1, off: 1.1 }, range: 2.0, windup: 1.1, cd: 2.8, clips: ['2H_Melee_Attack_Chop', '1H_Melee_Attack_Jump_Chop'], kbRes: 0.5 },
      boss: { name: meadow ? '숲의 우두머리' : '바위골 두목', foe: FB, hp: FB.hp * 4 * E, atk: FB.atk * 1.1 * EA, spd: 2.3, r: 1.0, model: 'orc', scale: 1.35, tint: meadow ? '#d8ffc8' : '#ffd8b8', weapons: [['Skeleton_Axe', 'handslot.r'], ['Skeleton_Shield_Large_A', 'handslot.l']], boss: true,
        atkShape: { t: 'cone', r: 3.2, a: 2.4 }, range: 2.8, windup: 1.0, cd: 1.6, clips: ['2H_Melee_Attack_Slice'], kbRes: 0.9 },
      ...DEPOSITS,
    },
  };
}
/** 몬스터 드롭: 사냥터 표 + 구역 재료 + 정예/두목 희귀 */
export function mobDrop(z, e) {
  const got = G.rollDrops(e.foe), R = Math.random, add = (k, n = 1) => { got[k] = (got[k] || 0) + n; };
  const lv = zoneLevel(z), mul = 1 + Math.floor(lv / 6);
  if (z.id === 'meadow') {
    if (R() < 0.55) add('hide', mul);
    if (R() < 0.45) add('herb', 1 + Math.floor(R() * 2));
    if (R() < 0.3) add('wood', 1 + Math.floor(R() * 2));
    if (R() < 0.12) add(R() < 0.5 ? 'wool' : 'linen');
  } else {
    if (R() < 0.6) add(R() < 0.6 ? 'iron' : 'scrap', mul + Math.floor(R() * 2));
    if (R() < 0.2) add('steel');
    if (R() < 0.25) add('hide');
  }
  if (e.elite) { add('gold', 20 * mul + Math.floor(R() * 30)); if (R() < 0.35) add(z.id === 'meadow' ? 'emerald' : 'sapphire'); if (R() < 0.3) add(z.id === 'meadow' ? 'silk' : 'silver'); }
  if (e.boss) { add('gold', 120 * mul); add(z.id === 'meadow' ? 'ruby' : 'sapphire'); if (R() < 0.5) add('amethyst'); add(z.id === 'meadow' ? 'fang' : 'steel', 2); }
  if (phase() === 'night' && R() < 0.06) add('amethyst');
  for (const k in got) if (!got[k]) delete got[k];
  return got;
}

/* ---------- 부술 수 있는 자원 덩이 ---------- */
const crystalGeo = new THREE.OctahedronGeometry(0.22, 0); crystalGeo.scale(0.7, 1.6, 0.7);
function kitMesh(name, s = 1) {
  const g = new THREE.Group(); const src = KIT.get(name); if (!src) return g;
  for (const { geo, mat } of src) { const m = new THREE.Mesh(geo, MATS.get(mat).clone()); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.scale.setScalar(s); return g;
}
function wrap(g) {   // 엔진(spawnEnemy)이 바라는 모양: { root, mats(emissive 번쩍임용) }
  const root = new THREE.Group(); root.add(g); const mats = [];
  g.traverse(o => { if (o.isMesh) { if (!o.material.emissive) o.material.emissive = new THREE.Color(0, 0, 0); mats.push(o.material); } });
  return { root, body: g, mats, mixer: null };
}
const crystalMat = (col, em) => new THREE.MeshToonMaterial({ color: col, emissive: em, emissiveIntensity: 0.0 });
function oreMesh(rich) {
  const g = kitMesh(rich ? 'Rock3' : 'Rock2', 0.95);
  const cm = crystalMat(rich ? '#ffd27a' : '#cfd6e0', '#000');
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(crystalGeo, cm); const a = i * 1.3; c.position.set(Math.cos(a) * 0.5, 0.45 + (i % 2) * 0.25, Math.sin(a) * 0.45); c.rotation.set(Math.cos(a) * 0.6, a, Math.sin(a) * 0.6); c.scale.setScalar(0.8); c.castShadow = true; g.add(c); }
  return g;
}
function crystalMesh() {
  const g = new THREE.Group(); const cm = new THREE.MeshToonMaterial({ color: '#c8a8ff', emissive: '#6a3ad0', emissiveIntensity: 0.6 });
  const base = kitMesh('Rock1', 0.55); g.add(base);
  for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(crystalGeo, cm); const a = i * 0.9; const r = i ? 0.35 : 0; c.position.set(Math.cos(a) * r, 0.5 + (i ? 0 : 0.35), Math.sin(a) * r); c.rotation.set(Math.cos(a) * 0.5 * (i ? 1 : 0), a, Math.sin(a) * 0.5 * (i ? 1 : 0)); c.scale.setScalar(i ? 1.3 : 2.2); c.castShadow = true; g.add(c); }
  return g;
}
function herbMesh() { const g = new THREE.Group(); g.add(kitMesh('Bush_Flowers', 0.6)); const f = kitMesh('Fern', 0.5); f.position.x = 0.4; g.add(f); const p = kitMesh('Plant7', 0.45); p.position.set(-0.35, 0, 0.2); g.add(p); return g; }
function logMesh() { const g = kitMesh('Lumber', 1.1); return g; }

const chip = (col, n = 6) => (e, fx) => { const p = e.pos.clone().setY(0.6); fx.spawnFx('dustPuff', p, n, { color: col, size: 0.7 }); fx.hit?.(p, col, 6); };
const burst = (col, glow) => (e, fx) => { const p = e.pos.clone().setY(0.5); fx.spawnFx('dustPuff', p, 14, { color: col, size: 1.6 }); fx.hitAt?.(e.pos, glow, 2.2, true); fx.spawnFx('twinkle', p, 12, { color: glow, radius: 0.8 }); };
export const DEPOSITS = {
  ore: { name: '철 광맥', r: 0.8, hp: 60, make: o => wrap(oreMesh(o.rich)), pickY: 0.5, barH: 1.5, kbRes: 1, onHit: chip('#b8b0a4'), onBreak: burst('#a49c90', '#ffe6a0'), respawn: 120 },
  crystal: { name: '마력 결정', r: 0.7, hp: 90, make: () => wrap(crystalMesh()), pickY: 0.7, barH: 1.9, kbRes: 1, onHit: chip('#c8a8ff', 4), onBreak: burst('#c8a8ff', '#e0c8ff'), respawn: 240 },
  herbs: { name: '약초 덤불', r: 0.7, hp: 25, make: () => wrap(herbMesh()), pickY: 0.4, barH: 1.2, kbRes: 1, onHit: chip('#7ad06a', 5), onBreak: burst('#7ad06a', '#d8ffb0'), respawn: 90 },
  log: { name: '쓰러진 통나무', r: 0.9, hp: 45, make: () => wrap(logMesh()), pickY: 0.4, barH: 1.2, kbRes: 1, onHit: chip('#a07850', 5), onBreak: burst('#8a6440', '#ffe0a0'), respawn: 150 },
};
const pickW = (tbl, r) => { let s = 0; for (const [, w] of tbl) s += w; let x = r * s; for (const [k, w] of tbl) { x -= w; if (x <= 0) return k; } return tbl[0][0]; };
/** 자원 덩이 드롭 (구역 레벨 · 시간대 · 날씨) */
export function depositDrop(z, kind, rich = false) {
  const p = phase(), w = weather(), R = Math.random, got = {}, lv = zoneLevel(z);
  const add = (k, n = 1) => { got[k] = (got[k] || 0) + n; };
  if (kind === 'ore') {
    const deep = (lv >= 8 ? 1 : 0) + (rich ? 1 : 0);
    const m = pickW([['scrap', 40 - deep * 18], ['iron', 38], ['steel', 12 + deep * 10], ['silver', 4 + deep * 6]], R());
    add(m, m === 'silver' ? 1 : m === 'steel' ? 1 + (R() < 0.4) : 2 + Math.floor(R() * 3));
    if (R() < 0.05 + deep * 0.05) add(R() < 0.5 ? 'ruby' : 'sapphire');
    if (p === 'night' && R() < 0.15) add('amethyst');
  } else if (kind === 'crystal') {
    add(pickW([['sapphire', 40], ['amethyst', 30], ['emerald', 20], ['ruby', 10]], R()));
    if (R() < 0.35) add('silver');
    if (p === 'night') add('amethyst');
  } else if (kind === 'herbs') {
    add('herb', (1 + Math.floor(R() * 3)) * (w === 'rain' ? 2 : 1) + (p === 'morning' ? 1 : 0));
    if (R() < 0.6) add('flower', 1 + (R() < 0.3));
    if (p === 'night' && R() < 0.4) add('moonpetal');
  } else if (kind === 'log') {
    add('wood', 2 + Math.floor(R() * 3) + (w === 'sunny' ? 1 : 0));
    if (R() < 0.12) add('linen');
  }
  return got;
}
/** 다시 생길 때까지 남은 시간 */
export function depositReady(id) { return Date.now() >= (townState().nodes[id] || 0); }
export function depositBroken(id, kind) { const st = townState(); st.nodes[id] = Date.now() + (DEPOSITS[kind]?.respawn || 120) * 1000; st.stats.breaks++; }
