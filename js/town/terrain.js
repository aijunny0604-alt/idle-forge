/* =========================================================
   마을·들판 지형 (하나로 이어진 열린 세계)
   x: 동(+) / 서(-), z: 남(+) / 북(-). 마을은 원점, 동쪽 = 햇살 들판·숲, 서쪽 = 개울가·광산
   - 높이 함수 height(x,z): 마을은 평평, 들판은 완만한 언덕, 가장자리는 높은 산등성이(벽 역할)
   - 지형 = 정점 색칠한 툰 메쉬, 물 = 툰 물결 셰이더, 하늘 = 그라데이션 돔, 풀 = 인스턴스 풀잎(바람)
   풀잎 셰이더는 잘 알려진 "instanced grass blade + vertex wind" 기법을 이 프로젝트용으로 새로 쓴 것.
   ========================================================= */
import * as THREE from 'three';
import { WIND } from './kit.js';

export const WORLD = { minX: -178, maxX: 178, minZ: -68, maxZ: 68 };   // 걸을 수 있는 범위
export const WATER_Y = -0.55;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 값 노이즈 ---------- */
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
export function fbm(x, z) { return vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 7, z * 2.1 - 3) * 0.3 + vnoise(x * 4.3 - 11, z * 4.3 + 5) * 0.15; }

/* ---------- 강·호수·길 ---------- */
export const riverX = z => -30 + Math.sin(z * 0.035) * 6 + Math.sin(z * 0.011 + 1) * 4;
export const LAKE = { x: -122, z: 26, r: 17 };
// 길: 점 목록(폴리라인), 폭
export const ROADS = [
  { w: 3.2, pts: [[0, 0], [20, 1], [44, 0], [70, -4], [100, 2], [130, -6], [160, 0]] },          // 동쪽 큰길
  { w: 3.2, pts: [[0, 0], [-20, 0], [-44, 0], [-70, 5], [-100, 12], [-122, 6], [-150, -10]] },   // 서쪽 큰길 (다리 = 강 건넘)
  { w: 2.6, pts: [[0, 0], [0, -14], [0, -24]] },                                                // 대장간
  { w: 2.2, pts: [[0, 0], [-6, 12], [-14, 22], [-24, 26]] },                                    // 강가 공원
  { w: 2.0, pts: [[-100, 12], [-112, -10], [-128, -26], [-140, -36]] },                         // 광산 굴
  { w: 2.0, pts: [[100, 2], [112, 20], [124, 34]] },                                            // 숲속 공터
];
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
export function roadMask(x, z) {
  let m = 0;
  for (const r of ROADS) for (let i = 1; i < r.pts.length; i++) {
    const d = segDist(x, z, r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1]);
    if (d < r.w + 1.2) m = Math.max(m, 1 - sm(r.w * 0.55, r.w + 1.2, d));
  }
  return m;
}
/** 물 깊이 0..1 (강·호수) */
export function waterMask(x, z) {
  const dr = Math.abs(x - riverX(z));
  const r = 1 - sm(3.6, 7.2, dr);
  const dl = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25);
  const l = 1 - sm(LAKE.r - 4, LAKE.r + 2, dl);
  return Math.max(r, l);
}
export const PLAZA_R = 13;

/* ---------- 높이 ---------- */
export function height(x, z) {
  const rt = Math.hypot(x, z * 1.2);
  const flat = sm(36, 58, rt);                       // 마을 안은 평평
  let h = (fbm(x * 0.025, z * 0.025) - 0.45) * 7 * flat;
  h += (fbm(x * 0.07 + 3, z * 0.07) - 0.5) * 1.2 * flat;
  // 가장자리 산등성이
  h += sm(52, 92, Math.abs(z)) * (14 + fbm(x * 0.05, z * 0.05) * 16);
  h += sm(160, 205, Math.abs(x)) * (18 + fbm(x * 0.04, z * 0.04) * 18);
  // 광산 쪽 바위 언덕 (북서)
  h += Math.max(0, 1 - Math.hypot(x + 140, z + 48) / 30) * 9;
  // 길은 살짝 평평하게
  const rm = roadMask(x, z); h = lerp(h, h * 0.55, rm);
  // 물길 파기
  const w = waterMask(x, z); h = lerp(h, -1.7, sm(0, 1, w));
  return h;
}
/** 경사(대략) — 걸을 수 있는지 */
export function slope(x, z) {
  const e = 0.6; return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
}

