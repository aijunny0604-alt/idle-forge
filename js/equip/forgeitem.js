/* =========================================================
   대장간 장면용 아이템 메쉬 (모루 위 단조 · 담금질 · 손님 손 · 반제품 선반 · 진열장 · 공개)
   - forgeItemMesh(item, opts): 고퀄 장비 메쉬(visual.buildItemMesh: Sketchfab GLB → forgeart 절차 아트 → 키트)를
     예전 models.buildItem 규약으로 감싼다 — 손잡이 원점·날 +Y, userData.size(물건 공간 크기)·gripY(쥐는 높이).
     둘 다 실패할 때만 buildItem(도형) 폴백.
       opts.parts 'metal' : 쇠 부분만 남김(모루 위: 자루·가드·보석은 아직 안 붙음)
       opts.blank (0..1 거칠기) : 선반 반제품 — 쇠만, 검은 단조 껍질 + 망치 자국
       opts.hot (HeatFx)  : 쇠 부분에 달군 쇠 셰이더(가운데 주황·노랑 → 가장자리 검붉게). 손잡이는 그대로
   - heatFx(): 달군 쇠 재질 묶음. 열 색(craftstage heatColor)이 공유 유니폼을 바꾸면 모든 조각이 같이 바뀐다
   - forgeBar(fx, dims): 단조 시작 막대/덜 편 판 (모따기 사각 단면 + 망치 자국 + 끝 가늘게)
   공유 자원(프로토 메쉬의 지오메트리·재질)은 dispose 하지 않는다. 여기서 새로 만든 것만 fx.dispose() 로 정리.
   ========================================================= */
import * as THREE from 'three';
import { mergeVertices } from '../../vendor/three/jsm/utils/BufferGeometryUtils.js';
import { buildItemMesh } from './visual.js';
import { paletteOf } from './forgeart.js';
import { buildItem } from '../models.js';

