/* 방어구·장신구 아트 — 오리지널 절차 모델 (레이어: 가죽 바탕 → 판금 → 리벳·끈 → 금테·세공·보석 → 날개·가시 → 떠다니는 룬)
   ornOf(item) 0~5 단계마다 '모양'이 바뀐다 (색만 바뀌는 게 아니라 판·장식·부유 요소가 붙는다).
   세트 아이템(it.set)은 세트 색을 천·가죽에 써서 모든 부위가 같은 모티프를 공유한다.
   - buildArmorArt(item)          : 아이콘·도감·비 VRM 인물용 단독 메쉬 (원점 = 착용 기준점, +Y 위)
   - fitArmor(person, item, kit) : VRM/GLB 뼈에 맞춰 붙이기 (팔·다리 길이·어깨 폭을 뼈에서 잼) → 핸들 { parts:[...] }
   재질은 forgeart.paletteOf (무기와 같은 금속 등급 재질). */
import * as THREE from 'three';
import { paletteOf, gemSocket, faMat, FA_TIME } from './forgeart.js';
import { SET } from './sets.js';

export const ARMOR_BPS = ['gloves', 'boots', 'cloak', 'ring', 'neck', 'earring', 'armor'];
const CLOTH = { scrap: '#6b5a48', iron: '#4a3a30', steel: '#2f4a6a', silver: '#2a3f8a', star: '#3a2a7a', abyss: '#2a1838' };

