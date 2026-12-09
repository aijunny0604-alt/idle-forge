/* 분위기(무드) 시스템 — 힐링 게임용 색감·계절·공기 입자
   - MoodGrade: 후처리 색보정(그림자 색·밝은 곳 색·채도·대비·색 비네트). 시간대×계절×날씨로 매 초 부드럽게 바뀜
   - season(): 게임 속 계절 (게임 하루 20분, 계절 하나 = 게임 3일 = 실제 1시간). ?season=winter 로 고정 가능
   - seasonize(mat): 잎·풀·땅 재질에 계절 색(가을 단풍)·눈 덮임(겨울)을 얹는다
   - createAmbient(): 꽃잎·낙엽·눈·꽃가루·반딧불·먼지 입자 (GPU에서만 움직임, CPU 비용 0) */
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const DAY_SEC = 1200;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_KO = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
export const SEASON_ICON = { spring: '🌸', summer: '🌻', autumn: '🍁', winter: '❄️' };
export function season() {
  const o = q.get('season'); if (SEASONS.includes(o)) return o;
  const day = Math.floor(Date.now() / 1000 / DAY_SEC + 0.3);
  return SEASONS[Math.floor(day / 3) % 4];
}

/* ---------- 계절 재질 (공용 uniform 하나로 전체 장면이 같이 바뀜) ---------- */
export const SEASON_U = {
  uRecol: { value: new THREE.Color('#ff8a3a') }, uRecolAmt: { value: 0 },   // 잎 색 바꾸기 (가을 단풍·봄 꽃빛)
  uLeafTint: { value: new THREE.Color('#ffffff') }, uGroundTint: { value: new THREE.Color('#ffffff') },
  uSnow: { value: 0 }, uGRecol: { value: new THREE.Color('#ffffff') }, uGRecolAmt: { value: 0 },
};
export const SEASON_P = {
  spring: { recol: '#ffc4dc', recolAmt: 0.16, leaf: '#f2ffe2', ground: '#f0f6e6', gRecol: '#b8e07a', gRecolAmt: 0.22, snow: 0, particle: 'petal', grass: '#eef8e0' },
  summer: { recol: '#ffffff', recolAmt: 0, leaf: '#e4f8cc', ground: '#eaf2de', gRecol: '#8cc860', gRecolAmt: 0.18, snow: 0, particle: 'pollen', grass: '#e4f4d0' },
  autumn: { recol: '#ff7a2e', recolAmt: 0.78, leaf: '#fff0d8', ground: '#ffffff', gRecol: '#e6b85a', gRecolAmt: 0.55, snow: 0, particle: 'leaf', grass: '#f8dc8c' },
  winter: { recol: '#e8f0f4', recolAmt: 0.35, leaf: '#e4eef2', ground: '#ffffff', gRecol: '#c8d4d8', gRecolAmt: 0.3, snow: 0.82, particle: 'snow', grass: '#f0f6f4' },
};
export function applySeason(s = season()) {
  const P = SEASON_P[s];
  SEASON_U.uRecol.value.set(P.recol); SEASON_U.uRecolAmt.value = P.recolAmt;
  SEASON_U.uLeafTint.value.set(P.leaf); SEASON_U.uGroundTint.value.set(P.ground); SEASON_U.uSnow.value = P.snow;
  SEASON_U.uGRecol.value.set(P.gRecol); SEASON_U.uGRecolAmt.value = P.gRecolAmt;
  return P;
}
/** kind: 'leaf'(잎·덤불·꽃) | 'ground'(땅) | 'roof'(지붕·윗면만 눈) */
export function seasonize(mat, kind = 'leaf') {
  if (!mat || mat.userData.seasoned) return mat;
  mat.userData.seasoned = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, SEASON_U);
    sh.vertexShader = 'varying vec3 vSWN;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { vec4 wn = vec4(objectNormal, 0.0);
        #ifdef USE_INSTANCING
          wn = instanceMatrix * wn;
        #endif
        vSWN = normalize((modelMatrix * wn).xyz); }`);
    sh.fragmentShader = 'varying vec3 vSWN; uniform vec3 uRecol, uLeafTint, uGroundTint, uGRecol; uniform float uRecolAmt, uSnow, uGRecolAmt;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        ${kind === 'leaf' ? `diffuseColor.rgb = mix(diffuseColor.rgb, lum * uRecol * 2.4, uRecolAmt) * uLeafTint;` : kind === 'ground' ? `{ float gr = smoothstep(0.02, 0.12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, lum * uGRecol * 1.75, uGRecolAmt * gr) * uGroundTint; }` : ''}
        float up = smoothstep(${kind === 'leaf' ? '0.15, 0.75' : kind === 'roof' ? '0.3, 0.62' : '0.55, 0.9'}, vSWN.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0) * (0.86 + lum * 0.2), uSnow * up * ${kind === 'roof' ? '0.95' : kind === 'ground' ? '0.88' : '0.7'});
      }`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|season-' + kind;
  mat.needsUpdate = true;
  return mat;
}

