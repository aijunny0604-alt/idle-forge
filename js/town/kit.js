/* =========================================================
   마을 에셋 키트 — assets/town/town_kit.glb (CC0, assets/town/CREDITS.md)
   - Quaternius Medieval Village / Fantasy Props / Stylized Nature MegaKit + KayKit Medieval Hexagon
   - tools/town/build_town_kit.py(Blender) → gltf-transform meshopt
   - 정적 배치는 재질별로 합치고(bake), 반복 소품·나무·꽃은 InstancedMesh(inst)
   - 풀·잎·꽃 재질은 정점 셰이더에서 바람에 흔들린다(높이에 비례)
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seasonize } from '../mood.js';

const URL = 'assets/town/town_kit.glb';
export const KIT = new Map();   // name -> [{ geo, mat }]
export const MATS = new Map();  // material name -> three material
export const WIND = { time: { value: 0 }, strength: { value: 1 } };
let loading = null;

export function loadTownKit() {
  if (!loading) loading = new Promise((res, rej) => {
    const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
    l.load(URL, g => { index(g); res(true); }, undefined, rej);
  });
  return loading;
}

/* 툰 단계: 밝은 쪽을 넓게(한낮 야외), 그림자 쪽은 따뜻한 회색 */
export const GRAD = (() => {
  const d = new Uint8Array([105, 165, 220, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const FOLIAGE = /^(Leaves|Grass|Flowers|MI_Vine)/;
/** 바람: 모델 높이(로컬 y)에 비례해 흔들림. 인스턴스면 인스턴스 위치로 위상 차이 */
export function addWind(mat, amp = 0.08, freq = 1.6) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWindT = WIND.time; sh.uniforms.uWindS = WIND.strength;
    sh.vertexShader = 'uniform float uWindT; uniform float uWindS;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 wp0 = vec3(0.0);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix[3].xyz;
        #endif
        wp0 += (modelMatrix * vec4(transformed, 1.0)).xyz * 0.15;
        float h = max(transformed.y, 0.0);
        float ph = wp0.x * 0.35 + wp0.z * 0.27;
        float sway = sin(uWindT * ${freq.toFixed(2)} + ph) * 0.7 + sin(uWindT * ${(freq * 2.3).toFixed(2)} + ph * 1.7) * 0.3;
        transformed.x += sway * h * ${amp.toFixed(3)} * uWindS;
        transformed.z += cos(uWindT * ${(freq * 0.8).toFixed(2)} + ph) * h * ${(amp * 0.5).toFixed(3)} * uWindS;
      }`);
  };
  mat.customProgramCacheKey = () => 'wind' + amp + freq;
  return mat;
}

function convertMat(m) {
  const n = m.name || 'mat';
  if (n === 'MI_WindowGlass') return new THREE.MeshToonMaterial({ color: '#ffe6b0', emissive: '#ffcf80', emissiveIntensity: 0.35, gradientMap: GRAD });
  const foliage = FOLIAGE.test(n);
  const t = new THREE.MeshToonMaterial({
    color: m.color, map: m.map, gradientMap: GRAD,
    alphaTest: foliage ? 0.45 : (m.alphaTest || 0),
    side: foliage || m.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (t.map) { t.map.anisotropy = 4; t.map.colorSpace = THREE.SRGBColorSpace; }
  // 색감 살짝: 잎은 더 싱그럽게, 지붕은 따뜻하게
  if (/^Leaves/.test(n)) t.color.multiply(new THREE.Color('#e8ffd0'));
  if (n === 'MI_RoundTiles') t.color.multiply(new THREE.Color('#ffd8c8'));
  t.name = n;
  if (foliage) addWind(t, /^Leaves/.test(n) ? 0.025 : 0.09, /^Leaves/.test(n) ? 1.1 : 1.8);
  // 계절(js/mood.js): 잎·풀은 단풍/꽃빛/눈, 지붕·돌바닥 윗면은 겨울에 눈
  if (/^(Flowers|Leaves_Pine)/.test(n)) seasonize(t, 'roof'); else if (foliage) seasonize(t, 'leaf'); else if (/Tiles|Roof|Thatch|Shingle/i.test(n)) seasonize(t, 'roof');
  return t;
}

/* meshopt 양자화 속성 → Float32 (병합·행렬 적용용) */
function toFloat(src) {
  const g = new THREE.BufferGeometry();
  for (const [k, at] of Object.entries(src.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(k)) continue;
    const n = at.count, sz = at.itemSize, out = new Float32Array(n * sz);
    for (let i = 0; i < n; i++) {
      out[i * sz] = at.getX(i); if (sz > 1) out[i * sz + 1] = at.getY(i);
      if (sz > 2) out[i * sz + 2] = at.getZ(i); if (sz > 3) out[i * sz + 3] = at.getW(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, sz));
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1));
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  g.deleteAttribute('color');
  if (!g.index) { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return g;
}
function index(gltf) {
  gltf.scene.updateMatrixWorld(true);
  for (const node of gltf.scene.children) {
    const list = [];
    node.traverse(o => {
      if (!o.isMesh) return;
      const mn = o.material.name || 'mat';
      if (!MATS.has(mn)) MATS.set(mn, convertMat(o.material));
      list.push({ geo: toFloat(o.geometry).applyMatrix4(o.matrixWorld), mat: mn });
    });
    // 같은 재질 조각은 미리 합쳐 둔다
    const by = new Map();
    for (const p of list) { if (!by.has(p.mat)) by.set(p.mat, []); by.get(p.mat).push(p.geo); }
    KIT.set(node.name, [...by].map(([mat, gs]) => ({ mat, geo: gs.length > 1 ? mergeGeometries(gs) : gs[0] })));
  }
}

/* ---------- 배치 ---------- */
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
/** 부품 = { n, p:[x,y,z], r: ry | [rx,ry,rz], s: s | [sx,sy,sz] } */
export function partMatrix(pt, out = new THREE.Matrix4()) {
  const r = Array.isArray(pt.r) ? pt.r : [0, pt.r || 0, 0];
  _e.set(r[0], r[1], r[2], 'YXZ'); _q.setFromEuler(_e);
  const s = pt.s == null ? 1 : pt.s;
  return out.compose(_v.set(pt.p[0], pt.p[1], pt.p[2]), _q, Array.isArray(s) ? _s.set(s[0], s[1], s[2]) : _s.setScalar(s));
}
/** 부품 목록 → 재질별 합친 메쉬들(그룹). 큰 장면은 chunk 크기로 나눠 절두체 컬링이 먹게 한다 */
export function bake(parts, { cast = true, receive = true, chunk = 0, name = 'baked' } = {}) {
  const buckets = new Map();
  const M = new THREE.Matrix4();
  for (const pt of parts) {
    const src = KIT.get(pt.n);
    if (!src) { console.warn('[town] missing kit part', pt.n); continue; }
    partMatrix(pt, M);
    const ck = chunk ? `${Math.floor(pt.p[0] / chunk)},${Math.floor(pt.p[2] / chunk)}` : '0';
    for (const { geo, mat } of src) {
      const key = mat + '|' + ck;
      if (!buckets.has(key)) buckets.set(key, { mat, list: [] });
      buckets.get(key).list.push(geo.clone().applyMatrix4(M));
    }
  }
  const g = new THREE.Group(); g.name = name;
  for (const [, { mat, list }] of buckets) {
    const geo = mergeGeometries(list); list.forEach(x => x.dispose());
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, MATS.get(mat));
    mesh.castShadow = cast && !/WindowGlass/.test(mat); mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    g.add(mesh);
  }
  return g;
}
/** 같은 모델 여러 개 → 재질마다 InstancedMesh 하나 */
export function inst(name, mats, { cast = true, receive = true } = {}) {
  const src = KIT.get(name); const g = new THREE.Group();
  if (!src || !mats.length) return g;
  for (const { geo, mat } of src) {
    const im = new THREE.InstancedMesh(geo, MATS.get(mat), mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    im.castShadow = cast && !/^Grass|^Flowers/.test(mat); im.receiveShadow = receive;
    g.add(im);
  }
  return g;
}
export function kitSize(name) {
  const src = KIT.get(name); if (!src) return null;
  const b = new THREE.Box3();
  for (const { geo } of src) { geo.computeBoundingBox(); b.union(geo.boundingBox); }
  return b;
}
