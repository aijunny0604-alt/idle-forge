/* 2D용 단조 망치질: 발 딛기 → 골반 회전 → 척추 → 어깨 → 팔꿈치 → 손목 순서로 힘이 이어지는 전신 동작.
   u = 0..1 한 번 치기(반복 이음매 없음). 타격 = HIT */
import * as THREE from 'three';
export const HIT = 0.5;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
/* 주기적 단조 3차 보간(오버슛 없음). 키 = [시각, 값...] */
function track(keys) {
  const n = keys.length, at = i => { const k = keys[((i % n) + n) % n], w = Math.floor(i / n); return [k[0] + w, ...k.slice(1)]; };
  return (u) => {
    let i = n - 1; while (i >= 0 && keys[i][0] > u) i--;
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), h = c[0] - b[0], t = (u - b[0]) / h, out = [];
    for (let j = 1; j < b.length; j++) {
      const s0 = (b[j] - a[j]) / (b[0] - a[0]), s1 = (c[j] - b[j]) / h, s2 = (d[j] - c[j]) / (d[0] - c[0]);
      const m1 = s0 * s1 <= 0 ? 0 : 2 / (1 / s0 + 1 / s1), m2 = s1 * s2 <= 0 ? 0 : 2 / (1 / s1 + 1 / s2);
      const t2 = t * t, t3 = t2 * t;
      out.push((2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * h * m2);
    }
    return out;
  };
}
/* [시각, 골반Y회전, 골반 앞뒤, 골반 높이, 척추 숙임, 척추 비틀기, 고개 숙임] */
const BODY = track([
  [0.00, 0.10, 0.015, -0.035, 0.30, 0.10, 0.10],
  [0.16, -0.06, -0.010, -0.020, 0.16, -0.10, 0.16],
  [0.36, -0.22, -0.040, 0.000, -0.06, -0.30, 0.30],   // 힘 모으기: 뒷발로 무게, 가슴 열림, 시선은 쇠
  [0.44, -0.02, 0.005, -0.030, 0.10, -0.12, 0.22],   // 골반 먼저 출발
  [0.50, 0.18, 0.045, -0.075, 0.40, 0.20, 0.05],   // 타격
  [0.58, 0.16, 0.040, -0.060, 0.36, 0.17, 0.08],
  [0.76, 0.12, 0.022, -0.042, 0.31, 0.12, 0.10],
]);
/* 오른팔: 위팔 방향 xyz, 아래팔 방향 xyz (몸 기준: +X 왼쪽, +Y 위, +Z 앞) */
const ARM = track([
  [0.00, -0.22, -0.72, 0.62, 0.12, -0.12, 0.98],
  [0.16, -0.34, -0.25, 0.85, 0.02, 0.62, 0.72],
  [0.30, -0.42, 0.42, 0.62, -0.02, 0.96, -0.10],
  [0.37, -0.42, 0.62, 0.42, 0.02, 0.70, -0.70],
  [0.44, -0.36, 0.45, 0.78, 0.04, 0.93, 0.05],   // 팔꿈치가 앞서고 망치 머리는 뒤에 남음
  [0.50, -0.20, -0.50, 0.80, 0.14, -0.30, 0.95],
  [0.58, -0.21, -0.44, 0.84, 0.14, -0.10, 0.98],   // 튕김
  [0.76, -0.22, -0.66, 0.68, 0.13, -0.14, 0.98],
]);
const WRIST = track([[0, 0.05], [0.2, -0.10], [0.38, -0.45], [0.45, -0.60], [0.5, 0.50], [0.57, 0.08], [0.72, 0.12]]);
function swingLayer(R, u) {
  const [hy, hz, hd, sp, st, hn] = BODY(u), a = ARM(u), [w] = WRIST(u);
  R.ik = R.ik || { lock: 1, maxD: 0.6 };
  R.hipShift(0, hd, hz);
  R.rotBone('N_hips', Y, hy);
  R.rotBone('N_spine', X, sp * 0.35); R.rotBone('N_chest', X, sp * 0.35); R.rotBone('N_upperChest', X, sp * 0.3);
  R.rotBone('N_spine', Y, st * 0.4); R.rotBone('N_chest', Y, st * 0.6);
  R.rotBone('N_neck', X, hn * 0.4 - sp * 0.15); R.rotBone('N_head', X, hn * 0.6); R.rotBone('N_head', Y, -(hy + st) * 0.7);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', a[0], a[1], a[2]);
  aim(R, 'N_rightLowerArm', 'N_rightHand', a[3], a[4], a[5]);
  R.rotBone('N_rightHand', X, w);
  // 왼손: 집게로 쇠를 누름 — 타격 순간 살짝 튕김
  const j = Math.max(0, 1 - Math.abs(u - 0.53) / 0.06) * 0.05;
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.30, -0.80 + j, 0.52);
  aim(R, 'N_leftLowerArm', 'N_leftHand', -0.18, -0.22 + j * 2, 0.96);
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Quaternion();
function aim(R, bone, child, x, y, z) {
  const b = R.bone(bone), c = R.bone(child); if (!b || !c) return;
  R.rig.updateWorldMatrix(true, true); b.getWorldPosition(A); c.getWorldPosition(B); B.sub(A).normalize();
  R.rig.getWorldQuaternion(Q2); A.set(x, y, z).normalize().applyQuaternion(Q2);
  Q.setFromUnitVectors(B, A); b.parent.getWorldQuaternion(P);
  b.quaternion.premultiply(P.clone().invert().multiply(Q).multiply(P));
}

