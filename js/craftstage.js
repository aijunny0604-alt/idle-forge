/* =========================================================
   단조 무대 (직접 단조하기 전용)
   - 집중 모드: HUD를 부드럽게 숨기고 옅은 레터박스 + 얼굴·손·모루가 다 보이는 카메라
   - 살아 있는 쇠: 열 색(흰노랑 → 주황 → 빨강 → 식은 회색), 단계마다 막대 → 거친 판 → 무기 실루엣
   - 진짜 망치질: 판정 동안 망치를 들고(예비동작) 누르는 순간 내려친다(임팩트 → 반동)
   - 월드 판정: 미니게임 상태를 쇠 위의 빛 고리·빛 줄·자국·보석으로 그린다 (js/ui.js MGW 훅)
   점수 공식·범위는 그대로 (ui.js 미니게임이 점수를 내고, 여기서는 연출만)
   ========================================================= */
import * as THREE from 'three';
import { W, CAM, camTo, shake, punch, startle, swing, toScreen } from './world.js';
import { buildItem } from './models.js';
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
  furnaceF: { pos: v3(-4.35, 1.55, 0.05), look: v3(-3.05, 1.0, -1.85), fov: 42 },  // 화덕 + 옆얼굴
  barrelF: { pos: v3(-4.6, 1.6, 2.2), look: v3(-3.4, 0.98, 0.45), fov: 44 },    // 물통 + 얼굴
  // 세로 화면(camTo가 자동으로 ...M 사용): 벽 밖으로 밀려나지 않게 방 앞쪽에서
  anvilF1M: { pos: v3(-1.0, 1.6, 1.0), look: v3(-1.5, 1.22, -0.9), fov: 44 },
  anvilF2M: { pos: v3(-2.0, 1.6, 1.0), look: v3(-1.5, 1.22, -0.9), fov: 44 },
  anvilF3M: { pos: v3(-1.45, 1.95, 1.1), look: v3(-1.5, 1.15, -0.9), fov: 44 },
  furnaceFM: { pos: v3(-2.9, 1.6, 0.5), look: v3(-3.2, 1.0, -1.8), fov: 44 },
  barrelFM: { pos: v3(-3.1, 1.6, 2.4), look: v3(-3.3, 1.0, 0.45), fov: 44 },
});
const STROKE_CAM = ['anvilF1', 'anvilF2', 'anvilF3'];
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
  let i = 0; while (i < HEAT.length - 2 && h > HEAT[i + 1][0]) i++;
  const a = HEAT[i], b = HEAT[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  mat.color.copy(a[1]).lerp(b[1], t);
  if (i === 0 && steel) mat.color.copy(steel).lerp(b[1], t);   // 다 식으면 금속 본래 색
  mat.emissive.copy(a[2]).lerp(b[2], t);
  mat.emissiveIntensity = lerp(a[3], b[3], t);
}

