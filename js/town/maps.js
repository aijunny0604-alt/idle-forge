/* =========================================================
   마을·들판 맵 — 던전과 같은 전투 엔진(js/dungeon/index.js runDungeon(h, {map}))에 올리는 맵 정의
   - 모두 평지(y=0): 같은 쿼터뷰 카메라·클릭 이동(내비메쉬)·HP/MP 구슬·QWER·적 AI·전리품
   - town   : 해바라기 광장 — 가게·NPC·대장간 문·동/서 성문 포탈 (적 없음)
   - meadow : 햇살 들판·속삭이는 숲 — 몬스터 무리·정예·두목, 약초 덤불·통나무·광맥
   - mine   : 물소리 개울·바위골 광산 — 개울(다리 2개), 광맥·마력 결정, 굴 입구 = 던전
   에셋: Quaternius/KayKit CC0 키트(assets/town/town_kit.glb) — assets/town/CREDITS.md
   ========================================================= */
import * as THREE from 'three';
import * as G from '../game.js';
import * as U from '../ui.js';
import * as Q from '../story.js';
import { makePerson, animatePerson, wait } from '../world.js';
import { hasChar, charPending, prioritizeChars } from '../chars.js';
import { QUALITY } from '../post.js';
import { SFX, AUDIO } from '../audio.js';
import { loadTownKit, bake, inst, WIND, MATS } from './kit.js';
import { season, applySeason, seasonize, gradeFor, createAmbient, SEASON_KO, SEASON_ICON } from '../mood.js';
import { buildSky, buildGrass, waterMaterial, SKY, fbm } from './terrain.js';
import { housePartsOf, rng } from './layout.js';
import { NPCS, LOOK, SKINS } from './npc.js';
import { townState, zoneDefs, ZONES, zoneLevel, mobDrop, depositDrop, depositReady, depositBroken, DEPOSITS, dayTime, phase, weather, PHASE_KO, WEATHER_KO, PHASE_ICON, WEATHER_ICON, bonusText } from './gather.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 충돌·걷기 (맵마다 따로) ---------- */
function makeCol(rect) {
  const boxes = [], circles = [];
  let water = null, bridges = [];
  const blocked = (x, z, r) => {
    for (const b of boxes) { const dx = x - b.x, dz = z - b.z, c = Math.cos(-b.ry), s = Math.sin(-b.ry); if (Math.abs(dx * c - dz * s) < b.hw + r && Math.abs(dx * s + dz * c) < b.hd + r) return true; }
    for (const c of circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return true;
    return false;
  };
  const onBridge = (x, z) => bridges.some(b => Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd);
  const walkable = (x, z, r = 0.35) => {
    if (x < rect[0] + r || x > rect[1] - r || z < rect[2] + r || z > rect[3] - r) return false;
    if (water && water(x, z, r) && !onBridge(x, z)) return false;
    return !blocked(x, z, r);
  };
  return { boxes, circles, blocked, walkable, onBridge, setWater: f => { water = f; }, bridges };
}
/** 걸을 수 있는 칸 → 내비메쉬 입력 삼각형 + 미니맵 칸 */
function navOf(col, rect, colorAt) {
  const G2 = 0.5, pos = [], idx = []; let n = 0;
  for (let x = rect[0]; x < rect[1]; x += G2) for (let z = rect[2]; z < rect[3]; z += G2) {
    if (!col.walkable(x + G2 / 2, z + G2 / 2, 0.05)) continue;
    pos.push(x, 0, z, x + G2, 0, z, x + G2, 0, z + G2, x, 0, z + G2); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4;
  }
  const T = 2.4, cells = new Map();
  for (let x = Math.floor(rect[0] / T); x <= Math.floor(rect[1] / T); x++) for (let z = Math.floor(rect[2] / T); z <= Math.floor(rect[3] / T); z++) {
    const cx = (x + 0.5) * T, cz = (z + 0.5) * T;
    cells.set(x + ',' + z, { room: 0, col: col.walkable(cx, cz, 0.3) ? colorAt(cx, cz) : 'rgba(60,90,50,.55)' });
  }
  return { navInput: { positions: new Float32Array(pos), indices: new Uint32Array(idx) }, cells };
}

/* ---------- 하늘·빛·시간대 ---------- */
const KEYS = [[0.00, 'night'], [0.19, 'night'], [0.26, 'morning'], [0.36, 'day'], [0.64, 'day'], [0.73, 'evening'], [0.81, 'evening'], [0.88, 'night'], [1.0, 'night']];
const PRESET = {
  day: { sun: '#fff0d4', si: 2.6, hs: '#d6ecff', hg: '#86b060', hi: 1.5, top: '#3c9cf0', mid: '#a4d6ff', hor: '#fff3dc', fog: '#cfe5f2', grass: '#ffffff' },
  morning: { sun: '#ffd6aa', si: 2.1, hs: '#ffe2cc', hg: '#8aa868', hi: 1.35, top: '#6aa6ea', mid: '#ffd2bc', hor: '#ffe8cc', fog: '#f2dccd', grass: '#fff0e0' },
  evening: { sun: '#ffa86a', si: 2.0, hs: '#ffc8a0', hg: '#8a8058', hi: 1.2, top: '#5868c0', mid: '#ff9e76', hor: '#ffd29c', fog: '#eebc96', grass: '#ffd6b0' },
  night: { sun: '#a8c0ff', si: 0.9, hs: '#7a90d0', hg: '#34444a', hi: 1.05, top: '#0c1638', mid: '#24366e', hor: '#4a5c90', fog: '#34466e', grass: '#9aaae0' },
};
const _ca = new THREE.Color(), _cb = new THREE.Color();
function tod(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1], k = t1 > t0 ? (t - t0) / (t1 - t0) : 0, A = PRESET[a], B = PRESET[b], out = {};
  for (const key in A) out[key] = typeof A[key] === 'number' ? lerp(A[key], B[key], k) : '#' + _ca.set(A[key]).lerp(_cb.set(B[key]), k).getHexString();
  return out;
}
function makeEnv(scene, camera, { fogNear = 34, fogFar = 95 } = {}) {
  camera.far = 1200; camera.updateProjectionMatrix();
  scene.fog = new THREE.Fog('#cfe5f2', fogNear, fogFar);
  const hemi = new THREE.HemisphereLight('#d6ecff', '#86b060', 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d4', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(QUALITY.tier >= 2 ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const sky = buildSky(); scene.add(sky);
  // 비: 카메라 주변 선분
  const RN = [600, 1200, 1800][QUALITY.tier], rp = new Float32Array(RN * 6);
  for (let i = 0; i < RN; i++) { rp[i * 6] = rp[i * 6 + 3] = (Math.random() - 0.5) * 36; rp[i * 6 + 1] = Math.random() * 18; rp[i * 6 + 4] = rp[i * 6 + 1] + 0.5; rp[i * 6 + 2] = rp[i * 6 + 5] = (Math.random() - 0.5) * 36; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.45, fog: false })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const E = { hemi, sun, sky, rain, rp, RN, last: null, t: 0, grassMat: null, fogNear, fogFar };
  // 계절·공기 입자: 계절 입자(꽃잎/꽃가루/낙엽/눈) + 밤 반딧불(봄·여름) — js/mood.js
  E.season = season(); E.SP = applySeason(E.season);
  E.amb = createAmbient(E.SP.particle, { tier: QUALITY.tier }); if (E.amb) scene.add(E.amb);
  E.flies = (E.season === 'spring' || E.season === 'summer') ? createAmbient('firefly', { box: 30, tier: QUALITY.tier }) : null; if (E.flies) scene.add(E.flies);
  E.snowFall = E.season === 'winter' ? createAmbient('snow', { tier: QUALITY.tier }) : null;   // 겨울 '비' = 함박눈
  if (E.snowFall) { E.snowFall.userData.U.uFall.value = 2.2; E.snowFall.userData.U.uSize.value = 0.11; E.snowFall.visible = false; scene.add(E.snowFall); }
  E.mood = () => E.grade || gradeFor(dayTime(), E.season, weather());
  E.apply = () => {
    const t = dayTime(), w = weather(), P = tod(t);
    const dim = w === 'rain' ? 0.55 : w === 'cloudy' ? 0.78 : 1, grey = w === 'rain' ? 0.5 : w === 'cloudy' ? 0.3 : 0, g = new THREE.Color('#b8c0c8');
    const col = h => new THREE.Color(h).lerp(g, grey);
    sun.color.copy(col(P.sun)); sun.intensity = P.si * dim;
    hemi.color.copy(col(P.hs)); hemi.groundColor.copy(col(P.hg)); hemi.intensity = P.hi * (0.8 + dim * 0.2);
    SKY.top.value.copy(col(P.top)); SKY.mid.value.copy(col(P.mid)); SKY.hor.value.copy(col(P.hor)); SKY.sunCol.value.copy(col(P.sun)).multiplyScalar(dim);
    scene.fog.color.copy(col(P.fog)); scene.fog.near = w === 'rain' ? fogNear * 0.6 : fogNear; scene.fog.far = w === 'rain' ? fogFar * 0.7 : fogFar;
    const ang = (t - 0.25) * PI * 2; SKY.sunDir.value.set(Math.cos(ang) * 0.6, 0.55, -0.6).normalize();
    if (E.grassMat) { E.grassMat.uniforms.uSun.value.copy(col(P.grass)).multiplyScalar(0.75 + dim * 0.25); E.grassMat.uniforms.uWind.value = w === 'rain' ? 1.8 : 1; }
    WIND.strength.value = w === 'rain' ? 1.8 : 1;
    rain.visible = w === 'rain' && !E.snowFall;
    if (E.snowFall) E.snowFall.visible = w === 'rain';
    E.grade = gradeFor(t, E.season, w);
    const nt = E.grade.night;
    if (E.grassMat) E.grassMat.uniforms.uSun.value.multiply(_ca.set(E.SP.grass));
    if (E.amb) { const pd = E.SP.particle === 'pollen'; E.amb.userData.U.uAlpha.value = pd ? 1 - nt : E.SP.particle === 'petal' || E.SP.particle === 'leaf' ? 1 - nt * 0.5 : 1; }
    if (E.flies) E.flies.userData.U.uAlpha.value = nt * (w === 'rain' ? 0.3 : 1);
    const glass = MATS.get('MI_WindowGlass'); if (glass) glass.emissiveIntensity = 0.35 + nt * 1.6;   // 밤엔 창문 불빛
    const key = phase(t) + w + E.season;
    if (E.last && key !== E.last && E.hud) E.hud.feed(`${SEASON_ICON[E.season]} ${SEASON_KO[E.season]} · ${PHASE_ICON[phase(t)]} ${PHASE_KO[phase(t)]} · ${E.snowFall && w === 'rain' ? '눈' : WEATHER_KO[w]}${bonusText() ? ` — ${bonusText()}` : ''}`);
    E.last = key;
  };
  E.update = (dt, camPos, player) => {
    E.t -= dt; if (E.t <= 0) { E.t = 1; E.apply(); }
    sky.position.copy(camPos);
    E.amb?.userData.tick(dt, player); E.flies?.userData.tick(dt, player); if (E.snowFall?.visible) E.snowFall.userData.tick(dt, player);
    if (rain.visible) {
      for (let i = 0; i < RN; i++) { const o = i * 6; rp[o + 1] -= dt * 20; rp[o + 4] -= dt * 20; if (rp[o + 1] < -1) { rp[o + 1] = 17 + Math.random() * 3; rp[o + 4] = rp[o + 1] + 0.5; } }
      rg.attributes.position.needsUpdate = true; rain.position.set(player.x, 0, player.z);
    }
  };
  E.apply();
  return E;
}
export function clockText() {
  const t = dayTime(), hh = Math.floor(t * 24), mm = Math.floor((t * 24 % 1) * 60), w = weather();
  const s = season();
  return `${SEASON_ICON[s]} ${SEASON_KO[s]} · ${PHASE_ICON[phase(t)]} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${s === 'winter' && w === 'rain' ? '🌨️ 눈' : `${WEATHER_ICON[w]} ${WEATHER_KO[w]}`}`;
}

