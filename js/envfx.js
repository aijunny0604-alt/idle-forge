/* =========================================================
   환경 사실감 보강 (env.js 보조) — 전부 절차적, 외부 에셋 없음
   - 불꽃: 노이즈로 일렁이는 겹 불꽃(가산) / 숯: 갈라진 틈이 깜빡이며 달아오르는 숯불
   - 금속: 몸통은 어둡게, 모서리·윗면은 닳아 반짝이게 (툰 재질에 덧칠)
   - 벽·바닥: 구석 AO(벽과 바닥이 만나는 곳 어둡게) + 얼룩 노이즈
   - 하늘: 그라데이션 + 붓터치 구름 + 먼 지붕 실루엣 (원통 돔, 안개 무시)
   - 그루터기: 골목 모루 받침 (이끼 바위 대신)
   ========================================================= */
import * as THREE from 'three';
import { canvasTex } from './toon.js';

export const ENV_U = { uTime: { value: 0 } };
let _lastT = -1;
/** 매 프레임 한 번만 시간 갱신 (불꽃·숯 메쉬의 onBeforeRender에서 부름) */
export function tickEnvTime() {
  const t = performance.now() / 1000;
  if (t !== _lastT) { _lastT = t; ENV_U.uTime.value = t % 1000; }
}

const NOISE = `
float eHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float eNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eHash(i), eHash(i + vec3(1,0,0)), f.x), mix(eHash(i + vec3(0,1,0)), eHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(eHash(i + vec3(0,0,1)), eHash(i + vec3(1,0,1)), f.x), mix(eHash(i + vec3(0,1,1)), eHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const WPOS_V = s => 'varying vec3 vEWP;\n' + s.replace('#include <project_vertex>', '#include <project_vertex>\n  vEWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');

/* ---------- 불꽃 ---------- */
const FLAME_V = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_F = `
uniform float uTime, uSeed, uInt; uniform vec3 uColA, uColB;
varying vec2 vUv;
${NOISE}
float fbm(vec2 p){ return eNoise(vec3(p, uSeed)) * 0.6 + eNoise(vec3(p * 2.1, uSeed + 3.0)) * 0.3 + eNoise(vec3(p * 4.3, uSeed + 7.0)) * 0.1; }
void main(){
  vec2 uv = vUv;
  float t = uTime * 1.7;
  float n = fbm(vec2(uv.x * 2.6, uv.y * 2.2 - t));
  float n2 = fbm(vec2(uv.x * 5.0 + 1.3, uv.y * 4.0 - t * 1.6));
  float x = uv.x - 0.5 + (n - 0.5) * 0.42 * uv.y;
  float w = mix(0.36, 0.015, pow(uv.y, 0.85));
  float body = 1.0 - smoothstep(w * 0.45, w, abs(x));
  float h = uv.y + (n2 - 0.5) * 0.38 * uv.y;
  float top = 1.0 - smoothstep(0.42, 0.95, h);
  float base = smoothstep(0.0, 0.12, uv.y);
  float a = clamp(body * top * base, 0.0, 1.0);
  a *= 0.75 + 0.5 * n2;
  float core = smoothstep(0.55, 1.0, a) * (1.0 - smoothstep(0.25, 0.7, uv.y));
  vec3 col = mix(uColA, uColB, smoothstep(0.15, 0.8, a));
  col = mix(col, vec3(1.0, 0.95, 0.78), core * 0.75);
  gl_FragColor = vec4(col * a * uInt, 1.0);
}`;
export function flameMaterial(seed, colA = '#e8430c', colB = '#ffb43c', inten = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: ENV_U.uTime, uSeed: { value: seed }, uInt: { value: inten }, uColA: { value: new THREE.Color(colA) }, uColB: { value: new THREE.Color(colB) } },
    vertexShader: FLAME_V, fragmentShader: FLAME_F,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
/** 겹 불꽃: 큰 바깥 불(붉고 흐림) + 가운데 밝은 불 몇 장. list 항목은 world.js가 scale.y·position.y로 일렁임 */
export function noiseFlames(parent, list, cx, cy, cz, spread, n = 6, ring = false, size = 1) {
  for (let i = 0; i < n; i++) {
    const outer = i < 2;
    const h = (outer ? 0.62 + i * 0.08 : 0.4 + (i % 3) * 0.09) * size;
    const wdt = (outer ? 0.5 + spread * 0.8 : 0.3 + (i % 2) * 0.07) * size;
    const geo = new THREE.PlaneGeometry(wdt, h); geo.translate(0, h * 0.42, 0);
    const mat = outer ? flameMaterial(i * 7.3 + 1, '#b8300a', '#ff7a22', 0.55) : flameMaterial(i * 7.3 + 1, '#e8480e', '#ffc048', 0.95);
    const m = new THREE.Mesh(geo, mat);
    m.onBeforeRender = (r, sc, cam) => { tickEnvTime(); m.quaternion.copy(cam.quaternion); };
    m.renderOrder = 2; m.frustumCulled = false;
    if (outer) m.position.set(cx + (i ? 0.05 : -0.05), cy - 0.14, cz);
    else if (ring) { const a = i / n * Math.PI * 2, rr = i % 2 ? spread * 0.7 : spread * 0.25; m.position.set(cx + Math.cos(a) * rr, cy - 0.12, cz + Math.sin(a) * rr); }
    else { const k = (i - 2) / Math.max(1, n - 3); m.position.set(cx - spread * 0.8 + k * spread * 1.6, cy - 0.15, cz + (i % 2) * 0.05); }
    parent.add(m); list.push({ m, ph: Math.random() * 6, base: m.position.y });
  }
}

/* ---------- 숯불 (M_Coal) ---------- */
export function emberize(mat) {
  mat.userData.envTime = true;
  mat.emissiveIntensity = 1;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = ENV_U.uTime;
    sh.vertexShader = WPOS_V(sh.vertexShader);
    sh.fragmentShader = 'uniform float uTime; varying vec3 vEWP;\n' + NOISE + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 q = vEWP * 16.0;
        float cell = eNoise(q);                                   // 숯 덩어리
        float crack = 1.0 - smoothstep(0.0, 0.07, abs(eNoise(q * 2.3 + 4.0) - 0.5));   // 가는 틈
        float heat = eNoise(vec3(vEWP.xz * 2.5, uTime * 0.6));     // 천천히 옮겨 다니는 열기
        float flick = 0.65 + 0.35 * heat + 0.08 * sin(uTime * 6.0 + cell * 12.0);
        float glow = clamp(crack * 0.85 + smoothstep(0.62, 0.9, cell) * 0.4, 0.0, 1.0) * flick;
        diffuseColor.rgb *= mix(0.35, 0.8, cell);
        totalEmissiveRadiance = mix(vec3(0.025, 0.006, 0.0), totalEmissiveRadiance * vec3(1.1, 0.75, 0.6), glow) * 1.2;
        totalEmissiveRadiance += vec3(1.0, 0.7, 0.3) * pow(glow, 4.0) * 0.35;
      }`);
  };
  mat.customProgramCacheKey = () => 'ember';
  return mat;
}

