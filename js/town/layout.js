/* =========================================================
   마을·들판 배치 — 키트 부품(CC0)을 모듈 격자로 조립
   집 = Quaternius Medieval Village 모듈 벽(2m)·모서리 기둥·둥근기와 지붕·박공
   ========================================================= */
import * as THREE from 'three';
import { bake, inst, partMatrix, KIT } from './kit.js';
import { height, roadMask, waterMask, riverX, LAKE, PLAZA_R, slope, WATER_Y } from './terrain.js';

const PI = Math.PI;
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- 건물 정의 ---------- */
// x,z = 중심, ry = 회전(문이 +z 로컬 → 회전), w·d = 모듈(2m) 수, fl = 층, style
export const HOUSES = [
  { id: 'forge', name: '리네의 대장간', x: 0, z: -31, ry: 0, w: 3, d: 3, fl: 1, style: 'brick', chimney: true, door: 'forge' },
  { id: 'store', name: '잡화점', x: -20, z: -12, ry: PI / 2, w: 3, d: 3, fl: 2, style: 'plaster', door: 'store' },
  { id: 'inn', name: '여관 「졸린 곰」', x: 20, z: -13, ry: -PI / 2, w: 4, d: 4, fl: 2, style: 'plaster', chimney: true, door: 'inn' },
  { id: 'h1', x: -17, z: 18, ry: PI * 0.85, w: 2, d: 2, fl: 2, style: 'plaster' },
  { id: 'h2', x: 18, z: 17, ry: -PI * 0.8, w: 3, d: 2, fl: 1, style: 'brick', chimney: true },
  { id: 'h3', x: -14, z: -33, ry: PI * 0.15, w: 2, d: 3, fl: 2, style: 'plaster' },
  { id: 'h4', x: 15, z: -33, ry: -PI * 0.15, w: 2, d: 2, fl: 1, style: 'plaster', chimney: true },
  { id: 'h5', x: 32, z: 14, ry: -PI / 2, w: 2, d: 2, fl: 2, style: 'brick' },
  { id: 'h6', x: 33, z: -20, ry: -PI / 2, w: 2, d: 3, fl: 1, style: 'plaster' },
  { id: 'h7', x: -70, z: -14, ry: 0.3, w: 2, d: 2, fl: 1, style: 'plaster', chimney: true },   // 개울가 오두막
  { id: 'h8', x: 118, z: 30, ry: -2.4, w: 2, d: 2, fl: 1, style: 'brick', chimney: true },       // 숲속 나무꾼 집
];
const ROOF = { '2x2': 'Roof_4x4', '3x3': 'Roof_6x6', '3x4': 'Roof_6x8', '4x4': 'Roof_8x8', '2x3': 'Roof_6x8', '3x2': 'Roof_6x6', '4x5': 'Roof_8x10' };
const GABLE = { 2: 'Gable_4', 3: 'Gable_6', 4: 'Gable_8' };
const FLOOR_H = 3.0;

