/* 던전 한 판: 방 5개 + 보스방. KayKit 던전 부품을 칸 격자에 깔고 재질별로 병합한다.
   - 칸 1개 = KayKit 4m 바닥 × KS(0.6) = 2.4m
   - 카메라 쪽(남쪽, +z)을 향한 벽은 낮은 난간으로 바꿔 시야를 가리지 않게 (디아블로식 컷어웨이)
   - 길찾기: 바닥·장애물 삼각형 → recast-navigation 내비메쉬 (js/dungeon/nav.js)
   - 충돌: 같은 칸 격자 + 장애물 원 (2D)
   - 테마(js/dungeon/themes.js): 사냥터마다 방 배치·바닥·벽·소품·물/용암 구덩이·조명이 다르다.
     테마가 없으면(알 수 없는 사냥터) 아래의 기본 '지하 묘지' 배치를 그대로 쓴다. */
import * as THREE from 'three';
import { bakeParts, partMesh, KS } from './assets.js';

export const T = 4 * KS;          // 칸 크기(m)

/* 방: x,z = 왼쪽 위 칸, w,h = 칸 수 (북쪽 = -z). 보스방은 항상 id 5, 철문 통로(gate)는 보스방 바로 남쪽 */
export const ROOMS = [
  { id: 0, name: '무너진 입구', x: 0, z: 0, w: 6, h: 6, floor: 'floor_tile_large', start: [2.5, 3.5] },
  { id: 1, name: '기둥의 회랑', x: -2, z: -9, w: 10, h: 6, floor: 'floor_tile_large', pillars: [[1, 1], [6, 1], [1, 4], [6, 4]] },
  { id: 2, name: '쇠창살 감옥', x: 11, z: -10, w: 7, h: 8, floor: 'floor_dirt_large', grate: [[3, 3], [3, 4]] },
  { id: 3, name: '해골 성당', x: 9, z: -19, w: 10, h: 6, floor: 'floor_tile_large', pillars: [[2, 1], [7, 1], [2, 4], [7, 4]] },
  { id: 4, name: '보물 창고', x: -1, z: -21, w: 6, h: 8, floor: 'floor_tile_large', treasure: true },
  { id: 5, name: '망자의 왕좌', x: -4, z: -34, w: 12, h: 10, floor: 'floor_tile_large', boss: true, pillars: [[1, 2], [10, 2], [1, 7], [10, 7]] },
];
/* 통로 (칸 사각형) */
const HALLS = [
  { x: 2, z: -3, w: 2, h: 3, to: [0, 1] },
  { x: 8, z: -7, w: 3, h: 2, to: [1, 2] },
  { x: 13, z: -13, w: 2, h: 3, to: [2, 3] },
  { x: 5, z: -17, w: 4, h: 2, to: [3, 4] },
  { x: 1, z: -24, w: 2, h: 3, to: [4, 5], gate: true },
];
/* 적 배치: [방, 칸x, 칸z(방 기준), 종류] */
export const SPAWNS = [
  [0, 3.5, 1, 'minion'], [0, 4.5, 2, 'minion'],
  [1, 2, 2, 'minion'], [1, 5, 3, 'minion'], [1, 7.5, 2, 'rogue'], [1, 3.5, 4.5, 'minion'], [1, 8, 4, 'warrior'],
  [2, 2, 2, 'minion'], [2, 5, 2, 'rogue'], [2, 2, 6, 'mage'], [2, 5, 6, 'warrior'], [2, 3.5, 5, 'minion'],
  [3, 3, 2.5, 'warrior'], [3, 6, 2.5, 'warrior'], [3, 4.5, 1, 'mage'], [3, 8.5, 3, 'rogue'], [3, 1, 3, 'rogue'], [3, 4.5, 4.5, 'minion'], [3, 6.5, 4.5, 'minion'],
  [4, 2, 2, 'mage'], [4, 4, 2, 'mage'], [4, 3, 4, 'warrior'], [4, 1.5, 5.5, 'minion'], [4, 4.5, 5.5, 'minion'], [4, 3, 6.5, 'rogue'],
  // 잡몹 떼 (몰아 패기)
  [0, 4.8, 1.2, 'minion'], [0, 1.2, 1.2, 'minion'], [0, 5, 4.5, 'minion'],
  [1, 4, 2, 'minion'], [1, 4.8, 2.6, 'minion'], [1, 6, 3.2, 'minion'], [1, 2.6, 3.6, 'minion'],
  [2, 2, 3.5, 'minion'], [2, 5, 3.5, 'minion'], [2, 1.5, 4.5, 'minion'], [2, 5.5, 4.5, 'minion'],
  [3, 3.5, 3.5, 'minion'], [3, 5.5, 3.5, 'minion'], [3, 8.5, 4.5, 'minion'], [3, 4.5, 3, 'minion'],
  [4, 2.5, 3, 'minion'], [4, 3.5, 3, 'minion'], [4, 2, 4.5, 'minion'], [4, 4, 4.5, 'minion'],
  [5, 6, 3, 'boss'],
];
export const CRYPT_LAYOUT = { ROOMS, HALLS, SPAWNS };

