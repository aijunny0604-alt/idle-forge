/* =========================================================
   장비 → 3D (공용: 대장간 · 마을 · 던전)
   - buildItemMesh(item)        : 아이템 → 메쉬 (CC0 키트 + 금속 색 + 보석 소켓 + 등급 오라)
   - attachEquip(person, slot, item) / detachEquip(person, slot)
   - equipPerson(person, {mode}) : 저장된 장비·망치·의상을 한 번에
   - itemFxColors(item)         : 휘두르기 궤적·타격 색
   규약: 아이템 공간 = 손잡이(쥐는 곳) 원점, 날/머리 +Y. 손 부착점(P.arms[i].hand)은 팔 방향 -Y, 앞 +Z → holder.rotation.x = π/2
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../vendor/three/jsm/libs/meshopt_decoder.module.js';
import { mergeVertices } from '../../vendor/three/jsm/utils/BufferGeometryUtils.js';
import { MT, GM, GRADES, BP } from '../data.js';
import { S, equipOf } from '../game.js';
import { buildItem } from '../models.js';
import { SPR } from '../toon.js';
import { HAM, HAT } from './data.js';
import { setOutfit } from './outfit.js';
import { fullSet } from './sets.js';
import { buildWeaponArt, buildHammerArt, paletteOf, ART_BPS } from './forgeart.js';
import { buildSfArt, sfReady, sfSettled, SF_BPS } from './sfart.js';
import { buildArmorArt, fitArmor, helmOrnaments, ARMOR_BPS } from './armorart.js';
import { wearSkinned, armorReady } from './skinarmor.js';

/* ---------- 키트 로딩 ---------- */
const KIT = { parts: {}, ready: false };
const kitReady = new Promise(res => {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  l.load('assets/equip/equip_kit.glb', g => {
    for (const c of g.scene.children) KIT.parts[c.name] = c;
    KIT.ready = true; res(true);
  }, undefined, e => { console.warn('[equip] kit failed — procedural fallback', e); res(false); });
});
export const equipReady = Promise.all([kitReady, sfReady, armorReady]).then(([k]) => k);   // 키트 + Sketchfab 메쉬
export const kitPart = name => KIT.parts[name] || null;

