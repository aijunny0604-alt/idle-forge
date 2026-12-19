import * as THREE from 'three';
import { initPost, GFX } from './post.js';
import { buildTextures, buildSprites, SPR, toon } from './toon.js';
import { buildRoom, buildPerson, buildHammer, buildItem, buildCat } from './models.js';
import { initFx, updateFx, FX, emit } from './fx.js';
import { GRADES, ROLES, MT, REGULARS } from './data.js';
import { charsReady, hasChar, buildCharPerson, CH, charPending, whenChar, prioritizeChars, CHAR_RIM } from './chars.js';
import { buildRoomV2 } from './env.js';
import { equipReady, equipPerson, setEquipFx, iconModel } from './equip/visual.js';
import { forgeItemMesh, heatFx, forgeBar } from './equip/forgeitem.js';
import { on as onGame, S as gameS, formScale } from './game.js';

// 리깅 캐릭터(GLB) 로딩을 잠깐 기다린다 (실패·지연 시 절차 모델로 폴백)
await Promise.race([charsReady, new Promise(r => setTimeout(r, 12000))]);
/** GLB가 있으면 리깅 캐릭터, 없으면 기존 절차 모델 */
export function makePerson(glbName, procOpts, height) {
  if (glbName && hasChar(glbName)) {
    try { const p = buildCharPerson(glbName, { height, springLow: glbName !== 'rine' }); shareSkeletons(p.root); return p; } catch (e) { console.warn('[chars] build failed', glbName, e); }
  }
  return buildPerson(procOpts);
}
/* 성능: VRM은 프리미티브마다 Skeleton을 따로 만든다. 같은 뼈 목록·같은 역바인드 행렬이면 하나로 묶어
   프레임마다 뼈 행렬 계산·뼈 텍스처 업로드를 한 번만 하게 한다(three가 Skeleton 단위로 프레임당 1회 갱신). 결과 화면은 동일 */
function shareSkeletons(root) {
  const seen = [];
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const s = o.skeleton, hit = seen.find(t => t !== s && t.bones.length === s.bones.length && t.bones.every((b, i) => b === s.bones[i])
      && t.boneInverses.every((m, i) => m.equals(s.boneInverses[i])));
    if (hit) o.skeleton = hit; else seen.push(s);
  });
}
/** 장면에서 뺀 인물의 GPU 자원 해제(VRM은 인스턴스마다 파싱 → 지오메트리·재질·텍스처가 인스턴스 전용). 공용 망치·아이템은 건드리지 않음 */
export function disposePerson(p) {
  const tex = new Set();
  p.root.traverse(o => {
    if (o.userData?.shared) return;
    if (o.isSkinnedMesh) o.skeleton?.boneTexture?.dispose();
    if (!o.isMesh || !p.rig) return;
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) tex.add(v); if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture) tex.add(u.value); m.dispose(); }
  });
  for (const t of tex) if (!t.userData?.shared) t.dispose();
}

export const W = {}; // 공유 월드 상태
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const R = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

/* ---------- 시간 기반 대기 ---------- */
let clockT = 0;
const waiters = [];
export function wait(sec) { return new Promise(res => waiters.push({ at: clockT + sec, res })); }

export function initWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // r186+: PCFSoftShadowMap 제거됨(PCF가 기본으로 부드러움)
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f6dcb4');
  scene.fog = new THREE.Fog('#f6dcb4', 18, 34);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  W.renderer = renderer; W.scene = scene; W.camera = camera;
  CH.lookTarget = camera; // VRM 캐릭터 시선

  buildTextures(); buildSprites(); initFx(scene);

  scene.add(new THREE.HemisphereLight('#fff3e0', '#8a6a50', 1.6));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.2);
  sun.position.set(-4, 10, 6); sun.target.position.set(0, 0, -0.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  // 성능: 그림자 맵(드로콜 약 135개)은 두 프레임에 한 번만 다시 그린다 — 빛·방은 고정이고 인물 그림자 1프레임 지연은 눈에 안 띔
  // (렌더러는 던전과 공유하므로 렌더러 전체 autoUpdate가 아니라 이 빛 하나만)
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; W.sun = sun;
  scene.add(sun, sun.target);

  W.room = buildRoomV2(scene); // env.js (CC0 에셋 키트), 실패 시 내부에서 buildRoom으로 대체
  // 계산대: 오른쪽 안쪽에 비스듬히(손님은 계산대 뒤에서 카메라 쪽을 보고 선다 → 얼굴이 보이고 오른쪽 손님 카드에 안 가림)
  W.room.counter.rotation.y = CTR.r; W.room.counter.position.set(CTR.x, 0, CTR.z); W.room.counter.scale.x = 0.85;
  // 캐릭터 화덕 림(chars.js CHAR_RIM): 이 장면을 그릴 때만 켜고 화덕 불 세기(깜빡임·가열 연출)를 따라감. 다른 장면(던전·마을)에선 0
  const rimC = new THREE.Color('#ff7a2e');
  scene.onBeforeRender = () => {
    const fl = W.room.furnaceLight; if (!fl) return;
    fl.getWorldPosition(CHAR_RIM.pos.value);
    CHAR_RIM.col.value.copy(rimC).multiplyScalar(fl.visible ? 0.55 * Math.min(1.6, fl.intensity / 6) : 0);
  };
  scene.onAfterRender = () => { CHAR_RIM.col.value.setRGB(0, 0, 0); };

  // 주인공
  W.smith = makePerson('rine', { female: true, height: 1.62, skin: '#ffe2cc', hair: '#e8553a', hairStyle: 'ponytail', hairTie: '#ffd166', eye: '#d98a2a', top: '#f6f0e6', sleeve: '#ffe2cc', bottom: '#3d4b6e', legs: '#3d4b6e', boots: '#6a4028', apron: '#8a5232', gloves: '#a86e3e', goggles: true }, 1.62);
  scene.add(W.smith.root);
  // 장착한 망치·장비·의상 (js/equip). 키트 로딩 전·실패 시 절차 망치
  W.hammer = buildHammer(); W.hammer.rotation.x = Math.PI / 2; W.hammer.position.set(0, -0.02, 0.02);
  W.smith.P.arms[0].hand.add(W.hammer);
  setEquipFx(scene, (p, c, n, r) => FX.sparkleAround(p, c, n, r));
  W.dressSmith = () => { const h = equipPerson(W.smith, { mode: W.smithMode || 'forge' }); if (h.mainHand) { W.hammer.visible = false; W.hammerEq = h.mainHand; } else W.hammer.visible = (W.smithMode || 'forge') === 'forge'; return h; };
  equipReady.then(() => { iconCache.clear(); W.dressSmith(); });
  onGame('equipChanged', () => W.dressSmith());
  setupAnimator(W.smith);
  W.smith.root.position.copy(SPOT.home.p); W.smith.root.rotation.y = SPOT.home.r;

  // 고양이
  W.cat = buildCat(); W.cat.position.set(-4.3, 0, 2.5); W.cat.rotation.y = 0.6; scene.add(W.cat);
  W.cat.position.y = 0.03;

  // 도제들, 손님, 진열품
  W.apprentices = []; W.customers = new Map(); W.showItems = [];
  // 아이템 공개 무대
  W.revealG = new THREE.Group(); scene.add(W.revealG); W.revealG.visible = false;
  W.rays = new THREE.Group(); W.revealG.add(W.rays);
  for (let i = 0; i < 10; i++) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.4), new THREE.MeshBasicMaterial({ map: SPR.ray, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    r.geometry.translate(0, 1.2, 0); r.rotation.z = i / 10 * Math.PI * 2; W.rays.add(r);
  }
  W.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPR.soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
  W.glow.scale.setScalar(2.4); W.revealG.add(W.glow);

  // 후처리 (js/post.js: 블룸·색보정·비네트·품질 단계 / 외곽선은 지오메트리)
  const post = initPost(renderer, scene, camera);
  W.post = post; W.bloom = post.bloom; W.composer = post.composer;
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (W.cam) camTo(W.cam.name.replace(/M$/, ''));
    post.setSize(innerWidth, innerHeight);
  });
  W.cam = { pos: CAM.home.pos.clone(), look: CAM.home.look.clone(), tPos: CAM.home.pos.clone(), tLook: CAM.home.look.clone(), shake: 0, vel: v3(0, 0, 0), lvel: v3(0, 0, 0), tFov: CAM.home.fov, punch: 0, name: 'home' }; camTo('home'); W.cam.pos.copy(W.cam.tPos); W.cam.look.copy(W.cam.tLook);
  W.raycaster = new THREE.Raycaster();
}