/** 표면 입히기용 자세: 팔을 비스듬히 벌려 몸통·치마와 겹치지 않게 */
export function aposeLayer(R) {
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.75, -0.66, 0.02); aim(R, 'N_rightLowerArm', 'N_rightHand', -0.72, -0.69, 0.05);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.75, -0.66, 0.02); aim(R, 'N_leftLowerArm', 'N_leftHand', 0.72, -0.69, 0.05);
}

const S = Math.sin, T = Math.PI * 2;
function trunk(R, lean, twist, yaw, drop, fwd, head) {
  R.hipShift(0, drop, fwd); R.rotBone('N_hips', Y, yaw);
  R.rotBone('N_spine', X, lean * 0.35); R.rotBone('N_chest', X, lean * 0.35); R.rotBone('N_upperChest', X, lean * 0.3);
  R.rotBone('N_spine', Y, twist * 0.5); R.rotBone('N_chest', Y, twist * 0.5); R.rotBone('N_neck', X, head * 0.4); R.rotBone('N_head', X, head * 0.6);
}
/* 대기: 숨(가슴→어깨 늦게)·무게 이동·고개 */
function idleLayer(R, u, p) {
  const b = S(u * T * 2), b2 = S(u * T * 2 - 0.7), s = S(u * T);
  R.hipShift(0.010 * s, -0.004 + 0.003 * b, 0); R.rotBone('N_hips', Z, 0.014 * s);
  R.rotBone('N_spine', Z, -0.022 * s); R.rotBone('N_chest', X, -0.018 * b); R.rotBone('N_upperChest', X, -0.02 * b);
  R.rotBone('N_leftShoulder', Z, 0.03 * b2); R.rotBone('N_rightShoulder', Z, -0.03 * b2);
  R.rotBone('N_leftUpperLeg', Z, -0.10); R.rotBone('N_rightUpperLeg', Z, 0.10);
  // 망치를 어깨에 걸침, 왼손은 허리
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.30, -0.86, 0.30 + 0.02 * b2); aim(R, 'N_rightLowerArm', 'N_rightHand', -0.34, 0.80 + 0.02 * b2, 0.42);
  R.rotBone('N_rightHand', X, -1.15); R.rotBone('N_rightHand', Z, 0.75);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.62, -0.74, -0.16); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.62, -0.60, 0.42);
  R.rotBone('N_head', X, 0.03 + 0.02 * S(u * T + 1)); R.rotBone('N_head', Y, 0.10 * S(u * T + 0.6)); R.rotBone('N_head', Z, 0.03 * S(u * T + 2));
}
/* 달구기: 집게로 쇠를 불 속에 넣고 뒤집어 가며 살핌, 오른손은 열기를 가림 */
function heatLayer(R, u) {
  const a = S(u * T), b = S(u * T * 2 + 0.5); R.ik = R.ik || { lock: 1, maxD: 0.6 };
  trunk(R, 0.42 + 0.03 * a, 0.18 + 0.04 * a, 0.12, -0.10 - 0.006 * b, 0.05 + 0.012 * a, -0.10);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.16, -0.72 + 0.03 * a, 0.68); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.10, -0.52 + 0.04 * a, 0.86);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.35, -0.55, 0.62); aim(R, 'N_rightLowerArm', 'N_rightHand', 0.35, 0.62 + 0.05 * b, 0.62);
  R.rotBone('N_leftHand', Z, 0.35 * S(u * T));
}
/* 담금질(한 번): 들어 올림 → 단호하게 꽂음 → 김에 고개를 돌리고 버팀 */
const QN = track([[0, 0.05, -0.02, 0.0, 0.04, 0], [0.22, -0.06, 0.0, 0.42, 0.10, 0], [0.40, 0.42, -0.10, -0.58, 0.05, 0.0], [0.55, 0.46, -0.115, -0.62, 0.0, 0.5], [0.85, 0.40, -0.10, -0.55, 0.02, 0.35], [0.999, 0.38, -0.095, -0.53, 0.03, 0.25]]);
function quenchLayer(R, u) {
  const [l, d, y, h, t] = QN(Math.min(Math.max(u, 0), 0.998)); R.ik = R.ik || { lock: 1, maxD: 0.6 };
  trunk(R, l, 0.1, 0.12, d, l * 0.12, h); R.rotBone('N_head', Y, -t);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.2, -0.45 + y * 0.6, 0.8); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.08, y, 0.85);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.45, -0.75, 0.2 + t * 0.4); aim(R, 'N_rightLowerArm', 'N_rightHand', 0.25, -0.2 + t, 0.8);
}
/* 완성(한 번): 몸을 낮췄다가 망치를 어깨 위로 치켜듦 */
const CH = track([[0, 0.12, -0.03, -0.72, 0.62, -0.1, 0.98, 0.1], [0.2, 0.30, -0.09, -0.8, 0.3, -0.6, 0.7, 0.2], [0.45, -0.12, 0.0, 0.85, 0.25, 0.98, -0.05, -0.22], [0.6, -0.08, -0.005, 0.70, 0.35, 0.95, 0.05, -0.15], [0.999, -0.09, -0.005, 0.73, 0.33, 0.96, 0.03, -0.16]]);
function cheerLayer(R, u) {
  const [l, d, uy, uz, ly, lz, h] = CH(Math.min(Math.max(u, 0), 0.998)); R.ik = R.ik || { lock: 1, maxD: 0.6 };
  trunk(R, l, -0.1, 0, d, 0, h);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.45, uy, uz); aim(R, 'N_rightLowerArm', 'N_rightHand', 0.0, ly, lz);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.55, -0.8, -0.1); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.35, -0.65, 0.55);
}
/* 걷기: 클립 위에 상체 반동만 더함 */
function walkLayer(R, u) { R.rotBone('N_spine', X, 0.05); R.rotBone('N_chest', Y, 0.05 * S(u * T)); R.rotBone('N_head', X, -0.02 + 0.015 * S(u * T * 2)); }
/* 집게로 달군 쇠를 들고 걷기: 왼팔은 쇠를 몸에서 멀리, 오른손은 망치를 늘어뜨림 */
function carryLayer(R, u) {
  walkLayer(R, u); const b = S(u * T * 2 + 0.6) * 0.03; R.rotBone('N_chest', Y, -0.14); R.rotBone('N_spine', X, -0.07);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.26, -0.68 + b, 0.62); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.02, 0.10 + b * 1.6, 1);
}
/* 손님 서 있기: 한 손은 허리띠, 한 손은 편히. 이따금 화덕 쪽을 봄 */
function standLayer(R, u) {
  const b = S(u * T * 2), b2 = S(u * T * 2 - 0.7), s = S(u * T); R.hipShift(0.012 * s, -0.004 + 0.003 * b, 0); R.rotBone('N_hips', Z, 0.02 + 0.014 * s); R.rotBone('N_spine', Z, -0.03 - 0.02 * s);
  R.rotBone('N_chest', X, -0.018 * b); R.rotBone('N_upperChest', X, -0.02 * b); R.rotBone('N_leftUpperLeg', Z, -0.06); R.rotBone('N_rightUpperLeg', Z, 0.06);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.24, -0.96, 0.02 + 0.02 * b2); aim(R, 'N_rightLowerArm', 'N_rightHand', -0.08, -0.96, 0.26);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.50, -0.84, -0.10); aim(R, 'N_leftLowerArm', 'N_leftHand', -0.60, -0.42, 0.62);
  R.rotBone('N_neck', X, -0.10); R.rotBone('N_head', X, -0.08 + 0.02 * S(u * T + 1)); R.rotBone('N_head', Y, 0.12 * S(u * T + 0.6)); R.rotBone('N_head', Z, 0.03 * S(u * T + 2));
}
/* 손님 걷기: 고개를 들고 */
function strollLayer(R, u) { R.rotBone('N_chest', Y, 0.05 * S(u * T)); R.rotBone('N_neck', X, -0.12); R.rotBone('N_head', X, -0.12 + 0.015 * S(u * T * 2)); }
/* 부위 나누기용 원화 밑그림: 팔은 몸에서 떼고 두 다리가 다 보이게, 성인 비율 */
function rigLayer(R) {
  R.rotBone('N_leftUpperLeg', Z, 0.07); R.rotBone('N_rightUpperLeg', Z, -0.07); const h = R.bone('N_head'); h && h.scale.setScalar(0.86);
  aim(R, 'N_rightUpperArm', 'N_rightLowerArm', -0.72, -0.72, -0.1); aim(R, 'N_rightLowerArm', 'N_rightHand', -0.62, -0.76, 0.2);
  aim(R, 'N_leftUpperArm', 'N_leftLowerArm', 0.72, -0.66, 0.35); aim(R, 'N_leftLowerArm', 'N_leftHand', 0.62, -0.5, 0.7);
}
export const LAYERS = { rigpose: rigLayer, stand: standLayer, stroll: strollLayer, carry: carryLayer, idle: idleLayer, swing: swingLayer, heat: heatLayer, quench: quenchLayer, cheer: cheerLayer, walk: walkLayer };