/* ---------- 재질 ---------- */
const GRAD = (() => { const d = new Uint8Array([90, 160, 220, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const matCache = new Map();
/** 툰 + (선택) 테두리 광택(sheen: 프레넬 림) */
function toonMat(key, { color = '#ffffff', map = null, emissive = null, ei = 0, sheen = null } = {}) {
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, map, gradientMap: GRAD });
  if (emissive) { m.emissive.set(emissive); m.emissiveIntensity = ei; }
  if (sheen) {
    const sc = new THREE.Color(sheen);
    m.onBeforeCompile = sh => {
      sh.uniforms.uSheen = { value: sc };
      sh.fragmentShader = 'uniform vec3 uSheen;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n float fr = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.5);\n totalEmissiveRadiance += uSheen * fr * 0.9;');
    };
    m.customProgramCacheKey = () => 'eqSheen';
  }
  matCache.set(key, m); return m;
}
const OUTLINE = new Map();
function outlineMat(t) {
  const k = t.toFixed(4); if (OUTLINE.has(k)) return OUTLINE.get(k);
  const m = new THREE.MeshBasicMaterial({ color: '#2b1d16', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${t.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'eqOl' + k;
  OUTLINE.set(k, m); return m;
}

/* ---------- 키트 부품 분해: 삼각형마다 역할(metal / gem / other) ---------- */
const hsl = { h: 0, s: 0, l: 0 }, _c = new THREE.Color();
function texSampler(tex) {
  const img = tex?.image; if (!img) return null;
  if (tex.userData._px) return tex.userData._px;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, w = cv.width, h = cv.height;
  const f = (u, v) => { const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w))), y = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h))); const i = (y * w + x) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; };
  return (tex.userData._px = f);
}
function roleOf(mat, uv) {
  const n = (mat.name || '').toLowerCase();
  if (!mat.map) {
    if (/steel|gold|silver|metal|iron/.test(n)) return 'metal';
    if (/red|lilac|gem|crystal/.test(n)) return 'gem';
    return 'other';
  }
  const smp = texSampler(mat.map); if (!smp || !uv) return 'other';
  const [r, g, b] = smp(uv[0], uv[1]);
  _c.setRGB(r, g, b).getHSL(hsl);
  if (hsl.s > 0.45 && hsl.h > 0.5 && hsl.h < 0.7 && hsl.l > 0.3) return 'gem';     // 파란 장식
  if (hsl.s < 0.2 && hsl.l > 0.3) return 'metal';                                  // 회색 쇠
  return 'other';
}
const splitCache = new Map();
/** 부품 → [{ geo, role, map }] (원점=부품 원점, 부품 노드 변환 반영) */
function splitPart(name) {
  if (splitCache.has(name)) return splitCache.get(name);
  const part = KIT.parts[name]; if (!part) return null;
  part.updateMatrixWorld(true);
  const inv = part.matrixWorld.clone().invert();
  const buckets = {};
  part.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = mats[gr.materialIndex] || mats[0];
      for (let t = gr.start; t < gr.start + gr.count; t += 3) {
        let cu = null;
        if (uv) { cu = [0, 0]; for (let k = 0; k < 3; k++) { cu[0] += uv.getX(t + k) / 3; cu[1] += uv.getY(t + k) / 3; } }
        const role = roleOf(mat, cu), key = role + '|' + (role === 'other' ? (mat.map ? mat.map.uuid : mat.color.getHexString()) : '');
        const B = buckets[key] ||= { role, map: role === 'other' ? mat.map : null, color: role === 'other' && !mat.map ? '#' + mat.color.getHexString() : null, p: [], n: [], u: [] };
        for (let k = 0; k < 3; k++) {
          B.p.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
          if (nor) B.n.push(nor.getX(t + k), nor.getY(t + k), nor.getZ(t + k));
          if (uv) B.u.push(uv.getX(t + k), uv.getY(t + k));
        }
      }
    }
  });
  const out = Object.values(buckets).map(B => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    if (B.n.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); else g.computeVertexNormals();
    if (B.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
    g.computeBoundingBox();
    if (B.map) B.map.colorSpace = THREE.SRGBColorSpace;
    // 외곽선용: 위치만 남겨 정점 합치기 → 부드러운 법선 (평면 법선이면 껍질이 조각나 보임)
    const og = new THREE.BufferGeometry(); og.setAttribute('position', g.attributes.position.clone());
    const ol = mergeVertices(og, 1e-4); ol.computeVertexNormals();
    return { geo: g, ol, role: B.role, map: B.map, color: B.color };
  });
  const box = new THREE.Box3(); for (const o of out) box.union(o.geo.boundingBox);
  const r = { parts: out, box };
  splitCache.set(name, r); return r;
}

/* ---------- 아이템 → 키트 모델 + 쥐는 법 ----------
   len: 전체 길이(m)  grip: 쥐는 지점 (부품 원래 좌표의 y) */
const MODEL = {
  dagger: { m: 'w_dagger', len: 0.5, grip: -0.13 },
  sword: { m: 'w_sword', len: 0.95, grip: -0.18 },
  rapier: { m: 'w_rapier', len: 1.0, grip: -0.16 },
  great: { m: 'w_great', len: 1.4, grip: -0.24 },
  axe: { m: 'w_axe', len: 0.85, grip: -0.2 },
  spear: { m: 'w_spear', len: 1.75, grip: 0.1 },
  shield: { m: 's_heater', len: 0.62, grip: -0.1, shield: true },
  helm: { m: 'hat_knight', wear: 'head' },
  armor: { m: 'a_plate', wear: 'body' },
  crown: { m: 'c_crown', wear: 'head', crown: true },
};
const HAMMER_FIT = { h_claw: { len: 0.42, grip: -0.12 }, h_mallet: { len: 0.45, grip: -0.12 }, h_small: { len: 0.55, grip: -0.6 }, h_sledge: { len: 0.6, grip: -0.05 },
  h_double: { len: 0.62, grip: -0.6 }, h_double_gold: { len: 0.6, grip: -0.4 }, h_club: { len: 0.55, grip: -0.2 }, h_star: { len: 0.6, grip: -0.25 } };
