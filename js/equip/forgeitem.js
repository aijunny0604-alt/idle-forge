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
  // uTmp/uTmpOn: 뜨임 색(반제품 마무리 2공정) — 다 식힌 쇠 위로 산화막 색 띠가 슴베 쪽에서 끝 쪽으로 기어간다
  const U = { uHotCol: { value: new THREE.Color('#ffb04a') }, uHotEmi: { value: new THREE.Color('#ff8a20') }, uHotEI: { value: 0.6 }, uHeat: { value: heat0 }, uTmp: { value: -0.2 }, uTmpOn: { value: 0 } };
  const own = [];
  const fx = {
    U, own,
    drive: { color: U.uHotCol.value, emissive: U.uHotEmi.value, emissiveIntensity: 0.6 },
    sync(heat) { U.uHotEI.value = fx.drive.emissiveIntensity; U.uHeat.value = heat; },
    /** 뜨임: x = 쇠 가운데의 색 위치(data.js TEMPER 눈금 0..1), on = 섞임(0 = 달군/식은 쇠 그대로) */
    temper(x, on = 1) { U.uTmp.value = x; U.uTmpOn.value = on; },
    /** src 재질(맵·노멀맵을 이어받음) → 달군 쇠 재질. toItem: 메쉬 → 물건 공간 행렬, box: 뜨거운 부분(물건 공간) */
    /* 스스로 빛나는 금속: 햇빛 디퓨즈는 거의 0, 발광이 주인공. UV 텍스처는 안 씀(늘어난 결 = 나뭇결 문제) —
       노이즈·비늘은 물건 좌표(vItemP)로 계산. 비늘 = 드문드문 얇게 갈라진 어두운 막(틈으로 열이 비침) */
    mat(src, toItem, box, { side } = {}) {
      const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.0, normalMap: src?.normalMap || null, side: side ?? src?.side ?? THREE.FrontSide });
      if (src?.normalMap) m.normalScale.set(0.6, 0.6);
      const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.004, 0.004, 0.004));
      const own = { uToItem: { value: toItem.clone() }, uBoxC: { value: c }, uBoxH: { value: h } };
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U, own);
        sh.vertexShader = 'uniform mat4 uToItem;\nvarying vec3 vItemP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vItemP = (uToItem * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = `uniform vec3 uHotCol, uHotEmi, uBoxC, uBoxH; uniform float uHotEI, uHeat, uTmp, uTmpOn;
