/* 스킨 방어구: Sketchfab(CC-BY) 갑옷·장갑 + 린의 다리 메쉬로 만든 장화를 VRM 뼈(J_Bip_*)에 그대로 스키닝.
 * 파일: assets/equip/armor/*.glb (C:\ai\sketchfab\tool\bl_fit.py · bl_boots.py 로 rine.vrm 휴지 자세에 맞춤)
 * 등급: 금속 티어 → lo / mid / hi, 장식 등급(orn ≥ 3) → *_orn (금 테두리·룬). 린 체형 전용 — 다른 체형이면 null(절차 방어구로 대체). */
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/jsm/loaders/GLTFLoader.js';
import { paletteOf, faMat } from './forgeart.js';

const BASE = 'assets/equip/armor/', VER = 7;   // 파일 갱신 시 올림(캐시 무효화)
const FILES = ['lo_chest', 'lo_chest_orn', 'lo_gloves', 'mid_chest', 'mid_chest_orn', 'hi_chest', 'hi_chest_orn', 'lo_boots', 'mid_boots', 'hi_boots', 'mid_gloves', 'hi_gloves'];
const SA = {};
const loader = new GLTFLoader();
export const armorReady = Promise.all(FILES.map(f => loader.loadAsync(BASE + f + '.glb?v=' + VER).then(g => {
  const ms = []; g.scene.traverse(o => { if (o.isSkinnedMesh) ms.push(o); }); if (ms.length) SA[f] = ms;   // 재질별 프리미티브 = 여러 SkinnedMesh
}).catch(e => console.warn('[skinarmor]', f, e)))).then(() => Object.keys(SA).length);