const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([70, 140, 205, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

/* ---------- 단조 표면 텍스처: 망치 자국(둥근 면) + 산화 비늘 + 잔점 ---------- */
let _forgeTex = null;
export function forgeTex() {
  if (_forgeTex) return _forgeTex;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#8c8986'; g.fillRect(0, 0, N, N);
  const wrapDraw = (x, y, f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) f(x + dx, y + dy); };
  const blob = (n, rMin, rMax, col, a) => { for (let i = 0; i < n; i++) {   // 부드러운 얼룩(테두리 고리 없음 — 동그라미 무늬로 읽히지 않게)
    const x = R() * N, y = R() * N, r = rMin + R() * (rMax - rMin), sy = 0.45 + R() * 0.4;
    wrapDraw(x, y, (X, Y) => { g.save(); g.translate(X, Y); g.scale(1, sy); const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore(); }); } };
  blob(120, 8, 22, '255,255,255', 0.1);    // 망치로 펴진 밝은 면
  blob(90, 6, 18, '0,0,0', 0.14);          // 눌린 자리
  for (let i = 0; i < 70; i++) {           // 길게 늘어난 결(뽑아 늘인 쇠)
    const x = R() * N, y = R() * N, l = 20 + R() * 60, a = 0.04 + R() * 0.06, dk = R() < 0.6;
    wrapDraw(x, y, (X, Y) => { g.strokeStyle = dk ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; g.lineWidth = 0.8 + (i % 3) * 0.5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + (i % 5 - 2) * 0.6, Y + l); g.stroke(); });
  }
  for (let i = 0; i < 15; i++) {           // 산화 비늘 조각(검고 또렷하게 — 갈색 얼룩이면 빵 껍질처럼 보임)
    const x = R() * N, y = R() * N, r = 1.5 + R() * 4, al = 0.5 + R() * 0.3, pts = [];
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr = r * (0.55 + R() * 0.55); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    wrapDraw(x, y, (X, Y) => { g.fillStyle = `rgba(16,13,12,${al})`; g.beginPath(); for (const [px, py] of pts) g.lineTo(X + px, Y + py); g.fill(); });
  }
  for (let i = 0; i < 2200; i++) { const v = R() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.04 + R() * 0.07})`; g.fillRect(R() * N, R() * N, 1 + R() * 1.5, 1 + R() * 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const b = new THREE.CanvasTexture(c); b.wrapS = b.wrapT = THREE.RepeatWrapping; b.anisotropy = 4;   // 범프(선형)
  return (_forgeTex = { map: t, bump: b });
}

/* ---------- 메쉬 역할: metal(날·쇠) | trim(가드·폼멜) | grip(가죽·나무) | other(보석·술) ---------- */
function roleOf(mesh, P) {
  const s = mesh.userData.slot;
  if (s) return s === 'metal' || s === 'rune' || s === 'runeedge' ? 'metal' : s === 'trim' ? 'trim' : 'grip';
  const m = mesh.material;
  if (m === P.metal || m === P.edge || m === P.dark) return 'metal';
  if (m === P.trim) return 'trim';
  if (m === P.grip || m === P.wood) return 'grip';
  return 'other';
}
const _m4 = new THREE.Matrix4(), _box = new THREE.Box3(), _b2 = new THREE.Box3();
/** 물건 공간(루트 기준) 바운딩 박스 — 외곽선·스프라이트 제외 */
function itemBox(root, filter, out = new THREE.Box3()) {
  out.makeEmpty(); root.updateMatrixWorld(true);
  _m4.copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || o.userData.isOutline || (filter && !filter(o))) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _b2.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(_m4, o.matrixWorld)); out.union(_b2);
  });
  return out;
}

/* ---------- 달군 쇠 재질 ---------- */
/** 열 셰이더 묶음. drive = { color, emissive, emissiveIntensity } (craftstage.heatColor 가 쓰는 대상) */
export function heatFx(heat0 = 0.85) {
  const U = { uHotCol: { value: new THREE.Color('#ffb04a') }, uHotEmi: { value: new THREE.Color('#ff8a20') }, uHotEI: { value: 0.6 }, uHeat: { value: heat0 } };
  const own = [];
  const fx = {
    U, own,
    drive: { color: U.uHotCol.value, emissive: U.uHotEmi.value, emissiveIntensity: 0.6 },
    sync(heat) { U.uHotEI.value = fx.drive.emissiveIntensity; U.uHeat.value = heat; },
    /** src 재질(맵·노멀맵을 이어받음) → 달군 쇠 재질. toItem: 메쉬 → 물건 공간 행렬, box: 뜨거운 부분(물건 공간) */
    mat(src, toItem, box, { side } = {}) {
      const ft = forgeTex(), useForge = !src?.map;
      const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: src?.gradientMap || GRAD, map: useForge ? ft.map : src.map, normalMap: src?.normalMap || null, bumpMap: useForge ? ft.bump : null, side: side ?? src?.side ?? THREE.FrontSide });
      if (src?.normalMap) m.normalScale.copy(src.normalScale || new THREE.Vector2(0.7, 0.7));
      if (useForge) m.bumpScale = 1.6;
      const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.004, 0.004, 0.004));
      const own = { uToItem: { value: toItem.clone() }, uBoxC: { value: c }, uBoxH: { value: h } };
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U, own);
        sh.vertexShader = 'uniform mat4 uToItem;\nvarying vec3 vItemP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vItemP = (uToItem * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'uniform vec3 uHotCol, uHotEmi, uBoxC, uBoxH; uniform float uHotEI, uHeat;\nvarying vec3 vItemP;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec3 hq = (vItemP - uBoxC) / uBoxH;
            float hd = length(vec2(hq.x * 0.7, hq.y)) / (0.42 + 0.5 * uHeat) + abs(hq.z) * 0.12;   // 길이 방향 타원(가운데 → 끝·밑동) + 얇은 가장자리일수록 빨리 식음
            float gCore = 1.0 - smoothstep(0.2, 1.0, hd);
            float hw = smoothstep(0.32, 0.62, uHeat);
            vec3 hotDiff = mix(vec3(0.24, 0.06, 0.03), uHotCol, smoothstep(0.0, 0.8, gCore));   // 가장자리: 검붉은 비늘
            diffuseColor.rgb *= mix(uHotCol, hotDiff * 0.6, hw);   // 달군 쇠는 빛(발광)이 주인공, 겉면 음영은 약하게`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float ge = clamp(gCore * (0.6 + 0.6 * uHeat), 0.0, 1.0);
            vec3 rimE = vec3(0.5, 0.07, 0.015) * smoothstep(0.3, 0.6, uHeat);
            float hLum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));   // 산화 비늘(어두운 얼룩)은 덜 빛남
            totalEmissiveRadiance = mix(rimE * 0.5, uHotEmi * (0.95 + 0.55 * ge), ge) * uHotEI * mix(0.18, 1.1, smoothstep(0.05, 0.22, hLum));`);
      };
      m.customProgramCacheKey = () => 'forgeHot' + (useForge ? 'f' : 'm') + (src?.normalMap ? 'n' : '');
      own.mat = m; fx.own.push(m); return m;
    },
    /** 지오메트리 하나 전체가 뜨거운 덩어리 (막대·판) */
    matFor(geo, opts) { if (!geo.boundingBox) geo.computeBoundingBox(); return fx.mat(null, _m4.identity(), geo.boundingBox, opts); },
    track(o) { own.push(o); return o; },
    dispose() { for (const o of own) o.dispose?.(); own.length = 0; },
  };
  return fx;
}

/* ---------- 선반 반제품 재질: 검은 단조 껍질 + 망치 자국 + 실루엣 림(쇳빛) ---------- */
const blankCache = new Map();
function blankMat(rough) {
  const k = Math.round(rough * 5); if (blankCache.has(k)) return blankCache.get(k);
  const ft = forgeTex(), base = new THREE.Color('#3d3733').lerp(new THREE.Color('#77726c'), 0.55 - k * 0.08);   // 결 좋은(덜 거친) 것일수록 쇳빛이 조금 남음
  const m = new THREE.MeshToonMaterial({ color: base, map: ft.map, bumpMap: ft.bump, gradientMap: GRAD });
  m.bumpScale = 2.2;
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float bfr = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.2);
      totalEmissiveRadiance += vec3(0.36, 0.34, 0.32) * bfr * 0.7;`);
  };
  m.customProgramCacheKey = () => 'forgeBlank';
  blankCache.set(k, m); return m;
}