/* ---------- 나무 다리: 판자 하나하나 (색·높이·기울기 조금씩 다르게) + 받침 들보 + 말뚝 ---------- */
function plankBridge(b, R) {
  const g = new THREE.Group();
  const gd = new Uint8Array([120, 190, 235, 255]), gt = new THREE.DataTexture(gd, 4, 1, THREE.RedFormat); gt.minFilter = gt.magFilter = THREE.NearestFilter; gt.needsUpdate = true;
  const mat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: gt });
  const W = b.hd * 2 + 0.3, n = Math.floor((b.hw * 2) / 0.44);
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.09, 1), mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const woods = ['#b88a5a', '#a87a4c', '#c4986a', '#9a6c42', '#b07f52'];
  for (let i = 0; i < n; i++) {
    const x = b.x - b.hw + 0.22 + i * 0.44, len = W - R() * 0.25;
    e.set((R() - 0.5) * 0.03, (R() - 0.5) * 0.05, (R() - 0.5) * 0.04); q.setFromEuler(e);
    m.compose(v3(x, 0.2 + R() * 0.02, b.z + (R() - 0.5) * 0.12), q, v3(1, 1, len)); planks.setMatrixAt(i, m);
    planks.setColorAt(i, c.set(woods[Math.floor(R() * woods.length)]).multiplyScalar(0.9 + R() * 0.2));
  }
  planks.castShadow = planks.receiveShadow = true; g.add(planks);
  const beamM = new THREE.MeshToonMaterial({ color: '#6e4a2c', gradientMap: gt });
  for (const sz of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(b.hw * 2 + 0.4, 0.22, 0.26), beamM); beam.position.set(b.x, 0.06, b.z + sz * (b.hd - 0.15)); beam.castShadow = true; g.add(beam);
    for (let dx = -b.hw + 0.4; dx <= b.hw; dx += 2.2) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.1, 7), beamM); post.position.set(b.x + dx, -0.3, b.z + sz * (b.hd + 0.05)); g.add(post); }
  }
  // 못 자국 (판자 양끝 작은 점)
  const nails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: '#4a3a30' }), n * 2);
  for (let i = 0; i < n; i++) for (const sz of [-1, 1]) { m.makeTranslation(b.x - b.hw + 0.22 + i * 0.44, 0.255, b.z + sz * (b.hd - 0.15)); nails.setMatrixAt(i * 2 + (sz > 0 ? 1 : 0), m); }
  g.add(nails);
  return g;
}

/* ---------- 광장 분수: 돌 받침 + 물 + 가운데 기둥·물그릇 + 물방울 ---------- */
/** 안 움직이는 배경(집·나무·소품·땅) — 위치 행렬을 한 번만 계산하고 매 프레임 다시 계산하지 않는다 (마을 CPU 의 1/3 이 이거였다) */
function freezeStatic(root) {
  root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  root.updateMatrixWorld(true); root.matrixWorldAutoUpdate = false;
}
function makeFountain() {
  const g = new THREE.Group();
  const gd = new Uint8Array([140, 200, 240, 255]), gt = new THREE.DataTexture(gd, 4, 1, THREE.RedFormat); gt.minFilter = gt.magFilter = THREE.NearestFilter; gt.needsUpdate = true;
  const stone = new THREE.MeshToonMaterial({ color: '#cfc6b8', gradientMap: gt }), stone2 = new THREE.MeshToonMaterial({ color: '#b5aa9a', gradientMap: gt });
  const water = new THREE.MeshToonMaterial({ color: '#8fd0ee', gradientMap: gt, transparent: true, opacity: 0.85 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.05, 0.2, 28), stone2); ring.position.y = 0.1; g.add(ring);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.05, 28), water); pool.position.y = 0.42; g.add(pool);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.3, 12), stone); pillar.position.y = 0.85; g.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.35, 0.28, 18), stone); bowl.position.y = 1.5; g.add(bowl);
  const bowlW = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.03, 18), water); bowlW.position.y = 1.63; g.add(bowlW);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), stone); top.position.y = 1.8; g.add(top);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // 떨어지는 물방울 (점 몇 개, 매 프레임 town update 에서 움직임)
  const n = 36, dg = new THREE.BufferGeometry(), dp = new Float32Array(n * 3); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#e8f8ff', size: 0.09, transparent: true, opacity: 0.9, depthWrite: false }));
  g.add(drops); g.userData.drops = { dp, n, t: 0, geo: dg };
  return g;
}
function tickFountain(f, dt) {
  const D = f?.userData.drops; if (!D) return; D.t += dt;
  for (let i = 0; i < D.n; i++) {
    const ph = (D.t * 0.9 + i / D.n) % 1, a = i * 2.39;
    const r = 0.7 + ph * 0.35, y = 1.62 - ph * ph * 1.2;
    D.dp[i * 3] = Math.cos(a) * r; D.dp[i * 3 + 1] = Math.max(0.45, y); D.dp[i * 3 + 2] = Math.sin(a) * r;
  }
  D.geo.attributes.position.needsUpdate = true;
}