/** 쇠 표면: 가운데가 밝고 가장자리·비늘 자국은 어둡게 (map·emissiveMap 공용, 흑백) */
let _scale = null;
function scaleTex() {
  if (_scale) return _scale;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 6, 64, 64, 92); r.addColorStop(0, '#ffffff'); r.addColorStop(0.55, '#e6e6e6'); r.addColorStop(1, '#9a9a9a');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(40,40,40,${0.08 + Math.random() * 0.16})`; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 7, 1 + Math.random() * 3, Math.random() * 3, 0, 7); g.fill(); }
  _scale = new THREE.CanvasTexture(c); _scale.colorSpace = THREE.SRGBColorSpace; _scale.wrapS = _scale.wrapT = THREE.RepeatWrapping;
  return _scale;
}
/** 불똥: 작은 입자만(섬광·큰 글로우 없음 — 눈부심 금지) */
function sparks(p, n, power, hot) { FX.sparksOnly(p, n, 0.7 + power * 0.5); }

const UPRIGHT = new Set(['crown', 'helm', 'armor']);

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

/* ---------- 쇠 만들기 ---------- */
function buildMetal(sel) {
  const g = new THREE.Group(), r = new THREE.Group(); g.add(r);
  r.rotation.set(-Math.PI / 2, 0, Math.PI / 2);   // 물건 공간(+Y 길이, +Z 두께) → 모루 위에 눕힘(길이 = 월드 X)
  const mat = toon('#ffb04a', { emissive: '#ff8a20', ei: 0.6, unique: true });
  mat.map = scaleTex(); mat.emissiveMap = mat.map; mat.needsUpdate = true;   // 가운데가 더 뜨겁고 산화 비늘이 낀 쇠
  // 최종 모양: 실제 무기 모델의 금속 부분만(손잡이·보석은 마지막에)
  const fin = buildItem({ ...sel, g: 0 }, true), sz = fin.userData.size;
  const up = UPRIGHT.has(sel.bp);   // 왕관·투구·갑옷은 모루 위에 세워서
  const L = SPAN, sc = up ? 0.25 / Math.max(sz.x, sz.y, sz.z, 0.01) : L / Math.max(sz.x, sz.y, 0.01);
  fin.scale.setScalar(sc);
  fin.traverse(o => {
    if (!o.isMesh || o.userData.isOutline) return;
    const e = o.material?.emissive;
    if (e && e.getHexString() === 'ff6a1a' && o.material.emissiveIntensity > 1) o.material = mat;   // metalMat(hot) 부분 = 쇠
    else o.visible = false;
  });
  // 거친 반제품(최종 실루엣의 바닥 면적을 따라감) / 처음 막대
  const fw = Math.max(0.05, Math.min(0.24, sz.x * sc)), fl = Math.max(0.12, sz.y * sc);
  const blank = new THREE.Mesh(new THREE.BoxGeometry(lerp(0.075, fw, 0.6), lerp(0.3, fl, 0.8), 0.04), mat);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.3, 0.055), mat);
  const ol = (m, t) => { const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: '#2b1d16', side: THREE.BackSide })); o.scale.setScalar(1 + t); o.userData.isOutline = true; m.add(o); };
  ol(bar, 0.08); ol(blank, 0.06);
  for (const m of [bar, blank]) { m.castShadow = true; }
  const rough = fin.clone(true);   // 2단계: 두껍고 덜 다듬은 실루엣 (재질 공유)
  if (up) rough.scale.set(sc * 1.1, sc * 0.7, sc * 1.1); else rough.scale.set(sc * 0.9, sc * 0.93, sc * 1.4);
  const stages = [bar, blank, rough, fin];
  const rUp = new THREE.Group(); g.add(rUp); rUp.position.y = sz.y * sc * 0.5 - 0.025;
  stages.forEach((s, i) => { s.visible = i === 0; (up && i >= 2 ? rUp : r).add(s); });
  if (up) rough.position.y = -sz.y * sc * 0.15;
  g.userData = { r, mat, stages, steel: new THREE.Color(MT[sel.metal]?.c?.[1] || '#9aa0a8'), L };
  return g;
}
function setStage(i) {
  const u = S.m.userData; S.stage = clamp(i, 0, 3);
  u.stages.forEach((s, j) => s.visible = j === S.stage);
}

/** 가열 시작: 화덕 속에 막대를 넣어 둔다 */
export function begin(sel) {
  end(true);
  S.on = true; S.sel = sel; S.heat = 0.25; S.cool = 0; S.k = 0; S.tilt = 0; S.sq = 0; S.sqV = 0;
  S.m = buildMetal(sel); setStage(0);
  const fp = W.firePos || v3(-3.7, 0.5, -2.05);
  S.m.position.set(fp.x + 0.12, fp.y + 0.12, fp.z + 0.12); S.m.rotation.y = 0.5;
  W.scene.add(S.m);
  S.rig = W.smith?.rig || null;
  MGW.on = onMg; MGW.dieg = false;
  focus(true);
}
/** 집게로 들고 이동 (왼손) */
export function carry(smith) {
  if (!S.m) return;
  const hand = smith.P.arms[1].hand;
  S.m.removeFromParent(); hand.add(S.m);
  S.m.position.set(0, -0.08, 0.12); S.m.rotation.set(0, 0, 0); S.m.scale.setScalar(1);
  S.m.userData.r.rotation.set(Math.PI / 2, 0, 0);
  S.slideTo = null;
}
/** 모루 위에 올려놓기 */
export function place() {
  if (!S.m) return;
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
}
function hitPos() {
  const sp = strikePoint();
  if (S.kind === 'dent' && S.st.u != null) return metalPoint(S.st.u, S.st.v || 0);
  if (S.kind === 'set' && S.st.x != null) return metalPoint(S.st.x, 0);
  return sp;
}
/** 쇠 위의 점 (u: 화면 왼→오 0..1, v: 앞뒤 -1..1) */
function metalPoint(u, v) {
  const m = S.m.position, L = S.m.userData.L * 0.8;
  return v3(m.x + (u - 0.5) * L, m.y + 0.03 * (S.stage >= 1 ? 0.8 : 1), m.z + v * 0.035);
}

/* ---------- 월드 판정 표시 ---------- */
function indMat(color, opacity) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); }
function buildInd() {
  const g = new THREE.Group(); g.renderOrder = 30;
  const ring = (a, b, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 56), indMat(c, o)); m.renderOrder = 30; g.add(m); return m; };
  const quad = (c, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), indMat(c, o)); m.renderOrder = 30; g.add(m); return m; };
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: SPR.soft, color: '#ffe6b0', transparent: true, opacity: 0.5, depthTest: false, depthWrite: false })); glow.renderOrder = 29; g.add(glow);
  const I = {
    g, glow,
    tgt: ring(0.86, 1, '#fff4d8', 0.95),       // 과녁(금빛 원)
    band: ring(0.5, 1, '#ffd77a', 0.22),       // 허용 범위
    shr: ring(0.84, 1, '#ff9a3c', 0.95),       // 줄어드는 고리
    track: quad('#1a0e08', 0.4), zone: quad('#6cf09a', 0.9), fill: quad('#ffe9a8', 1), head: ring(0, 1, '#fffaf0', 1),
    dent: ring(0.55, 1, '#ff6a4a', 0.9), dentDot: ring(0, 0.35, '#ff8a5a', 0.9),
    gem: null,
  };
  const gc = GM[S.sel?.gem]?.c?.[1] || '#ff5a7a';
  I.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), new THREE.MeshToonMaterial({ color: gc, emissive: gc, emissiveIntensity: 0.25 }));
  I.gem.scale.set(1, 1.25, 0.8); W.scene.add(I.gem);
  W.scene.add(g);
  return I;
}
function hideInd() {
  if (!S.ind) return;
  for (const k of ['tgt', 'band', 'shr', 'track', 'zone', 'fill', 'head', 'dent', 'dentDot', 'glow']) S.ind[k].visible = false;
  S.ind.gem.visible = false;
}
const _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _up = new THREE.Vector3(0, 1, 0), _cp = new THREE.Vector3();
function faceTilt(obj, pos) {   // 위와 카메라 사이를 향하게(쇠 위에 놓인 듯 + 잘 읽히게)
  _cp.copy(W.camera.position).sub(pos).normalize();
  _n.copy(_up).multiplyScalar(0.55).addScaledVector(_cp, 0.45).normalize();
  obj.quaternion.setFromUnitVectors(_z, _n);
}
function setBar(m, x0, x1, y, w, pos) {   // 길이 방향(로컬 X) 막대
  m.visible = x1 > x0 + 1e-4; m.scale.set(Math.max(1e-4, x1 - x0), w, 1); m.position.set((x0 + x1) / 2, y, 0);
}
function drawInd(dt) {
  if (!S.ind) S.ind = buildInd();
  const I = S.ind; hideInd();
  if (!MGW.dieg || !S.kind || S.phase === 'recoil' && !S.st.keep) return;
  const st = S.st, R0 = 0.2;
  if (S.kind === 'dent' ? st.u == null : S.kind === 'ring' ? st.target == null : st.c == null) return;   // 첫 상태가 오기 전
  const L = S.m.userData.L * 0.8;
  if (S.kind === 'ring') {
    const p = strikePoint(); I.g.position.copy(p).add(v3(0, 0.012, 0)); faceTilt(I.g, p);
    I.g.children.forEach(c => c.position.set(0, 0, 0));
    const tr = st.target * R0, tw = st.tol * R0;
    I.tgt.visible = true; I.tgt.scale.setScalar(tr);
    I.band.visible = true; I.band.geometry.dispose?.(); I.band.scale.setScalar(1);
    if (I._bandK !== tr + tw) { I.band.geometry = new THREE.RingGeometry(Math.max(0.001, tr - tw), tr + tw, 56); I._bandK = tr + tw; }
    const r = Math.max(0, st.r) * R0;
    I.shr.visible = r > 0.002; I.shr.scale.setScalar(Math.max(0.001, r));
    const near = Math.abs(st.r - st.target) < st.tol;
    I.shr.material.color.set(near ? '#fff2b0' : '#ff9a3c');
    I.tgt.material.opacity = near ? 1 : 0.8;
    I.glow.visible = true; I.glow.scale.setScalar(0.16 + (near ? 0.06 : 0)); I.glow.material.opacity = 0.35 + (near ? 0.3 : 0.1 * Math.sin(S.t * 6));
  } else if (S.kind === 'grind') {
    const c = metalPoint(0.5, 0); I.g.position.copy(c).add(v3(0, 0.012, 0.02)); faceTilt(I.g, c);
    const a = -L / 2, x = clamp(st.x || 0, 0, 1);
    setBar(I.track, a, a + L, 0, 0.05);
    setBar(I.zone, a + (st.c - st.hw) * L, a + (st.c + st.hw) * L, 0, 0.07);
    setBar(I.fill, a, a + x * L, 0, 0.032);
    const over = x > st.c + st.hw;
    I.fill.material.color.set(over ? '#ff5a3a' : Math.abs(x - st.c) < st.hw ? '#d8ffd0' : '#fff0c8');
    I.head.visible = true; I.head.scale.setScalar(0.024); I.head.position.set(a + x * L, 0, 0);
    I.glow.visible = true; I.glow.position.set(a + x * L, 0, 0); I.glow.scale.setScalar(st.on ? 0.13 : 0.09); I.glow.material.opacity = st.on ? 0.6 : 0.35 + 0.15 * Math.sin(S.t * 5);
  } else if (S.kind === 'dent') {
    if (!st.shown) return;
    const p = metalPoint(st.u, st.v); I.g.position.copy(p).add(v3(0, 0.01, 0)); faceTilt(I.g, p);
    I.g.children.forEach(c => c.position.set(0, 0, 0));
    const pul = 1 + Math.sin(S.t * 14) * 0.12;
    I.dent.visible = I.dentDot.visible = true; I.dent.scale.setScalar(0.035 * pul); I.dentDot.scale.setScalar(0.035);
    I.glow.visible = true; I.glow.scale.setScalar(0.1 * pul); I.glow.material.opacity = 0.45;
  } else if (S.kind === 'set') {
    const c = metalPoint(0.5, 0); I.g.position.copy(c).add(v3(0, 0.012, 0.02)); faceTilt(I.g, c);
    const a = -L / 2;
    setBar(I.track, a, a + L, 0, 0.022);
    setBar(I.zone, a + (st.c - st.hw) * L, a + (st.c + st.hw) * L, 0, 0.05); I.zone.material.color.set('#ffd25a');
    I.gem.visible = true; const gp = metalPoint(st.x, 0); I.gem.position.copy(gp).add(v3(0, 0.09 + Math.sin(S.t * 5) * 0.006, 0)); I.gem.rotation.y += dt * 2.5;
  }
  if (S.kind !== 'set') I.zone.material.color.set('#8fe0a0');
}

/* ---------- 미니게임 훅 (ui.js → 여기) ---------- */
function onMg(ev, st) {
  if (!S.on) return;
  if (ev === 'start') {
    if (!MGW.dieg) return;
    S.kind = st.kind; S.st = {}; S.settle = null;
    if (st.kind !== 'grind') raiseStart(); else { raiseStart(); S.phase = 'charge'; }
    return;
  }
  if (ev === 'press') {
    if (!MGW.dieg) return;
    strike(st.score);
    return;
  }
  if (ev === 'end') return;
  if (ev === 'heat') { S.heat = lerp(0.2, 1, clamp(st.x, 0, 1)); return; }
  if (ev === 'quench') { S.heat = lerp(0.92, 0.18, clamp(st.x, 0, 1)); return; }   // 게이지 색 = 쇠 색
  S.st = st;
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
  if (S.phase === 'idle') return Promise.resolve();
  return new Promise(res => {
    const t = setTimeout(() => { if (S.settle === done) { S.settle = null; S.phase = 'idle'; } res(); }, 1800);   // 안전장치: 애니가 끊겨도 멈추지 않게
    const done = () => { clearTimeout(t); res(); };
    S.settle = done;
  });
}
export function strokesDone() { MGW.dieg = false; S.kind = null; hideInd(); }

/** 담금질: 쇠 색이 강철색으로 확 바뀌며 김 */
export function quench(pos) {
  S.cool = 0; S.qT = 0; S.quenching = true;
  FX.steam(pos);
  if (S.m) S.sq = 0.12;
}
export function drop() { if (S.m) { S.m.removeFromParent(); } }

export function end(silent) {
  MGW.on = null; MGW.dieg = false;
  if (S.ind) { S.ind.g.removeFromParent(); S.ind.gem.removeFromParent(); S.ind = null; }
  if (S.m) { S.m.removeFromParent(); S.m = null; }
  if (S.rig && S.act) { try { S.rig.stopOneShot(0.2); } catch (e) {} }
  S.act = null; S.phase = 'idle'; S.on = false; S.kind = null;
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
  // 집게로 밀기
  if (S.slideTo && S.m.parent === W.scene) { S.m.position.lerp(S.slideTo, Math.min(1, dt * 7)); if (S.m.position.distanceTo(S.slideTo) < 1e-3) S.slideTo = null; }
  // 찌그러짐 스프링 (월드 Y로 눌리고 옆으로 퍼짐)
  const k = 260, d = 14; S.sqV += (-k * S.sq - d * S.sqV) * dt; S.sq += S.sqV * dt;
  const sq = clamp(S.sq, -0.25, 0.4);
  if (S.m.parent === W.scene) { S.m.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5); S.m.rotation.y = lerp(S.m.rotation.y, S.tilt, Math.min(1, dt * 10)); }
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