export function slotOf(item) {
  if (!item) return null;
  if (item.ham) return 'mainHand';
  const m = MODEL[item.bp]; if (!m) return 'mainHand';
  return m.shield ? 'offHand' : m.wear === 'head' ? 'head' : m.wear === 'body' ? 'body' : 'mainHand';
}
function colorsOf(item) {
  if (item.ham) { const h = HAM[item.ham] || HAM.rusty; return { c: h.c, glow: h.glow, sheen: h.sheen }; }
  const m = MT[item.metal] || MT.iron;
  return { c: m.c, glow: m.glow, sheen: item.metal === 'silver' ? '#ffffff' : item.metal === 'star' ? '#bcd4ff' : item.metal === 'abyss' ? '#d8a8ff' : null };
}

/* ---------- 이펙트 색 ---------- */
const ELEM = { ruby: 'fire', sapphire: 'frost', emerald: 'poison', amethyst: 'shock', dragon: 'fire' };
export function itemFxColors(item) {
  if (!item) return { trail: '#ffe8c0', core: '#ffffff', spark: '#ffb347', glow: null, gem: null, grade: '#cfc7ba', elem: null, intensity: 0 };
  const { c, glow } = colorsOf(item);
  const gem = item.gem && item.gem !== 'none' ? GM[item.gem]?.c?.[1] : null;
  const grade = GRADES[item.g || 0]?.color || '#cfc7ba';
  const g = item.g || 0, en = item.en || 0;
  return { trail: gem || glow || (g >= 2 ? grade : c[0]), core: c[0], spark: gem || glow || '#ffb347', glow: glow || gem || (g >= 3 ? grade : null), gem, grade,
    elem: item.gem ? ELEM[item.gem] || null : (item.metal === 'silver' ? 'holy' : null), intensity: Math.min(1, g * 0.16 + en * 0.03 + (glow ? 0.2 : 0)) };
}