/* ---------- 지형 메쉬 ---------- */
const C = {
  grass: new THREE.Color('#8fcf5a'), grass2: new THREE.Color('#5fae4a'), grass3: new THREE.Color('#b8db6a'),
  forest: new THREE.Color('#4f9a48'), dirt: new THREE.Color('#d6b483'), sand: new THREE.Color('#e8d5a2'),
  rock: new THREE.Color('#a9a294'), ridge: new THREE.Color('#78b05a'), bed: new THREE.Color('#6f9c8c'),
};
export function groundColor(x, z, out = new THREE.Color()) {
  const n = fbm(x * 0.08, z * 0.08), n2 = fbm(x * 0.3 + 5, z * 0.3);
  out.copy(C.grass).lerp(C.grass2, sm(0.35, 0.75, n)).lerp(C.grass3, sm(0.62, 0.85, n2) * 0.6);
  if (x > 95) out.lerp(C.forest, sm(95, 130, x) * 0.55);                // 숲은 짙게
  const mine = Math.max(0, 1 - Math.hypot(x + 138, z + 40) / 34);
  if (mine > 0) out.lerp(C.rock, sm(0.1, 0.6, mine));
  const ridge = sm(56, 80, Math.abs(z)) + sm(168, 200, Math.abs(x));
  if (ridge > 0) out.lerp(C.ridge, Math.min(1, ridge) * 0.5);
  const w = waterMask(x, z);
  if (w > 0) out.lerp(C.sand, sm(0.0, 0.35, w)).lerp(C.bed, sm(0.5, 0.95, w));
  const r = roadMask(x, z); if (r > 0) out.lerp(C.dirt, r * 0.9);
  return out;
}
export function buildTerrain() {
  const W = 420, D = 200, sx = 280, sz = 134;
  const g = new THREE.PlaneGeometry(W, D, sx, sz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    groundColor(x, z, c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: groundGrad() }));
  m.receiveShadow = true; m.name = 'terrain';
  // 아주 먼 바닥 (안개 속으로 이어지게)
  const far = new THREE.Mesh(new THREE.RingGeometry(190, 1100, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#86b86a' }));
  far.position.y = 16; far.scale.z = 0.8;
  const grp = new THREE.Group(); grp.add(m, far);
  return grp;
}
function groundGrad() {
  const d = new Uint8Array([150, 200, 240, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

/* ---------- 물 (툰) ---------- */
const WATER_UNI = { uTime: WIND.time, uDeep: { value: new THREE.Color('#2f8fc4') }, uShallow: { value: new THREE.Color('#7fd6e6') }, uFoam: { value: new THREE.Color('#ffffff') }, uSky: { value: new THREE.Color('#cfefff') } };
export function waterMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vW; varying float vEdge;
      attribute float edge;
      #include <fog_pars_vertex>
      void main(){ vEdge = edge; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uDeep, uShallow, uFoam, uSky; varying vec2 vW; varying float vEdge;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float e = clamp(vEdge, 0.0, 1.0);
        vec3 c = mix(uShallow, uDeep, smoothstep(0.15, 0.9, e));
        vec2 q = vW * 0.35 + vec2(uTime * 0.05, uTime * 0.18);
        float w = n(q) * 0.6 + n(q * 2.3 - uTime * 0.12) * 0.4;
        c = mix(c, uSky, step(0.72, w) * 0.35);                       // 툰 반사 띠
        float foam = step(e, 0.16 + sin(uTime * 1.5 + vW.x * 0.8 + vW.y * 0.6) * 0.04);
        c = mix(c, uFoam, foam * 0.85);
        float sp = step(0.985, n(vW * 3.0 + uTime * 0.7)) * (1.0 - foam);  // 반짝임
        c += sp * 0.6;
        gl_FragColor = vec4(c, 0.88);
        #include <fog_fragment>
      }`,
  });
  Object.assign(mat.uniforms, WATER_UNI);
  return mat;
}
export function buildWater() {
  const mat = waterMaterial();
  const g = new THREE.Group();
  // 강: 중심선 따라 띠 (edge 0 = 기슭, 1 = 가운데)
  const zs = [], N = 140;
  for (let i = 0; i <= N; i++) zs.push(-110 + 220 * i / N);
  const cols = 8, pos = [], edge = [], idx = [];
  zs.forEach((z, i) => { for (let k = 0; k <= cols; k++) { const t = k / cols; pos.push(riverX(z) + (t - 0.5) * 13, WATER_Y, z); edge.push(1 - Math.abs(t - 0.5) * 2); } });
  for (let i = 0; i < N; i++) for (let k = 0; k < cols; k++) { const a = i * (cols + 1) + k, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); rg.setIndex(idx);
  g.add(new THREE.Mesh(rg, mat));
  // 호수
  const lg = new THREE.CircleGeometry(LAKE.r + 2.5, 48, 0, Math.PI * 2); lg.rotateX(-Math.PI / 2); lg.scale(1, 1, 1 / 1.25);
  const lp = lg.attributes.position, le = new Float32Array(lp.count);
  for (let i = 0; i < lp.count; i++) le[i] = Math.min(1, (1 - Math.hypot(lp.getX(i), lp.getZ(i) * 1.25) / (LAKE.r + 2.5)) * 2.2);
  lg.setAttribute('edge', new THREE.BufferAttribute(le, 1));
  const lake = new THREE.Mesh(lg, mat); lake.position.set(LAKE.x, WATER_Y, LAKE.z); g.add(lake);
  g.renderOrder = 2;
  return g;
}

/* ---------- 하늘 돔 (그라데이션 + 해 + 노을) ---------- */
export const SKY = { top: { value: new THREE.Color('#4aa3f0') }, mid: { value: new THREE.Color('#9fd3ff') }, hor: { value: new THREE.Color('#fff1d6') }, sunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() }, sunCol: { value: new THREE.Color('#fff4c8') } };
export function buildSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: SKY, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, mid, hor, sunCol; uniform vec3 sunDir; varying vec3 vD;
      void main(){ float y = vD.y;
        vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, y)); c = mix(c, top, smoothstep(0.18, 0.75, y));
        float s = max(dot(normalize(vD), normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 600.0) * 1.2 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m); sky.frustumCulled = false; sky.renderOrder = -10;
  return sky;
}

/* ---------- 풀잎 (인스턴스 + 바람) ---------- */
/** o: { ext:[hx,hz] 범위, h(x,z) 높이, col(x,z,c) 색 } — 따로 떨어진 맵(마을·들판)에서도 쓴다 */
export function buildGrass(count, isFree, o = {}) {
  const HX = o.ext?.[0] ?? 172, HZ = o.ext?.[1] ?? 62, HF = o.h || height, CF = o.col || groundColor;
  // 인스턴스 하나 = 풀잎 3장 다발 (4단 가늘어지는 띠), position.y = 0..1 높이 비율
  const seg = 4, pos = [], idx = [];
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1, ox = Math.cos(a * 1.7) * 0.07, oz = Math.sin(a * 1.3) * 0.07, ca = Math.cos(a), sa = Math.sin(a), h = 0.75 + b * 0.15, base = pos.length / 3;
    for (let i = 0; i <= seg; i++) { const t = i / seg, w = 0.035 * (1 - t * 0.9); pos.push(ox - w * ca, t * h, oz - w * sa, ox + w * ca, t * h, oz + w * sa); }
    for (let i = 0; i < seg; i++) { const a0 = base + i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  }
  const base = new THREE.InstancedBufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); base.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWind: { value: 1 }, uPlayer: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color('#ffffff') } }]),
    fog: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iOff; attribute vec3 iCol; uniform float uTime, uWind; uniform vec3 uPlayer; varying vec3 vC; varying float vT;
      #include <fog_pars_vertex>
      void main(){
        float t = position.y; vT = t; vC = iCol;
        float s = iOff.w; float a = fract(sin(iOff.x*12.9+iOff.z*78.2)*437.5)*6.283;
        vec3 p = vec3(position.x * cos(a) - position.z * sin(a), t * s, position.x * sin(a) + position.z * cos(a));
        vec3 wp = vec3(iOff.x, iOff.y, iOff.z);
        float ph = wp.x * 0.21 + wp.z * 0.17;
        float bend = (sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 3.1 + ph * 2.0) * 0.25 + 0.35) * uWind;
        vec2 push = wp.xz - uPlayer.xz; float pd = length(push);
        vec2 pb = pd < 1.2 ? normalize(push + 0.001) * (1.2 - pd) * 0.9 : vec2(0.0);
        p.x += (bend * 0.35 + pb.x) * t * t * s; p.z += (bend * 0.12 + pb.y) * t * t * s; p.y -= length(pb) * t * 0.3 * s;
        vec4 mvPosition = viewMatrix * vec4(wp + p, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun; varying vec3 vC; varying float vT;
      #include <fog_pars_fragment>
      void main(){ vec3 c = mix(vC * 0.62, vC * 1.18 + vec3(0.05,0.06,0.0), smoothstep(0.0, 1.0, vT)) * uSun; gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  // 덩어리(청크)별 인스턴스 → 절두체 컬링 + 거리 컬링
  const CH = 24, chunks = new Map(), c = new THREE.Color();
  let placed = 0, tries = 0;
  const area = [[-60, 170], [-60, 60]];   // x 범위 [-170..170], z [-60..60]
  while (placed < count && tries < count * 4) {
    tries++;
    const x = (Math.random() * 2 - 1) * HX, z = (Math.random() * 2 - 1) * HZ;
    if (!isFree(x, z)) continue;
    const key = Math.floor(x / CH) + ',' + Math.floor(z / CH);
    let ch = chunks.get(key); if (!ch) chunks.set(key, ch = { off: [], col: [] });
    CF(x, z, c);
    ch.off.push(x, HF(x, z) - 0.03, z, (o.size || 0.28) + Math.random() * 0.32);
    ch.col.push(c.r, c.g, c.b);
    placed++;
  }
  const g = new THREE.Group(); g.name = 'grass';
  for (const [k, ch] of chunks) {
    const geo = base.clone();
    geo.setAttribute('iOff', new THREE.InstancedBufferAttribute(new Float32Array(ch.off), 4));
    geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(ch.col), 3));
    geo.instanceCount = ch.off.length / 4;
    const [cx, cz] = k.split(',').map(Number);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * CH, HF((cx + 0.5) * CH, (cz + 0.5) * CH), (cz + 0.5) * CH), CH * 0.8 + 4);
    const m = new THREE.Mesh(geo, mat); m.userData.center = geo.boundingSphere.center;
    g.add(m);
  }
  g.userData.mat = mat;
  return g;
}
