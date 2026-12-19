/* =========================================================
   단조 무대 (직접 단조하기 전용)
   - 집중 모드: HUD를 부드럽게 숨기고 옅은 레터박스 + 얼굴·손·모루가 다 보이는 카메라
   - 살아 있는 쇠: 열 색(흰노랑 → 주황 → 빨강 → 식은 회색), 단계마다 막대 → 거친 판 → 무기 실루엣
   - 진짜 망치질: 판정 동안 망치를 들고(예비동작) 누르는 순간 내려친다(임팩트 → 반동)
   - 월드 판정: 미니게임 상태를 쇠 위의 빛 고리·빛 줄·자국·보석으로 그린다 (js/ui.js MGW 훅)
   점수 공식·범위는 그대로 (ui.js 미니게임이 점수를 내고, 여기서는 연출만)
   ========================================================= */
import * as THREE from 'three';
import { W, CAM, SPOT, camTo, shake, punch, startle, swing, toScreen } from './world.js';
import { forgeItemMesh, heatFx, forgeBar, outlineMat } from './equip/forgeitem.js';
import { toon, SPR } from './toon.js';
import { FX } from './fx.js';
import { SFX } from './audio.js';
import { MT, GM } from './data.js';
import { CH, CLIP } from './chars.js';
import { MGW, judgePop } from './ui.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 카메라: 리네 얼굴 + 손 + 모루가 모두 들어오는 컷 (머리 잘림 없음) ---------- */
Object.assign(CAM, {
  anvilF1: { pos: v3(-0.55, 1.62, 0.95), look: v3(-1.55, 1.26, -0.95), fov: 44 },    // 오른쪽 앞 3/4
  anvilF2: { pos: v3(-2.6, 1.62, 0.85), look: v3(-1.45, 1.26, -0.95), fov: 44 },    // 왼쪽 앞 3/4
  anvilF3: { pos: v3(-1.2, 2.0, 1.15), look: v3(-1.5, 1.2, -0.9), fov: 44 },    // 살짝 높은 정면: 쇠 모양이 잘 보임
  furnaceF: { pos: v3(-4.15, 1.42, -0.55), look: v3(-3.3, 0.98, -1.75), fov: 44 },  // 화덕 옆에서: 집게를 든 리네의 옆얼굴 + 불 속 쇠
  barrelF: { pos: v3(-3.55, 1.6, 2.75), look: v3(-3.3, 0.92, 0.42), fov: 40 },    // 물통 + 얼굴 + 손에 든 물건 (물통이 화면 아래를 덮지 않게 한 걸음 물러서)
  // 세로 화면(camTo가 자동으로 ...M 사용): 벽 밖으로 밀려나지 않게 방 앞쪽에서
  anvilF1M: { pos: v3(-1.0, 1.6, 1.0), look: v3(-1.5, 1.22, -0.9), fov: 44 },
  anvilF2M: { pos: v3(-2.0, 1.6, 1.0), look: v3(-1.5, 1.22, -0.9), fov: 44 },
  anvilF3M: { pos: v3(-1.45, 1.95, 1.1), look: v3(-1.5, 1.15, -0.9), fov: 44 },
  furnaceFM: { pos: v3(-3.55, 1.45, 0.05), look: v3(-3.2, 0.98, -1.6), fov: 44 },
  barrelFM: { pos: v3(-3.28, 1.6, 2.6), look: v3(-3.28, 0.95, 0.45), fov: 50 },
});
const STROKE_CAM = ['anvilF1', 'anvilF2', 'anvilF3'];
// 가열 자리: 화덕 앞 오른쪽, 집게가 불까지 닿는 거리 (main.js가 SPOT.furnace로 걸어감)
const HEAT_SPOT = v3(-3.02, 0, -1.4);
export const strokeCam = k => STROKE_CAM[k % 3];