/* ---------- 메쉬 만들기 ---------- */
const protoCache = new Map();
function kitMesh(modelName, item, fit) {
  const sp = splitPart(modelName); if (!sp) return null;
  const { c, glow, sheen } = colorsOf(item);
  const gemC = item.gem && item.gem !== 'none' ? GM[item.gem]?.c : null;
  const g = item.g || 0;
  const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner);
  const PAL = paletteOf(item.ham ? { metal: 'iron', g: 0 } : item, item.ham ? c : null);
  const box = sp.box, H = box.max.y - box.min.y;
  const sc = fit.len ? fit.len / H : 1;
  inner.scale.setScalar(sc); inner.position.y = -(fit.grip ?? 0) * sc;
  for (const p of sp.parts) {
    let mat;
    if (p.role === 'metal') mat = PAL.metal;
    else if (p.role === 'gem') mat = gemC ? toonMat('gem|' + item.gem, { color: gemC[1], emissive: gemC[1], ei: 0.6 }) : toonMat(`acc|${c[0]}|${g}`, { color: g >= 2 ? GRADES[g].color : c[0], emissive: g >= 3 ? GRADES[g].color : null, ei: 0.3 });
    else mat = toonMat('o|' + (p.map ? p.map.uuid : p.color), { color: p.map ? '#ffffff' : p.color, map: p.map });
    const mesh = new THREE.Mesh(p.geo, mat); mesh.castShadow = true; inner.add(mesh);
    const ol = new THREE.Mesh(p.ol, outlineMat(0.006 / sc)); ol.userData.isOutline = true; ol.raycast = () => {}; inner.add(ol);
  }
  const top = (box.max.y - (fit.grip ?? 0)) * sc;
  root.userData = { len: H * sc, tipY: top, size: new THREE.Vector3((box.max.x - box.min.x) * sc, H * sc, (box.max.z - box.min.z) * sc), kit: modelName };
  // 보석 소켓: 키트 모델에 파란 장식이 없으면 손잡이 위에 박는다
  if (gemC && !sp.parts.some(p => p.role === 'gem')) {
    const gm = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), toonMat('gem|' + item.gem, { color: gemC[1], emissive: gemC[1], ei: 0.6 }));
    gm.scale.set(1, 1.3, 0.7); gm.position.set(0, Math.min(top * 0.25, 0.12), 0.03); root.add(gm);
  }
  return root;
}
/** 아이템 → 메쉬. item: 인벤토리 아이템 | { ham } | { bp, metal, gem, g } */
export function buildItemMesh(item, { aura = true } = {}) {
  if (!item) return null;
  const key = item.ham ? 'ham|' + item.ham : `${item.bp}|${item.metal}|${item.gem || 'none'}|${item.g || 0}`;
  let proto = protoCache.get(key);
  if (!proto) {
    // 1순위: Sketchfab 고정밀 메쉬 + 등급 재질 (js/equip/sfart.js), 2순위: 오리지널 절차 아트 (forgeart.js)
    if (item.ham) proto = buildHammerArt(HAM[item.ham] || HAM.rusty);
    else proto = buildSfArt(item) || (ARMOR_BPS.includes(item.bp) ? buildArmorArt(item) : null) || (ART_BPS.includes(item.bp) ? buildWeaponArt(item) : null);
    if (!proto && KIT.ready) {
      if (item.ham) { const h = HAM[item.ham] || HAM.rusty; proto = kitMesh(h.model, item, HAMMER_FIT[h.model] || { len: 0.5, grip: 0 }); }
      else if (MODEL[item.bp] && !MODEL[item.bp].wear) proto = kitMesh(MODEL[item.bp].m, item, MODEL[item.bp]);
      else if (MODEL[item.bp]?.wear) { proto = kitMesh(MODEL[item.bp].m, item, {}); if (proto && item.bp === 'helm') helmOrnaments(proto, item); }
    }
    if (!proto) { // 절차 모델 폴백 (말편자 등)
      proto = buildItem(item.ham ? { bp: 'dagger', metal: 'iron', gem: 'none', g: 0 } : { bp: item.bp, metal: item.metal, gem: item.gem || 'none', g: item.g || 0 });
      const sz = proto.userData.size || new THREE.Vector3(0.3, 1, 0.1); const len = 0.6, k = len / Math.max(sz.y, 0.01);
      const wrap = new THREE.Group(); proto.scale.setScalar(k); wrap.add(proto);
      wrap.userData = { len, tipY: len * 0.9, size: sz.clone().multiplyScalar(k) }; proto = wrap;
    }
    const sfOk = item.ham || proto.userData.sf || sfSettled() || !SF_BPS.includes(item.bp);   // sf 로딩 전 폴백은 캐시하지 않음
    if (sfOk && (KIT.ready || item.ham || ART_BPS.includes(item.bp) || proto.userData.sf || proto.userData.armor)) protoCache.set(key, proto);   // 키트 로딩 전 폴백은 캐시하지 않음
  }
  const m = proto.clone(true);
  m.userData = { ...proto.userData, item, kind: slotOf(item) };
  const tip = new THREE.Object3D(); tip.position.y = proto.userData.tipY; tip.name = 'equipTip'; m.add(tip); m.userData.tip = tip;
  if (aura) addAura(m, item);
  return m;
}

/* ---------- 오라 (등급·보석·발광 금속) ---------- */
const FXREG = new Map();     // scene → (pos, color, n, r) => void  (world.js / dungeon 가 등록)
export function setEquipFx(scene, fn) { if (fn) FXREG.set(scene, fn); else FXREG.delete(scene); }
const _wp = new THREE.Vector3();
function addAura(m, item) {
  const fx = itemFxColors(item), g = item.g || 0;
  const col = fx.glow || (g >= 2 ? fx.grade : null); if (!col || !SPR.soft) return;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPR.soft, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 + g * 0.06 }));
  const tipY = m.userData.tipY;
  sp.position.y = tipY * 0.75; sp.scale.setScalar(0.25 + g * 0.05 + (fx.gem ? 0.08 : 0)); sp.userData.isAura = true; sp.raycast = () => {};
  const rate = (g >= 2 ? (g - 1) * 1.2 : 0) + (fx.gem ? 1.5 : 0) + (fx.glow ? 1 : 0);
  let acc = 0, last = performance.now();
  sp.onBeforeRender = (r, scene) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    sp.material.opacity = (0.3 + g * 0.06) * (0.85 + Math.sin(now / 300) * 0.15);
    const f = FXREG.get(scene); if (!f || !rate) return;
    acc += dt * rate; if (acc < 1) return; acc -= Math.floor(acc);
    sp.getWorldPosition(_wp); f(_wp, Math.random() < 0.5 && fx.gem ? fx.gem : col, 1, 0.12 + tipY * 0.25);
  };
  m.add(sp);
}

