/* 던전 이펙트: three.quarks(MIT) 파티클 + Kenney Particle Pack(CC0)·three.quarks 예제 플립북 아틀라스(assets/fx)
   - 공용 효과(타격·베기·폭발·동전)는 js/fx.js 의 createFx 월드를 그대로 쓴다
   - 주문 전용 프리셋(불꽃·서리·독·번개·영혼)을 같은 월드에 추가 등록한다
   - 공격 예고(텔레그래프)는 바닥에 눕힌 사각형 + 원/부채꼴/직사각형 진행 셰이더 (가산, 바닥에서 살짝 띄움) */
import * as THREE from 'three';
import {
  ConstantValue, IntervalValue, ColorOverLife, SizeOverLife, ApplyForce, SpeedOverLife, Noise, FrameOverLife, RotationOverLife,
  ConeEmitter, SphereEmitter, CircleEmitter, PiecewiseBezier, Bezier,
} from '../../vendor/three.quarks/three.quarks.module.js';
import { createFx } from '../fx.js';
import { QUALITY } from '../post.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const bz = (a, b, c, d) => new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]);
const lin = (a, b) => bz(a, a + (b - a) / 3, a + (b - a) * 2 / 3, b);
const frames = (a, b) => new FrameOverLife(lin(a, b + 0.99));
const K = { spark: 0, star: 1, flare: 2, light: 3, trace: 4, flame: 5, flame2: 6, fire: 7, smoke: 8, smoke2: 9, magic: 10, ring: 11, twirl: 12, dirt: 13, slash: 14, muzzle: 15 };

function extraPresets(w) {
  const G = w.grad, up = m => new ApplyForce(v3(0, -1, 0), new ConstantValue(m));
  const white = (a = [[1, 0], [1, 0.6], [0, 1]]) => new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], a));
  return {
    // 화염 덩어리(운석 폭발·숨결)
    fireBall: { tex: 'k', tile: K.fire, blend: 'add', life: [0.45, 0.85], speed: [1.5, 4.2], size: [0.7, 1.3], rot: [0, TAU],
      shape: () => new SphereEmitter({ radius: 0.4 }),
      beh: () => [up(-2.2), new SpeedOverLife(bz(1, 0.4, 0.2, 0.1)), new SizeOverLife(bz(0.6, 1.1, 1, 0.4)), new RotationOverLife(new IntervalValue(-2, 2)),
        new ColorOverLife(G([['#fff3b0', 0], ['#ffb040', 0.25], ['#ff5a10', 0.6], ['#5a1000', 1]], [[1, 0], [1, 0.5], [0, 1]]))] },
    fireJet: { tex: 'k', tile: K.flame, blend: 'add', mode: 'stretch', stretch: [0.25, 1], life: [0.35, 0.55], speed: [7, 11], size: [0.5, 0.9],
      shape: () => new ConeEmitter({ radius: 0.15, angle: 0.42 }),
      beh: () => [new SizeOverLife(bz(0.4, 1, 1.4, 1.6)), new SpeedOverLife(bz(1, 0.7, 0.5, 0.3)),
        new ColorOverLife(G([['#fff6c0', 0], ['#ffc040', 0.2], ['#ff5a10', 0.6], ['#601000', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    soot: { tex: 'k', tile: K.smoke, blend: 'normal', life: [0.9, 1.5], speed: [0.6, 1.6], size: [0.8, 1.4], rot: [0, TAU],
      shape: () => new SphereEmitter({ radius: 0.6 }),
      beh: () => [up(-1.2), new SizeOverLife(bz(0.5, 1, 1.3, 1.5)), new RotationOverLife(new IntervalValue(-0.6, 0.6)), new SpeedOverLife(bz(1, 0.4, 0.2, 0.1)),
        new ColorOverLife(G([['#3a2a24', 0], ['#1a1210', 1]], [[0, 0], [0.75, 0.15], [0, 1]]))] },
    emberUp: { tex: 'k', tile: K.light, blend: 'add', life: [0.6, 1.3], speed: [1.5, 4], size: [0.05, 0.1],
      shape: () => new SphereEmitter({ radius: 0.8 }),
      beh: () => [up(-1.5), new Noise(new ConstantValue(1.4), new ConstantValue(0.6), new ConstantValue(0.6), new ConstantValue(0)),
        new ColorOverLife(G([['#fff2b0', 0], ['#ff9030', 0.4], ['#ff3a00', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    // 서리: 얼음 조각(회전 파편) + 냉기 안개 + 눈송이
    iceShard: { tex: 'q2', blend: 'normal', life: [0.5, 0.9], speed: [3, 7], size: [0.14, 0.26], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.3, angle: 1.35 }),
      beh: () => [frames(79, 87), up(9), new RotationOverLife(new IntervalValue(-8, 8))] },
    frostMist: { tex: 'k', tile: K.smoke2, blend: 'add', life: [0.7, 1.2], speed: [2, 5.5], size: [0.9, 1.5], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 0.4, thickness: 1 }),
      beh: () => [new SpeedOverLife(bz(1, 0.3, 0.1, 0)), new SizeOverLife(bz(0.5, 1, 1.2, 1.3)), new RotationOverLife(new IntervalValue(-0.5, 0.5)), white([[0, 0], [0.7, 0.15], [0, 1]])] },
    snow: { tex: 'k', tile: K.star, blend: 'add', life: [0.8, 1.6], speed: [0.1, 0.5], size: [0.08, 0.16], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 3, thickness: 1 }),
      beh: () => [up(-0.6), new RotationOverLife(new IntervalValue(-2, 2)), new SizeOverLife(bz(0, 1.2, 1, 0)), white([[0, 0], [1, 0.2], [0, 1]])] },
    // 독: 짙은 구름 + 거품
    poisonFog: { tex: 'k', tile: K.smoke, blend: 'normal', life: [1.2, 2.0], speed: [0.2, 0.6], size: [1.4, 2.2], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 2.6, thickness: 1 }),
      beh: () => [up(-0.25), new SizeOverLife(bz(0.4, 1, 1.15, 1.25)), new RotationOverLife(new IntervalValue(-0.4, 0.4)), white([[0, 0], [0.55, 0.25], [0.45, 0.7], [0, 1]])] },
    bubble: { tex: 'q1', blend: 'add', life: [0.5, 0.8], speed: [0.3, 0.9], size: [0.25, 0.45], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 2.4, thickness: 1 }),
      beh: () => [frames(46, 54), up(-1), white([[1, 0], [1, 0.6], [0, 1]])] },
    // 번개: 늘어나는 불꽃 + 번쩍
    bolt: { tex: 'k', tile: K.spark, blend: 'add', mode: 'stretch', stretch: [0.08, 1], life: [0.15, 0.3], speed: [6, 12], size: [0.12, 0.22],
      shape: () => new SphereEmitter({ radius: 0.2 }),
      beh: () => [new SpeedOverLife(bz(1, 0.5, 0.2, 0)), white([[1, 0], [1, 0.5], [0, 1]])] },
    // 처치: 영혼이 빠져나감 / 뼈 파편
    soul: { tex: 'k', tile: K.twirl, blend: 'add', life: [0.8, 1.3], speed: [1.2, 2.2], size: [0.5, 0.8], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.3, angle: 0.25 }),
      beh: () => [new RotationOverLife(new IntervalValue(-4, 4)), new SizeOverLife(bz(0.6, 1, 0.8, 0)), white([[0, 0], [0.9, 0.2], [0, 1]])] },
    bone: { tex: 'q2', blend: 'normal', life: [0.6, 1.0], speed: [2.5, 5], size: [0.1, 0.2], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.3, angle: 0.9 }),
      beh: () => [frames(79, 87), up(12), new RotationOverLife(new IntervalValue(-10, 10))] },
    // 전리품 빛줄기(세로 빌보드, 천천히 오름)
    lootRise: { tex: 'k', tile: K.trace, blend: 'add', mode: 'vertical', life: [0.9, 1.3], speed: [0.6, 1.0], size: [0.35, 0.55],
      shape: () => new CircleEmitter({ radius: 0.12, thickness: 1 }),
      beh: () => [new SizeOverLife(bz(0.5, 1, 1, 0.3)), white([[0, 0], [0.9, 0.2], [0, 1]])] },
    // 횃불 불꽃(지속)
    torch: { tex: 'k', tile: K.fire, blend: 'add', life: [0.3, 0.55], speed: [0.5, 1.0], size: [0.28, 0.42], rot: [-0.3, 0.3],
      shape: () => new ConeEmitter({ radius: 0.06, angle: 0.25 }),
      beh: () => [new SizeOverLife(bz(0.6, 1, 0.8, 0.2)), new ColorOverLife(G([['#fff0b0', 0], ['#ffb040', 0.3], ['#ff5010', 0.7], ['#801000', 1]], [[0, 0], [0.8, 0.15], [0.4, 0.6], [0, 1]]))] },
    // 무기 잔상(휘두르는 궤적용 빛 조각)
    trail: { tex: 'k', tile: K.light, blend: 'add', life: [0.15, 0.25], speed: 0, size: [0.25, 0.4],
      beh: () => [new SizeOverLife(bz(1, 0.8, 0.5, 0)), white([[0.9, 0], [0, 1]])] },
  };
}

