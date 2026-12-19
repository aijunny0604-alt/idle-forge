/* Sketchfab 고정밀 무기 메쉬 (CC-BY, assets/equip/CREDITS.md) + 우리 금속 등급 재질
   assets/equip/sf/<bp>.glb : 손잡이 = 원점, 날 = +Y, 앞면 = +Z (tools: C:\ai\sketchfab\tool\bl_adapt.py)
   재질 슬롯: sf_metal(회색 베이크 → 금속 등급 색) · sf_trim(가드·폼멜 → orn≥3 금테) · sf_grip(원본 텍스처)
   노드: sf_rune(날 가운데 룬 띠, 강화하면 빛남) | sf_runeedge(원본 발광 테두리) · gem_socket · sf_tip
   로딩 전이나 실패하면 null → forgeart.js 절차 모델이 폴백. */
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../vendor/three/jsm/libs/meshopt_decoder.module.js';
import { mergeVertices } from '../../vendor/three/jsm/utils/BufferGeometryUtils.js';
import { paletteOf, gemSocket } from './forgeart.js';

export const SF_BPS = ['dagger', 'sword', 'great', 'axe', 'spear', 'shield'];
const GEM_R = { dagger: 0.012, sword: 0.016, great: 0.022, axe: 0.018, spear: 0.014, shield: 0.03 };
// bp → [날 폭 X, 날 두께 Z, 가드 폭 X]
const WIDEN = { sword: [1.6, 1.25, 1.15], dagger: [1.6, 1.25, 1.15] };
const SF = {};        // bp → { parts:[{geo, ol, slot, map, nmap}], socket:Vector3, tipY, box }
let settled = false;
export const sfSettled = () => settled;

const GET = ['getX', 'getY', 'getZ', 'getW'];
function toFloat(geo) {
  for (const [n, a] of Object.entries(geo.attributes)) {
    if (a.array instanceof Float32Array && !a.normalized && !a.isInterleavedBufferAttribute) continue;
    const s = a.itemSize, f = new Float32Array(a.count * s);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < s; k++) f[i * s + k] = a[GET[k]](i);
    geo.setAttribute(n, new THREE.BufferAttribute(f, s));
  }
  return geo;
}
function prep(bp, gltf) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  const parts = []; let socket = null, tipY = null;
  root.traverse(o => {
    if (o.name === 'gem_socket') socket = o.getWorldPosition(new THREE.Vector3());
    if (o.name === 'sf_tip') tipY = o.getWorldPosition(new THREE.Vector3()).y;
    if (!o.isMesh) return;
    const geo = toFloat(o.geometry.clone()); geo.applyMatrix4(o.matrixWorld);   // meshopt 양자화(정규화 int) → float 로 풀고 변환
    let node = o; while (node.parent && node.parent !== root) node = node.parent;
    const nm = (o.material.name || '').replace(/\.\d+$/, '');
    const slot = /rune/.test(node.name) || nm === 'sf_rune' ? (/runeedge/.test(node.name) ? 'runeedge' : 'rune') : nm.replace('sf_', '');
    // 원본은 실물 비율이라 화면에선 바늘처럼 가늘다 → 날(금속·룬)은 폭·두께를, 가드(trim)는 폭만 넓혀 만화 비율로
    const W = WIDEN[bp];
    if (W) { const [bx, bz, tx] = W; if (slot === 'metal' || slot === 'rune' || slot === 'runeedge') geo.scale(bx, 1, bz); else if (slot === 'trim') geo.scale(tx, 1, 1); }
    const og = new THREE.BufferGeometry(); og.setAttribute('position', geo.attributes.position.clone());
    if (geo.index) og.setIndex(geo.index.clone());
    const ol = mergeVertices(og, 1e-4); ol.computeVertexNormals();
    const map = o.material.map || null; if (map) map.colorSpace = THREE.SRGBColorSpace;
    parts.push({ geo, ol, slot, map, nmap: o.material.normalMap || null });
    geo.computeBoundingBox();
  });
  const box = new THREE.Box3(); for (const p of parts) if (p.slot !== 'rune' && p.slot !== 'runeedge') box.union(p.geo.boundingBox);
  SF[bp] = { parts, socket, tipY: tipY ?? box.max.y, box };
}
export const sfReady = (() => {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  return Promise.all(SF_BPS.map(bp => l.loadAsync(`assets/equip/sf/${bp}.glb`).then(g => prep(bp, g)).catch(e => console.warn('[equip] sf', bp, 'failed — forgeart fallback', e?.message || e))))
    .then(() => { settled = true; return Object.keys(SF).length > 0; });
})();
export const hasSf = bp => !!SF[bp];

