/* 던전 에셋 로딩: KayKit 던전 키트(정적, 병합용) · KayKit 해골 몬스터(스키닝) · 몬스터 클립 · 플레이어 전투 클립(UAL2)
   출처: assets/dungeon/CREDITS.md, assets/monsters/CREDITS.md, assets/chars/CREDITS.md
   만들기: tools/dungeon/build_dungeon_assets.mjs */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CH, charsReady } from '../chars.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));

export const KS = 0.6;   // 키트 축척 (KayKit 4m 칸 → 2.4m, 리네 1.62m 기준)
export const A = { kit: null, mats: null, mons: {}, clips: {}, hero: null, ready: false, ualMon: new Set() };

/* 툰 단계(던전은 조금 더 대비 있게) */
export const GRAD = (() => {
  const d = new Uint8Array([70, 135, 200, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
function toonOf(m) {
  if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4; }
  const t = new THREE.MeshToonMaterial({ color: m.map ? '#ffffff' : m.color, map: m.map || null, gradientMap: GRAD });
  t.name = m.name; return t;
}
/* 스키닝 대응 역헐 외곽선 (chars.js와 같은 방식) */
export function outlineMat(thick, color = '#1a0f0a') {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position) + normalize(normal) * ${thick.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'dgOutline' + thick;
  return m;
}

/* 정적 메쉬 → 병합 가능한 Float32 지오메트리 */
function toFloat(src) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k]; if (!at) continue;
    const n = at.count, sz = at.itemSize, out = new Float32Array(n * sz);
    for (let i = 0; i < n; i++) { out[i * sz] = at.getX(i); if (sz > 1) out[i * sz + 1] = at.getY(i); if (sz > 2) out[i * sz + 2] = at.getZ(i); }
    g.setAttribute(k, new THREE.BufferAttribute(out, sz));
  }
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1));
  else { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return g;
}

let _p = null;
export function preloadDungeon() {
  if (_p) return _p;
  _p = (async () => {
    const opt = (u) => load(u).catch(e => { console.warn('[dungeon] clips', u, e); return null; });
    const [kit, anims, combat, hero, kk, u1, u2, ...mons] = await Promise.all([
      load('assets/dungeon/dungeon_kit.glb'), load('assets/monsters/skel_anims.glb'), load('assets/chars/anims_combat.glb').catch(e => { console.warn('[dungeon] combat clips', e); return null; }),
      load('assets/dungeon/hero_rogue.glb').catch(e => { console.warn('[dungeon] hero', e); return null; }), load('assets/dungeon/kk_anims.glb').catch(e => { console.warn('[dungeon] kk clips', e); return null; }), opt('assets/dungeon/ual1_combat.glb'), opt('assets/dungeon/ual2_combat2.glb'),
      ...['minion', 'warrior', 'rogue', 'mage'].map(n => load(`assets/monsters/skel_${n}.glb`)),
      ...QMON.map(n => opt(`assets/monsters/q_${n}.glb`)),
    ]);
    // 키트: 부품 이름 → [{geo, mat}] (축척 KS 적용)
    A.kit = new Map(); A.mats = new Map();
    kit.scene.updateMatrixWorld(true);
    const S = new THREE.Matrix4().makeScale(KS, KS, KS);
    for (const node of kit.scene.children) {
      const list = [];
      node.traverse(o => {
        if (!o.isMesh) return;
        const mn = o.material.name || 'mat';
        if (!A.mats.has(mn)) A.mats.set(mn, toonOf(o.material));
        list.push({ geo: toFloat(o.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(S, o.matrixWorld)), mat: mn });
      });
      A.kit.set(node.name, list);
    }
    for (const c of anims.animations) { c.tracks = c.tracks.filter(t => !/^root\./.test(t.name)); A.clips[c.name] = c; }
    // KayKit 1.1 Rig_Medium 클립: 영웅·해골 몬스터 공용 (뼈 이름 동일). 제자리 동작이라 hips 위치 트랙은 높이(y)만 쓴다
    A.ual1 = u1; A.ual2x = u2;   // 리네(VRM)용 추가 동작 — index.js에서 chars.js addRetargetClips로 변환
    if (kk) { A.kkScene = kk.scene; for (const c of kk.animations) { c.tracks = c.tracks.filter(t => !/^root./.test(t.name)); A.clips[c.name] = c; } }
    if (hero) {
      hero.scene.traverse(o => {
        if (!o.isMesh) return;
        if (/knife|dagger|crossbow|bow|arrow|quiver|sword|axe|shield|mug|book|staff|smoke|cape_?hood/i.test(o.name) && !o.isSkinnedMesh) { o.visible = false; return; }
        o.material = toonOf(o.material); o.castShadow = true; o.frustumCulled = false;
      });
      A.hero = hero.scene;
    }
    ['minion', 'warrior', 'rogue', 'mage'].forEach((n, i) => {
      const sc = mons[i].scene;
      sc.traverse(o => { if (o.isMesh) { o.material = toonOf(o.material); o.castShadow = true; o.frustumCulled = false; } });
      A.mons[n] = sc;
    });
    // Quaternius Bestiary·Fantasy Races 몬스터 (UAL2 리그 → 리네와 같은 클립을 그대로 쓴다)
    QMON.forEach((n, i) => {
      const g = mons[4 + i]; if (!g) return;
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const m = o.material; if (m) { m.emissiveMap = null; m.envMapIntensity = 0.6; } } });
      A.mons[n] = g.scene; A.ualMon.add(n);
    });
    // 플레이어 전투 클립: UAL2 스켈레톤 형식이라 변환 없이 chars.js 클립 표에 더한다
    await charsReady;
    if (combat) for (const c of combat.animations) { c.tracks = c.tracks.filter(t => !/^root\./.test(t.name)); if (!CH.clips[c.name]) CH.clips[c.name] = c; }
    A.ready = true;
    return A;
  })();
  return _p;
}