/* ---------- 땅 ---------- */
function groundMesh(rect, pad, colorAt) {
  const w = rect[1] - rect[0] + pad * 2, d = rect[3] - rect[2] + pad * 2, cx = (rect[0] + rect[1]) / 2, cz = (rect[2] + rect[3]) / 2;
  const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 1.5), Math.ceil(d / 1.5)); g.rotateX(-PI / 2); g.translate(cx, 0, cz);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.set(colorAt(p.getX(i), p.getZ(i))); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const gd = new Uint8Array([150, 205, 240, 255]), gt = new THREE.DataTexture(gd, 4, 1, THREE.RedFormat); gt.minFilter = gt.magFilter = THREE.NearestFilter; gt.needsUpdate = true;
  const m = new THREE.Mesh(g, seasonize(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gt }), 'ground')); m.receiveShadow = true;
  const far = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-PI / 2), seasonize(new THREE.MeshBasicMaterial({ color: '#7fae62' }), 'ground')); far.position.set(cx, -0.05, cz);
  const grp = new THREE.Group(); grp.add(m, far); return grp;
}
const grassCol = (x, z, base = '#7cc35a') => { const n = fbm(x * 0.08, z * 0.08); return new THREE.Color(base).offsetHSL((n - 0.5) * 0.04, 0, (n - 0.5) * 0.16); };

/* ---------- 공용: 자연물 배치 도우미 ---------- */
function natureKit(R, col) {
  const trees = {}, statics = [];
  const M = (x, z, ry, s) => new THREE.Matrix4().compose(v3(x, -0.08, z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), ry), v3(s, s * (0.9 + R() * 0.25), s));
  return {
    trees, statics,
    tree(kind, x, z, s, solid = true) { (trees[kind] ||= []).push(M(x, z, R() * 6.28, s)); if (solid) col.circles.push({ x, z, r: 0.5 * s }); },
    put(n, x, z, ry = 0, s = 1, y = 0, solid = 0) { statics.push({ n, p: [x, y, z], r: ry, s }); if (solid) col.circles.push({ x, z, r: solid }); },
    build(group) {
      for (const [k, list] of Object.entries(trees)) group.add(inst(k, list));
      group.add(bake(statics, { chunk: 24, name: 'statics' }));
    },
  };
}
/** 걸을 수 있는 범위 바깥을 숲·언덕으로 채운다 (화면이 비지 않게) */
function frame(N, R, rect, kinds, { gap = 1.5, depth = 16, skip = () => false, dens = 1 } = {}) {
  const [x0, x1, z0, z1] = rect;
  const n = Math.round(((x1 - x0) + (z1 - z0)) * 2 / 2.6 * dens);
  for (let i = 0; i < n * 2; i++) {
    const side = Math.floor(R() * 4), t = R(), d = gap + Math.pow(R(), 0.7) * depth;
    let x, z;
    if (side === 0) { x = lerp(x0 - depth, x1 + depth, t); z = z0 - d; }
    else if (side === 1) { x = lerp(x0 - depth, x1 + depth, t); z = z1 + d + 3; }   // 남쪽(카메라 쪽)은 조금 더 멀리
    else if (side === 2) { x = x0 - d; z = lerp(z0, z1, t); }
    else { x = x1 + d; z = lerp(z0, z1, t); }
    if (skip(x, z)) continue;
    if (side === 1 && d < 6) { N.put(R() < 0.5 ? 'Bush' : 'Bush_Flowers', x, z, R() * 6, 0.8 + R() * 0.5); continue; }   // 카메라 앞은 낮은 덤불만
    N.tree(kinds[Math.floor(R() * kinds.length)], x, z, 0.85 + R() * 0.5, false);
  }
}
function scatterDecor(N, R, col, rect, n, names, sc = [0.3, 0.5], pad = 0.8) {
  for (let i = 0, k = 0; i < n * 8 && k < n; i++) {
    const x = lerp(rect[0], rect[1], R()), z = lerp(rect[2], rect[3], R());
    if (!col.walkable(x, z, pad) || col.onBridge(x, z)) continue;
    N.put(names[Math.floor(R() * names.length)], x, z, R() * 6.28, sc[0] + R() * (sc[1] - sc[0])); k++;
  }
}

/* ---------- 마을 사람 (CAST + 이름 없는 마을 사람) ---------- */
const CROWD_MORE = [['cust_boy', '꼬마'], ['cust_elder', '촌장 할아버지'], ['cust_girl', '꼬마 아가씨'], ['cust_merchant', '떠돌이 상인'], ['cust_miner', '광부'], ['merc', '용병'], ['soldier', '병사'], ['noble', '산책 나온 아가씨'], ['knight', '순찰 기사'], ['appr_boy2', '견습 소년']];
const CROWD = [['farmer', '농부'], ['cust_baker', '빵집 아주머니'], ['wanderer', '나그네'], ['appr_girl', '견습생'], ['cust_fisher', '낚시꾼'], ['guard', '마을 경비'], ['cust_granny', '할머니'], ['appr_boy', '꼬마 견습생'], ['adventurer', '모험가']];
const CROWD_LINES = [
  [['?', '오늘 광장 빵 냄새 좋지요? 들판 다녀오면 꼭 들러요.']],
  [['?', '동문 밖 들판에 퍼글린이 늘었대요. 약초 덤불도 같이 늘었고요.']],
  [['?', '서문 너머 개울은 비 오는 날이 예뻐요. 바위골 굴엔… 가까이 안 가요.']],
  [['?', '대장간 아가씨! 망치질 소리가 광장까지 들려요.']],
  [['?', '밤에 광맥을 깨면 보랏빛 돌이 섞여 나온대요.']],
];
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere(v3(), 1.4);
let _tick = 0;
/** 마을 사람 걷기 — 화면 밖 사람은 그리지도 뼈를 움직이지도 않고 위치만 옮긴다 (VRM 갱신이 비싸다) */
function walkPersons(people, dt, col, cam, pp) {
  _tick++;
  // 잉크 외곽선(스킨 메쉬 한 벌 더)은 가까운 사람만 — 멀리 있는 사람까지 그리면 VRM 이 두 배로 무겁다
  if (pp && _tick % 15 === 0) for (const n of people) {
    if (!n.ol) { n.ol = []; n.p.root.traverse(o => { if (o.userData.isOutline) n.ol.push(o); }); }
    const near = Math.hypot(n.p.root.position.x - pp.x, n.p.root.position.z - pp.z) < 7;
    if (n.olOn !== near) { n.olOn = near; for (const o of n.ol) o.visible = near; }
  }
  if (cam) { cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); }
  for (let i = 0; i < people.length; i++) {
    const n = people[i], A = n.p.anim, rp = n.p.root.position;
    _sp.center.set(rp.x, 1, rp.z);
    const vis = (!cam || _fr.intersectsSphere(_sp)) && (!pp || Math.hypot(rp.x - pp.x, rp.z - pp.z) < 12);   // 화면 가장자리 먼 사람은 생략 (VRM 그리기가 무겁다)
    n.p.root.visible = vis; n.p.root.matrixWorldAutoUpdate = vis;   // 화면 밖 사람은 뼈 수백 개의 행렬 계산도 건너뛴다
    n.acc = (n.acc || 0) + dt;
    if (!vis) {   // 화면 밖: 싼 이동만
      if (A.mode === 'walk' && A.target) { const d = A.target.clone().sub(rp).setY(0), l = d.length(); if (l < 0.1) { A.mode = 'idle'; rp.x = A.target.x; rp.z = A.target.z; const r = A.resolve; A.resolve = null; r?.(); } else rp.addScaledVector(d, Math.min(l, A.speed * dt) / l); }
      else if ((n.wait -= dt) <= 0) n.wait = 0;
      if (A.mode !== 'walk' && n.wait <= 0) pickWalk(n, col);
      n.acc = 0; continue;
    }
    if ((i + _tick) % 2) continue;   // 보이는 사람도 두 프레임에 한 번 (dt 누적)
    const sdt = n.acc; n.acc = 0;
    if (n.busy) { A.mode = 'idle'; A.target = null; if (n.face) { const d = n.face.clone().sub(n.p.root.position); A.faceR = Math.atan2(d.x, d.z); } }
    else if (A.mode !== 'walk') {
      n.wait -= sdt;
      if (n.wait <= 0) pickWalk(n, col);
    }
    animatePerson(n.p, sdt);
    n.p.root.position.y = 0;
  }
}
function pickWalk(n, col) {
  const A = n.p.anim;
  {
      {
        let tgt = null;
        for (let k = 0; k < 8 && !tgt; k++) {
          const a = Math.random() * 6.28, r = 1 + Math.random() * n.rad, x = n.home.x + Math.cos(a) * r, z = n.home.z + Math.sin(a) * r;
          if (!col.walkable(x, z, 0.4)) continue;
          const p = n.p.root.position; let ok = true;
          for (let s = 1; s <= 6 && ok; s++) ok = col.walkable(lerp(p.x, x, s / 6), lerp(p.z, z, s / 6), 0.3);
          if (ok) tgt = v3(x, 0, z);
        }
        if (tgt) { A.mode = 'walk'; A.target = tgt; A.resolve = () => { n.wait = 2 + Math.random() * 5; A.faceR = n.p.root.rotation.y + (Math.random() - 0.5); }; }
        else n.wait = 1;
      }
  }
}