/* 등급 재질(faMat)에 베이크 맵을 입힌 사본 — 셰이더 훅·유니폼(시간)은 공유 */
const mcache = new Map();
function withMap(base, map, nmap, tint) {
  const key = base.uuid + '|' + (map?.uuid || '') + '|' + (nmap?.uuid || '') + '|' + (tint || '');
  let m = mcache.get(key); if (m) return m;
  m = base.clone(); m.onBeforeCompile = base.onBeforeCompile;
  const ck = base.customProgramCacheKey?.() || ''; m.customProgramCacheKey = () => ck + '|sf' + (map ? 'm' : '') + (nmap ? 'n' : '');
  m.map = map; m.normalMap = nmap; if (nmap) m.normalScale.set(0.7, 0.7);
  if (tint) m.color.set(tint);
  mcache.set(key, m); return m;
}
const OLM = new Map();
function olMat(t) { const k = t.toFixed(4); if (!OLM.has(k)) { const m = new THREE.MeshBasicMaterial({ color: '#21160f', side: THREE.BackSide }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${k};`); }; m.customProgramCacheKey = () => 'sfOl' + k; OLM.set(k, m); } return OLM.get(k); }
const gripCache = new Map();
function gripMat(map, nmap, tint) {
  const k = (map?.uuid || '') + (nmap?.uuid || '') + tint; if (gripCache.has(k)) return gripCache.get(k);
  const GR = new THREE.DataTexture(new Uint8Array([70, 140, 200, 255]), 4, 1, THREE.RedFormat); GR.minFilter = GR.magFilter = THREE.NearestFilter; GR.needsUpdate = true;
  const m = new THREE.MeshToonMaterial({ color: tint, map, normalMap: nmap, gradientMap: GR }); if (nmap) m.normalScale.set(0.7, 0.7);
  gripCache.set(k, m); return m;
}

/** item → Group (손잡이 원점, +Y) | null */
export function buildSfArt(item) {
  const D = SF[item.bp]; if (!D) return null;
  const P = paletteOf(item), g = new THREE.Group(), shield = item.bp === 'shield';
  const leather = P.orn >= 4 ? (P.mt === 5 ? '#b89ac8' : '#e0a0a0') : '#ffffff';   // 높은 단계: 손잡이 가죽 물들이기
  for (const p of D.parts) {
    let mat;
    if (p.slot === 'metal') mat = withMap(P.metal, p.map, p.nmap);
    else if (p.slot === 'trim') mat = withMap(P.trim, p.map, p.nmap);
    else if (p.slot === 'rune') mat = P.dark;
    else if (p.slot === 'runeedge') mat = P.runeI > 0 ? P.dark : P.edge;
    else if (shield) mat = withMap(P.metal, p.map, p.nmap, new THREE.Color('#ffffff').lerp(new THREE.Color(P.mt === 0 ? '#9a9188' : P.c[1]), 0.45).getStyle());
    else mat = gripMat(p.map, p.nmap, leather);
    const mesh = new THREE.Mesh(p.geo, mat); mesh.castShadow = p.slot !== 'rune'; mesh.userData.slot = p.slot; g.add(mesh);   // slot: 대장간 달군 쇠·반제품이 쇠 부분만 고를 때 (js/equip/forgeitem.js)
    if (p.slot !== 'rune' && p.slot !== 'runeedge') { const ol = new THREE.Mesh(p.ol, olMat(shield ? 0.004 : 0.0032)); ol.userData.isOutline = true; ol.raycast = () => {}; mesh.add(ol); }
  }
  if (D.socket && P.gemC) {
    const r = GEM_R[item.bp] || 0.015, s = D.socket;
    gemSocket(g, P, { r, pos: [s.x, s.y, s.z + r * 0.2] });
    if (!shield) gemSocket(g, P, { r, pos: [s.x, s.y, -s.z - r * 0.2], rot: [0, Math.PI, 0] });
  }
  const b = D.box, sz = b.getSize(new THREE.Vector3());
  g.userData = { len: sz.y, tipY: D.tipY, size: sz, sf: item.bp };
  return g;
}