/* ---------- 열 색 ---------- */
// [열, 바탕색, 발광색, 발광 세기] — 발광은 절제(눈부심 금지)
const HEAT = [
  [0.00, '#8f969e', '#000000', 0],
  [0.18, '#5e4a46', '#2a0600', 0.3],
  [0.38, '#b8402a', '#8a1804', 0.55],
  [0.60, '#f0702a', '#e04a10', 0.6],
  [0.80, '#ffb04a', '#ff8a20', 0.62],
  [1.00, '#ffe7a6', '#ffc060', 0.6],
].map(([h, c, e, i]) => [h, new THREE.Color(c), new THREE.Color(e), i]);
function heatColor(h, mat, steel) {
  h = clamp(h, 0, 1);
  if (steel && h < 0.38) {   // 식는 쇠: 강철 회색 위에 남은 열이 붉게 살짝 비침(검붉은 갈색 금지)
    const k = clamp((h - 0.1) / 0.28, 0, 1), kk = k * k;
    mat.color.copy(steel).lerp(HEAT[2][1], kk * 0.7);
    mat.emissive.copy(HEAT[2][2]); mat.emissiveIntensity = 0.5 * kk;
    return;
  }
  let i = 0; while (i < HEAT.length - 2 && h > HEAT[i + 1][0]) i++;
  const a = HEAT[i], b = HEAT[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  mat.color.copy(a[1]).lerp(b[1], t);
  if (i === 0 && steel) mat.color.copy(steel).lerp(b[1], t);   // 다 식으면 금속 본래 색
  mat.emissive.copy(a[2]).lerp(b[2], t);
  mat.emissiveIntensity = lerp(a[3], b[3], t);
}

/** 불똥: 작은 입자만(섬광·큰 글로우 없음 — 눈부심 금지) */
function sparks(p, n, power, hot) { FX.sparksOnly(p, n, 0.7 + power * 0.5); }

const UPRIGHT = new Set(['crown', 'helm', 'armor']);
const LONG = new Set(['sword', 'great', 'spear', 'rapier']);   // 길고 가는 날: 모루 위에서 조금 크게(잘 보이게)
const BLADED = new Set(['dagger', 'sword', 'great', 'rapier']);   // 모루 위엔 날 + 슴베만(자루·가드는 마무리 때)

/* ---------- 상태 ---------- */
const S = {
  on: false, m: null, sel: null, heat: 0, cool: 0, stage: 0, k: 0,
  rig: null, act: null, phase: 'idle', raise: 0, hold: 0, strikeQ: null, impactAt: null,
  sq: 0, sqV: 0, tilt: 0, slideTo: null, ind: null, kind: null, st: {}, settle: null, t: 0,
};
export const CS = S;
// 모루 위 타격점(망치 머리가 떨어지는 곳)과 쇠 길이
const SPAN = 0.42;
function strikePoint() {
  const a = W.room?.anvilTop || v3(-1.5, 0.86, -0.7);
  return v3(a.x - 0.07, a.y + 0.035, a.z - 0.05);
}

/* ---------- 집중 모드 ---------- */
let lbox = null, ffT = 0;
export function focus(on) {
  clearTimeout(ffT);
  if (!lbox) { lbox = document.createElement('div'); lbox.id = 'lbox'; lbox.innerHTML = '<i></i><i></i>'; document.body.appendChild(lbox); }
  document.body.classList.add('ffT');
  if (on) { document.body.classList.add('forgeFocus'); }
  else { document.body.classList.remove('forgeFocus'); ffT = setTimeout(() => document.body.classList.remove('ffT'), 700); }
}

/* ---------- 쇠 만들기 ----------
   4단계: 막대(모따기 사각 봉) → 뽑아 늘인 판(끝이 가늘어짐) → 덜 편 날(완성 모델을 짧고 두껍게) → 완성 모델의 쇠 부분
   모두 실제 모델 재질(맵·노멀) 위에 달군 쇠 셰이더(js/equip/forgeitem.heatFx): 가운데 주황·노랑 → 가장자리·끝 검붉게 */
function buildMetal(sel) {
  const g = new THREE.Group(), r = new THREE.Group(); g.add(r);
  r.rotation.set(-Math.PI / 2, 0, Math.PI / 2);   // 물건 공간(+Y 길이, +Z 두께) → 모루 위에 눕힘(길이 = 월드 X)
  const fx = heatFx(S.heat || 0.25);
  // 최종 모양: 실제 무기 모델(Sketchfab GLB / forgeart)의 쇠 부분만 — 손잡이·가드·보석은 마무리 때 붙는다
  const fin = forgeItemMesh({ ...sel, g: 0 }, { parts: 'metal', hot: fx }), sz = fin.userData.size, full = fin.userData.fullSize || sz;
  const up = UPRIGHT.has(sel.bp), bladed = BLADED.has(sel.bp);   // 왕관·투구·갑옷은 모루 위에 세워서
  // 크기: 자루까지 포함한 완성품 크기 기준(도끼 머리만 모루를 덮지 않게). 날은 자루가 빠진 만큼 조금 크게
  const L = SPAN * (LONG.has(sel.bp) ? 1.12 : 1), sc = up ? 0.25 / Math.max(full.x, full.y, full.z, 0.01) : L / Math.max(full.x, full.y, 0.01) * (bladed ? 1.22 : 1);
  const thick = sel.bp === 'rapier' && !up ? [1.25, 1.3] : [1, 1];   // [날 폭, 두께] (물건 공간 X, Z) — 세검만 조금 굵게(모루 위에서 바늘처럼 안 보이게)
  fin.scale.set(sc * thick[0], sc, sc * thick[1]);
  fin.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // 처음 막대 / 뽑아 늘인 판: 최종 실루엣 크기를 따라감
  const fw = Math.max(0.05, Math.min(0.24, sz.x * sc * thick[0])), fl = Math.max(0.12, sz.y * sc), blade = !up && sel.bp !== 'horseshoe';
  const bar = forgeBar(fx, { len: 0.3, w: 0.062, th: 0.05, r: 0.0055, dent: 0.0014, seed: 2 });
  const blank = sel.bp === 'horseshoe'   // 말편자: 구부리기 전 길게 늘인 납작 막대
    ? forgeBar(fx, { len: 0.4, w: 0.048, th: 0.03, r: 0.005, taper: 0.12, tipLen: 0.15, dent: 0.002, seed: 5 })
    : forgeBar(fx, { len: lerp(0.3, fl, 0.82), w: lerp(0.062, fw, 0.6), th: 0.027, r: 0.004, taper: blade ? 0.62 : 0.15, tipLen: blade ? 0.32 : 0.2, dent: 0.0026, seed: 5 });
  const rough = roughOf(sel, fin, sc, fx, up);   // 2단계: 반쯤 두드린 모양(완성품을 닮은 미완성)
  const stages = [bar, blank, rough, fin];
  const rUp = new THREE.Group(); g.add(rUp); rUp.position.y = sz.y * sc * 0.5 - 0.025;
  stages.forEach((s, i) => { s.visible = i === 0; (up && i >= 2 ? rUp : r).add(s); });
  centerOn(fin, up);   // 손잡이를 뺀 쇠 부분이 모루 가운데(망치 아래)에 오게 (도끼 머리가 모루 끝에 걸리지 않게)
  alignTo(rough, fin, up);
  if (!up) { alignTo(blank, fin, false); alignTo(bar, fin, false); }
  g.userData = { r, mat: fx.drive, fx, stages, steel: new THREE.Color(sel.metal === 'scrap' ? '#7e7870' : (MT[sel.metal]?.c?.[1] || '#9aa0a8')).lerp(new THREE.Color('#ffffff'), fin.userData.sf ? 0.3 : 0.1), L };   // 식으면 금속 본래 색(GLB 베이크 맵은 어두워서 조금 밝게)
  return g;
}
/** 2단계 모양: 물건마다 '만드는 중'으로 읽히게
   말편자 = 반쯤 구부린 막대(호가 넓고 얕다) · 투구 = 막 오목하게 올리기 시작한 접시 · 왕관 = 뿔이 덜 솟은 고리
   그 밖 = 완성 실루엣을 조금 짧고 넓고 두껍게(덜 펴진 쇠) */
function roughOf(sel, fin, sc, fx, up) {
  const bp = sel.bp;
  const ol = () => {};   // 달군 쇠엔 만화 외곽선 없음
  if (bp === 'horseshoe') {   // 같은 길이의 쇠를 절반만 구부린 호 (모따기 사각 단면)
    const g = new THREE.Group(), R = 0.15 * 1.5, arc = Math.PI * 1.4 / 1.5;
    const geo = fx.track(new THREE.TorusGeometry(R, 0.024, 6, 40, arc)); geo.scale(1, 1, 0.55);
    { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 0.6); }   // 호 길이·관 둘레 비율 맞춤(결이 나뭇결처럼 늘어나지 않게)
    const m = new THREE.Mesh(geo, fx.matFor(geo));
    m.rotation.z = Math.PI / 2 - arc / 2; m.castShadow = true; ol(m, 0.004); g.add(m);
    g.scale.set(sc * 0.92, sc * 0.92, sc * 1.1); return g;
  }
  if (bp === 'helm') {   // 둥글게 올리기 시작한 얕은 접시
    const g = new THREE.Group();
    const geo = fx.track(new THREE.SphereGeometry(0.29, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.32));
    const m = new THREE.Mesh(geo, fx.matFor(geo, { side: THREE.DoubleSide }));
    m.castShadow = true; ol(m, 0.006); g.add(m);
    const lg = fx.track(new THREE.CylinderGeometry(0.245, 0.255, 0.035, 24, 1, true));
    const lip = new THREE.Mesh(lg, m.material); lip.position.y = 0.144; ol(lip, 0.006); g.add(lip);
    g.scale.setScalar(sc); return g;
  }
  const r = fin.clone(true);
  if (bp === 'crown') r.scale.set(sc * 1.04, sc * 0.55, sc * 1.04);
  else if (up) r.scale.set(sc * 1.08, sc * 0.72, sc * 1.08);
  else r.scale.set(fin.scale.x * 1.06, sc * 0.86, fin.scale.z * 1.18);
  return r;
}
const _ba = new THREE.Box3(), _bb = new THREE.Box3(), _bc = new THREE.Vector3(), _bd = new THREE.Vector3();
/** 2단계 모양을 완성품 자리에 맞춘다 (세우는 물건은 바닥을, 눕히는 물건은 가운데를) */
function alignTo(o, fin, up) {
  const root = fin.parent; root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = (obj, b) => { b.makeEmpty(); obj.traverse(m => { if (m.isMesh && m.visible !== false && !m.userData.isOutline) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } }); return b; };
  const vis = o.visible; o.visible = true;
  box(fin, _ba); box(o, _bb); o.visible = vis;
  _ba.getCenter(_bc); _bb.getCenter(_bd);
  const d = _bc.sub(_bd);
  if (up) d.y = _ba.min.y - _bb.min.y;
  o.position.add(d);
}
function centerOn(o, up) {
  const root = o.parent; root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), b = new THREE.Box3();
  o.traverse(m => { if (m.isMesh && m.visible && !m.userData.isOutline) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } });
  if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3());
  if (up) { o.position.x -= c.x; o.position.z -= c.z; } else { o.position.x -= c.x; o.position.y -= c.y; }
}
function setStage(i) {
  const u = S.m.userData; S.stage = clamp(i, 0, 3);
  u.stages.forEach((s, j) => s.visible = j === S.stage);
}