/* ---------- 장소·카메라 ---------- */
/* 계산대 기준(골목 가판대도 같은 자리): 중심 (x,z), 회전 r. 손님 쪽 = 로컬 +z = (sin r, cos r) → 오른쪽 안쪽 */
export const CTR = { x: 2.0, z: -0.3, r: 2.17 };
export const SPOT = {
  home:    { p: v3(-1.5, 0, -1.35), r: 0 },
  anvil:   { p: v3(-1.5, 0, -1.35), r: 0 },
  furnace: { p: v3(-2.55, 0, -1.55), r: -2.3 },
  barrel:  { p: v3(-2.85, 0, 0.45), r: -Math.PI / 2 },
  counter: { p: v3(1.38, 0, 0.12), r: 2.17 },   // 계산대 주인 쪽(CTR - 0.75·손님 방향)
  junk:    { p: v3(3.0, 0, -2.95), r: 0 },
};
/* 카메라 프리셋: pos·look·fov. 대장일 장면은 가까운 애니풍 컷(어깨 너머·로우 3/4·물통 클로즈업·히어로 샷) */
export const CAM = {
  // 조금 낮고 가깝게: 빈 바닥을 줄이고 화덕·모루·리네·계산대가 화면을 채우게 (좌우 폭은 손님 줄 x≈4.6까지 유지)
  home:    { pos: v3(0.4, 3.4, 7.7), look: v3(0.4, 1.2, -0.85), fov: 33 },           // 아늑한 3/4: 대장간~카운터·손님 줄
  homeM:   { pos: v3(-1.0, 3.4, 7.7), look: v3(-0.95, 1.2, -0.85), fov: 33 },        // 세로 화면: 리네 쪽으로 당겨 잡기
  homeP:   { pos: v3(2.75, 3.4, 7.7), look: v3(2.8, 1.2, -0.85), fov: 33 },
  furnace: { pos: v3(-3.9, 1.5, -0.95), look: v3(-3.1, 1.15, -1.8), fov: 40 },    // 어깨 너머 3/4: 불빛 받은 옆얼굴 + 화덕
  anvil:   { pos: v3(-0.45, 1.38, 0.62), look: v3(-1.5, 0.98, -0.8), fov: 38 },     // 로우 3/4: 손·망치·달군 쇠
  anvil2:  { pos: v3(-2.6, 1.25, 0.45), look: v3(-1.45, 1.02, -0.85), fov: 38 },     // 반대편 로우 3/4
  anvil3:  { pos: v3(-1.3, 1.95, 0.25), look: v3(-1.5, 0.95, -0.72), fov: 42 },     // 하이 앵글: 모루 위 쇠와 불티
  barrel:  { pos: v3(-2.55, 1.55, 1.85), look: v3(-3.6, 0.82, 0.45), fov: 38 },     // 물통 클로즈업 + 김
  reveal:  { pos: v3(-1.5, 1.72, 1.7), look: v3(-1.95, 1.42, -0.55), fov: 34 },     // 히어로 샷(약간 올려다봄)
  shop:    { pos: v3(1.2, 4.6, 7.8), look: v3(3.6, 1.0, 0.6) },
  junk:    { pos: v3(1.6, 3.3, 3.6), look: v3(3.0, 0.85, -2.4) },
};
// 공방(1단계~) 기본 화면은 골목보다 조금 더 낮고 가깝게: 모루·화덕·리네가 주인공 (손님 줄은 계산대 뒤 CTR 주변, 화면 안)
const HOME_KEYS = ['home', 'homeM', 'homeP'];
const HOME_BASE = Object.fromEntries(HOME_KEYS.map(k => [k, { pos: CAM[k].pos.clone(), look: CAM[k].look.clone() }]));
const HOME_IN = { pos: v3(-0.05, -0.45, -0.75), look: v3(-0.05, -0.08, 0) };
/** 단계별 무대 전환: 0단계 = 골목 노숙 터 */
export function setStageLook(stage) {
  const street = stage === 0, R = W.room;
  for (const k of HOME_KEYS) { CAM[k].pos.copy(HOME_BASE[k].pos); CAM[k].look.copy(HOME_BASE[k].look); if (!street) { CAM[k].pos.add(HOME_IN.pos); CAM[k].look.add(HOME_IN.look); } }
  if (W.cam && CAM[W.cam.name] && W.cam.name.startsWith('home')) { W.cam.tPos.copy(CAM[W.cam.name].pos); W.cam.tLook.copy(CAM[W.cam.name].look); }
  for (const o of R.indoor) o.visible = !street;
  R.alley.visible = street;
  W.firePos = street ? v3(-3.7, 1.0, -2.2) : v3(-3.7, 0.5, -2.05);
  W.smokePos = street ? v3(-3.7, 1.5, -2.2) : v3(-3.7, 4.0, -2.9);
  R.furnaceLight.position.set(-3.7, street ? 1.4 : 0.9, street ? -1.8 : -1.7);
  W.scene.background.set(street ? '#e9d6bc' : '#f6dcb4'); W.scene.fog.color.set(street ? '#e9d6bc' : '#f6dcb4');
  W.street = street;
  if (W.customers?.size) { for (const [, p] of W.customers) p.slot = null; layoutQueue(); }   // 골목 ↔ 공방 자리 다시 잡기
}
export function camTo(name) { if (W.camera.aspect < 0.8 && CAM[name + 'M']) name += 'M'; const c = CAM[name]; W.cam.tPos.copy(c.pos); W.cam.tLook.copy(c.look); W.cam.tFov = c.fov || 30; W.cam.name = name; }
export function shake(a = 0.08) { W.cam.shake = Math.max(W.cam.shake, a); }
/** 타격 펀치인: 바라보는 점 쪽으로 잠깐 밀었다 돌아온다 (a = 거리 비율) */
export function punch(a = 0.06) { W.cam.punch = a < 0 ? a : Math.max(W.cam.punch || 0, a); }

