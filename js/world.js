import * as THREE from 'three';
import { initPost } from './post.js';
import { buildTextures, buildSprites, SPR, toon } from './toon.js';
import { buildRoom, buildPerson, buildHammer, buildItem, buildCat } from './models.js';
import { initFx, updateFx, FX, emit } from './fx.js';
import { GRADES, ROLES, MT, REGULARS } from './data.js';
import { charsReady, hasChar, buildCharPerson, CH } from './chars.js';
import { buildRoomV2 } from './env.js';

// 리깅 캐릭터(GLB) 로딩을 잠깐 기다린다 (실패·지연 시 절차 모델로 폴백)
await Promise.race([charsReady, new Promise(r => setTimeout(r, 12000))]);
/** GLB가 있으면 리깅 캐릭터, 없으면 기존 절차 모델 */
function makePerson(glbName, procOpts, height) {
  if (glbName && hasChar(glbName)) {
    try { return buildCharPerson(glbName, { height }); } catch (e) { console.warn('[chars] build failed', glbName, e); }
  }
  return buildPerson(procOpts);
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f6dcb4');
  scene.fog = new THREE.Fog('#f6dcb4', 18, 34);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  W.renderer = renderer; W.scene = scene; W.camera = camera;

  buildTextures(); buildSprites(); initFx(scene);

  scene.add(new THREE.HemisphereLight('#fff3e0', '#8a6a50', 1.6));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.2);
  sun.position.set(-4, 10, 6); sun.target.position.set(0, 0, -0.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  W.room = buildRoomV2(scene); // env.js (CC0 에셋 키트), 실패 시 내부에서 buildRoom으로 대체
  // 계산대를 오른쪽 옆으로 세워 손님 얼굴이 보이게
  W.room.counter.rotation.y = Math.PI / 2; W.room.counter.position.set(3.7, 0, 0.55);

  // 주인공
  W.smith = makePerson('rine', { female: true, height: 1.62, skin: '#ffe2cc', hair: '#e8553a', hairStyle: 'ponytail', hairTie: '#ffd166', eye: '#d98a2a', top: '#f6f0e6', sleeve: '#ffe2cc', bottom: '#3d4b6e', legs: '#3d4b6e', boots: '#6a4028', apron: '#8a5232', gloves: '#a86e3e', goggles: true }, 1.62);
  scene.add(W.smith.root);
  W.hammer = buildHammer(); W.hammer.rotation.x = Math.PI / 2; W.hammer.position.set(0, -0.02, 0.02);
  W.smith.P.arms[0].hand.add(W.hammer);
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
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    post.setSize(innerWidth, innerHeight);
  });
  W.cam = { pos: CAM.home.pos.clone(), look: CAM.home.look.clone(), tPos: CAM.home.pos.clone(), tLook: CAM.home.look.clone(), shake: 0 };
  W.raycaster = new THREE.Raycaster();
}

/* ---------- 장소·카메라 ---------- */
export const SPOT = {
  home:    { p: v3(-1.5, 0, -1.35), r: 0 },
  anvil:   { p: v3(-1.5, 0, -1.35), r: 0 },
  furnace: { p: v3(-2.55, 0, -1.55), r: -2.3 },
  barrel:  { p: v3(-2.85, 0, 0.45), r: -Math.PI / 2 },
  counter: { p: v3(2.9, 0, 0.55), r: Math.PI / 2 },
  junk:    { p: v3(3.0, 0, -2.95), r: 0 },
};
export const CAM = {
  home:    { pos: v3(0.3, 6.0, 9.8), look: v3(0.4, 0.9, -0.6) },
  homeP:   { pos: v3(2.6, 6.0, 9.8), look: v3(2.7, 0.9, -0.6) },
  furnace: { pos: v3(-1.6, 3.4, 4.2), look: v3(-3.2, 0.9, -1.8) },
  anvil:   { pos: v3(-0.9, 3.0, 3.6), look: v3(-1.5, 0.95, -0.9) },
  barrel:  { pos: v3(-4.7, 2.6, 3.4), look: v3(-3.1, 0.95, 0.3) },
  reveal:  { pos: v3(-1.6, 2.4, 3.4), look: v3(-1.95, 1.45, -0.8) },
  shop:    { pos: v3(1.2, 4.6, 7.8), look: v3(3.6, 1.0, 0.6) },
  junk:    { pos: v3(1.6, 3.3, 3.6), look: v3(3.0, 0.85, -2.4) },
};
/** 단계별 무대 전환: 0단계 = 골목 노숙 터 */
export function setStageLook(stage) {
  const street = stage === 0, R = W.room;
  for (const o of R.indoor) o.visible = !street;
  R.alley.visible = street;
  W.firePos = street ? v3(-3.7, 1.0, -2.2) : v3(-3.7, 0.5, -2.05);
  W.smokePos = street ? v3(-3.7, 1.5, -2.2) : v3(-3.7, 4.0, -2.9);
  R.furnaceLight.position.set(-3.7, street ? 1.4 : 0.9, street ? -1.8 : -1.7);
  W.scene.background.set(street ? '#e9d6bc' : '#f6dcb4'); W.scene.fog.color.set(street ? '#e9d6bc' : '#f6dcb4');
  W.street = street;
}
export function camTo(name) { const c = CAM[name]; W.cam.tPos.copy(c.pos); W.cam.tLook.copy(c.look); }
export function shake(a = 0.08) { W.cam.shake = Math.max(W.cam.shake, a); }