/** 가열 시작: 화덕 속에 막대를 넣어 둔다 */
export function begin(sel, stage = 0) {   // stage 3 = 도제가 모양을 잡아 둔 반제품(마무리용)
  end(true);
  S.on = true; S.sel = sel; S.heat = 0.25; S.cool = 0; S.k = 0; S.tilt = 0; S.sq = 0; S.sqV = 0;
  S.quenching = false; S.dip = null; S.tmp = null;   // 지난 담금질·뜨임 상태가 남으면 다음 단조의 쇠가 처음부터 식어 버렸음
  S.m = buildMetal(sel); setStage(stage);
  const fp = W.firePos || v3(-3.7, 0.5, -2.05);
  // 리네는 화덕 앞 옆자리에서 집게로 쇠를 불 속에 넣고 있다 (카메라는 옆얼굴 쪽)
  SPOT.furnace.p.copy(HEAT_SPOT); SPOT.furnace.r = Math.atan2(fp.x - HEAT_SPOT.x, fp.z - HEAT_SPOT.z) + 0.6;
  const dir = v3(HEAT_SPOT.x - fp.x, 0, HEAT_SPOT.z - fp.z).normalize();
  S.m.position.set(fp.x + dir.x * 0.16, W.street ? fp.y - 0.1 : fp.y - 0.07, fp.z + dir.z * 0.16);
  S.m.rotation.y = Math.atan2(-dir.z, dir.x);   // 쇠 길이(로컬 X)가 리네 쪽을 향하게
  S.inFire = dir;
  W.scene.add(S.m);
  S.rig = W.smith?.rig || null;
  if (!S.tongs) S.tongs = buildTongs();
  W.scene.add(S.tongs); S.tongs.visible = false;
  MGW.on = onMg; MGW.dieg = false;
  focus(true);
}
/** 집게: 손에서 불 속 쇠 끝까지 두 가닥 */
function buildTongs() {
  const g = new THREE.Group(), mat = new THREE.MeshToonMaterial({ color: '#3a3330' });
  for (let i = 0; i < 2; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 1, 6), mat); c.castShadow = true; g.add(c); }
  return g;
}
const _h = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);
function tickTongs() {
  const T = S.tongs, sm = W.smith;
  if (!T || !S.inFire || !sm?.P?.arms?.[1]?.hand || S.m.parent !== W.scene) { if (T) T.visible = false; return; }
  sm.P.arms[1].hand.getWorldPosition(_h);
  _e.copy(S.m.position).addScaledVector(S.inFire, 0.12); _e.y += 0.02;   // 쇠의 리네 쪽 끝
  const d = _n.subVectors(_e, _h), len = d.length();
  if (len > 1.4 || len < 0.1) { T.visible = false; return; }
  T.visible = true;
  const side = _cp.crossVectors(d, _y).normalize().multiplyScalar(0.012);
  _q.setFromUnitVectors(_y, d.clone().normalize());
  T.children.forEach((c, i) => { c.quaternion.copy(_q); c.scale.set(1, len, 1); c.position.copy(_h).addScaledVector(d, 0.5).addScaledVector(side, i ? 1 : -1); });
}
/** 집게로 들고 이동 (왼손) */
export function carry(smith) {
  if (!S.m) return;
  S.inFire = null; if (S.tongs) S.tongs.visible = false;
  const hand = smith.P.arms[1].hand;
  S.m.removeFromParent(); hand.add(S.m);
  S.m.position.set(0, -0.08, 0.12); S.m.rotation.set(0, 0, 0); S.m.scale.setScalar(1);
  S.m.userData.r.rotation.set(Math.PI / 2, 0, 0);
  S.slideTo = null;
}
/** 모루 위에 올려놓기 */
export function place() {
  if (!S.m) return;
  S.inFire = null; if (S.tongs) S.tongs.visible = false;
  S.m.removeFromParent(); W.scene.add(S.m);
  S.m.rotation.set(0, 0, 0); S.m.userData.r.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  const p = strikePoint(); S.m.position.set(p.x, p.y, p.z); S.cool = 1;
}
export const setHeat = h => { S.heat = clamp(h, 0, 1); };

/* ---------- 망치 애니메이션 제어 ---------- */
const TOP = () => (CLIP.swing === 'Hammer_Strike' ? 0.2 : (CH.swingTop ?? 0.4) - 0.01);
const HIT = () => (CLIP.swing === 'Hammer_Strike' ? 0.28 : (CH.swingHit ?? 0.8));
function raiseStart() {
  if (!S.rig) return;
  S.act = S.rig.play('swing', { speed: 0, from: 0, fade: 0.2 });
  if (S.act) { S.act.timeScale = 0; S.act.time = 0; }
  S.phase = 'raise'; S.raise = 0;
}
function strike(q) {
  S.strikeQ = q;
  if (!S.rig || !S.act) { S.phase = 'proc'; swing(W.smith).then(() => impact(q)); return; }   // 절차 모델 폴백
  const t = S.act.time, hit = HIT();
  S.act.timeScale = Math.max(1, (hit - t) / 0.085);   // 들고 있던 자리에서 ~0.08초 만에 내려침
  S.phase = 'strike';
}

/* ---------- 타격 ---------- */
let pulse = null;
function impact(q) {
  const perfect = q >= 0.95, good = q >= 0.65;
  const p = hitPos();
  W.hitstop = perfect ? 0.1 : good ? 0.065 : 0.03;          // 짧은 히트스톱
  sparks(p, perfect ? 34 : good ? 20 : 7, perfect ? 1.15 : good ? 0.85 : 0.5, S.heat > 0.55);
  if (perfect) FX.shockwave(p.clone().add(v3(0, 0.004, 0)), '#ffd9a0', 0.42);
  if (good) FX.light(p.clone().add(v3(0, 0.15, 0)), '#ffa040', perfect ? 0.7 : 0.35, 0.14, 1.8);
  SFX.clank(perfect ? 1.15 : good ? 0.85 : 0.45);
  punch(perfect ? 0.07 : good ? 0.045 : 0.02); shake(perfect ? 0.045 : good ? 0.025 : 0.01); startle(good ? 1 : 0.5);
  // 쇠: 찌그러짐(품질만큼) → 다음 모양으로, 빗맞으면 살짝 비뚤어짐
  S.sq = perfect ? 0.34 : good ? 0.24 : 0.12; S.sqV = 0;
  if (!good) S.tilt += (Math.random() < 0.5 ? -1 : 1) * 0.07; else S.tilt *= perfect ? 0.2 : 0.55;
  setStage(S.k + 1);
  S.heat = Math.max(0.2, S.heat - 0.035);
  const s = toScreen(p.clone().add(v3(0.12, 0.22, 0))); judgePop(s.x, s.y, q);
  pulse = { t: 0, q };
  S.phase = 'recoil';
  zoomOut(0.5);
}