/* ---------- 인물 애니메이터 ---------- */
function setupAnimator(p) {
  p.anim = { mode: 'idle', t: Math.random() * 10, speed: 1.7, target: null, resolve: null, swing: -1, swingRes: null, cheer: 0, blinkAt: R(1, 4), look: 0, carry: null, work: false };
  return p;
}
export function walkTo(p, pos, faceR) {
  return new Promise(res => {
    const A = p.anim;
    if (A.resolve) { const r = A.resolve; A.resolve = null; r(); }   // 이전 이동이 끼어들기로 끊겨도 기다리던 쪽이 멈추지 않게
    A.mode = 'walk'; A.target = pos.clone(); A.faceR = faceR;
    // 안전장치: 모델이 바뀌었거나(배경 VRM 교체) 업데이트가 멈춰도 예상 시간 + 2초 뒤엔 도착 처리
    const dist = Math.hypot(pos.x - p.root.position.x, pos.z - p.root.position.z), ms = (dist / Math.max(0.3, A.speed || 1.2) + 2) * 1000;
    let done = false;
    const fin = () => { if (done) return; done = true; clearTimeout(tm); res(); };
    const tm = setTimeout(() => { if (done) return; if (A.resolve === fin) { A.resolve = null; A.mode = 'idle'; p.root.position.x = pos.x; p.root.position.z = pos.z; } fin(); }, ms);
    A.resolve = fin;
  });
}
/** 망치질: 내려치는 순간 resolve */
export function swing(p) { return new Promise(res => { p.anim.swing = 0; p.anim.swingRes = res; }); }
export function cheer(p, power = 1) { p.anim.cheer = 1.2 * power; p.setMood('wow'); setTimeout(() => p.setMood('smile'), 1400); }
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
function updatePerson(p, dt) {
  if (p.rig) return updateChar(p, dt);
  const A = p.anim, P = p.P, root = p.root; A.t += dt;
  const [armR, armL] = P.arms, [legR, legL] = P.legs;
  let walkK = 0;
  if (A.mode === 'walk' && A.target) {
    const d = A.target.clone().sub(root.position); d.y = 0;
    const dist = d.length();
    if (dist < 0.04) {
      A.mode = 'idle'; root.position.x = A.target.x; root.position.z = A.target.z;
      if (A.resolve) { const r = A.resolve; A.resolve = null; r(); }
    } else {
      d.normalize(); root.position.addScaledVector(d, Math.min(dist, A.speed * dt));
      root.rotation.y = angLerp(root.rotation.y, Math.atan2(d.x, d.z), Math.min(1, dt * 10));
      walkK = 1;
    }
  }
  if (A.mode === 'idle' && A.faceR != null) root.rotation.y = angLerp(root.rotation.y, A.faceR, Math.min(1, dt * 6));
  const wt = A.t * 9;
  // 다리
  legR.hp.rotation.x = walkK * Math.sin(wt) * 0.6; legL.hp.rotation.x = -walkK * Math.sin(wt) * 0.6;
  legR.kn.rotation.x = walkK * Math.max(0, -Math.sin(wt)) * 0.9; legL.kn.rotation.x = walkK * Math.max(0, Math.sin(wt)) * 0.9;
  // 몸통 흔들림·숨쉬기
  const breathe = Math.sin(A.t * 2.2) * 0.012;
  P.hips.position.y = 0.82 + walkK * Math.abs(Math.sin(wt)) * 0.035 + breathe * 0.5;
  P.hips.rotation.y = walkK * Math.sin(wt) * 0.08;
  P.head.rotation.y = lerp(P.head.rotation.y, walkK ? 0 : Math.sin(A.t * 0.5) * 0.25 + A.look, dt * 2);
  P.head.rotation.z = Math.sin(A.t * 0.9) * 0.04;
  if (P.tail) { P.tail.rotation.x = Math.sin(A.t * 3) * 0.12 + walkK * Math.sin(wt) * 0.18 + 0.1; P.tail.rotation.z = Math.sin(A.t * 1.7) * 0.08; }
  // 팔
  let rx = walkK * -Math.sin(wt) * 0.5, lx = walkK * Math.sin(wt) * 0.5, rEl = -0.25, lEl = -0.25, rz = -0.12, lz = 0.12;
  if (A.work) { rx = -0.6; rEl = -1.0; }
  if (A.carry) { lx = -0.9; lEl = -0.9; }
  if (A.swing >= 0) {
    A.swing += dt;
    const s = A.swing;
    if (s < 0.2) { const k = ease(s / 0.2); rx = lerp(-0.4, -2.9, k); rEl = lerp(-0.6, -1.2, k); }
    else if (s < 0.27) { const k = (s - 0.2) / 0.07; rx = lerp(-2.9, -0.55, k * k); rEl = lerp(-1.2, -0.3, k); }
    else if (s < 0.45) { rx = -0.55; rEl = -0.3; if (A.swingRes) { const r = A.swingRes; A.swingRes = null; r(); } }
    else { A.swing = -1; }
    P.hips.rotation.x = s < 0.2 ? -0.08 * ease(s / 0.2) : s < 0.3 ? 0.12 : 0.05;
  } else P.hips.rotation.x = lerp(P.hips.rotation.x, 0, dt * 6);
  if (A.cheer > 0) {
    A.cheer -= dt;
    const k = Math.sin(A.cheer * 9);
    rx = lx = -2.7; rEl = lEl = -0.3; rz = -0.5 - k * 0.15; lz = 0.5 + k * 0.15;
    root.position.y = Math.max(0, Math.abs(Math.sin(A.cheer * 7)) * 0.18 * Math.min(1, A.cheer));
  } else root.position.y = 0;
  const sm = Math.min(1, dt * 14);
  armR.sh.rotation.x = lerp(armR.sh.rotation.x, rx, A.swing >= 0 ? 1 : sm); armR.el.rotation.x = lerp(armR.el.rotation.x, rEl, A.swing >= 0 ? 1 : sm);
  armL.sh.rotation.x = lerp(armL.sh.rotation.x, lx, sm); armL.el.rotation.x = lerp(armL.el.rotation.x, lEl, sm);
  armR.sh.rotation.z = lerp(armR.sh.rotation.z, rz, sm); armL.sh.rotation.z = lerp(armL.sh.rotation.z, lz, sm);
  // 눈 깜빡임
  A.blinkAt -= dt;
  const closed = A.blinkAt < 0 && A.blinkAt > -0.12;
  for (const e of P.eyes) e.scale.y = closed ? 0.12 : 1;
  if (A.blinkAt < -0.12) A.blinkAt = R(2, 5);
}

/* ---------- 리깅 캐릭터 애니메이터 (클립 크로스페이드) ---------- */
const _cq = new THREE.Quaternion(), _cv = new THREE.Vector3();
function updateChar(p, dt) {
  const A = p.anim, root = p.root, Rg = p.rig; A.t += dt;
  if (p.mood !== p._mood) { // 표정 대신 몸짓
    p._mood = p.mood;
    if (p.mood === 'sad' && A.swing < 0) Rg.play('sad', { fade: 0.2, speed: 1.2 });
  }
  let walkK = 0;
  if (A.mode === 'walk' && A.target) {
    const d = A.target.clone().sub(root.position); d.y = 0;
    const dist = d.length();
    if (dist < 0.04) {
      A.mode = 'idle'; root.position.x = A.target.x; root.position.z = A.target.z;
      if (A.resolve) { const r = A.resolve; A.resolve = null; r(); }
    } else {
      d.normalize(); root.position.addScaledVector(d, Math.min(dist, A.speed * dt));
      root.rotation.y = angLerp(root.rotation.y, Math.atan2(d.x, d.z), Math.min(1, dt * 10));
      walkK = 1;
    }
  }
  if (A.mode === 'idle' && A.faceR != null) root.rotation.y = angLerp(root.rotation.y, A.faceR, Math.min(1, dt * 6));
  // 기본 상태
  const base = A.cheer > 0 ? 'cheer' : walkK ? 'walk' : A.work ? (root.position.distanceTo(SPOT.junk.p) < 0.6 ? 'dig' : 'work') : (p.idleClip || 'idle');
  Rg.setBase(base, 0.25);
  if (Rg.base) Rg.base.timeScale = base === 'walk' ? A.speed / 1.15 : 1;
  if (A.cheer > 0) A.cheer -= dt;
  root.position.y = 0;
  // 망치질: 타격 프레임에서 resolve
  if (A.swing >= 0) {
    const hit = CH.swingHit ?? 0.8, top = CH.swingTop ?? 0.4;
    if (!A.swingAct) {
      const from = Math.max(0, top - 0.25), speed = (hit - from) / 0.27;
      A.swingSpd = speed; A.swingImpact = (hit - from) / speed;
      A.swingAct = Rg.play('swing', { speed, from, fade: 0.06 });
      A.swing = 0;
    }
    A.swing += dt;
    if (A.swing >= A.swingImpact && A.swingRes) { const r = A.swingRes; A.swingRes = null; r(); }
    if (A.swing >= A.swingImpact + 0.2 || !A.swingAct) { Rg.stopOneShot(0.15); A.swingAct = null; A.swing = -1; if (A.swingRes) { const r = A.swingRes; A.swingRes = null; r(); } }
  }
  Rg.noIdle = !!A.carry || (A.carryW || 0) > 0.01;   // 들고 가기 자세 위엔 대기 숨쉬기 레이어를 얹지 않음
  Rg.update(dt);
  // 들고 가기 (클립 위에 덮어쓰기): 자루 있는 무기는 왼손 주먹에 세워 쥐고, 나머지는 두 팔로 가슴 앞에 안는다
  A.carryW = lerp(A.carryW || 0, A.carry ? 1 : 0, Math.min(1, dt * 8));
  if (A.carryW > 0.01) {
    const w = A.carryW, m = A.carryM, hug = m && A.carryGrip == null;
    if (hug) {
      Rg.armPose('L', [0.22, -0.82, 0.5], [-0.62, 0.2, 0.76], w);
      Rg.armPose('R', [-0.22, -0.82, 0.5], [0.62, 0.2, 0.76], w);
      Rg.grip = { r: 0.5 * w, l: 0.5 * w };
    } else {
      Rg.armPose('L', [0.2, -0.86, 0.4], [0.06, 0.45, 0.89], w);
      Rg.grip = { r: 0, l: w };
    }
    if (m) placeCarry(p, m, hug, A.carryGrip);
  }
}
/** 들고 가는 물건을 손(또는 두 손 사이)에 맞춘다 — 손 부착점 좌표계와 상관없이 몸 기준으로 세움 */
const _caC = new THREE.Vector3(), _cbC = new THREE.Vector3(), _cqC = new THREE.Quaternion(), _ceC = new THREE.Euler();
function placeCarry(p, m, hug, gripY) {
  const [aR, aL] = p.P.arms;
  aL.hand.updateWorldMatrix(true, false); p.root.worldToLocal(aL.hand.getWorldPosition(_caC));
  if (hug) {
    aR.hand.updateWorldMatrix(true, false); p.root.worldToLocal(aR.hand.getWorldPosition(_cbC));
    _caC.add(_cbC).multiplyScalar(0.5); _caC.z -= 0.04; _caC.y -= m.userData.carryH * 0.18;   // 두 손 사이(중심 기준 아이템), 손이 위쪽을 받치게 살짝 아래·가슴 쪽
    m.position.copy(_caC); m.rotation.set(-0.12, 0, 0);
  } else {
    // 칼날이 위로, 어깨 쪽으로 살짝 기대게. 쥐는 점(gripY)이 주먹 중심에 오도록
    _cqC.setFromEuler(_ceC.set(-0.3, 0, 0.28));   // 머리(칼끝)는 얼굴을 가리지 않게 바깥으로
    m.quaternion.copy(_cqC);
    m.position.copy(_caC).sub(_cbC.set(0, gripY * m.scale.y, 0).applyQuaternion(_cqC));
  }
}
/** 자루 있는 무기 → 쥐는 높이(아이템 좌표, buildItem이 중심 맞춘 뒤 기준). 그 외는 null = 두 팔로 안고 간다 */
const HILTED = new Set(['dagger', 'sword', 'great', 'rapier', 'axe', 'spear']);
const CARRY_LEN = { dagger: 0.34, sword: 0.56, rapier: 0.58, great: 0.72, axe: 0.55, spear: 0.8 };   // 손님이 들고 가는 길이(m) — 예전 도형 모델과 같게
function carryGripY(bp, m) {
  if (!HILTED.has(bp)) return null;
  if (m.userData.gripY != null) return m.userData.gripY;   // 고퀄 모델(js/equip/forgeitem): 손잡이 = 원점
  let best = null, bh = 0;   // 제일 긴 원기둥 = 손잡이(가죽 감개/나무 자루)
  m.traverse(o => { const h = o.isMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height; if (h > bh) { bh = h; best = o; } });
  if (!best) return null;
  const y = best.position.y + best.parent.position.y;
  return bh > 0.5 ? y - bh * 0.28 : y;   // 긴 자루(도끼·창)는 아래쪽을 쥔다
}