/* ---------- 공통 ---------- */
const OLM = new Map();
function olMat(t) { const k = t.toFixed(4); if (!OLM.has(k)) { const m = new THREE.MeshBasicMaterial({ color: '#21160f', side: THREE.BackSide }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${k};`); }; m.customProgramCacheKey = () => 'arOl' + k; OLM.set(k, m); } return OLM.get(k); }
function add(parent, geo, mat, { pos, rot, scl, ol = 0.0025 } = {}) {
  const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
  m.castShadow = true; parent.add(m);
  if (ol) { const o = new THREE.Mesh(geo, olMat(ol)); o.userData.isOutline = true; o.raycast = () => {}; m.add(o); }
  return m;
}
/** 팔레트 + 천(세트 색) */
function pal(item) {
  const P = paletteOf(item), st = item.set && SET[item.set];
  const clothC = st ? new THREE.Color(st.col).multiplyScalar(0.62).getStyle() : P.gemC ? new THREE.Color(P.gemC[1]).multiplyScalar(0.45).getStyle() : CLOTH[item.metal] || CLOTH.iron;
  P.cloth = faMat({ color: clothC, leather: true, ns: 0.35, rim: st ? st.col : '#000000' });
  P.cloth2 = faMat({ color: clothC, leather: true, ns: 0.35, rim: st ? st.col : '#000000', side2: 1 });
  P.cloth2.side = THREE.DoubleSide;
  if (st) P.grip = faMat({ color: new THREE.Color(st.col).lerp(new THREE.Color('#4a2c1c'), 0.7).getStyle(), leather: true, ns: 1.1 });
  P.glow = faMat({ color: P.runeCol, emi: P.runeCol, emiI: 1.2, rim: '#ffffff', flat: true, pulse: 0.5 });
  return P;
}
/** 껍질(선반 회전체): 반지름 r0→r1, 길이 len, 가운데 불룩. arc = 감싸는 각(라디안), 가운데가 +Z */
function shellGeo(r0, r1, len, { bulge = 1.06, arc = Math.PI * 2, seg = 18 } = {}) {
  const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6, r = (r0 + (r1 - r0) * t) * (1 + (bulge - 1) * Math.sin(t * Math.PI)); pts.push(new THREE.Vector2(r, t * len)); }
  return new THREE.LatheGeometry(pts, seg, -arc / 2, arc);   // Lathe φ=0 이 +Z → 가운데가 +Z
}
/** Lathe 의 φ0 은 +X… 가운데를 +Z 로 돌린 판 */
function plate(parent, P, mat, r0, r1, len, y, arc, ol = 0.002) {
  const m = add(parent, shellGeo(r0, r1, len, { arc }), mat, { pos: [0, y, 0], ol }); m.rotation.y = 0; return m;
}
function ring(parent, mat, r, tube, y, { scl, ol = 0.0012 } = {}) { return add(parent, new THREE.TorusGeometry(r, tube, 6, 20), mat, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], scl, ol }); }
function rivets(parent, P, r, y0, y1, n, angs) { for (const a of angs) for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + 0.5) / n; add(parent, new THREE.SphereGeometry(r * 0.07, 6, 4), P.edge, { pos: [Math.sin(a) * r, y, Math.cos(a) * r], ol: 0 }); } }
/** 떠다니는 룬 (전설 단계): 빙글 도는 마름모 + 빛 */
function floaters(parent, P, { r, y, n = 3, s = 0.012 }) {
  const g = new THREE.Group(); g.position.y = y; parent.add(g);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const m = add(g, new THREE.OctahedronGeometry(s, 0), P.glow, { pos: [Math.cos(a) * r, 0, Math.sin(a) * r], scl: [0.7, 1.4, 0.7], ol: 0 }); m.userData.isRune = true; }
  const ph = Math.random() * 6;
  g.children[0].onBeforeRender = () => { g.rotation.y = FA_TIME.value * 0.9 + ph; g.position.y = y + Math.sin(FA_TIME.value * 2 + ph) * s * 0.8; };
  return g;
}
const spike = (parent, mat, pos, rot, h, r) => add(parent, new THREE.ConeGeometry(r, h, 6), mat, { pos, rot, ol: 0.0012 });
function wingFin(parent, mat, pos, rot, w, h) {   // 날개형 장식판
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * 0.4, h * 0.2, w, h); s.quadraticCurveTo(w * 0.55, h * 0.55, w * 0.25, h * 0.38); s.quadraticCurveTo(w * 0.1, h * 0.3, 0, h * 0.25); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w * 0.04, bevelEnabled: true, bevelThickness: w * 0.015, bevelSize: w * 0.015, bevelSegments: 1, curveSegments: 6 });
  return add(parent, g, mat, { pos, rot, ol: 0.0012 });
}

/* ---------- 부품 (부품 공간: +Y 가 팔·다리 진행 방향, +Z 가 바깥/앞) ---------- */
/** 팔뚝 보호대: y=0 팔꿈치 → y=L 손목 */
export function bracer(P, L, r) {
  const g = new THREE.Group(), o = P.orn;
  add(g, shellGeo(r * 1.02, r * 0.9, L * 0.62, { bulge: 1.04 }), P.grip, { pos: [0, L * 0.4, 0] });             // 가죽 바탕
  for (const y of [0.55, 0.8]) ring(g, P.grip, r * 1.03, r * 0.07, L * y);                                              // 감은 끈
  if (o >= 1) plate(g, P, P.metal, r * 1.12, r * 1.0, L * 0.55, L * 0.42, Math.PI * (o >= 3 ? 1.35 : 1.1));
  if (o >= 2) { rivets(g, P, r * 1.16, L * 0.45, L * 0.95, 3, [-0.5 * Math.PI, 0.5 * Math.PI].map(a => a * (o >= 3 ? 0.66 : 0.52))); }
  if (o >= 3) { for (const y of [0.42, 0.97]) ring(g, P.trim, r * 1.13, r * 0.09, L * y); add(g, new THREE.BoxGeometry(r * 0.16, L * 0.5, r * 0.12), P.trim, { pos: [0, L * 0.7, r * 1.16] }); gemSocket(g, P, { r: r * 0.28, pos: [0, L * 0.66, r * 1.24] }); }
  if (o >= 4) { plate(g, P, P.edge, r * 1.3, r * 1.12, L * 0.18, L * 0.3, Math.PI * 0.9); spike(g, P.edge, [0, L * 0.3, -r * 1.2], [-1.9, 0, 0], r * 0.9, r * 0.2); }   // 팔꿈치 덮개 + 가시
  if (o >= 5) floaters(g, P, { r: r * 1.9, y: L * 0.95, n: 3, s: r * 0.22 });
  return g;
}
/** 손등 판: y=0 손목 → y=len 손가락 뿌리, +Z 손등 */
export function handPlate(P, len, w) {
  const g = new THREE.Group(), o = P.orn;
  add(g, new THREE.SphereGeometry(1, 14, 10), P.grip, { pos: [0, len * 0.45, 0], scl: [w * 0.58, len * 0.62, w * 0.3] });      // 장갑
  if (o >= 1) add(g, new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), P.metal, { pos: [0, len * 0.5, w * 0.12], rot: [Math.PI / 2, 0, 0], scl: [w * 0.5, w * 0.2, len * 0.5] });
  if (o >= 2) for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(w * 0.2, len * 0.14, w * 0.14), P.edge, { pos: [(i - 1.5) * w * 0.24, len * 0.95, w * 0.2], ol: 0.001 });   // 손가락 마디판
  if (o >= 3) { ring(g, P.trim, w * 0.5, w * 0.04, 0, { scl: [1, 0.55, 1] }); gemSocket(g, P, { r: w * 0.14, pos: [0, len * 0.5, w * 0.34] }); }
  if (o >= 4) for (const x of [-1, 1]) spike(g, P.edge, [x * w * 0.24, len * 0.95, w * 0.3], [0.6, 0, 0], w * 0.3, w * 0.07);
  return g;
}
/** 정강이 갑: y=0 무릎 → y=L 발목, +Z 앞 */
export function greave(P, L, r) {
  const g = new THREE.Group(), o = P.orn;
  add(g, shellGeo(r * 1.04, r * 0.9, L * 0.86, { bulge: 1.05 }), P.grip, { pos: [0, L * 0.18, 0] });             // 장화 목 (무릎 아래까지)
  ring(g, P.grip, r * 1.08, r * 0.1, L * 0.2); ring(g, P.grip, r * 0.98, r * 0.08, L * 0.75);
  if (o >= 1) plate(g, P, P.metal, r * 1.14, r * 1.0, L * 0.82, L * 0.12, Math.PI * (o >= 3 ? 1.2 : 0.95));     // 정강이 판
  add(g, new THREE.SphereGeometry(r * (o >= 1 ? 0.72 : 0.6), 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), o >= 1 ? P.metal : P.grip, { pos: [0, L * 0.08, r * 0.55], rot: [Math.PI / 2, 0, 0], scl: [1, 1, 0.6] });   // 무릎 덮개
  if (o >= 2) rivets(g, P, r * 1.18, L * 0.3, L * 0.9, 3, [-0.5, 0.5]);
  if (o >= 3) { for (const y of [0.12, 0.96]) ring(g, P.trim, r * 1.16, r * 0.08, L * y, { scl: [1, 1, 1] }); add(g, new THREE.BoxGeometry(r * 0.14, L * 0.62, r * 0.1), P.trim, { pos: [0, L * 0.58, r * 1.17] }); gemSocket(g, P, { r: r * 0.24, pos: [0, L * 0.08, r * 0.98] }); }
  if (o >= 4) for (const x of [-1, 1]) wingFin(g, P.trim, [x * r * 0.5, L * 0.04, r * 0.7], [0, x < 0 ? Math.PI : 0, 0.3], r * 1.1, r * 1.0);
  if (o >= 5) floaters(g, P, { r: r * 1.9, y: L * 0.9, n: 3, s: r * 0.2 });
  return g;
}
/** 발 덮개: y=0 발목(뒤꿈치) → y=len 발끝, +Z 위 */
export function bootFoot(P, len, w, h) {
  const g = new THREE.Group(), o = P.orn;
  add(g, new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), P.grip, { pos: [0, len * 0.38, -h * 0.35], rot: [Math.PI / 2, 0, 0], scl: [w * 0.6, h * 1.05, len * 0.75] });
  add(g, new THREE.BoxGeometry(w * 1.15, len * 1.12, h * 0.22), P.dark, { pos: [0, len * 0.4, -h * 0.42], ol: 0.0015 });   // 밑창
  if (o >= 1) add(g, new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), P.metal, { pos: [0, len * 0.7, -h * 0.25], rot: [Math.PI / 2, 0, 0], scl: [w * 0.58, h * 0.85, len * 0.36] });   // 앞코
  if (o >= 2) for (let i = 0; i < 3; i++) ring(g, P.edge, w * 0.5, w * 0.035, len * (0.22 + i * 0.12), { scl: [1, 0.8, 1] });
  if (o >= 3) { add(g, new THREE.BoxGeometry(w * 0.18, len * 0.5, h * 0.14), P.trim, { pos: [0, len * 0.6, h * 0.5] }); }
  if (o >= 4) spike(g, P.edge, [0, len * 1.02, -h * 0.15], [-Math.PI / 2, 0, 0], len * 0.18, w * 0.12);
  return g;
}
/** 어깨 갑: 뼈 공간 +Y 팔 방향, +Z 위. 겹판 수 = 단계 */
export function pauldron(P, r) {
  const g = new THREE.Group(), o = P.orn, lames = o >= 4 ? 3 : o >= 2 ? 2 : 1;
  const mat = o >= 1 ? P.metal : P.grip;
  for (let i = 0; i < lames; i++) {
    const k = 1 - i * 0.14;
    add(g, new THREE.SphereGeometry(r * k, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), i === lames - 1 && o >= 3 ? P.trim : mat, { pos: [0, r * (0.05 + i * 0.42), r * (0.18 - i * 0.08)], rot: [Math.PI / 2 - 0.25, 0, 0], scl: [1.05, 0.62, 1], ol: 0.002 });   // 돔 축 = +Z(위)
  }
  if (o >= 3) { ring(g, P.trim, r * 1.03, r * 0.05, r * 0.05, { scl: [1.02, 1, 0.62] }); gemSocket(g, P, { r: r * 0.17, pos: [0, r * 0.25, r * 0.66], rot: [-1.1, 0, 0] }); }
  if (o >= 4) for (let i = 0; i < (o >= 5 ? 3 : 2); i++) spike(g, P.edge, [0, r * (0.1 + i * 0.32), r * 0.72], [-0.35, 0, 0], r * 0.55, r * 0.1);
  if (o >= 5) wingFin(g, P.trim, [0, -r * 0.1, r * 0.4], [-0.4, Math.PI / 2, 0], r * 1.3, r * 1.2);
  return g;
}
/** 흉갑 (가슴뼈 공간: +Y 위, +Z 앞). S = 어깨 폭, H = 키 */
export function cuirass(P, S, H) {
  const g = new THREE.Group(), o = P.orn, sx = S * 0.56, sy = H * 0.15, sz = H * 0.085, y0 = -H * 0.045;
  const half = (mat, front, k = 1, ol = 0.0025) => add(g, new THREE.SphereGeometry(1, 24, 14, front ? 0 : Math.PI, Math.PI, Math.PI * 0.16, Math.PI * 0.72), mat, { pos: [0, y0, 0], scl: [sx * k, sy * k, sz * k], ol });
  half(P.grip, true, 0.97); half(P.grip, false, 0.97);                                       // 가죽 조끼 (바탕)
  if (o >= 1) { half(P.metal, true, 1.04); if (o >= 2) half(P.metal, false, 1.03); }
  if (o >= 2) { add(g, new THREE.BoxGeometry(sx * 0.07, sy * 1.1, sz * 0.12), P.edge, { pos: [0, y0, sz * 1.03] }); ring(g, P.grip, 1, 0.05, y0 - sy * 0.88, { scl: [sx * 0.98, sz * 1.02, 0.2] }); add(g, new THREE.BoxGeometry(sx * 0.2, sy * 0.16, sz * 0.12), P.trim, { pos: [0, y0 - sy * 0.88, sz * 1.0] }); }   // 가운데 능선 + 허리띠 + 버클
  if (o >= 3) { ring(g, P.trim, 1, 0.035, y0 + sy * 0.86, { scl: [sx * 0.62, sz * 0.66, 0.2] }); ring(g, P.trim, 1, 0.04, y0 - sy * 0.66, { scl: [sx * 1.0, sz * 1.04, 0.2] }); gemSocket(g, P, { r: sx * 0.11, pos: [0, y0 + sy * 0.28, sz * 1.08] }); }
  if (o >= 4) for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(sx * 0.98 - i * 0.004, sx * 1.04, sy * 0.22, 20, 1, true, -Math.PI * 0.42, Math.PI * 0.84), i === 2 ? P.trim : P.metal, { pos: [0, y0 - sy * (1.02 + i * 0.2), 0], scl: [1, 1, sz / sx * 1.05], ol: 0.0015 });   // 허리 아래 겹판(타셋)
  if (o >= 5) floaters(g, P, { r: sx * 1.25, y: y0 + sy * 1.1, n: 4, s: sx * 0.06 });
  g.userData.fit = { sx, sy, sz };
  return g;
}
/** 망토 (가슴뼈 공간). 바람에 살랑 (CPU 정점 흔들기) */
export function cloak(P, S, H, { sway = true } = {}) {
  const g = new THREE.Group(), o = P.orn, W = S * 1.25, L = H * (o >= 4 ? 0.62 : 0.55), R = S * 0.62, NX = 10, NY = 14;
  const geo = new THREE.PlaneGeometry(W, L, NX, NY), pos = geo.attributes.position, base = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), t = (L / 2 - pos.getY(i)) / L;                     // t: 0 어깨 → 1 끝단
    const a = x / W * 2.3, rr = R * (1 + t * 0.25);                          // 아래로 갈수록 퍼짐
    base[i * 3] = Math.sin(a) * rr * (1 + t * 0.2); base[i * 3 + 1] = -t * L + H * 0.06; base[i * 3 + 2] = -Math.cos(a) * rr * 0.55 - H * 0.075 - t * H * 0.05;
  }
  pos.array.set(base); geo.computeVertexNormals();
  const cl = add(g, geo, P.cloth2, { ol: 0 });
  // 끝단: 금테(단계 3+) / 해진 가장자리(0)
  const hem = new THREE.Group(); g.add(hem);
  if (o >= 3) for (let i = 0; i < NX; i++) { const a0 = (i + 0.5) / NX * 2 - 1; add(hem, new THREE.BoxGeometry(W / NX * 1.05, H * 0.018, 0.006), P.trim, { ol: 0 }).userData.u = a0; }
  for (const x of [-1, 1]) { add(g, new THREE.CylinderGeometry(S * 0.07, S * 0.07, S * 0.03, 12), o >= 3 ? P.trim : P.metal, { pos: [x * S * 0.32, H * 0.07, H * 0.03], rot: [Math.PI / 2, 0, 0] }); if (o >= 2) gemSocket(g, P, { r: S * 0.035, pos: [x * S * 0.32, H * 0.07, H * 0.05] }); }   // 앞 걸쇠
  if (o >= 4) add(g, new THREE.TorusGeometry(S * 0.42, S * 0.09, 8, 20, Math.PI * 1.25), P.grip, { pos: [0, H * 0.075, -H * 0.03], rot: [Math.PI / 2 + 0.25, 0, Math.PI * 0.875], scl: [1, 0.8, 0.7] });   // 털 목도리
  if (o >= 5) floaters(g, P, { r: S * 0.75, y: -L * 0.5, n: 4, s: S * 0.05 });
  const hemAt = () => { for (const m of hem.children) { const u = m.userData.u, ix = Math.round((u + 1) / 2 * NX), k = (NY * (NX + 1) + ix) * 3; m.position.set(pos.array[k], pos.array[k + 1], pos.array[k + 2]); m.rotation.y = -Math.atan2(pos.array[k], -pos.array[k + 2]) * 0.0 + (u * 1.15); } };
  hemAt();
  if (sway) cl.onBeforeRender = () => {
    const tm = FA_TIME.value;
    for (let i = 0; i < pos.count; i++) { const t = (-(base[i * 3 + 1] - H * 0.06)) / L, w = t * t; pos.array[i * 3] = base[i * 3] + Math.sin(tm * 1.7 + t * 3 + base[i * 3] * 6) * 0.012 * w; pos.array[i * 3 + 2] = base[i * 3 + 2] - (Math.sin(tm * 1.3 + t * 2.4) * 0.5 + 0.6) * 0.035 * w; }
    pos.needsUpdate = true; hemAt();
  };
  return g;
}
/** 반지: 손가락 축 +Y */
export function ringArt(P, r = 0.0105) {
  const g = new THREE.Group(), o = P.orn, band = o >= 2 ? P.trim : P.metal;
  ring(g, band, r, r * 0.26, 0, { ol: 0.0006 });
  if (o >= 4) { ring(g, P.edge, r * 1.02, r * 0.12, r * 0.42, { ol: 0 }); ring(g, P.edge, r * 1.02, r * 0.12, -r * 0.42, { ol: 0 }); }
  const top = new THREE.Group(); top.position.z = r * 1.15; g.add(top);
  if (P.gemC) gemSocket(top, P, { r: r * (o >= 3 ? 0.62 : 0.46), pos: [0, 0, 0] });
  else add(top, new THREE.CylinderGeometry(r * 0.45, r * 0.55, r * 0.35, 8), P.trim, { rot: [Math.PI / 2, 0, 0], ol: 0.0006 });
  if (o >= 5) floaters(g, P, { r: r * 2.6, y: 0, n: 3, s: r * 0.28 });
  return g;
}
/** 목걸이: 목 둘레 사슬 + 펜던트 (+Z 앞) */
export function neckArt(P, R) {
  const g = new THREE.Group(), o = P.orn, beads = 18 + o * 4;
  for (let i = 0; i < beads; i++) { const a = i / beads * Math.PI * 2; add(g, new THREE.TorusGeometry(R * 0.06, R * 0.018, 4, 8), i % 2 ? P.trim : P.metal, { pos: [Math.sin(a) * R, -Math.max(0, Math.cos(a)) * R * 0.45, Math.cos(a) * R], rot: [0, a + Math.PI / 2 * (i % 2), 0], ol: 0 }); }
  const pd = new THREE.Group(); pd.position.set(0, -R * 0.62, R * 1.02); g.add(pd);
  add(pd, new THREE.OctahedronGeometry(R * (0.22 + o * 0.03), 0), P.trim, { scl: [0.75, 1.15, 0.35], ol: 0.0008 });
  if (P.gemC) gemSocket(pd, P, { r: R * 0.13, pos: [0, 0, R * 0.08] });
  if (o >= 3) for (const x of [-1, 1]) wingFin(pd, P.trim, [x * R * 0.06, R * 0.02, 0], [0, x < 0 ? Math.PI : 0, -0.2], R * 0.42, R * 0.38);
  if (o >= 5) floaters(pd, P, { r: R * 0.5, y: 0, n: 3, s: R * 0.06 });
  return g;
}
/** 귀걸이 한쪽: 고리 + 늘어진 보석 */
export function earArt(P, s = 0.012) {
  const g = new THREE.Group(), o = P.orn;
  add(g, new THREE.TorusGeometry(s * 0.6, s * 0.12, 6, 14), o >= 2 ? P.trim : P.metal, { ol: 0.0005 });
  const drop = new THREE.Group(); drop.position.y = -s * 1.4; g.add(drop);
  add(drop, new THREE.OctahedronGeometry(s * (0.55 + o * 0.08), 0), P.gemC ? faMat({ color: P.gemC[1], emi: P.gemC[1], emiI: 0.5, rim: '#ffffff', flat: true }) : P.trim, { scl: [0.7, 1.4, 0.7], ol: 0.0005 });
  if (o >= 3) add(drop, new THREE.TorusGeometry(s * 0.5, s * 0.06, 4, 12), P.trim, { pos: [0, s * 0.5, 0], rot: [Math.PI / 2, 0, 0], ol: 0 });
  if (o >= 5) floaters(drop, P, { r: s * 1.4, y: 0, n: 2, s: s * 0.25 });
  return g;
}

/* ---------- 단독 메쉬 (아이콘·도감·비 VRM) ---------- */
export function buildArmorArt(item) {
  const P = pal(item), g = new THREE.Group(), H = 1.6;
  let size;
  if (item.bp === 'gloves') {
    for (const x of [-1, 1]) { const s = new THREE.Group(); s.position.x = x * 0.06; s.rotation.z = x * 0.08; g.add(s); s.add(bracer(P, 0.2, 0.034)); const hp = handPlate(P, 0.085, 0.075); hp.position.y = 0.2; s.add(hp); }
    size = new THREE.Vector3(0.24, 0.3, 0.1);
  } else if (item.bp === 'boots') {
    for (const x of [-1, 1]) { const s = new THREE.Group(); s.position.x = x * 0.08; g.add(s); const gr = greave(P, 0.34, 0.046); gr.rotation.z = Math.PI; gr.position.y = 0.36; s.add(gr); const f = bootFoot(P, 0.2, 0.08, 0.06); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.03, -0.04); s.add(f); }
    size = new THREE.Vector3(0.28, 0.42, 0.24);
  } else if (item.bp === 'armor') {
    g.add(cuirass(P, 0.3, H));
    for (const x of [-1, 1]) { const p = pauldron(P, 0.065); p.position.set(x * 0.17, 0.08, 0); p.rotation.set(0, 0, -x * Math.PI / 2 + x * 0.35); p.rotation.order = 'ZXY'; g.add(p); }
    size = new THREE.Vector3(0.5, 0.5, 0.2);
  } else if (item.bp === 'cloak') { g.add(cloak(P, 0.32, H, { sway: false })); g.rotation.y = Math.PI; size = new THREE.Vector3(0.45, 0.95, 0.3); }
  else if (item.bp === 'ring') { const r = ringArt(P, 0.03); r.rotation.x = 0.35; g.add(r); size = new THREE.Vector3(0.1, 0.1, 0.1); }
  else if (item.bp === 'neck') { g.add(neckArt(P, 0.07)); g.rotation.x = 0.25; size = new THREE.Vector3(0.16, 0.16, 0.16); }
  else if (item.bp === 'earring') { for (const x of [-1, 1]) { const e = earArt(P, 0.03); e.position.x = x * 0.045; g.add(e); } size = new THREE.Vector3(0.14, 0.14, 0.06); }
  else return null;
  const box = new THREE.Box3().setFromObject(g, true), c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group(); g.position.sub(c); wrap.add(g);
  wrap.userData = { len: box.max.y - box.min.y, tipY: 0, size: box.getSize(new THREE.Vector3()) || size, armor: item.bp };
  return wrap;
}

/* ---------- 인물에 맞춰 붙이기 ---------- */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4();
/** boneA 에 붙는 틀: +Y = A→B, +Z = ref(세계 방향)에 가깝게. 반환 { frame, len } */
function segFrame(person, A, B, refW) {
  person.root.updateMatrixWorld(true);
  A.getWorldPosition(_a); B.getWorldPosition(_b); person.root.getWorldScale(_r);
  const y = _b.clone().sub(_a), len = y.length() / (_r.y || 1); y.normalize();
  let z = refW.clone().sub(y.clone().multiplyScalar(refW.dot(y))); if (z.lengthSq() < 1e-6) z = new THREE.Vector3(0, 0, 1); z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  _m.makeBasis(x, y, z); const qW = new THREE.Quaternion().setFromRotationMatrix(_m);
  const fr = new THREE.Group(); fr.name = 'equipFrame';
  A.getWorldQuaternion(_q); fr.quaternion.copy(_q.invert().multiply(qW));
  A.getWorldScale(_s); fr.scale.set(_r.x / _s.x, _r.y / _s.y, _r.z / _s.z);
  A.add(fr); return { frame: fr, len };
}
function rootDirs(person) { const q = person.root.getWorldQuaternion(new THREE.Quaternion()); return { up: new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd: new THREE.Vector3(0, 0, 1).applyQuaternion(q), right: new THREE.Vector3(1, 0, 0).applyQuaternion(q) }; }
/**
 * item 을 person 뼈에 맞춰 붙인다. bone(name) → Object3D | null (VRM 휴머노이드 이름), frameAt(bone) → 몸 방향 틀, H = 키
 * 반환 { parts: [Object3D...] } | null
 */
export function fitArmor(person, item, { bone, frameAt, H }) {
  const P = pal(item), parts = [], D = rootDirs(person);
  const put = (fr, obj) => { fr.add(obj); parts.push(fr); };
  if (item.bp === 'gloves') {
    for (const sd of ['left', 'right']) {
      const la = bone(sd + 'LowerArm'), hd = bone(sd + 'Hand'); if (!la || !hd) continue;
      const s = segFrame(person, la, hd, D.up); put(s.frame, bracer(P, s.len, H * 0.026));
      const mid = bone(sd + 'MiddleProximal');
      if (mid) { const h = segFrame(person, hd, mid, D.up); put(h.frame, handPlate(P, h.len * 1.05, H * 0.05)); }
    }
  } else if (item.bp === 'boots') {
    for (const sd of ['left', 'right']) {
      const ll = bone(sd + 'LowerLeg'), ft = bone(sd + 'Foot'); if (!ll || !ft) continue;
      const s = segFrame(person, ll, ft, D.fwd); put(s.frame, greave(P, s.len * 1.02, H * 0.034));
      const toe = bone(sd + 'Toes');
      if (toe) { const f = segFrame(person, ft, toe, D.up); const b = bootFoot(P, f.len * 1.45, H * 0.05, H * 0.04); b.position.y = -f.len * 0.18; put(f.frame, b); }
      else { const fr = frameAt(ft); const b = bootFoot(P, H * 0.13, H * 0.05, H * 0.04); b.rotation.x = -Math.PI / 2; b.position.set(0, -H * 0.03, -H * 0.02); put(fr, b); }
    }
  } else if (item.bp === 'armor') {
    const ch = bone('upperChest') || bone('chest'); if (!ch) return null;
    const lu = bone('leftUpperArm'), ru = bone('rightUpperArm');
    let S = H * 0.2; if (lu && ru) { lu.getWorldPosition(_a); ru.getWorldPosition(_b); person.root.getWorldScale(_r); S = _a.distanceTo(_b) / (_r.x || 1); }
    put(frameAt(ch), cuirass(P, S, H));
    for (const sd of ['left', 'right']) { const ua = bone(sd + 'UpperArm'), la = bone(sd + 'LowerArm'); if (!ua || !la) continue; const s = segFrame(person, ua, la, D.up); const p = pauldron(P, H * 0.045); p.position.set(0, s.len * 0.08, H * 0.004); put(s.frame, p); }
  } else if (item.bp === 'cloak') {
    const ch = bone('upperChest') || bone('chest'); if (!ch) return null;
    const lu = bone('leftUpperArm'), ru = bone('rightUpperArm');
    let S = H * 0.2; if (lu && ru) { lu.getWorldPosition(_a); ru.getWorldPosition(_b); person.root.getWorldScale(_r); S = _a.distanceTo(_b) / (_r.x || 1); }
    put(frameAt(ch), cloak(P, S, H));
  } else if (item.bp === 'ring') {
    const rp = bone('rightRingProximal'), ri = bone('rightRingIntermediate');
    if (rp && ri) { const s = segFrame(person, rp, ri, D.up); const r = ringArt(P, H * 0.0075); r.position.y = s.len * 0.45; put(s.frame, r); }
    else { const hd = bone('rightHand'); if (!hd) return null; const r = ringArt(P, H * 0.0075); r.position.set(0, -H * 0.04, 0); put(frameAt(hd), r); }
  } else if (item.bp === 'neck') {
    const nk = bone('neck') || bone('upperChest'); if (!nk) return null;
    const n = neckArt(P, H * 0.044); n.position.set(0, -H * 0.006, H * 0.006); n.rotation.x = 0.28; put(frameAt(nk), n);
  } else if (item.bp === 'earring') {
    const hd = bone('head'); if (!hd) return null; const fr = frameAt(hd);
    for (const x of [-1, 1]) { const e = earArt(P, H * 0.0075); e.position.set(x * H * 0.047, H * 0.03, -H * 0.004); fr.add(e); }
    parts.push(fr);
  } else return null;
  return parts.length ? { parts } : null;
}

/** 키트 투구(CC0) 위에 단계별 장식: 2 볏 · 3 금테 이마띠+보석 · 4 날개 · 5 떠다니는 후광 */
export function helmOrnaments(g, item) {
  const P = pal(item), o = P.orn; if (o < 2) return g;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g, true), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), R = Math.max(sz.x, sz.z) / 2;
  const top = b.max.y;
  const crest = new THREE.Shape(); crest.moveTo(-R * 0.55, 0); crest.quadraticCurveTo(-R * 0.2, R * (0.45 + o * 0.08), R * 0.5, R * (0.25 + o * 0.06)); crest.lineTo(R * 0.55, 0); crest.closePath();
  add(g, new THREE.ExtrudeGeometry(crest, { depth: R * 0.06, bevelEnabled: true, bevelThickness: R * 0.02, bevelSize: R * 0.02, bevelSegments: 1 }), o >= 3 ? P.trim : P.edge, { pos: [c.x - R * 0.03, top - R * 0.12, c.z], rot: [0, Math.PI / 2, 0], ol: 0.003 });
  if (o >= 3) { ring(g, P.trim, R * 0.98, R * 0.05, b.min.y + sz.y * 0.3, { scl: [1, 1, 1] }).position.set(c.x, b.min.y + sz.y * 0.3, c.z); if (P.gemC) gemSocket(g, P, { r: R * 0.13, pos: [c.x, b.min.y + sz.y * 0.36, b.max.z + R * 0.02] }); }
  if (o >= 4) for (const x of [-1, 1]) wingFin(g, P.trim, [c.x + x * R * 0.92, b.min.y + sz.y * 0.5, c.z], [0, x < 0 ? Math.PI : 0, 0.15], R * 0.9, R * 0.8);
  if (o >= 5) { const f = floaters(g, P, { r: R * 0.9, y: top + R * 0.35, n: 5, s: R * 0.08 }); f.position.x = c.x; }
  return g;
}
