/* 애니메 툰 이펙트 빌딩 블록 (던전 전용)
   원칙: 밝은 코어 + 채도 높은 몸통 + 어두운 외곽선, 일반(알파) 블렌딩, 값은 1.0 이하(톤매핑 없음 → 1 넘으면 하얗게 날아감)
        빠르게 튀어나오고(ease-out) 노이즈로 깎여 사라진다(dissolve). 블룸은 코어 색이 임계값(0.86)을 살짝 넘는 정도만.
   참고: REEBOO Stylized VFX Free Sample (MIT, © 2026 REEBOO Labs) 의 vfx_slash.gdshader(스윕 거듭제곱·꼬리 얇아짐·노이즈)와
        vfx_particle.gdshaderinc(Flare 4갈래·erosion+edge_color) 아이디어를 three.js 로 옮겨 다시 짰다. 노이즈 텍스처 = assets/fx/reeboo_noise_soft.png */
import * as THREE from 'three';

const TAU = Math.PI * 2;
let _noise = null;
export function noiseTex() {
  if (_noise) return _noise;
  _noise = new THREE.TextureLoader().load('assets/fx/reeboo_noise_soft.png');
  _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping; _noise.colorSpace = THREE.NoColorSpace;
  return _noise;
}

/* ---------- 팔레트: [코어, 몸통, 외곽선] ---------- */
export const PAL = {
  fire:   ['#ffe3a0', '#ff7a1e', '#5a1206'],
  meteor: ['#ffe8a8', '#ff8a1a', '#4a0e04'],
  frost:  ['#d6f4ff', '#3ea6ff', '#0e2a66'],
  holy:   ['#fff0b4', '#ffb52a', '#6a3206'],
  shock:  ['#eedcff', '#9a5cff', '#24084e'],
  poison: ['#dcff9e', '#4cc83a', '#10340c'],
  steel:  ['#fff4d8', '#ffc864', '#5a2e08'],
  // 2026-12-17: 서리 폭발용 옅은 결정 팔레트(눈밭에서 남색 외곽선이 무겁게 보이지 않게), 운석 구덩이·독 웅덩이·망치
  frostLite: ['#f4fcff', '#a8dcff', '#5a96d0'],
  crater: ['#8a5a3a', '#4a2a1a', '#1e0e08'],
  ember:  ['#ffd890', '#ff6a1a', '#4a0e04'],
  pool:   ['#94d85c', '#3e9a2a', '#143a0e'],
  hammer: ['#ffc878', '#e8701e', '#5a1606'],
};
const _c = new THREE.Color(), _h = { h: 0, s: 0, l: 0 };
/** 임의 색 → [코어, 몸통, 외곽선] (코어는 같은 색조의 아주 밝은 파스텔, 외곽선은 같은 색조의 진한 어둠) */
export function palOf(color) {
  if (Array.isArray(color)) return color;
  if (PAL[color]) return PAL[color];
  _c.set(color).getHSL(_h, THREE.SRGBColorSpace);   // sRGB 기준 HSL (선형으로 재면 몸통이 허옇게 뜬다)
  if (_h.s < 0.15) return PAL.steel;
  const S = THREE.SRGBColorSpace, sat = Math.max(0.75, _h.s);
  const core = new THREE.Color().setHSL(_h.h, 1, 0.86, S);
  const body = new THREE.Color().setHSL(_h.h, sat, Math.min(0.6, Math.max(0.5, _h.l * 0.75)), S);
  const rim = new THREE.Color().setHSL(_h.h, Math.min(1, sat + 0.1), 0.17, S);
  return ['#' + core.getHexString(), '#' + body.getHexString(), '#' + rim.getHexString()];
}
const U3 = p => ({ uCore: { value: new THREE.Color(p[0]) }, uBody: { value: new THREE.Color(p[1]) }, uRim: { value: new THREE.Color(p[2]) } });

const AA = `float aa(float e, float x){ float w = max(fwidth(x) * 0.8, 1e-4); return smoothstep(e - w, e + w, x); }`;