/* ---------- 손님 ---------- */
const HAIRS = ['#3a2a20', '#8a5a2a', '#e8c46a', '#2a2a3a', '#b0503a', '#d0d0d8', '#6a3a7a'];
const SKINS = ['#ffe2cc', '#f6d0b0', '#e8b890', '#c99a70', '#a8785a'];
// 손님 자리 [x, z, 바라보는 방향]: 1·2번은 계산대 앞(뒤쪽에서 카메라 쪽을 봄), 3·4번은 그 뒤에서 기다림.
// 1280~2560 폭 모두 화면 안, 오른쪽 손님 카드(x≥화면 88%)·모루·고물 더미·도제 자리를 피함. 5번째부터는 4번 옆으로 비켜 섬
const slots = a => a.map(([x, z, r]) => ({ p: v3(x, 0, z), r }));
// 화면 x는 월드 x에 거의 비례(1m ≈ 1280에서 137px) → 번호 순서대로 왼쪽→오른쪽, 0.55m 간격 + 앞뒤 번갈아(실루엣이 한 덩어리로 뭉치지 않게).
// 4번까지 1280에서 x ≤ 약 1050px(오른쪽 손님 카드 왼쪽), 2560 울트라와이드도 화면 안
const QUEUE_IN = slots([[1.78, -0.85, -0.85], [2.33, -1.3, -0.95], [2.86, -0.9, -1.05], [3.35, -1.45, -1.15]]);
// 골목: 노점(env.js stall (1.5, -0.1)) 뒤로 왼쪽→오른쪽, 오른쪽 안쪽 고물 더미(3.0, -2.15)와는 0.7m 이상 떨어짐
const QUEUE_ST = slots([[1.62, -0.78, -0.85], [2.17, -1.2, -0.95], [2.7, -0.82, -1.05], [3.25, -1.35, -1.15]]);
const DOOR = v3(9.5, 0, 3.4);
const PENDING_SPAWN = new Set();
// 일반 손님 외형 변형(역할은 그대로, 마을 사람 모습) — 절반 확률
const CUST_VARIANTS = { farmer: ['cust_baker', 'cust_fisher', 'cust_miner', 'cust_elder', 'cust_granny', 'cust_girl', 'cust_boy'], wanderer: ['cust_miner', 'cust_fisher', 'cust_merchant'], adventurer: ['cust_merchant'], collector: ['cust_elder', 'cust_granny', 'cust_merchant'], noble: ['cust_merchant'] };
const VARIANT_OF = new Map();
const vrmOk = g => CH.vrmNames?.has(g) && !CH.vrmFailed?.has(g);
/* 겉모습 가족: 파일은 달라도 같은 바탕 모델이라 나란히 서면 쌍둥이로 보이는 것끼리(2026-12-19 라인업 캡처로 확인)
   - 엘프 전신복: adventurer(초록 머리)·mia·sera(남색 머리, 사실상 동일)
   - 분홍 프릴 드레스: hilda·cust_granny·noble */
const LOOK = { adventurer: 'elfSuit', mia: 'elfSuit', sera: 'elfSuit', hilda: 'frill', cust_granny: 'frill', noble: 'frill' };
const lookOf = g => LOOK[g] || g;
const glbOfCust = c => c.reg ? c.reg.replace(/^r_/, '') : (VARIANT_OF.get(c.id) || c.role);
/** 지금 줄에 있는(도착 전 VRM 로딩 중인 손님 포함) 겉모습 가족 — 로딩 중인 손님을 빼면 둘이 동시에 같은 모습을 고르는 틈이 생겼다 */
function usedLooks(exceptId) {
  const s = new Set();
  for (const p of W.customers.values()) if (!p.leaving && p.cid !== exceptId) s.add(lookOf(p.glb));
  for (const c of gameS.customers) if (c.id !== exceptId && !W.customers.has(c.id) && (c.reg || VARIANT_OF.has(c.id))) s.add(lookOf(glbOfCust(c)));
  return s;
}
function customerGlb(c) {
  if (c.reg) return c.reg.replace(/^r_/, '');
  if (!VARIANT_OF.has(c.id)) {
    // 줄에 똑같은(또는 쌍둥이처럼 닮은) 사람이 서지 않게: 겹치지 않는 겉모습 가족을 먼저 고른다(역할 기본형 반·마을 사람 변형 반)
    const used = usedLooks(c.id), vs = (CUST_VARIANTS[c.role] || []).filter(vrmOk);
    const free = vs.filter(g => !used.has(lookOf(g))), roleFree = !used.has(lookOf(c.role));
    let v;
    if (roleFree && (!free.length || Math.random() < 0.5)) v = c.role;
    else if (free.length) v = free[Math.floor(Math.random() * free.length)];
    else {   // 역할 모습·변형이 다 겹치면: 아무 마을 사람 변형 중 안 겹치는 것 → 그래도 없으면 색 변형(spawnCustomerModel)
      const any = [...new Set(Object.values(CUST_VARIANTS).flat())].filter(g => vrmOk(g) && !used.has(lookOf(g)));
      v = any.length ? any[Math.floor(Math.random() * any.length)] : c.role;
    }
    VARIANT_OF.set(c.id, v);
  }
  const v = VARIANT_OF.get(c.id);
  return v && vrmOk(v) ? v : c.role;
}
/* 같은 모습이 이미 줄에 있으면 머리·옷 색을 바꿔 다른 사람처럼(VRM 재질은 인스턴스 전용이라 다른 손님에 번지지 않음) */
// 곱하기라 어둡게만 바뀜 → 예전 옅은 색(초록×연갈색 = 그대로 초록)은 구분이 안 돼서 색 방향이 확실히 다른 값으로
const HAIR_TINT = ['#ffffff', '#8a5a36', '#ff9a6a', '#6a7ab8', '#4a4040'];
const CLOTH_TINT = ['#ffffff', '#c8604a', '#5a7ad0', '#e0b04a', '#8a6aa8'];
function tintPerson(p, k) {
  if (!k) return;
  const h = new THREE.Color(HAIR_TINT[k % HAIR_TINT.length]), cl = new THREE.Color(CLOTH_TINT[k % CLOTH_TINT.length]);
  p.root.traverse(o => {
    if (!o.isMesh || o.userData.isOutline) return;
    for (const m of [].concat(o.material || [])) {
      const n = m.name || '', col = /_HAIR/i.test(n) ? h : /(Tops|Onepice|Bottoms|Accessory)_\d+_CLOTH/i.test(n) ? cl : null;
      if (!col) continue;
      m.color?.multiply(col); m.shadeColorFactor?.multiply(col);
    }
  });
}
export function spawnCustomerModel(c) {
  // VRM이 아직 준비 안 됐으면 나무인형 폴백 대신 등장을 미룬다(메인 루프가 준비 후 다시 호출)
  const glb0 = customerGlb(c);
  if (charPending(glb0)) { if (!PENDING_SPAWN.has(c.id)) { PENDING_SPAWN.add(c.id); whenChar(glb0).then(() => PENDING_SPAWN.delete(c.id)); } return null; }
  if (PENDING_SPAWN.has(c.id)) return null;
  const role = ROLES.find(r => r.id === c.role);
  const L = c.reg ? REGULARS.find(r => r.id === c.reg)?.look : null;
  const female = L ? L.female : Math.random() < 0.5;
  const glb = glb0;
  const p = makePerson(glb, {
    female, height: L ? (female ? 1.6 : 1.7) : R(1.45, 1.72), skin: SKINS[L ? L.skin : Math.floor(Math.random() * SKINS.length)],
    hair: L ? L.hair : HAIRS[Math.floor(Math.random() * HAIRS.length)], hairStyle: L ? L.hairStyle : female ? (Math.random() < .5 ? 'long' : 'ponytail') : 'short',
    eye: L ? L.eye : ['#5a8fd8', '#4a9a5a', '#8a5a3a', '#7a5ad8'][Math.floor(Math.random() * 4)],
    top: role.cloth, bottom: '#4a3a30', boots: '#4a3020', hat: role.hat, hatColor: role.cloth,
  }, CH.meta[glb]?.h ? CH.meta[glb].h * (c.reg ? 1 : R(0.96, 1.04)) : undefined);
  setupAnimator(p);
  if (p.rig) p.idleClip = ['idle', 'wait', 'idle', 'talk'][Math.floor(Math.random() * 4)];
  if (p.rig) {   // 같은 겉모습 가족끼리 아직 안 쓴 가장 작은 색 번호(0 = 원래 색). 단골은 고유 모습이라 색을 안 바꾼다
    const kin = [...W.customers.values()].filter(q => !q.leaving && q.rig && lookOf(q.glb) === lookOf(glb));
    const usedK = new Set(kin.map(q => q.tintK || 0)), nextK = () => { let k = 1; while (usedK.has(k)) k++; usedK.add(k); return k; };
    if (!c.reg) { const k = usedK.has(0) ? nextK() : 0; usedK.add(k); p.tintK = k; tintPerson(p, k); }
    else {   // 단골이 왔는데 원래 색 그대로인 닮은 손님이 서 있으면 그 손님 쪽 색을 바꾼다
      p.tintK = 0;
      for (const q of kin) if (!q.isReg && !q.tintK) { q.tintK = nextK(); tintPerson(q, q.tintK); }
    }
  }
  p.isReg = !!c.reg;
  p.glb = glb;
  // 성능: 손님 VRM은 그림자 맵 패스 생략(발밑 원형 그림자 있음) — 손님 4명이 그림자 패스에 메쉬 ~66개를 더하던 비용
  if (p.rig) p.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  p.root.position.copy(DOOR); W.scene.add(p.root);
  p.cid = c.id; p.root.traverse(o => { if (o.isMesh) o.userData.cid = c.id; });
  W.customers.set(c.id, p);
  layoutQueue();
  return p;
}
/* 줄 순서 = 게임 손님 목록(S.customers) 순서 — 머리 위 번호표·손님 카드와 같은 기준.
   (예전엔 W.customers 삽입 순서를 써서, VRM 로딩이 늦은 손님이 나중에 등장하면 번호 2가 1보다 왼쪽에 서는 역전이 생김)
   목록에서 막 빠졌지만 아직 떠나기 전(말풍선 0.9초)인 손님은 원래 자리를 지킨다(이전 순번 - 0.5). */
