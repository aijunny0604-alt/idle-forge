/* =========================================================
   리깅된 애니풍 캐릭터 (GLB) + 애니메이션 클립 리타게팅
   - assets/chars/index.json : { models: { rine: { h: 1.62 }, ... } }
   - 클립: Quaternius Universal Animation Library 1·2 (CC0)
       anims_b.glb (UAL2, UE식 본 이름) = 기준 "소스 스켈레톤"
       anims_a.glb (UAL1, Rigify DEF- 본) 클립은 로드 때 UAL2 스켈레톤용으로 변환
   - 캐릭터마다 보이지 않는 소스 스켈레톤을 AnimationMixer로 재생하고,
     매 프레임 "보정 포즈 대비 월드 회전 델타"로 캐릭터 본(A-포즈 리그)에 옮긴다.
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from '../vendor/three/jsm/utils/SkeletonUtils.js';

const BASE = 'assets/chars/';
export const CH = { models: {}, src: null, clips: {}, meta: {}, ready: false, calib: {} };

/* 캐릭터 리그(우리 Blender 리그) ← UAL2 본.  [타깃, 소스, 소스자식, 타깃자식] (자식 = 방향 정렬용) */
const MAP_CHAR = [
  ['hips', 'pelvis', null, null],
  ['spine', 'spine_01', 'spine_03', 'chest'],
  ['chest', 'spine_03', 'neck_01', 'neck'],
  ['neck', 'neck_01', 'Head', 'head'],
  ['head', 'Head', null, null],
];
for (const [s, u] of [['L', 'l'], ['R', 'r']]) MAP_CHAR.push(
  [`upperArm_${s}`, `upperarm_${u}`, `lowerarm_${u}`, `lowerArm_${s}`],
  [`lowerArm_${s}`, `lowerarm_${u}`, `hand_${u}`, `hand_${s}`],
  [`hand_${s}`, `hand_${u}`, null, null],
  [`upperLeg_${s}`, `thigh_${u}`, `calf_${u}`, `lowerLeg_${s}`],
  [`lowerLeg_${s}`, `calf_${u}`, `foot_${u}`, `foot_${s}`],
  [`foot_${s}`, `foot_${u}`, null, null],
);
/* UAL2 ← UAL1 (클립 변환용) */
const MAP_AB = [
  ['pelvis', 'DEF-hips', null, null],
  ['spine_01', 'DEF-spine001', 'DEF-spine002', 'spine_02'],
  ['spine_02', 'DEF-spine002', 'DEF-spine003', 'spine_03'],
  ['spine_03', 'DEF-spine003', 'DEF-neck', 'neck_01'],
  ['neck_01', 'DEF-neck', 'DEF-head', 'Head'],
  ['Head', 'DEF-head', null, null],
];
for (const [u, A] of [['l', 'L'], ['r', 'R']]) MAP_AB.push(
  [`clavicle_${u}`, `DEF-shoulder${A}`, `DEF-upper_arm${A}`, `upperarm_${u}`],
  [`upperarm_${u}`, `DEF-upper_arm${A}`, `DEF-forearm${A}`, `lowerarm_${u}`],
  [`lowerarm_${u}`, `DEF-forearm${A}`, `DEF-hand${A}`, `hand_${u}`],
  [`hand_${u}`, `DEF-hand${A}`, null, null],
  [`thigh_${u}`, `DEF-thigh${A}`, `DEF-shin${A}`, `calf_${u}`],
  [`calf_${u}`, `DEF-shin${A}`, `DEF-foot${A}`, `foot_${u}`],
  [`foot_${u}`, `DEF-foot${A}`, `DEF-toe${A}`, `ball_${u}`],
  [`ball_${u}`, `DEF-toe${A}`, null, null],
);

