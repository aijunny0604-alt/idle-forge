/* 던전 테마: 사냥터(HUNTS id)마다 다른 던전 모양·재질·소품·조명·공기.
   - 하수구(sewer) · 숲 속 폐허(forest) · 안개 늪 폐허(swamp) · 용암 폐광(mine) · 얼음 동굴(frost)
   - 알 수 없는 사냥터는 null → level.js 기본 '지하 묘지' 그대로
   에셋: KayKit Dungeon Remastered(CC0, assets/dungeon) 재질을 테마별로 색조·셰이더로 바꿔 쓰고,
         나무·바위·덤불·덩굴·지지목 등은 마을 키트(assets/town, CREDITS.md) 부품을 재사용한다.
         물·용암·얼음 호수·수정·빛줄기·배관은 코드로 만든 셰이더/도형 (외부 텍스처 없음). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRAD } from './assets.js';
import { loadTownKit, KIT, MATS, partMatrix, kitSize } from '../town/kit.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TU = { value: 0 };   // 테마 셰이더 공용 시간

/* ---------- 재질: KayKit 아틀라스 재질 → 테마 재질 (색조 + 윗면 이끼/서리 + 젖은 아랫벽 + 용암 균열 + 서리 테두리) ---------- */
const NOISE = `
  float thh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float thn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(thh(i), thh(i + vec2(1, 0)), f.x), mix(thh(i + vec2(0, 1)), thh(i + vec2(1, 1)), f.x), f.y); }
  vec2 thv(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(thh(i + g), thh(i + g + 17.3)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return vec2(d1, d2); }`;
const _tm = new Map();
/**
 * @param base 원본 재질 (MeshToonMaterial)
 * @param id   테마 id (셰이더 캐시 키)
 * @param P    { tint, top:[색, 양], side:[색, 양, 높이], wet, crack:[r,g,b], rim:[r,g,b], frost, emissive }
 */
function themeMat(base, id, P) {
  const k = id + '|' + base.uuid;
  if (_tm.has(k)) return _tm.get(k);
  const m = base.clone();
  if (P.tint) m.color.multiply(new THREE.Color(P.tint));
  const c3 = c => { const x = new THREE.Color(c); return `vec3(${x.r.toFixed(3)}, ${x.g.toFixed(3)}, ${x.b.toFixed(3)})`; };
  const f3 = a => `vec3(${a.map(n => n.toFixed(3)).join(', ')})`;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTT = TU;
    sh.vertexShader = 'varying vec3 vTW; varying vec3 vTN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 mm = modelMatrix;
        #ifdef USE_INSTANCING
          mm = modelMatrix * instanceMatrix;
        #endif
        vTW = (mm * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(mm) * objectNormal); }`);
    let col = '', emi = '';
    if (P.top) col += `diffuseColor.rgb = mix(diffuseColor.rgb, ${c3(P.top[0])} * (0.75 + nz * 0.5), ${P.top[1].toFixed(2)} * up * ${P.topFlat ? '(0.8 + 0.2 * nz)' : 'smoothstep(0.42, 0.62, nz)'});\n`;
    if (P.side) col += `{ float lo = (1.0 - up) * smoothstep(${P.side[2].toFixed(2)}, 0.0, vTW.y + (thn(vTW.xz * 2.3 + vTW.y) - 0.5) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, ${c3(P.side[0])}, ${P.side[1].toFixed(2)} * lo); }\n`;
    if (P.wet) col += `{ float pd = up * smoothstep(0.58, 0.66, thn(vTW.xz * 0.55 + 3.1)) * step(vTW.y, 0.2); diffuseColor.rgb *= 1.0 - pd * ${P.wet.toFixed(2)}; wetM = pd; }\n`;
    if (P.crack) {
      col += `{ vec2 vv = thv(vTW.xz * 0.62); float ed = vv.y - vv.x; crackM = (1.0 - smoothstep(0.02, 0.06, ed)) * up * step(vTW.y, 0.25) * smoothstep(0.48, 0.6, thn(vTW.xz * 0.21 + 9.0));
        float halo = (1.0 - smoothstep(0.0, 0.3, ed)) * up * step(vTW.y, 0.25) * smoothstep(0.45, 0.6, thn(vTW.xz * 0.21 + 9.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.55, 0.4), halo * 0.6); diffuseColor.rgb *= 1.0 - crackM * 0.85; }\n`;
      emi += `{ float pul = 0.7 + 0.3 * sin(uTT * 1.8 + vTW.x * 0.7 + vTW.z * 0.45); totalEmissiveRadiance += ${f3(P.crack)} * crackM * pul;
        totalEmissiveRadiance += ${f3(P.crack)} * 0.06 * (1.0 - up) * smoothstep(0.9, 0.0, vTW.y); }\n`;
    }
    if (P.frost) col += `{ float sp = step(0.985, thh(floor(vTW.xz * 14.0))) * up; frostM = sp; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.97, 1.0), ${P.frost.toFixed(2)} * up * smoothstep(0.3, 0.7, nz)); }\n`;
    if (P.rim) emi += `{ float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); totalEmissiveRadiance += ${f3(P.rim)} * fr; }\n`;
    if (P.frost) emi += `totalEmissiveRadiance += vec3(1.6, 2.0, 2.4) * frostM * (0.5 + 0.5 * sin(uTT * 3.0 + vTW.x * 9.0 + vTW.z * 7.0));\n`;
    if (P.wet) emi += `totalEmissiveRadiance += vec3(0.008, 0.012, 0.01) * wetM;\n`;
    sh.fragmentShader = 'uniform float uTT; varying vec3 vTW; varying vec3 vTN;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float up = smoothstep(0.55, 0.9, vTN.y); float nz = thn(vTW.xz * 0.9) * 0.6 + thn(vTW.xz * 2.7) * 0.4; float crackM = 0.0, wetM = 0.0, frostM = 0.0;
        ${col}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${emi}`);
  };
  m.customProgramCacheKey = () => 'dgTheme:' + id;
  _tm.set(k, m);
  return m;
}
/* 마을 키트 재질 복제 (계절 눈·바람 셰이더 없이) + 선택 테마 패치 */
function townMat(name, id, P) {
  const k = 'town:' + id + ':' + name;
  if (_tm.has(k)) return _tm.get(k);
  const b = MATS.get(name); if (!b) return null;
  const m = P ? themeMat(b, id + ':town', P) : b.clone();
  if (!P) { m.userData = {}; }
  _tm.set(k, m); return m;
}