function queueOrder() {
  const ord = new Map(gameS.customers.map((c, i) => [c.id, i]));
  return [...W.customers.values()].filter(p => !p.leaving)
    .map(p => ({ p, k: ord.has(p.cid) ? ord.get(p.cid) : (p.qi ?? 99) - 0.5 }))
    .sort((a, b) => a.k - b.k).map(e => e.p);
}
export function layoutQueue() {
  let i = 0;
  const list = queueOrder();
  W._qSig = list.map(p => p.cid).join();
  for (const p of list) {
    const Q = W.street ? QUEUE_ST : QUEUE_IN;
    p.qi = i;   // 줄 순서(성능: 3번째부터는 배경 인물로 보고 반 속도 갱신)
    const s = Q[Math.min(i, Q.length - 1)], extra = Math.max(0, i - Q.length + 1), q = s.p.clone().add(v3(-0.3 * extra, 0, -0.5 * extra)); i++;   // 5번째부터: 4번 뒤쪽으로(카드·노점 쪽으로 밀려나지 않게)
    if (!p.slot || !p.slot.equals(q)) { p.slot = q; walkTo(p, q, s.r); }
  }
}
export async function customerLeave(cid, happy, item) {
  const p = W.customers.get(cid); if (!p) return;
  p.leaving = true; layoutQueue();
  if (happy) {
    if (item && p.rig) {
      let m = forgeItemMesh(item); const gy = carryGripY(item.bp, m);
      const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3());
      if (gy == null && m.userData.art) {   // 안고 가는 물건: 원점이 바닥(말편자 뒤꿈치 등)이라 가운데로 옮겨 두 손 사이에 오게
        const k = Math.min(1.6, 0.28 / Math.max(sz.x, sz.y, sz.z, 0.01)), wrap = new THREE.Group();
        m.position.copy(bb.getCenter(new THREE.Vector3())).negate(); wrap.add(m); wrap.scale.setScalar(k); wrap.userData = { ...m.userData, carryH: sz.y * k }; m = wrap;
      } else if (gy == null) { const k = Math.min(0.5, 0.34 / Math.max(sz.x, sz.y, sz.z, 0.01)); m.scale.setScalar(k); m.userData.carryH = sz.y * k; }
      else m.scale.setScalar(m.userData.art ? (CARRY_LEN[item.bp] || 0.6) / Math.max(sz.y, 0.01) : 0.5);
      p.root.add(m); Object.assign(p.anim, { carry: true, carryM: m, carryGrip: gy });
    } else if (item) { const m = forgeItemMesh(item); m.scale.setScalar(m.userData.art ? 0.5 / Math.max(m.userData.size.y, 0.01) : 0.5); m.rotation.z = -0.6; p.P.arms[1].hand.add(m); p.anim.carry = true; }
    p.setMood('smile'); cheer(p, 0.7); FX.hearts(p.root.position.clone().add(v3(0, 1.8, 0)), 6);
    await wait(1.1);
  } else { p.setMood('sad'); await wait(0.5); }
  await walkTo(p, DOOR);
  W.scene.remove(p.root); W.customers.delete(cid); VARIANT_OF.delete(cid);
  disposePerson(p);   // 손님마다 VRM을 새로 파싱하므로 떠날 때 GPU 자원을 풀어야 몇 시간 플레이에도 텍스처·지오메트리가 쌓이지 않는다
}

/* ---------- 도제 ---------- */
const APPR_SPOTS = [[0.9, -2.75, 0], [1.55, -2.35, -1.2], [0.25, -2.35, 1.2]];
const APPR_GLB = i => i === 1 ? 'appr_girl' : i === 2 && CH.vrmNames?.has('appr_boy2') && !CH.vrmFailed?.has('appr_boy2') ? 'appr_boy2' : 'appr_boy';
let apprWant = 0, apprWaiting = false;
export function syncApprentices(n) {
  apprWant = Math.min(3, n);
  while (W.apprentices.length < apprWant) {
    const i = W.apprentices.length, glb = APPR_GLB(i);
    // VRM이 아직 백그라운드 로딩 중이면 나무인형 폴백 대신 준비될 때까지 등장을 미룬다
    if (charPending(glb)) {
      if (!apprWaiting) { apprWaiting = true; prioritizeChars([glb]); whenChar(glb).then(() => { apprWaiting = false; syncApprentices(apprWant); }); }
      return;
    }
    const p = makePerson(glb, { female: i % 2 === 1, height: 1.38, skin: SKINS[i + 1], hair: ['#5a3a20', '#2a2a3a', '#e8c46a'][i], hairStyle: i % 2 ? 'ponytail' : 'short', eye: '#5a8fd8', top: '#c8a070', bottom: '#5a4a3a', apron: '#6a4a2a', boots: '#4a3020' }, 1.38);
    setupAnimator(p);
    const [x, z, r] = APPR_SPOTS[i]; p.root.position.set(x, 0, z); p.anim.faceR = r; p.root.rotation.y = r;
    const h = buildHammer(); h.scale.setScalar(0.8);
    if (p.rig) {   // 리그 손: equip/visual.js 망치와 같은 축(자루 앞-아래, 타격면 아래) → 내려칠 때 머리가 모루를 친다
      const up = v3(-0.39, -0.914, 0.089).normalize(), face = v3(0.487, -0.29, -0.826); face.addScaledVector(up, -face.dot(up)).normalize();
      h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, up, v3(0, 0, 0).crossVectors(face, up))); h.position.set(0, -0.01, 0.01);
    } else h.rotation.x = Math.PI / 2;
    p.P.arms[0].hand.add(h);
    if (p.rig) p.root.traverse(o => { if (o.isMesh) o.castShadow = false; });   // 배경 인물: 그림자 맵 패스 생략(발밑 원형 그림자는 있음) → 3명 추가 비용 절감
    p.nextSwing = R(0.3, 1.5); p.working = !!gameS.work?.on;
    W.scene.add(p.root); W.apprentices.push(p);
  }
}
export function apprPop(it) {
  const pos = W.room.subAnvil.position.clone().add(v3(0, 0.6, 0));
  FX.sparkleAround(pos, GRADES[it.g].color, 6, 0.3);
  if (it.g >= 2) FX.burst(pos, GRADES[it.g].color, 18);
}