/* ---------- 판정 동안 카메라를 쇠 쪽으로 살짝 당긴다 (천천히 들어갔다 천천히 나옴) ---------- */
let zoomT = 0;
function zoomIn() {
  clearTimeout(zoomT);
  const c = W.cam; if (!c || !S.m) return;
  if (!S.zoom || S.zoom.name !== c.name) S.zoom = { name: c.name, pos: c.tPos.clone(), look: c.tLook.clone(), fov: c.tFov };
  const z = S.zoom, tgt = strikePoint();
  c.tPos.copy(z.pos).lerp(tgt, 0.3); c.tLook.copy(z.look).lerp(tgt, 0.55); c.tFov = z.fov * 0.9;
}
function zoomOut(delay = 0) {
  clearTimeout(zoomT);
  const go = () => { const c = W.cam, z = S.zoom; S.zoom = null; if (!z || !c || c.name !== z.name) return; c.tPos.copy(z.pos); c.tLook.copy(z.look); c.tFov = z.fov; };
  if (delay) zoomT = setTimeout(go, delay * 1000); else go();
}
/** 완성 직후: 다 두드린 물건을 가까이서 한 번 보여 준다 */
function showcaseShot() {
  const c = W.cam; if (!c || !S.m) return;
  const a = S.m.position.clone(); a.y += UPRIGHT.has(S.sel?.bp) ? 0.1 : 0.03;
  const base = S.zoom || { pos: c.tPos }, back = v3(base.pos.x - a.x, 0, base.pos.z - a.z).normalize();
  const up = UPRIGHT.has(S.sel?.bp), por = innerWidth < innerHeight;
  c.tLook.copy(a).add(v3(0, 0.2, 0)); c.tPos.copy(a).addScaledVector(back, up ? 1.2 : 1.1).add(v3(0, (up ? 0.52 : 0.5) + (por ? 0.15 : 0), 0)); c.tFov = 38;
  if (por) c.tLook.y += 0.12;   // 세로: 물건을 화면 아래쪽 1/3에, 위로 리네 얼굴
}
function hitPos() {   // 자국·보석 홈은 집게로 망치 아래까지 끌어오므로 언제나 망치가 떨어지는 곳
  return strikePoint();
}
/** 쇠 위 한 점(u,v)이 망치 아래에 오도록 쇠를 민다 */
function bringUnder(u, v) {
  const sp = strikePoint(), L = S.m.userData.L * 0.8;
  S.slideTo = v3(sp.x - (u - 0.5) * L, sp.y, sp.z - v * 0.035);
}
/** 쇠 위의 점 (u: 화면 왼→오 0..1, v: 앞뒤 -1..1) */
function metalPoint(u, v) {
  const m = S.m.position, L = S.m.userData.L * 0.8;
  return v3(m.x + (u - 0.5) * L, m.y + 0.03 * (S.stage >= 1 ? 0.8 : 1), m.z + v * 0.035);
}

/* ---------- 월드 판정 표시 ----------
   도형 대신 셰이더 한 장씩: 황동 눈금 다이얼 · 불씨 구간(부드러운 가장자리) · 광낸 고리 · 단조 레일
   - 반지름·폭은 유니폼만 바꾼다(프레임마다 지오메트리·재질 새로 만들지 않음)
   - 발광 절제: 알파·밝기를 낮게, 넓은 글로우 대신 가는 선 + 짧은 후광 */