/* ---------- 인물 애니메이터 ---------- */
function setupAnimator(p) {
  p.anim = { mode: 'idle', t: Math.random() * 10, speed: 1.7, target: null, resolve: null, swing: -1, swingRes: null, cheer: 0, blinkAt: R(1, 4), look: 0, carry: null, work: false };
  return p;
}
export function walkTo(p, pos, faceR) {
  return new Promise(res => { p.anim.mode = 'walk'; p.anim.target = pos.clone(); p.anim.faceR = faceR; p.anim.resolve = res; });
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
  Rg.update(dt);
  // 들고 가기: 왼팔을 앞으로 (클립 위에 덮어쓰기)
  A.carryW = lerp(A.carryW || 0, A.carry ? 1 : 0, Math.min(1, dt * 8));
  if (A.carryW > 0.01) Rg.armPose('L', [0.08, -0.75, 0.66], [0.05, 0.05, 1], A.carryW);
}

/* ---------- 손님 ---------- */
const HAIRS = ['#3a2a20', '#8a5a2a', '#e8c46a', '#2a2a3a', '#b0503a', '#d0d0d8', '#6a3a7a'];
const SKINS = ['#ffe2cc', '#f6d0b0', '#e8b890', '#c99a70', '#a8785a'];
const QUEUE = [v3(4.55, 0, 1.35), v3(4.55, 0, 0.45), v3(4.55, 0, -0.45)];
const DOOR = v3(9.5, 0, 3.4);
export function spawnCustomerModel(c) {
  const role = ROLES.find(r => r.id === c.role);
  const L = c.reg ? REGULARS.find(r => r.id === c.reg)?.look : null;
  const female = L ? L.female : Math.random() < 0.5;
  const glb = c.reg ? c.reg.replace(/^r_/, '') : c.role;
  const p = makePerson(glb, {
    female, height: L ? (female ? 1.6 : 1.7) : R(1.45, 1.72), skin: SKINS[L ? L.skin : Math.floor(Math.random() * SKINS.length)],
    hair: L ? L.hair : HAIRS[Math.floor(Math.random() * HAIRS.length)], hairStyle: L ? L.hairStyle : female ? (Math.random() < .5 ? 'long' : 'ponytail') : 'short',
    eye: L ? L.eye : ['#5a8fd8', '#4a9a5a', '#8a5a3a', '#7a5ad8'][Math.floor(Math.random() * 4)],
    top: role.cloth, bottom: '#4a3a30', boots: '#4a3020', hat: role.hat, hatColor: role.cloth,
  }, CH.meta[glb]?.h ? CH.meta[glb].h * (c.reg ? 1 : R(0.96, 1.04)) : undefined);
  setupAnimator(p);
  if (p.rig) p.idleClip = ['idle', 'wait', 'idle', 'talk'][Math.floor(Math.random() * 4)];
  p.root.position.copy(DOOR); W.scene.add(p.root);
  p.cid = c.id; p.root.traverse(o => { if (o.isMesh) o.userData.cid = c.id; });
  W.customers.set(c.id, p);
  layoutQueue();
  return p;
}
export function layoutQueue() {
  let i = 0;
  for (const [, p] of W.customers) {
    if (p.leaving) continue;
    const q = QUEUE[Math.min(i, 2)].clone(); i++;
    if (!p.slot || !p.slot.equals(q)) { p.slot = q; walkTo(p, q, -Math.PI / 2); }
  }
}
export async function customerLeave(cid, happy, item) {
  const p = W.customers.get(cid); if (!p) return;
  p.leaving = true; layoutQueue();
  if (happy) {
    if (item) { const m = buildItem(item); m.scale.setScalar(0.5); m.rotation.z = -0.6; p.P.arms[1].hand.add(m); p.anim.carry = true; }
    p.setMood('smile'); cheer(p, 0.7); FX.hearts(p.root.position.clone().add(v3(0, 1.8, 0)), 6);
    await wait(1.1);
  } else { p.setMood('sad'); await wait(0.5); }
  await walkTo(p, DOOR);
  W.scene.remove(p.root); W.customers.delete(cid);
}