/* ---------- 진열장 ---------- */
const _shRay = new THREE.Raycaster(), _down = new THREE.Vector3(0, -1, 0);
/** 진열 슬롯 바로 아래 선반·장 윗면 높이(월드 y). 선반 채움 소품은 빼고 판만 맞힌다 */
function shelfTop(slot) {
  const R0 = W.room, targets = [R0.shelf].filter(Boolean);
  if (!targets.length) return null;
  const fills = new Set(); (R0.shelfFill || []).forEach(f => f.traverse(o => fills.add(o)));
  // 바로 위 판(병 선반 등)에 먼저 맞지 않도록 슬롯 높이 조금 위에서 아래로 쏜다
  _shRay.set(new THREE.Vector3(slot.x, slot.y + 0.25, slot.z - 0.06), _down); _shRay.far = 1.2;
  const hit = _shRay.intersectObjects(targets, true).find(h => !fills.has(h.object) && h.face && h.face.normal.y > 0.5);
  return hit ? hit.point.y : null;
}
// 장비 GLB(Sketchfab)가 늦게 로딩되면 그동안 절차 모델로 놓였던 진열품·반제품을 고퀄 모델로 다시 놓는다
equipReady.then(() => {
  if (W.showList && W.scene) syncShowcase(W.showList);
  if (W.rackHas) { for (const m of W.rackHas.values()) m.removeFromParent(); W.rackHas.clear(); syncRack(); }
});
export function syncShowcase(items) {
  W.showList = items;
  for (const o of W.showItems) W.scene.remove(o.m);
  W.showItems = [];
  items.forEach((it, i) => {
    const slot = W.room.slots[i]; if (!slot) return;
    const m = forgeItemMesh(it);   // 고퀄 장비 모델(js/equip/forgeitem)
    const sz = m.userData.size; const sc = 0.55 / Math.max(sz.x, sz.y, 0.01);
    m.scale.setScalar(sc); m.position.copy(slot);
    // 선반 위에 올려 둔다: 슬롯 높이를 '중심'으로 쓰면 칼이 선반을 관통하거나 떠 보였음 → 실제 선반 판 윗면에 밑면을 맞춤
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m), top = shelfTop(slot);
    if (top != null) m.position.y += top + 0.012 - box.min.y;
    W.scene.add(m); W.showItems.push({ m, it, ph: Math.random() * 6, y0: m.position.y });
  });
  // 선반 채움 소품: 내 물건이 놓인 칸은 비켜 준다
  (W.room.shelfFill || []).forEach((f, i) => { f.visible = i >= items.length; });
}

/* ---------- 작업대 선반: 도제가 모양을 잡아 둔 반제품(검은 단조 껍질) — 클릭하면 제작 창 선반 칸 ---------- */
const RACK = { y: 0.3, yS: 0.2, dz: 0.2, n: 6, size: 0.7, small: 0.3 };
const _blankCache = new Map();
function blankMesh(b) {
  // 고퀄 모델의 쇠 부분만(자루·가드는 마무리 때) + 검은 단조 껍질·망치 자국 재질 (js/equip/forgeitem) — 결 좋은 것일수록 쇳빛이 조금 남는다
  const m = forgeItemMesh({ bp: b.bp, metal: b.metal, gem: 'none', g: 0 }, { blank: b.rough ?? 0.4 });
  if (m.userData.art) return m;
  m.traverse(o => {   // 폴백(도형 모델): 예전처럼 어둡게
    if (!o.isMesh || o.userData.isOutline || !o.material) return;
    const k = _blankCache.get(o.material.uuid + b.rough) || (() => { const c = o.material.clone(); c.color.lerp(new THREE.Color('#2a221d'), 0.8 - b.rough * 0.3); c.emissive?.set(0); _blankCache.set(o.material.uuid + b.rough, c); return c; })();
    o.material = k;
  });
  return m;
}
export function syncRack(list = gameS.rack || []) {
  const R = W.room; if (!R) return;
  if (!W.rackG) {
    W.rackG = new THREE.Group(); W.rackG.name = 'blankRack'; (R.furnace?.parent || W.scene).add(W.rackG); W.rackHas = new Map();
    // 클릭 판정: 거치대 전체를 덮는 보이지 않는 상자(반제품 사이 빈틈을 눌러도 열리게)
    const at = R.rackAt || new THREE.Vector3(-0.42, 0, -3.05);
    W.rackHit = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.0, 0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    W.rackHit.position.set(at.x, 0.5, at.z); W.rackG.add(W.rackHit);
  }
  const show = [...list].sort((a, b) => b.g0 - a.g0 || b.rough - a.rough).slice(0, RACK.n);
  const want = new Set(show.map(b => b.id));
  for (const [id, m] of W.rackHas) if (!want.has(id)) { m.removeFromParent(); W.rackHas.delete(id); }
  show.forEach((b, i) => {
    let m = W.rackHas.get(b.id);
    if (!m) {
      m = blankMesh(b); const sz = m.userData.size, long = sz.y > sz.x * 1.5;   // 칼·창처럼 긴 것은 거치대 위로 끝이 솟게, 짧은 것은 아래 가로대에 얹는다
      m.scale.setScalar((long ? RACK.size : RACK.small) / Math.max(sz.x, sz.y, 0.01)); m.userData.rackY = long ? RACK.y : RACK.yS;
      m.traverse(o => { o.userData.rackId = b.id; });
      W.rackG.add(m); W.rackHas.set(b.id, m);
    }
    const at = R.rackAt || new THREE.Vector3(-0.42, 0, -3.05);
    m.position.set(at.x + (i - (RACK.n - 1) / 2) * RACK.dz, m.userData.rackY, at.z + 0.02); m.rotation.set(0, 0, (m.userData.rackY === RACK.y ? Math.PI : 0) + (i % 2 ? 0.04 : -0.04));   // 긴 것은 칼끝을 아래로 꽂고 자루가 위로
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m); m.position.y += m.userData.rackY - box.min.y;
  });
  W.rackG.visible = !W.street;
}
/** 마무리하러 꺼낸 반제품은 선반에서 바로 빠진다 */
export function takeFromRack(id) { const m = W.rackHas?.get(id); if (m) { m.removeFromParent(); W.rackHas.delete(id); } }
export function pickRack(x, y) {
  if (!W.rackG?.visible || !W.rackHit) return false;
  const m = new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  W.raycaster.setFromCamera(m, W.camera);
  return W.raycaster.intersectObject(W.rackHit, false).length > 0;
}

/* ---------- 아이템 공개 ---------- */
export function showReveal(item) {
  W.revealG.visible = true;
  W.revealG.position.set(-2.35, 1.55, -0.55);
  const col = new THREE.Color(GRADES[item.g].color);
  W.rays.children.forEach(r => { r.material.color.copy(col); r.material.opacity = [0.1, 0.18, 0.3, 0.4, 0.5, 0.6][item.g]; });
  W.glow.material.color.copy(col); W.glow.material.opacity = [0.2, 0.3, 0.45, 0.55, 0.65, 0.75][item.g]; W.glow.scale.setScalar(1.2 + item.g * 0.3);
  if (W.revealItem) W.revealG.remove(W.revealItem);
  const m = forgeItemMesh(item); const sz = m.userData.size; m.scale.setScalar(0.85 / Math.max(sz.x, sz.y, 0.01));
  W.revealItem = m; W.revealG.add(m); W.revealT = 0; W.revealGrade = item.g;
  FX.burst(W.revealG.position.clone(), GRADES[item.g].color, 12 + item.g * 14);
  W.bloom.strength = 0.3 + item.g * 0.05;
}
export function hideReveal() { W.revealG.visible = false; W.bloom.strength = 0.32; }

/* ---------- 단조용 소품 ---------- */
export function workpiece(sel, stage) {
  if (W.wp) { W.wp.parent?.remove(W.wp); W.wp.userData.fx?.dispose(); W.wp = null; }
  if (stage === 'none') return;
  let m;
  // 달군 쇠: 고퀄 모델의 쇠 부분에 열 셰이더(손잡이는 그대로), 막대: 모따기·망치 자국 봉 (js/equip/forgeitem)
  const fx = stage === 'hot' || stage === 'bar' ? heatFx(0.85) : null;
  if (fx) { fx.drive.color.set('#ffb04a'); fx.drive.emissive.set('#ff8a20'); fx.drive.emissiveIntensity = 0.6; fx.sync(0.85); }
  if (stage === 'bar') {
    m = new THREE.Group(); const b = forgeBar(fx, { len: 0.42, w: 0.12, th: 0.07, r: 0.014, seed: 4 }); b.rotation.z = Math.PI / 2; m.add(b);
  } else {
    m = forgeItemMesh({ ...sel, g: 0 }, { hot: fx });
    const sz = m.userData.size; m.scale.setScalar(0.6 / Math.max(sz.x, sz.y, 0.01));
  }
  m.userData.fx = fx;
  W.wp = m;
  return m;
}

