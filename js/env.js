/* =========================================================
   환경(공방·골목) V2 — CC0 에셋 키트(assets/env/env_kit.glb) 기반
   - 키트: Quaternius(Medieval Village / Fantasy Props / Stylized Nature MegaKit),
           KayKit(Furniture·Halloween·Dungeon Bits) → Blender 5.2로 정리·병합 (assets/env/CREDITS.md)
   - 배치는 여기서, 정적 메쉬는 재질별로 합쳐 드로우콜을 줄임
   - buildRoomV2(scene)는 models.js buildRoom과 같은 인터페이스(R.*)를 돌려줌
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from '../vendor/three/jsm/utils/BufferGeometryUtils.js';
import { buildRoom } from './models.js';
import { canvasTex } from './toon.js';
import { noiseFlames, emberize, metalize, groundAO, buildSkyDome, windowSkyTex, buildStump, contactBlob, tickEnvTime } from './envfx.js';

const KIT_URL = 'assets/env/env_kit.glb';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
let KIT = null;          // name -> [{ geo, mat }]
let MATS = null;         // material name -> converted material
let _loading = null;

/* ---------- 로딩 ---------- */
export function preloadEnv() {
  if (!_loading) {
    _loading = new Promise((res, rej) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.load(KIT_URL, res, undefined, rej);
    }).then(gltf => { indexKit(gltf); return true; })
      .catch(e => { console.warn('[env] kit load failed, using legacy room', e); return false; });
  }
  return _loading;
}