/* ---------- 도제 ---------- */
const APPR_SPOTS = [[0.9, -2.75, 0], [1.55, -2.35, -1.2], [0.25, -2.35, 1.2]];
export function syncApprentices(n) {
  const want = Math.min(3, n);
  while (W.apprentices.length < want) {
    const i = W.apprentices.length;
    const p = makePerson(i % 2 ? 'appr_girl' : 'appr_boy', { female: i % 2 === 1, height: 1.38, skin: SKINS[i + 1], hair: ['#5a3a20', '#2a2a3a', '#e8c46a'][i], hairStyle: i % 2 ? 'ponytail' : 'short', eye: '#5a8fd8', top: '#c8a070', bottom: '#5a4a3a', apron: '#6a4a2a', boots: '#4a3020' }, 1.38);
    setupAnimator(p);
    const [x, z, r] = APPR_SPOTS[i]; p.root.position.set(x, 0, z); p.anim.faceR = r; p.root.rotation.y = r;
    const h = buildHammer(); h.scale.setScalar(0.8); h.rotation.x = Math.PI / 2; p.P.arms[0].hand.add(h);
    p.nextSwing = R(0.3, 1.5);
    W.scene.add(p.root); W.apprentices.push(p);
  }
}
export function apprPop(it) {
  const pos = W.room.subAnvil.position.clone().add(v3(0, 0.6, 0));
  FX.sparkleAround(pos, GRADES[it.g].color, 6, 0.3);
  if (it.g >= 2) FX.burst(pos, GRADES[it.g].color, 18);
}

/* ---------- 진열장 ---------- */
export function syncShowcase(items) {
  for (const o of W.showItems) W.scene.remove(o.m);
  W.showItems = [];
  items.forEach((it, i) => {
    const slot = W.room.slots[i]; if (!slot) return;
    const m = buildItem(it);
    const sz = m.userData.size; const sc = 0.55 / Math.max(sz.x, sz.y, 0.01);
    m.scale.setScalar(sc); m.position.copy(slot);
    W.scene.add(m); W.showItems.push({ m, it, ph: Math.random() * 6 });
  });
}

/* ---------- 아이템 공개 ---------- */
export function showReveal(item) {
  W.revealG.visible = true;
  W.revealG.position.set(-2.35, 1.55, -0.55);
  const col = new THREE.Color(GRADES[item.g].color);
  W.rays.children.forEach(r => { r.material.color.copy(col); r.material.opacity = [0.1, 0.18, 0.3, 0.4, 0.5, 0.6][item.g]; });
  W.glow.material.color.copy(col); W.glow.material.opacity = [0.2, 0.3, 0.45, 0.55, 0.65, 0.75][item.g]; W.glow.scale.setScalar(1.2 + item.g * 0.3);
  if (W.revealItem) W.revealG.remove(W.revealItem);
  const m = buildItem(item); const sz = m.userData.size; m.scale.setScalar(0.85 / Math.max(sz.x, sz.y, 0.01));
  W.revealItem = m; W.revealG.add(m); W.revealT = 0; W.revealGrade = item.g;
  FX.burst(W.revealG.position.clone(), GRADES[item.g].color, 12 + item.g * 14);
  W.bloom.strength = 0.3 + item.g * 0.05;
}
export function hideReveal() { W.revealG.visible = false; W.bloom.strength = 0.32; }

/* ---------- 단조용 소품 ---------- */
export function workpiece(sel, stage) {
  if (W.wp) { W.wp.parent?.remove(W.wp); W.wp = null; }
  if (stage === 'none') return;
  let m;
  if (stage === 'bar') {
    m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.12), toon('#ffb36b', { emissive: '#ff5a10', ei: 1.2, unique: true }));
  } else {
    m = buildItem({ ...sel, g: 0 }, stage === 'hot');
    const sz = m.userData.size; m.scale.setScalar(0.6 / Math.max(sz.x, sz.y, 0.01));
  }
  W.wp = m;
  return m;
}