/* 성능: three는 '반투명 + 양면' 재질을 뒷면·앞면 두 번 그리며 그때마다 needsUpdate(프로그램 조회)를 건다 → 매 프레임 재질 11개 × 2회 × 그림자·후처리 패스.
   방 안 얇은 판(창유리·햇살 기둥·불꽃)은 한 번에 그려도 모양이 같아 forceSinglePass로 묶는다. 방 에셋이 비동기로 늘어나므로 가끔 다시 훑는다 */
function singlePassRoom() {
  const room = W._roomG || (W._roomG = W.scene.getObjectByName('roomV2'));
  const set = m => { if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) m.forceSinglePass = true; };
  room?.traverse(o => { if (o.material) [].concat(o.material).forEach(set); });
  for (const f of W.room?.alley?.flames || []) if (f.m?.material) [].concat(f.m.material).forEach(set);
}

/* ---------- 매 프레임 ---------- */
export function updateWorld(dt) {
  clockT += dt;
  for (let i = waiters.length - 1; i >= 0; i--) if (clockT >= waiters[i].at) { waiters[i].res(); waiters.splice(i, 1); }
  updatePerson(W.smith, dt);
  // 성능: 배경 인물(줄 3번째부터 서서 기다리는 손님·도제)은 두 프레임에 한 번 갱신(dt 누적) + 건너뛰는 프레임엔
  // 그 인물 하위 노드(뼈 수백 개)의 월드 행렬 재계산도 생략. 앞줄 손님·걷는 손님·리네는 매 프레임 그대로
  const fr = W._fr = ((W._fr || 0) + 1) & 1023, half = GFX.bgHalf;
  if ((fr & 127) === 1) singlePassRoom();
  // 손님 목록 순서가 바뀌면(앞 손님이 떠남·늦게 로딩된 손님 등장) 줄을 다시 세운다 — 번호표 순서와 서 있는 순서를 항상 맞춤
  if (W.customers.size && (fr & 7) === 0 && queueOrder().map(p => p.cid).join() !== W._qSig) layoutQueue();
  if ((fr & 1) === 0 || !half) W.sun.shadow.needsUpdate = true;   // '높음' 프리셋이면 매 프레임
  for (const [, p] of W.customers) {
    const A = p.anim, bg = half && p.rig && (p.qi ?? 0) >= 2 && !p.leaving && A && A.mode !== 'walk' && !(A.cheer > 0) && !(A.swing >= 0);
    p._acc = (p._acc || 0) + dt;
    const go = !bg || ((fr + p.qi) & 1) === 0;
    if (p.rig) p.root.matrixWorldAutoUpdate = go;
    if (go) { updatePerson(p, p._acc); p._acc = 0; }
  }
  // 도제: 화면 밖(대장일 클로즈업 컷 등)이면 4프레임에 한 번만, 화면 안이면 두 프레임에 한 번 리그·VRM 갱신(dt 누적)
  _apF.setFromProjectionMatrix(_apM.multiplyMatrices(W.camera.projectionMatrix, W.camera.matrixWorldInverse));
  W.apprentices.forEach((p, ai) => {
    _apS.center.copy(p.root.position); _apS.center.y += 0.8; _apS.radius = 1.4;
    const vis = !p.rig || _apF.intersectsSphere(_apS);
    p._acc = (p._acc || 0) + dt;
    const go = vis ? (!half || !p.rig || A_SWINGING(p) || ((fr + ai) & 1) === 0) : (p._skip = (p._skip || 0) + 1) >= 4;
    if (p.rig) { p.root.visible = vis; p.root.matrixWorldAutoUpdate = vis && go; }   // 화면 밖이면 뼈 행렬 계산·그리기(그림자 포함) 생략 — 마을 NPC와 같은 방식
    if (go) { updatePerson(p, p._acc); p._acc = 0; p._skip = 0; }
    if (p.working) { p.nextSwing -= dt; if (p.nextSwing <= 0) { p.nextSwing = R(0.8, 1.4); swing(p).then(() => { FX.sparks(W.room.subAnvil.position.clone().add(v3(0, 0.5, 0)), 6, 0.6); }); } }
  });
  // 불꽃
  const t = clockT;
  for (const f of W.street ? W.room.alley.flames : W.room.flames) { const k = 1 + Math.sin(t * 9 + f.ph) * 0.18 + Math.sin(t * 23 + f.ph) * 0.08; f.m.scale.set(1, k * (W.fireBoost || 1), 1); f.m.position.y = f.base + (k - 1) * 0.1; }
  W.room.furnaceLight.intensity = (5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.6) * (W.fireBoost || 1) * (W.fireDim ?? 1);   // fireDim: 가열 근접 샷에서 화덕 앞이 하얗게 날아가지 않게(craftstage)
  if (Math.random() < dt * 6 * (W.fireBoost || 1)) FX.ember(W.firePos);
  if (Math.random() < dt * (W.street ? 1.6 : 0.8)) FX.smoke(W.smokePos, 1, W.street ? '#c8c0b8' : '#e8ded4');
  if (Math.random() < dt * 3) FX.dust(v3(R(-1, 1), R(0.5, 3), R(-2.5, 0)));
  W.room.beams.forEach((b, i) => b.material.opacity = 0.28 + Math.sin(t * 0.4 + i) * 0.06);
  W.room.lantern.rotation.z = Math.sin(t * 0.8) * 0.04;
  // 고양이
  const cb = W.cat.userData, st = W.startle = Math.max(0, (W.startle || 0) - dt * 0.45);
  cb.body.scale.y = 0.75 + Math.sin(t * 1.6) * 0.025 + st * 0.08; cb.head.rotation.z = Math.sin(t * 0.7) * 0.05 + st * 0.25;
  cb.head.rotation.y = lerp(cb.head.rotation.y, st > 0.15 ? 0.9 : Math.sin(t * 0.21) * 0.3, dt * 6);   // 쾅! 소리에 대장간 쪽을 홱
  if (st < 0.05 && Math.random() < dt * 0.35) FX.zzz(W.cat.position.clone().add(v3(0.3, 0.45, 0)));
  // 손님들: 망치 소리에 힐끔 / 가끔 두리번
  for (const [, p] of W.customers) { if (!p.anim) continue; p._gl = (p._gl || 0) - dt; if (st > 0.3 && p._gl < 0) p._gl = R(0.8, 1.6), p._glDir = R(0.5, 0.9); else if (p._gl < -6 && Math.random() < dt * 0.15) p._gl = R(0.6, 1.2), p._glDir = R(-0.6, 0.6); p.anim.look = lerp(p.anim.look || 0, p._gl > 0 ? p._glDir : 0, dt * 5); }
  // 망치질 중 떠도는 불티
  if (W.cam.name?.startsWith('anvil') && Math.random() < dt * 4) FX.ember(v3(-1.5 + R(-0.4, 0.4), 0.95, -0.72 + R(-0.3, 0.3)));
  // 진열품
  for (const s of W.showItems) {
    s.m.rotation.y = Math.sin(t * 0.6 + s.ph) * 0.12;   // 선반 위 진열이라 정면을 보며 아주 살짝만
    s.m.position.y = s.y0 ?? W.room.slots[W.showItems.indexOf(s)].y;   // 선반에 얹힌 채(위아래로 뜨지 않음)
    if (s.it.g >= 2 && Math.random() < dt * (s.it.g - 1) * 0.8) FX.sparkleAround(s.m.position, GRADES[s.it.g].color, 1, 0.3);
  }
  // 공개 무대
  if (W.revealG.visible) {
    W.revealT += dt;
    W.revealG.quaternion.copy(W.camera.quaternion);
    W.rays.rotation.z += dt * 0.5;
    const k = Math.min(1, W.revealT / 0.6);
    W.revealItem.position.y = Math.sin(W.revealT * 2) * 0.05 - (1 - ease(k)) * 0.6;
    W.revealItem.rotation.y = W.revealT * 1.6;
    W.rays.scale.setScalar(ease(k) * (1 + Math.sin(W.revealT * 3) * 0.04));
    if (W.revealGrade >= 3 && Math.random() < dt * W.revealGrade * 4) FX.sparkleAround(W.revealG.position, GRADES[W.revealGrade].color, 1, 0.9);
  }
  // 카메라
  // 임계 감쇠 스프링(튀지 않는 부드러운 컷·푸시) + 세로 화면은 뒤로 물러나 같은 구도 유지
  const c = W.cam, h = Math.min(dt, 1 / 30), wN = 4.2;
  for (const [x, vv, tg] of [[c.pos, c.vel, c.tPos], [c.look, c.lvel, c.tLook]]) {
    _cd.subVectors(x, tg); vv.addScaledVector(_cd, -wN * wN * h).addScaledVector(vv, -2 * wN * h); x.addScaledVector(vv, h);
  }
  const asp = W.camera.aspect, close = !c.name.startsWith('home') && c.name !== 'shop';
  const back = asp < 1 ? 1 + (1 - asp) * (close ? 1.15 : 0.95) : 1;
  _cd.subVectors(c.pos, c.look); const dist = _cd.length() * back;
  c.punch = (c.punch || 0) * Math.exp(-dt * 7);   // +: 펀치인, -: 예비동작 뒤로 빼기
  W.camera.position.copy(c.look).addScaledVector(_cd, back * (1 - c.punch));
  const sw = Math.min(1, dist / 10);   // 가까울수록 흔들림·호흡을 작게
  // 핸드헬드: 여러 사인을 겹친 미세 흔들림(가까운 컷은 비율로 줄이되 살아 있게)
  const hh = close ? 0.022 : 0.06;
  W.camera.position.x += (Math.sin(t * 0.25) * 0.08 * sw) + (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 2.9 + 1) * 0.4) * hh * 0.5;
  W.camera.position.y += (Math.sin(t * 0.33) * 0.04 * sw) + (Math.sin(t * 1.3 + 2) * 0.6 + Math.sin(t * 3.7) * 0.4) * hh * 0.35;
  _cl.copy(c.look); _cl.x += Math.sin(t * 1.1 + 0.5) * hh * 0.4; _cl.y += Math.sin(t * 1.9) * hh * 0.25;
  if (c.shake > 0) { const a = c.shake * (0.35 + 0.65 * sw); W.camera.position.x += R(-1, 1) * a; W.camera.position.y += R(-1, 1) * a; c.shake = Math.max(0, c.shake - dt * 0.6); }
  const fov = c.tFov || 30; if (Math.abs(W.camera.fov - fov) > 0.01) { W.camera.fov += (fov - W.camera.fov) * Math.min(1, dt * 4); W.camera.updateProjectionMatrix(); }
  W.camera.lookAt(_cl);
  W.camHook?.(dt);   // 사진 모드(js/gallery.js): 자유 궤도 카메라가 W.cam(프리셋 상태)은 그대로 두고 화면 카메라만 덮어쓴다
  updateFx(dt);
}
const _cd = new THREE.Vector3(), _cl = new THREE.Vector3();
const _apF = new THREE.Frustum(), _apM = new THREE.Matrix4(), _apS = new THREE.Sphere();
const A_SWINGING = p => !!p.anim && (p.anim.swing >= 0 || p.anim.mode === 'walk');   // 망치질·걷기 중엔 반 속도 갱신 안 함(타격 박자·발 미끄러짐 방지)
/** 큰 소리(망치질 등)에 고양이·손님이 돌아본다 */
export function startle(a = 1) { W.startle = Math.max(W.startle || 0, a); }
export function render() { W.composer.render(); }