/* 툰 단계 (캐릭터와 같은 계열, 텍스처가 있으니 조금 더 부드럽게) */
const grad = (() => {
  const d = new Uint8Array([92, 150, 205, 240, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const RETILE = { MI_UnevenBrick: 2.2, MI_Brick: 1.5, MI_Plaster: 1.6 };
const AO_MATS = new Set(['MI_UnevenBrick', 'MI_Brick', 'MI_Plaster', 'MI_WoodTrim']);
function convertMat(m) {
  const n = m.name || '';
  if (n === 'M_Coal') return emberize(new THREE.MeshToonMaterial({ color: '#2a1a14', gradientMap: grad, emissive: '#ff5212', emissiveIntensity: 1.25, vertexColors: true }));
  if (n === 'M_Rug') return new THREE.MeshToonMaterial({ map: m.map, gradientMap: grad, alphaTest: 0.5, vertexColors: true });
  if (n === 'M_Soot') return new THREE.MeshBasicMaterial({ color: '#1a0c08' });
  if (n === 'MI_WindowGlass') return new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const t = new THREE.MeshToonMaterial({
    color: m.color, map: m.map, normalMap: m.normalMap || null, gradientMap: grad,
    vertexColors: true, alphaTest: m.alphaTest || 0, side: m.side,
  });
  if (t.normalMap) t.normalScale.set(0.7, 0.7);
  if (t.map) t.map.anisotropy = 4;
  t.name = n;
  // 벽·바닥 결 크기: 돌 하나가 사람 몸통만 하던 것 → 실제 크기로 촘촘하게 + 결(노멀) 조금 더 살림
  const rt = RETILE[n];
  if (rt) {
    for (const k of ['map', 'normalMap']) if (t[k]) { t[k] = t[k].clone(); t[k].wrapS = t[k].wrapT = THREE.RepeatWrapping; t[k].repeat.set(rt, rt); t[k].needsUpdate = true; }
    if (t.normalMap) t.normalScale.set(1.0, 1.0);
  }
  if (AO_MATS.has(n)) groundAO(t, { leftX: LEFT_X, backZ: BACK_Z, grime: n === 'MI_WoodTrim' ? 0.08 : 0.14 });
  if (n === 'MI_Trim_Metal' || n === 'MI_Trim_Metal_Vertex') metalize(t, { body: 0.66, edge: 0.4, top: 0.15, spec: 0.32 });
  return t;
}

function indexKit(gltf) {
  KIT = new Map(); MATS = new Map();
  gltf.scene.updateMatrixWorld(true);
  for (const node of gltf.scene.children) {
    const list = [];
    node.traverse(o => {
      if (!o.isMesh) return;
      const mn = o.material.name || 'mat';
      if (!MATS.has(mn)) MATS.set(mn, convertMat(o.material));
      const g = normGeo(toFloat(o.geometry).applyMatrix4(o.matrixWorld));
      list.push({ geo: g, mat: mn });
    });
    KIT.set(node.name, list);
  }
}
/* meshopt 양자화(Int16/Int8 정규화) 속성 → Float32 (행렬 적용 전에) */
function toFloat(src) {
  const g = new THREE.BufferGeometry();
  for (const [k, at] of Object.entries(src.attributes)) {
    const n = at.count, sz = at.itemSize, out = new Float32Array(n * sz);
    for (let i = 0; i < n; i++) {
      out[i * sz] = at.getX(i); if (sz > 1) out[i * sz + 1] = at.getY(i);
      if (sz > 2) out[i * sz + 2] = at.getZ(i); if (sz > 3) out[i * sz + 3] = at.getW(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, sz));
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1));
  return g;
}
/* 병합 가능하도록 속성 통일: position/normal/uv/color(float3) */
function normGeo(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  const c = g.attributes.color, out = new Float32Array(n * 3);
  if (c) for (let i = 0; i < n; i++) { out[i * 3] = c.getX(i); out[i * 3 + 1] = c.getY(i); out[i * 3 + 2] = c.getZ(i); }
  else out.fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  if (!g.index) { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  else if (!(g.index.array instanceof Uint32Array)) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
  g.morphAttributes = {};
  return g;
}

/* ---------- 배치 헬퍼 ----------
   P(name, [x,y,z], ry=0, s=1|[sx,sy,sz], rx=0, rz=0) */
const P = (n, p, ry = 0, s = 1, rx = 0, rz = 0) => ({ n, p, r: [rx, ry, rz], s: Array.isArray(s) ? s : [s, s, s] });
const SHELF_Y = 1.98;   // 공방 긴 선반 위 진열품 중심 높이
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function partMatrix(pt) {
  _e.set(pt.r[0], pt.r[1], pt.r[2], 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(V(...pt.p), _q, V(...pt.s));
}
/** 부품 목록 → 재질별로 합친 메쉬 그룹 */
function bake(parts, { cast = true, receive = true, name = '', tint = null, mat: forceMat = null, remap = null } = {}) {
  const buckets = new Map();
  for (const pt of parts) {
    const src = KIT.get(pt.n);
    if (!src) { console.warn('[env] missing kit part', pt.n); continue; }
    const M = partMatrix(pt);
    for (const { geo, mat } of src) {
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(geo.clone().applyMatrix4(M));
    }
  }
  const grp = new THREE.Group(); grp.name = name;
  for (const [mat, geos] of buckets) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    geos.forEach(g => { if (g !== merged) g.dispose(); });
    let m = forceMat || remap?.[mat] || MATS.get(mat);
    if (tint && !forceMat) { m = m.clone(); m.color.set(tint); }
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = cast && !m.isMeshBasicMaterial && !m.transparent; mesh.receiveShadow = receive;
    mesh.name = `${name}:${mat}`;
    if (m.userData.envTime) mesh.onBeforeRender = tickEnvTime;
    grp.add(mesh);
  }
  return grp;
}

/* ---------- 방 공통 치수 ---------- */
const WS = 1.3;                    // 벽 모듈 스케일 (2m×3.12m → 2.6m×4.06m)
const WALL_IN = 0.31 * WS;         // 원점→실내면 거리 (벽을 뒤집어 실내면이 방을 향하게)
const BACK_Z = -3.6, LEFT_X = -5.0;
const MODX = [-3.9, -1.3, 1.3, 3.9], MODZ = [-2.3, 0.3, 2.9];

function sprBeam() {
  return canvasTex(64, 256, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,236,190,.75)'); r.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}
/* 모루 전용 금속: 어두운 무쇠 몸통 + 닳아 반짝이는 윗면·모서리 */
let _anvilM, _alleyM;
function anvilMetal() {
  if (!_anvilM) { const b = MATS.get('MI_Trim_Metal'); _anvilM = metalize(new THREE.MeshToonMaterial({ color: '#7d7e86', map: b?.map || null, normalMap: b?.normalMap || null, gradientMap: grad, vertexColors: true }), { body: 0.6, edge: 0.7, top: 0.55, spec: 0.45 }); }
  return _anvilM;
}
function alleyMetal() {
  if (!_alleyM) { const b = MATS.get('MI_Trim_Metal'); _alleyM = metalize(new THREE.MeshToonMaterial({ color: '#8a8580', map: b?.map || null, normalMap: b?.normalMap || null, gradientMap: grad, vertexColors: true }), { body: 0.68, edge: 0.55, top: 0.35, spec: 0.4 }); }
  return _alleyM;
}
function waterDisk(r, y) {
  // 담금질 물: 어두운 청록 + 화덕 불빛이 살짝 비치는 정도(평면 하늘색은 근접 샷에서 플라스틱 원판처럼 보였음)
  const sheen = canvasTex(128, 128, (g, w, h) => {   // 수면에 비친 화덕 불빛 한 줄기 + 가장자리 어둡게
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    const e = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w / 2); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
    const s = g.createLinearGradient(w * 0.25, 0, w * 0.75, 0); s.addColorStop(0, 'rgba(255,190,120,0)'); s.addColorStop(0.5, 'rgba(255,200,140,.35)'); s.addColorStop(1, 'rgba(255,190,120,0)');
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.5); g.fillStyle = s; g.fillRect(-w * 0.5, -h * 0.07, w, h * 0.14); g.restore();
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshPhongMaterial({ color: '#2a5359', map: sheen, emissive: '#0a1a1e', specular: '#7d9ea2', shininess: 90 }));
  m.rotation.x = -PI / 2; m.position.y = y; m.receiveShadow = true;
  return m;
}

/* =========================================================
   공방 (1단계~)
   ========================================================= */
export function buildRoomV2(scene) {
  if (!KIT) return buildRoom(scene);
  try {
    const R = buildAll();
    scene.add(R._root);
    return R;
  } catch (e) {
    console.warn('[env] buildRoomV2 failed, fallback', e);
    return buildRoom(scene);
  }
}

function buildAll() {
  const room = new THREE.Group(); room.name = 'roomV2';
  const R = { _root: room };

  /* --- 벽·바닥 (그림자는 받기만) --- */
  const shell = [];
  for (const x of MODX) for (const z of MODZ) shell.push(P('Floor_WoodLight', [x, -0.02, z], 0, WS));
  MODX.forEach((x, i) => shell.push(P(i === 1 ? 'Wall_Plaster_Window' : 'Wall_Plaster', [x, 0, BACK_Z - WALL_IN], PI, WS)));
  MODZ.forEach(z => shell.push(P('Wall_Plaster', [LEFT_X - WALL_IN, 0, z], -PI / 2, WS)));
  shell.push(P('Wall_Plaster', [5.2 + WALL_IN, 0, -2.3], PI / 2, WS));      // 오른쪽 뒤 짧은 벽
  shell.push(P('Window_Round', [-1.3, 0, BACK_Z - WALL_IN], PI, WS));
  room.add(bake(shell, { cast: false, name: 'shell' }));
  // 기둥 (그림자 O)
  const posts = [];
  for (const x of [-5.0, -2.6, 0, 5.2]) posts.push(P('Post_Interior', [x, 0, BACK_Z + 0.05], 0, [1.3, 1.36, 1.3]));
  for (const z of [-1.0, 1.6]) posts.push(P('Post_Interior', [LEFT_X + 0.05, 0, z], PI / 2, [1.3, 1.36, 1.3]));
  posts.push(P('Post_Exterior', [5.3, 0, -1.0], 0, [1.4, 1.36, 1.4]));
  // 창밖 하늘 + 햇살
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: windowSkyTex() }));
  sky.position.set(-1.3, 2.4, BACK_Z - 0.75); room.add(sky);
  R.beams = [];
  const beamTex = sprBeam();
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 4.4), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32, side: THREE.DoubleSide }));
    bm.position.set(-1.65 + i * 0.4, 1.5, -2.25); bm.rotation.set(-0.75, 0, 0.25); room.add(bm); R.beams.push(bm);
  }

  /* --- 화로 --- */
  const furnace = new THREE.Group(); furnace.position.set(-3.7, 0, -2.75); room.add(furnace); R.furnace = furnace;
  furnace.add(bake([
    P('Forge_Hearth', [0, 0, 0]),
    P('Chimney', [0, 2.0, -0.08], 0, [1.05, 0.66, 0.95]),
    P('Coal_Bed', [0, 0.15, 0.3], 0, [1, 1.1, 1]),
  ], { name: 'forge' }));
  R.flames = [];
  noiseFlames(furnace, R.flames, 0, 0.36, 0.36, 0.3, 7, false, 1.35);
  R.furnaceLight = new THREE.PointLight('#ff8a3a', 6, 6, 1.6); R.furnaceLight.position.set(-3.7, 0.9, -1.7); room.add(R.furnaceLight);

  /* --- 모루 --- */
  const anvil = new THREE.Group(); anvil.position.set(-1.5, 0, -0.7); room.add(anvil); R.anvil = anvil;
  anvil.add(bake([P('Anvil_Log', [0, 0, 0], 0, 0.82)], { name: 'anvil', remap: { MI_Trim_Metal: anvilMetal() } }));
  R.anvilTop = V(-1.5, 0.86, -0.7);

  /* --- 담금질 통 --- */
  const barrel = new THREE.Group(); barrel.position.set(-3.75, 0, 0.55); room.add(barrel); R.barrel = barrel;
  barrel.add(bake([P('Barrel', [0, 0, 0], 0.4, [1.15, 0.8, 1.15])], { name: 'barrel' }));
  R.water = waterDisk(0.31, 0.735); barrel.add(R.water);

  /* --- 소품 (정적, 그림자 O) --- */
  const props = [...posts,
    // 작업대 + 공구
    P('Workbench', [-2.0, 0, -3.15], 0, [0.8, 0.95, 0.72]),
    P('Pouch', [-2.4, 0.85, -3.1], 0.4, 1.1), P('Mug', [-1.55, 0.85, -3.2], 0, 1), P('Chain', [-1.95, 0.85, -3.05], 0.3, 0.35),
    P('Bucket_Metal', [-2.45, 0, -2.25], 0.6, 0.9), P('Coal_Bed', [-2.45, 0.22, -2.25], 0, [0.4, 0.6, 0.6]),
    P('Peg_Rack', [1.05, 2.05, BACK_Z + 0.06], 0, 1.25),
    P('Axe', [0.6, 1.25, BACK_Z + 0.12], 0, 1, 0, 0.12), P('Pickaxe', [1.15, 1.15, BACK_Z + 0.14], 0, 0.85, 0, -0.1), P('Sword', [1.6, 1.15, BACK_Z + 0.12], 0, 0.95, 0, 0.05),
    // 창가 화분
    P('Vase', [-1.75, 1.36, BACK_Z + 0.25], 0, 0.42), P('Plant7', [-1.75, 1.56, BACK_Z + 0.25], 0, 0.24),
    P('Vase', [-0.85, 1.36, BACK_Z + 0.25], 1, 0.42), P('Fern', [-0.85, 1.56, BACK_Z + 0.25], 0, 0.12),
    // 왼쪽 벽: 무기 거치대 + 광석 상자
    P('WeaponStand', [-4.45, 0, -0.9], PI / 2, 0.85),
    P('Sword', [-4.42, 0.55, -1.25], PI / 2, 0.9, 0, 0.18), P('Sword', [-4.42, 0.55, -0.6], PI / 2, 0.9, 0, -0.18), P('Shield', [-4.75, 0.25, -0.9], PI / 2, 0.85, -0.25),
    P('Crate', [-4.5, 0, 1.25], 0.2, 0.7), P('Rock2', [-3.95, 0, 1.6], 0, 0.13), P('Rock2', [-3.7, 0, 1.85], 2, 0.1), P('Rock', [-4.15, 0, 1.95], 1, 0.09), P('Rock2', [-4.5, 0.64, 1.25], 0, 0.1),
    // 고양이 자리 (상자 침대)
    P('FarmCrate', [-4.3, 0, 2.5], 0.6, [1.4, 1.05, 2.3]),
    // 화분
    P('Vase_Big', [4.7, 0, -1.4], 0, 0.75), P('Plant1', [4.7, 0.42, -1.4], 0, 0.75),
    P('Pot', [-4.55, 0, 3.6], 0, 0.9), P('Fern', [-4.55, 0.15, 3.6], 0, 0.32),
  ];
  room.add(bake(props, { name: 'props' }));
  // 작업대 선반(반제품 거치대): 창 아래 뒷벽, 모루 오른쪽 뒤 — 기본 화면에서 도제가 올려 둔 반제품이 보이는 자리 (world.js syncRack)
  room.add(bake([P('WeaponStand', [-0.42, 0, BACK_Z + 0.55], 0, 0.85)], { name: 'blankRack' }));
  R.rackAt = V(-0.42, 0, BACK_Z + 0.55);
  // 러그 (Blender에서 짠 테두리 무늬 러그)
  // → 모루와 계산대 사이 통로 깔개로 조금 작게 (가운데 덩그러니 → 동선 위에)
  room.add(bake([P('Rug_Woven', [0.95, 0.012, 0.5], 0, [0.74, 1, 0.74])], { cast: false, name: 'rug' }));
  // 앞쪽 양옆: 계산대 옆 팔 물건 통(칼·도끼·방패) + 왼쪽 광석 자루·상자 (가운데는 비워 동선·UI)
  room.add(bake([
    P('Barrel', [2.2, 0, 1.6], 0.3, [0.72, 0.7, 0.72]), P('Crate', [2.2, 0.64, 1.6], 0.4, 0.38),
    P('Shield', [2.75, 0.02, 1.75], -0.6, 0.7, -0.3),
    P('Sack', [-2.75, 0, 1.75], 1.8, 0.55), P('Sack', [-2.3, 0, 2.05], 0.4, 0.5), P('Crate', [-3.25, 0, 2.15], 0.5, 0.5),
  ], { name: 'foreProps' }));
  // 작업 구역 앞쪽(빈 바닥 → 쓰임 있는 자리): 숫돌, 쇠막대 원자재 상자, 반쯤 된 칼날 올린 작은 작업대
  // 리네 동선(모루 뒤 ↔ 계산대·물통)과 손님 줄(계산대 뒤 오른쪽 안)을 피해 앞쪽 왼편에만 둔다
  const work = new THREE.Group(); work.name = 'workFore'; room.add(work);
  work.add(bake([
    P('Workbench', [-0.42, 0, 0.88], 0.1, [0.4, 0.8, 0.4]),
    P('Box_Crate', [-0.75, 0, -0.1], 0.35, 0.5),
    P('Bucket_Wood', [-1.25, 0, 1.2], 0.4, 0.5),
  ], { name: 'workForeKit' }));
  {
    const ironM = new THREE.MeshToonMaterial({ color: '#6b6560', gradientMap: grad });
    const darkM = new THREE.MeshToonMaterial({ color: '#3e3934', gradientMap: grad });
    const woodM = new THREE.MeshToonMaterial({ color: '#8a5a32', gradientMap: grad });
    const stoneM = new THREE.MeshToonMaterial({ color: '#a29a8c', gradientMap: grad });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; work.add(m); return m; };
    // 상자 위로 삐죽 나온 쇠막대(원자재)
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.045, 0.56, 0.045), i % 2 ? darkM : ironM, -0.85 + i * 0.05, 0.45, -0.15 + (i % 3) * 0.045, 0.12 - i * 0.05, 0, (i - 2) * 0.06);
    // 작업대 위: 반쯤 다듬은 칼날(검은 단조 표면) + 손잡이 감기 전 슴베 + 집게
    const top = 0.8 * 0.95, bz = 0.84, bx = -0.42;
    add(new THREE.BoxGeometry(0.5, 0.016, 0.065), darkM, bx, top, bz, 0, 0.16, 0);
    add(new THREE.BoxGeometry(0.13, 0.025, 0.025), woodM, bx - 0.31, top + 0.004, bz + 0.05, 0, 0.16, 0);
    add(new THREE.BoxGeometry(0.34, 0.012, 0.02), ironM, bx + 0.08, top + 0.01, bz + 0.16, 0, -0.35, 0);
    add(new THREE.BoxGeometry(0.34, 0.012, 0.02), ironM, bx + 0.08, top + 0.01, bz + 0.19, 0, -0.28, 0);
    // 숫돌: 돌 바퀴 + 나무 틀 + 손잡이 (물통 왼쪽 앞, 리네 담금질 자리와 떨어지게)
    const gs = new THREE.Group(); gs.position.set(-2.05, 0, 1.45); gs.rotation.y = 0.65; gs.scale.setScalar(0.85); work.add(gs);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.11, 20), stoneM); wheel.rotation.x = PI / 2; wheel.rotation.z = PI / 2; wheel.position.y = 0.52; wheel.castShadow = true; gs.add(wheel);
    for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.06), woodM); leg.position.set(s * 0.11, 0.28, 0); leg.castShadow = true; gs.add(leg);
      const ft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.5), woodM); ft.position.set(s * 0.11, 0.025, 0); ft.castShadow = true; gs.add(ft); }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), darkM); axle.rotation.z = PI / 2; axle.position.y = 0.52; gs.add(axle);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), darkM); crank.position.set(0.19, 0.45, 0); gs.add(crank);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.46), woodM); trough.position.set(0, 0.24, 0); trough.castShadow = true; gs.add(trough);
    R.grindWheel = wheel;
  }
  // 모루 둘레 바닥 그을음(오래 일한 자리)
  const wear = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(40,22,12,.42)'); r.addColorStop(0.6, 'rgba(40,22,12,.2)'); r.addColorStop(1, 'rgba(40,22,12,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  }) }));
  wear.rotation.x = -PI / 2; wear.position.set(-2.1, 0.011, -1.15); wear.scale.set(1.5, 1, 1); room.add(wear);
  // 풀무 (화덕 왼쪽): 나무판 두 장 + 가죽 주름 + 쇠 주둥이
  const bel = new THREE.Group(); bel.position.set(-4.45, 0, -1.75); bel.rotation.y = 0.9; room.add(bel);
  const wood = new THREE.MeshToonMaterial({ color: '#8a5a32', gradientMap: grad }), hide = new THREE.MeshToonMaterial({ color: '#5a3820', gradientMap: grad }), iron = new THREE.MeshToonMaterial({ color: '#5c5650', gradientMap: grad });
  const plate = y => { const s = new THREE.Shape(); s.moveTo(-0.22, 0); s.lineTo(0.22, 0); s.lineTo(0.08, 0.62); s.lineTo(-0.08, 0.62); s.closePath(); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }), wood); m.rotation.x = -PI / 2; m.position.y = y; m.castShadow = true; return m; };
  bel.add(plate(0.12)); const top = plate(0.3); top.rotation.x = -PI / 2 + 0.12; bel.add(top);
  const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.16, 12, 1, true), hide); fold.scale.set(1, 1, 0.9); fold.position.set(0, 0.22, -0.2); bel.add(fold);
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.3, 8), iron); noz.rotation.x = PI / 2; noz.position.set(0, 0.2, -0.72); bel.add(noz);
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6), wood); hd.rotation.z = PI / 2; hd.position.set(0, 0.36, 0.12); bel.add(hd);
  bel.position.y = 0.0;

  /* --- 진열장 (뒷벽 오른쪽) — 슬롯 8개 --- */
  const shelf = new THREE.Group(); shelf.position.set(3.3, 0, -3.42); room.add(shelf); R.shelf = shelf;
  shelf.add(bake([
    P('Cabinet', [-0.66, 0, 0], 0, [0.97, 0.95, 1]), P('Cabinet', [0.66, 0, 0], 0, [0.97, 0.95, 1]),
    P('Shelf', [-0.65, 1.64, -0.04], 0, [1.1, 1, 1.1]), P('Shelf', [0.65, 1.64, -0.04], 0, [1.1, 1, 1.1]),
    P('Shelf_Bottles', [0, 2.55, -0.03], 0, 1.05),
    P('Books', [0.38, 3.23, -0.02], 0.3, 0.8), P('Bottle', [-0.42, 3.23, 0], 0, 0.8), P('Vase', [-0.15, 3.23, -0.02], 0, 0.45),
  ], { name: 'shelf' }));
  // 진열 슬롯: 0~3 = 긴 선반(눈높이, 먼저 채움), 4~7 = 장 위
  R.slots = [];
  for (let c = 0; c < 4; c++) R.slots.push(V(3.3 - 0.9 + c * 0.6, SHELF_Y, -3.28));
  for (let c = 0; c < 4; c++) R.slots.push(V(3.3 - 0.9 + c * 0.6, 1.27, -3.2));
  // 빈 선반 자리 채움(완성품 진열): 플레이어가 진열한 물건이 그 칸을 차지하면 숨김 (world.syncShowcase)
  R.shelfFill = [
    bake([P('Sword', [0, 0, 0], 0, 0.5, 0, 0.18)], { name: 'fill0' }),
    bake([P('Shield', [0, 0, 0], 0, 0.42, -0.25)], { name: 'fill1' }),
    bake([P('Axe', [0, 0, 0], 0, 0.6, 0, -0.35)], { name: 'fill2' }),
    bake([P('Pickaxe', [0, 0, 0], 0.3, 0.5, 0, 0.3)], { name: 'fill3' }),
  ];
  const fillY = [0.22, 0.2, 0.22, 0.2];
  R.shelfFill.forEach((f, i) => { const s = R.slots[i]; f.position.set(s.x - 3.3, SHELF_Y - 0.27 + fillY[i], s.z + 3.42 - 0.04); shelf.add(f); });

  /* --- 계산대 (world.js가 y=π/2 회전, (3.7,0,0.55)로 옮김; 로컬 -z = 주인 쪽) --- */
  const counter = new THREE.Group(); counter.position.set(3.0, 0, 1.25); room.add(counter); R.counter = counter;
  counter.add(bake([
    P('Cabinet', [-0.66, 0, -0.18], PI, [0.97, 0.95, 1]), P('Cabinet', [0.66, 0, -0.18], PI, [0.97, 0.95, 1]),
    P('Cabinet', [-0.66, 0, 0.18], 0, [0.97, 0.95, 1]), P('Cabinet', [0.66, 0, 0.18], 0, [0.97, 0.95, 1]),
    P('Board', [0, 0.93, 0], 0, [2.85, 0.09, 0.9]),
    P('Books', [1.22, 1.02, 0.12], 0.2, 0.5), P('Candles', [1.2, 1.02, -0.25], 0, 1.0),   // 책: 키 작은 손님 안 가리게 끝쪽·낮게
  ], { name: 'counter' }));
  // 금화 더미: 금속 텍스처 + 금색 (정점색 대신)
  const gold = new THREE.MeshToonMaterial({ color: '#ffc93c', map: MATS.get('MI_Trim_Metal_Vertex')?.map || null, gradientMap: grad, emissive: '#6a4000', emissiveIntensity: 0.25 });
  counter.add(bake([P('Coins2', [-0.85, 1.02, 0.12], 0.4, 2.2), P('Coins', [-0.55, 1.02, -0.18], 1.2, 2.0)], { name: 'coins', mat: gold }));
  const coins = new THREE.Group(); coins.position.set(0.85, 1.28, 0); counter.add(coins); R.coinPile = coins;

  /* --- 랜턴 (흔들림: 그룹 원점 = 매달린 점) --- */
  const lantern = new THREE.Group(); lantern.position.set(1.0, 4.05, 0.2); room.add(lantern); R.lantern = lantern;
  // 랜턴은 그림자를 드리우지 않음(햇빛에 바닥 가운데 검은 얼룩이 생기던 원인)
  const lmesh = bake([P('Lantern_Hanging', [0, -0.8, 0], 0, 0.57)], { name: 'lantern', cast: false }); lantern.add(lmesh);
  const ll = new THREE.PointLight('#ffd08a', 2.2, 5, 1.8); ll.position.y = -0.62; lantern.add(ll);

  /* --- 간판 (오른쪽 벽 끝 기둥에 매단 팔) --- */
  const sign = new THREE.Group(); sign.position.set(5.25, 2.9, 0.4); room.add(sign); R.sign = sign;
  sign.add(bake([
    P('Board', [0.05, 0.42, -0.75], 0, [0.09, 0.09, 1.55]),
    P('Bracket', [0.05, 0.0, -1.2], PI, 0.7),
    P('Chain', [0.05, 0.25, -0.35], 0, [0.06, 0.6, 0.06], 0, PI / 2), P('Chain', [0.05, 0.25, 0.35], 0, [0.06, 0.6, 0.06], 0, PI / 2),
  ], { name: 'signArm' }));
  const board = bake([P('Board', [0, -0.35, 0], 0, [0.08, 0.62, 0.92]), P('Anvil', [0.06, -0.15, 0], PI / 2, 0.36), P('Anvil', [-0.06, -0.15, 0], -PI / 2, 0.36)], { name: 'signBoard' });
  sign.add(board); R.signBoard = board;

  /* --- 바깥: 길·잔디·가로등·덤불 (노숙 단계에서도 보임) --- */
  const ext = new THREE.Group(); ext.name = 'exterior'; room.add(ext);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(44, 34), new THREE.MeshToonMaterial({ color: '#9cc46a', gradientMap: grad }));
  grass.rotation.x = -PI / 2; grass.position.set(0, -0.035, 0); grass.receiveShadow = true; ext.add(grass);
  // 바닥 밑받침 (벽·바닥 이음새로 잔디가 비치지 않게)
  const under = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 8.8), new THREE.MeshBasicMaterial({ color: '#3a2618' }));
  under.rotation.x = -PI / 2; under.position.set(-0.2, -0.03, 0.1); ext.add(under);
  const street = [];
  for (const x of [6.5, 9.1, 11.7, 14.3]) for (const z of [-2.3, 0.3, 2.9, 5.5]) street.push(P('Floor_Brick', [x, -0.025, z], 0, WS));
  ext.add(bake(street, { cast: false, name: 'street' }));
  ext.add(bake([
    P('Lamp_Post', [6.2, 0, 3.0], -PI / 2, 1.25),
    P('Fence', [6.6, 0, -3.95], 0, 1), P('Fence', [8.65, 0, -3.95], 0, 1), P('Fence', [10.7, 0, -3.95], 0, 1),
    P('Bush_Flowers', [6.0, 0, -4.6], 0, 1.1), P('Bush_Flowers', [7.9, 0, -4.7], 1, 1.2), P('Bush_Flowers', [9.8, 0, -4.5], 2, 1.0),
    P('Bush_Flowers', [12.0, 0, -5.0], 0, 1.6), P('Bush_Flowers', [13.6, 0, -4.2], 1.5, 1.3), P('Bush_Flowers', [9.2, 0, -6.4], 2, 2.0),
    P('Flowers3', [5.6, 0, 3.7], 0, 0.35), P('Flowers4', [7.2, 0, 4.4], 1, 0.3), P('Grass2', [5.7, 0, -3.3], 0, 0.45), P('Grass', [5.9, 0, 4.4], 0, 0.6),
    P('Bush_Flowers', [-6.0, 0, 3.2], 0, 1.2), P('Bush_Flowers', [-6.2, 0, 0.5], 1, 1.1),
  ], { name: 'exteriorProps' }));
  R.post = ext;

  /* --- 단계 장식 (단계가 오르면 보임) --- */
  R.deco = [];
  const banner = bake([P('Banner', [0, 0, 0], PI / 2, 0.55)], { name: 'banner' }); banner.position.set(LEFT_X + 0.12, 2.05, -2.1); room.add(banner);
  R.deco.push({ stage: 2, obj: banner });
  const plaque = bake([
    P('Board', [0, -0.42, 0], 0, [0.06, 0.95, 1.3]),
    P('Sword', [0.12, -0.92, -0.05], PI / 2, 0.85, 0, 0.62), P('Sword', [0.12, -0.92, 0.05], PI / 2, 0.85, 0, -0.62),
    P('Shield', [0.2, -0.33, 0], PI / 2, 0.85),
  ], { name: 'weaponPlaque' });
  plaque.position.set(LEFT_X + 0.05, 2.3, 0.3); room.add(plaque);
  R.deco.push({ stage: 3, obj: plaque });
  const chand = bake([P('Chandelier', [0, -1.25, 0], 0, 0.85)], { name: 'chandelier' }); chand.position.set(-0.8, 4.3, -0.6); room.add(chand);
  R.deco.push({ stage: 4, obj: chand });
  const rug2 = bake([P('Rug_Blue', [0, 0, 0], 0, [0.87, 0.3, 0.45])], { cast: false, name: 'rug2' }); rug2.position.set(3, 0.008, 2.6); room.add(rug2);
  R.deco.push({ stage: 1, obj: rug2 });
  // 고양이 자리: 작은 직조 매트 (Quaternius CC0)
  const catMat = bake([P('Rug_Woven', [0, 0, 0], 0.6, [0.32, 1, 0.3])], { cast: false, name: 'catMat' }); catMat.position.set(-4.3, 0.01, 2.5); room.add(catMat);
  // 도제 작업대
  const sub = new THREE.Group(); sub.position.set(0.9, 0, -2.2); room.add(sub); R.subAnvil = sub;
  sub.add(bake([P('Anvil_Log', [0, 0, 0], 0.3, 0.58)], { name: 'subAnvil' }));
  R.deco.push({ stage: 1, obj: sub });

  for (const [r, x, z, o] of [[0.62, -1.5, -0.7, 0.45], [0.5, -3.75, 0.55, 0.4], [0.3, -2.45, -2.25, 0.35], [1.0, 3.0, 1.25, 0.25]]) room.add(contactBlob(r, x, z, o));

  /* --- 실내 소품 목록 (노숙 단계에선 숨김) --- */
  const keep = new Set([ext, R.furnaceLight, ...R.deco.map(d => d.obj)]);
  R.indoor = room.children.filter(o => !keep.has(o));
  R.alley = buildAlleyV2();
  room.add(R.alley);
  // 하늘 돔: 단색 크림 배경 대신 그라데이션 하늘 + 구름 + 먼 지붕 (골목·공방 공통)
  R.skyDome = buildSkyDome(); room.add(R.skyDome);
  if (typeof window !== 'undefined') window.__env = R;
  return R;
}