/* =========================================================
   마을: 해바라기 광장
   ========================================================= */
function buildTownMap(from) {
  const rect = [-18, 18, -10.6, 10];
  const col = makeCol(rect);
  const people = [];
  let env = null, amb = null;
  const start = from === 'meadow' ? v3(14.6, 0, 2.5) : from === 'mine' ? v3(-14.6, 0, 2.5) : v3(0, 0, -8.6);
  return {
    id: 'town', music: 'town', camOff: v3(0, 11.2, 11.6), recallTo: 'forge',
    hud: { loadTitle: '🏘️ 해바라기 광장', loadSub: '광장의 등불을 켜는 중…', cls: 'twMap', exitLabel: '🔨 대장간', exitTip: '대장간으로 (T)',
      hint: '🖱️ 클릭/누르기: 이동 · 사람·가게 클릭: 대화/들어가기 · 성문 포탈: 들판으로 · <kbd>T</kbd> 대장간' },
    env(scene, camera) {
      env = makeEnv(scene, camera, { fogNear: 40, fogFar: 110 });
      return { sun: env.sun, mood: env.mood, sunOff: v3(-9, 20, 11), pLight: 0, torchLights: 0, post: { pow: [1.0, 0.98, 1.0], mul: [1.04, 1.04, 1.02], vig: [0.8, 0.75], bloom: [0.22, 0.45, 0.9] } };
    },
    async build(scene, api) {
      await loadTownKit();
      const R = rng(1205), N = natureKit(R, col), root = new THREE.Group(); scene.add(root);
      const statics = N.statics, S = (n, x, z, ry = 0, s = 1, y = 0, solid = 0) => N.put(n, x, z, ry, s, y, solid);
      const interact = [];
      // 집 (문이 카메라 쪽 +z)
      const H = [
        { id: 'forge', x: 0, z: -14.5, ry: 0, w: 3, d: 3, fl: 1, style: 'brick', chimney: true },
        { id: 'store', x: -10.5, z: -14.5, ry: 0, w: 3, d: 3, fl: 2, style: 'plaster' },
        { id: 'inn', x: 11.5, z: -15.5, ry: 0, w: 4, d: 4, fl: 2, style: 'plaster', chimney: true },
        { id: 'w1', x: -22, z: -5, ry: PI / 2, w: 3, d: 3, fl: 2, style: 'plaster' },
        { id: 'w2', x: -19.5, z: -11.5, ry: PI / 2, w: 2, d: 2, fl: 1, style: 'brick', chimney: true },
        { id: 'e1', x: 22, z: -5, ry: -PI / 2, w: 3, d: 3, fl: 2, style: 'brick', chimney: true },
        { id: 'e2', x: 19.5, z: -11.5, ry: -PI / 2, w: 2, d: 2, fl: 1, style: 'plaster' },
        { id: 'n1', x: -21, z: -21, ry: 0, w: 2, d: 2, fl: 2, style: 'plaster' },
        { id: 'n2', x: 21.5, z: -23, ry: 0, w: 2, d: 3, fl: 1, style: 'brick' },
        { id: 'n3', x: -4, z: -24, ry: 0, w: 2, d: 2, fl: 2, style: 'plaster', chimney: true },
        { id: 'n4', x: 5, z: -23.5, ry: 0, w: 2, d: 2, fl: 1, style: 'plaster' },
      ];
      const doors = {}, smoke = [];
      for (const h of H) { const o = housePartsOf({ ...h, y: 0 }); statics.push(...o.parts); col.boxes.push(o.box); doors[h.id] = o.doorPos; if (o.smoke) smoke.push(o.smoke); }
      // 광장 바닥: 돌판 + 대장간 앞 벽돌길
      const inPlaza = (x, z) => (x / 9.5) ** 2 + ((z + 1) / 7.5) ** 2 < 1;
      const paved = new Set(), pave = (n, x, z) => { statics.push({ n, p: [x, 0.02, z], r: 0 }); paved.add(x + ',' + z); };
      for (let x = -10; x <= 10; x += 2) for (let z = -8; z <= 6; z += 2) if (inPlaza(x, z)) pave('Floor_Cobble', x, z);
      for (let z = -10; z < -7; z += 2) for (const x of [-2, 0, 2]) pave('Floor_Brick', x, z);
      // 돌판(2m 칸) 위 + 가장자리 0.45m 는 풀 금지
      const onPave = (x, z) => { for (const dx of [-0.45, 0, 0.45]) for (const dz of [-0.45, 0, 0.45]) { const tx = 2 * Math.round((x + dx) / 2), tz = 2 * Math.round((z + dz) / 2); if (paved.has(tx + ',' + tz)) return true; } return false; };
      // 광장 한가운데: 큰 나무 + 둘레돌 + 벤치
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; statics.push({ n: 'Border', p: [Math.cos(a) * 2.2, 0.02, -1 + Math.sin(a) * 2.2], r: -a + PI / 2, s: [0.75, 1.3, 1] }); }
      col.circles.push({ x: 0, z: -1, r: 2.0 });   // 분수 (카메라를 가리지 않게 나무 대신 낮은 분수)
      for (const [x, z, r] of [[-4.2, 2.6, 0.6], [4.2, 2.6, -0.6], [-4.4, -4.4, 2.5], [4.4, -4.4, -2.5]]) S('Bench', x, z, r, 0.9, 0, 0.6);
      // 노점 (동·서)
      for (const [x, z, r, n, crate] of [[-8, 3.8, 0.5, 'Stall', 'Crate_Apple'], [8, 3.8, -0.5, 'Stall_Cart', 'Barrel_Apples'], [8.2, -5.6, -0.8, 'Stall', 'Crate_Carrot']]) { S(n, x, z, r, 0.9, 0, 1.2); S(crate, x + Math.cos(r) * 1.4, z - Math.sin(r) * 1.4, r, 0.85, 0, 0.45); }
      S('Well', -8.2, -5.4, 0.3, 1.7, 0, 1.0);
      // 길드 게시판
      S('Stall', -5, -9.4, 0, 0.85, 0, 1.0); S('Scroll', -5, -9.4, 0, 1.2, 0.9); S('Banner', -6.2, -9.8, 0, 1.1); S('Books', -4.6, -9.5, 0.5, 0.9, 0.9);
      // 대장간 앞 소품
      S('Anvil', 3.4, -10, 0.4, 0.9, 0, 0.5); S('WeaponStand', -3.3, -10.2, 0.2, 0.9, 0, 0.5); S('Barrel', 4.4, -10.9, 0, 0.9, 0, 0.45); S('Banner2', -2.4, -11.1, 0, 1.1);
      S('Crate', -8.4, -10.6, 0.2, 0.9, 0, 0.5); S('Sack', -13, -10.6, 0.5, 0.9, 0, 0.45); S('Barrel', 15.6, -11, 0, 0.9, 0, 0.45); S('Table', 16.4, -9, 0.2, 0.9, 0, 0.8); S('Stool', 15.6, -8.2, 0, 0.9); S('Mug', 16.4, -9, 0, 0.9, 0.78);
      S('Wagon', 14.5, 7.6, 1.2, 0.9, 0, 1.4); S('Lantern', -12, 7.4, 0, 1.2);
      for (const [x, z] of [[-3.2, -8.2], [3.2, -8.2], [-11, -1], [11, -1], [-5, 7.4], [5, 7.4]]) S('Torch', x, z, 0, 1.25, 0, 0.22);
      // 성문 (동·서) — 아치 + 깃발, 포탈
      for (const sx of [-1, 1]) {
        const gx = sx * 18.6, gz = 2.5;
        statics.push({ n: 'Arch', p: [gx, 0.1, gz - 1], r: PI / 2, s: [1, 1.3, 1] }, { n: 'Arch', p: [gx, 0.1, gz + 1], r: PI / 2, s: [1, 1.3, 1] });
        statics.push({ n: sx > 0 ? 'Flag_Yellow' : 'Flag_Red', p: [gx, 3.9, gz - 3], r: 0, s: 1.4 }, { n: sx > 0 ? 'Flag_Yellow' : 'Flag_Red', p: [gx, 3.9, gz + 3], r: 0, s: 1.4 });
        for (const dz of [-3, 3]) col.boxes.push({ x: gx, z: gz + dz, hw: 0.6, hd: 0.8, ry: 0, h: 4 });
      }
      // 남쪽(카메라 쪽) 경계: 낮은 울타리 + 꽃
      for (let x = -17; x <= 17; x += 2) if (Math.abs(x) > 3) S('Fence', x, 10.6, 0, 0.9);
      for (let x = -17; x <= 17; x += 1.4) S(R() < 0.5 ? 'Flowers3' : 'Flowers4', x + R() * 0.6, 11.4 + R(), R() * 6, 0.22);
      // 둘레: 나무·언덕
      frame(N, R, [-24, 24, -29, 10.6], ['Tree1', 'Tree2', 'Tree4', 'Pine1'], { gap: 1.5, depth: 14, skip: (x, z) => z < -10 && Math.abs(x) < 25 && z > -29 });
      scatterDecor(N, R, col, rect, 22, ['Flowers3', 'Flowers4', 'Clover'], [0.16, 0.26], 1.0);
      for (const [n, x, z, s] of [['Mtn_A', -70, -90, 16], ['Mtn_B', 30, -100, 18], ['Hills_A', -20, -70, 10], ['Hills_B', 50, -60, 9], ['Far_Windmill', -42, -55, 4], ['Far_Church', 38, -52, 4]]) statics.push({ n, p: [x, -1, z], r: R() * 6, s });
      N.build(root);
      const fountain = makeFountain(); fountain.position.set(0, 0, -1); root.add(fountain); env.fountain = fountain;
      const road = (x, z) => (Math.abs(x) < 3 && z < -7) || (Math.abs(z - 2.5) < 2.0 && Math.abs(x) > 8);
      const ground = groundMesh(rect, 60, (x, z) => road(x, z) ? '#d7bb86' : grassCol(x, z)); root.add(ground);
      const grass = buildGrass([8000, 16000, 26000][QUALITY.tier], (x, z) => !onPave(x, z) && !col.blocked(x, z, 0.3) && !road(x * 0.85, z) && !(Math.abs(z - 2.5) < 2.6 && Math.abs(x) > 7.5) && !(Math.abs(x) < 3.5 && z < -6.5) && z < 14, { ext: [50, 36], h: () => 0, col: (x, z, c) => c.copy(grassCol(x, z)) });
      root.add(grass); env.grassMat = grass.userData.mat;
      freezeStatic(root);

      // 상호작용
      const door = (id, tag, use, r = 2.2) => interact.push({ pos: doors[id].clone(), r, tag, cls: 'shop', h: 2.4, pick: 1.4, use });
      door('forge', '🔨 리네의 대장간', a => a.finish('portal', 'forge'));
      door('store', '🛒 잡화점', () => U.openPanel('market'));
      door('inn', '🛏️ 여관 「졸린 곰」', a => rest(a));
      interact.push({ pos: v3(-5, 0, -8.2), r: 1.8, tag: '📜 모험가 길드', cls: 'shop', h: 2.2, pick: 1.3, use: () => U.openPanel('quest') });
      // 마을 사람: CAST (자리 = 가게 앞·광장) + 이름 없는 사람들
      const homes = { dork: [3, -8.5], sera: [-14, 2.5], mia: [14, 2.5], oswin: [-4.5, -7], gwen: [7.5, 1.6], luka: [-3, 5], dan: [2.5, 3.5], bram: [11.5, -9.2], hilda: [-11, -9.2], kael: [6.5, -8.5] };
      const st = G.S.stage || 0;
      // VRM 이 풀에 준비될 때까지 잠깐 기다린다 (준비 안 된 사람은 나무인형 대신 아예 빼고, 준비된 다른 사람으로 채움)
      // 꼭 필요한 사람(이름 있는 마을 사람 + 행인 8명 후보)만 먼저 불러오고 기다린다 — 나머지는 뒤에서 계속 로딩 (예전엔 32명 전부 기다려서 입장이 느렸다)
      const cast = NPCS.filter(d => !(d.id === 'hilda' && st < 2) && !(d.id === 'oswin' && st < 1)).map(d => d.id);
      const want = [...cast, ...[...CROWD, ...CROWD_MORE].map(c => c[0]).slice(0, 8)];
      prioritizeChars(want);
      for (let t = 0; t < 40 && want.some(id => charPending(id)); t++) await new Promise(r => setTimeout(r, 150));
      const live = p => { if (p.rig) return true; p.root.removeFromParent?.(); return false; };
      for (const d of NPCS) {
        if (d.id === 'hilda' && st < 2) continue; if (d.id === 'oswin' && st < 1) continue;
        const L = LOOK[d.id] || { female: false, hair: '#5a3a2a', hairStyle: 'short', eye: '#5a5a5a', skin: 1, top: '#8a7a6a', bottom: '#4a3a30', h: 1.7 };
        if (!hasChar(d.id)) continue;
        const p = makePerson(d.id, { female: L.female, height: L.h, skin: SKINS[L.skin || 0], hair: L.hair, hairStyle: L.hairStyle, eye: L.eye, top: L.top, bottom: L.bottom, boots: '#4a3020' }, L.h);
        if (live(p)) addPerson(scene, p, homes[d.id] || [R() * 20 - 10, R() * 10 - 5], 2.5, d, Q.CAST[d.id]?.name || d.id);
      }
      [...CROWD, ...CROWD_MORE].filter(([id]) => hasChar(id)).slice(0, 6).forEach(([id, name], i) => {
        const f = i % 2 === 0;
        const p = makePerson(id, { female: f, height: f ? 1.58 : 1.7, skin: SKINS[i % 5], hair: ['#5a3a2a', '#c8a060', '#2a2a2a', '#8a4a2a'][i % 4], hairStyle: f ? 'bob' : 'short', eye: '#5a4a3a', top: ['#c86a5a', '#5a8ac0', '#8ab05a', '#c0a050', '#7a6aa0'][i % 5], bottom: '#4a3a30', boots: '#4a3020' }, f ? 1.58 : 1.7);
        if (!live(p)) return;
        // 광장 둘레(나무 고리 바깥 ~ 노점 앞)에 고루: 플레이어 근처가 늘 붐비게
        const a = i / 6 * PI * 2 + 0.3, rr = 4.2 + (i % 3) * 1.6, hx = Math.cos(a) * rr * 1.25, hz = -1 + Math.sin(a) * rr;
        addPerson(scene, p, [hx, hz], 3.5 + (i % 3) * 1.5, { id, lines: [CROWD_LINES[i % CROWD_LINES.length]] }, name, true);
      });
      function addPerson(scene, p, [x, z], rad, d, name, crowd = false) {
        p.anim = { mode: 'idle', t: Math.random() * 10, speed: crowd ? 1.25 : 1.05, target: null, resolve: null, swing: -1, swingRes: null, cheer: 0, blinkAt: 2, look: 0, carry: null, work: false, faceR: Math.random() * 6 };
        if (p.rig) p.idleClip = crowd && people.length % 3 === 1 ? 'talk' : 'idle';
        let hx = x, hz = z; for (let k = 0; k < 20 && !col.walkable(hx, hz, 0.5); k++) { hx = x + (R() - 0.5) * 4; hz = z + (R() - 0.5) * 4; }
        p.root.position.set(hx, 0, hz);
        p.root.traverse(o => { if (o.isMesh) o.castShadow = false; });   // 그림자 패스에서 VRM 을 또 그리면 무겁다 — 발밑 둥근 그림자로 충분
        scene.add(p.root);
        const n = { d, p, home: v3(hx, 0, hz), rad, wait: 1 + Math.random() * 4, talkI: 0, busy: false, face: null };
        people.push(n);
        interact.push({ pos: p.root.position, r: 1.9, tag: name, cls: crowd ? 'crowd' : 'npc', h: 1.85, pick: 0.8, use: a => talk(a, n, name) });
      }
      async function talk(a, n, name) {
        n.busy = true; n.face = a.P.pos;
        const L = n.d.lines[n.talkI++ % n.d.lines.length].map(([w, t]) => [w === '?' ? n.d.id : w, t]);
        a.pause(true);
        try { await Q.talk(L, { head: name, sub: Q.CAST[n.d.id]?.title || '해바라기 광장' }); } finally { a.pause(false); n.busy = false; }
      }
      async function rest(a) {
        const st2 = townState(), now = Date.now();
        a.pause(true);
        try {
          if (st2.restAt && now - st2.restAt < 8 * 60000) { await Q.talk([['bram', '방금 쉬었잖아. 들판 한 바퀴 돌고 와.']], { head: '여관 「졸린 곰」' }); return; }
          await Q.talk([['bram', '이 여관 침대는 구름 같다고 소문났지. 한숨 자고 가.'], ['rine', '…딱 십 분만요.']], { head: '여관 「졸린 곰」', sub: '쉬어 가기' });
          st2.restAt = now; st2.nodes = {}; a.P.hp = a.P.max; a.P.mp = a.L.mana; G.save();
          a.fx.spawnFx('magic', a.P.pos.clone().setY(0.6), 20, { color: '#ffe08a' }); SFX.good();
          a.hud.feed('🛏️ 푹 쉬었다! 체력 회복 · 들판의 자원 덩이가 모두 다시 생겼다');
        } finally { a.pause(false); }
      }
      // 연기·등불 효과는 ready 에서 (fx 필요)
      this._smoke = smoke;
      return finishLevel(col, rect, start, [], [
        { pos: v3(16.9, 0, 2.5), label: '햇살 들판', next: 'meadow' }, { pos: v3(-16.9, 0, 2.5), label: '물소리 개울', next: 'mine' },
      ], interact, '해바라기 광장', (x, z) => 'rgba(215,190,140,.75)', { gateTags: [[v3(16.9, 0, 2.5), '🌼 햇살 들판 ▶'], [v3(-16.9, 0, 2.5), '◀ ⛏️ 물소리 개울']], people });
    },
    ready(api) {
      env.hud = api.hud;
      for (const s of this._smoke || []) api.fx.loop('puff', s, 1.4, { color: '#efe8e0', size: 1.2 });
      amb = ambience(['meadow']);
    },
    update(dt, api) { env.update(dt, api.camera.position, api.P.pos); walkPersons(people, dt, col, api.camera, api.P.pos); tickFountain(env.fountain, dt); WIND.time.value += dt; if (env.grassMat) { env.grassMat.uniforms.uTime.value = WIND.time.value; env.grassMat.uniforms.uPlayer.value.copy(api.P.pos); } },
    roomInfo: () => ['해바라기 광장', clockText()],
    leave(api) { for (const n of people) n.p.root.parent?.remove(n.p.root); amb?.stop(); },
  };
}
function finishLevel(col, rect, start, spawns, portals, interact, name, colorAt, extra = {}) {
  const { navInput, cells } = navOf(col, rect, colorAt);
  for (const [pos, tag] of extra.gateTags || []) interact.push({ pos, r: 0.4, tag, cls: 'gate', h: 2.6, pick: 1.2, use: () => {} });
  return {
    group: null, cells, torches: [], obstacles: [], wallSegs: [], navInput, roomAt: () => 0, walkable: col.walkable, start, spawns, gate: null, noRooms: true,
    ROOMS: [{ id: 0, name }], portals, interact, magnet: 2.6, people: extra.people || [],
  };
}