/* 화면 좌표 */
const _v = new THREE.Vector3();
export function toScreen(pos) {
  _v.copy(pos).project(W.camera);
  return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, vis: _v.z < 1 };
}
export function pickCustomer(x, y) {
  const m = new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  W.raycaster.setFromCamera(m, W.camera);
  const objs = []; for (const [, p] of W.customers) if (!p.leaving) objs.push(p.root);
  const hit = W.raycaster.intersectObjects(objs, true)[0];
  return hit ? hit.object.userData.cid : null;
}

/* ---------- 아이콘 렌더러 (UI용 썸네일) ---------- */
let iconR, iconScene, iconCam, iconCv;
const iconCache = new Map();
const ICON_BLADE = new Set(['sword', 'dagger', 'great', 'rapier', 'spear']);   // 가는 날붙이: 45° 대각선, 상자 꽉 채움
const _ib = new THREE.Box3(), _ic = new THREE.Vector3(), _is = new THREE.Vector3();
export function itemIcon(desc, size = 128, silhouette = false) {
  const fs = formScale(desc);   // 나만의 무기: 고른 모양(날렵/묵직 등)이 아이콘 비율에도 보이게
  const key = `${desc.bp}_${desc.metal}_${desc.gem || 'none'}_${desc.g || 0}_${silhouette ? 's' : ''}_${size}${fs ? '_' + desc.form : ''}`;
  if (iconCache.has(key)) return iconCache.get(key);
  if (!iconR) {
    iconR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    iconR.setPixelRatio(1); iconR.outputColorSpace = THREE.SRGBColorSpace;
    iconScene = new THREE.Scene();
    // 아이콘 전용 조명: 부드러운 하늘빛 + 앞쪽 위 키 라이트 + 뒤쪽 림 (어두운 쇠도 색이 구분되게)
    iconScene.add(new THREE.HemisphereLight('#fff6ea', '#5a4a40', 2.4));
    const key = new THREE.DirectionalLight('#fff2e0', 2.4); key.position.set(-1.6, 2.4, 4); iconScene.add(key);
    const rim = new THREE.DirectionalLight('#cfe0ff', 1.6); rim.position.set(2.5, 1.5, -3); iconScene.add(rim);
    iconCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); iconCam.position.set(0, 0, 3.2);
    iconCv = document.createElement('canvas');
  }
  const blade = ICON_BLADE.has(desc.bp), axe = desc.bp === 'axe';
  const ss = Math.min(256, size * 2);   // 2배로 그려서 줄임: 가는 날도 계단 없이
  iconR.setSize(ss, ss);
  const m = iconModel(desc) || buildItem({ bp: desc.bp, metal: desc.metal, gem: desc.gem || 'none', g: desc.g || 0 });   // 아이콘 = 실제 장비 3D 모델 (js/equip)
  const sz = m.userData.size, s0 = 1 / Math.max(sz.x, sz.y, 0.01);
  if (fs) m.scale.set(s0 * fs[0], s0 * fs[1], s0 * fs[2]); else m.scale.setScalar(s0);
  m.rotation.set(0.12, blade ? -0.28 : -0.5, blade ? -Math.PI / 4 : axe ? -0.55 : 0);
  // 돌린 뒤 화면 기준 상자로 맞춤: 대각선 날은 모서리에서 모서리까지 채움
  m.position.set(0, 0, 0); m.updateMatrixWorld(true);
  _ib.setFromObject(m, true); _ib.getCenter(_ic); _ib.getSize(_is);
  const half = iconCam.position.z * Math.tan(THREE.MathUtils.degToRad(iconCam.fov / 2));
  const k = (2 * half * (blade ? 0.82 : 0.84)) / Math.max(_is.x, _is.y, 0.01);
  m.scale.multiplyScalar(k); m.position.set(-_ic.x * k, -_ic.y * k, -_ic.z * k);
  // 아주 긴 창은 날 끝(오른쪽 위)을 기준으로 당겨 확대, 자루 끝(왼쪽 아래)은 잘리게 둠
  if (desc.bp === 'spear') {
    const zoom = 1.6, o = (zoom - 1) * 0.5 * k, inset = half * 0.05;
    m.scale.multiplyScalar(zoom); m.position.multiplyScalar(zoom);
    m.position.x -= o * _is.x + inset; m.position.y -= o * _is.y + inset;
  }
  if (silhouette) m.traverse(o => { if (o.isMesh && !o.userData.isOutline) o.material = new THREE.MeshBasicMaterial({ color: '#4a3a30' }); });
  iconScene.add(m);
  iconR.render(iconScene, iconCam);
  iconScene.remove(m);
  // 2D 합성: 은은한 어두운 비네트 바탕 + 밝은 테두리 빛(가는 날 윤곽) + 모델
  iconCv.width = iconCv.height = size;
  const c = iconCv.getContext('2d'); c.clearRect(0, 0, size, size);
  if (!silhouette && size <= 128) {
    const r = size / 2, gr = c.createRadialGradient(r, r * 0.92, 0, r, r, r);
    gr.addColorStop(0, 'rgba(112,92,76,0.42)'); gr.addColorStop(0.62, 'rgba(58,44,36,0.38)'); gr.addColorStop(0.9, 'rgba(20,14,10,0.22)'); gr.addColorStop(1, 'rgba(20,14,10,0)');
    c.fillStyle = gr; c.fillRect(0, 0, size, size);
  }
  if (!silhouette) { c.save(); c.shadowColor = 'rgba(255,232,196,0.7)'; c.shadowBlur = Math.max(1.5, size * 0.035); c.drawImage(iconR.domElement, 0, 0, size, size); c.restore(); }
  c.drawImage(iconR.domElement, 0, 0, size, size);
  const url = iconCv.toDataURL();
  iconCache.set(key, url);
  return url;
}

/* 던전(js/dungeon)에서 절차 모델 폴백 애니메이션용 */
export { updatePerson as animatePerson };