/* ---------- 날만 남기기: 가드·폼멜이 날과 한 메쉬인 모델(Sketchfab)은 가드 위로 삼각형을 잘라 내고 슴베를 단다 ----------
   자르는 높이(물건 공간 y): sf = GLB 단면 폭 측정값(가드 윗면), fa = forgeart SPEC 의 날 밑동 */
const BLADE_CUT = { sf: { dagger: 0.1, sword: 0.21, great: 0.56 }, fa: { dagger: 0.072, sword: 0.112, great: 0.2, rapier: 0.118 } };
const clipCache = new Map(), tangCache = new Map();
/** 물건 공간 y = cutY 평면 아래를 잘라 낸 지오메트리 (원본 공유 X, 결과는 영구 캐시)
   - 세 꼭짓점이 모두 아래인 삼각형은 버림
   - 걸친 삼각형은 아래 꼭짓점을 평면으로 끌어올림 → 저폴리 GLB 의 긴 날끝 삼각형도 단면이 곧게 잘림(가시처럼 남지 않음) */
function clipGeo(geo, toItem, cutY) {
  const key = geo.uuid + '|' + cutY.toFixed(3) + '|' + toItem.elements.map(e => e.toFixed(3)).join(',');
  if (clipCache.has(key)) return clipCache.get(key);
  const p = geo.attributes.position, idx = geo.index ? geo.index.array : null, n = idx ? idx.length : p.count;
  const e = toItem.elements, yOf = i => e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
  // 물건 공간 +Y 한 단위 → 메쉬 공간 이동량
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(toItem).invert());
  const pos = new Float32Array(p.count * 3), keep = [];
  for (let i = 0; i < p.count; i++) {
    const y = yOf(i), d = y < cutY ? cutY - y : 0;
    pos[i * 3] = p.getX(i) + up.x * d; pos[i * 3 + 1] = p.getY(i) + up.y * d; pos[i * 3 + 2] = p.getZ(i) + up.z * d;
  }
  for (let t = 0; t < n; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    if (yOf(a) >= cutY || yOf(b) >= cutY || yOf(c) >= cutY) keep.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) if (k !== 'position') g.setAttribute(k, a);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(keep); g.computeBoundingBox(); g.computeBoundingSphere();
  clipCache.set(key, g); return g;
}
function bladeOnly(m, item, metalMeshes, hot, blank, P) {
  const bp = item.bp;
  m.updateMatrixWorld(true); _m4.copy(m.matrixWorld).invert();
  if (HAFT_BPS.has(bp)) {   // 창: 자루 끝 쇠마개는 빼고 머리만
    const mb = itemBox(m, o => o.userData.role === 'metal'), cutY = mb.min.y + (mb.max.y - mb.min.y) * 0.4;
    for (let i = metalMeshes.length - 1; i >= 0; i--) { const o = metalMeshes[i]; _box.copy(o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox)).applyMatrix4(new THREE.Matrix4().multiplyMatrices(_m4, o.matrixWorld)); if (_box.max.y < cutY) { o.removeFromParent(); metalMeshes.splice(i, 1); } }
    return;
  }
  const cutY = BLADE_CUT[m.userData.sf ? 'sf' : 'fa'][bp]; if (cutY == null) return;
  const all = itemBox(m, null);   // 자르기 전 전체(손잡이 포함) — 슴베 길이 기준
  for (let i = metalMeshes.length - 1; i >= 0; i--) {
    const o = metalMeshes[i], toItem = new THREE.Matrix4().multiplyMatrices(_m4, o.matrixWorld);
    const g = clipGeo(o.geometry, toItem, cutY);
    if (!g.index.count) { o.removeFromParent(); metalMeshes.splice(i, 1); continue; }
    o.geometry = g;
    for (const c of o.children) if (c.isMesh && c.userData.isOutline) c.geometry = clipGeo(c.geometry, toItem, cutY);   // 외곽선도 같이
  }
  if (!metalMeshes.length) return;
  // 슴베: 날 밑동에서 손잡이 쪽으로 가늘어지는 쇠 꼬리 (잘린 단면도 가림)
  const mb = itemBox(m, o => o.userData.role === 'metal'), sz = mb.getSize(new THREE.Vector3());
  const len = Math.max(0.04, Math.min((cutY - all.min.y) * 0.8, sz.y * 0.3)), w = Math.max(0.008, sz.x * (bp === 'rapier' ? 0.5 : 0.32)), th = Math.max(0.006, sz.z * 0.55);
  const tk = bp + '|' + (m.userData.sf ? 'sf' : 'fa');
  let tg = tangCache.get(tk);
  if (!tg) { tg = forgeBarGeo({ len, w, th, taper: 0.45, tipLen: 0.7, r: Math.min(w, th) * 0.3, dent: 0, seed: 9 }); tg.rotateZ(Math.PI); tg.translate(0, cutY + 0.006 - len / 2, 0); tg.computeBoundingBox(); tangCache.set(tk, tg); }
  const tang = new THREE.Mesh(tg, P.metal); tang.castShadow = true; tang.userData.role = 'metal'; tang.userData.tang = true;
  const ol = new THREE.Mesh(tg, outlineMat(0.0025)); ol.userData.isOutline = true; ol.raycast = () => {}; tang.add(ol);
  m.add(tang); metalMeshes.push(tang);
}