const GRAD = (() => { const d = new Uint8Array([80, 150, 215, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const OUTLINE = (() => {
  const m = new THREE.MeshBasicMaterial({ color: '#2b1d16', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normalize(normal) * 0.005;'); };
  m.customProgramCacheKey = () => 'skinArmorOl'; return m;
})();

const tierOf = item => { const P = paletteOf(item); return { P, t: P.mt >= 4 ? 'hi' : P.mt >= 2 ? 'mid' : 'lo', orn: P.orn >= 3 }; };
function fileFor(k, item) {
  const { t, orn } = tierOf(item);
  if (k === 'chest') return SA[t + '_chest' + (orn && SA[t + '_chest_orn'] ? '_orn' : '')] ? t + '_chest' + (orn && SA[t + '_chest_orn'] ? '_orn' : '') : null;
  if (k === 'hands') return t + '_gloves';
  if (k === 'feet') return t + '_boots';
  return null;
}
/* MToon 느낌: 툰 단계 + 림 라이트(프레넬) */
function rimToon(o) {
  const m = new THREE.MeshToonMaterial(o);
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * fr * 0.55; }`);
  };
  m.customProgramCacheKey = () => 'saRim'; return m;
}
/* 재질: 텍스처 있는 원본은 툰+맵, 장화(boot_*)·장식(orn_*)은 아이템 팔레트 금속 */
function matFor(m, P) {
  const n = m.name || '';
  if (n === 'boot_steel') {   // 툰 강철: 아이템 금속색을 어둡게(흰색 날림 방지) + 림·띠 하이라이트
    const v = 0.36 + 0.03 * P.mt;   // 중립 은색(티어가 높을수록 약간 밝게) + 툰 하이라이트 띠
    return faMat({ color: '#' + new THREE.Color(v, v * 1.01, v * 1.04).getHexString(), rim: '#5a5e66', band: '#8e949c', irid: P.mt >= 5 ? 0.25 : 0, shim: P.g >= 4 ? 0.4 : 0 });
  }
  if (n === 'boot_gold' || n === 'orn_trim') return faMat({ color: '#e0a83e', rim: '#fff1b0', band: '#fffbe0', shim: P.g >= 4 ? 0.6 : 0 });
  if (n === 'orn_rune') return faMat({ color: '#f2c14e', rim: '#fff1b0', band: '#fffbe0', emi: P.runeCol || '#ffd27a', emiI: 0.6, pulse: 0.4 });
  if (n === 'boot_rune') return faMat({ color: '#203040', emi: P.runeCol || '#7fe8ff', emiI: 1.4, pulse: 0.5 });
  if (n === 'boot_leather' || n === 'boot_strap') return faMat({ color: '#' + m.color.getHexString(), leather: true, ns: 1.0 });
  return rimToon({ map: m.map || null, color: m.map ? '#ffffff' : m.color, gradientMap: GRAD, side: THREE.DoubleSide, alphaTest: m.alphaTest || (m.transparent ? 0.4 : 0), emissive: m.emissive, emissiveMap: m.emissiveMap || null });
}

/* UV 없는 메쉬(장화)에 상자 투영 UV — 법선맵 계산이 NaN 이 되지 않게 */
function boxUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2), S = 6;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * S; uv[i * 2 + 1] = v * S;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/* 린 체형 확인 + 몸 메쉬 */
function bodyOf(person) {
  if (person._saBody !== undefined) return person._saBody;
  let body = null;
  person.root.traverse(o => { if (!body && o.isSkinnedMesh && /^Body/i.test(o.name) && o.skeleton.bones.some(b => b.name === 'J_Bip_C_Hips')) body = o; });
  if (body) {   // 휴지 자세 엉덩이·발 높이가 맞춘 체형과 같아야 함
    const inv = n => { const i = body.skeleton.bones.findIndex(b => b.name === n); return i < 0 ? null : -body.skeleton.boneInverses[i].elements[13]; };
    const hy = inv('J_Bip_C_Hips'), fy = inv('J_Bip_R_Foot');
    if (hy == null || fy == null || Math.abs(hy - HIPS_Y) > 0.04 || Math.abs(fy - FOOT_Y) > 0.03) body = null;
  }
  return (person._saBody = body);
}
const HIPS_Y = 0.904, FOOT_Y = 0.113;   // rine.vrm 휴지 자세 (bl_fit 기준)

/* 신발: 몸 메쉬 중 인덱스가 가리키는 정점이 모두 바닥 근처인 조각 */
function shoeMeshes(person) {
  if (person._saShoes) return person._saShoes;
  const out = [];
  person.root.traverse(o => {
    if (!o.isSkinnedMesh || !/^Body/i.test(o.name)) return;
    const p = o.geometry.attributes.position, idx = o.geometry.index; if (!idx) return;
    let my = -1e9; const a = idx.array;
    for (let i = 0; i < a.length; i++) { const y = p.getY(a[i]); if (y > my) my = y; if (my > 0.3) break; }
    if (my < 0.3) out.push(o);
  });
  return (person._saShoes = out);
}

/** 슬롯 k(chest|hands|feet)에 스킨 방어구를 입힌다. 성공하면 { parts, hidden } */
export function wearSkinned(person, k, item) {
  const body = person?.root && bodyOf(person); if (!body) return null;
  const f = fileFor(k, item), srcs = f && SA[f]; if (!srcs) return null;
  const { P } = tierOf(item);
  const bones = [], invs = [];
  const skels = []; person.root.traverse(o => { if (o.isSkinnedMesh) skels.push(o.skeleton); });
  const src0 = srcs[0];
  for (const b of src0.skeleton.bones) {
    let bone = null, inv = null;
    for (const s of skels) { const i = s.bones.findIndex(x => x.name === b.name); if (i >= 0) { bone = s.bones[i]; inv = s.boneInverses[i]; break; } }
    if (!bone) return null;
    bones.push(bone); invs.push(inv.clone());
  }
  const skel = new THREE.Skeleton(bones, invs);
  const parts = [];
  for (const src of srcs) {   // 같은 GLB의 프리미티브는 뼈 목록이 같음
    if (!src.geometry.attributes.uv) boxUV(src.geometry);   // 장화: 금속 텍스처·법선맵용 UV
    const sm = new THREE.SkinnedMesh(src.geometry, matFor(src.material, P)); sm.castShadow = true;
    const ol = new THREE.SkinnedMesh(src.geometry, OUTLINE); ol.userData.isOutline = true; ol.castShadow = false;
    for (const m of [sm, ol]) {
      m.frustumCulled = false; m.raycast = () => {}; m.userData.eqAcc = true;
      body.parent.add(m); m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
      m.bind(skel, body.bindMatrix); parts.push(m);
    }
  }
  // 가려지는 기본 옷: 갑옷 → 의상(outfit_*), 장화 → 신발
  const hidden = [];
  const hide = o => { if (o.visible) { o.visible = false; hidden.push(o); } };
  if (k === 'chest' && !f.startsWith('lo_')) person.root.traverse(o => { if (o.isMesh && /^outfit_/i.test(o.name)) hide(o); });
  if (k === 'feet') for (const o of shoeMeshes(person)) hide(o);
  return { parts, hidden };
}