/** 부품 목록 [{n, x, y, z, ry, s}] → 재질별로 합친 메쉬 그룹 (드로우콜 최소) */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export function bakeParts(parts, { cast = true, receive = true, matOf = null } = {}) {
  const buckets = new Map();
  for (const p of parts) {
    const src = A.kit.get(p.n); if (!src) { console.warn('[dungeon] missing part', p.n); continue; }
    _e.set(p.rx || 0, p.ry || 0, 0, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_v.set(p.x, p.y || 0, p.z), _q, _s.setScalar(p.s || 1));
    for (const { geo, mat } of src) {
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(geo.clone().applyMatrix4(_m));
    }
  }
  const grp = new THREE.Group();
  for (const [mat, geos] of buckets) {
    const g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (g !== geos[0]) geos.forEach(x => x.dispose());
    const mesh = new THREE.Mesh(g, (matOf && matOf(mat, A.mats.get(mat))) || A.mats.get(mat));   // matOf: 던전 테마 재질(색조·이끼·서리·용암 균열)
    mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.matrixAutoUpdate = false;
    grp.add(mesh);
  }
  return grp;
}
/** 부품 하나를 독립 메쉬로 (무기·상자처럼 움직이는 것) */
export function partMesh(name, scale = 1, matOf = null) {
  const src = A.kit.get(name); const g = new THREE.Group();
  if (!src) return g;
  for (const { geo, mat } of src) { const m = new THREE.Mesh(geo, (matOf && matOf(mat, A.mats.get(mat))) || A.mats.get(mat)); m.castShadow = true; g.add(m); }
  g.scale.setScalar(scale); return g;
}

/** 몬스터 인스턴스: 스키닝 복제 + 개별 재질(피격 번쩍임) + 외곽선 + 믹서 */
const OUTL = outlineMat(0.018);
const QMON = ['imp', 'puglin', 'orc'];
const QH = { imp: 1.45, puglin: 1.5, orc: 2.0 };   // 게임 속 키(m)
// 공개 저장소에는 QAL 몬스터(q_*.glb)를 올리지 않는다 → 파일이 없으면 KayKit CC0 해골로 대체
const QFALLBACK = { imp: 'rogue', puglin: 'minion', orc: 'warrior' };
export function makeMonster(kind, { scale = 1, tint = null, weapons = [] } = {}) {
  if (!A.mons[kind] && QFALLBACK[kind]) kind = QFALLBACK[kind];
  const root = new THREE.Group();
  const ual = A.ualMon.has(kind);
  const body = skClone(A.mons[kind]); root.add(body);
  if (ual) { body.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(body); body.scale.setScalar(QH[kind] * scale / Math.max(0.1, b.max.y - b.min.y)); }
  else body.scale.setScalar(scale * KS * 1.1);
  body.updateMatrixWorld(true);
  const mats = [];
  body.traverse(o => {
    if (o.isSkinnedMesh || o.isMesh) {
      o.material = o.material.clone(); if (tint) o.material.color.set(tint);
      o.material.emissive = new THREE.Color(0, 0, 0); mats.push(o.material);
      if (o.isSkinnedMesh) { const ol = new THREE.SkinnedMesh(o.geometry, OUTL); ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; ol.raycast = () => {}; o.parent.add(ol); }
    }
  });
  for (const [part, bone] of weapons) {
    const slot = body.getObjectByName(ual ? bone.replace(/^handslot\.?([lr])$/, 'hand_$1') : bone); if (!slot) continue;
    const wm = partMesh(part);
    if (ual) { const ws = slot.getWorldScale(new THREE.Vector3()).x; wm.scale.setScalar(scale * 1.15 / ws); wm.position.set(0, 0.08 / ws * scale, 0.02 / ws * scale); }
    else wm.scale.setScalar(1 / KS); // 키트는 이미 KS가 곱해져 있으니 되돌림(뼈 공간 = KayKit 단위)
    wm.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0, 0, 0); mats.push(o.material); } });
    slot.add(wm);
  }
  const mixer = new THREE.AnimationMixer(body);
  return { root, body, mats, mixer, ual };
}

/** 던전 영웅(리네 GLB가 없을 때): KayKit Adventurers Rogue + KayKit 전투 클립 */
export function makeHero(height = 1.62) {
  if (!A.hero) return null;
  const root = new THREE.Group();
  const body = skClone(A.hero); root.add(body);
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body); const h = Math.max(0.1, box.max.y - box.min.y);
  body.scale.setScalar(height / h);
  const mats = [];
  body.traverse(o => {
    if (!(o.isSkinnedMesh || o.isMesh) || !o.visible) return;
    o.material = o.material.clone(); o.material.emissive = new THREE.Color(0, 0, 0); mats.push(o.material);
    if (o.isSkinnedMesh) { const ol = new THREE.SkinnedMesh(o.geometry, OUTL); ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; ol.raycast = () => {}; o.parent.add(ol); }
  });
  const mixer = new THREE.AnimationMixer(body);
  return { root, body, mats, mixer, hand: body.getObjectByName('handslot.r'), handL: body.getObjectByName('handslot.l'), scale: height / h };
}