/* ---------- 메인: 아이템 → 대장간용 메쉬 ---------- */
const HAFT_BPS = new Set(['axe', 'spear']);
/**
 * item: { bp, metal, gem, g, en } — 반환 Group(손잡이 원점, +Y). userData: { size, gripY, item, art, metalBox }
 */
export function forgeItemMesh(item, { parts = 'all', blank = null, hot = null, aura = false } = {}) {
  let m = null;
  try { m = buildItemMesh({ bp: item.bp, metal: item.metal || 'iron', gem: item.gem || 'none', g: item.g || 0, en: item.en || 0 }, { aura }); } catch (e) { console.warn('[forgeitem] buildItemMesh', item.bp, e); }
  if (!m) { const f = buildItem({ bp: item.bp, metal: item.metal || 'iron', gem: item.gem || 'none', g: item.g || 0 }, !!hot); f.userData.art = false; return f; }
  m.userData.tip?.removeFromParent();
  const P = paletteOf(item);
  const fullSize = itemBox(m, o => !o.isSprite).getSize(new THREE.Vector3());   // 자루까지 포함한 완성품 크기(모루 위 축척 기준)
  // 역할 분류 (외곽선은 부모 메쉬를 따름)
  const metalMeshes = [], drop = [];
  m.traverse(o => {
    if (o.isSprite) { if (parts !== 'all' || blank != null) drop.push(o); return; }
    if (!o.isMesh || o.userData.isOutline) return;
    const r = roleOf(o, P); o.userData.role = r;
    if (r === 'metal') metalMeshes.push(o);
  });
  if (!metalMeshes.length && (hot || blank != null || parts === 'metal'))   // 역할 표시가 없는 모델(방패 등): 보석·술 빼고 전부 쇠로
    m.traverse(o => { if (o.isMesh && !o.userData.isOutline && o.userData.role !== 'other') { o.userData.role = 'metal'; metalMeshes.push(o); } });
  const onlyMetal = (parts === 'metal' || blank != null) && metalMeshes.length > 0;
  if (onlyMetal) m.traverse(o => { if (o.isMesh && !o.userData.isOutline && (o.userData.role !== 'metal' || o.userData.slot === 'rune' || o.userData.slot === 'runeedge')) drop.push(o); });   // 룬 상감은 마무리 때
  if (onlyMetal) for (let i = metalMeshes.length - 1; i >= 0; i--) if (drop.includes(metalMeshes[i])) metalMeshes.splice(i, 1);
  for (const o of drop) o.removeFromParent();
  if (onlyMetal) bladeOnly(m, item, metalMeshes, hot, blank, P);   // 날만 + 슴베(자루에 박히는 쇠 꼬리)
  const metalBox = metalMeshes.length ? itemBox(m, o => o.userData.role === 'metal') : null;
  // 반제품: 쇠 → 검은 단조 껍질
  if (blank != null) { const bm = blankMat(blank); for (const o of metalMeshes) o.material = bm; }
  // 달군 쇠: 쇠 부분만 (손잡이·가죽·나무·보석은 원래 재질 → 빛나지 않음)
  if (hot && metalBox) {
    m.updateMatrixWorld(true); _m4.copy(m.matrixWorld).invert();
    const hb = metalBox.clone();
    for (const o of metalMeshes) {
      const toItem = new THREE.Matrix4().multiplyMatrices(_m4, o.matrixWorld);
      o.material = hot.mat(o.userData.tang ? null : o.material, toItem, hb);
    }
  }
  const box = itemBox(m, null), size = box.getSize(new THREE.Vector3());
  // 쥐는 높이: 아트 규약상 손잡이 = 원점. 자루 긴 것(도끼·창)은 손잡이 감개 아래쪽
  const gripY = HAFT_BPS.has(item.bp) ? Math.min(0, box.min.y * 0.25) : 0;
  m.userData = { ...m.userData, size, box, fullSize, gripY, metalBox, art: true, item };
  return m;
}