/* ---------- 몸의 부착점 ---------- */
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const live = o => !!o && !!o.parent;
function findBoneByNames(root, names) {
  let hit = null;
  for (const n of names) { root.traverse(o => { if (!hit && o.name === n) hit = o; }); if (hit) return hit; }
  root.traverse(o => { if (!hit && (o.isBone || o.type === 'Object3D') && names.some(n => o.name.toLowerCase() === n.toLowerCase())) hit = o; });
  return hit;
}
/** 'rightHand' | 'leftHand' | 'head' | 'chest' → Object3D */
export function findBone(person, which) {
  const P = person.P || {};
  if (which === 'rightHand' && live(P.arms?.[0]?.hand)) return P.arms[0].hand;
  if (which === 'leftHand' && live(P.arms?.[1]?.hand)) return P.arms[1].hand;
  if (which === 'head' && live(P.head) && !person.rig) return P.head;
  if (which === 'chest' && live(P.hips) && !person.rig) return P.hips;
  const hu = person.vrm?.humanoid;
  if (hu) { const n = which === 'chest' ? (hu.getNormalizedBoneNode('upperChest') || hu.getNormalizedBoneNode('chest')) : hu.getNormalizedBoneNode(which); if (n) return n; }
  const names = { rightHand: ['hand_R', 'hand_r', 'handslot.r', 'RightHand', 'mixamorigRightHand'], leftHand: ['hand_L', 'hand_l', 'handslot.l', 'LeftHand', 'mixamorigLeftHand'],
    head: ['head', 'Head', 'N_head', 'mixamorigHead'], chest: ['chest', 'N_upperChest', 'N_chest', 'spine_03', 'Chest', 'spine.003', 'mixamorigSpine2'] }[which];
  return findBoneByNames(person.root, names);
}
/** 뼈 밑에 "몸 기준 좌표(+Y 위, +Z 앞)" 그룹을 만든다 (현재 자세 기준) */
function bodyFrame(person, bone) {
  const g = new THREE.Group(); g.name = 'equipFrame';
  person.root.updateMatrixWorld(true);
  bone.getWorldQuaternion(_q); person.root.getWorldQuaternion(_q2);
  g.quaternion.copy(_q.invert().multiply(_q2));
  bone.getWorldScale(_s); person.root.getWorldScale(_v); g.scale.set(_v.x / _s.x, _v.y / _s.y, _v.z / _s.z);
  bone.add(g); return g;
}
/** 키 (머리 위치 계산용) */
function heightOf(person) {
  if (person._eqH) return person._eqH;
  const b = new THREE.Box3().setFromObject(person.root); person.root.getWorldScale(_s);
  return (person._eqH = Math.max(0.8, (b.max.y - b.min.y) / (_s.y || 1)));
}
/** 머리뼈 기준 두개골 윗면·폭 (절차 모델은 고정값) */
function headInfo(person) {
  if (!person.rig) return { top: 0.255, w: 0.27, cz: 0, cy: 0.11 };
  const H = heightOf(person);
  // 애니 체형: 머리 높이 ≈ 키의 1/6.5, 머리뼈는 턱 근처
  return { top: H * 0.145, w: H * 0.175, cz: -H * 0.004, cy: H * 0.065 };   // 머리카락 부피 포함
}

/* ---------- 장착 ---------- */
const SLOT_ALIAS = { shield: 'offHand', hand: 'mainHand', hat: 'head' };
function slots(person) { return person._equip ||= {}; }
export function detachEquip(person, slot) {
  slot = SLOT_ALIAS[slot] || slot;
  cleanSlot(person, slot);
}
/**
 * item → person 의 slot 에 붙이기. 반환 { slot, holder, mesh, tip, len, fx }
 * opts: { sheathed } (back 슬롯 강제), { scale }
 */