/* ---------- 텔레그래프(바닥 예고) 셰이더 ---------- */
const TELE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const TELE_FS = `
uniform vec3 uColor; uniform float uProg; uniform float uKind; uniform float uAng; uniform float uAlpha; uniform float uTime;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float a = 0.0;
  if (uKind < 0.5) {               // 원: 테두리 + 안에서 밖으로 차오르는 채움
    float d = length(p); if (d > 1.0) discard;
    float edge = smoothstep(0.86, 0.95, d) * (1.0 - smoothstep(0.97, 1.0, d));
    float fill = step(d, uProg) * (0.22 + 0.25 * smoothstep(uProg - 0.08, uProg, d));
    a = max(edge * 0.95, fill);
  } else if (uKind < 1.5) {        // 부채꼴 (+y 방향이 앞)
    float d = length(p); float ang = abs(atan(p.x, p.y)); if (d > 1.0 || ang > uAng) discard;
    float edge = max(smoothstep(0.9, 0.98, d), smoothstep(uAng - 0.06, uAng, ang));
    float fill = step(d, uProg) * (0.22 + 0.25 * smoothstep(uProg - 0.08, uProg, d));
    a = max(edge * 0.9, fill);
  } else {                         // 직사각형 (뒤→앞으로 차오름)
    float y = vUv.y; float ex = smoothstep(0.88, 0.97, abs(p.x));
    float fill = step(y, uProg) * (0.22 + 0.25 * smoothstep(uProg - 0.06, uProg, y));
    a = max(ex * 0.9, fill);
  }
  a *= uAlpha * (0.85 + 0.15 * sin(uTime * 18.0));
  gl_FragColor = vec4(uColor * a * 1.6, a);
}`;
class Telegraphs {
  constructor(scene) { this.scene = scene; this.pool = []; this.live = []; this.t = 0; }
  _get() {
    let m = this.pool.pop();
    if (!m) {
      m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uProg: { value: 0 }, uKind: { value: 0 }, uAng: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 } },
        vertexShader: TELE_VS, fragmentShader: TELE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 2;
    }
    this.scene.add(m); return m;
  }
  /** shape: {t:'circle',r} | {t:'cone',r,a} | {t:'line',len,w} · at: 중심(원) 또는 시작점 · dir: 방향 각도(y축) */
  add(shape, at, dir, dur, color = '#ff3a2a') {
    const m = this._get(), u = m.material.uniforms;
    u.uColor.value.set(color); u.uProg.value = 0; u.uAlpha.value = 1;
    m.geometry.dispose();
    if (shape.t === 'line') { m.geometry = new THREE.PlaneGeometry(shape.w, shape.len); m.geometry.translate(0, shape.len / 2, 0); u.uKind.value = 2; }
    else { m.geometry = new THREE.PlaneGeometry(2 * shape.r, 2 * shape.r); u.uKind.value = shape.t === 'cone' ? 1 : 0; u.uAng.value = (shape.a || TAU) / 2; }
    m.position.set(at.x, 0.04, at.z);
    m.rotation.set(-Math.PI / 2, 0, dir != null ? dir + Math.PI : 0);   // 평면 +y(앞) → 월드 dir 방향
    const h = { m, t: 0, dur, done: false, cancel: () => { h.done = true; } };
    this.live.push(h); return h;
  }
  update(dt) {
    this.t += dt;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const h = this.live[i], u = h.m.material.uniforms; h.t += dt;
      u.uProg.value = Math.min(1, h.t / h.dur); u.uTime.value = this.t;
      if (h.t > h.dur) u.uAlpha.value = Math.max(0, 1 - (h.t - h.dur) / 0.15);
      if (h.done || h.t > h.dur + 0.15) { this.scene.remove(h.m); this.pool.push(h.m); this.live.splice(i, 1); }
    }
  }
  clear() { for (const h of this.live) this.scene.remove(h.m); this.live.length = 0; }
}

