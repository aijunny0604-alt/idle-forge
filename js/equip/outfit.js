/* =========================================================
   의상 적용: setOutfit(person, outfitId?, { hat, dye })
   1) 캐릭터 파일 안 outfit_<id>_* / hat_<id>_* 메쉬 토글 (VRM·GLB 저작 규약, README 6)
   2) 없으면 폴백: 옷 재색(절차 모델 색 매칭 / VRM CLOTH 재질 틴트) + 소품(모자·망토·리본…)
   ========================================================= */
import * as THREE from 'three';
import { S } from '../game.js';
import { OUTFIT, HAT, DYE } from './data.js';
import { findBone, kitPart, headInfoOf, heightOf, bodyFrameOf } from './visual.js';

const GRAD = (() => { const d = new Uint8Array([90, 160, 220, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const mc = new Map();
const tm = (col, o = {}) => { const k = col + JSON.stringify(o); if (!mc.has(k)) { const m = new THREE.MeshToonMaterial({ color: col, gradientMap: GRAD, ...o }); mc.set(k, m); } return mc.get(k); };
const OL = new THREE.MeshBasicMaterial({ color: '#2b1d16', side: THREE.BackSide });
function mk(geo, col, pos, rot, scl, o) {
  const g = new THREE.Group(), m = new THREE.Mesh(geo, tm(col, o)); m.castShadow = true; g.add(m);
  const ol = new THREE.Mesh(geo, OL); ol.scale.setScalar(1.06); ol.userData.isOutline = true; g.add(ol);
  if (pos) g.position.set(...pos); if (rot) g.rotation.set(...rot); if (scl) g.scale.set(...scl);
  return g;
}

/* ---------- 코드로 만든 오리지널 소품 (단위: 머리폭 1 기준, 원점 = 머리 꼭대기) ---------- */
function bowMesh(col, s = 1) {
  const g = new THREE.Group();
  for (const x of [-1, 1]) g.add(mk(new THREE.SphereGeometry(0.16 * s, 12, 8), col, [x * 0.17 * s, 0, 0], [0, 0, x * 0.5], [1.3, 0.75, 0.45]));
  g.add(mk(new THREE.SphereGeometry(0.07 * s, 10, 8), col, [0, 0, 0.02]));
  for (const x of [-1, 1]) g.add(mk(new THREE.BoxGeometry(0.07 * s, 0.26 * s, 0.03 * s), col, [x * 0.08 * s, -0.17 * s, 0], [0, 0, x * 0.35]));
  return g;
}
const PROC_HAT = {
  ribbon: c => { const b = bowMesh(c, 0.55); b.position.set(0.22, -0.05, -0.12); b.rotation.set(0, -0.6, 0.2); return b; },
  straw: c => { const g = new THREE.Group(); g.add(mk(new THREE.CylinderGeometry(0.78, 0.82, 0.04, 28), c, [0, -0.02, 0])); g.add(mk(new THREE.CylinderGeometry(0.4, 0.46, 0.3, 24), c, [0, 0.13, 0])); g.add(mk(new THREE.CylinderGeometry(0.465, 0.465, 0.08, 24, 1, true), '#e06a8a', [0, 0.04, 0], null, null, { side: THREE.DoubleSide })); return g; },
  beret: c => mk(new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), c, [0.05, -0.08, -0.03], [0.1, 0, -0.25], [1.05, 0.45, 1.05]),
  beanie: c => { const g = new THREE.Group(); g.add(mk(new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), c, [0, -0.2, 0], null, [1.02, 1.0, 1.02])); g.add(mk(new THREE.CylinderGeometry(0.52, 0.52, 0.14, 20, 1, true), '#fbf3e4', [0, -0.2, 0], null, null, { side: THREE.DoubleSide })); g.add(mk(new THREE.SphereGeometry(0.14, 12, 8), '#fbf3e4', [0, 0.33, 0])); return g; },
  headband: c => { const g = new THREE.Group(); g.add(mk(new THREE.TorusGeometry(0.47, 0.035, 6, 24, Math.PI), c, [0, -0.15, 0.05], [0, 0, 0])); for (let i = 0; i < 7; i++) { const a = 0.25 + i / 6 * (Math.PI - 0.5); g.add(mk(new THREE.SphereGeometry(0.07, 8, 6), c, [Math.cos(a) * 0.47, -0.15 + Math.sin(a) * 0.47 + 0.04, 0.06], null, [1, 0.8, 0.5])); } return g; },
  wreath: c => { const g = new THREE.Group(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(mk(new THREE.SphereGeometry(0.09, 8, 6), i % 2 ? c : '#ffffff', [Math.cos(a) * 0.46, -0.1, Math.sin(a) * 0.46], null, [1, 0.6, 1])); g.add(mk(new THREE.SphereGeometry(0.05, 6, 4), '#7cc96a', [Math.cos(a + 0.3) * 0.47, -0.13, Math.sin(a + 0.3) * 0.47])); } return g; },
  hood: c => mk(new THREE.SphereGeometry(0.58, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), c, [0, -0.38, -0.08], [-0.25, 0, 0], [1.05, 1.15, 1.1], { side: THREE.DoubleSide }),
};
const PROC_BODY = {   // 몸통 소품 (단위: m, 원점 = 가슴뼈 프레임)
  scarf: (c, H) => { const g = new THREE.Group(); g.add(mk(new THREE.TorusGeometry(H * 0.055, H * 0.022, 8, 20), c, [0, H * 0.055, 0.0], [Math.PI / 2, 0, 0], [1, 1.0, 0.8])); g.add(mk(new THREE.BoxGeometry(H * 0.035, H * 0.1, H * 0.018), c, [-H * 0.03, 0, H * 0.06], [0.15, 0, 0.15])); return g; },
  bow: (c, H, at) => { const b = bowMesh(c, H * 0.22); if (at === 'back') { b.position.set(0, -H * 0.12, -H * 0.075); b.rotation.y = Math.PI; } else { b.position.set(0, H * 0.025, H * 0.06); b.scale.setScalar(0.55); } return b; },
  belt: (c, H) => { const g = new THREE.Group(); g.add(mk(new THREE.TorusGeometry(H * 0.085, H * 0.012, 6, 24), c, [0, -H * 0.13, 0], [Math.PI / 2, 0, 0], [1, 0.8, 1])); g.add(mk(new THREE.BoxGeometry(H * 0.035, H * 0.03, H * 0.01), '#e8c46a', [0, -H * 0.13, H * 0.07])); return g; },
  obi: (c, H) => mk(new THREE.CylinderGeometry(H * 0.083, H * 0.083, H * 0.05, 20, 1, true), c, [0, -H * 0.1, 0], null, [1, 1, 0.78], { side: THREE.DoubleSide }),
  suspenders: (c, H) => { const g = new THREE.Group(); for (const x of [-1, 1]) g.add(mk(new THREE.BoxGeometry(H * 0.012, H * 0.16, H * 0.006), c, [x * H * 0.04, -H * 0.03, H * 0.058], [0.15, 0, 0])); return g; },
};
/* 키트 소품: 툰 재질로 복제 + 틴트 */
function kitAcc(name, tint) {
  const p = kitPart(name); if (!p) return null;
  const g = p.clone(true); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1);
  g.traverse(o => { if (o.isMesh) { const map = o.material.map || null; if (map) map.colorSpace = THREE.SRGBColorSpace; o.material = new THREE.MeshToonMaterial({ map, color: tint || '#ffffff', gradientMap: GRAD }); o.castShadow = true; } });
  const w = new THREE.Group(); w.add(g); return w;
}

/* ---------- 재색 ---------- */
const BASE = OUTFIT.apron.pal;   // 리네 절차 모델 기본색 = 앞치마 원피스
const hex = c => '#' + new THREE.Color(c).getHexString();
function recolorProcedural(person, pal) {
  const P = person.P; if (!P || person.rig) return;
  const map = { [hex(BASE.top)]: pal.top, [hex(BASE.bottom)]: pal.bottom, [hex(BASE.boots)]: pal.boots, [hex(BASE.apron)]: pal.apron || BASE.apron };
  person.root.traverse(o => {
    if (!o.isMesh || o.userData.isOutline || o.userData.eqAcc) return;
    const orig = o.userData.eqOrig || (o.userData.eqOrig = o.material);
    const k = orig.color ? hex(orig.color) : null;
    if (k && map[k]) { const m = orig.clone(); m.color.set(map[k]); if (pal.glow && k === hex(BASE.top)) { m.emissive?.set(pal.glow); m.emissiveIntensity = 0.12; } o.material = m; }
    else o.material = orig;
  });
  if (P.apron) P.apron.visible = !!pal.apron;
}
function tintVRM(person, pal) {
  person.root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const n = m.name || ''; let c = null;
      if (/CLOTH|outfit|dress|shirt|skirt|coat|apron|Tops|Bottoms|Onepi/i.test(n)) c = /Shoes|Boots/i.test(n) ? pal.boots : pal.top;
      if (!m.color) continue;
      if (!m.userData.eqC) m.userData.eqC = m.color.clone();
      if (!c) { m.color.copy(m.userData.eqC); continue; }
      const t = new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.25);
      m.color.copy(m.userData.eqC).multiply(t);
      if (m.shadeColorFactor) { if (!m.userData.eqS) m.userData.eqS = m.shadeColorFactor.clone(); m.shadeColorFactor.copy(m.userData.eqS).multiply(t); }
    }
  });
}