export function attachEquip(person, slot, item, opts = {}) {
  slot = SLOT_ALIAS[slot] || slot;
  detachEquip(person, slot);
  if (!item || !person) return null;
  const mesh = buildItemMesh(item, opts); if (!mesh) return null;
  const holder = new THREE.Group(); holder.name = 'equip_' + slot; holder.add(mesh);
  const bp = item.ham ? 'hammer' : item.bp;
  const H = person.rig ? heightOf(person) : 1.6;
  if (slot === 'mainHand' || slot === 'offHand') {
    const hand = findBone(person, slot === 'mainHand' ? 'rightHand' : 'leftHand'); if (!hand) return null;
    if (MODEL[bp]?.shield) {      // 방패: 팔뚝 바깥, 앞면이 바깥(옆)을 향하게
      holder.rotation.set(0, slot === 'offHand' ? Math.PI / 2 : -Math.PI / 2, 0); holder.position.set(slot === 'offHand' ? 0.05 : -0.05, 0.06, 0.02);
    } else if (person.rig && item.ham) {   // 망치 전용(무기 손잡이는 전투 모션 확인 후 같은 방식으로)
      // 리그 손 부착점에서 측정한 축(Hammer_Strike 타격 프레임 t≈0.3 기준): 자루(아이템 +Y)가 앞으로 살짝 아래,
      // 타격면(아이템 +X)이 아래 → 내려칠 때 머리가 호를 앞장서고 모루를 친다. 평소(idle)엔 머리가 앞-아래로 편히 늘어짐.
      const up = new THREE.Vector3(-0.39, -0.914, 0.089).normalize(), face = new THREE.Vector3(0.487, -0.29, -0.826);
      face.addScaledVector(up, -face.dot(up)).normalize();
      holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, up, new THREE.Vector3().crossVectors(face, up)));
      holder.position.set(0, -0.01, 0.01);
      const k = 0.65; mesh.scale.multiplyScalar(k); mesh.position.y += 0.045 * k;   // 손잡이 아래 1/3(가죽 감개)을 쥔다
    } else {
      holder.rotation.x = Math.PI / 2;           // 아이템 +Y → 손 앞쪽
      holder.position.set(0, -0.01, 0.01);
    }
    hand.add(holder);
  } else if (slot === 'head') {
    const bone = findBone(person, 'head'); if (!bone) return null;
    const fr = person.rig ? bodyFrame(person, bone) : bone;
    const hi = headInfo(person), sz = mesh.userData.size || new THREE.Vector3(0.3, 0.3, 0.3);
    const k = hi.w * (bp === 'crown' ? 0.75 : person.rig ? 1.6 : 1.25) / Math.max(sz.x, sz.z, 0.01);   // 애니 머리카락은 부피가 커서 투구를 더 크게
    mesh.scale.multiplyScalar(k);
    // 키트 모자는 원래 캐릭터 머리 위에 놓인 좌표 → 아래 테두리를 머리 위쪽에 맞춘다
    mesh.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(mesh); mesh.position.y -= b.min.y; mesh.position.x -= (b.min.x + b.max.x) / 2; mesh.position.z -= (b.min.z + b.max.z) / 2;
    holder.position.set(0, bp === 'crown' ? hi.top - 0.01 : hi.top - hi.w * (person.rig ? 0.75 : 0.42), hi.cz);
    fr.add(holder); if (fr !== bone) holder.userData.frame = fr;
  } else if (slot === 'body') {
    const bone = findBone(person, 'chest'); if (!bone) return null;
    const fr = person.rig ? bodyFrame(person, bone) : bone;
    const sz = mesh.userData.size || new THREE.Vector3(1, 1, 1);
    const w = (person.rig ? H * 0.19 : 0.34);
    mesh.scale.multiplyScalar(w / Math.max(sz.x, 0.01));
    mesh.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(mesh); mesh.position.sub(b.getCenter(_v));
    holder.position.set(0, person.rig ? -H * 0.02 : 0.4, person.rig ? H * 0.005 : 0.02);
    fr.add(holder); if (fr !== bone) holder.userData.frame = fr;
  } else if (slot === 'back') {
    const bone = findBone(person, 'chest'); if (!bone) return null;
    const fr = person.rig ? bodyFrame(person, bone) : bone;
    const len = mesh.userData.len || 0.8, isShield = MODEL[bp]?.shield;
    if (isShield) { holder.rotation.set(0, Math.PI, 0); holder.position.set(0, person.rig ? -H * 0.02 : 0.36, person.rig ? -H * 0.075 : -0.17); }
    else {
      // 등에 비스듬히: 손잡이가 오른쪽 어깨 위로
      holder.rotation.set(0, 0, Math.PI - 0.55); holder.position.set(-0.1, (person.rig ? H * 0.06 : 0.62) + Math.min(len, 1.2) * 0.1, person.rig ? -H * 0.085 : -0.19);
      mesh.position.y = -len * 0.35;
    }
    fr.add(holder); if (fr !== bone) holder.userData.frame = fr;
  } else return null;
  if (opts.scale) mesh.scale.multiplyScalar(opts.scale);
  holder.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const h = { slot, holder, mesh, tip: mesh.userData.tip, len: mesh.userData.len, fx: itemFxColors(item), item };
  slots(person)[slot] = h;
  return h;
}

