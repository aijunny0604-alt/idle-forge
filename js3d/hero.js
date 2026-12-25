// 린: 3D 모델 + 검 + 동작. 공격은 '느린 준비 → 두세 프레임에 터지는 베기 → 멈칫 → 부드러운 회수' 로 시간을 휘어 재생한다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { charsReady, buildCharPerson, addRetargetClips, whenChar, CH, CHAR_RIM } from '../js/chars.js';
import { equipReady, attachEquip } from '../js/equip/visual.js';
import { createCombatMotion } from '../js/dungeon/combatMotion.js';
import { makeSword, wearPauldron } from './gear.js';
export { CH, CHAR_RIM };
const GL = new GLTFLoader(); GL.setMeshoptDecoder(MeshoptDecoder); export const load = u => GL.loadAsync(u); const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const E = { o: k => 1 - Math.pow(1 - k, 3), i: k => k * k * k, io: k => k * k * (3 - 2 * k), l: k => k };
/** 열쇠: [화면 시간, 클립 시간, 이징] */
export const warp = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * (E[b[2]] || E.l)((t - a[0]) / Math.max(1e-4, b[0] - a[0])); } return K[K.length - 1][1]; };

function clump(g) { if (g.__c) return; g.__c = 1; const P = g.attributes.position, N = g.attributes.normal, B = 28; g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 + 1e-6, C = Array.from({ length: B + 1 }, () => [0, 0, 0]);
  const at = y => Math.min(B, Math.floor((y - y0) / h * B)); for (let i = 0; i < P.count; i++) { const c = C[at(P.getY(i))]; c[0] += P.getX(i); c[1] += P.getZ(i); c[2]++; } const n = new THREE.Vector3(), r = new THREE.Vector3(); let sg = 0; for (let i = 0; i < P.count; i++) { const c = C[at(P.getY(i))]; sg += N.getX(i) * (P.getX(i) - c[0] / c[2]) + N.getZ(i) * (P.getZ(i) - c[1] / c[2]); } sg = sg < 0 ? -1 : 1;
  for (let i = 0; i < P.count; i++) { const c = C[at(P.getY(i))]; n.fromBufferAttribute(N, i); r.set(P.getX(i) - c[0] / c[2], .012, P.getZ(i) - c[1] / c[2]).normalize().multiplyScalar(sg); n.multiplyScalar(.22).addScaledVector(r, .9).normalize(); N.setXYZ(i, n.x, n.y, n.z); } N.needsUpdate = true; }