varying vec3 vItemP;
vec3 tl(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
// 뜨임 산화막 색 (data.js TEMPER 눈금, css --gg-temper 와 같은 흐름): 맑은 쇠 → 옅은 짚색 → 짚색·금빛 → 구릿빛 → 보라 → 청색 → 잿빛 청
vec3 tmpCol(float x) {
  vec3 c = tl(176.0, 180.0, 184.0);
  c = mix(c, tl(222.0, 212.0, 182.0), smoothstep(0.0, 0.12, x));
  c = mix(c, tl(226.0, 196.0, 120.0), smoothstep(0.12, 0.25, x));
  c = mix(c, tl(206.0, 152.0, 62.0), smoothstep(0.25, 0.39, x));
  c = mix(c, tl(156.0, 92.0, 48.0), smoothstep(0.39, 0.52, x));
  c = mix(c, tl(124.0, 62.0, 82.0), smoothstep(0.52, 0.61, x));
  c = mix(c, tl(96.0, 58.0, 132.0), smoothstep(0.61, 0.69, x));
  c = mix(c, tl(52.0, 78.0, 150.0), smoothstep(0.69, 0.8, x));
  c = mix(c, tl(96.0, 124.0, 152.0), smoothstep(0.8, 0.92, x));
  c = mix(c, tl(132.0, 142.0, 150.0), smoothstep(0.92, 1.05, x));
  return c;
}
float hh3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hh3(i), hh3(i + vec3(1,0,0)), f.x), mix(hh3(i + vec3(0,1,0)), hh3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hh3(i + vec3(0,0,1)), hh3(i + vec3(1,0,1)), f.x), mix(hh3(i + vec3(0,1,1)), hh3(i + vec3(1,1,1)), f.x), f.y), f.z); }
` + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec3 hq = (vItemP - uBoxC) / uBoxH;
            float hd = length(vec2(hq.x * 0.55, hq.y)) / (0.5 + 0.45 * uHeat) + abs(hq.z) * 0.1;   // 가운데 → 끝·밑동(슴베)으로 식음
            float gCore = 1.0 - smoothstep(0.08, 0.95, hd);
            float hw = smoothstep(0.3, 0.6, uHeat);
            vec3 sp = vItemP * 38.0;   // 물건 좌표 노이즈(크기 무관하게 일정한 결)
            float nLo = vn3(sp * 0.35) * 0.6 + vn3(sp) * 0.4;
            // 비늘 막: 큰 노이즈의 일부만(드문드문) + 안쪽 잔금(틈)
            float sc = smoothstep(0.7, 0.73, vn3(vItemP * 34.0 + 7.3) * 0.7 + vn3(vItemP * 90.0) * 0.3);
            float crack = 1.0 - smoothstep(0.0, 0.04, abs(vn3(vItemP * 180.0) - 0.5));
            float scale = sc * (1.0 - crack * 0.85) * smoothstep(0.25, 0.55, uHeat);
            vec3 hotDiff = vec3(0.05, 0.035, 0.03);
            diffuseColor.rgb = mix(uHotCol * (0.9 + 0.1 * nLo), mix(hotDiff, vec3(0.045, 0.036, 0.032), scale), hw);
            // 뜨임: 슴베 쪽이 먼저 데워져 색이 앞서고 끝은 뒤따른다(띠가 날을 따라 기어감). 얇은 날 가장자리는 조금 빠름
            float tY = clamp(hq.y * 0.5 + 0.5, 0.0, 1.0);
            float tx = uTmp + (0.5 - tY) * 0.46 + min(abs(hq.x), 1.0) * 0.045 + (nLo - 0.5) * 0.035;
            vec3 tCol = tmpCol(tx);
            tCol = mix(vec3(dot(tCol, vec3(0.3, 0.59, 0.11))), tCol, 0.82);          // 얇은 산화막: 채도 절제
            tCol = mix(tl(150.0, 154.0, 160.0), tCol, 0.8) * 0.86;                     // 쇠 바탕이 비쳐 보이게
            diffuseColor.rgb = mix(diffuseColor.rgb, tCol * (0.92 + 0.14 * nLo), uTmpOn);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor + (nLo - 0.5) * 0.25 + scale * 0.35, 0.05, 1.0);
            roughnessFactor = mix(roughnessFactor, 0.34 + (nLo - 0.5) * 0.14, uTmpOn);   // 갈아 낸 면: 조금 매끈`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            { vec3 dp = vec3(vn3(sp + vec3(0.25,0,0)), vn3(sp + vec3(0,0.25,0)), vn3(sp + vec3(0,0,0.25))) - vn3(sp);   // 미세 요철(아주 약하게)
              normal = normalize(normal - (dp - dot(dp, normal) * normal) * 0.35); }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            vec3 eCore = mix(uHotEmi, uHotCol, 0.6) * 1.2;            // 노랑-주황
            vec3 eRim = vec3(0.6, 0.09, 0.03);                          // 체리레드
            vec3 eCold = vec3(0.09, 0.025, 0.015);                      // 슴베 쪽 검붉은
            float gRim = 1.0 - smoothstep(0.85, 1.6, hd);
            vec3 eh = mix(mix(eCold, eRim, gRim), eCore, smoothstep(0.05, 0.75, gCore));
            float mot = vn3(vItemP * 9.0 + 3.1) * 0.6 + vn3(vItemP * 23.0) * 0.4;   // 열 얼룩(고르게 칠한 플라스틱처럼 안 보이게)
            eh *= (0.74 + 0.52 * mot) * (0.92 + 0.16 * nLo);
            float fr = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.0);   // 비스듬한 면(두께 모서리)은 살짝 붉고 어둡게 → 입체감
            eh = mix(eh, eh * vec3(0.62, 0.24, 0.12), fr * 0.65);
            eh *= 0.78 + 0.22 * clamp(dot(normal, normalize(vec3(-0.3, 0.6, 0.75))), 0.0, 1.0);   // 면 방향에 따라 밝기 조금 달리(형태감)
            eh = max(mix(vec3(dot(eh, vec3(0.3, 0.59, 0.11))), eh, 1.25), 0.0);   // 채도 살짝 올림(분홍·연어색 방지)
            eh *= mix(1.0, 0.36 + 0.65 * crack, scale);                 // 비늘 막은 어둡고, 갈라진 틈만 빛남
            totalEmissiveRadiance = eh * uHotEI * 1.3;
            { vec3 rv = reflect(normalize(vViewPosition), normal);   // 갈아 낸 쇠의 넓고 옅은 윤(조명 없이도 금속으로 읽히게, 번쩍임 없음)
              float sheen = pow(clamp(dot(rv, normalize(vec3(-0.35, 0.75, 0.55))) * 0.5 + 0.5, 0.0, 1.0), 6.0);
              totalEmissiveRadiance = mix(totalEmissiveRadiance, tCol * (0.07 + 0.16 * sheen) + vec3(0.05) * sheen, uTmpOn); }   // 어두운 공방에서도 색이 읽히게 아주 조금만(빛나지 않음)`);
      };
      m.customProgramCacheKey = () => 'forgeHot3' + (src?.normalMap ? 'n' : '');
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
  const m = new THREE.MeshToonMaterial({ color: base, map: ft.map, bumpMap: ft.bump, gradientMap: GRAD, side: THREE.DoubleSide });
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
const BLADE_CUT = { sf: { dagger: 0.1, sword: 0.37, great: 0.56 }, fa: { dagger: 0.072, sword: 0.112, great: 0.2, rapier: 0.118 } };
const clipCache = new Map(), tangCache = new Map();
/** 물건 공간 y = cutY 평면 아래를 잘라 낸 지오메트리 (원본 공유 X, 결과는 영구 캐시)
   - 세 꼭짓점이 모두 아래인 삼각형은 버림
   - 걸친 삼각형은 평면과의 교점에서 나눔 → 단면이 곧고 톱니·구멍이 없음 */