/* ---------- 단조 막대 / 덜 편 판 ----------
   dims: { len, w, th, taper(끝 가늘게 0..1), tipLen, r(모따기), dent(자국 깊이), seed }  — 길이 = +Y */
export function forgeBarGeo({ len, w, th, taper = 0, tipLen = 0.3, r = 0.008, dent = 0.0022, seed = 3 }) {
  const g0 = new THREE.BoxGeometry(w, len, th, 6, 30, 4);
  const p = g0.attributes.position, hx = w / 2, hy = len / 2, hz = th / 2;
  r = Math.min(r, hx * 0.9, hz * 0.9);
  let s = seed * 9301 + 49297; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const dents = []; for (let i = 0; i < 22; i++) dents.push([(R() * 2 - 1) * hx, (R() * 2 - 1) * hy, R() < 0.5 ? 1 : -1, w * (0.25 + R() * 0.3)]);
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 모따기(둥근 모서리): 안쪽 상자로 눌러 담고 반지름만큼 밀어냄 (길이 방향 Y는 끝만)
    q.set(THREE.MathUtils.clamp(v.x, -hx + r, hx - r), THREE.MathUtils.clamp(v.y, -hy + r, hy - r), THREE.MathUtils.clamp(v.z, -hz + r, hz - r));
    const d = v.clone().sub(q); if (d.lengthSq() > 1e-12) v.copy(q).add(d.normalize().multiplyScalar(r));
    // 끝 가늘게(뽑아 늘인 쇠): 끝으로 갈수록 폭·두께가 줄고 끝이 살짝 둥글게
    const t = (v.y + hy) / len;
    if (taper > 0 && t > 1 - tipLen) { const k = Math.pow((t - (1 - tipLen)) / tipLen, 1.4), sx = 1 - taper * k, sz = 1 - taper * 0.45 * k; v.x *= sx; v.z *= sz; }
    // 망치 자국: 넓은 면(±Z)에 얕게 오목
    let dz = 0; for (const [x, y, side, rad] of dents) if (Math.sign(v.z) === side) { const dd = Math.hypot(v.x - x, (v.y - y) * 0.7) / rad; if (dd < 1) dz += (1 - dd * dd) * (1 - dd * dd); }
    v.z -= Math.sign(v.z) * Math.min(1.4, dz) * dent * (Math.abs(v.z) > hz * 0.5 ? 1 : 0.3);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0, 1e-5); g0.dispose();
  g.computeVertexNormals();
  // 평면 UV (길이 방향으로 텍스처가 늘어나지 않게 실제 길이 비례)
  const pp = g.attributes.position, uv = new Float32Array(pp.count * 2);
  for (let i = 0; i < pp.count; i++) { uv[i * 2] = (pp.getX(i) + pp.getZ(i) * 0.6) * 5.5; uv[i * 2 + 1] = pp.getY(i) * 5.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeBoundingBox();
  return g;
}
const OL = new Map();
/** 법선 방향으로 부풀린 뒷면 외곽선 (만화 테두리) */
export function outlineMat(t = 0.003) {
  const k = t.toFixed(4); if (OL.has(k)) return OL.get(k);
  const m = new THREE.MeshBasicMaterial({ color: '#21160f', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${k};`); };
  m.customProgramCacheKey = () => 'fiOl' + k;
  OL.set(k, m); return m;
}
/** fx 재질을 입힌 막대 메쉬 (지오메트리·재질은 fx가 정리) */
export function forgeBar(fx, dims) {
  const geo = fx.track(forgeBarGeo(dims)), mesh = new THREE.Mesh(geo, fx.matFor(geo));
  mesh.castShadow = true;
  const ol = new THREE.Mesh(geo, outlineMat(0.0028)); ol.userData.isOutline = true; ol.raycast = () => {}; mesh.add(ol);
  return mesh;
}