export async function loadHero(scene) {
  const NM = window.__hero || 'rine_blade'; await charsReady; await whenChar(NM); await equipReady;
  const [u1, u2, kk, cb] = await Promise.all(['dungeon/ual1_combat', 'dungeon/ual2_combat2', 'dungeon/kk_anims', 'chars/anims_combat'].map(n => load(`assets/${n}.glb`)));
  addRetargetClips(u1.scene, u1.animations, 'ual1'); addRetargetClips(null, u2.animations, 'ual2'); addRetargetClips(null, cb.animations, 'ual2'); addRetargetClips(kk.scene, kk.animations.filter(c => /^KK_(Melee|Dodge)/.test(c.name)), 'kk');
  const person = buildCharPerson(NM, { height: 1.70 }); person.kind = 'ual'; const R = person.rig; scene.add(person.root); person.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const sw = attachEquip(person, 'mainHand', { bp: 'sword', metal: 'steel', gem: 'none', g: 2 }, { aura: false });
  person.root.traverse(o => { for (const m of [].concat(o.material || [])) if (/Tops/.test(m.name || '') && !m.isOutline && !m.__lin) { m.__lin = 1; const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.side = THREE.DoubleSide;   // 코트 안감: 뒷면은 진홍
    m.onBeforeCompile = function (s, r) { f?.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('gl_FragColor = vec4( col, diffuseColor.a );', 'if ( ! gl_FrontFacing ) col = vec3( .34, .022, .035 ) * ( .35 + .9 * clamp( dot( col, vec3( 1.2 ) ) * 1.6, 0., 1. ) );\ngl_FragColor = vec4( col, diffuseColor.a );'); }; m.customProgramCacheKey = function () { return k.call(this) + '|lin'; }; m.needsUpdate = true; } });
  person.root.traverse(o => { if (!o.isMesh) return;
    if (/^HairLock/.test(o.name)) clump(o.geometry);   // 머리 다발은 가닥이 아니라 한 덩어리로 빛을 받는다
    for (const m of [].concat(o.material || [])) if (/_HAIR/.test(m.name || '') && !m.__h) { m.__h = 1; m.color?.multiply(new THREE.Color(1.5, 1.2, 1.25)); m.matcapFactor?.multiplyScalar(1.5); if (m.shadeColorFactor) m.shadeColorFactor.multiply(new THREE.Color(1.15, .9, 1.35)); } });
  for (const c of [...sw.mesh.children]) if (c !== sw.tip) sw.mesh.remove(c); sw.mesh.add(makeSword(1.04)); sw.tip.position.y = 1.0;   // 직접 깎은 장검
  const pd = wearPauldron(person.root, 'L'); if (pd) { const u0 = R.update.bind(R); R.update = dt => { u0(dt); pd.tick(); }; }
  const act = { kind: 'basic', step: 0, hitAt: .1, t: 0, on: false }; const cm = createCombatMotion(person, { getAct: () => act.on ? act : null, comboLen: () => 5 });
  // 내려다보는 시점: 정수리에 달빛이 몰려 붉은 머리가 타고 검은 옷은 땅에 묻힌다 → 머리는 낮추고 옷은 올린다
  const VM = []; person.root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMToonMaterial && !m.isOutline && m.color && !VM.some(v => v.m === m)) { const n = m.name || '', a = /_HAIR/.test(n) ? .40 : /Tops|Bottoms|Shoes|_CLOTH/.test(n) ? 1.5 : 1; if (a !== 1) VM.push({ m, a, c: m.color.clone(), s: m.shadeColorFactor?.clone(), e: a < 1 && m.emissive?.clone() }); } }); let vq = -1;
  const view = q => { if (Math.abs(q - vq) < .004) return; vq = q; for (const v of VM) { const k = 1 + (v.a - 1) * q; v.m.color.copy(v.c).multiplyScalar(k); if (v.s) v.m.shadeColorFactor.copy(v.s).multiplyScalar(k * (v.e ? 1 - .35 * q : 1)); if (v.e) { v.m.emissive.copy(v.e).multiplyScalar(1 - .8 * q); v.m.color.g += .012 * q; v.m.color.b += .020 * q; } } };
  return { person, R, sw, act, cm, root: person.root, view };
}
/** 검끝 속도로 클립마다 베는 순간을 잰다 (개발용) */
export function measure(H, clips) {
  const o = {}, p = new THREE.Vector3(), q = new THREE.Vector3(), R = H.R, post = R.post; R.post = null; H.root.position.set(0, 0, 0); H.root.rotation.y = 0;
  for (const c of clips) { if (!R.has(c)) { o[c] = 0; continue; } const d = CH.clips[c].duration, a = R.play(c, { speed: 0, fade: 1e-4 }), S = []; let last = null; for (let t = 0; t <= d; t += 1 / 60) { a.time = Math.min(d - .01, t); R.update(1e-3); H.root.updateMatrixWorld(true); H.sw.tip.getWorldPosition(p); if (last) S.push([t, p.distanceTo(last) * 60, p.x, p.y, p.z]); last = last || new THREE.Vector3(); last.copy(p); }
    const m = S.reduce((a, b) => b[1] > a[1] ? b : a); const th = m[1] * .35; let i0 = S.indexOf(m), i1 = i0; while (i0 > 0 && S[i0][1] > th) i0--; while (i1 < S.length - 1 && S[i1][1] > th) i1++; o[c] = { d: +d.toFixed(2), hit: +m[0].toFixed(2), v: +m[1].toFixed(0), from: +S[i0][0].toFixed(2), to: +S[i1][0].toFixed(2), p0: S[i0].slice(2).map(x => +x.toFixed(2)), pm: m.slice(2).map(x => +x.toFixed(2)), p1: S[i1].slice(2).map(x => +x.toFixed(2)) }; }
  R.stopOneShot(.01); R.post = post; return o;
}