/* ---------- 마을 키트 배치: 키 맞춤 + 재질별 병합(소품) / 인스턴스(나무) ---------- */
const _sz = new Map();
function sizeOf(n) { if (!_sz.has(n)) { const b = kitSize(n); _sz.set(n, b ? { h: b.max.y - b.min.y, y0: b.min.y, w: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) } : null); } return _sz.get(n); }
/** 높이 h(m)에 맞춘 부품 { n, p, r, s } — 바닥에 붙인다 */
function townPart(n, x, z, h, ry = 0, y = 0) { const S = sizeOf(n); if (!S) return null; const s = h / Math.max(0.01, S.h); return { n, p: [x, y - S.y0 * s, z], r: ry, s }; }
function bakeTown(parts, matFor, { cast = true, receive = true } = {}) {
  const buckets = new Map(), M = new THREE.Matrix4(), g = new THREE.Group();
  for (const pt of parts) {
    if (!pt) continue;
    const src = KIT.get(pt.n); if (!src) continue;
    partMatrix(pt, M);
    for (const { geo, mat } of src) { if (!buckets.has(mat)) buckets.set(mat, []); buckets.get(mat).push(geo.clone().applyMatrix4(M)); }
  }
  for (const [mat, list] of buckets) {
    const geo = list.length > 1 ? mergeGeometries(list) : list[0]; if (list.length > 1) list.forEach(x => x.dispose());
    const mm = matFor(mat); if (!mm) continue;
    const mesh = new THREE.Mesh(geo, mm); mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.matrixAutoUpdate = false; g.add(mesh);
  }
  return g;
}
function instTown(name, mats, matFor, { cast = true } = {}) {
  const src = KIT.get(name), g = new THREE.Group();
  if (!src || !mats.length) return g;
  for (const { geo, mat } of src) {
    const mm = matFor(mat); if (!mm) continue;
    const im = new THREE.InstancedMesh(geo, mm, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    im.castShadow = cast; im.receiveShadow = true; g.add(im);
  }
  return g;
}

/* ---------- 액체 셰이더: 물·용암·얼음물 (안개 지원) ---------- */
function liquidMat({ deep, shallow, hi, flow = [0.05, 0.16], scale = 0.35, alpha = 1, lava = false }) {
  const col = c => Array.isArray(c) ? new THREE.Vector3(...c) : (x => new THREE.Vector3(x.r, x.g, x.b))(new THREE.Color(c));
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDeep: { value: col(deep) }, uShallow: { value: col(shallow) }, uHi: { value: col(hi) }, uFlow: { value: new THREE.Vector2(...flow) }, uScale: { value: scale }, uAlpha: { value: alpha } }]),
    fog: true, transparent: alpha < 1, depthWrite: alpha >= 1,
    vertexShader: `varying vec2 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTT, uScale, uAlpha; uniform vec3 uDeep, uShallow, uHi; uniform vec2 uFlow; varying vec2 vW;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        vec2 q = vW * uScale + uFlow * uTT;
        float w = thn(q) * 0.55 + thn(q * 2.3 - uTT * 0.11) * 0.3 + thn(q * 5.1 + uTT * 0.2) * 0.15;
        ${lava ? `
        vec2 vv = thv(vW * 0.45 + vec2(uTT * 0.03, uTT * 0.05)); float ed = vv.y - vv.x;
        float crust = smoothstep(0.08, 0.22, ed) * smoothstep(0.35, 0.6, w + 0.15);
        vec3 c = mix(uShallow, uHi, smoothstep(0.55, 0.85, w)) * (0.85 + 0.15 * sin(uTT * 2.0 + w * 8.0));
        c = mix(c, uDeep, crust);` : `
        vec3 c = mix(uDeep, uShallow, smoothstep(0.3, 0.75, w));
        c += uHi * (smoothstep(0.68, 0.7, w) - smoothstep(0.715, 0.75, w)) * 0.6;
        c += step(0.99, thn(vW * 3.0 + uTT * 0.6)) * uHi * 0.6;`}
        gl_FragColor = vec4(c, uAlpha);
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uTT = TU;
  return mat;
}
function plane(mat, y, size = 420, at = [0, 0]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.rotation.x = -Math.PI / 2; m.position.set(at[0], y, at[1]); m.matrixAutoUpdate = true; return m; }
/* 얼음 호수(걸을 수 있음): 맑은 얼음 + 금 + 반짝임 */
function iceLakeMat() {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vW; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vU = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTT; varying vec2 vW; varying vec2 vU;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        vec2 vv = thv(vW * 0.42); float ed = vv.y - vv.x; float cr = (1.0 - smoothstep(0.01, 0.03, ed)) * smoothstep(0.4, 0.6, thn(vW * 0.3 + 4.0));
        float n = thn(vW * 0.4);
        vec3 c = mix(vec3(0.16, 0.42, 0.62), vec3(0.55, 0.82, 0.95), n);
        float band = smoothstep(0.45, 0.5, fract((vW.x + vW.y) * 0.12 + uTT * 0.03)) - smoothstep(0.52, 0.6, fract((vW.x + vW.y) * 0.12 + uTT * 0.03));
        c += vec3(0.5, 0.7, 0.8) * band * 0.45 + vec3(0.85, 0.95, 1.0) * cr * 0.45;
        c += step(0.993, thh(floor(vW * 9.0))) * vec3(2.0) * (0.5 + 0.5 * sin(uTT * 4.0 + vW.x * 11.0));
        float e = min(min(vU.x, 1.0 - vU.x), min(vU.y, 1.0 - vU.y));
        gl_FragColor = vec4(c, 0.92 * smoothstep(0.0, 0.06, e));
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uTT = TU;
  return mat;
}

/* ---------- 코드로 그린 작은 텍스처 ---------- */
function canvasTex(w, h, draw, repeat = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function groundTex(cols, n = 2200) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = cols[1 + (i % (cols.length - 1))]; g.globalAlpha = 0.25 + Math.random() * 0.4; const r = 2 + Math.random() * 9; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r, 0, 7); g.fill(); }
  }, 1);
}
let _shaft = null;
function shaftTex() {
  return _shaft ||= canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h);
  });
}
/* 빛줄기(숲): 십자 평면 묶음, 가산 */
function lightShafts(spots, color) {
  const geos = [];
  for (const [x, z, h, lean, rot] of spots) {
    for (let k = 0; k < 2; k++) {
      const g = new THREE.PlaneGeometry(1.5, h); g.translate(0, h / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().makeRotationZ(lean)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(rot + k * Math.PI / 2)); g.translate(x, 0, z);
      geos.push(g);
    }
  }
  if (!geos.length) return new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: shaftTex(), color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.renderOrder = 4; return m;
}
/* 수정 무더기(얼음): 길쭉한 팔면체 여러 개 → 하나로 병합 */
function crystalGeo(R, x, z, s) {
  const out = [];
  const n = 3 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const g = new THREE.OctahedronGeometry(0.28, 0); g.scale(1, 3.2 + R() * 2.2, 1);
    g.translate(0, 0.7, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((R() - 0.5) * 0.9, R() * 6.28, (R() - 0.5) * 0.9)));
    g.scale(s * (0.6 + R() * 0.6), s * (0.6 + R() * 0.7), s * (0.6 + R() * 0.6));
    g.translate(x + (R() - 0.5) * 0.5 * s, 0, z + (R() - 0.5) * 0.5 * s);
    out.push(g.toNonIndexed());
  }
  return out;
}
/* 배관(하수구): 벽을 따라 가로 관 + 이음매 고리 */
function pipeGeo(x0, x1, y, z, r) {
  const L = Math.abs(x1 - x0), out = [];
  const g = new THREE.CylinderGeometry(r, r, L, 10, 1, true); g.rotateZ(Math.PI / 2); g.translate((x0 + x1) / 2, y, z); out.push(g.toNonIndexed());
  for (const xx of [x0 + 0.15, x1 - 0.15]) { const c = new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.12, 10); c.rotateZ(Math.PI / 2); c.translate(xx, y, z); out.push(c.toNonIndexed()); }
  return out;
}

/* 숲·바위 바깥 배치: 카메라(남쪽)와 방 사이를 가리지 않는 자리만 */
function outsideSpots(ctx, { step = 2.3, near = 0.6, far = 9, northClear = 7 } = {}) {
  const { cells, T, R } = ctx; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const k of cells.keys()) { const [x, z] = k.split(',').map(Number); x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  const out = [], has = (i, j) => cells.has(i + ',' + j) || ctx.holes.has(i + ',' + j);
  for (let X = (x0 - 6) * T; X < (x1 + 7) * T; X += step) for (let Z = (z0 - 6) * T; Z < (z1 + 7) * T; Z += step) {
    const x = X + (R() - 0.5) * step * 0.8, z = Z + (R() - 0.5) * step * 0.8, ci = Math.floor(x / T), cj = Math.floor(z / T);
    let dmin = 1e9;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (has(ci + i, cj + j)) { const dx = Math.max((ci + i) * T - x, 0, x - (ci + i + 1) * T), dz = Math.max((cj + j) * T - z, 0, z - (cj + j + 1) * T); dmin = Math.min(dmin, Math.hypot(dx, dz)); }
    if (dmin < near || dmin > far) continue;
    let blocked = false;   // 북쪽(카메라 반대쪽)에 걸을 수 있는 칸이 있으면 나무가 시야를 가린다
    for (let j = 1; j <= northClear && !blocked; j++) for (let i = -1; i <= 1; i++) if (has(ci + i, cj - j)) { blocked = true; break; }
    out.push({ x, z, d: dmin, open: !blocked });
  }
  return out;
}
/* 벽 안쪽 가장자리 자리 (소품용): 방 칸이고 이웃에 통로가 없는 곳 */
function wallSpots(ctx, sides = 'new') {
  const { edges, T, cells } = ctx, out = [];
  for (const e of edges) {
    if (e.hole || e.room < 0 || !sides.includes(e.s)) continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => cells.get((e.x + a) + ',' + (e.z + b))?.room === -1);
    if (nb) continue;
    const dx = e.s === 'w' ? 1 : e.s === 'e' ? -1 : 0, dz = e.s === 'n' ? 1 : e.s === 's' ? -1 : 0;
    out.push({ ...e, ix: e.cx + dx * 0.75, iz: e.cz + dz * 0.75, face: Math.atan2(dx, dz) });
  }
  return out;
}

/* ---------- 배치 (칸 단위; 보스방 id 5, 철문 통로는 보스방 바로 남쪽) ---------- */
const SEWER_LAYOUT = {
  ROOMS: [
    { id: 0, name: '하수구 입구', x: 0, z: 0, w: 5, h: 5, start: [2.2, 3.5], holes: [[4, 1, 1, 3]] },
    { id: 1, name: '배수 회랑', x: -6, z: -10, w: 16, h: 6, holes: [[0, 3, 7, 1], [9, 3, 4, 1], [14, 3, 2, 1]] },
    { id: 2, name: '침전조', x: 14, z: -14, w: 8, h: 10, holes: [[2, 3, 4, 4]], pillars: [[1, 2], [6, 8]] },
    { id: 3, name: '수문 갈림길', x: 8, z: -24, w: 12, h: 6, holes: [[5, 0, 2, 2], [5, 4, 2, 2]] },
    { id: 4, name: '쥐 둥지', x: -3, z: -26, w: 6, h: 8, holes: [[0, 5, 2, 3]] },
    { id: 5, name: '시궁창 왕좌', x: -7, z: -39, w: 12, h: 10, boss: true, holes: [[0, 2, 2, 6], [10, 2, 2, 6]], pillars: [[3, 2], [8, 2]] },
  ],
  HALLS: [
    { x: 1, z: -4, w: 2, h: 4 }, { x: 10, z: -9, w: 4, h: 2 }, { x: 16, z: -18, w: 2, h: 4 }, { x: 3, z: -22, w: 5, h: 2 }, { x: -1, z: -29, w: 2, h: 3, gate: true },
  ],
};
const forestLayout = bog => ({
  ROOMS: [
    { id: 0, name: bog ? '늪 어귀' : '숲길 입구', x: 0, z: 0, w: 6, h: 5, start: [3, 3.5] },
    { id: 1, name: bog ? '물에 잠긴 뜰' : '이끼 낀 뜰', x: -4, z: -11, w: 9, h: 8, holes: bog ? [[1, 1, 3, 3]] : [], pillars: bog ? [] : [[2, 2], [6, 5]] },
    { id: 2, name: bog ? '가라앉은 신전' : '무너진 신전', x: 9, z: -15, w: 9, h: 9, holes: bog ? [[5, 3, 3, 3]] : [], pillars: [[2, 2], [6, 2], [2, 6]] },
    { id: 3, name: bog ? '썩은 뿌리 굴' : '뿌리 얽힌 회랑', x: 8, z: -24, w: 8, h: 6, pillars: [[2, 2], [5, 3]] },
    { id: 4, name: bog ? '마녀의 약초밭' : '덩굴 제단', x: -3, z: -27, w: 6, h: 7 },
    { id: 5, name: bog ? '늪의 심장' : '고목의 심장', x: -7, z: -40, w: 12, h: 10, boss: true, holes: bog ? [[1, 1, 2, 3], [9, 1, 2, 3]] : [], pillars: bog ? [] : [[2, 2], [9, 2], [2, 7], [9, 7]] },
  ],
  HALLS: [
    { x: 2, z: -3, w: 2, h: 3 }, { x: 5, z: -9, w: 4, h: 2 }, { x: 11, z: -18, w: 2, h: 3 }, { x: 3, z: -23, w: 5, h: 2 }, { x: -1, z: -30, w: 2, h: 3, gate: true },
  ],
});
const ICE_LAYOUT = {
  ROOMS: [
    { id: 0, name: '얼어붙은 입구', x: 0, z: 0, w: 5, h: 5, start: [2, 3.2] },
    { id: 1, name: '서리 회랑', x: 9, z: -6, w: 6, h: 10 },
    { id: 2, name: '수정 홀', x: 4, z: -18, w: 12, h: 8, holes: [[4, 3, 3, 2]] },
    { id: 3, name: '빙결 호수', x: -9, z: -20, w: 9, h: 9, lake: [1, 1, 7, 7] },
    { id: 4, name: '얼음 무덤', x: -9, z: -30, w: 8, h: 6 },
    { id: 5, name: '와이번의 둥지', x: -12, z: -44, w: 13, h: 11, boss: true, bossAt: [6.5, 4.5] },
  ],
  HALLS: [
    { x: 5, z: 1, w: 4, h: 2 }, { x: 11, z: -10, w: 2, h: 4 }, { x: 0, z: -16, w: 4, h: 2 }, { x: -6, z: -24, w: 2, h: 4 }, { x: -6, z: -33, w: 2, h: 3, gate: true },
  ],
};
const LAVA_LAYOUT = {
  ROOMS: [
    { id: 0, name: '폐광 입구', x: 0, z: 0, w: 6, h: 5, start: [3, 3.2] },
    { id: 1, name: '광차 갱도', x: -12, z: -8, w: 8, h: 11 },
    { id: 2, name: '용암 대장간', x: -14, z: -22, w: 12, h: 10, holes: [[7, 0, 2, 3], [7, 6, 2, 4]], forge: true },
    { id: 3, name: '불타는 광맥', x: 2, z: -21, w: 9, h: 7, holes: [[3, 0, 3, 1]] },
    { id: 4, name: '녹은 금고', x: 1, z: -31, w: 9, h: 6, holes: [[6, 1, 2, 2]] },
    { id: 5, name: '화염 군주의 용광로', x: -2, z: -45, w: 14, h: 11, boss: true, holes: [[0, 0, 2, 2], [12, 0, 2, 2], [0, 9, 2, 2], [12, 9, 2, 2]], pillars: [[3, 3], [10, 3]] },
  ],
  HALLS: [
    { x: -4, z: 1, w: 4, h: 2 }, { x: -10, z: -12, w: 3, h: 4 }, { x: -2, z: -18, w: 4, h: 2 }, { x: 5, z: -25, w: 2, h: 4 }, { x: 4, z: -34, w: 2, h: 3, gate: true },
  ],
};

/* ---------- 테마 정의 ---------- */
const pick = (R, a) => a[Math.floor(R() * a.length)];
function kitMatOf(id, P) { return (name, base) => name === 'texture' ? themeMat(base, id, P) : null; }

/* 하수구: 젖은 돌 + 물길 + 배관 + 초록 안개 + 물방울 */
function sewerTheme() {
  const P = { tint: '#a9bba6', side: ['#2e4a2a', 0.75, 0.75], wet: 0.45 };
  return {
    id: 'sewer', seed: 1101, layout: SEWER_LAYOUT, torchEvery: 3, matOf: kitMatOf('sewer', P),
    env: { bg: '#0a1510', fog: [13, 31], hemi: ['#9fc8ac', '#1e2a1c', 1.2], moon: ['#bfe8cc', 0.85], pLight: ['#ffd0a0', 8], torch: '#ffaa66',
      grade: { lift: '#2f7a58', gain: '#eef6dc', sat: 1.02, con: 1.12, vig: 0.95, vigCol: '#04120a', bloom: 0.5 }, bloom: [0.5, 0.55, 0.82],
      ambient: [{ kind: 'dust', over: { n: 170, cols: ['#b8e8a0', '#d8ffd0', '#8fd8a8'], glow: 0.45, size: 0.08 } },
        { kind: 'dust', over: { n: 90, size: 0.045, fall: 4.2, sway: 0.02, cols: ['#e0fff4', '#a8e8d0'], yMax: 4.6, glow: 0.5, blink: 0 } }] },
    floor: (r, x, z, R) => { const q = R(); return !r ? (q < 0.3 ? 'floor_tile_small_broken_A' : 'floor_tile_small') : q < 0.07 ? 'floor_tile_big_grate' : q < 0.2 ? 'floor_tile_small_broken_A' : 'floor_tile_small'; },
    wall: (s, R) => { if (s === 's') return 'barrier_column'; const q = R(); return q < 0.22 ? 'wall_arched' : q < 0.3 ? 'wall_cracked' : q < 0.36 && s === 'n' ? 'wall_window_closed' : 'wall'; },
    corner: low => low ? 'column' : 'wall_pillar',
    pillar: () => 'pillar',
    small: R => R() < 0.25 ? 'floor_tile_small_broken_A' : 'floor_tile_small',
    decorate(ctx) {
      const { deco, ob, R, T, g, ROOMS } = ctx;
      // 배관: 북쪽 벽 따라
      const pg = [];
      for (const e of ctx.edges) if (!e.hole && e.s === 'n' && e.n === 'wall' && R() < 0.55) pg.push(...pipeGeo(e.cx - T / 2, e.cx + T / 2, 2.05 + (e.x % 2) * 0.35, e.cz + 0.28, 0.13));
      for (const e of ctx.edges) if (!e.hole && (e.s === 'e' || e.s === 'w') && R() < 0.25) { const c = new THREE.CylinderGeometry(0.11, 0.11, 2.6, 8); c.translate(e.cx + (e.s === 'w' ? 0.25 : -0.25), 1.3, e.cz); pg.push(c.toNonIndexed()); }
      if (pg.length) { const m = new THREE.Mesh(mergeGeometries(pg), new THREE.MeshToonMaterial({ color: '#5d6b4e', gradientMap: GRAD })); m.castShadow = true; m.receiveShadow = true; g.add(m); }
      // 구석 통·나무상자, 쥐 둥지엔 잔해
      for (const w of wallSpots(ctx, 'nw')) {
        if (R() > 0.16) continue;
        const n = pick(R, ['barrel_small_stack', 'barrel_large', 'keg', 'crates_stacked', 'box_stacked']);
        deco.push({ n, x: w.ix, z: w.iz, ry: R() * 6.28, s: 0.85 }); ob(w.ix, w.iz, 0.65);
      }
      for (const r of ROOMS) for (let i = 0; i < 3; i++) deco.push({ n: 'rubble_half', x: (r.x + 0.6 + R() * (r.w - 1.2)) * T, z: (r.z + 0.6 + R() * (r.h - 1.2)) * T, ry: R() * 6, s: 0.16 + R() * 0.1 });
      const b = ROOMS[5]; deco.push({ n: 'barrel_small_stack', x: (b.x + 1.0) * T, z: (b.z + 0.5) * T, ry: 1 }, { n: 'sword_shield_broken', x: (b.x + 3) * T, z: (b.z + 7.5) * T, ry: 0.6 });
      ob((b.x + 1.0) * T, (b.z + 0.5) * T, 0.7);
      // 물: 구덩이 아래 + 바깥 전체 (얕은 수로)
      const water = liquidMat({ deep: '#0a2219', shallow: '#26442e', hi: '#8fc898', flow: [0.02, 0.22], scale: 0.42 });
      ctx.pitMesh = plane(water, -0.32);
      ctx.tick = (dt) => { TU.value += dt; };
    },
    pit: ctx => ctx.pitMesh,
  };
}

/* 숲 속 폐허 (bog = 안개 늪 변형) */
function forestTheme(bog = false) {
  const id = bog ? 'swamp' : 'forest';
  const P = bog ? { tint: '#9aa892', top: ['#4a5a2a', 0.8], side: ['#2a3a1e', 0.8, 0.9], wet: 0.35 } : { tint: '#c4c6ae', top: ['#6a8f3a', 0.72], side: ['#3f6a2a', 0.7, 0.8] };
  return {
    id, seed: bog ? 2207 : 2203, layout: forestLayout(bog), torchEvery: bog ? 3 : 5, matOf: kitMatOf(id, P), needsTown: true,
    env: bog ? { bg: '#16241f', fog: [10, 30], hemi: ['#a8c8b0', '#1c2a1a', 1.3], moon: ['#cfe8d0', 1.0], pLight: ['#ffd8a0', 6], torch: '#c8ff90',
        grade: { lift: '#2f6a5a', gain: '#e8f2d8', sat: 0.95, con: 1.08, vig: 0.9, vigCol: '#06140e', bloom: 0.6 }, bloom: [0.55, 0.6, 0.8],
        ambient: [{ kind: 'firefly', over: { n: 110, cols: ['#c8ff70', '#90ffb0'] } }, { kind: 'dust', over: { n: 140, cols: ['#c8e0c0', '#a0c8b0'], glow: 0.3, size: 0.14, sway: 0.8 } }] }
      : { bg: '#7d9a6c', fog: [22, 50], hemi: ['#f4f0c0', '#3a4a24', 1.45], moon: ['#ffe2a0', 2.1], pLight: ['#ffe8c0', 2.5], torch: '#ffb060',
        grade: { lift: '#4a7a40', gain: '#fff2cc', sat: 1.14, con: 1.06, vig: 0.55, vigCol: '#10200a', bloom: 0.6 }, bloom: [0.55, 0.55, 0.82],
        ambient: [{ kind: 'firefly', over: { n: 90 } }, { kind: 'pollen', over: { n: 160, cols: ['#fff2b8', '#ffe6a0', '#ffffff'], yMax: 5 } }] },
    floor: (r, x, z, R) => { const q = R(); return !r ? (q < 0.5 ? 'floor_dirt_large' : 'floor_dirt_large_rocky') : q < 0.4 ? 'floor_tile_small_weeds_A' : q < 0.62 ? 'floor_tile_small_broken_A' : q < 0.85 ? 'floor_dirt_large' : 'floor_tile_small'; },
    wall: (s, R) => { if (s === 's') return R() < 0.55 ? null : 'barrier_column'; const q = R(); return q < 0.32 ? 'wall_broken' : q < 0.55 ? 'wall_half' : q < 0.68 ? 'wall_cracked' : q < 0.74 ? 'wall_arched' : 'wall'; },
    corner: (low, R) => low ? (R() < 0.5 ? null : 'column') : (R() < 0.5 ? 'column' : 'pillar'),
    pillar: r => r.boss ? 'pillar_decorated' : 'column',
    small: R => { const q = R(); return q < 0.4 ? 'floor_tile_small_weeds_A' : q < 0.7 ? 'floor_tile_small_broken_A' : q < 0.8 ? 'floor_tile_small_decorated' : 'floor_tile_small'; },
    flame: bog ? (fx, t) => fx.loop('magic', t, 7, { color: '#b8ff7a', size: 0.8 }) : null,
    decorate(ctx) {
      const { R, g, T, ROOMS } = ctx;
      const tm = n => townMat(n, id + (/Leaves|Bush|Grass|Fern|Flowers|Vine/.test(n) ? 'L' : ''), null);
      const parts = [];
      // 바깥 숲: 나무(그림자 → 얼룩진 빛) / 카메라 앞은 덤불만
      const trees = {}, M = (x, z, s) => new THREE.Matrix4().compose(v3(x, -0.06, z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), R() * 6.28), v3(s, s * (0.9 + R() * 0.25), s));
      const kinds = bog ? ['Willow', 'Tree5', 'Tree3', 'Pine2'] : ['Tree1', 'Tree2', 'Tree3', 'Tree4', 'Tree5', 'Pine1'];
      for (const s of outsideSpots(ctx, { step: 2.4, near: 0.7, far: 11 })) {
        if (s.open && s.d > 1.2 && R() < 0.9) { const k = pick(R, kinds); const S = sizeOf(k); const sc = S ? (bog && k === 'Willow' ? 7.5 : 6.5 + R() * 3.5) / S.h : 1; (trees[k] ||= []).push(M(s.x, s.z, sc)); }
        else if (s.d < 3.5 && R() < 0.75) parts.push(townPart(pick(R, ['Fern', 'Fern', 'GrassTall', 'Flowers3']), s.x, s.z, 0.6 + R() * 0.6, R() * 6.28));
      }
      for (const [k, list] of Object.entries(trees)) g.add(instTown(k, list, tm));
      // 방 안 가장자리: 고사리·풀·버섯·바위
      for (const w of wallSpots(ctx, 'nsew')) {
        const q = R();
        if (q < 0.4) parts.push(townPart(pick(R, ['Fern', 'GrassTall', 'Fern', 'Flowers3', 'Clover']), w.ix + (R() - 0.5) * 0.6, w.iz + (R() - 0.5) * 0.6, 0.45 + R() * 0.45, R() * 6.28));
        else if (q < 0.5) parts.push(townPart('Mushroom', w.ix, w.iz, 0.3 + R() * 0.25, R() * 6.28));
        else if (q < 0.6 && w.room !== 0 && w.s !== 's') { parts.push(townPart(pick(R, ['Rock1', 'Rock2', 'Rock3']), w.ix, w.iz, 0.7 + R() * 0.5, R() * 6.28)); ctx.ob(w.ix, w.iz, 0.6); }
        if (w.s === 'n' && R() < 0.35) parts.push(townPart(pick(R, ['Vine1', 'Vine4', 'Vine5']), w.cx, w.cz + 0.32, 1.8 + R() * 0.8, 0));
      }
      if (bog) for (const r of ROOMS) for (let i = 0; i < 4; i++) parts.push(townPart('Reed', (r.x + 0.5 + R() * (r.w - 1)) * T, (r.z + 0.5 + R() * (r.h - 1)) * T, 0.8, R() * 6.28));
      // 바닥 잔해·풀 포기
      for (const [k, c] of ctx.cells) { if (c.room < 0 || R() > 0.12) continue; const [x, z] = k.split(',').map(Number); parts.push(townPart(pick(R, ['GrassTall', 'Clover', 'Pebble1']), ctx.C(x) + (R() - 0.5) * 1.6, ctx.C(z) + (R() - 0.5) * 1.6, 0.25 + R() * 0.3, R() * 6.28)); }
      g.add(bakeTown(parts, tm));
      // 빛줄기
      if (!bog) {
        const spots = [];
        for (const r of ROOMS) for (let i = 0; i < (r.boss ? 4 : 2); i++) spots.push([(r.x + 1 + R() * (r.w - 2)) * T, (r.z + 1 + R() * (r.h - 2)) * T, 7 + R() * 2, -0.35, R() * 0.6]);
        g.add(lightShafts(spots, '#fff0b8'));
      }
      // 바닥: 숲 땅 (늪은 물)
      if (bog) ctx.pitMesh = plane(liquidMat({ deep: '#0e2420', shallow: '#33503a', hi: '#a8c890', flow: [0.01, 0.03], scale: 0.3 }), -0.3);
      else {
        const t = groundTex(['#3f5a2a', '#4f6e32', '#34502a', '#5a7a3a', '#6a6a3a']); t.repeat.set(70, 70);
        ctx.pitMesh = plane(new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD }), -0.04); ctx.pitMesh.receiveShadow = true;
      }
      ctx.tick = dt => { TU.value += dt; };
    },
    pit: ctx => ctx.pitMesh,
  };
}

/* 얼음 동굴: 서리 덮인 바닥 + 수정 + 얼음 호수 + 눈 */
function iceTheme() {
  const P = { tint: '#d0e0f2', top: ['#eef6ff', 0.6], topFlat: true, side: ['#dff0ff', 0.45, 0.6], frost: 0.25, rim: [0.12, 0.3, 0.5] };
  return {
    id: 'frost', seed: 3301, layout: ICE_LAYOUT, torchEvery: 3, matOf: kitMatOf('frost', P), needsTown: true,
    env: { bg: '#0b1628', fog: [14, 34], hemi: ['#d4ecff', '#1c2a44', 1.45], moon: ['#dcefff', 1.35], pLight: ['#d8ecff', 6], torch: '#7fd4ff',
      grade: { lift: '#4a86c0', gain: '#eef6ff', sat: 0.96, con: 1.1, vig: 0.82, vigCol: '#081630', bloom: 0.75 }, bloom: [0.7, 0.6, 0.78],
      ambient: [{ kind: 'snow', over: { n: 380, size: 0.07, fall: 0.55, yMax: 7 } }, { kind: 'dust', over: { n: 120, cols: ['#bfe8ff', '#ffffff'], glow: 0.9, size: 0.07, blink: 0.8 } }] },
    floor: (r, x, z, R) => R() < 0.15 ? 'floor_tile_large_rocks' : 'floor_tile_large',
    wall: (s, R) => s === 's' ? 'barrier_column' : R() < 0.15 ? 'wall_cracked' : 'wall',
    flame: (fx, t) => fx.loop('magic', t, 9, { color: '#8fdcff', size: 0.9 }),
    decorate(ctx) {
      const { R, g, T, ROOMS, ob, glows } = ctx;
      const cg = [];
      // 벽 아래 수정 무더기 (일부는 장애물), 바깥 큰 수정
      for (const w of wallSpots(ctx, 'new')) {
        if (R() > 0.3) continue;
        const big = R() < 0.4 && w.room !== 0;
        cg.push(...crystalGeo(R, w.ix, w.iz, big ? 1.2 : 0.7));
        if (big) { ob(w.ix, w.iz, 0.6); if (R() < 0.5) glows.push(v3(w.ix, 1.2, w.iz)); }
      }
      for (const s of outsideSpots(ctx, { step: 3, near: 0.4, far: 5 })) if (s.open && R() < 0.35) cg.push(...crystalGeo(R, s.x, s.z, 1.6 + R() * 1.2));
      const b = ROOMS[5];
      for (const [i, j] of [[2, 2], [10.5, 2], [2, 8.5], [10.5, 8.5]]) { const x = (b.x + i) * T, z = (b.z + j) * T; cg.push(...crystalGeo(R, x, z, 1.9)); ob(x, z, 0.85); glows.push(v3(x, 1.6, z)); }
      const cm = themeMat(new THREE.MeshToonMaterial({ color: '#a6dcff', emissive: '#2a78c0', emissiveIntensity: 0.9, gradientMap: GRAD }), 'frostCrystal', { rim: [0.6, 1.2, 1.8] });
      const cmesh = new THREE.Mesh(mergeGeometries(cg), cm); cmesh.castShadow = true; g.add(cmesh);
      // 서리 바위
      const parts = [];
      for (const w of wallSpots(ctx, 'nw')) if (R() < 0.14 && w.room > 0) { parts.push(townPart(pick(R, ['Rock1', 'Rock2', 'Rock3']), w.ix, w.iz, 0.8 + R() * 0.6, R() * 6.28)); ob(w.ix, w.iz, 0.6); }
      g.add(bakeTown(parts, n => townMat(n, 'frostRock', { tint: '#c8dcf0', top: ['#ffffff', 1.0], frost: 1.0, rim: [0.1, 0.25, 0.4] })));
      // 얼음 호수 (걸을 수 있음)
      const lr = ROOMS.find(r => r.lake);
      if (lr) { const [i, j, w, h] = lr.lake; const m = new THREE.Mesh(new THREE.PlaneGeometry(w * T, h * T), iceLakeMat()); m.rotation.x = -Math.PI / 2; m.position.set((lr.x + i + w / 2) * T, 0.035, (lr.z + j + h / 2) * T); m.renderOrder = 1; g.add(m); }
      for (const r of ROOMS) for (let i = 0; i < 2; i++) ctx.deco.push({ n: 'rubble_half', x: (r.x + 0.6 + R() * (r.w - 1.2)) * T, z: (r.z + 0.6 + R() * (r.h - 1.2)) * T, ry: R() * 6, s: 0.15 });
      ctx.pitMesh = plane(liquidMat({ deep: '#04101e', shallow: '#123a5c', hi: '#bfe6ff', flow: [0.01, 0.02], scale: 0.25 }), -0.34);
      ctx.tick = dt => { TU.value += dt; };
    },
    pit: ctx => ctx.pitMesh,
  };
}

/* 용암 폐광: 현무암 + 용암 균열·강 + 지지목 + 불씨 */
function lavaTheme() {
  const P = { tint: '#6c5f5a', top: ['#2a2220', 0.55], crack: [3.6, 1.05, 0.18], side: ['#1e1614', 0.5, 0.5] };
  return {
    id: 'mine', seed: 4409, layout: LAVA_LAYOUT, torchEvery: 2, matOf: kitMatOf('mine', P), needsTown: true,
    env: { bg: '#1a0805', fog: [13, 33], hemi: ['#7a6078', '#ff6a20', 1.55], moon: ['#ffb27a', 1.0], pLight: ['#ffb070', 7], torch: '#ff8030',
      grade: { lift: '#5a2418', gain: '#fff0d8', sat: 1.16, con: 1.15, vig: 0.95, vigCol: '#1e0500', bloom: 0.95 }, bloom: [0.9, 0.6, 0.74],
      ambient: [{ kind: 'dust', over: { n: 170, size: 0.075, fall: -0.9, sway: 0.6, cols: ['#ff8a30', '#ffc060', '#ff5a10'], yMax: 5.5, glow: 1, blink: 0.6 } },
        { kind: 'dust', over: { n: 120, size: 0.1, fall: 0.25, sway: 0.9, cols: ['#5a4a48', '#7a6a66'], glow: 0, blend: 'normal', yMax: 6 } }] },
    floor: (r, x, z, R) => { const q = R(); return q < 0.45 ? 'floor_dirt_large_rocky' : q < 0.8 ? 'floor_dirt_large' : 'floor_tile_small_broken_A'; },
    wall: (s, R) => { if (s === 's') return 'barrier_column'; const q = R(); return q < 0.22 ? 'wall_cracked' : q < 0.3 ? 'wall_broken' : 'wall'; },
    corner: low => low ? 'column' : 'wall_pillar',
    decorate(ctx) {
      const { R, g, T, ROOMS, ob, glows, deco } = ctx;
      const parts = [];
      // 갱도 지지목 (북쪽 벽, 띄엄띄엄)
      const tg = [];
      for (const w of wallSpots(ctx, 'n')) if (R() < 0.3) {   // 나무 지지틀: 기둥 2 + 들보
        for (const sx of [-0.95, 0.95]) { const b = new THREE.BoxGeometry(0.22, 2.5, 0.22); b.translate(w.cx + sx, 1.25, w.cz + 0.42); tg.push(b.toNonIndexed()); }
        const beam = new THREE.BoxGeometry(2.3, 0.24, 0.26); beam.translate(w.cx, 2.45, w.cz + 0.42); tg.push(beam.toNonIndexed());
      }
      if (tg.length) { const m = new THREE.Mesh(mergeGeometries(tg), new THREE.MeshToonMaterial({ color: '#6a4a30', gradientMap: GRAD })); m.castShadow = true; m.receiveShadow = true; g.add(m); }
      // 바위·광차·통
      for (const w of wallSpots(ctx, 'new')) {
        const q = R();
        if (q < 0.12 && w.room > 0) { parts.push(townPart(pick(R, ['Rock1', 'Rock2', 'Rock3']), w.ix, w.iz, 0.8 + R() * 0.7, R() * 6.28)); ob(w.ix, w.iz, 0.6); }
        else if (q < 0.18) { deco.push({ n: pick(R, ['barrel_large', 'box_stacked', 'crates_stacked', 'keg']), x: w.ix, z: w.iz, ry: R() * 6.28, s: 0.85 }); ob(w.ix, w.iz, 0.6); }
        else if (q < 0.21) { parts.push(townPart('Wheelbarrow', w.ix, w.iz, 0.8, w.face + Math.PI / 2)); ob(w.ix, w.iz, 0.55); }
      }
      // 용암 대장간: 모루·가마솥·장작
      const f = ROOMS.find(r => r.forge);
      if (f) for (const [i, j, n, h] of [[2, 1.2, 'Anvil', 0.75], [4, 1.0, 'Cauldron', 1.0], [1, 3.5, 'Lumber', 0.5], [10.5, 1.2, 'Anvil', 0.75]]) { const x = (f.x + i) * T, z = (f.z + j) * T; parts.push(townPart(n, x, z, h, R() * 0.6)); ob(x, z, 0.6); }
      // 바깥 바위 봉우리
      for (const s of outsideSpots(ctx, { step: 3.2, near: 1.5, far: 8 })) if (s.open && R() < 0.4) parts.push(townPart(pick(R, ['Rock1', 'Rock3']), s.x, s.z, 2 + R() * 3, R() * 6.28, -0.4));
      g.add(bakeTown(parts, n => townMat(n, 'mineTown', /Rock/.test(n) ? { tint: '#5a4e4a', top: ['#2a201e', 0.6], crack: [3.0, 0.8, 0.12] } : { tint: '#a08a7a' })));
      // 용암 구덩이 빛
      const seen = new Set();
      for (const k of ctx.holes) { const [x, z] = k.split(',').map(Number); const kk = Math.floor(x / 2) + ',' + Math.floor(z / 2); if (seen.has(kk)) continue; seen.add(kk); glows.push(v3(ctx.C(x), 0.6, ctx.C(z))); }
      const b = ROOMS[5]; deco.push({ n: 'chest_gold', x: (b.x + 7) * T, z: (b.z + 0.6) * T, ry: 0 }, { n: 'coin_stack_large', x: (b.x + 5.6) * T, z: (b.z + 0.6) * T }, { n: 'coin_stack_medium', x: (b.x + 8.4) * T, z: (b.z + 0.7) * T });
      ob((b.x + 7) * T, (b.z + 0.6) * T, 0.6);
      ctx.pitMesh = plane(liquidMat({ deep: [0.06, 0.018, 0.012], shallow: [2.6, 0.55, 0.08], hi: [4.2, 2.0, 0.5], flow: [0.015, 0.035], scale: 0.3, lava: true }), -0.36);
      ctx.tick = dt => { TU.value += dt; };
    },
    pit: ctx => ctx.pitMesh,
  };
}

const BUILD = { sewer: sewerTheme, forest: () => forestTheme(false), swamp: () => forestTheme(true), mine: lavaTheme, frost: iceTheme };
/** 사냥터 → 테마 (모르는 id 는 null = 기본 지하 묘지) */
export function themeFor(h) {
  const id = new URLSearchParams(location.search).get('dgTheme') || h?.id;
  return BUILD[id] ? BUILD[id]() : null;
}
/** 테마에 필요한 추가 에셋(마을 키트)을 미리 불러온다 */
export async function prepareTheme(th) {
  if (th?.needsTown) { try { await loadTownKit(); } catch (e) { console.warn('[dungeon] town kit for theme', e); } }
}
/* 기본 지하 묘지 환경 (index.js 의 원래 값) */
export const CRYPT_ENV = { bg: '#0d0a12', fog: [17, 36], hemi: ['#a99cd0', '#3a2418', 1.25], moon: ['#c8d0ff', 1.15], pLight: ['#ffb878', 9], torch: '#ff9a48', grade: null, bloom: [0.5, 0.55, 0.82], ambient: [{ kind: 'dust' }] };