/* ---------- 소리: 실제 녹음 CC0 (assets/town/CREDITS.md) ---------- */
function ambience(kinds) {
  if (!AUDIO.sfx) return { stop() {}, set() {} };
  const ext = new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
  const list = kinds.map(k => { const a = new Audio(`assets/town/audio/amb_${k}.${ext}`); a.loop = true; a.volume = 0.22 * (AUDIO.sfxVol ?? 1); a.play().catch(() => {}); return a; });
  return { stop() { list.forEach(a => a.pause()); }, set(i, v) { if (list[i]) list[i].volume = Math.max(0, Math.min(1, v * (AUDIO.sfxVol ?? 1))); } };
}

/* =========================================================
   들판 (공용 틀) — 몬스터 무리 · 자원 덩이 · 재생성
   ========================================================= */
function buildFieldMap(zid, from) {
  const Z = ZONES[zid], meadow = zid === 'meadow';
  const rect = [-40, 40, -26, 24];
  const col = makeCol(rect);
  const ZD = zoneDefs(Z), lv = zoneLevel(Z);
  let env = null, amb = null;
  const track = new Map();   // spawn id → { def, enemy, at }
  // 개울 (광산 맵): x = rx(z), 반폭 3.2 — 다리 2개
  const rx = z => -4 + Math.sin(z * 0.11) * 2.5;
  if (!meadow) { col.setWater((x, z, r) => Math.abs(x - rx(z)) < 3.2 + r * 0.5); col.bridges.push({ x: rx(-12), z: -12, hw: 5.5, hd: 1.6 }, { x: rx(11), z: 11, hw: 5.5, hd: 1.6 }); }
  const entry = meadow ? v3(-37, 0, 0) : v3(37, 0, 0);
  const start = entry.clone().add(v3(meadow ? 2.6 : -2.6, 0, 0));
  const colorAt = (x, z) => {
    if (!meadow) {
      const dw = Math.abs(x - rx(z));
      if (dw < 3.4) return col.onBridge(x, z) ? '#4f6f78' : '#6aa8c8';
      if (dw < 4.6) return '#d8c898';
      if (x < -14) return new THREE.Color('#a8a088').lerp(grassCol(x, z), Math.max(0, Math.min(1, (x + 30) / 16))).getStyle();
    }
    if (Math.abs(z - Math.sin(x * 0.08) * 4) < 1.6) return '#d7bb86';   // 들길
    return grassCol(x, z, meadow ? '#7cc35a' : '#86bf64').getStyle();
  };
  return {
    id: zid, music: 'field', camOff: v3(0, 10.6, 13.4), recallTo: 'town', defs: ZD.defs,
    hud: { loadTitle: `${Z.icon} ${Z.name} · ${Z.sub}`, loadSub: `구역 Lv.${lv} — 풀숲을 헤치는 중…`, cls: 'twMap', exitLabel: '🏘️ 마을로', exitTip: '마을로 귀환 (T) — 1.6초 집중, 맞으면 끊김' },
    env(scene, camera) {
      env = makeEnv(scene, camera, { fogNear: 30, fogFar: 90 });
      return { sun: env.sun, mood: env.mood, sunOff: v3(-9, 20, 11), pLight: 0, torchLights: 0, post: { pow: [1.0, 0.98, 1.0], mul: [1.04, 1.04, 1.02], vig: [0.8, 0.85], bloom: [0.25, 0.45, 0.88] } };
    },
    async build(scene, api) {
      await loadTownKit();
      const R = rng(meadow ? 4242 : 9191), N = natureKit(R, col), root = new THREE.Group(); scene.add(root);
      const S = (n, x, z, ry = 0, s = 1, y = 0, solid = 0) => N.put(n, x, z, ry, s, y, solid);
      const interact = [], spawns = [];
      const clear = (x, z, r) => col.walkable(x, z, r) && Math.hypot(x - start.x, z - start.z) > 4;
      if (meadow) {
        // 숲 덩어리 (동쪽으로 갈수록 빽빽)
        // 안쪽은 작은 나무 몇 그루 + 덤불·그루터기 (카메라를 가리지 않게), 숲은 가장자리(북쪽)에 빽빽
        for (let i = 0; i < 40; i++) { const x = lerp(-34, 38, R()), z = lerp(-24, 22, R()); if (!clear(x, z, 2.2) || Math.abs(z - Math.sin(x * 0.08) * 4) < 3) continue; if (z < -14 || R() < 0.15) N.tree(R() < 0.5 ? 'Tree4' : 'Tree5', x, z, 0.5 + R() * 0.15); else N.put(['Bush', 'Bush_Flowers', 'Rock2', 'Fern'][Math.floor(R() * 4)], x, z, R() * 6, 0.6 + R() * 0.4, 0, 0.5); }
        for (let i = 0; i < 26; i++) { const x = lerp(-30, 38, R()), z = lerp(-34, -27, R()); N.tree(R() < 0.5 ? 'Pine1' : 'Tree2', x, z, 0.9 + R() * 0.4, false); }
        S('Tent', -24, -14, 0.5, 2.2, 0, 1.6); S('Lumber', -21, -16, 0.3, 1.5, 0, 1.0); S('Barrel', -26, -11, 0, 1, 0, 0.5); S('Wheelbarrow', -20, 14, 1, 1.5, 0, 0.9);
        S('Stone_Fence', 4, 14, 0.2, 1.4, 0, 0); S('Well', 22, -16, 0.4, 2, 0, 1.2);
        frame(N, R, rect, ['Tree1', 'Tree2', 'Pine1', 'Pine2', 'Tree4'], { gap: 1.2, depth: 18, skip: (x, z) => Math.hypot(x - start.x, z - start.z) < 15 });
      } else {
        // 개울 · 다리 · 광산 바위
        const wm = waterMaterial(), pos = [], edge = [], idx = [], NZ = 60, NC = 6;
        for (let i = 0; i <= NZ; i++) { const z = lerp(-70, 60, i / NZ); for (let k = 0; k <= NC; k++) { const t = k / NC; pos.push(rx(z) + (t - 0.5) * 7.4, 0.04, z); edge.push(1 - Math.abs(t - 0.5) * 2); } }
        for (let i = 0; i < NZ; i++) for (let k = 0; k < NC; k++) { const a = i * (NC + 1) + k, b = a + NC + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); rg.setIndex(idx);
        const river = new THREE.Mesh(rg, wm); river.renderOrder = 2; root.add(river);
        for (const b of col.bridges) {
          root.add(plankBridge(b, R));
          for (let dx = -b.hw + 1; dx < b.hw; dx += 2) for (const sz of [-1, 1]) N.statics.push({ n: 'Fence', p: [b.x + dx, 0.12, b.z + sz * 1.7], r: 0, s: [1.05, 0.9, 1] });
        }
        for (let i = 0; i < 26; i++) { const z = lerp(-26, 24, R()), side = R() < 0.5 ? -1 : 1, x = rx(z) + side * (4.4 + R() * 1.2); if (col.onBridge(x, z) || Math.abs(z + 12) < 2.5 || Math.abs(z - 11) < 2.5) continue; S(R() < 0.6 ? 'Reed' : 'Rock1', x, z, R() * 6, 0.5 + R() * 0.5, 0, 0.3); }
        for (let i = 0; i < 6; i++) S(R() < 0.5 ? 'Lily_A' : 'Lily_B', rx(lerp(-24, 22, R())) + (R() - 0.5) * 3, lerp(-24, 22, R()), R() * 6, 0.8, 0.06);
        // 광산 (서쪽): 바위 무더기 · 수레 · 굴 입구
        for (let i = 0; i < 26; i++) { const x = lerp(-38, -16, R()), z = lerp(-24, 22, R()); if (!clear(x, z, 2) || (Math.abs(x + 29) < 5 && z > -21 && z < -13)) continue; const sc = 0.45 + R() * 0.55; S(['Rock1', 'Rock2', 'Rock3'][Math.floor(R() * 3)], x, z, R() * 6, sc, 0, 0.6 * sc + 0.2); }
        S('Wheelbarrow', -22, 2, 1, 1.6, 0, 0.9); S('Lumber', -26, 7, 0.3, 1.6, 0, 1); S('Tent', -30, 14, 0.6, 2.2, 0, 1.6); S('Torch', -31, -18.5, 0, 1.4, 0, 0.25); S('Torch', -26.5, -20.5, 0, 1.4, 0, 0.25);
        S('Mtn_Bare', -36, -36, 0.4, 11, -2); S('Mtn_B', -10, -44, 0.2, 9, -2);
        S('Arch', -29, -22.4, 0, 1.6, 0); col.boxes.push({ x: -29, z: -25, hw: 4, hd: 1.2, ry: 0, h: 5 });
        for (let i = 0; i < 30; i++) { const x = lerp(8, 38, R()), z = lerp(-24, 22, R()); if (!clear(x, z, 2)) continue; if (z < -12) N.tree(R() < 0.5 ? 'Tree5' : 'Pine1', x, z, 0.6 + R() * 0.2); else N.put(['Bush', 'Rock1', 'Reed'][Math.floor(R() * 3)], x, z, R() * 6, 0.6 + R() * 0.4, 0, 0.5); }
        frame(N, R, rect, ['Pine1', 'Pine2', 'Tree2', 'Willow'], { gap: 1.2, depth: 16, skip: (x, z) => Math.hypot(x - start.x, z - start.z) < 15 || (x < -6 && z < -26) || Math.abs(x - rx(z)) < 5 });
        interact.push({ pos: v3(-29, 0, -21.2), r: 2.2, tag: '🕳️ 바위골 굴 (던전)', cls: 'shop', h: 3.4, pick: 1.6, use: async a => { a.pause(true); const ok = await a.hud.confirm('<h3>🕳️ 바위골 굴</h3><p>굴 안은 몬스터 소굴이에요. 마을 대장간으로 돌아가 <b>🏹 모험</b>에서 사냥터를 골라 던전으로 들어갑니다.</p><div class="btns"><button class="btn" data-c="no">조금 더 둘러본다</button><button class="btn primary" data-c="go">던전으로</button></div>'); a.pause(false); if (ok === 'go') a.finish('portal', 'dungeon'); } });
      }
      scatterDecor(N, R, col, rect, meadow ? 150 : 70, meadow ? ['Flowers3', 'Flowers4', 'Bush_Flowers', 'Clover', 'Fern', 'Mushroom'] : ['Clover', 'Fern', 'Pebble1', 'Pebble2', 'Flowers3'], [0.28, 0.5], 1.0);
      for (const [n, x, z, s] of [['Mtn_A', -80, -95, 18], ['Mtn_C', 40, -105, 20], ['Hills_A', -30, -70, 11], ['Hills_C', 60, -65, 10], ['Far_Tower', meadow ? 30 : -50, -60, 4], [meadow ? 'Far_Windmill' : 'Far_Castle', meadow ? -40 : 45, -58, 4]]) N.statics.push({ n, p: [x, -1, z], r: R() * 6, s });
      N.build(root);
      root.add(groundMesh(rect, 60, colorAt));
      const grass = buildGrass([12000, 26000, 42000][QUALITY.tier], (x, z) => colorAt(x, z).startsWith?.('rgb') && !col.blocked(x, z, 0.3) && (meadow || Math.abs(x - rx(z)) > 4.6) && (meadow || x > -20), { ext: [62, 46], h: () => 0, size: 0.42, col: (x, z, c) => c.set(colorAt(x, z)) });
      root.add(grass); env.grassMat = grass.userData.mat;
      freezeStatic(root);

      // ---------- 몬스터 무리 ----------
      const packs = meadow
        ? [[-18, 8, 'minion,minion,rogue'], [-10, -14, 'minion,mage'], [0, 4, 'rogue,rogue,minion'], [8, -12, 'minion,mage,minion'], [14, 14, 'warrior'], [20, -2, 'rogue,minion,mage'], [27, 12, 'minion,minion'], [30, -14, 'warrior,mage'], [34, 2, 'boss']]
        : [[24, 8, 'minion,rogue'], [18, -12, 'mage,minion'], [10, 18, 'rogue,rogue'], [-12, 14, 'minion,minion,mage'], [-14, -8, 'warrior'], [-22, 10, 'rogue,minion,mage'], [-20, -16, 'warrior,minion'], [-32, -12, 'boss']];
      // 잡몹 떼: 한 번에 몰아 패는 맛 (광역기·연타 콤보용)
      packs.push(...(meadow
        ? [[-24, -4, 'minion,minion,minion,minion,minion'], [-4, 14, 'minion,minion,minion,rogue,minion'], [4, -6, 'minion,minion,minion,minion'], [12, 4, 'minion,rogue,minion,minion,minion,minion'], [22, -18, 'minion,minion,minion,mage'], [24, 20, 'minion,minion,minion,minion,minion'], [-14, 20, 'rogue,minion,minion,minion']]
        : [[16, 0, 'minion,minion,minion,minion,minion'], [4, -16, 'minion,minion,minion,rogue'], [-6, 2, 'minion,minion,minion,minion,mage'], [-26, 0, 'minion,minion,minion,minion'], [-28, 18, 'minion,rogue,minion,minion,minion']]));
      let si = 0;
      for (const [px, pz, list] of packs) list.split(',').forEach((k, j) => {
        const rr = j > 0 ? 1.5 + Math.floor((j - 1) / 3) * 1.1 : 0; let x = px + Math.cos(j * 2.1) * rr, z = pz + Math.sin(j * 2.1) * rr;
        for (let t = 0; t < 12 && !col.walkable(x, z, 0.7); t++) { x = px + (R() - 0.5) * 5; z = pz + (R() - 0.5) * 5; }
        const id = `${zid}:m${si++}`;
        const o = { id, lv, drop: e => mobDrop(Z, e), name: `${ZD.defs[k].name} Lv.${lv + (k === 'boss' ? 2 : k === 'warrior' ? 1 : 0)}` };
        const def = { kind: k, pos: v3(x, 0, z), room: 0, state: 'patrol', o };
        track.set(id, { def, enemy: null, at: 0, mob: true });
        spawns.push(def);
      });
      // ---------- 부술 수 있는 자원 덩이 ----------
      const deps = meadow ? { herbs: 10, log: 7, ore: 4 } : { ore: 9, crystal: 4, herbs: 4, log: 4 };
      let di = 0;
      for (const [kind, n] of Object.entries(deps)) for (let i = 0, k = 0; i < n * 30 && k < n; i++) {
        let x = lerp(rect[0] + 4, rect[1] - 4, R()), z = lerp(rect[2] + 3, rect[3] - 3, R());
        if (!meadow) { if ((kind === 'ore' || kind === 'crystal') && x > -8) x = lerp(-36, -12, R()); if (kind === 'herbs' || kind === 'log') { x = rx(z) + (R() < 0.5 ? -1 : 1) * (5.5 + R() * 4); } }
        else if (kind === 'ore' && x < 0) x = lerp(10, 36, R());
        if (!clear(x, z, 1.6)) continue;
        const id = `${zid}:${kind}_${di++}`, rich = kind === 'ore' && R() < 0.25;
        const def = { kind, pos: v3(x, 0, z), room: 0, o: { id, rich, ry: R() * 6.28, drop: () => depositDrop(Z, kind, rich) } };
        if (rich) def.o.hp = DEPOSITS.ore.hp * 1.6;
        track.set(id, { def, enemy: null, at: 0, deposit: true });
        if (depositReady(id)) spawns.push(def);
        k++;
      }
      return finishLevel(col, rect, start, spawns, [{ pos: entry, label: '마을', next: 'town' }], interact, `${Z.name}`, colorAt, { gateTags: [[entry, meadow ? '◀ 🏘️ 해바라기 광장' : '🏘️ 해바라기 광장 ▶']] });
    },
    ready(api) {
      env.hud = api.hud;
      for (const e of api.enemies) { const t = e.id && track.get(e.id); if (t) t.enemy = e; }
      amb = ambience(meadow ? ['meadow'] : ['meadow', 'stream']);
      api.hud.feed(`${Z.icon} <b>${Z.name}</b> — 구역 Lv.${lv}${bonusText() ? ` · ${bonusText()}` : ''}`);
    },
    onKill(e, api) {
      const t = e.id && track.get(e.id); if (!t) return;
      const st = townState();
      if (e.breakable) { depositBroken(e.id, e.kind); }
      else { t.at = Date.now() + (e.boss ? 300 : e.elite ? 120 : e.kind === 'minion' ? 25 : 45) * 1000; st.stats.kills++; G.gainXp?.(2 + (G.S.stage || 0) * 3 + (e.elite ? 4 : 0) + (e.boss ? 12 : 0)); }
      t.enemy = null;
    },
    update(dt, api) {
      env.update(dt, api.camera.position, api.P.pos);
      WIND.time.value += dt; if (env.grassMat) { env.grassMat.uniforms.uTime.value = WIND.time.value; env.grassMat.uniforms.uPlayer.value.copy(api.P.pos); }
      if (!meadow && amb) amb.set(1, Math.max(0, 1 - Math.abs(api.P.pos.x - rx(api.P.pos.z)) / 18) * 0.45);
      // 1초마다: 재생성 + 주운 전리품을 바로 창고로 (창을 닫아도 잃지 않게)
      this._t = (this._t || 0) - dt; if (this._t > 0) return; this._t = 1;
      const now = Date.now(), P = api.P.pos;
      for (const [id, t] of track) {
        if (t.enemy && !t.enemy.dead) continue;
        const ready = t.deposit ? depositReady(id) : now >= t.at;
        if (!ready || Math.hypot(t.def.pos.x - P.x, t.def.pos.z - P.z) < 12) continue;
        t.enemy = api.spawnEnemy(t.def.kind, t.def.pos, 0, { state: 'patrol', ...t.def.o });
        api.fx.spawnFx('dustPuff', t.def.pos.clone().setY(0.1), 6, { color: '#cfe8b0', size: 1.4 });
      }
      flushLoot(api);
    },
    roomInfo: () => [`${Z.icon} ${Z.name} · Lv.${lv}`, clockText()],
    leave(api) { flushLoot(api); amb?.stop(); },
  };
}
/** 주운 전리품을 바로 대장간 창고에 넣는다 (엔진의 loot 합계는 비운다) */
function flushLoot(api) {
  const got = {}; let any = false;
  for (const [k, n] of Object.entries(api.loot)) if (n > 0) { got[k] = n; api.loot[k] = 0; any = true; }
  if (any) { G.addGot(got); G.save(); }
}

export const MAPS = { town: buildTownMap, meadow: f => buildFieldMap('meadow', f), mine: f => buildFieldMap('mine', f) };
export { flushLoot };