const IND_HEAD = `
varying vec2 vUv;
vec4 acc;
void over(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc.rgb = c * a + acc.rgb * (1.0 - a); acc.a = a + acc.a * (1.0 - a); }
float line(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d)); }
vec3 sr(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
`;
const IND_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// 원형: uMode 0 = 망치질 고리, 1 = 판금 자국 과녁, 2 = 타격 순간 불꽃 고리
const RING_FRAG = `
uniform float uMode, uR, uT, uTol, uNear, uTime, uQ;
${IND_HEAD}
void main() {
  acc = vec4(0.0);
  vec2 p = vUv * 2.0 - 1.0; float r = length(p), aa = fwidth(r) * 1.3, ang = atan(p.y, p.x);
  vec3 brass = sr(230.0, 200.0, 138.0), brassD = sr(150.0, 112.0, 56.0), ember = sr(255.0, 138.0, 52.0), warm = sr(255.0, 206.0, 140.0), cream = sr(255.0, 244.0, 222.0), ink = sr(14.0, 9.0, 6.0);
  if (uMode < 0.5) {
    // 허용 범위: 어두운 호박색 띠 + 가운데(완벽) 따뜻한 불씨 — 가장자리가 부드럽게 사라짐
    float dt = r - uT;
    over(ember, 0.30 * exp(-pow(dt / max(uTol, 1e-3), 2.0) * 2.2) * (0.85 + 0.15 * uNear));
    over(warm, (0.26 + 0.2 * uNear) * exp(-pow(dt / max(uTol * 0.45, 1e-3), 2.0) * 2.0));
    over(brass, 0.32 * (line(dt - uTol, 0.0022, aa) + line(dt + uTol, 0.0022, aa)));   // 허용 범위 가장자리: 아주 옅은 금선
    // 과녁: 새긴 황동 베젤(그림자 + 금선 두 줄) + 바깥 가는 눈금 48개(4개마다 긴 눈금)
    over(ink, 0.5 * line(dt - 0.006, 0.012, aa));
    over(brass, (0.8 + 0.18 * uNear) * line(dt + 0.006, 0.004, aa));
    over(brassD, 0.85 * line(dt - 0.007, 0.0022, aa));
    float n = 48.0, f = ang / 6.2831853 * n, id = floor(f + 0.5), fd = abs(f - id) * 6.2831853 * r / n;
    float major = step(mod(id, 4.0), 0.5), r0 = uT + 0.026, len = mix(0.022, 0.048, major);
    float tk = line(fd, mix(0.0028, 0.0042, major), fwidth(fd) * 1.3) * step(r0, r) * (1.0 - smoothstep(r0 + len - aa, r0 + len, r));
    over(brass, mix(0.5, 0.85, major) * tk);
    // 안쪽 짧은 눈금(8개)
    float f2 = ang / 6.2831853 * 8.0, fd2 = abs(f2 - floor(f2 + 0.5)) * 6.2831853 * r / 8.0;
    over(brassD, 0.6 * line(fd2, 0.0025, fwidth(fd2) * 1.3) * step(uT - 0.05, r) * step(r, uT - 0.022));
    // 줄어드는 고리: 가는 크림색 심 + 짧은 불씨 후광 (겹치면 따뜻하게)
    float dr = r - uR, vis = step(0.003, uR);
    over(mix(ember, warm, uNear), vis * (0.26 + 0.1 * uNear) * exp(-pow(dr / 0.028, 2.0)));
    over(mix(warm, cream, uNear), vis * 0.95 * line(dr, 0.0042, aa));
  } else if (uMode < 1.5) {
    // 판금 자국: 숨쉬는 붉은 불씨 + 네 방향 황동 조준 눈금
    float pul = 0.62 * uR, dr = r - pul;
    over(sr(220.0, 70.0, 40.0), 0.34 * exp(-pow(dr / 0.16, 2.0)));
    over(sr(255.0, 196.0, 140.0), 0.55 * exp(-pow(r / 0.2, 2.0)));
    over(sr(255.0, 122.0, 80.0), 0.92 * line(dr, 0.03, aa));
    float a4 = abs(fract(ang / 1.5707963 + 0.5) - 0.5) * 1.5707963 * r;
    over(brass, 0.85 * line(a4, 0.018, fwidth(a4) * 1.3) * step(0.8, r) * step(r, 0.98));
  } else {
    // 타격 순간: 짧고 또렷한 고리 하나 + 가운데 작은 불꽃 (0.3초)
    float k = uR, e = 1.0 - pow(1.0 - k, 3.0), fade = 1.0 - k;
    vec3 c = mix(sr(190.0, 192.0, 198.0), mix(warm, cream, step(0.95, uQ)), step(0.6, uQ));
    float rr = mix(0.18, 0.92, e);
    over(c, fade * 0.9 * line(r - rr, mix(0.012, 0.004, k), aa));
    over(ember, fade * 0.25 * exp(-pow((r - rr) / 0.06, 2.0)) * step(0.6, uQ));
    float st = abs(p.x * p.y) * 40.0 + r * 3.0;
    over(cream, fade * fade * 0.8 * exp(-st * st * 0.5) * step(0.6, uQ) * (1.0 - smoothstep(0.0, 0.5, r)));
  }
  gl_FragColor = vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
  #include <colorspace_fragment>
}`;
// 레일: 날 세우기(쇠를 따라 열이 차오름) · 보석 물리기(황동 홈)
const BAR_FRAG = `
uniform float uMode, uX, uC, uHw, uOn, uL, uW, uH, uTime;
${IND_HEAD}
void main() {
  acc = vec4(0.0);
  float px = vUv.x * uW - (uW - uL) * 0.5, py = (vUv.y - 0.5) * uH, t = px / uL;
  float ax = fwidth(px) * 1.3, ay = fwidth(py) * 1.3;
  vec3 brass = sr(230.0, 200.0, 138.0), brassD = sr(150.0, 112.0, 56.0), ember = sr(255.0, 138.0, 52.0), warm = sr(255.0, 206.0, 140.0), cream = sr(255.0, 244.0, 222.0), ink = sr(14.0, 9.0, 6.0);
  float inL = step(0.0, t) * step(t, 1.0);
  float isSet = step(0.5, uMode);
  vec3 zc = mix(ember, sr(255.0, 196.0, 90.0), isSet);
  // 구간 빛: 부드러운 기둥 (좋음 = 어두운 호박, 완벽 = 따뜻한 불씨)
  float zx = (abs(t - uC) - uHw) * uL, zxc = (abs(t - uC) - uHw * 0.45) * uL;
  over(zc, 0.45 * (1.0 - smoothstep(-0.006, 0.004, zx)) * exp(-pow(py / 0.026, 2.0)));
  over(mix(warm, sr(255.0, 226.0, 150.0), isSet), 0.62 * (1.0 - smoothstep(-0.004, 0.003, zxc)) * exp(-pow(py / 0.012, 2.0)) * (0.85 + 0.15 * sin(uTime * 3.2)));
  // 단조 레일: 어두운 강철 + 윗면 빛줄 + 테두리
  float rh = 0.006;
  over(ink, 0.7 * line(py, rh + 0.0014, ay) * step(-0.002, t) * step(t, 1.002));
  vec3 steel = mix(sr(30.0, 32.0, 36.0), sr(150.0, 154.0, 160.0), pow(smoothstep(-rh, rh, py), 1.6));
  over(steel, 0.88 * line(py, rh, ay) * inL);
  // 레일 속 불씨 상감: 구간 = 호박색, 가운데(완벽) = 따뜻한 금빛 (가장자리 부드럽게)
  float zin = 1.0 - smoothstep(-0.008, 0.0, zx), zcin = 1.0 - smoothstep(-0.006, 0.0, zxc);
  float rail = line(py, rh * 0.7, ay) * inL;
  over(mix(sr(150.0, 58.0, 24.0), sr(196.0, 140.0, 52.0), isSet), 0.85 * zin * rail);
  over(mix(sr(255.0, 182.0, 96.0), sr(255.0, 222.0, 140.0), isSet), 0.9 * zcin * rail * (0.88 + 0.12 * sin(uTime * 3.2)));
  // 끝마개(황동)
  float cap = step(abs(py), rh * 2.2) * (step(-0.025, t) * step(t, 0.0) + step(1.0, t) * step(t, 1.025));
  over(mix(brassD, brass, smoothstep(-rh * 2.0, rh * 2.0, py)), 0.9 * cap);
  // 눈금: 레일 위 (20칸, 5칸마다 길게)
  float f = t * 20.0, id = floor(f + 0.5), fd = abs(f - id) / 20.0 * uL, mj = step(mod(id, 5.0), 0.5);
  float tl = mix(0.006, 0.012, mj), y0 = rh + 0.004;
  over(mix(brassD, brass, mj), 0.7 * line(fd, 0.0011, ax) * step(y0, py) * step(py, y0 + tl) * step(-0.001, t) * step(t, 1.001));
  // 캘리퍼(구간 양 끝 황동 집게)
  float jx = min(abs((t - (uC - uHw)) * uL), abs((t - (uC + uHw)) * uL));
  over(brass, 0.92 * line(jx, 0.0011, ax) * step(abs(py), 0.017));
  float jin = step(uC - uHw, t) * step(t, uC + uHw) * step(min(abs((t - (uC - uHw)) * uL), abs((t - (uC + uHw)) * uL)), 0.006);
  over(brass, 0.92 * jin * line(abs(py) - 0.017, 0.0011, ay));
  if (isSet < 0.5) {
    // 쇠를 따라 차오르는 열: 끝으로 갈수록 밝은 불씨, 지나치면 붉게
    float x = uX, over_ = step(uC + uHw, x);
    float on = step(t, x) * step(0.0, t);
    vec3 hc = mix(sr(110.0, 34.0, 22.0), mix(sr(244.0, 169.0, 72.0), sr(226.0, 70.0, 40.0), over_), smoothstep(x - 0.4, x, t));
    over(hc, 0.92 * on * line(py, rh * 0.62, ay));
    float hd = length(vec2((t - x) * uL, py));
    over(ember, step(0.002, x) * (0.28 + 0.2 * uOn) * exp(-pow(hd / 0.016, 2.0)));
    over(cream, step(0.002, x) * 0.95 * (1.0 - smoothstep(0.0042, 0.0042 + ax, hd)));
  }
  gl_FragColor = vec4(acc.rgb / max(acc.a, 1e-4), acc.a);
  #include <colorspace_fragment>
}`;
function indShader(frag, uniforms) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: IND_VERT, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
}
function buildInd() {
  const g = new THREE.Group(); g.renderOrder = 30;
  const quad = mat => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.renderOrder = 30; m.frustumCulled = false; g.add(m); return m; };
  const u = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const I = {
    g,
    ring: quad(indShader(RING_FRAG, u({ uMode: 0, uR: 0, uT: 0.3, uTol: 0.05, uNear: 0, uTime: 0, uQ: 0 }))),
    bar: quad(indShader(BAR_FRAG, u({ uMode: 0, uX: 0, uC: 0.5, uHw: 0.05, uOn: 0, uL: 0.3, uW: 0.34, uH: 0.1, uTime: 0 }))),
    gem: null,
  };
  const gc = GM[S.sel?.gem]?.c?.[1] || '#ff5a7a';
  // 보석: 브릴리언트 컷(테이블·크라운·파빌리온 면이 각지게 보이도록 flatShading)
  const cut = [new THREE.Vector2(0, -0.042), new THREE.Vector2(0.034, -0.002), new THREE.Vector2(0.034, 0.003), new THREE.Vector2(0.022, 0.016), new THREE.Vector2(0, 0.016)];
  I.gem = new THREE.Mesh(new THREE.LatheGeometry(cut, 8), new THREE.MeshStandardMaterial({ color: gc, emissive: gc, emissiveIntensity: 0.22, roughness: 0.18, metalness: 0.25, flatShading: true }));
  W.scene.add(I.gem);
  W.scene.add(g);
  return I;
}
function hideInd() {
  if (!S.ind) return;
  S.ind.ring.visible = S.ind.bar.visible = false;
  S.ind.gem.visible = false;
}
const _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _up = new THREE.Vector3(0, 1, 0), _cp = new THREE.Vector3();
function faceTilt(obj, pos) {   // 위와 카메라 사이를 향하게(쇠 위에 놓인 듯 + 잘 읽히게)
  _cp.copy(W.camera.position).sub(pos).normalize();
  _n.copy(_up).multiplyScalar(0.55).addScaledVector(_cp, 0.45).normalize();
  obj.quaternion.setFromUnitVectors(_z, _n);
}
const _bx = new THREE.Vector3(1, 0, 0), _by = new THREE.Vector3(), _bm = new THREE.Matrix4();
function barTilt(obj, pos) {   // 레일: 길이 방향 = 쇠 길이 방향(월드 X), 면은 위와 카메라 사이
  _cp.copy(W.camera.position).sub(pos).normalize();
  _n.copy(_up).multiplyScalar(0.55).addScaledVector(_cp, 0.45);
  _n.addScaledVector(_bx, -_n.dot(_bx)).normalize();
  _by.crossVectors(_n, _bx);
  obj.quaternion.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _n));
}
/** 지금 모양(단계)의 앞쪽 가장자리 월드 z — 단계마다 한 번 재서 쇠 위치에 더한다 */
function frontZ() {
  const u = S.m.userData, k = 'fz' + S.stage;
  if (u[k] == null) { S.m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(u.stages[S.stage]); u[k] = b.isEmpty() ? 0.04 : b.max.z - S.m.position.z; }
  return S.m.position.z + u[k];
}
function drawInd(dt) {
  if (!S.ind) S.ind = buildInd();
  const I = S.ind; hideInd();
  const R = I.ring.material.uniforms, B = I.bar.material.uniforms;
  R.uTime.value = B.uTime.value = S.t;
  // 타격 순간 불꽃 고리 (0.3초)
  if (pulse && pulse.t < 0.3 && MGW.dieg) {
    const p = strikePoint(); I.g.position.copy(p).add(v3(0, 0.014, 0)); faceTilt(I.g, p);
    I.ring.visible = true; I.ring.position.set(0, 0, 0); I.ring.scale.setScalar(0.24);
    R.uMode.value = 2; R.uR.value = pulse.t / 0.3; R.uQ.value = pulse.q;
    return;
  }
  if (!MGW.dieg || !S.kind || S.phase === 'recoil' && !S.st.keep) return;
  const st = S.st, R0 = 0.24;
  if (S.kind === 'dent' ? st.u == null : S.kind === 'ring' ? st.target == null : st.c == null) return;   // 첫 상태가 오기 전
  const L = S.m.userData.L * 0.8;
  if (S.kind === 'ring') {
    const p = strikePoint(); I.g.position.copy(p).add(v3(0, 0.012, 0)); faceTilt(I.g, p);
    const Q = R0 * 1.1;   // 판 반지름(월드) — 고리가 1에서 줄어들어도 다 들어가게
    I.ring.visible = true; I.ring.position.set(0, 0, 0); I.ring.scale.setScalar(Q * 2);
    const near = Math.abs(st.r - st.target) < st.tol;
    R.uMode.value = 0; R.uT.value = st.target * R0 / Q; R.uTol.value = st.tol * R0 / Q; R.uR.value = Math.max(0, st.r) * R0 / Q;
    R.uNear.value += ((near ? 1 : 0) - R.uNear.value) * Math.min(1, dt * 18);
  } else if (S.kind === 'grind' || S.kind === 'set') {
    const c = metalPoint(0.5, 0);
    // 날 세우기 레일은 쇠 앞(카메라 쪽) 모루 윗면 가장자리에 자처럼 놓는다 — 쇠 위에 뜨면 뒷날을 가렸음
    if (S.kind === 'grind') { I.g.position.set(c.x, c.y - 0.022, frontZ() + 0.045); barTilt(I.g, I.g.position); }
    else { I.g.position.copy(c).add(v3(0, 0.012, 0.02)); barTilt(I.g, c); }
    const set = S.kind === 'set', Wd = L + 0.03, H = 0.06;
    I.bar.visible = true; I.bar.position.set(0, 0, 0); I.bar.scale.set(Wd, H, 1);
    B.uMode.value = set ? 1 : 0; B.uL.value = L; B.uW.value = Wd; B.uH.value = H;
    B.uX.value = clamp(st.x || 0, 0, 1); B.uC.value = st.c; B.uHw.value = st.hw; B.uOn.value = st.on ? 1 : 0;
    if (set) { I.gem.visible = true; const gp = metalPoint(st.x, 0); I.gem.position.copy(gp).add(v3(0, 0.09 + Math.sin(S.t * 5) * 0.006, 0)); I.gem.rotation.y += dt * 2.5; }
  } else if (S.kind === 'dent') {
    if (!st.shown) return;
    const p = metalPoint(st.u, st.v); I.g.position.copy(p).add(v3(0, 0.01, 0)); faceTilt(I.g, p);
    I.ring.visible = true; I.ring.position.set(0, 0, 0); I.ring.scale.setScalar(0.14);
    R.uMode.value = 1; R.uR.value = 1 + Math.sin(S.t * 14) * 0.12;
  }
}