/** 집 하나 → 월드 부품 목록 (+ 충돌 상자, 문 위치) */
export function housePartsOf(H) {
  const parts = [], Wm = H.w * 2, Dm = H.d * 2;
  const brick = H.style === 'brick';
  const wall = brick ? 'W_Brick' : 'W_Plaster', win = brick ? 'W_BrickWin' : 'W_PlasterWin', door = brick ? 'W_BrickDoor' : 'W_PlasterDoor';
  const loc = [];
  const P = (n, x, y, z, ry = 0, s) => loc.push({ n, p: [x, y, z], r: ry, s });
  for (let f = 0; f < H.fl; f++) {
    const y = f * FLOOR_H, up = f > 0;
    const wallT = up ? (brick ? 'W_Brick' : 'W_PlasterGrid') : wall;
    for (let i = 0; i < H.w; i++) {
      const x = -Wm / 2 + 1 + i * 2, mid = i === Math.floor(H.w / 2);
      P(!up && mid ? door : (i % 2 === 1 || up) ? win : wallT, x, y, Dm / 2, 0);   // 앞(+z)
      P(i === 0 && !up ? wallT : win, x, y, -Dm / 2, PI);                          // 뒤
      if (!up && mid) P('Door', x - 0.53, y, Dm / 2 - 0.06, 0);
    }
    for (let j = 0; j < H.d; j++) {
      const z = -Dm / 2 + 1 + j * 2;
      P(j % 2 === 0 ? win : wallT, -Wm / 2, y, z, -PI / 2);
      P(j % 2 === 1 ? win : wallT, Wm / 2, y, z, PI / 2);
    }
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(brick ? 'Corner_Brick' : 'Corner_Wood', cx * Wm / 2, y, cz * Dm / 2, 0);
  }
  const top = H.fl * FLOOR_H;
  const rk = ROOF[`${H.w}x${H.d}`] || 'Roof_6x6';
  P(rk, 0, top, 0, 0);
  if (GABLE[H.w]) { P(GABLE[H.w], 0, top, Dm / 2, 0); P(GABLE[H.w], 0, top, -Dm / 2, PI); }
  if (H.chimney) P(brick ? 'Chimney' : 'Chimney2', Wm / 2 - 1, top - 1.2, -Dm / 4, 0);
  if (H.fl > 1) P('Balcony', 0, FLOOR_H, Dm / 2 + 0.05, 0);
  if (!brick) { P('Vine4', -Wm / 2 + 0.6, 0, Dm / 2 + 0.12, 0); }
  // 로컬 → 월드
  const M = new THREE.Matrix4().makeRotationY(H.ry).setPosition(H.x, (H.y ?? height(H.x, H.z)) - 0.05, H.z), m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
  for (const pt of loc) {
    m.multiplyMatrices(M, partMatrix(pt)); m.decompose(pos, q, sc); e.setFromQuaternion(q, 'YXZ');
    parts.push({ n: pt.n, p: [pos.x, pos.y, pos.z], r: [e.x, e.y, e.z], s: [sc.x, sc.y, sc.z] });
  }
  const fwd = new THREE.Vector3(Math.sin(H.ry), 0, Math.cos(H.ry));
  const doorPos = new THREE.Vector3(H.x, 0, H.z).addScaledVector(fwd, Dm / 2 + 1.1);
  const smoke = H.chimney ? new THREE.Vector3(Wm / 2 - 1, top + 2.2, -Dm / 4).applyMatrix4(M) : null;
  return { parts, box: { x: H.x, z: H.z, hw: Wm / 2 + 0.25, hd: Dm / 2 + 0.3, ry: H.ry, h: top + 3 }, doorPos, fwd, smoke };
}

/* ---------- 충돌 ---------- */
export const COL = { boxes: [], circles: [] };
export function blocked(x, z, r = 0.35) {
  for (const b of COL.boxes) {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(-b.ry), s = Math.sin(-b.ry);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < b.hw + r && Math.abs(lz) < b.hd + r) return true;
  }
  for (const c of COL.circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return true;
  return false;
}
/** 카메라 충돌: 대상→카메라 선분이 집 상자와 만나는 가장 가까운 거리 */
const _ray = new THREE.Ray(), _box = new THREE.Box3(), _inv = new THREE.Matrix4(), _hit = new THREE.Vector3();
export function camHit(from, to) {
  let best = to.distanceTo(from); const dir = to.clone().sub(from).normalize(), len = best;
  for (const b of COL.boxes) {
    _inv.makeRotationY(b.ry).setPosition(b.x, 0, b.z).invert();
    _ray.origin.copy(from).applyMatrix4(_inv); _ray.direction.copy(dir).transformDirection(_inv);
    _box.min.set(-b.hw, -5, -b.hd); _box.max.set(b.hw, b.h, b.hd);
    if (_ray.intersectBox(_box, _hit)) { const d = _hit.distanceTo(_ray.origin); if (d < best) best = d; }
  }
  return Math.min(best, len);
}

/* ---------- 다리 ---------- */
export const BRIDGE = { x: riverX(0), z: 0, hw: 8.5, hd: 2.1, y: 0.22 };
export function onBridge(x, z) { return Math.abs(x - BRIDGE.x) < BRIDGE.hw && Math.abs(z - BRIDGE.z) < BRIDGE.hd; }
export function groundY(x, z) { return onBridge(x, z) ? Math.max(height(x, z), BRIDGE.y + 0.1 * (1 - Math.abs(x - BRIDGE.x) / BRIDGE.hw) * 0) : height(x, z); }