/* ---------- 번개 줄기: 가산 띠 메쉬(지그재그) ---------- */
function boltMesh(a, b, color) {
  const seg = 9, pts = [];
  const d = b.clone().sub(a), len = d.length(), side = v3(-d.z, 0, d.x).normalize();
  for (let i = 0; i <= seg; i++) {
    const k = i / seg, j = i === 0 || i === seg ? 0 : (Math.random() - 0.5) * Math.min(1.2, len * 0.18);
    pts.push(a.clone().lerp(b, k).addScaledVector(side, j).add(v3(0, (Math.random() - 0.5) * 0.3, 0)));
  }
  const pos = [], idx = [], w = 0.09;
  pts.forEach((p, i) => { pos.push(p.x, p.y + w, p.z, p.x, p.y - w, p.z); if (i) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 6; return m;
}

/* ---------- 바닥 장판(얼음·독·화상 자국): Kenney 원 텍스처를 눕힌 것 ---------- */
let _ringTex = null, _halo = null, _splat = null;
function haloTex() {   // 부드러운 원형 광원 (블룸용)
  if (_halo) return _halo;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return (_halo = new THREE.CanvasTexture(c));
}
function splatTex() { return _splat || (_splat = new THREE.TextureLoader().load('assets/fx/kenney_splat07.webp')); }   // Kenney Splat Pack (CC0)
function groundTex() {
  if (_ringTex) return _ringTex;
  _ringTex = new THREE.TextureLoader().load('assets/fx/kenney_fx.webp');
  _ringTex.colorSpace = THREE.SRGBColorSpace;
  _ringTex.repeat.set(0.25, 0.25); _ringTex.offset.set((K.light % 4) * 0.25, 1 - 0.25 - Math.floor(K.light / 4) * 0.25);
  return _ringTex;
}

/* ---------- 검기 궤적(3D 초승달 띠) · 빛기둥 · 충격파 · 별빛 섬광: 직접 만든 셰이더/캔버스 (HDR → 블룸) ---------- */
const ARC_VS = `attribute vec2 aTS; varying vec2 vTS; void main(){ vTS = aTS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const ARC_FS = `uniform vec3 uColor; uniform float uProg, uFade, uMode; varying vec2 vTS;
void main(){
  float t = uMode > 0.5 ? vTS.y : vTS.x, s = uMode > 0.5 ? 1.0 - abs(vTS.x * 2.0 - 1.0) : vTS.y;
  float d = uProg * 1.35 - t;                          // 머리(앞)에서 꼬리까지 거리
  if (d < 0.0 || d > 0.85) discard;
  float tail = pow(1.0 - d / 0.85, 1.4), head = smoothstep(0.0, 0.1, d);
  float ends = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t);   // 양 끝을 깃털처럼 (부채꼴 테두리처럼 안 보이게)
  float inner = smoothstep(0.0, 0.35, s);
  float prof = (0.3 + 0.7 * pow(s, 1.2)) * inner * smoothstep(1.0, 0.93, s) + smoothstep(0.84, 0.95, s) * smoothstep(1.0, 0.96, s) * 1.1;   // 안쪽은 은은히 채우고 바깥 날에 하얀 날선
  float core = smoothstep(0.8, 0.96, s) * smoothstep(0.45, 0.0, d);
  vec3 c = mix(uColor * 3.4, vec3(4.0), clamp(core, 0.0, 1.0));
  float a = clamp(head * tail * ends * prof * 1.15 * uFade, 0.0, 1.0);
  gl_FragColor = vec4(c * a, a);
}`;
const _arcGeo = new Map();
function arcGeo(ang, r0, r1, n = 36) {
  const key = ang.toFixed(2) + r0.toFixed(2);
  if (_arcGeo.has(key)) return _arcGeo.get(key);
  const pos = [], ts = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = -ang / 2 + k * ang;
    for (const [rr, s] of [[r0, 0], [1, 1]]) { pos.push(Math.sin(a) * rr, (s ? 0.06 : -0.06) * (1 - Math.abs(k - 0.5)), Math.cos(a) * rr); ts.push(k, s); }
    if (i) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTS', new THREE.Float32BufferAttribute(ts, 2)); g.setIndex(idx);
  _arcGeo.set(key, g); return g;
}
const PILLAR_FS = `uniform vec3 uColor; uniform float uFade, uTime; varying vec2 vUv;
void main(){
  float y = vUv.y, rays = 0.55 + 0.45 * sin(vUv.x * 37.7 + uTime * 26.0) * sin(vUv.x * 18.8 - uTime * 11.0);
  float a = pow(1.0 - y, 1.4) * (0.5 + 0.5 * rays) * smoothstep(0.0, 0.06, y) * uFade;
  vec3 c = mix(uColor * 2.4, vec3(3.0), pow(1.0 - y, 6.0) * 0.6);
  gl_FragColor = vec4(c * a, a);
}`;
const UV_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
let _star = null;
function starTex() {   // 8갈래 별빛(치명타 섬광)
  if (_star) return _star;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.translate(S / 2, S / 2);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.22); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, S * 0.22, 0, TAU); x.fill();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const L = (i % 2 ? 0.3 : 0.5) * S, wd = i % 2 ? 5 : 9; x.save(); x.rotate(i * Math.PI / 4);
    const gr = x.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(0, -wd); x.lineTo(L, 0); x.lineTo(0, wd); x.fill(); x.restore();
  }
  return (_star = new THREE.CanvasTexture(c));
}
const hdrOf = (color, m) => new THREE.Color(color).multiplyScalar(m);

/* ---------- CC0 플립북 아틀라스 (assets/fx/scout, 출처 CREDITS_scout.md): 흰색+밝기=알파 → 색은 곱해서 ---------- */
const _atl = new Map();
function atlas(name) {
  let t = _atl.get(name);
  if (!t) { t = new THREE.TextureLoader().load('assets/fx/scout/' + name); t.colorSpace = THREE.SRGBColorSpace; _atl.set(name, t); }
  return t;
}
const ATL = {
  burst: ['light_burst_5x5.webp', 5, 5], circle: ['magic_circles_2x2.webp', 2, 2], divine: ['rpg_impact_divine_8x2.webp', 8, 2],
  wave: ['rpg_shockwave_air_8x2.webp', 8, 2], slashA: ['slash_arcs_6x5.webp', 6, 5], earth: ['earth_impact_5x5.webp', 5, 5],
};


export function createDungeonFx(scene) {
  const fx = createFx(scene, { linear: true, lights: Math.max(2, QUALITY.lights + 1) });
  const w = fx.world;
  Object.assign(w.defs, extraPresets(w));
  const tele = new Telegraphs(scene);
  const meshes = [];   // {m, t, dur, tick}
  const addMesh = (m, dur, tick) => { scene.add(m); meshes.push({ m, t: 0, dur, tick }); };
  const api = {
    ...fx, tele,
    loop: (name, pos, rate, o) => w.loop(name, pos, rate, o),
    light: (pos, color, i, dur, dist) => w.light?.(pos, color, i, dur, dist),
    update(dt) {
      fx.update(dt); tele.update(dt);
      for (let i = meshes.length - 1; i >= 0; i--) {
        const e = meshes[i]; e.t += dt; const k = Math.min(1, e.t / e.dur); e.tick(k, dt);
        if (k >= 1) { scene.remove(e.m); if (!e.m.isSprite && !e.m.userData.keepGeo) e.m.geometry.dispose(); e.m.material.dispose(); meshes.splice(i, 1); }
      }
    },
    dispose() { tele.clear(); for (const e of meshes) scene.remove(e.m); fx.dispose(); },



    /** 플립북: kind=ATL 키, from/count=프레임(왼쪽 위부터), flat=바닥에 눕힘. size=월드 크기 */
    flip(kind, pos, size, color = '#ffffff', o = {}) {
      const [file, cols, rows] = ATL[kind], tex = atlas(file).clone();
      tex.repeat.set(1 / cols, 1 / rows);
      const from = o.from || 0, count = o.count || cols * rows, dur = o.dur || 0.4, hdr = o.hdr ?? 2.4;
      const setF = i => { tex.offset.set((i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows); };
      setF(from);
      let m;
      if (o.flat) {
        m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color: hdrOf(color, hdr), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        m.rotation.set(-Math.PI / 2, 0, o.rot ?? Math.random() * TAU); m.position.copy(pos).setY(o.y ?? 0.06);
      } else {
        m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: hdrOf(color, hdr), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: o.depthTest ?? true, toneMapped: false, rotation: o.rot ?? 0 }));
        m.position.copy(pos);
      }
      m.renderOrder = o.order ?? 8; m.scale.set(size, size, size);
      addMesh(m, dur, (k, dt) => {
        if (count > 1) setF(from + Math.min(count - 1, Math.floor(k * count)));
        const g = o.grow ? 1 + (o.grow - 1) * (1 - Math.pow(1 - k, 3)) : 1; m.scale.set(size * g, size * g, size * g);
        if (o.spin) { if (o.flat) m.rotation.z += o.spin * dt; else m.material.rotation += o.spin * dt; }
        const fi = o.fadeIn ? Math.min(1, k / o.fadeIn) : 1, fo = o.hold ? (k < o.hold ? 1 : (1 - k) / (1 - o.hold)) : 1;
        m.material.opacity = fi * fo;
        if (k >= 1) tex.dispose();
      });
      return m;
    },
    /** 얼음 가시: 바닥에서 솟구쳤다가 부서진다 */
    iceSpikes(pos, r = 2.5, n = 10) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfeaff').multiplyScalar(1.6), transparent: true, opacity: 0.92, toneMapped: false });
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, d = i === 0 ? 0 : r * (0.25 + Math.random() * 0.75), h = (i === 0 ? 2.4 : 1.1 + Math.random() * 1.3) * (0.8 + r * 0.08);
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.22 + Math.random() * 0.18, h, 5), mat.clone());
        m.geometry.translate(0, h / 2, 0); m.position.set(pos.x + Math.cos(a) * d, 0, pos.z + Math.sin(a) * d);
        m.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * TAU, (Math.random() - 0.5) * 0.6); m.renderOrder = 5;
        const delay = d / r * 0.12;
        addMesh(m, 1.1, k => {
          const t = k * 1.1 - delay; const up = t <= 0 ? 0 : t < 0.09 ? t / 0.09 * 1.15 : t < 0.15 ? 1.15 - (t - 0.09) / 0.06 * 0.15 : 1;
          m.scale.set(1, Math.max(0.001, up), 1); m.material.opacity = k < 0.8 ? 0.92 : (1 - k) / 0.2 * 0.92;
          if (!m.userData.sh && k > 0.78) { m.userData.sh = 1; w.spawn('iceShard', m.position.clone().setY(h * 0.5), 6, { color: '#e8f6ff' }); }
        });
      }
      w.spawn('frostMist', pos.clone().setY(0.3), 16, { color: '#bfe8ff', radius: r * 0.6, speed: r / 3 });
      w.light?.(pos.clone().setY(1.5), '#9ad8ff', 10, 0.5, r * 3);
    },
    /** 번개 줄기 (하늘 → 땅 등 임의 두 점) */
    bolt(a, b, color = '#fff4c0', dur = 0.25) {
      for (let rep = 0; rep < 2; rep++) { const m = boltMesh(a, b, rep ? '#ffffff' : color); m.material.toneMapped = false; m.material.color.multiplyScalar(rep ? 3 : 2.2); m.scale.set(1, 1, 1); addMesh(m, dur, k => { m.material.opacity = (1 - k) * (k < 0.3 && Math.random() < 0.3 ? 0.2 : 1); }); }
    },
    /** 바닥 마법진: 펼쳐지며 돌다가 사라짐 */
    magicCircle(pos, r, color = '#ffe08a', dur = 0.9, variant) {
      const v = variant ?? Math.floor(Math.random() * 4);
      api.flip('circle', pos, r * 2.4, color, { flat: true, from: v, count: 1, dur, spin: 1.6, grow: 1.25, fadeIn: 0.15, hold: 0.6, hdr: 2.2, y: 0.07 });
      api.flip('circle', pos, r * 1.4, '#ffffff', { flat: true, from: (v + 2) % 4, count: 1, dur: dur * 0.8, spin: -2.6, grow: 1.1, fadeIn: 0.2, hold: 0.5, hdr: 1.6, y: 0.08 });
    },
    /** 3D 검기: 초승달 띠가 한쪽에서 반대쪽으로 쓸고 지나가며 꼬리가 사라진다. kind 'stab' = 앞으로 뻗는 찌르기 */
    arc(pos, dir, size = 2, color = '#ffffff', o = {}) {
      const stab = o.stab, ang = stab ? 0.32 : (o.ang || 2.4);
      const m = new THREE.Mesh(arcGeo(ang, stab ? 0.12 : 0.3), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uProg: { value: 0 }, uFade: { value: 1 }, uMode: { value: stab ? 1 : 0 } },
        vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.userData.keepGeo = true; m.renderOrder = 7;
      m.position.copy(pos).setY(o.y ?? 1.0);
      m.rotation.order = 'YXZ'; m.rotation.set(o.tilt ?? 0, dir, o.roll ?? 0);
      m.scale.set((o.flip ? -1 : 1) * size, 1, size * (stab ? 1.5 : 1));
      const dur = o.dur || (stab ? 0.18 : 0.24), u = m.material.uniforms;
      addMesh(m, dur, k => { u.uProg.value = Math.min(1, k / 0.55); u.uFade.value = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45; });
      return m;
    },
    /** 빛기둥: 바닥에서 솟구쳤다가 가늘어지며 사라짐 */
    pillar(pos, r = 1, h = 9, color = '#ffe08a', dur = 0.6) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, h, 28, 1, true), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uFade: { value: 1 }, uTime: { value: 0 } },
        vertexShader: UV_VS, fragmentShader: PILLAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.geometry.translate(0, h / 2, 0); m.position.copy(pos).setY(0); m.renderOrder = 6;
      const u = m.material.uniforms;
      addMesh(m, dur, (k, dt) => { u.uTime.value += dt; const w = k < 0.12 ? 0.3 + k / 0.12 * 0.9 : 1.2 - (k - 0.12) * 1.2; m.scale.set(w, k < 0.1 ? k / 0.1 : 1, w); u.uFade.value = k < 0.5 ? 1 : (1 - k) / 0.5; });
      w.light?.(pos.clone().setY(2.5), color, 18, dur * 0.8, r * 7);
    },
    /** 충격파 고리: flat=바닥, 아니면 카메라를 보는 고리 */
    shock(pos, r = 2, color = '#ffffff', o = {}) {
      const m = new THREE.Mesh(new THREE.RingGeometry(o.inner ?? 0.82, 1, 64), new THREE.MeshBasicMaterial({ color: hdrOf(color, o.hdr ?? 2.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.position.copy(pos); m.renderOrder = 7;
      if (o.flat !== false) { m.rotation.x = -Math.PI / 2; m.position.y = o.y ?? 0.08; }
      const dur = o.dur || 0.32;
      addMesh(m, dur, k => { if (o.flat === false) m.quaternion.copy(scene.userData.cam?.quaternion || m.quaternion); const e = 1 - Math.pow(1 - k, 3); m.scale.setScalar(Math.max(0.01, r * (0.15 + e))); m.material.opacity = Math.pow(1 - k, 1.6); });
    },
    /** 치명타 섬광: 별빛 스프라이트 + 흰 고리 2겹 + 불꽃 튀김 */
    critBurst(pos, color = '#ffd060', power = 1) {
      const p = pos.clone().setY(1.1), nowT = performance.now();
      if (nowT - (api._lastBurst || 0) < 140) { api.flip('divine', p, 2.2 * power, color, { from: 0, count: 16, dur: 0.35, hdr: 1.6 }); return; }   // 한꺼번에 여러 마리 치명타면 큰 섬광은 하나만
      api._lastBurst = nowT;
      for (const [c, s0, s1, d, rot] of [['#fff2c8', 0.5, 2.4, 0.18, 0], [color, 1.0, 3.6, 0.3, 0.4]]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color: hdrOf(c, 1.5), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, rotation: rot + Math.random() * 0.4 }));
        sp.position.copy(p); sp.renderOrder = 9;
        addMesh(sp, d, k => { const e = 1 - Math.pow(1 - k, 4); sp.scale.setScalar((s0 + (s1 - s0) * e) * power); sp.material.opacity = (1 - k) * (1 - k); sp.material.rotation += 0.02; });
      }
      api.flip('burst', p, 2.4 * power, color, { from: 5, count: 5, dur: 0.24, hdr: 1.5, rot: Math.random() * TAU, depthTest: false });
      api.flip('divine', p, 2.8 * power, color, { from: 0, count: 16, dur: 0.4, hdr: 1.4, depthTest: false, order: 9 });
      api.shock(p, 1.8 * power, '#fff0c0', { flat: false, inner: 0.92, dur: 0.22, hdr: 1.6 });
      api.shock(p, 1.8 * power, color, { flat: true, dur: 0.38 });
      w.spawn('spark', p, Math.round(26 * power), { color: '#fff0b0', speed: 3.2 });
      w.spawn('streak', p, Math.round(10 * power), { color });
    },
    /* --- 무기 휘두름: 베기 초승달(플립북) + 궤적 --- */
    swing(pos, dir, color = '#ffffff', size = 1.6, kind = 'cleave') {
      const fwd = v3(Math.sin(dir), 0, Math.cos(dir));
      const at = pos.clone().addScaledVector(fwd, size * 0.45).setY(1.0);
      if (kind === 'stab' || kind === 'pierce' || kind === 'thrust') {
        api.arc(pos, dir, size * 1.1, color, { stab: true, y: 1.0 }); api.arc(pos, dir, size * 0.9, '#ffffff', { stab: true, y: 1.0, dur: 0.12 });
        for (let i = 0; i < 4; i++) w.spawn('trail', pos.clone().addScaledVector(fwd, 0.6 + i * size * 0.25).setY(1.0), 1, { exact: true, color, size: 1 - i * 0.15 });
        w.spawn('spark', at, 6, { color, speed: 0.7, dir: fwd });
      } else {
        w.spawn('slash', at, 1, { exact: true, size: size * 1.25, color, rot: -dir + Math.PI / 2 });
        const slam = kind === 'slam' || kind === 'smash', flip = (api._flip = !api._flip);
        api.arc(pos, dir, size * 1.05, color, { flip, tilt: slam ? -0.9 : (Math.random() - 0.5) * 0.5, roll: slam ? 0 : (flip ? 0.25 : -0.25), ang: kind === 'whirl' ? 6.2 : slam ? 2.0 : 2.5, y: slam ? 1.3 : 1.0 });
        api.arc(pos, dir, size * 0.8, '#ffffff', { flip, tilt: slam ? -0.9 : 0, roll: slam ? 0 : (flip ? 0.25 : -0.25), ang: 2.1, y: slam ? 1.3 : 1.0, dur: 0.17 });
        const n = kind === 'slam' ? 9 : 6;
        for (let i = 0; i < n; i++) { const a = dir + (i / (n - 1) - 0.5) * (kind === 'slam' ? 2.6 : 2.0); w.spawn('trail', pos.clone().add(v3(Math.sin(a) * size * 0.8, 1.0 - (kind === 'slam' ? i * 0.06 : 0), Math.cos(a) * size * 0.8)), 1, { exact: true, color, size: 1.1 }); }
      }
    },
    /** 타격 지점 반응 (power 0~2) */
    hitAt(pos, color, power = 1, crit = false) {
      const p = pos.clone().setY(1.0);
      fx.hit(p, color, Math.round(6 + power * 8));
      w.spawn('bone', p, Math.round(2 + power * 2), {});
      api.shock(p, 0.9 + power * 0.35, color, { flat: false, inner: 0.86, dur: 0.18, hdr: 1.4 });
      api.flip('burst', p, 1.4 + power * 0.5, color, { from: 0, count: 5, dur: 0.16, hdr: 1.4, rot: Math.random() * TAU });
      if (crit) { fx.impact(p, 1.1 + power * 0.3, '#ffd070'); w.spawn('spikes', p, 1, { exact: true, size: 1.2, color: '#ffe080' }); api.critBurst(pos, '#ffc040', 0.9 + Math.min(power, 2) * 0.25); }
    },
    groundSlam(pos, r, color = '#ffd27a') {
      const p = pos.clone().setY(0.08);
      w.spawn('ringFlat', p, 1, { exact: true, size: r * 1.25, color });
      w.spawn('dustPuff', p, Math.round(8 + r * 4), { color: '#bba892', size: 2.2, speed: 2.2, radius: r * 0.6 });
      w.spawn('debris', p.clone().setY(0.3), Math.round(6 + r * 3), { color: '#8a7a6a', speed: 1.3 });
      w.light?.(p.clone().setY(1), color, 6, 0.3, r * 2.2);
    },
    death(pos, big = false) {
      const p = pos.clone().setY(0.9);
      w.spawn('soul', p, big ? 8 : 3, { color: '#b8a0ff' });
      w.spawn('bone', p, big ? 26 : 10, {});
      w.spawn('poof', p.clone().setY(0.5), big ? 10 : 4, { color: '#8a8090', speed: 1 });
    },
    explode(pos, r = 2.5) {   // 운석·시체 폭발
      const p = pos.clone().setY(0.6);
      w.spawn('fireBall', p, Math.round(14 + r * 6), { radius: r * 0.3 });
      w.spawn('soot', p.clone().setY(1.2), 8, {});
      w.spawn('emberUp', p, 26, {});
      w.spawn('ringFlat', p.clone().setY(0.06), 1, { exact: true, size: r * 1.35, color: '#ff8a3a' });
      w.spawn('flare', p.clone().setY(1.2), 1, { exact: true, size: r * 1.2, color: '#ffd08a' });
      w.light?.(p.clone().setY(1.5), '#ff7a2a', 14, 0.45, r * 3.5);
      api.shock(p.clone().setY(0.08), r * 1.8, '#ffb060', { dur: 0.5 });
    },
    meteor(target, dur, r) {
      // 화면 안에서 떨어지게: 가까운 카메라 기준 대각선 위에서 → 목표 (가속), HDR 코어(블룸) + 불꼬리 + 불티
      const start = target.clone().add(v3(-1.8, 7.5, 2.2));   // 카메라 쪽 위에서 → 화면 안에서 떨어지는 게 보이게
      const trail = w.loop('fireBall', start, 110, { size: 1.0 });
      const core = w.loop('emberUp', start, 60);
      const sm = w.loop('puff', start, 14, { color: '#5a4a44' });
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.6), toneMapped: false }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(3, 1.2, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo.scale.setScalar(2.4); glow.add(halo);
      w.light?.(start, '#ff8a3a', 10, dur, 7);
      addMesh(glow, dur, k => { const p = start.clone().lerp(target, k * k); p.y = Math.max(p.y, 0.3); glow.position.copy(p); trail.move(p); core.move(p); sm.move(p); if (k >= 1) { trail.stop(); core.stop(); sm.stop(); } });
    },
    /** 스킬 착탄: 코어 섬광 → 충격파 → 원소 입자·파편 → 열기 → 그을린 자국(잔상)  (power 0.5~2) */
    skillImpact(pos, r, elem = 'fire', power = 1) {
      const E = { fire: ['#ff6a1a', new THREE.Color(4, 1.6, 0.35)], frost: ['#7ad8ff', new THREE.Color(1.2, 2.6, 4)], poison: ['#6add4a', new THREE.Color(1, 3.2, 0.8)], shock: ['#b07aff', new THREE.Color(2.6, 1.4, 4.2)], holy: ['#ffe28a', new THREE.Color(4, 3.4, 1.6)] }[elem] || ['#ffb040', new THREE.Color(4, 2.4, 0.8)];
      const [col, hdr] = E, g = pos.clone().setY(0.05), c = pos.clone().setY(0.9);
      // 1) 코어: HDR 섬광 스프라이트(블룸) + 플레어 + 가시
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: hdr, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      flash.position.copy(c); addMesh(flash, 0.35, k => { flash.scale.setScalar(r * (1.2 + k * 2.2)); flash.material.opacity = (1 - k) * (1 - k); });
      w.spawn('flare', c, 1, { exact: true, size: r * 2.2, color: '#ffffff' }); w.spawn('flare', c, 1, { exact: true, size: r * 3, color: col });
      w.spawn('spikes', c, 1, { exact: true, size: r * 1.6, color: col });
      w.light?.(c.clone().setY(2), col, 22 * power, 0.45, r * 5);
      // 2) 충격파: 바닥 고리 2겹(흰 → 원소색) + 세운 고리
      w.spawn('ringFlat', g, 1, { exact: true, size: r * 1.5, color: '#ffffff' }); w.spawn('ringFlat', g, 1, { exact: true, size: r * 2.3, color: col });
      w.spawn('ring', c, 1, { exact: true, size: r * 1.2, color: col });
      api.shock(g, r * 1.6, col, { dur: 0.45 }); api.shock(g, r * 1.1, '#ffffff', { dur: 0.28, inner: 0.9 });
      // 원소별 고유 연출 (빛기둥·마법진은 신성만)
      if (elem === 'holy') { if (power >= 0.8) api.pillar(pos, Math.min(1.6, r * 0.45), 7 + power * 3, col, 0.55 + power * 0.15); api.magicCircle(pos, r, col, 0.7 + power * 0.3); }
      else if (elem === 'fire') { api.flip('earth', g, r * 2.6, '#ff8a3a', { flat: true, from: 5, count: 5, dur: 0.6, hdr: 2, y: 0.09 }); w.spawn('fireBall', c.clone().setY(1.6), Math.round(10 * power), { size: r * 0.45, radius: r * 0.25 }); }
      else if (elem === 'frost') api.iceSpikes(pos, r * 0.9, Math.round(7 + r * 2));
      else if (elem === 'shock') { for (let i = 0; i < 3; i++) { const q = pos.clone().add(v3((Math.random() - 0.5) * r, 0, (Math.random() - 0.5) * r)); api.bolt(q.clone().add(v3((Math.random() - 0.5) * 3, 10, (Math.random() - 0.5) * 3)), q.clone().setY(0.1), '#d8b0ff', 0.22 + i * 0.05); } }
      else if (elem === 'poison') { api.flip('wave', g, r * 2.6, col, { flat: true, from: 0, count: 16, dur: 0.7, hdr: 1.2, y: 0.09 }); w.spawn('magic', c, 24, { color: '#9aff6a', radius: r * 0.7 }); }
      // 3) 원소 입자
      if (elem === 'fire') { w.spawn('fireBall', c, Math.round(18 * power), { size: r * 0.5 }); w.spawn('emberUp', c, Math.round(50 * power), { color: '#ffb060', radius: r * 0.5 }); w.spawn('spark', c, Math.round(40 * power), { color: '#ffd080', speed: 2.2 }); }
      else if (elem === 'frost') { w.spawn('iceShard', c, Math.round(36 * power), { color: '#e8f6ff' }); w.spawn('frostMist', c, 18, { color: col, radius: r * 0.4, speed: r / 3 }); w.spawn('spark', c, 30, { color: '#c8f0ff', speed: 2 }); }
      else if (elem === 'poison') { w.spawn('poof', c, 18, { color: col, speed: 1.6 }); w.spawn('magic', c, 30, { color: col, radius: r * 0.6 }); }
      else if (elem === 'shock') { w.spawn('spark', c, Math.round(60 * power), { color: '#e0c8ff', speed: 3 }); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU; api.chain([c.clone().setY(3.5), c.clone().add(v3(Math.cos(a) * r * 0.8, -0.85, Math.sin(a) * r * 0.8))], col); } }
      else { w.spawn('twinkle', c, 40, { color: col, radius: r * 0.7 }); w.spawn('spark', c, 30, { color: '#fff0c0', speed: 2.4 }); }
      // 4) 파편·먼지 + 5) 열기(천천히 오르는 연기)
      w.spawn('debris', c.clone().setY(0.4), Math.round(14 + r * 5 * power), { color: '#6a5a4e', speed: 1.6 });
      w.spawn('dustPuff', g, Math.round(10 + r * 4), { color: '#9a8a7a', size: 2.4, speed: 2.4, radius: r * 0.5 });
      w.spawn('puff', c.clone().setY(1.2), 6, { color: elem === 'frost' ? '#d8ecff' : '#6a5a54' });
      // 6) 잔상: 그을린 자국(Kenney splat 데칼, 서서히 사라짐) + 안쪽 잔불 빛
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: splatTex(), color: elem === 'frost' ? '#7a9ab8' : elem === 'poison' ? '#1e3a16' : '#120806', transparent: true, depthWrite: false, opacity: 0.6 }));
      scorch.rotation.set(-Math.PI / 2, 0, Math.random() * TAU); scorch.position.copy(pos).setY(0.03); scorch.scale.setScalar(r * 1.7); scorch.renderOrder = 1;
      addMesh(scorch, 5, k => { scorch.material.opacity = 0.6 * (k < 0.7 ? 1 : (1 - k) / 0.3); });
      const ember = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), color: hdr.clone().multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      ember.rotation.copy(scorch.rotation); ember.position.copy(pos).setY(0.04); ember.scale.setScalar(r * 1.3); ember.renderOrder = 2;
      addMesh(ember, 1.4, k => { ember.material.opacity = (1 - k) * (1 - k) * 0.55 * (0.8 + Math.sin(k * 40) * 0.2); });
    },
    nova(pos, r, color = '#9ad8ff') {
      const p = pos.clone().setY(0.4);
      w.spawn('iceShard', p, 34, { color: '#e8f6ff' });
      w.spawn('frostMist', p, 22, { color, radius: 0.5, speed: r / 3 });
      w.spawn('ringFlat', p.clone().setY(0.06), 2, { exact: true, size: r * 1.3, color });
      w.spawn('ring', p.clone().setY(1), 1, { exact: true, size: r * 0.9, color: '#ffffff' });
      w.light?.(p.clone().setY(1.2), color, 10, 0.5, r * 3);
    },
    /** 지속 장판: 반환 handle.stop() */
    field(kind, pos, r, dur) {
      const p = pos.clone().setY(0.05), hs = [];
      const color = kind === 'ice' ? '#9ad8ff' : kind === 'poison' ? '#5fe07a' : '#ff7a3a';
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: groundTex(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.copy(p); disc.renderOrder = 1;
      addMesh(disc, dur, k => { disc.material.opacity = (k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1) * 0.55; });
      if (kind === 'ice') hs.push(w.loop('snow', p.clone().setY(0.6), 18, { radius: r * 0.9 }), w.loop('frostMist', p.clone().setY(0.2), 4, { color: '#bfe8ff', radius: r * 0.7, size: 0.8 }));
      if (kind === 'poison') hs.push(w.loop('poisonFog', p.clone().setY(0.6), 9, { color: '#3fae4a', radius: r * 0.8 }), w.loop('bubble', p.clone().setY(0.2), 8, { color: '#8aff7a', radius: r * 0.8 }));
      if (kind === 'fire') hs.push(w.loop('fireBall', p.clone().setY(0.3), 12, { radius: r * 0.7, size: 0.5 }));
      setTimeout(() => hs.forEach(h => h.stop()), dur * 1000);
      return { stop: () => hs.forEach(h => h.stop()) };
    },
    chain(points, color = '#c48bff') {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1].clone().setY(1.1), b = points[i].clone().setY(1.0);
        for (let rep = 0; rep < 2; rep++) {
          const m = boltMesh(a, b, rep ? '#ffffff' : color);
          if (rep) m.scale.setScalar(1);
          addMesh(m, 0.28 + i * 0.03, k => { m.material.opacity = (1 - k) * (rep ? 0.9 : 1); });
        }
        w.spawn('bolt', b, 10, { color });
        w.spawn('zap', b, 1, { exact: true, color, size: 1.3 });
        api.shock(b, 1.2, color, { flat: false, inner: 0.88, dur: 0.2 });
        w.light?.(b, color, 6, 0.2, 4);
      }
    },
    breath(pos, dir, r) {
      const p = pos.clone().setY(1.1), d = v3(Math.sin(dir), -0.05, Math.cos(dir));
      w.spawn('fireJet', p, 26, { dir: d, speed: r / 6.5 });
      w.spawn('emberUp', p.clone().addScaledVector(d, r * 0.5), 6, {});
    },
    ult(target, dur, r) {
      // 하늘에서 떨어지는 불꽃 망치: 빛기둥 + 운석 궤적
      api.meteor(target, dur, r);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, r * 0.4, 16, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      col.position.copy(target).setY(8);
      addMesh(col, dur, k => { col.material.opacity = 0.25 * k; col.scale.x = col.scale.z = 1 - k * 0.6; });
    },
    torch(pos) { return w.loop('torch', pos, 18); },
    lootBeam(pos, color) { return w.loop('lootRise', pos.clone().setY(0.1), 6, { color }); },
    spawnFx(name, pos, n, o) { w.spawn(name, pos, n, o); },
  };
  return api;
}