/* ---------- 검기(초승달 띠) : 머리 빠르게→느리게, 꼬리 얇아짐, 끝 뾰족, 노이즈로 깎여 사라짐 ---------- */
export const ARC_VS = `attribute vec2 aTS; varying vec2 vTS; void main(){ vTS = aTS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const ARC_FS = `uniform vec3 uCore, uBody, uRim; uniform float uAge, uMode, uTrail, uWidth, uSeed; uniform sampler2D uNoise; varying vec2 vTS;
${AA}
void main(){
  float stab = step(0.5, uMode);
  float t = mix(vTS.x, vTS.y, stab);
  float s = mix(vTS.y, 1.0 - abs(vTS.x * 2.0 - 1.0), stab);
  float head = pow(clamp(uAge / 0.5, 0.0, 1.0), 0.45) * 1.3;      // REEBOO sweep_power 0.45: 빠른 출발·느린 끝
  float behind = head - t;
  float tr = clamp(1.0 - behind / uTrail, 0.0, 1.0);
  if (behind < 0.0 || tr <= 0.0) discard;
  float tip = pow(clamp(sin(3.14159 * clamp(t, 0.0, 1.0)), 0.0, 1.0), 0.5);
  float W = uWidth * pow(tr, 0.75) * tip * smoothstep(0.0, 0.1, behind);   // 머리·양끝·꼬리 모두 뾰족
  float q = (s - (1.0 - W)) / max(W, 1e-3);
  float n = texture2D(uNoise, vec2(t * 2.2 - uAge * 1.4 + uSeed, s * 0.6)).r;
  float diss = smoothstep(0.45, 1.0, uAge);
  float cut = mix(1.0, n * 1.25, 0.75) * (0.55 + 0.45 * tr) - diss * 1.1;
  float a = aa(0.0, q) * (1.0 - aa(1.0, s)) * aa(0.0, cut);
  if (a < 0.02) discard;
  vec3 c = mix(uRim, uBody, aa(0.2, q));
  c = mix(c, uCore, aa(0.6, q + (n - 0.5) * 0.12));
  c = mix(c, uRim, aa(0.93, q) * 0.9 * (1.0 - stab));            // 바깥 날의 가는 외곽선
  c = mix(c, uRim, 1.0 - aa(0.07, cut));                          // 깎이는 가장자리도 어둡게
  gl_FragColor = vec4(c, a);
}`;
export function arcMaterial(color, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U3(palOf(color)), uAge: { value: 0 }, uMode: { value: o.stab ? 1 : 0 }, uTrail: { value: o.trail ?? 0.7 }, uWidth: { value: o.width ?? 0.62 }, uSeed: { value: Math.random() * 10 }, uNoise: { value: noiseTex() } },
    vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  });
}

/* ---------- 터지는 별/고리(카메라를 보거나 바닥에 눕힘) ----------
   pts=0 → 원, pts>0 → 뾰족한 별(가시 길이 노이즈로 들쭉날쭉). hole 이 자라면서 가운데가 뚫려 고리로 흩어진다. */
const UV_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const BURST_FS = `uniform vec3 uCore, uBody, uRim; uniform float uAge, uPts, uSharp, uInner, uHole, uRimW, uSeed, uJit; uniform sampler2D uNoise; varying vec2 vUv;
${AA}
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
  float an = atan(p.y, p.x) / 6.28318 + 0.5;
  float R = 1.0;
  if (uPts > 0.5) {
    float k = an * uPts, f = fract(k);
    float jit = texture2D(uNoise, vec2(floor(k) / uPts * 3.1 + uSeed, uSeed * 0.37)).r;
    float tri = 1.0 - abs(f * 2.0 - 1.0);
    R = mix(uInner, 1.0, pow(tri, uSharp)) * mix(1.0, 0.55 + 0.6 * jit, uJit);
  }
  float d = r / max(R, 1e-3);
  float n = texture2D(uNoise, vec2(an * 2.0 + uSeed, r * 0.6 - uAge * 0.5)).r;
  float hole = uHole * (0.85 + 0.3 * n);
  float span = max(1.0 - hole, 1e-3);
  float e = min(1.0 - d, d - hole) / span;                         // 가장 가까운 가장자리까지(0=가장자리)
  float diss = smoothstep(0.55, 1.0, uAge);
  float cut = n * 1.2 + 0.1 - diss * 1.25;
  float a = aa(0.0, e) * aa(0.0, cut);
  if (a < 0.02) discard;
  vec3 c = mix(uRim, uBody, aa(uRimW, e));
  c = mix(c, uCore, aa(uRimW + 0.22, e + (n - 0.5) * 0.1));
  c = mix(c, uRim, 1.0 - aa(0.06, cut));
  gl_FragColor = vec4(c, a);
}`;
const _quad = new THREE.PlaneGeometry(1, 1);
export function burstMesh(color, o = {}) {
  const m = new THREE.Mesh(_quad, new THREE.ShaderMaterial({
    uniforms: { ...U3(palOf(color)), uAge: { value: 0 }, uPts: { value: o.pts ?? 6 }, uSharp: { value: o.sharp ?? 2.2 }, uInner: { value: o.inner ?? 0.3 },
      uHole: { value: o.hole0 ?? 0 }, uRimW: { value: o.rimW ?? 0.14 }, uSeed: { value: Math.random() * 10 }, uJit: { value: o.jit ?? 0.6 }, uNoise: { value: noiseTex() } },
    vertexShader: UV_VS, fragmentShader: BURST_FS, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, side: THREE.DoubleSide,
  }));
  m.userData.keepGeo = true; m.renderOrder = o.order ?? 8;
  return m;
}

/* ---------- 빛 띠(기둥·번개): uv.x 가로(가운데 코어), uv.y 세로. 노이즈가 흐르며 깎인다 ---------- */
const BEAM_FS = `uniform vec3 uCore, uBody, uRim; uniform float uAge, uW, uTop, uScroll, uSeed, uDiss; uniform sampler2D uNoise; varying vec2 vUv;
${AA}
void main(){
  float x = abs(vUv.x * 2.0 - 1.0), y = vUv.y;
  float n = texture2D(uNoise, vec2(vUv.x * 0.35 + uSeed, y * 1.6 - uAge * uScroll)).r;
  float W = uW * mix(1.0, 1.0 - y, uTop) * (0.82 + 0.36 * n);
  float e = 1.0 - x / max(W, 1e-3);
  float cut = n * 1.2 + 0.15 - uDiss * 1.3;
  float a = aa(0.0, e) * aa(0.0, cut) * smoothstep(0.0, 0.03, y);
  if (a < 0.02) discard;
  vec3 c = mix(uRim, uBody, aa(0.2, e));
  c = mix(c, uCore, aa(0.55, e));
  c = mix(c, uRim, 1.0 - aa(0.07, cut));
  gl_FragColor = vec4(c, a);
}`;
export function beamMaterial(color, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U3(palOf(color)), uAge: { value: 0 }, uW: { value: 1 }, uTop: { value: o.top ?? 0.6 }, uScroll: { value: o.scroll ?? 3 }, uSeed: { value: Math.random() * 10 }, uDiss: { value: 0 }, uNoise: { value: noiseTex() } },
    vertexShader: UV_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
/** 카메라를 보는 지그재그 띠(번개) 지오메트리: uv.x 가로, uv.y 길이 */
export function zigzagGeo(a, b, cam, width = 0.22, jag = 1) {
  const seg = 10, pts = [], d = b.clone().sub(a), len = d.length();
  const camPos = cam ? cam.position : a.clone().add(new THREE.Vector3(0, 10, 10));
  const side0 = new THREE.Vector3().crossVectors(d, camPos.clone().sub(a)).normalize();
  for (let i = 0; i <= seg; i++) {
    const k = i / seg, j = i === 0 || i === seg ? 0 : (Math.random() - 0.5) * Math.min(1.3, len * 0.16) * jag;
    pts.push(a.clone().lerp(b, k).addScaledVector(side0, j));
  }
  const pos = [], uv = [], idx = [];
  pts.forEach((p, i) => {
    const t = pts[Math.min(seg, i + 1)].clone().sub(pts[Math.max(0, i - 1)]);
    const side = new THREE.Vector3().crossVectors(t, camPos.clone().sub(p)).normalize();
    const w = width * (i === 0 ? 0.6 : i === seg ? 0.9 : 1) * (0.7 + Math.random() * 0.5);
    pos.push(p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
    uv.push(0, i / seg, 1, i / seg);
    if (i) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

/* ---------- 각진 결정(얼음 가시): 면마다 3단 툰 음영 + 뒤집은 껍질 외곽선 ---------- */
const CRYS_VS = `varying vec3 vVP; varying float vH; uniform float uH; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vVP = mv.xyz; vH = position.y / uH; gl_Position = projectionMatrix * mv; }`;
const CRYS_FS = `uniform vec3 uCore, uBody, uRim; uniform float uOpacity; varying vec3 vVP; varying float vH;
void main(){
  vec3 n = normalize(cross(dFdx(vVP), dFdy(vVP)));
  float l = dot(n, normalize(vec3(-0.45, 0.75, 0.5)));
  vec3 c = l > 0.45 ? uCore : l > -0.05 ? uBody : mix(uRim, uBody, 0.45);
  c = mix(c, uCore, smoothstep(0.82, 0.95, vH) * 0.7);           // 끝이 반짝
  gl_FragColor = vec4(c, uOpacity);
}`;
export function crystalMaterial(pal = PAL.frost, h = 1) {
  return new THREE.ShaderMaterial({ uniforms: { ...U3(pal), uOpacity: { value: 1 }, uH: { value: h } }, vertexShader: CRYS_VS, fragmentShader: CRYS_FS, transparent: true });
}

/* ---------- 툰 구체(운석 핵): 가운데 밝고 가장자리로 갈수록 진해짐(3단) ---------- */
const ORB_VS = `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const ORB_FS = `uniform vec3 uCore, uBody, uRim; uniform float uTime; uniform sampler2D uNoise; varying vec3 vN; varying vec3 vV;
void main(){
  float f = dot(normalize(vN), normalize(vV));
  float n = texture2D(uNoise, vN.xy * 0.5 + uTime * 0.8).r;
  float k = f + (n - 0.5) * 0.25;
  vec3 c = k > 0.72 ? uCore : k > 0.35 ? uBody : mix(uRim, uBody, 0.35);
  gl_FragColor = vec4(c, 1.0);
}`;
export function orbMaterial(pal = PAL.meteor) {
  return new THREE.ShaderMaterial({ uniforms: { ...U3(pal), uTime: { value: 0 }, uNoise: { value: noiseTex() } }, vertexShader: ORB_VS, fragmentShader: ORB_FS });
}
/** 뒤집은 껍질 외곽선 재질 */
export function hullMaterial(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
}

/** 바닥에 눕힌 갈라짐 띠(균열·지면 파동): pts = 바닥 위 꺾은선(Vector3), 폭은 시작→끝으로 가늘어짐. uv.x 가로, uv.y 길이 → beamMaterial(top=1) 과 함께 */
export function crackGeo(pts, width = 0.2) {
  const pos = [], uv = [], idx = [], n = pts.length - 1;
  pts.forEach((p, i) => {
    const t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]); t.y = 0; t.normalize();
    const sx = -t.z * width, sz = t.x * width;
    pos.push(p.x + sx, p.y, p.z + sz, p.x - sx, p.y, p.z - sz);
    uv.push(0, i / n, 1, i / n);
    if (i) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export const ease = {
  outExpo: k => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  outBack: k => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  outCubic: k => 1 - Math.pow(1 - k, 3),
};
export { TAU };