/* ---------- 지역(이름 배너·미니맵) ---------- */
export const AREAS = [
  { id: 'plaza', name: '해바라기 광장', sub: '마을 한가운데', test: (x, z) => Math.hypot(x, z) < 16 },
  { id: 'forge', name: '리네의 대장간 앞', sub: '망치 소리가 들리는 골목', test: (x, z) => z < -22 && Math.abs(x) < 10 },
  { id: 'river', name: '버드나무 개울가', sub: '물소리 쉼터', test: (x, z) => Math.abs(x - riverX(z)) < 12 && x > -44 },
  { id: 'town', name: '망치골 마을', sub: '따뜻한 지붕들', test: (x, z) => Math.abs(x) < 44 },
  { id: 'meadow', name: '햇살 들판', sub: '채집 · 약초와 들꽃', test: (x, z) => x >= 44 && x < 96 },
  { id: 'forest', name: '속삭이는 숲', sub: '채집 · 나무와 버섯', test: (x, z) => x >= 96 },
  { id: 'mine', name: '바위골 광산', sub: '채광 · 광석과 보석', test: (x, z) => x < -108 && z < -8 },
  { id: 'lake', name: '거울 호수', sub: '낚시 · 물고기', test: (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 14 },
  { id: 'riverside', name: '개울가 들녘', sub: '채집 · 낚시', test: (x, z) => x <= -44 },
];
export const areaAt = (x, z) => AREAS.find(a => a.test(x, z)) || AREAS[3];

/* ---------- 빌드 ---------- */
export function buildLayout(scene, tier) {
  COL.boxes.length = 0; COL.circles.length = 0;
  const statics = [], interact = [], smoke = [], lamps = [];
  const R = rng(20261205);
  const S = (n, x, z, ry = 0, s = 1, dy = 0) => { statics.push({ n, p: [x, height(x, z) + dy, z], r: ry, s }); return { x, z }; };
  const circle = (x, z, r) => COL.circles.push({ x, z, r });

  // 집
  const doors = {};
  for (const H of HOUSES) {
    const h = housePartsOf(H); statics.push(...h.parts); COL.boxes.push(h.box);
    if (h.smoke) smoke.push(h.smoke);
    if (H.door) doors[H.door] = { pos: h.doorPos, fwd: h.fwd, H };
  }
  // 광장: 돌바닥 원판 + 경계석 + 큰 나무 + 벤치 + 노점
  for (let x = -PLAZA_R; x <= PLAZA_R; x += 2) for (let z = -PLAZA_R; z <= PLAZA_R; z += 2) if (Math.hypot(x, z) < PLAZA_R - 0.5) statics.push({ n: 'Floor_Cobble', p: [x, 0.02, z], r: 0 });
  for (let z = -29; z < -PLAZA_R; z += 2) statics.push({ n: 'Floor_Brick', p: [0, 0.02, z], r: 0 }, { n: 'Floor_Brick', p: [-2, 0.02, z], r: 0 }, { n: 'Floor_Brick', p: [2, 0.02, z], r: 0 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; statics.push({ n: 'Border', p: [Math.cos(a) * 3.2, 0.02, Math.sin(a) * 3.2], r: -a + PI / 2, s: [0.9, 1.4, 1] }); }
  statics.push({ n: 'Tree1', p: [0, 0.15, 0], r: 0.4, s: 1.35 }); circle(0, 0, 2.6);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; S('Bench', Math.cos(a) * 6.2, Math.sin(a) * 6.2, -a - PI / 2, 1.2); circle(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0.7); }
  const stalls = [[9.5, -5, -2.2], [10.5, 3.5, -1.3], [4.5, 9.8, -0.4]];
  stalls.forEach(([x, z, r], i) => {
    S(i === 1 ? 'Stall_Cart' : 'Stall', x, z, r, 1.15); circle(x, z, 1.5);
    S(['Crate_Apple', 'Crate_Carrot', 'Barrel_Apples'][i], x + Math.cos(r) * 1.6, z - Math.sin(r) * 1.6, r, 1);
  });
  S('Tent', -9, -6.5, 0.6, 2.2); circle(-9, -6.5, 1.6);
  for (const [x, z] of [[-4, -12.5], [4, -12.5], [12.5, -2], [-12.5, 3], [6, 12], [-5, 12.4]]) { S('Torch', x, z, 0, 1.4); lamps.push(new THREE.Vector3(x, 2.4, z)); circle(x, z, 0.25); }
  S('Well', -6.5, 7, 0.3, 2.2); circle(-6.5, 7, 1.3);
  // 길드 게시판 (광장 남서)
  S('Stall', -11.5, 8.5, 0.9, 1.0); S('Scroll', -11.5, 8.5, 0.9, 1.3, 1.0); S('Banner', -12.6, 10.2, 0.9, 1.3); S('Books', -11.1, 8.2, 0.5, 1, 1.0); circle(-11.5, 8.5, 1.4);
  interact.push({ kind: 'guild', name: '모험가 길드 게시판', pos: new THREE.Vector3(-10.3, 0, 9.6), r: 2.4, verb: '의뢰 보기' });
  // 대장간 앞 소품
  const F = doors.forge;
  S('Anvil', 3.4, -24.6, 0.4, 1); S('WeaponStand', -3.6, -25, 0.2, 1); S('Barrel', 4.6, -26, 0, 1); S('Banner2', -2.6, -26.5, 0, 1.2); circle(3.4, -24.6, 0.6); circle(-3.6, -25, 0.6); circle(4.6, -26, 0.5);
  interact.push({ kind: 'forge', name: '리네의 대장간', pos: F.pos, r: 2.6, verb: '들어가기' });
  interact.push({ kind: 'store', name: '잡화점', pos: doors.store.pos, r: 2.4, verb: '들어가기' });
  interact.push({ kind: 'inn', name: '여관 「졸린 곰」', pos: doors.inn.pos, r: 2.4, verb: '쉬어 가기' });
  S('Barrel', doors.inn.pos.x - 1.2, doors.inn.pos.z + 3, 0, 1); S('Table', 26.5, -2.5, 0.2, 1); S('Stool', 25.8, -1.6, 0, 1); S('Mug', 26.5, -2.5, 0, 1, 0.85); circle(26.5, -2.5, 1.1);
  S('Crate', doors.store.pos.x + 1, doors.store.pos.z - 2.3, 0.2); S('Sack', doors.store.pos.x + 1.6, doors.store.pos.z + 2.2, 0.5); S('Pot', doors.store.pos.x + 0.6, doors.store.pos.z + 2.6, 0);
  S('Wagon', 27, 6, 1.2, 1); circle(27, 6, 1.6);

  // 다리 (나무 바닥 + 난간)
  for (let dx = -BRIDGE.hw + 1; dx < BRIDGE.hw; dx += 2) for (const dz of [-1, 1]) statics.push({ n: 'Floor_WoodDark', p: [BRIDGE.x + dx, BRIDGE.y, dz], r: 0 });
  for (let dx = -BRIDGE.hw + 1; dx < BRIDGE.hw; dx += 2) for (const sz of [-1, 1]) statics.push({ n: 'Fence', p: [BRIDGE.x + dx, BRIDGE.y, sz * 2.05], r: 0, s: [1.05, 1, 1] });
  for (const dx of [-BRIDGE.hw, BRIDGE.hw]) for (const sz of [-1, 1]) { statics.push({ n: 'Support', p: [BRIDGE.x + dx, BRIDGE.y - 1.6, sz * 2.05], r: 0, s: [1, 0.75, 1] }); }

  // 성문 (동·서) + 울타리
  for (const sx of [-1, 1]) {
    const gx = sx * 44;
    for (const dz of [-3, 3]) { statics.push({ n: 'W_Brick', p: [gx, height(gx, dz) - 0.1, dz + Math.sign(dz)], r: PI / 2, s: [1, 1.25, 1] }); COL.boxes.push({ x: gx, z: dz + Math.sign(dz), hw: 0.5, hd: 1.1, ry: 0, h: 4 }); }
    statics.push({ n: 'Arch', p: [gx, height(gx, 0) + 0.2, -1], r: PI / 2, s: [1, 1.3, 1] }, { n: 'Arch', p: [gx, height(gx, 0) + 0.2, 1], r: PI / 2, s: [1, 1.3, 1] });
    statics.push({ n: 'Flag_Red', p: [gx, 3.9, -4], r: 0, s: 1.6 }, { n: 'Flag_Yellow', p: [gx, 3.9, 4], r: 0, s: 1.6 });
    interact.push({ kind: 'gate', name: sx > 0 ? '동문 — 햇살 들판' : '서문 — 개울가·광산', pos: new THREE.Vector3(gx, 0, 0), r: 0, verb: '' });
    // 울타리 (성문 양옆으로 북·남)
    for (let z = 6; z < 40; z += 2) for (const s of [-1, 1]) { const zz = s * z; if (sx < 0 && Math.abs(gx - riverX(zz)) < 9) continue; statics.push({ n: 'Fence', p: [gx, height(gx, zz), zz], r: PI / 2 }); COL.boxes.push({ x: gx, z: zz, hw: 0.2, hd: 1.0, ry: 0, h: 1.4 }); }
  }
  // 광산 굴 입구 (던전)
  const cave = new THREE.Vector3(-146, 0, -40);
  statics.push({ n: 'Mtn_Bare', p: [-150, height(-150, -46) - 2, -48], r: 0.4, s: [14, 9, 14] });
  statics.push({ n: 'Arch', p: [cave.x, height(cave.x, cave.z), cave.z], r: 0.5, s: [1.6, 1.4, 1.6] }, { n: 'Torch', p: [cave.x - 2.4, height(cave.x - 2.4, cave.z + 1), cave.z + 1], r: 0, s: 1.4 }, { n: 'Torch', p: [cave.x + 2.2, height(cave.x + 2.2, cave.z - 1), cave.z - 1], r: 0, s: 1.4 }, { n: 'Wheelbarrow', p: [cave.x + 5, height(cave.x + 5, cave.z + 4), cave.z + 4], r: 1, s: 1.6 }, { n: 'Lumber', p: [cave.x - 6, height(cave.x - 6, cave.z + 5), cave.z + 5], r: 0.3, s: 1.6 });
  circle(-150, -48, 16);
  interact.push({ kind: 'dungeon', name: '바위골 굴 (던전)', pos: cave.clone().setY(0), r: 3.2, verb: '들어가기' });
  // 숲속 공터 캠프
  S('Tent', 124, 36, -0.4, 2.4); circle(124, 36, 1.8); S('Lumber', 120, 38, 0.5, 1.8); S('Barrel', 116, 35, 0, 1);

  // ---------- 자연 배치 ----------
  const houseNear = (x, z, pad) => COL.boxes.some(b => Math.abs(x - b.x) < b.hw + pad && Math.abs(z - b.z) < b.hd + pad) || COL.circles.some(c => Math.hypot(x - c.x, z - c.z) < c.r + pad);
  const isOpen = (x, z, pad = 1) => !(roadMask(x, z) > 0.15 || waterMask(x, z) > 0.05 || Math.hypot(x, z) < PLAZA_R + 1 || houseNear(x, z, pad));
  const trees = { Tree1: [], Tree2: [], Tree4: [], Tree5: [], Pine1: [], Pine2: [], Willow: [] };
  const M = (x, z, ry, s, dy = -0.1) => new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) + dy, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s * (0.9 + R() * 0.25), s));
  const addTree = (kind, x, z, s) => { trees[kind].push(M(x, z, R() * 6.28, s)); if (Math.abs(x) < 182 && Math.abs(z) < 72) circle(x, z, 0.55 * s); };
  const dens = [0.5, 0.75, 1][tier];
  const scatter = (n, fn) => { let k = 0, t = 0; while (k < n && t < n * 30) { t++; if (fn()) k++; } };
  // 마을 둘레 나무
  scatter(40 * dens, () => { const a = R() * 6.28, r = 22 + R() * 20, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.95; if (!isOpen(x, z, 2.5) || Math.abs(x) > 41) return false; addTree(R() < 0.5 ? 'Tree1' : 'Tree2', x, z, 0.75 + R() * 0.3); return true; });
  // 들판: 띄엄띄엄 / 숲: 빽빽
  scatter(26 * dens, () => { const x = 52 + R() * 44, z = (R() * 2 - 1) * 55; if (!isOpen(x, z, 2)) return false; addTree(R() < 0.6 ? 'Tree4' : 'Tree5', x, z, 0.8 + R() * 0.35); return true; });
  scatter(150 * dens, () => { const x = 98 + R() * 74, z = (R() * 2 - 1) * 60; if (!isOpen(x, z, 1.5)) return false; addTree(['Tree1', 'Tree2', 'Pine1', 'Pine2', 'Tree5'][Math.floor(R() * 5)], x, z, 0.8 + R() * 0.45); return true; });
  // 개울가: 버드나무
  scatter(36 * dens, () => { const z = (R() * 2 - 1) * 60, x = riverX(z) + (R() < 0.5 ? -1 : 1) * (8 + R() * 6); if (!isOpen(x, z, 2) || (x > -44 && Math.abs(z) < 30)) return false; addTree('Willow', x, z, 0.8 + R() * 0.3); return true; });
  scatter(14 * dens, () => { const a = R() * 6.28, x = LAKE.x + Math.cos(a) * (LAKE.r + 4 + R() * 6), z = LAKE.z + Math.sin(a) * (LAKE.r + 4 + R() * 6) / 1.25; if (!isOpen(x, z, 2)) return false; addTree(R() < 0.5 ? 'Willow' : 'Tree1', x, z, 0.8 + R() * 0.3); return true; });
  scatter(36 * dens, () => { const x = -46 - R() * 120, z = (R() * 2 - 1) * 58; if (!isOpen(x, z, 2) || Math.hypot(x + 140, z + 40) < 26) return false; addTree(R() < 0.5 ? 'Tree2' : 'Pine1', x, z, 0.8 + R() * 0.4); return true; });
  // 산등성이 숲 (경계)
  for (let x = -200; x <= 200; x += 7) for (const s of [-1, 1]) { const z = s * (70 + R() * 14); addTree(R() < 0.6 ? 'Pine1' : 'Pine2', x + R() * 4, z, 1.1 + R() * 0.6); }
  for (let z = -80; z <= 80; z += 8) for (const s of [-1, 1]) addTree('Pine2', s * (182 + R() * 10), z + R() * 4, 1.2 + R() * 0.5);

  // 꽃·덤불·바위·풀포기 (인스턴스)
  const deco = { Flowers3: [], Flowers4: [], Bush_Flowers: [], Bush: [], Fern: [], Plant1: [], Mushroom: [], Rock1: [], Rock2: [], Rock3: [], GrassTall: [], Reed: [], Lily_A: [], Lily_B: [], Clover: [] };
  const put = (k, x, z, s, dy = -0.02) => deco[k].push(M(x, z, R() * 6.28, s, dy));
  scatter(70 * dens, () => { const a = R() * 6.28, r = PLAZA_R + 1.5 + R() * 28, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!isOpen(x, z, 0.8) || Math.abs(x) > 42) return false; put(['Flowers3', 'Flowers4', 'Bush_Flowers', 'Bush'][Math.floor(R() * 4)], x, z, 0.28 + R() * 0.18); return true; });
  scatter(220 * dens, () => { const x = 46 + R() * 54, z = (R() * 2 - 1) * 58; if (!isOpen(x, z, 0.6)) return false; put(R() < 0.75 ? (R() < 0.5 ? 'Flowers3' : 'Flowers4') : 'GrassTall', x, z, 0.26 + R() * 0.18); return true; });
  scatter(160 * dens, () => { const x = 98 + R() * 74, z = (R() * 2 - 1) * 60; if (!isOpen(x, z, 0.6)) return false; put(['Fern', 'Plant1', 'Mushroom', 'Bush', 'Clover'][Math.floor(R() * 5)], x, z, 0.35 + R() * 0.25); return true; });
  scatter(90 * dens, () => { const x = -46 - R() * 125, z = (R() * 2 - 1) * 58; if (!isOpen(x, z, 0.6)) return false; const mine = Math.hypot(x + 140, z + 40) < 34; put(mine ? ['Rock1', 'Rock2', 'Rock3'][Math.floor(R() * 3)] : ['Flowers3', 'Bush', 'GrassTall', 'Rock2'][Math.floor(R() * 4)], x, z, mine ? 0.8 + R() * 1.2 : 0.3 + R() * 0.2); return true; });
  // 강가 갈대·수련
  scatter(70 * dens, () => { const z = (R() * 2 - 1) * 64, x = riverX(z) + (R() < 0.5 ? -1 : 1) * (5.2 + R() * 1.5); if (onBridge(x, z)) return false; put('Reed', x, z, 1.4 + R() * 0.8, -0.3); return true; });
  scatter(22, () => { const a = R() * 6.28, r = R() * (LAKE.r - 4); const x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r / 1.25; put(R() < 0.5 ? 'Lily_A' : 'Lily_B', x, z, 1.6 + R(), WATER_Y + 0.02 - height(x, z)); return true; });
  // 큰 바위 (광산)
  scatter(18, () => { const x = -120 - R() * 50, z = -12 - R() * 46; if (!isOpen(x, z, 2)) return false; put('Rock' + (1 + Math.floor(R() * 3)), x, z, 2.2 + R() * 2.2, -0.4); circle(x, z, 1.6); return true; });

  // ---------- 원경: 산·풍차·성·구름 ----------
  const far = [];
  const ring = [[0, -330, 'Mtn_A', 90], [-260, -260, 'Mtn_B', 80], [260, -280, 'Mtn_C', 85], [-420, -60, 'Mtn_A', 95], [420, -30, 'Mtn_B', 90], [-330, 220, 'Mtn_C', 80], [320, 240, 'Mtn_A', 85], [0, 360, 'Mtn_B', 90], [150, -340, 'Mtn_C', 70], [-150, -360, 'Mtn_A', 75],
    [-110, -150, 'Hills_A', 45], [110, -150, 'Hills_B', 45], [-230, 110, 'Hills_C', 40], [230, 120, 'Hills_A', 40], [60, 160, 'Hills_B', 45], [-70, 170, 'Hills_C', 45]];
  for (const [x, z, n, s] of ring) far.push({ n, p: [x, -6, z], r: R() * 6.28, s });
  far.push({ n: 'Far_Windmill', p: [-60, 14, -98], r: 0.4, s: 7 }, { n: 'Far_Castle', p: [150, 18, -150], r: -0.6, s: 12 }, { n: 'Far_Church', p: [-40, 8, 125], r: 2.2, s: 8 }, { n: 'Far_Home', p: [-80, 9, 112], r: 1.4, s: 7 }, { n: 'Far_Home2', p: [70, 10, -100], r: 0.2, s: 7 }, { n: 'Far_Tower', p: [200, 22, 40], r: 0.2, s: 9 });

  // ---------- 굽기 ----------
  const root = new THREE.Group(); root.name = 'townLayout';
  root.add(bake(statics, { name: 'statics', chunk: 48 }));
  const farG = bake(far, { cast: false, receive: false, name: 'far' }); root.add(farG);
  for (const [k, ms] of Object.entries(trees)) if (ms.length) root.add(inst(k, ms));
  for (const [k, ms] of Object.entries(deco)) if (ms.length) root.add(inst(k, ms, { cast: /^Rock|^Bush/.test(k) }));
  // 구름 (천천히 흘러감)
  const clouds = new THREE.Group(); const cm = new THREE.MeshToonMaterial({ color: '#ffffff', emissive: '#c8dcff', emissiveIntensity: 0.35, gradientMap: null, fog: false });
  for (let i = 0; i < 22; i++) {
    const src = KIT.get(R() < 0.5 ? 'Cloud_Big' : 'Cloud_Small'); if (!src) break;
    for (const { geo } of src) { const m = new THREE.Mesh(geo, cm); const a = R() * 6.28, r = 220 + R() * 380; m.position.set(Math.cos(a) * r, 70 + R() * 90, Math.sin(a) * r); m.scale.setScalar(28 + R() * 30); m.rotation.y = R() * 6; m.userData.spd = 0.6 + R() * 1.2; clouds.add(m); }
  }
  root.add(clouds);
  return { root, interact, doors, smoke, lamps, clouds, cave };
}