/* =========================================================
   0단계: 골목길 노숙 터 (공방과 같은 좌표)
   ========================================================= */
function buildAlleyV2() {
  const A = new THREE.Group(); A.name = 'alleyV2';
  const shell = [];
  for (const x of MODX) for (const z of MODZ) shell.push(P('Floor_Brick', [x, -0.015, z], 0, WS));
  const OUT = 0.09 * WS; // 벽돌면(바깥면)을 골목 쪽으로
  MODX.forEach((x, i) => shell.push(P(i === 1 ? 'Wall_Brick_Window' : 'Wall_Brick', [x, 0, BACK_Z - OUT], 0, WS)));
  MODZ.forEach(z => shell.push(P('Wall_Brick', [LEFT_X - OUT, 0, z], PI / 2, WS)));
  shell.push(P('Shutters_Closed', [-1.3, 0, BACK_Z - OUT], 0, WS));
  A.add(bake(shell, { cast: false, name: 'alleyShell' }));
  // 웅덩이
  for (const [x, z, s] of [[1.4, 1.7, 1], [-0.4, 2.6, 0.6], [2.6, -1.2, 0.5]]) {
    const pd = new THREE.Mesh(new THREE.CircleGeometry(0.5 * s, 24), new THREE.MeshToonMaterial({ color: '#5f7f8e', emissive: '#2a4a5e', emissiveIntensity: 0.15, gradientMap: grad, transparent: true, opacity: 0.3, depthWrite: false }));
    pd.rotation.x = -PI / 2; pd.position.set(x, 0.012, z); pd.scale.set(1.6, 1, 1); A.add(pd);
  }
  // 찢어진 벽보 (게임 문구)
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshToonMaterial({ gradientMap: grad, map: canvasTex(128, 170, g => {
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, 128, 170); g.fillStyle = '#5a3a2a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.fillText('대장간', 64, 46); g.fillText('임대', 64, 76); g.font = '14px sans-serif'; g.fillText('골목 끝 집', 64, 112); g.fillText('150골드', 64, 136);
    g.fillStyle = '#d9cfb8'; g.beginPath(); g.moveTo(96, 170); g.lineTo(128, 130); g.lineTo(128, 170); g.fill();
  }) }));
  poster.position.set(-3.1, 2.2, BACK_Z + 0.03); poster.rotation.z = 0.06; A.add(poster);

  const parts = [
    // 깡통 화로 → 무쇠 가마솥 화로
    P('Cauldron', [-3.7, 0, -2.2], 0.3, 1.0), P('Coal_Bed', [-3.7, 0.64, -2.2], 0.5, [0.78, 1, 1.15]),
    // 레일 모루 (돌 위)
    P('Anvil', [-1.5, 0.5, -0.7], 0, 0.62),
    // 녹슨 양동이
    P('Bucket_Wood', [-3.75, 0, 0.55], 0.3, 1.6),
    // 박스 잠자리
    P('Bedroll', [1.3, 0, -2.75], PI / 2, [0.62, 0.5, 0.62]), P('Box_Crate', [2.35, 0, -3.15], 0.2, 0.62), P('Sack', [0.45, 0, -3.15], 0.5, 0.55),
    // 쓰레기 자루
    P('Sack', [4.95, 0, -3.1], 0, 0.62), P('Sack', [4.5, 0, -2.85], 1.4, 0.55), P('Sack', [4.85, 0, -2.55], 2.4, 0.5),
    // 덩굴·풀·버섯
    P('Vine5', [-4.9, 0.9, -1.2], PI / 2, 1.0), P('Vine1', [2.1, 1.2, BACK_Z + 0.05], 0, 1.0), P('Vine4', [-2.3, 2.3, BACK_Z + 0.04], 0, 1.1),
    P('Grass', [-4.7, 0, 1.6], 0, 0.5), P('Grass2', [0.2, 0, -3.35], 0, 0.4), P('Grass', [4.7, 0, -1.8], 1, 0.45), P('Mushroom', [-4.65, 0, 0.0], 0, 0.5), P('Clover', [-2.6, 0, -3.3], 0, 0.3),
    // (바닥에 흩어져 있던 흙더미·돌멩이는 의미 없어 치움 → 아래 '쓰임 있는 물건'으로 바닥을 채움)
    // 화덕 옆 연료: 석탄 자루 + 석탄 양동이
    P('Sack', [-4.55, 0, -1.45], 0.8, 0.6), P('Bucket_Metal', [-4.55, 0, -0.75], 0.4, 0.85), P('Coal_Bed', [-4.55, 0.3, -0.75], 0, [0.32, 1, 0.42]),
    // 모루 뒤 공구 상자
    P('Crate', [-0.7, 0, -2.4], 0.25, 0.48),
    // 빨랫줄에 매단 랜턴 (빛 없이 발광 재질만 — 조명 수가 바뀌면 셰이더 재컴파일)
    P('Lantern_Hanging', [0.25, 3.11, -2.2], 0, 0.42),
    // 앞쪽 양옆(낮게, 동선·손님 시선 밖): 노점 옆 자루 얹은 통·방패 + 왼쪽 고철 다발
    P('Barrel', [2.25, 0, 1.55], 0.3, [0.7, 0.68, 0.7]), P('Sack', [2.25, 0.62, 1.55], 0.9, 0.42), P('Shield', [2.8, 0.02, 1.7], -0.6, 0.62, -0.3),
    P('Sack', [-2.95, 0, 1.65], 2.0, 0.55), P('Crate_Metal', [-2.3, 0, 1.95], 0.4, 0.4), P('Chain', [-2.6, 0.01, 1.35], 0.6, 0.4),
    // 빨랫줄 (밧줄)
    P('Board', [-1.55, 3.7, -2.2], 0, [6.1, 0.018, 0.018]),
  ];
  A.add(bake(parts, { name: 'alleyProps', remap: { MI_Trim_Metal: alleyMetal() } }));
  // 모루 받침: 이끼 낀 초록 바위 → 망치질 자국 난 나무 그루터기
  const stump = buildStump(grad, 0.52, 0.27); stump.position.set(-1.5, 0, -0.7); stump.rotation.y = 0.5; A.add(stump);
  // 물건 밑 접지 그림자 (공중에 뜬 느낌 줄이기)
  for (const [r, x, z, o] of [[0.6, -1.5, -0.7, 0.5], [0.75, -3.7, -2.2, 0.45], [0.42, -3.75, 0.55, 0.4], [0.36, -4.55, -0.75, 0.4], [1.3, 3.0, -2.15, 0.3]]) A.add(contactBlob(r, x, z, o));
  // 상자 노점: 공방 계산대와 같은 방향(손님 쪽 = 오른쪽 안 → 그룹 회전 0.6), 자리는 고물 더미를 피해 조금 왼쪽 앞
  // (world.js QUEUE_ST가 이 자리 기준). 그룹 로컬은 예전 배치 기준(노점 중심 원점, 손님 쪽 +x, 길이 방향 z)
  const stall = new THREE.Group(); stall.position.set(1.5, 0, -0.1); stall.rotation.y = 0.6; A.add(stall);
  stall.add(bake([
    P('Crate', [0, 0, -0.55], 0.05, 0.68), P('Crate', [0, 0, 0.55], -0.04, 0.68),
    P('Board', [0, 0.62, 0], 0, [0.8, 0.05, 2.15]),
    P('Board', [0.1, 0.67, 0.88], 0, [0.025, 0.5, 0.025]),   // 팻말 기둥
  ], { name: 'stall' }));
  stall.add(bake([P('Rug_Woven', [0, 0.67, 0], PI / 2, [0.65, 1, 0.36])], { cast: false, name: 'stallCloth' }));
  const wt = waterDisk(0.27, 0.42); wt.position.set(-3.75, 0.42, 0.55); A.add(wt);
  // 노점 팻말 (게임 문구)
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshToonMaterial({ gradientMap: grad, map: canvasTex(160, 100, g => {
    g.fillStyle = '#c8a070'; g.fillRect(0, 0, 160, 100); g.strokeStyle = '#8a6a40'; g.lineWidth = 4; g.strokeRect(4, 4, 152, 92);
    g.fillStyle = '#3a2418'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('칼·편자', 80, 44); g.font = '18px sans-serif'; g.fillText('팝니다!', 80, 76);
  }) }));
  // 팻말: 노점 앞쪽 끝에 카메라를 보고 세움(손님 쪽 가장자리에 두면 계산대 뒤 손님을 가림)
  const sign = new THREE.Group(); sign.position.set(0.1, 1.05, 0.88); sign.rotation.set(-0.08, -0.45, 0); stall.add(sign);
  card.position.z = 0.012; sign.add(card);
  sign.add(bake([P('Board', [0, -0.23, 0], 0, [0.72, 0.47, 0.02])], { name: 'cardBack' }));
  // 빨래 (천 조각, 색만 다르게)
  const cloth = KIT.get('Banner_Cloth');
  ['#e8a0a0', '#a0c8e8', '#f0e0a0', '#c0e0b0'].forEach((c, i) => {
    const g = new THREE.Group(); g.position.set(-3.6 + i * 1.3, 3.7, -2.2); g.rotation.z = (i % 2 - 0.5) * 0.1;
    for (const { geo } of cloth) {
      const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: c, gradientMap: grad, side: THREE.DoubleSide }));
      m.scale.set(0.5, 0.26, 1); m.position.y = -0.55; m.castShadow = true; g.add(m);
    }
    A.add(g);
  });
  // 고물 더미 (고물 뒤지기 장소)
  const junk = bake([
    P('Barrel', [0.35, 0.3, -0.25], 0.4, 0.62, 0, PI / 2), P('Crate_Metal', [-0.45, 0, -0.35], 0.5, 0.5),
    P('Rubble', [0.1, 0, 0.35], 0.3, 0.9), P('Chain', [-0.2, 0.02, 0.2], 1.1, 0.5), P('Bucket_Metal', [-0.55, 0.18, 0.25], 0.6, 0.75, 1.3),
    P('Shield', [0.6, 0, 0.25], -0.4, 0.7, -0.5), P('Pickaxe', [-0.1, 0.48, -0.25], 0.7, 0.6, 1.2), P('Rope', [0.2, 0.0, 0.5], 0.3, 0.6),
    P('Brick1', [-0.7, 0, -0.05], 0.3, 1), P('Brick3', [0.75, 0, -0.1], 1.6, 1), P('Brick2', [0.4, 0, 0.6], 0.4, 1),
    P('Wagon', [1.0, 0, -0.75], -1.25, 0.42),
  ], { name: 'junk' });
  junk.position.set(3.0, 0, -2.15); A.add(junk); A.junk = junk;
  A.flames = [];
  noiseFlames(A, A.flames, -3.7, 0.98, -2.2, 0.17, 6, true);
  A.visible = false;
  return A;
}