/** 저장된 장비를 사람에게 입힌다. mode: 'forge' | 'town' | 'dungeon' */
export function equipPerson(person, { mode = 'forge', drawn = mode === 'dungeon', outfit = true } = {}) {
  for (const s of ['mainHand', 'offHand', 'head', 'back', 'back2', 'body', ...FIT_SLOTS]) cleanSlot(person, s);
  const E = equipOf(), w = E.w;
  const ham = { ham: S.wardrobe?.ham || 'rusty' };
  const out = {};
  if (outfit) try { setOutfit(person); } catch (e) { console.warn('[equip] outfit', e); }
  if (mode === 'forge') {
    out.mainHand = attachEquip(person, 'mainHand', ham);   // 대장간: 망치+의상만 (무기·방어구 X — 사용자 요청)
  } else if (mode === 'town' && !drawn) {
    if (w) out.back = attachEquip(person, 'back', w);
  } else {
    out.mainHand = attachEquip(person, 'mainHand', w || ham);
  }
  if (mode !== 'forge') {   // 마을: 방어구·장신구 보임(무기는 등) · 던전: 전부
    if (E.off) out.offHand = (mode === 'dungeon' || drawn) ? attachEquip(person, 'offHand', E.off) : attachBack2(person, E.off, mode);
    if (E.head) out.head = attachEquip(person, 'head', E.head);
    if (E.chest) out.chest = person.rig ? fitSlot(person, 'chest', E.chest) : attachEquip(person, 'body', E.chest);
    for (const k of ['hands', 'feet', 'back', 'ring', 'neck', 'ear']) if (E[k]) out[k] = fitSlot(person, k, E[k]);
  }
  hideHat(person, mode !== 'forge' && !!E.head);
  setAura(person);
  person._equipMode = mode;
  return out;
}
/* 뼈에 맞춰 붙는 칸 (사람 슬롯 이름: 무기 'back' 과 겹치지 않게 fit_*) */
const FIT_SLOTS = ['fit_chest', 'fit_hands', 'fit_feet', 'fit_back', 'fit_ring', 'fit_neck', 'fit_ear'];
const VRM_ALT = { // GLB(믹사모 등) 뼈 이름 후보
  LowerArm: ['ForeArm', 'forearm', 'lowerarm'], Hand: ['Hand', 'hand'], UpperArm: ['Arm', 'upperarm', 'upper_arm'], LowerLeg: ['Leg', 'shin', 'calf', 'lowerleg'], Foot: ['Foot', 'foot'], Toes: ['ToeBase', 'toes', 'Toes'],
  MiddleProximal: ['HandMiddle1', 'middle_01', 'MiddleProximal'], RingProximal: ['HandRing1', 'ring_01'], RingIntermediate: ['HandRing2', 'ring_02'] };