/* ---------- 규약 메쉬 토글 ---------- */
function toggleAuthored(person, id, hat, hideBase) {
  let found = false;
  person.root.traverse(o => {
    const m = /^(outfit|hat)_([a-z0-9]+)_/i.exec(o.name || ''); if (!m) return;
    found = found || m[1] === 'outfit';
    if (m[1] === 'outfit') o.visible = m[2] === id || (m[2] === 'base' && !hideBase);
    else o.visible = m[2] === hat;
  });
  return found;
}

/* ---------- 메인 ---------- */
function clearAcc(person) { for (const g of person._outfitAcc || []) g.removeFromParent(); person._outfitAcc = []; person._outfitHat = null; }
export function setOutfit(person, outfitId, opts = {}) {
  if (!person?.root) return;
  const W = S.wardrobe || {};
  const id = OUTFIT[outfitId] ? outfitId : OUTFIT[W.outfit] ? W.outfit : 'apron';
  const o = OUTFIT[id];
  const hat = 'hat' in opts ? opts.hat : outfitId && outfitId !== W.outfit ? o.hat || null : W.hat;
  const dye = DYE['dye' in opts ? opts.dye : (outfitId && outfitId !== W.outfit ? null : W.dye)];
  const pal = { ...o.pal }; if (dye) { pal.top = dye.col; if (o.pal.bottom === o.pal.top) pal.bottom = dye.col; }
  clearAcc(person);
  person._outfitId = id;
  const authored = toggleAuthored(person, id, hat, o.hideBase);
  if (!authored) { recolorProcedural(person, pal); if (person.vrm) tintVRM(person, pal); }
  const add = (g, parent) => { g.traverse(x => { if (x.isMesh) x.userData.eqAcc = true; }); parent.add(g); person._outfitAcc.push(g); return g; };
  // 머리 장식
  const H = HAT[hat];
  if (H && !(authored && hasAuthored(person, 'hat_' + hat + '_'))) {
    const bone = findBone(person, 'head');
    if (bone) {
      const fr = person.rig ? bodyFrameOf(person, bone) : bone; if (fr !== bone) person._outfitAcc.push(fr);
      const hi = headInfoOf(person);
      let g;
      if (H.model.startsWith('proc:')) { g = PROC_HAT[H.model.slice(5)]?.(H.col || '#e8455a'); if (g) { g.scale.setScalar(hi.w); g.position.set(0, hi.top, hi.cz); } }
      else {
        g = kitAcc(H.model, null);
        if (g) {
          const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3());
          const k = hi.w * (H.side ? 0.35 : H.model === 'c_tiara' ? 0.6 : 1.22) / Math.max(sz.x, sz.z, 0.01);
          g.scale.setScalar(k); g.children[0].position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
          if (H.side) g.position.set(hi.w * 0.42, hi.top - hi.w * 0.25, hi.cz); else g.position.set(0, hi.top - hi.w * (H.model === 'c_tiara' ? 0.08 : 0.42), hi.cz - (H.model === 'hat_knight' ? hi.w * 0.05 : 0));
          if (H.side) g.rotation.z = -0.5;
        }
      }
      if (g) person._outfitHat = add(g, fr);
    }
  }
  // 몸 소품
  if (!authored) for (const a of o.acc || []) {
    const bone = findBone(person, 'chest'); if (!bone) break;
    const fr = person.rig ? bodyFrameOf(person, bone) : bone; if (fr !== bone) person._outfitAcc.push(fr);
    const Hh = person.rig ? heightOf(person) : 1.6;
    const y0 = person.rig ? 0 : 0.42;          // 절차 모델: 골반 기준 → 가슴 높이
    let g;
    if (a.model.startsWith('proc:')) { g = PROC_BODY[a.model.slice(5)]?.(a.col, Hh, a.at); if (g) g.position.y += y0; }
    else {
      g = kitAcc(a.model, a.col);
      if (g) { // 망토: 원래 KayKit 캐릭터 기준 → 어깨 폭에 맞춤
        const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3());
        const k = Hh * 0.2 / Math.max(sz.x, 0.01); g.scale.setScalar(k);
        g.children[0].position.set(-(b.min.x + b.max.x) / 2, -b.max.y, -b.max.z);
        g.position.set(0, y0 + Hh * (person.rig ? 0.075 : 0.1), -Hh * (person.rig ? 0.055 : 0.085));
      }
    }
    if (g) add(g, fr);
  }
  return { id, hat, dye: dye?.id || null, authored };
}
function hasAuthored(person, prefix) { let f = false; person.root.traverse(o => { if ((o.name || '').startsWith(prefix)) f = true; }); return f; }