/* ---------- 금속: 어두운 몸통 + 닳은 모서리·윗면 + 차가운 반사 ---------- */
export function metalize(mat, { body = 0.72, edge = 0.5, top = 0.0, spec = 0.35, tint = null } = {}) {
  if (tint) mat.color.set(tint);
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec3 Vv = normalize(vViewPosition);
        vec3 Nn = normalize(normal);
        float fr = pow(1.0 - clamp(dot(Nn, Vv), 0.0, 1.0), 3.0);
        vec3 L = normalize((viewMatrix * vec4(0.35, 0.85, 0.4, 0.0)).xyz);
        float sp = pow(max(dot(Nn, normalize(L + Vv)), 0.0), 36.0);
        float edg = smoothstep(0.08, 0.5, length(fwidth(Nn)));
        float up = smoothstep(0.82, 0.97, dot(Nn, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
        float lum = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
        outgoingLight *= ${body.toFixed(3)};
        outgoingLight += vec3(0.78, 0.82, 0.9) * (sp * ${spec.toFixed(3)} + fr * 0.16 + edg * ${edge.toFixed(3)} * (0.35 + lum) + up * ${top.toFixed(3)} * (0.25 + lum));
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `metal-${body}-${edge}-${top}-${spec}`;
  return mat;
}

/* ---------- 벽·바닥: 구석 AO + 얼룩 ---------- */
export function groundAO(mat, { leftX, backZ, strength = 0.42, grime = 0.12 }) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = WPOS_V(sh.vertexShader);
    sh.fragmentShader = 'varying vec3 vEWP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float dx = vEWP.x - (${leftX.toFixed(3)}), dz = vEWP.z - (${backZ.toFixed(3)});
        float d = min(dx, dz);
        float ao = 1.0;
        if (d > -0.06 && vEWP.y < 2.2) {
          float k = max(d, 0.0) + vEWP.y * 0.9;            // 벽·바닥이 만나는 선에서 0
          float corner = max(dx, 0.0) + max(dz, 0.0);      // 두 벽이 만나는 세로 모서리
          ao = mix(1.0 - ${strength.toFixed(3)}, 1.0, smoothstep(0.0, 0.85, k)) * mix(0.82, 1.0, smoothstep(0.0, 0.7, corner));
        }
        float g = eNoise(vEWP * 1.7);
        diffuseColor.rgb *= ao * (1.0 - ${grime.toFixed(3)} + g * ${(grime * 1.6).toFixed(3)});
      }`);
  };
  mat.customProgramCacheKey = () => `gao-${leftX}-${backZ}-${strength}-${grime}`;
  return mat;
}

/* ---------- 하늘 돔 (골목·공방 공통, 안개 무시) ---------- */
function skyPano() {
  return canvasTex(1024, 512, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h);
    r.addColorStop(0, '#8fb9dc'); r.addColorStop(0.38, '#bcd6e8'); r.addColorStop(0.62, '#ecdfc8'); r.addColorStop(0.78, '#f4dcb8'); r.addColorStop(1, '#e8cda6');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    // 붓터치 구름: 밝은 윗면 + 살짝 그늘진 아랫면, 겹친 타원
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const cloud = (cx, cy, sc) => {
      for (let i = 0; i < 9; i++) {
        const x = cx + (rnd() - 0.5) * 120 * sc, y = cy + (rnd() - 0.5) * 18 * sc, rx = (30 + rnd() * 34) * sc, ry = (12 + rnd() * 12) * sc;
        const gr = g.createRadialGradient(x, y - ry * 0.3, 1, x, y, rx);
        gr.addColorStop(0, 'rgba(255,251,242,.85)'); gr.addColorStop(0.55, 'rgba(250,240,228,.55)'); gr.addColorStop(1, 'rgba(240,226,214,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(196,186,196,.22)'; g.beginPath(); g.ellipse(cx, cy + 10 * sc, 70 * sc, 7 * sc, 0, 0, Math.PI * 2); g.fill();
    };
    for (let i = 0; i < 7; i++) cloud(60 + i * 150 + rnd() * 60, 120 + rnd() * 90, 0.7 + rnd() * 0.6);
    // 먼 지붕 실루엣 두 겹 (뒤: 흐린 푸른 회색, 앞: 따뜻한 갈색 회색)
    const roofs = (base, col, hmin, hmax, wmin, wmax) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h); let x = 0;
      while (x < w) {
        const bw = wmin + rnd() * (wmax - wmin), bh = hmin + rnd() * (hmax - hmin), y = base - bh;
        g.lineTo(x, y + 8); g.lineTo(x + bw * 0.5, y - bw * 0.28); g.lineTo(x + bw, y + 8);
        if (rnd() < 0.4) { const cx = x + bw * (0.2 + rnd() * 0.5); g.lineTo(x + bw, y + 8); g.moveTo(x + bw, y + 8); g.fillRect(cx, y - bw * 0.3 - 10, 6, 18); }
        x += bw * (0.85 + rnd() * 0.2);
      }
      g.lineTo(w, h); g.closePath(); g.fill();
    };
    roofs(h * 0.80, 'rgba(176,170,172,.75)', 10, 40, 40, 90);
    roofs(h * 0.88, 'rgba(150,128,110,.9)', 6, 34, 50, 110);
    g.fillStyle = '#9a8270'; g.fillRect(0, h * 0.9, w, h * 0.1);
  });
}
export function buildSkyDome() {
  const tex = skyPano(); tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 2;
  const geo = new THREE.CylinderGeometry(27, 27, 30, 40, 1, true);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.position.set(0, 9.0, 0); m.renderOrder = -10; m.name = 'skyDome'; m.frustumCulled = false;
  return m;
}
/** 공방 창밖: 하늘 + 구름 + 먼 지붕 */
export function windowSkyTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#a8cbe6'); r.addColorStop(0.65, '#e6eef0'); r.addColorStop(1, '#f6e4c4');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    for (const [x, y, s] of [[34, 34, 1], [92, 50, 0.8], [70, 24, 0.6]]) {
      const gr = g.createRadialGradient(x, y - 4 * s, 1, x, y, 26 * s); gr.addColorStop(0, 'rgba(255,252,246,.9)'); gr.addColorStop(1, 'rgba(255,252,246,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 28 * s, 10 * s, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(160,140,124,.85)'; g.beginPath(); g.moveTo(0, h);
    for (const [x, y] of [[0, 96], [14, 84], [28, 96], [40, 90], [52, 78], [66, 90], [80, 92], [92, 80], [106, 94], [118, 86], [128, 92]]) g.lineTo(x, y);
    g.lineTo(w, h); g.fill();
    g.fillStyle = 'rgba(110,150,90,.9)'; g.beginPath(); g.ellipse(18, h, 36, 18, 0, 0, Math.PI * 2); g.ellipse(100, h + 4, 34, 20, 0, 0, Math.PI * 2); g.fill();
  });
}

/* ---------- 그루터기 (모루 받침) ---------- */
let _bark, _rings;
function barkTex() {
  return _bark || (_bark = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#5e4130'; g.fillRect(0, 0, w, h);
    let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) { const x = rnd() * w, wd = 2 + rnd() * 5; g.fillStyle = rnd() < 0.5 ? 'rgba(40,26,18,.55)' : 'rgba(128,96,70,.35)'; g.fillRect(x, 0, wd, h); }
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(30,20,14,.35)'; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 10, 2); }
  }));
}
function ringsTex() {
  return _rings || (_rings = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c69a68'; g.fillRect(0, 0, w, h);
    for (let r = 60; r > 2; r -= 4 + (r % 3)) { g.strokeStyle = r > 54 ? 'rgba(70,46,30,.9)' : 'rgba(120,80,48,.45)'; g.lineWidth = r > 54 ? 6 : 1.4; g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = 'rgba(60,38,24,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(110, 40); g.moveTo(64, 64); g.lineTo(30, 100); g.stroke();
    g.fillStyle = 'rgba(30,20,16,.28)'; g.beginPath(); g.ellipse(70, 60, 30, 22, 0.3, 0, Math.PI * 2); g.fill();   // 망치질 그을음
  }));
}
export function buildStump(gradientMap, height = 0.5, radius = 0.32) {
  const grp = new THREE.Group(); grp.name = 'stump';
  const side = new THREE.MeshToonMaterial({ map: barkTex(), gradientMap, color: '#ffffff' });
  const topM = new THREE.MeshToonMaterial({ map: ringsTex(), gradientMap });
  const geo = new THREE.CylinderGeometry(radius, radius * 1.14, height, 14, 3);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {   // 울퉁불퉁 + 밑동 퍼짐
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 5 + 1.3) * 0.05 + Math.sin(a * 9) * 0.025 + (y < -height * 0.4 ? 0.1 : 0);
    p.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, [side, topM, topM]); body.position.y = height / 2; body.castShadow = body.receiveShadow = true; grp.add(body);
  // 뿌리 세 갈래
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4, root = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 6), side);
    root.position.set(Math.cos(a) * radius * 1.0, 0.06, Math.sin(a) * radius * 1.0);
    root.lookAt(Math.cos(a) * 2, -0.4, Math.sin(a) * 2); root.rotateX(Math.PI / 2); root.castShadow = true; grp.add(root);
  }
  return grp;
}

/* ---------- 바닥 접지 그림자(물건 밑 동그란 AO) ---------- */
let _blobTex;
export function contactBlob(r, x, z, op = 0.45, sx = 1, sz = 1) {
  _blobTex = _blobTex || canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(20,12,8,1)'); gr.addColorStop(0.5, 'rgba(20,12,8,.55)'); gr.addColorStop(1, 'rgba(20,12,8,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: _blobTex, transparent: true, opacity: op, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.013, z); m.scale.set(sx, sz, 1); m.renderOrder = 1;
  return m;
}