/* 게임 상태 → 클립 */
export const CLIP = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', walkCarry: 'Walk_Carry_Loop', talk: 'Idle_Talking_Loop',
  wait: 'Idle_FoldArms_Loop', work: 'Interact', dig: 'Farm_Harvest', swing: 'Hammer_Strike',
  cheer: 'Dance_Loop', yes: 'Yes', sad: 'Idle_No_Loop', hurt: 'Hit_Head',
};

const loader = new GLTFLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

/* 툰 그라디언트(toon.js와 같은 단계) */
const grad = (() => {
  const d = new Uint8Array([80, 150, 215, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
/* 스키닝 대응 역헐(inverted hull) 외곽선: 스키닝 전에 원래 법선 방향으로 밀어냄 */
function outlineMaterial(thick, color = '#2b1d16') {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position) + normalize(normal) * ${thick.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'skinOutline' + thick;
  return m;
}
const OUTLINE = outlineMaterial(0.008);

async function preload() {
  let idx;
  try { idx = await (await fetch(BASE + 'index.json', { cache: 'no-store' })).json(); }
  catch (e) { console.warn('[chars] no index.json — procedural fallback'); return; }
  let A = null;
  const jobs = [
    load(BASE + 'anims_b.glb').then(g => { CH.src = g.scene; for (const c of g.animations) CH.clips[c.name] = c; }),
    load(BASE + 'anims_a.glb').then(g => { A = g; }).catch(e => console.warn('[chars] anims_a failed', e)),
  ];
  for (const [name, meta] of Object.entries(idx.models || {})) {
    jobs.push(load(BASE + name + '.glb').then(g => { prepModel(g.scene); CH.models[name] = g.scene; CH.meta[name] = meta; })
      .catch(e => console.warn('[chars] model failed', name, e)));
  }
  try { await Promise.all(jobs); } catch (e) { console.warn('[chars] anims failed', e); return; }
  if (A) for (const c of A.animations) CH.clips[c.name] = convertClip(c, A.scene, CH.src);
  for (const c of Object.values(CH.clips)) c.tracks = c.tracks.filter(t => !/^root\./.test(t.name));
  try { CH.clips.Hammer_Strike = makeHammerClip(); } catch (e) { console.warn('[chars] hammer clip failed', e); }
  measureSwing();
  CH.ready = true;
  console.log('[chars] loaded', Object.keys(CH.models).length, 'models,', Object.keys(CH.clips).length, 'clips');
}
export const charsReady = preload().catch(e => console.warn('[chars] preload error', e));

function prepModel(scene) {
  scene.traverse(o => {
    if (!o.isMesh) return;
    const src = o.material, map = src.map || null;
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
    o.material = new THREE.MeshToonMaterial({ color: map ? '#ffffff' : (src.color || '#cccccc'), map, gradientMap: grad });
    o.castShadow = true; o.receiveShadow = false;
  });
}

/* ---------- 리타게팅 공통 ---------- */
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Vector3();
function relQuat(o, rig, out) { o.updateWorldMatrix(true, false); o.matrixWorld.decompose(_v, out, _s); rig.getWorldQuaternion(_q2); return out.premultiply(_q2.invert()); }
function relPos(o, rig, out) { o.updateWorldMatrix(true, false); o.getWorldPosition(out); return rig.worldToLocal(out); }

/**
 * src 스켈레톤을 tgt 레스트 포즈 방향에 맞춘 "보정 포즈"를 만들고 회전 델타 정보를 돌려준다.
 * map: [tName, sName, sChild, tChild]
 */
function calibrate(rig, src, tgt, map, hipsT, hipsS) {
  rig.updateMatrixWorld(true);
  const S = n => src.getObjectByName(n), T = n => tgt.getObjectByName(n);
  // 방향 맞추기: 소스 왼팔이 타깃 왼팔 쪽(+X)에 있어야 함
  const sl = map.find(m => /upper_?arm.*[lL]$|upperArm_L|upperarm_l/.test(m[0]));
  const la = relPos(S(sl[1]), rig, new THREE.Vector3()), lt = relPos(T(sl[0]), rig, new THREE.Vector3());
  if (Math.sign(la.x) !== Math.sign(lt.x)) { src.rotation.y += Math.PI; rig.updateMatrixWorld(true); }
  // 크기: 골반 높이 비율
  const sh = relPos(S(hipsS), rig, new THREE.Vector3()).y - relPos(src, rig, new THREE.Vector3()).y;
  const th = relPos(T(hipsT), rig, new THREE.Vector3()).y - relPos(tgt, rig, new THREE.Vector3()).y;
  src.scale.multiplyScalar(th / sh); rig.updateMatrixWorld(true);
  for (const [t, s, sc, tc] of map) {
    if (!sc || !S(s) || !T(t) || !S(sc) || !T(tc)) continue;
    const sb = S(s);
    const ds = relPos(S(sc), rig, new THREE.Vector3()).sub(relPos(sb, rig, new THREE.Vector3())).normalize();
    const dt = relPos(T(tc), rig, new THREE.Vector3()).sub(relPos(T(t), rig, new THREE.Vector3())).normalize();
    const rot = new THREE.Quaternion().setFromUnitVectors(ds, dt);
    const wq = relQuat(sb, rig, new THREE.Quaternion()), pq = relQuat(sb.parent, rig, new THREE.Quaternion());
    sb.quaternion.copy(pq.invert().multiply(rot.multiply(wq)));
    sb.updateMatrixWorld(true);
  }
  const names = new Set(map.map(m => m[0]));
  const cal = [];
  for (const [t, s] of map) {
    const sb = S(s), tb = T(t); if (!sb || !tb) continue;
    const pq = names.has(tb.parent.name) ? null : relQuat(tb.parent, rig, new THREE.Quaternion());
    cal.push({ t, s, qs: relQuat(sb, rig, new THREE.Quaternion()).invert(), qt: relQuat(tb, rig, new THREE.Quaternion()), pq });
  }
  const ht = T(hipsT);
  return {
    cal, srcRot: src.rotation.y, srcScale: src.scale.x, hipsT, hipsS,
    hipsSrc0: relPos(S(hipsS), rig, new THREE.Vector3()), hipsPos0: ht.position.clone(),
    hipsParentQ: relQuat(ht.parent, rig, new THREE.Quaternion()),
  };
}
/** 보정 정보로 src 현재 포즈를 tgt 본에 적용. rq: 이름→리그 기준 월드 회전(출력) */
function applyRetarget(C, rig, src, sb, tb, rq, hipK = 0.5) {
  rig.updateMatrixWorld(true);
  const rigInv = rig.getWorldQuaternion(new THREE.Quaternion()).invert();
  src.updateMatrixWorld(true);
  for (const c of C.cal) {
    sb[c.s].matrixWorld.decompose(_v, _q, _s);
    const w = _q.premultiply(rigInv).multiply(c.qs).multiply(c.qt);
    const t = tb[c.t], pq = c.pq || rq[t.parent.name];
    (rq[c.t] || (rq[c.t] = new THREE.Quaternion())).copy(w);
    t.quaternion.copy(_q2.copy(pq).invert().multiply(w));
  }
  const sh = sb[C.cal.find(c => c.t === C.hipsT).s];
  sh.getWorldPosition(_v); rig.worldToLocal(_v);
  _v.sub(C.hipsSrc0); _v.x *= hipK; _v.z *= hipK;
  _v.applyQuaternion(_q.copy(C.hipsParentQ).invert());
  const th = tb[C.hipsT];
  th.parent.getWorldScale(_s); rig.getWorldScale(_v2);
  th.position.copy(C.hipsPos0).addScaledVector(_v, _v2.x / _s.x);
}
function boneMaps(C, src, tgt) {
  const tb = {}, sb = {};
  for (const c of C.cal) { tb[c.t] = tgt.getObjectByName(c.t); sb[c.s] = src.getObjectByName(c.s); }
  return { tb, sb };
}

/* UAL1 클립 → UAL2 스켈레톤 클립 (30fps 샘플링) */
function convertClip(clip, aScene, bScene) {
  const rig = new THREE.Group(), a = skClone(aScene), b = skClone(bScene);
  rig.add(a, b);
  const C = calibrate(rig, a, b, MAP_AB, 'pelvis', 'DEF-hips');
  const { tb, sb } = boneMaps(C, a, b), rq = {};
  const mix = new THREE.AnimationMixer(a); mix.clipAction(clip).play();
  const fps = 30, n = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times = new Float32Array(n), qv = {}, pv = new Float32Array(n * 3);
  for (const c of C.cal) qv[c.t] = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration, i / fps); times[i] = t;
    mix.setTime(t);
    applyRetarget(C, rig, a, sb, tb, rq, 1);
    for (const c of C.cal) tb[c.t].quaternion.toArray(qv[c.t], i * 4);
    tb.pelvis.position.toArray(pv, i * 3);
  }
  const tracks = C.cal.map(c => new THREE.QuaternionKeyframeTrack(`${c.t}.quaternion`, times, qv[c.t]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/* 모루 망치질 클립 (라이브러리에 위→아래 내려치기가 없어 UAL2 스켈레톤에 키프레임으로 제작)
   Idle_Loop 첫 포즈를 바탕으로 척추·오른팔(망치)·왼팔(집게) 방향 키를 잡는다. */
function makeHammerClip() {
  const s = skClone(CH.src), mix = new THREE.AnimationMixer(s);
  const idle = CH.clips[CLIP.idle];
  const B = n => s.getObjectByName(n);
  const lsign = Math.sign(B('upperarm_l').getWorldPosition(new THREE.Vector3()).x - B('upperarm_r').getWorldPosition(new THREE.Vector3()).x) || 1;
  const fsign = Math.sign(B('ball_l').getWorldPosition(new THREE.Vector3()).z - B('foot_l').getWorldPosition(new THREE.Vector3()).z) || 1;
  const D = (x, y, z) => new THREE.Vector3(x * lsign, y, z * fsign).normalize();   // 몸 기준(+X 왼쪽, +Z 앞) → 스켈레톤 기준
  const bones = []; s.traverse(o => { if (o.isBone || o.type === 'Object3D') if (o.name && o !== s) bones.push(o); });
  const keyable = bones.filter(b => !/index|middle|pinky|ring|thumb|leaf/.test(b.name));
  const aimBone = (name, childName, dir) => {
    const b = B(name), c = B(childName); s.updateMatrixWorld(true);
    const cur = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    const rot = new THREE.Quaternion().setFromUnitVectors(cur, dir);
    const wq = b.getWorldQuaternion(new THREE.Quaternion()), pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(rot.multiply(wq))); b.updateMatrixWorld(true);
  };
  const bend = (name, ang) => { // 앞으로 숙이기(+) — 몸의 X축 기준
    const b = B(name); s.updateMatrixWorld(true);
    const ax = new THREE.Vector3(lsign, 0, 0);
    const wq = b.getWorldQuaternion(new THREE.Quaternion()), pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    const r = new THREE.Quaternion().setFromAxisAngle(ax, ang * fsign);
    b.quaternion.copy(pq.invert().multiply(r.multiply(wq))); b.updateMatrixWorld(true);
  };
  // [시간, 척추 숙임, 오른 위팔, 오른 아래팔, 왼 위팔, 왼 아래팔]
  const K = [
    [0.00, 0.06, D(-0.15, -0.85, 0.5), D(-0.05, -0.45, 0.9), D(0.25, -0.8, 0.5), D(-0.15, -0.35, 0.92)],
    [0.08, 0.02, D(-0.18, -0.2, 0.95), D(-0.05, 0.5, 0.85), D(0.25, -0.8, 0.5), D(-0.15, -0.35, 0.92)],
    [0.15, -0.04, D(-0.2, 0.55, 0.8), D(-0.05, 0.95, -0.2), D(0.25, -0.78, 0.52), D(-0.15, -0.33, 0.93)],
    [0.21, -0.08, D(-0.2, 0.92, 0.3), D(-0.05, 0.35, -0.93), D(0.25, -0.75, 0.55), D(-0.15, -0.3, 0.94)],
    [0.25, 0.08, D(-0.15, 0.4, 0.9), D(-0.05, 0.25, 0.97), D(0.25, -0.75, 0.55), D(-0.15, -0.35, 0.92)],
    [0.28, 0.22, D(-0.1, -0.35, 0.93), D(0.0, -0.8, 0.6), D(0.25, -0.8, 0.5), D(-0.15, -0.4, 0.9)],
    [0.36, 0.18, D(-0.1, -0.45, 0.88), D(0.0, -0.65, 0.76), D(0.25, -0.8, 0.5), D(-0.15, -0.4, 0.9)],
    [0.60, 0.06, D(-0.15, -0.85, 0.5), D(-0.05, -0.45, 0.9), D(0.25, -0.8, 0.5), D(-0.15, -0.35, 0.92)],
  ];
  const vals = new Map(keyable.map(b => [b.name, []])), pv = [];
  mix.clipAction(idle).play(); mix.setTime(0);
  const base = new Map(keyable.map(b => [b.name, b.quaternion.clone()]));
  const pelvis0 = B('pelvis').position.clone();
  for (const [, sp, ru, rl, lu, ll] of K) {
    for (const b of keyable) b.quaternion.copy(base.get(b.name));
    B('pelvis').position.copy(pelvis0);
    bend('spine_01', sp * 0.4); bend('spine_03', sp * 0.6);
    aimBone('upperarm_r', 'lowerarm_r', ru); aimBone('lowerarm_r', 'hand_r', rl);
    aimBone('upperarm_l', 'lowerarm_l', lu); aimBone('lowerarm_l', 'hand_l', ll);
    for (const b of keyable) vals.get(b.name).push(...b.quaternion.toArray());
    pv.push(pelvis0.x, pelvis0.y - Math.max(0, sp) * 0.06, pelvis0.z);
  }
  const times = K.map(k => k[0]);
  const tracks = keyable.map(b => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, vals.get(b.name)));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip('Hammer_Strike', 0.6, tracks);
}

/* 망치질 타격 프레임: 오른손이 가장 높은 순간 이후 가장 낮아지는 순간 */
function measureSwing() {
  if (CLIP.swing === 'Hammer_Strike') { CH.swingTop = 0.21; CH.swingHit = 0.28; return; }
  const sw = CH.clips[CLIP.swing]; if (!sw) return;
  const s = skClone(CH.src), mix = new THREE.AnimationMixer(s); mix.clipAction(sw).play();
  const hand = s.getObjectByName('hand_r'), p = new THREE.Vector3();
  let top = { y: -1e9, t: 0 }, hit = { y: 1e9, t: sw.duration * 0.6 };
  const ys = [];
  for (let t = 0; t <= sw.duration + 1e-6; t += 1 / 60) { mix.setTime(t); s.updateMatrixWorld(true); hand.getWorldPosition(p); ys.push([t, p.y]); if (p.y > top.y) top = { y: p.y, t }; }
  for (const [t, y] of ys) if (t > top.t && y < hit.y) hit = { y, t };
  CH.swingTop = top.t; CH.swingHit = hit.t;
}

/* ---------- 인스턴스 ---------- */
export function hasChar(name) { return CH.ready && !!CH.models[name]; }

/**
 * 반환: buildPerson과 같은 모양 { root, P, s, setMood } + rig(애니메이션 제어)
 * P.arms[i].hand = 손 본에 붙은 부착점 (0 = 오른손, 1 = 왼손; 절차 모델과 같은 순서)
 */
export function buildCharPerson(name, opts = {}) {
  const proto = CH.models[name];
  const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const tgt = skClone(proto); rig.add(tgt);
  if (opts.height && CH.meta[name]?.h) rig.scale.setScalar(opts.height / CH.meta[name].h);
  const src = skClone(CH.src); rig.add(src);
  const meshes = [];
  tgt.traverse(o => {
    if (o.isSkinnedMesh) {
      o.frustumCulled = false; meshes.push(o); o.raycast = () => {};
      const ol = new THREE.SkinnedMesh(o.geometry, OUTLINE); ol.bind(o.skeleton, o.bindMatrix);
      ol.frustumCulled = false; ol.raycast = () => {}; ol.userData.isOutline = true; ol.castShadow = false; o.parent.add(ol);
    }
  });
  const C = CH.calib[name] || (CH.calib[name] = calibrate(rig, src, tgt, MAP_CHAR, 'hips', 'pelvis'));
  src.rotation.y = C.srcRot; src.scale.setScalar(C.srcScale);
  const { tb, sb } = boneMaps(C, src, tgt), rq = {};

  // 손 부착점: 절차 모델의 손 좌표계(팔을 내렸을 때 몸 좌표계와 같음)를 흉내
  const P = { eyes: [], mouth: new THREE.Object3D(), tail: null, arms: [] };
  rig.updateMatrixWorld(true);
  for (const s of ['R', 'L']) {
    const hand = tb['hand_' + s], lo = tb['lowerArm_' + s];
    const wp = relPos(hand, rig, new THREE.Vector3()), ep = relPos(lo, rig, new THREE.Vector3());
    const dir = wp.clone().sub(ep).normalize();
    const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const at = new THREE.Group();
    at.quaternion.copy(relQuat(hand, rig, new THREE.Quaternion()).invert().multiply(want));
    const pos = wp.clone().addScaledVector(dir, ep.distanceTo(wp) * 0.3);
    hand.add(at); at.position.copy(hand.worldToLocal(rig.localToWorld(pos.clone())));
    at.updateWorldMatrix(true, false); at.matrixWorld.decompose(_v, _q, _s); rig.getWorldScale(_v2);
    at.scale.set(_v2.x / _s.x, _v2.y / _s.y, _v2.z / _s.z);
    P.arms.push({ hand: at, sh: new THREE.Object3D(), el: new THREE.Object3D() });
  }
  P.hips = new THREE.Object3D(); P.head = new THREE.Object3D(); P.neck = new THREE.Object3D();
  P.legs = [0, 1].map(() => ({ hp: new THREE.Object3D(), kn: new THREE.Object3D() }));

  // 그림자 원 + 선택용 캡슐(안 보임)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), new THREE.MeshBasicMaterial({ color: '#2a1608', transparent: true, opacity: 0.22, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; root.add(blob);
  const pick = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 2, 8), new THREE.MeshBasicMaterial({ visible: false }));
  pick.position.y = 0.8; root.add(pick);

  const mixer = new THREE.AnimationMixer(src), acts = {};
  const act = (k) => {
    if (acts[k]) return acts[k];
    const clip = CH.clips[CLIP[k] || k]; if (!clip) return null;
    return (acts[k] = mixer.clipAction(clip));
  };
  const restDir = {};
  for (const sd of ['L', 'R']) {
    const pu = relPos(tb['upperArm_' + sd], rig, new THREE.Vector3()), pl = relPos(tb['lowerArm_' + sd], rig, new THREE.Vector3()), ph = relPos(tb['hand_' + sd], rig, new THREE.Vector3());
    restDir[sd] = [pl.clone().sub(pu).normalize(), ph.clone().sub(pl).normalize()];
  }
  const qtOf = {}; for (const c of C.cal) qtOf[c.t] = c.qt;
  // 가중치는 직접 관리: 기본 루프들끼리 크로스페이드, 원샷은 기본 위에 덮어씀(기본 = 1 - 원샷)
  const W8 = new Map(); // action -> { w, target, rate, kind }
  const R = {
    mixer, base: null, baseKey: null, oneShot: null, oneShotKey: null, onDone: null,
    has: (k) => !!(CH.clips[CLIP[k] || k]),
    setBase(k, fade = 0.25) {
      if (R.baseKey === k) return;
      const a = act(k) || act('idle'); if (!a) return;
      for (const [x, st] of W8) if (st.kind === 'base' && x !== a) { st.target = 0; st.rate = 1 / Math.max(fade, 1e-3); }
      const st = W8.get(a);
      if (!st || st.w <= 0) { a.reset(); a.setLoop(THREE.LoopRepeat); a.play(); }
      a.timeScale = 1;
      W8.set(a, { w: st ? st.w : (R.base ? 0 : 1), target: 1, rate: 1 / Math.max(fade, 1e-3), kind: 'base' });
      R.base = a; R.baseKey = k;
    },
    play(k, { fade = 0.12, speed = 1, onDone = null, from = 0, loop = false } = {}) {
      const a = act(k); if (!a) { onDone && onDone(); return null; }
      if (R.oneShot && R.oneShot !== a) { const st = W8.get(R.oneShot); if (st) { st.target = 0; st.rate = 1 / fade; } }
      const prev = W8.get(a);
      a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true;
      a.timeScale = speed; a.time = from; a.play();
      W8.set(a, { w: prev && prev.kind === 'shot' ? prev.w : 0, target: 1, rate: 1 / Math.max(fade, 1e-3), kind: 'shot' });
      R.oneShot = a; R.oneShotKey = k; R.onDone = onDone;
      return a;
    },
    stopOneShot(fade = 0.2) {
      if (!R.oneShot) return;
      const st = W8.get(R.oneShot); if (st) { st.target = 0; st.rate = 1 / Math.max(fade, 1e-3); }
      R.oneShot = null; R.oneShotKey = null;
    },
    update(dt) {
      let shotW = 0;
      for (const [a, st] of W8) {
        st.w += Math.sign(st.target - st.w) * Math.min(Math.abs(st.target - st.w), st.rate * dt);
        if (st.kind === 'shot') shotW = Math.max(shotW, st.w);
      }
      for (const [a, st] of W8) {
        if (st.w <= 0 && st.target === 0) { a.stop(); W8.delete(a); continue; }
        a.setEffectiveWeight(st.kind === 'base' ? st.w * (1 - shotW) + 1e-4 : st.w);
      }
      mixer.update(dt);
      const o = R.oneShot;
      if (o && o.loop === THREE.LoopOnce && o.time >= o.getClip().duration - 1e-3) {
        const f = R.onDone; R.onDone = null; R.stopOneShot(0.3); f && f();
      }
      applyRetarget(C, rig, src, sb, tb, rq);
    },
    /** 팔 방향 덮어쓰기(들고 가기 등). 방향 = 몸 기준 (+Z 앞, +Y 위, +X 캐릭터 왼쪽) */
    armPose(sd, upDir, loDir, w) {
      const ua = 'upperArm_' + sd, la = 'lowerArm_' + sd;
      if (!rq[ua] || !rq[la] || !rq.chest) return;
      const wu = new THREE.Quaternion().setFromUnitVectors(restDir[sd][0], _v.set(...upDir).normalize()).multiply(qtOf[ua]);
      const nu = rq[ua].clone().slerp(wu, w);
      const wl = new THREE.Quaternion().setFromUnitVectors(restDir[sd][1], _v.set(...loDir).normalize()).multiply(qtOf[la]);
      const nl = rq[la].clone().slerp(wl, w);
      tb[ua].quaternion.copy(_q.copy(rq.chest).invert().multiply(nu));
      tb[la].quaternion.copy(_q.copy(nu).invert().multiply(nl));
      rq[ua].copy(nu); rq[la].copy(nl);
    },
  };
  R.setBase('idle', 0);
  if (R.base) R.base.time = Math.random() * R.base.getClip().duration;
  R.update(0);

  const person = {
    root, P, s: 1, rig: R, glb: name, meshes,
    setMood(m) { person.mood = m; person.moodT = 0; },
  };
  return person;
}