/* ---------- 후처리 색보정 ---------- */
export const MoodGradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) },
    uSat: { value: 1 }, uCon: { value: 1 }, uVig: { value: 0.6 }, uVigCol: { value: new THREE.Color('#1a1030') }, uAspect: { value: 1.6 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uLift, uGain, uVigCol; uniform float uSat, uCon, uVig, uAspect; varying vec2 vUv;
    void main(){
      vec4 t = texture2D(tDiffuse, vUv); vec3 c = max(t.rgb, 0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = pow(c / 0.25, vec3(uCon)) * 0.25;                       // 중간톤(선형 0.25) 기준 대비
      float sh = 1.0 - smoothstep(0.0, 0.35, l);                   // 그림자 쪽에만 색을 얹음
      c = c * uGain + uLift * sh * 0.06;
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      float v = smoothstep(0.45, 1.25, length(d)) * uVig;
      c = mix(c, c * uVigCol * 2.2, v);
      gl_FragColor = vec4(c, t.a);
    }`,
};

// 시간대 색감 (lift=그림자 색, gain=전체 곱, vig=비네트 색)
const GRADE = {
  morning: { lift: '#ff9ec0', gain: '#fff1ea', sat: 0.98, con: 0.97, vig: 0.45, vigCol: '#ffd6c8', bloom: 0.32 },
  day:     { lift: '#7fb0ff', gain: '#fffaf2', sat: 0.94, con: 1.0, vig: 0.35, vigCol: '#fff0d0', bloom: 0.2 },
  evening: { lift: '#a070d8', gain: '#ffeedd', sat: 0.98, con: 1.0, vig: 0.6, vigCol: '#8a4a6a', bloom: 0.42 },
  night:   { lift: '#3a5cc8', gain: '#dce4ff', sat: 0.88, con: 1.04, vig: 0.7, vigCol: '#1a2050', bloom: 0.55 },
};
const SEASON_GRADE = {   // 계절이 색감에 얹는 기운
  spring: { gain: '#fff6fa', sat: 1.0 }, summer: { gain: '#fffcf0', sat: 1.02 },
  autumn: { gain: '#fff6ea', sat: 1.0 }, winter: { gain: '#f2f8ff', sat: 0.92 },
};
const TKEYS = [[0.0, 'night'], [0.19, 'night'], [0.26, 'morning'], [0.36, 'day'], [0.64, 'day'], [0.73, 'evening'], [0.81, 'evening'], [0.88, 'night'], [1.0, 'night']];
const _a = new THREE.Color(), _b = new THREE.Color();
/** 시간대(0~1)·계절·날씨 → 색보정 값 */
export function gradeFor(t, s = season(), w = 'sunny') {
  let i = 0; while (i < TKEYS.length - 2 && t > TKEYS[i + 1][0]) i++;
  const [t0, a] = TKEYS[i], [t1, b] = TKEYS[i + 1], k = t1 > t0 ? (t - t0) / (t1 - t0) : 0, A = GRADE[a], B = GRADE[b], SG = SEASON_GRADE[s];
  const mix = key => '#' + _a.set(A[key]).lerp(_b.set(B[key]), k).getHexString();
  const lerpN = key => A[key] + (B[key] - A[key]) * k;
  const g = { lift: mix('lift'), gain: '#' + _a.set(mix('gain')).multiply(_b.set(SG.gain)).getHexString(), sat: lerpN('sat') * SG.sat, con: lerpN('con'), vig: lerpN('vig'), vigCol: mix('vigCol'), bloom: lerpN('bloom'), night: a === 'night' && b === 'night' ? 1 : a === 'night' ? 1 - k : b === 'night' ? k : 0 };
  if (w === 'rain') { g.sat *= 0.82; g.gain = '#' + _a.set(g.gain).multiply(_b.set('#e6eef8')).getHexString(); g.vig += 0.1; }
  else if (w === 'cloudy') { g.sat *= 0.92; }
  return g;
}
// 던전: 차가운 청록 그림자 + 따뜻한 횃불 하이라이트 (아늑한 동굴)
export const DUNGEON_GRADE = { lift: '#3a8ca0', gain: '#fff0dc', sat: 1.14, con: 1.1, vig: 0.85, vigCol: '#1a0e26', bloom: 0.55 };

export function setGrade(pass, g, k = 1) {
  const U = pass.uniforms;
  if (k >= 1) { U.uLift.value.set(g.lift); U.uGain.value.set(g.gain); U.uVigCol.value.set(g.vigCol); U.uSat.value = g.sat; U.uCon.value = g.con; U.uVig.value = g.vig; return; }
  U.uLift.value.lerp(_a.set(g.lift), k); U.uGain.value.lerp(_a.set(g.gain), k); U.uVigCol.value.lerp(_a.set(g.vigCol), k);
  U.uSat.value += (g.sat - U.uSat.value) * k; U.uCon.value += (g.con - U.uCon.value) * k; U.uVig.value += (g.vig - U.uVig.value) * k;
}

/* ---------- 공기 입자 (꽃잎·낙엽·눈·꽃가루·반딧불·먼지) ---------- */
const AMB = {
  petal:   { n: 160, size: 0.16, fall: 0.55, sway: 0.9, spin: 1, blend: 'normal', cols: ['#ffc8dc', '#ffb0cc', '#fff0f4', '#ffd6e6'], yMax: 9, glow: 0 },
  leaf:    { n: 150, size: 0.2, fall: 0.75, sway: 1.1, spin: 1, blend: 'normal', cols: ['#e8752e', '#d4482a', '#f2a93a', '#b8622a', '#f0c04a'], yMax: 10, glow: 0 },
  snow:    { n: 520, size: 0.085, fall: 0.9, sway: 0.45, spin: 0, blend: 'normal', cols: ['#ffffff', '#f2f8ff'], yMax: 11, glow: 0 },
  pollen:  { n: 140, size: 0.06, fall: -0.04, sway: 0.5, spin: 0, blend: 'add', cols: ['#fff2b8', '#ffffff'], yMax: 4, glow: 0.5 },
  firefly: { n: 130, size: 0.3, fall: -0.02, sway: 0.7, spin: 0, blend: 'add', cols: ['#d8ff70', '#fff090', '#b8ff88'], yMax: 2.6, glow: 1, blink: 1 },
  dust:    { n: 200, size: 0.09, fall: -0.03, sway: 0.35, spin: 0, blend: 'add', cols: ['#ffcf90', '#ffe6c0', '#9fd8ff'], yMax: 4, glow: 0.6, blink: 0.4 },
};
export function createAmbient(kind, { box = 34, tier = 1, over = null } = {}) {
  const C = over ? { ...(AMB[kind] || AMB.dust), ...over } : AMB[kind]; if (!C) return null;   // over: 던전 테마용 변형(물방울·불씨 등)
  const n = Math.round(C.n * (tier >= 2 ? 1 : tier === 1 ? 0.75 : 0.45));
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos[i * 3] = Math.random() * box; pos[i * 3 + 1] = Math.random() * C.yMax; pos[i * 3 + 2] = Math.random() * box;
    c.set(C.cols[i % C.cols.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; ph[i] = Math.random() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const U = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uBox: { value: box }, uY: { value: C.yMax }, uFall: { value: C.fall }, uSway: { value: C.sway },
    uSize: { value: C.size }, uSpin: { value: C.spin }, uBlink: { value: C.blink || 0 }, uGlow: { value: C.glow }, uAlpha: { value: 1 }, uPx: { value: innerHeight } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: C.blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true,
    vertexShader: `uniform float uT, uBox, uY, uFall, uSway, uSize, uBlink, uPx; uniform vec3 uC; attribute float ph; varying vec3 vCol; varying float vA, vRot;
      void main(){
        vec3 p = position;
        float t = uT + ph;
        p.y = mod(p.y - uT * uFall * (0.75 + fract(ph * 0.37) * 0.5), uY);
        p.x += sin(t * 0.9) * uSway + sin(t * 0.37) * uSway * 0.6;
        p.z += cos(t * 0.71) * uSway * 0.7;
        p.xz = uC.xz + mod(p.xz - uC.xz + uBox * 0.5, uBox) - uBox * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float edge = smoothstep(0.0, 0.8, p.y) * smoothstep(uY, uY - 1.5, p.y);
        float bl = mix(1.0, 0.25 + 0.75 * pow(0.5 + 0.5 * sin(t * 2.3), 3.0), uBlink);
        vA = edge * bl; vCol = color; vRot = t * 1.7;
        gl_PointSize = uSize * uPx * 0.9 / -mv.z;
      }`,
    fragmentShader: `uniform float uSpin, uGlow, uAlpha; varying vec3 vCol; varying float vA, vRot;
      void main(){
        vec2 d = gl_PointCoord - 0.5;
        if (uSpin > 0.5) { float s = sin(vRot), c = cos(vRot); d = mat2(c, -s, s, c) * d; d.y *= 2.1; }   // 꽃잎·잎: 납작한 타원이 빙글
        float r = length(d) * 2.0;
        float a = uGlow > 0.0 ? pow(max(1.0 - r, 0.0), 1.6) : smoothstep(1.0, 0.7, r);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vCol * (1.0 + uGlow * 0.8), a * vA * uAlpha);
      }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5;
  pts.userData.tick = (dt, center) => { U.uT.value += dt; if (center) U.uC.value.set(center.x, 0, center.z); U.uPx.value = innerHeight; };
  pts.userData.U = U; pts.userData.kind = kind;
  return pts;
}