function boneOf(person, name) {
  const hu = person.vrm?.humanoid; if (hu) return hu.getNormalizedBoneNode(name) || null;
  const m = name.match(/^(left|right)(\w+)$/), side = m?.[1], part = m?.[2] || name;
  const S1 = side === 'left' ? ['Left', 'L', 'l'] : side === 'right' ? ['Right', 'R', 'r'] : [''];
  const cands = [];
  for (const base of [part, ...(VRM_ALT[part] || [])]) for (const sd of S1) cands.push('mixamorig' + sd + base, sd + base, base + '_' + sd, base + '.' + sd, base + sd);
  if (!side) cands.push(name, name[0].toUpperCase() + name.slice(1), 'mixamorig' + name[0].toUpperCase() + name.slice(1));
  return findBoneByNames(person.root, cands);
}
function fitSlot(person, k, item) {
  const s = 'fit_' + k; cleanSlot(person, s);
  if (!person.root) return null;
  const sk = (k === 'chest' || k === 'hands' || k === 'feet') ? wearSkinned(person, k, item) : null;   // 린: 스킨 방어구 (skinarmor.js)
  if (sk) { const h = { slot: s, holder: new THREE.Group(), parts: sk.parts, hidden: sk.hidden, item, fx: itemFxColors(item) }; slots(person)[s] = h; return h; }
  const r = fitArmor(person, item, { bone: n => boneOf(person, n), frameAt: b => bodyFrame(person, b), H: person.rig ? heightOf(person) : 1.6 });
  if (!r) return null;
  const h = { slot: s, holder: new THREE.Group(), parts: r.parts, item, fx: itemFxColors(item) };
  for (const p of r.parts) p.traverse(o => { if (o.isMesh && !o.userData.isOutline) o.castShadow = true; });
  slots(person)[s] = h; return h;
}
function attachBack2(person, a, mode) {   // 방패를 등에 (무기와 겹치지 않게 별도 칸)
  const h = attachEquip(person, 'back', a); if (!h) return null;
  delete slots(person).back; slots(person).back2 = h; h.slot = 'back2';
  const w = equipOf().w; if (w && mode === 'town') attachEquip(person, 'back', w);
  return h;
}
function cleanSlot(person, s) {
  const h = slots(person)[s]; if (!h) return;
  if (h.parts) for (const p of h.parts) p.parent?.remove(p);   // 뼈에 맞춘 방어구 (armorart.fitArmor · skinarmor)
  if (h.hidden) for (const o of h.hidden) o.visible = true;   // 스킨 방어구가 가린 의상·신발 복구
  const fr = h.holder.parent; h.holder.parent?.remove(h.holder);
  if (fr && fr.name === 'equipFrame') fr.parent?.remove(fr);
  delete slots(person)[s];
}
export { cleanSlot as detachSlot };
/** 투구·왕관을 쓰면 의상 모자는 숨김 */
function hideHat(person, hide) { const hh = person._outfitHat; if (hh) hh.visible = !hide; }
export const handlesOf = person => ({ ...slots(person) });
export { headInfo as headInfoOf, heightOf, bodyFrame as bodyFrameOf };

/** UI 아이콘용: 3D 모델과 같은 메쉬, 가운데 정렬 (world.js itemIcon) */
export function iconModel(desc) {
  const m = buildItemMesh({ bp: desc.bp, metal: desc.metal, gem: desc.gem || 'none', g: desc.g || 0, en: desc.en || 0 }, { aura: false });
  if (!m) return null;
  const tip = m.userData.tip; tip?.removeFromParent();
  const box = new THREE.Box3().setFromObject(m, true), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const g = new THREE.Group(); m.position.sub(c); g.add(m); g.userData.size = sz; return g;
}

/* 세트 오라: 세트를 다 갖춰 입으면 발밑에 도는 문양 고리 + 빛기둥 */
function setAura(person) {
  person._setAura?.removeFromParent(); person._setAura = null;
  let fs = null; try { fs = fullSet(); } catch {} if (!fs || !SPR.soft) return;
  const g = new THREE.Group(); g.name = 'setAura';
  const col = new THREE.Color(fs.col), H = person.rig ? heightOf(person) : 1.6;
  const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.32, 6), ringMat); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.025; g.add(inner);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPR.soft, color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.scale.set(1.0, H * 0.9, 1); sp.position.y = H * 0.45; g.add(sp);
  let acc = 0, last = performance.now();
  ring.onBeforeRender = (r, scene) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    ring.rotation.z += dt * 0.6; inner.rotation.z -= dt * 1.1; ringMat.opacity = 0.45 + Math.sin(now / 400) * 0.15; sp.material.opacity = 0.22 + Math.sin(now / 520) * 0.08;
    const f = FXREG.get(scene); if (!f) return; acc += dt * 3; if (acc < 1) return; acc = 0;
    ring.getWorldPosition(_wp); _wp.y += Math.random() * H; f(_wp, fs.col, 1, 0.35);
  };
  person.root.add(g); person._setAura = g;
}