/* ---------- 미니게임 훅 (ui.js → 여기) ---------- */
function onMg(ev, st) {
  if (!S.on) return;
  if (ev === 'start') {
    if (!MGW.dieg) return;
    S.kind = st.kind; S.st = {}; S.settle = null; S.slid = false;
    if (st.kind !== 'grind') raiseStart(); else { raiseStart(); S.phase = 'charge'; }
    zoomIn();
    return;
  }
  if (ev === 'press') {
    if (!MGW.dieg) return;
    strike(st.score);
    return;
  }
  if (ev === 'end') { if (S.zoom && S.phase !== 'recoil') zoomOut(0.35); return; }
  if (ev === 'heat') { S.heat = lerp(0.2, 1, clamp(st.x, 0, 1)); return; }
  if (ev === 'quench') { S.heat = lerp(0.92, 0.18, clamp(st.x, 0, 1)); return; }   // 게이지 색 = 쇠 색
  if (ev === 'temper') { if (S.tmp && !S.tmp.done) S.tmp.x = st.x; return; }      // 게이지 바늘 = 쇠 가운데 색
  S.st = st;
  // 이번에 칠 곳(자국·보석 홈)을 집게로 망치 바로 아래로
  if (!S.slid && S.m) {
    if (ev === 'dent' && st.shown) { S.slid = true; bringUnder(st.u, st.v || 0); }
    else if (ev === 'set' && st.c != null) { S.slid = true; bringUnder(st.c, 0); }
  }
  if (ev === 'grind') S.raise = clamp((st.x || 0) / Math.max(0.2, st.c), 0, 1);
}