/* 테마 배치용 적 구성 (방 번호별) — 칸 위치는 걸을 수 있는 곳에서 고른다 */
const SPAWN_SETS = [
  ['minion', 'minion', 'minion', 'minion', 'minion'],
  ['minion', 'minion', 'rogue', 'minion', 'warrior', 'minion', 'minion', 'minion', 'minion'],
  ['minion', 'rogue', 'mage', 'warrior', 'minion', 'minion', 'minion', 'minion', 'minion'],
  ['warrior', 'warrior', 'mage', 'rogue', 'rogue', 'minion', 'minion', 'minion', 'minion', 'minion', 'minion'],
  ['mage', 'mage', 'warrior', 'minion', 'minion', 'rogue', 'minion', 'minion', 'minion', 'minion'],
];

/* 시드 난수 (같은 테마는 같은 모양) */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const key = (x, z) => x + ',' + z;
/**
 * @param scene
 * @param theme (선택) js/dungeon/themes.js 의 테마. 없으면 기본 지하 묘지
 */
export function buildLevel(scene, theme = null) {
  const TH = theme || {};
  const LAY = TH.layout || CRYPT_LAYOUT;
  const RMS = LAY.ROOMS, HLS = LAY.HALLS;
  const rand = TH.seed != null ? rng(TH.seed) : Math.random;
  const R = (a, b) => a + rand() * (b - a);

  const cells = new Map();       // key → { room, hall }
  const holes = new Set();       // 방 안의 구덩이(물·용암) 칸 — 걸을 수 없고 벽도 세우지 않는다
  for (const r of RMS) for (const [hx, hz, hw, hh] of r.holes || []) for (let i = 0; i < hw; i++) for (let j = 0; j < hh; j++) holes.add(key(r.x + hx + i, r.z + hz + j));
  for (const r of RMS) for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) { const k = key(r.x + i, r.z + j); if (!holes.has(k)) cells.set(k, { room: r.id }); }
  for (const h of HLS) for (let i = 0; i < h.w; i++) for (let j = 0; j < h.h; j++) { const k = key(h.x + i, h.z + j); if (!cells.has(k) && !holes.has(k)) cells.set(k, { room: -1, hall: h }); }
  const has = (x, z) => cells.has(key(x, z));
  const C = (cx) => (cx + 0.5) * T;  // 칸 중심 좌표

  const floor = [], walls = [], deco = [], obstacles = [], torches = [], glows = [], edges = [];
  // 바닥
  for (const [k, c] of cells) {
    const [x, z] = k.split(',').map(Number);
    const r = c.room >= 0 ? RMS[c.room] : null;
    let n;
    if (TH.floor) n = TH.floor(r, x, z, rand);
    else {
      n = r ? r.floor : 'floor_dirt_large';
      if (r && n === 'floor_tile_large' && rand() < 0.12) n = 'floor_tile_large_rocks';
      if (r && n === 'floor_dirt_large' && rand() < 0.2) n = 'floor_dirt_large_rocky';
    }
    if (r?.grate?.some(([gx, gz]) => r.x + gx === x && r.z + gz === z)) n = 'floor_tile_big_grate';
    if (/_small/.test(n)) {   // 작은 타일(키트 2m)은 칸 하나에 4장
      for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const n2 = TH.small ? TH.small(rand, r) : n; floor.push({ n: n2, x: C(x) + ox * T / 4, z: C(z) + oz * T / 4, ry: (rand() * 4 | 0) * Math.PI / 2 }); }
      continue;
    }
    floor.push({ n, x: C(x), z: C(z), ry: (rand() * 4 | 0) * Math.PI / 2 * (/rocks|rocky|weeds|broken|dirt/.test(n) ? 1 : 0) });
  }
  // 벽: 바닥 칸의 네 변 중 바깥과 닿는 변. 남쪽(+z) 벽은 낮은 난간. 구덩이와 닿는 변은 벽 없음
  const edgeV = new Map();      // 꼭짓점 → 붙은 벽 방향들
  const addV = (vx, vz, d, low) => { const k = key(vx, vz); const e = edgeV.get(k) || { h: 0, v: 0, low: true }; e[d]++; e.low = e.low && low; edgeV.set(k, e); };
  const wallSegs = [];           // 충돌·내비메쉬용 선분
  for (const [k, c] of cells) {
    const [x, z] = k.split(',').map(Number);
    const sides = [[0, -1, 'n'], [0, 1, 's'], [-1, 0, 'w'], [1, 0, 'e']];
    for (const [dx, dz, s] of sides) {
      if (has(x + dx, z + dz)) continue;
      const cx = C(x) + dx * T / 2, cz = C(z) + dz * T / 2;
      if (dx === 0) wallSegs.push([x * T, cz, (x + 1) * T, cz]); else wallSegs.push([cx, z * T, cx, (z + 1) * T]);
      if (holes.has(key(x + dx, z + dz))) { edges.push({ x, z, cx, cz, s, hole: true, room: c.room }); continue; }
      const ry = s === 'n' || s === 's' ? 0 : Math.PI / 2;
      const low = s === 's';
      let n;
      if (TH.wall) n = TH.wall(s, rand, c.room);
      else { const roll = rand(); n = low ? 'barrier_column' : roll < 0.08 ? 'wall_cracked' : roll < 0.14 ? 'wall_arched' : roll < 0.18 && s === 'n' ? 'wall_shelves' : 'wall'; }
      if (n) walls.push({ n, x: cx, z: cz, ry: n === 'wall_shelves' ? 0 : ry, low });
      edges.push({ x, z, cx, cz, s, n, room: c.room });
      const torchEvery = TH.torchEvery || 2;
      if (s === 'n' && n === 'wall' && (((x + z) % torchEvery) + torchEvery) % torchEvery === 0) torches.push(new THREE.Vector3(cx, 1.72, cz + 0.5));
      if (!TH.id && s === 'n' && n === 'wall' && rand() < 0.18) deco.push({ n: rand() < 0.5 ? 'banner_patternA_red' : 'banner_thin_red', x: cx, z: cz - 0.05, ry: 0 });
      if (!n) continue;
      if (dx === 0) { addV(x, z + (dz > 0 ? 1 : 0), 'h', low); addV(x + 1, z + (dz > 0 ? 1 : 0), 'h', low); }
      else { addV(x + (dx > 0 ? 1 : 0), z, 'v', low); addV(x + (dx > 0 ? 1 : 0), z + 1, 'v', low); }
    }
  }
  // 모서리 기둥(벽 이음매 가리기)
  for (const [k, e] of edgeV) {
    if (!(e.h && e.v) && e.h + e.v < 3) continue;
    const [vx, vz] = k.split(',').map(Number);
    const n = TH.corner ? TH.corner(e.low, rand) : e.low ? 'column' : 'pillar';
    if (n) deco.push({ n, x: vx * T, z: vz * T, s: e.low ? 1 : 0.8 });
  }
  // 방 장식·장애물
  const ob = (x, z, r) => obstacles.push({ x, z, r });
  for (const r of RMS) {
    const ox = r.x * T, oz = r.z * T;
    for (const [px, pz] of r.pillars || []) { deco.push({ n: TH.pillar ? TH.pillar(r) : r.boss ? 'pillar_decorated' : 'pillar', x: ox + (px + 0.5) * T, z: oz + (pz + 0.5) * T, s: 0.85 }); ob(ox + (px + 0.5) * T, oz + (pz + 0.5) * T, 0.75); }
    if (TH.id) continue;   // 테마는 자기 소품을 따로 깐다 (decorate)
    // 구석 소품
    const corners = [[0.35, 0.35], [r.w - 0.35, 0.35]];
    corners.forEach(([cx, cz], i) => {
      const n = ['barrel_small_stack', 'crates_stacked', 'barrel_large', 'box_large'][(r.id + i) % 4];
      deco.push({ n, x: ox + cx * T, z: oz + cz * T + 0.2, ry: R(0, 6.28), s: 0.9 }); ob(ox + cx * T, oz + cz * T + 0.2, 0.75);
    });
    if (r.id === 1 || r.id === 3) { deco.push({ n: 'table_medium_broken', x: ox + r.w * T * 0.5, z: oz + 0.9 * T, ry: 0.4 }); ob(ox + r.w * T * 0.5, oz + 0.9 * T, 0.8); }
    if (r.id === 2) { deco.push({ n: 'rubble_half', x: ox + (r.w - 0.6) * T, z: oz + (r.h - 1.5) * T, ry: Math.PI / 2, s: 0.6 }); ob(ox + (r.w - 0.4) * T, oz + (r.h - 1.5) * T, 1.0); deco.push({ n: 'bed_floor', x: ox + 0.6 * T, z: oz + 3.5 * T, ry: 0 }); }
    if (r.treasure) {
      deco.push({ n: 'coin_stack_large', x: ox + 0.5 * T, z: oz + 0.45 * T, ry: 0.3 }); deco.push({ n: 'coin_stack_medium', x: ox + (r.w - 0.5) * T, z: oz + 0.6 * T });
      deco.push({ n: 'trunk_large_A', x: ox + (r.w - 0.5) * T, z: oz + 1.4 * T, ry: -Math.PI / 2 }); ob(ox + (r.w - 0.5) * T, oz + 1.4 * T, 0.6);
    }
    if (r.boss) {
      deco.push({ n: 'banner_triple_red', x: ox + r.w * T / 2, z: oz + 0.05, ry: 0 });
      for (let i = 0; i < 6; i++) deco.push({ n: 'candle_triple', x: ox + (1.5 + i * 1.8) * T * 0.5 + 0.6, z: oz + 0.55, ry: R(0, 6) });
      deco.push({ n: 'sword_shield_broken', x: ox + 2.2 * T, z: oz + (r.h - 2.2) * T, ry: 0.6 });
    }
  }
  if (!TH.id) for (const [k, c] of cells) { if (rand() > 0.05 || c.room < 0) continue; const [x, z] = k.split(',').map(Number); deco.push({ n: 'rubble_half', x: C(x) + R(-0.5, 0.5), z: C(z) + R(-0.5, 0.5), ry: R(0, 6), s: 0.18 }); }

  const g = new THREE.Group(); g.name = 'dungeon';
  // 테마 소품·물·나무 등 (장애물·횃불·빛 위치도 여기서 보탠다)
  const ctx = { g, scene, cells, holes, has, edges, T, C, R: rand, range: R, rand, ROOMS: RMS, HALLS: HLS, deco, obstacles, ob, torches, glows, floor, walls };
  TH.decorate?.(ctx);

  const matOf = TH.matOf || null;
  g.add(bakeParts(floor, { cast: false, receive: true, matOf }));
  g.add(bakeParts(walls, { cast: true, receive: true, matOf }));
  g.add(bakeParts(deco, { cast: true, receive: true, matOf }));
  if (torches.length && TH.torchMesh !== false) g.add(bakeParts(torches.map(t => ({ n: 'torch_mounted', x: t.x, y: 1.3, z: t.z - 0.2 })), { matOf }));
  // 바깥(과 구덩이 아래)은 깊은 어둠 — 테마는 물·용암·숲 바닥
  const pit = TH.pit ? TH.pit(ctx) : new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: '#07050a' }));
  if (!TH.pit) { pit.rotation.x = -Math.PI / 2; pit.position.y = -0.3; }
  g.add(pit);
  scene.add(g);

  // 보스방 문(철창): 닫혀 있다가 다가가면 열린다
  const gh = HLS.find(h => h.gate);
  const gate = { x0: gh.x * T, x1: (gh.x + gh.w) * T, z: (gh.z + 0.5) * T, open: false, mesh: new THREE.Group() };
  for (let i = 0; i < gh.w; i++) { const p = partMesh('wall_gated', 1, matOf); p.position.set((gh.x + i + 0.5) * T, 0, gate.z); gate.mesh.add(p); }
  g.add(gate.mesh);

  // 내비메쉬 입력: 칸마다 바닥 사각형(2삼각형) + 장애물 기둥(높은 상자)
  const pos = [], idx = [];
  const quad = (x0, z0, x1, z1, y = 0) => { const b = pos.length / 3; pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); };
  for (const [k] of cells) { const [x, z] = k.split(',').map(Number); quad(x * T, z * T, (x + 1) * T, (z + 1) * T); }
  for (const o of obstacles) { // 장애물: 높이 2m 상자 윗면(걸을 수 없음 → recast가 구멍을 낸다)
    const b = pos.length / 3, r = o.r, y = 2;
    const v = [[-r, 0, -r], [r, 0, -r], [r, 0, r], [-r, 0, r], [-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]];
    for (const [a, c, d] of v) pos.push(o.x + a, c, o.z + d);
    idx.push(b + 4, b + 6, b + 5, b + 4, b + 7, b + 6, b, b + 1, b + 5, b, b + 5, b + 4, b + 1, b + 2, b + 6, b + 1, b + 6, b + 5, b + 2, b + 3, b + 7, b + 2, b + 7, b + 6, b + 3, b, b + 4, b + 3, b + 4, b + 7);
  }

  const roomAt = (x, z) => { const c = cells.get(key(Math.floor(x / T), Math.floor(z / T))); return c ? c.room : -2; };
  const walkable = (x, z, r = 0.3) => {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!cells.has(key(Math.floor((x + dx) / T), Math.floor((z + dz) / T)))) return false;
    for (const o of obstacles) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2) return false;
    if (!gate.open && x > gate.x0 && x < gate.x1 && Math.abs(z - gate.z) < 0.5 + r) return false;
    return true;
  };
  const R0 = RMS[0];
  const start = new THREE.Vector3((R0.x + R0.start[0]) * T, 0, (R0.z + R0.start[1]) * T);
  let spawns;
  if (LAY.SPAWNS) spawns = LAY.SPAWNS.map(([ri, cx, cz, kind]) => ({ room: ri, kind, pos: new THREE.Vector3((RMS[ri].x + cx) * T, 0, (RMS[ri].z + cz) * T) }));
  else {
    // 걸을 수 있는 칸에서 고르게 (서로 1.3m 이상, 입구에선 시작점과 4m 이상)
    spawns = [];
    for (const r of RMS) {
      if (r.boss) { const bp = r.bossAt || [r.w / 2, r.h / 2 - 1]; spawns.push({ room: r.id, kind: 'boss', pos: new THREE.Vector3((r.x + bp[0]) * T, 0, (r.z + bp[1]) * T) }); continue; }
      for (const kind of SPAWN_SETS[r.id] || SPAWN_SETS[1]) {
        for (let tries = 0; tries < 200; tries++) {
          const x = (r.x + R(0.5, r.w - 0.5)) * T, z = (r.z + R(0.5, r.h - 0.5)) * T;
          if (roomAt(x, z) !== r.id || !walkable(x, z, 0.75)) continue;
          if (spawns.some(s => (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2 < 1.7)) continue;
          if (r.id === 0 && (start.x - x) ** 2 + (start.z - z) ** 2 < 16) continue;
          spawns.push({ room: r.id, kind, pos: new THREE.Vector3(x, 0, z) }); break;
        }
      }
    }
  }
  const roomRect = r => ({ x0: r.x * T, z0: r.z * T, x1: (r.x + r.w) * T, z1: (r.z + r.h) * T });
  const level = { group: g, cells, torches, glows, obstacles, wallSegs, navInput: { positions: new Float32Array(pos), indices: new Uint32Array(idx) }, roomAt, walkable, start, spawns, gate, roomRect, ROOMS: RMS, theme: TH.id || 'crypt' };
  level.tick = ctx.tick || null;
  level.flame = TH.flame || null;
  level.dispose = () => { ctx.dispose?.(); };
  return level;
}