function clipGeo(geo, toItem, cutY) {
  const key = geo.uuid + '|' + cutY.toFixed(3) + '|' + toItem.elements.map(e => e.toFixed(3)).join(',');
  if (clipCache.has(key)) return clipCache.get(key);
  const p = geo.attributes.position, idx = geo.index ? geo.index.array : null, n = idx ? idx.length : p.count;
  const e = toItem.elements, yOf = i => e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
  // 평면으로 정확히 자름(걸친 삼각형은 교점에서 나눔 — 가드 폭 꼭짓점이 끌려 올라와 생기던 톱니·삼각 구멍 제거)
  const names = Object.keys(geo.attributes);
  const A = names.map(k => geo.attributes[k]), out = names.map(() => []);
  const push = (i, j, f) => { for (let q = 0; q < A.length; q++) { const at = A[q], s = at.itemSize; for (let c = 0; c < s; c++) { const a = at.getComponent(i, c); out[q].push(j < 0 ? a : a + (at.getComponent(j, c) - a) * f); } } };
  for (let t = 0; t < n; t += 3) {
    const v = [idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2], y = v.map(yOf);
    const ins = y.map(Y => Y >= cutY), k = ins.filter(Boolean).length;
    if (!k) continue;
    if (k === 3) { for (const i of v) push(i, -1, 0); continue; }
    const poly = [];   // [i, j, f]: i→j 를 f 만큼 보간한 점(j<0 이면 원래 꼭짓점)
    for (let e = 0; e < 3; e++) {
      const i = v[e], j = v[(e + 1) % 3], yi = y[e], yj = y[(e + 1) % 3];
      if (ins[e]) poly.push([i, -1, 0]);
      if (ins[e] !== ins[(e + 1) % 3]) poly.push([i, j, (cutY - yi) / (yj - yi)]);
    }
    for (let e = 1; e + 1 < poly.length; e++) for (const pt of [poly[0], poly[e], poly[e + 1]]) push(...pt);
  }
  const g = new THREE.BufferGeometry();
  names.forEach((k, q) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(out[q]), A[q].itemSize)));
  const cnt = out[0].length / A[0].itemSize; g.setIndex([...Array(cnt).keys()]);
  g.computeBoundingBox(); g.computeBoundingSphere();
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
    o.geometry = g; o.userData.clipped = true;   // 잘린 단면이 뚫려 보이지 않게 양면으로 그림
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
  if (blank != null) { const bm = blankMat(blank); for (const o of metalMeshes) o.material = bm; }   // (blankMat 은 양면 — 잘린 단면 가림)
  // 달군 쇠: 쇠 부분만 (손잡이·가죽·나무·보석은 원래 재질 → 빛나지 않음)
  if (hot && metalBox) {
    m.updateMatrixWorld(true); _m4.copy(m.matrixWorld).invert();
    const hb = metalBox.clone();
    for (const o of metalMeshes) {
      const toItem = new THREE.Matrix4().multiplyMatrices(_m4, o.matrixWorld);
      o.material = hot.mat(o.userData.tang ? null : o.material, toItem, hb, { side: THREE.DoubleSide });   // 열린 GLB 면·잘린 단면이 뚫려 보이지 않게 양면
      for (const c of o.children) if (c.userData.isOutline) c.material = hotOutlineMat();   // 달군 쇠: 검은 두꺼운 만화 외곽선 대신 아주 얇은 검붉은 테(형태만 잡음)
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
let _hotOl = null;
/** 달군 쇠용 아주 얇은 검붉은 테 */
export function hotOutlineMat() {
  if (_hotOl) return _hotOl;
  const m = new THREE.MeshBasicMaterial({ color: '#2a0a04', side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.0011;'); };
  m.customProgramCacheKey = () => 'fiHotOl';
  return (_hotOl = m);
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
  mesh.castShadow = true;   // 달군 쇠: 외곽선 없음
  return mesh;
}