/** 망치질 한 번 준비: 쇠를 집게로 밀어 이번에 칠 곳을 망치 아래로 */
const U_OF = [0.38, 0.62, 0.5];
export function stroke(k) {
  S.k = k; S.kind = null; MGW.dieg = true;
  const sp = strikePoint(), L = S.m.userData.L * 0.8;
  S.slideTo = v3(sp.x - (U_OF[k % 3] - 0.5) * L, sp.y, sp.z);
}
/** 반동이 끝날 때까지 */
export function settle() {
  const last = S.k >= 2;
  const p = S.phase === 'idle' ? Promise.resolve() : new Promise(res => {
    const t = setTimeout(() => { if (S.settle === done) { S.settle = null; S.phase = 'idle'; } res(); }, 1800);   // 안전장치: 애니가 끊겨도 멈추지 않게
    const done = () => { clearTimeout(t); res(); };
    S.settle = done;
  });
  if (!last) return p;
  // 마지막 한 방 뒤: 완성된 모양을 가까이서 1초쯤 (판정 표시는 숨기고)
  return p.then(() => new Promise(res => { if (!S.on) return res(); MGW.dieg = false; S.kind = null; hideInd(); clearTimeout(zoomT); showcaseShot(); S.zoom = null; S.sq = -0.06; setTimeout(res, 1150); }));
}
export function strokesDone() { MGW.dieg = false; S.kind = null; hideInd(); if (S.zoom) zoomOut(); }

/** 담금질: 쇠 색이 강철색으로 확 바뀌며 김 */
export function quench(pos) {
  S.cool = 0; S.qT = 0; S.quenching = true;
  FX.quenchSteam(pos); clearRunes();
  if (S.m) {   // 손에 든 쇠를 실제로 물통 속으로 '칙' (손 → 수면 → 물속)
    const wp = S.m.getWorldPosition(new THREE.Vector3()), wq = S.m.getWorldQuaternion(new THREE.Quaternion());
    S.m.removeFromParent(); W.scene.add(S.m); S.m.position.copy(wp); S.m.quaternion.copy(wq); S.m.scale.setScalar(1);
    S.dip = { t: 0, from: wp, to: pos.clone() };
  }
}
export function drop() { S.dip = null; if (S.m) { S.m.removeFromParent(); } }

/* ---------- 뜨임 색 (반제품 마무리 2공정) ----------
   물에서 건진 쇠를 따뜻한 모루에 눕히면 산화막 색 띠가 슴베 쪽에서 끝 쪽으로 천천히 기어간다(forgeitem 셰이더 uTmp).
   판정은 ui.temperGame이 내고 여기서는 쇠 색·카메라만 */
export function temperBegin() {
  if (!S.m) return;
  S.dip = null; S.quenching = false; S.heat = 0; S.inFire = null;
  if (S.tongs) S.tongs.visible = false;
  place(); S.cool = 0; S.tilt = 0; S.sq = 0; S.sqV = 0;   // place()는 식는 쇠(cool)로 두므로 끈다 — 다 식은 쇠
  S.m.position.z += 0.1;   // 타격점(모루 뒤쪽)보다 앞, 모루 면 가운데에 눕힌다(근접 샷에서 모루 뒤로 떠 보이지 않게)
  S.tmp = { x: -0.15, on: 0 };
  MGW.dieg = false; S.kind = null; hideInd();
  temperShot();
}
function temperShot() {
  const c = W.cam; if (!c || !S.m) return;
  const a = S.m.position, por = innerWidth < innerHeight;
  // 쇠 앞쪽 위에서 내려다보는 근접 샷: 넓은 면(색 띠)이 잘 보이고, 아래쪽엔 게이지 자리
  c.tLook.set(a.x, a.y - (por ? 0.1 : 0.035), a.z);
  c.tPos.set(a.x + 0.03, a.y + (por ? 0.7 : 0.4), a.z + (por ? 0.5 : 0.5)); c.tFov = por ? 48 : 29;
}
export function temperEnd() { if (S.tmp) S.tmp.done = true; }

export function end(silent) {
  MGW.on = null; MGW.dieg = false; clearTimeout(zoomT); S.zoom = null; S.inFire = null; W.fireDim = 1;
  if (S.tongs) S.tongs.removeFromParent();
  clearRunes();
  if (S.ind) { S.ind.g.removeFromParent(); S.ind.gem.removeFromParent(); S.ind = null; }
  if (S.m) { S.m.removeFromParent(); S.m.userData.fx?.dispose(); S.m = null; }   // 이번 단조에서 만든 막대 지오메트리·달군 쇠 재질만 정리(모델 원본은 공유)
  if (S.rig && S.act) { try { S.rig.stopOneShot(0.2); } catch (e) {} }
  S.act = null; S.phase = 'idle'; S.on = false; S.kind = null; S.tmp = null;
  if (S.settle) { const r = S.settle; S.settle = null; r(); }
  if (!silent) focus(false);
}