/* ---------- 매 프레임 ---------- */
export function updateWorld(dt) {
  clockT += dt;
  for (let i = waiters.length - 1; i >= 0; i--) if (clockT >= waiters[i].at) { waiters[i].res(); waiters.splice(i, 1); }
  updatePerson(W.smith, dt);
  for (const [, p] of W.customers) updatePerson(p, dt);
  for (const p of W.apprentices) {
    updatePerson(p, dt);
    if (p.working) { p.nextSwing -= dt; if (p.nextSwing <= 0) { p.nextSwing = R(0.8, 1.4); swing(p).then(() => { FX.sparks(W.room.subAnvil.position.clone().add(v3(0, 0.5, 0)), 6, 0.6); }); } }
  }
  // 불꽃
  const t = clockT;
  for (const f of W.street ? W.room.alley.flames : W.room.flames) { const k = 1 + Math.sin(t * 9 + f.ph) * 0.18 + Math.sin(t * 23 + f.ph) * 0.08; f.m.scale.set(1, k * (W.fireBoost || 1), 1); f.m.position.y = f.base + (k - 1) * 0.1; }
  W.room.furnaceLight.intensity = (5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.6) * (W.fireBoost || 1);
  if (Math.random() < dt * 6 * (W.fireBoost || 1)) FX.ember(W.firePos);
  if (Math.random() < dt * (W.street ? 1.6 : 0.8)) FX.smoke(W.smokePos, 1, W.street ? '#c8c0b8' : '#e8ded4');
  if (Math.random() < dt * 3) FX.dust(v3(R(-1, 1), R(0.5, 3), R(-2.5, 0)));
  W.room.beams.forEach((b, i) => b.material.opacity = 0.28 + Math.sin(t * 0.4 + i) * 0.06);
  W.room.lantern.rotation.z = Math.sin(t * 0.8) * 0.04;
  // 고양이
  const cb = W.cat.userData; cb.body.scale.y = 0.75 + Math.sin(t * 1.6) * 0.025; cb.head.rotation.z = Math.sin(t * 0.7) * 0.05;
  if (Math.random() < dt * 0.35) FX.zzz(W.cat.position.clone().add(v3(0.3, 0.45, 0)));
  // 진열품
  for (const s of W.showItems) {
    s.m.rotation.y = Math.sin(t * 0.6 + s.ph) * 0.6;
    s.m.position.y = W.room.slots[W.showItems.indexOf(s)].y + Math.sin(t * 1.2 + s.ph) * 0.02;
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
  const c = W.cam, sk = Math.min(1, dt * 3.2);
  c.pos.lerp(c.tPos, sk); c.look.lerp(c.tLook, sk);
  W.camera.position.copy(c.pos);
  W.camera.position.x += Math.sin(t * 0.25) * 0.08; W.camera.position.y += Math.sin(t * 0.33) * 0.04;
  if (c.shake > 0) { W.camera.position.x += R(-1, 1) * c.shake; W.camera.position.y += R(-1, 1) * c.shake; c.shake = Math.max(0, c.shake - dt * 0.6); }
  W.camera.lookAt(c.look);
  updateFx(dt);
}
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
let iconR, iconScene, iconCam;
const iconCache = new Map();
export function itemIcon(desc, size = 128, silhouette = false) {
  const key = `${desc.bp}_${desc.metal}_${desc.gem || 'none'}_${desc.g || 0}_${silhouette ? 's' : ''}_${size}`;
  if (iconCache.has(key)) return iconCache.get(key);
  if (!iconR) {
    iconR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    iconR.setPixelRatio(1); iconR.outputColorSpace = THREE.SRGBColorSpace;
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight('#ffffff', '#806050', 2.2));
    const d = new THREE.DirectionalLight('#ffffff', 2); d.position.set(2, 3, 4); iconScene.add(d);
    iconCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); iconCam.position.set(0, 0, 3.2);
  }
  iconR.setSize(size, size);
  const m = buildItem({ bp: desc.bp, metal: desc.metal, gem: desc.gem || 'none', g: desc.g || 0 });
  const sz = m.userData.size; m.scale.setScalar(1.25 / Math.max(sz.x, sz.y, 0.01));
  m.rotation.set(0.15, -0.5, ['sword', 'dagger', 'great', 'rapier', 'spear', 'axe'].includes(desc.bp) ? -0.7 : 0);
  if (silhouette) m.traverse(o => { if (o.isMesh && !o.userData.isOutline) o.material = new THREE.MeshBasicMaterial({ color: '#4a3a30' }); });
  iconScene.add(m);
  iconR.render(iconScene, iconCam);
  const url = iconR.domElement.toDataURL();
  iconScene.remove(m);
  iconCache.set(key, url);
  return url;
}