/* ---------- 매 프레임 (main.js 루프, 히트스톱 반영 dt) ---------- */
export function tick(dt) {
  if (!S.on || !S.m) return;
  S.t += dt;
  const u = S.m.userData;
  // 열: 모루 위에서 천천히 식는다
  if (S.cool) S.heat = Math.max(0.22, S.heat - dt * 0.022);
  if (S.quenching) { S.qT += dt; S.heat = Math.max(0, S.heat - dt * 2.6); }
  heatColor(S.heat, u.mat, u.steel);
  if (S.heat > 0.3) u.mat.emissiveIntensity *= 1 + 0.06 * Math.sin(S.t * 7.3) + 0.03 * Math.sin(S.t * 17.1);   // 달군 쇠의 은은한 일렁임
  u.fx?.sync(S.heat);   // 열 색 → 모든 조각의 공유 유니폼
  if (S.tmp) { S.tmp.on = Math.min(1, S.tmp.on + dt * 2.5); u.fx?.temper(S.tmp.x, S.tmp.on); }
  W.fireDim = lerp(W.fireDim ?? 1, S.inFire ? 0.5 : 1, Math.min(1, dt * 4));   // 화덕 옆 근접 샷: 불빛 절반(눈부심 금지)
  tickTongs(); tickRunes(dt);
  if (S.dip) {   // 담금질: 0.12초 만에 수면으로, 이어서 천천히 가라앉음
    const d = S.dip; d.t += dt;
    const k = Math.min(1, d.t / 0.12), sink = Math.max(0, d.t - 0.12);
    S.m.position.lerpVectors(d.from, d.to, 1 - Math.pow(1 - k, 2)); S.m.position.y -= Math.min(0.22, sink * 0.45);
    if (d.t > 1.5) S.dip = null;
  }
  // 집게로 밀기
  if (S.slideTo && S.m.parent === W.scene) { S.m.position.lerp(S.slideTo, Math.min(1, dt * 7)); if (S.m.position.distanceTo(S.slideTo) < 1e-3) S.slideTo = null; }
  // 찌그러짐 스프링 (월드 Y로 눌리고 옆으로 퍼짐)
  const k = 260, d = 14; S.sqV += (-k * S.sq - d * S.sqV) * dt; S.sq += S.sqV * dt;
  const sq = clamp(S.sq, -0.25, 0.4);
  if (S.m.parent === W.scene && !S.dip && !S.inFire) { S.m.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5); S.m.rotation.y = lerp(S.m.rotation.y, S.tilt, Math.min(1, dt * 10)); }
  // 망치
  const a = S.act;
  if (a && S.rig) {
    if (S.phase === 'raise') { a.timeScale = 0; S.raise = Math.min(1, S.raise + dt / 0.55); a.time = TOP() * easeOut(S.raise) + (S.raise >= 1 ? Math.sin(S.t * 2.6) * 0.006 - 0.006 : 0); }
    else if (S.phase === 'charge') { a.timeScale = 0; const want = TOP() * (0.25 + 0.75 * S.raise); a.time = lerp(a.time, want, Math.min(1, dt * 12)); }
    else if (S.phase === 'strike') { if (a.time >= HIT()) { a.time = HIT(); impact(S.strikeQ); a.timeScale = 0.85; } }
    else if (S.phase === 'recoil') { if (!a.isRunning() || a.time >= a.getClip().duration - 0.02 || S.rig.oneShot !== a) { S.phase = 'idle'; S.act = null; } }
  }
  if (S.phase === 'recoil' && !a && !S.rig) S.phase = 'idle';
  if (S.phase === 'proc') { /* swing() 진행 중 */ }
  if (S.phase === 'idle' && S.settle) { const r = S.settle; S.settle = null; r(); }
  if (pulse) { pulse.t += dt; if (pulse.t > 0.3) pulse = null; }
  drawInd(dt);
}
const easeOut = t => 1 - Math.pow(1 - t, 3);

/* ---------- 특별 공정(룬 각인)을 쇠 위에: 판에 그은 길이 쇠 표면에 푸른 점선 회로로 새겨진다 ---------- */
let runeG = null;
export function runeBegin() {
  if (!S.m) return;
  clearRunes();
  runeG = new THREE.Group(); runeG.renderOrder = 31; S.m.add(runeG);
  { const st = S.m.userData.stages[S.stage], b = new THREE.Box3(); S.m.updateMatrixWorld(true); const inv = S.m.matrixWorld.clone().invert();
    st.traverse(m => { if (m.isMesh && m.visible && !m.userData.isOutline) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } });
    runeG.userData.top = b.isEmpty() ? 0.034 : b.max.y + 0.004; runeG.userData.front = b.isEmpty() ? 0.13 : b.max.z + 0.004; }
  // 카메라: 쇠와 리네 손이 같이 보이게 조금 높은 곳에서 (판은 화면 옆에 둔다)
  const c = W.cam, a = S.m.position.clone();
  const back = v3(c.tPos.x - a.x, 0, c.tPos.z - a.z).normalize();
  c.tLook.copy(a).add(v3(0, 0.3, 0)); c.tPos.copy(a).addScaledVector(back, 1.25).add(v3(0, 0.78, 0)); c.tFov = 42;
  if (innerWidth < innerHeight) { c.tLook.copy(a).add(v3(0, -0.36, 0)); c.tPos.copy(a).addScaledVector(back, 0.85).add(v3(0, 1.0, 0)); }   // 세로: 아래쪽 각인판 위로 쇠가 보이게
  else { const rt = _cp.crossVectors(back, _y).normalize(); c.tLook.addScaledVector(rt, -0.22); c.tPos.addScaledVector(rt, -0.22); c.tLook.y -= 0.12; }   // 판이 오른쪽 → 쇠는 화면 왼쪽
  S.heat = Math.max(S.heat, 0.42);
}
const runeMat = () => new THREE.MeshBasicMaterial({ color: '#9ad8ff', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, toneMapped: false });
/** path: [[x,y],...] (판 칸), w,h: 판 크기, gems: Set('x,y') */
export function runePath(path, w, h, gems) {
  if (!runeG || !S.m) return;
  const kids = runeG.children, L = S.m.userData.L * 0.8, up = UPRIGHT.has(S.sel?.bp);
  let i = 0; while (i < kids.length && i < path.length && kids[i].userData.k === path[i].join(',')) i++;
  while (kids.length > i) { const o = kids[kids.length - 1]; runeG.remove(o); o.geometry.dispose(); o.material.dispose(); }
  for (; i < path.length; i++) {
    const [x, y] = path[i], k = x + ',' + y, gem = !!gems?.has(k);
    const o = new THREE.Mesh(new THREE.CircleGeometry(gem ? 0.016 : 0.009, 16), runeMat()); o.userData = { k, born: S.t, gem };
    if (gem) o.material.color.set('#fff2b0');
    const u = (x + 0.5) / w - 0.5, v = (y + 0.5) / h - 0.5;
    if (up) o.position.set(u * 0.2, 0.06 - v * 0.1, runeG.userData.front);
    else { o.position.set(u * L, runeG.userData.top, v * 0.05); o.rotation.x = -Math.PI / 2; }
    o.renderOrder = 31; runeG.add(o);
    if (S.m.parent === W.scene && i === path.length - 1) sparks(S.m.localToWorld(o.position.clone()), gem ? 8 : 3, 0.4);
  }
}
export function runeEnd(ok) {
  if (!runeG) return;
  runeG.userData.done = ok ? 1 : -1;
}
function clearRunes() { if (runeG) { runeG.removeFromParent(); runeG.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); runeG = null; } }
function tickRunes(dt) {
  if (!runeG) return;
  const done = runeG.userData.done;
  runeG.children.forEach((o, i) => {
    const age = S.t - o.userData.born, pop = Math.min(1, age / 0.18);
    o.scale.setScalar((0.4 + 0.6 * pop) * (1 + (age < 0.18 ? 0.5 * (1 - pop) : 0)) * (done > 0 ? 1 + 0.15 * Math.sin(S.t * 8 - i * 0.6) : 1));
    o.material.opacity = done < 0 ? Math.max(0, o.material.opacity - dt * 2) : 0.75 + 0.2 * Math.sin(S.t * 5 + i);
  });
}
