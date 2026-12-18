/* 던전 이펙트: three.quarks(MIT) 파티클 + Kenney Particle Pack(CC0)·three.quarks 예제 플립북 아틀라스(assets/fx)
   - 2026-12-10 애니메 툰 개편: 주문·검기는 vfx_toon.js 의 툰 셰이더(밝은 코어+진한 외곽선, 일반 블렌딩, 1.0 이하)로.
     가산 HDR 겹겹이 쌓던 방식(밝은 들판에서 하얗게 날아감)을 걷어냄. 점광원 세기도 0.4배.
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
import { PAL, palOf, arcMaterial, burstMesh, beamMaterial, zigzagGeo, crackGeo, crystalMaterial, orbMaterial, hullMaterial, ease } from './vfx_toon.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const bz = (a, b, c, d) => new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]);
const lin = (a, b) => bz(a, a + (b - a) / 3, a + (b - a) * 2 / 3, b);
const frames = (a, b) => new FrameOverLife(lin(a, b + 0.99));
const K = { spark: 0, star: 1, flare: 2, light: 3, trace: 4, flame: 5, flame2: 6, fire: 7, smoke: 8, smoke2: 9, magic: 10, ring: 11, twirl: 12, dirt: 13, slash: 14, muzzle: 15 };

function extraPresets(w) {
  const G = w.grad, up = m => new ApplyForce(v3(0, -1, 0), new ConstantValue(m));
  const white = (a = [[1, 0], [1, 0.6], [0, 1]]) => new ColorOverLife(G([['#ffe2b0', 0], ['#ffe2b0', 1]], a));
  return {
    // 화염 덩어리(운석 폭발·숨결·화상): 일반 블렌딩 툰 불꽃 — 크림 코어 → 주황 → 진홍 → 검붉게 (가산으로 하얗게 날아가지 않게)
    fireBall: { tex: 'k', tile: K.fire, blend: 'normal', life: [0.35, 0.6], speed: [1.5, 4.2], size: [0.55, 1.0], rot: [0, TAU], order: 4,
      shape: () => new SphereEmitter({ radius: 0.4 }),
      beh: () => [up(-2.2), new SpeedOverLife(bz(1, 0.35, 0.15, 0.05)), new SizeOverLife(bz(0.5, 1.15, 1, 0.3)), new RotationOverLife(new IntervalValue(-2, 2)),
        new ColorOverLife(G([['#ffe9a8', 0], ['#ff9a2a', 0.18], ['#f0480e', 0.5], ['#8a1a06', 0.8], ['#2a0804', 1]], [[1, 0], [1, 0.55], [0, 1]]))] },
    fireJet: { tex: 'k', tile: K.flame, blend: 'normal', mode: 'stretch', stretch: [0.22, 1], life: [0.3, 0.48], speed: [7, 11], size: [0.45, 0.8], order: 4,
      shape: () => new ConeEmitter({ radius: 0.15, angle: 0.36 }),
      beh: () => [new SizeOverLife(bz(0.4, 1, 1.3, 1.4)), new SpeedOverLife(bz(1, 0.7, 0.5, 0.3)),
        new ColorOverLife(G([['#ffe9a8', 0], ['#ffa030', 0.15], ['#f0480e', 0.45], ['#8a1a06', 0.8], ['#2a0804', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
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
    frostMist: { tex: 'k', tile: K.smoke2, blend: 'normal', life: [0.6, 1.0], speed: [2, 5.5], size: [0.9, 1.5], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 0.4, thickness: 1 }),
      beh: () => [new SpeedOverLife(bz(1, 0.3, 0.1, 0)), new SizeOverLife(bz(0.5, 1, 1.2, 1.3)), new RotationOverLife(new IntervalValue(-0.5, 0.5)), white([[0, 0], [0.45, 0.15], [0, 1]])] },
    snow: { tex: 'k', tile: K.star, blend: 'add', life: [0.8, 1.6], speed: [0.1, 0.5], size: [0.08, 0.16], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 3, thickness: 1 }),
      beh: () => [up(-0.6), new RotationOverLife(new IntervalValue(-2, 2)), new SizeOverLife(bz(0, 1.2, 1, 0)), white([[0, 0], [1, 0.2], [0, 1]])] },
    // 독: 짙은 구름 + 거품
    poisonFog: { tex: 'k', tile: K.smoke, blend: 'normal', life: [1.2, 2.0], speed: [0.2, 0.6], size: [1.4, 2.2], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 2.6, thickness: 1 }),
      beh: () => [up(-0.25), new SizeOverLife(bz(0.4, 1, 1.15, 1.25)), new RotationOverLife(new IntervalValue(-0.4, 0.4)), white([[0, 0], [0.55, 0.25], [0.45, 0.7], [0, 1]])] },
    bubble: { tex: 'q1', blend: 'normal', life: [0.5, 0.8], speed: [0.3, 0.9], size: [0.25, 0.45], rot: [0, TAU],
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
  gl_FragColor = vec4(uColor * a * 1.15, a);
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

/* ---------- 바닥 장판(얼음·독·화상 자국): Kenney 원 텍스처를 눕힌 것 ---------- */
let _ringTex = null, _splat = null;
function splatTex() { return _splat || (_splat = new THREE.TextureLoader().load('assets/fx/kenney_splat07.webp')); }   // Kenney Splat Pack (CC0)
function groundTex() {
  if (_ringTex) return _ringTex;
  _ringTex = new THREE.TextureLoader().load('assets/fx/kenney_fx.webp');
  _ringTex.colorSpace = THREE.SRGBColorSpace;
  _ringTex.repeat.set(0.25, 0.25); _ringTex.offset.set((K.light % 4) * 0.25, 1 - 0.25 - Math.floor(K.light / 4) * 0.25);
  return _ringTex;
}

/* ---------- 검기 초승달 지오메트리 (셰이더는 vfx_toon.js 의 툰 검기) ---------- */
const _arcGeo = new Map();
function arcGeo(ang, r0, n = 36) {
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
const _beamGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const _spikeGeo = new Map();
function spikeGeo(rad, h) {   // 5각 원뿔(밑면이 y=0), 크기별로 재사용
  const key = rad.toFixed(2) + '_' + h.toFixed(2);
  if (!_spikeGeo.has(key)) { const g = new THREE.ConeGeometry(rad, h, 5, 1); g.translate(0, h / 2, 0); _spikeGeo.set(key, g); }
  return _spikeGeo.get(key);
}
const _hullIce = hullMaterial('#2c5c9a'), _hullMeteor = hullMaterial('#3a0a04');   // 얼음 외곽선은 남색 대신 옅은 청색(눈밭에서 무겁지 않게)
/* 바위 파편·망치: 공유 지오메트리/재질 (면마다 3단 툰 음영 + 껍질 외곽선) */
const _rockGeo = new THREE.IcosahedronGeometry(1, 0);
let _rockMats = null;
function rockMats() {
  return _rockMats || (_rockMats = {
    dirt: crystalMaterial(['#d8a878', '#8a5a36', '#3a1e10'], 9), hot: crystalMaterial(['#ffd890', '#ff6a1a', '#5a1206'], 9),
    hull: hullMaterial('#1e0e08'),
  });
}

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
const ELEM_PTS = { fire: [9, 1.6, 0.42], frost: [8, 3.2, 0.22], holy: [8, 3.6, 0.2], shock: [7, 2.6, 0.18], poison: [7, 0.7, 0.55] };   // [가시 수, 뾰족함, 안쪽 반지름]

export function createDungeonFx(scene) {
  const fx = createFx(scene, { linear: true, lights: Math.max(2, QUALITY.lights + 1) });
  const w = fx.world;
  Object.assign(w.defs, extraPresets(w));
  const tele = new Telegraphs(scene);
  const meshes = [];   // {m, t, dur, tick}
  // 동시에 떠 있는 메시 효과 상한(품질 단계별). 넘치면 가장 오래된 것부터 바로 끝냄 → 스킬 연타 때 프레임 급락 방지
  const MESH_CAP = () => [48, 80, 120][QUALITY.tier] ?? 80;
  const addMesh = (m, dur, tick) => {
    scene.add(m); meshes.push({ m, t: 0, dur, tick });
    for (let i = 0, over = meshes.length - MESH_CAP(); over > 0 && i < meshes.length; i++) if (meshes[i].t < meshes[i].dur) { meshes[i].t = meshes[i].dur; over--; }
  };
  // 폭발(burst) 메시 풀: 셰이더 재질을 매번 새로 만들지 않고 유니폼만 바꿔 다시 씀
  const _bpool = [];
  function takeBurst(color, o) {
    const dt = o.depthTest ?? true, i = _bpool.findIndex(m => m.material.depthTest === dt);
    if (i < 0) { const m = burstMesh(color, o); m.userData.pool = 'burst'; return m; }
    const m = _bpool.splice(i, 1)[0], u = m.material.uniforms, p = palOf(color);
    u.uCore.value.set(p[0]); u.uBody.value.set(p[1]); u.uRim.value.set(p[2]);
    u.uAge.value = 0; u.uPts.value = o.pts ?? 6; u.uSharp.value = o.sharp ?? 2.2; u.uInner.value = o.inner ?? 0.3; u.uHole.value = o.hole0 ?? 0;
    u.uRimW.value = o.rimW ?? 0.14; u.uSeed.value = Math.random() * 10; u.uJit.value = o.jit ?? 0.6;
    m.renderOrder = o.order ?? 8; m.rotation.set(0, 0, 0); m.scale.setScalar(1);
    return m;
  }
  const cam = () => scene.userData.cam;
  // 점광원은 밝은 들판 전체를 하얗게 띄우므로 절반 이하로만
  const light = (pos, color, i, dur, dist) => w.light?.(pos, color, i * 0.4, dur, dist);
  // 같은 자리에 같은 효과가 겹쳐 쌓이지 않게 (예: 냉기 폭발 + 착탄 둘 다 얼음 가시를 부를 때)
  const _recent = {};
  const dup = (key, pos, ms = 90, d = 1.2) => { const t = performance.now(), r = _recent[key]; if (r && t - r.t < ms && r.p.distanceTo(pos) < d) return true; _recent[key] = { t, p: pos.clone() }; return false; };

  /** 툰 별/원 폭발. size=지름(월드). o: pts, sharp, inner, jit, dur, flat, y, rot, spin, g0(시작 크기 비), pop(튀어나오는 비율), hole0/hole1/holeAt, drift, rimW, depthTest, order */
  function burst(pos, size, color, o = {}) {
    const m = takeBurst(color, o), u = m.material.uniforms, dur = o.dur ?? 0.3, rot = o.rot ?? Math.random() * TAU;
    const g0 = o.g0 ?? 0.3, pop = o.pop ?? 0.3, h0 = o.hole0 ?? 0, h1 = o.hole1 ?? 0.94, hAt = o.holeAt ?? 0.3, drift = o.drift ?? 0.15;
    m.position.copy(pos);
    if (o.flat) { m.rotation.set(-Math.PI / 2, 0, rot); m.position.y = o.y ?? 0.07; }
    addMesh(m, dur, k => {
      if (!o.flat) { const c = cam(); if (c) m.quaternion.copy(c.quaternion); m.rotateZ(rot + (o.spin || 0) * k); }
      else if (o.spin) m.rotation.z = rot + o.spin * k;
      m.scale.setScalar(Math.max(0.001, size * (g0 + (1 - g0) * ease.outExpo(Math.min(1, k / pop))) * (1 + drift * k)));
      u.uAge.value = k;
      u.uHole.value = h0 + (h1 - h0) * Math.pow(Math.max(0, (k - hAt) / (1 - hAt)), 0.8);
    });
    return m;
  }
  /** 툰 충격파 고리 (가운데가 뚫린 원이 퍼지며 얇아짐) */
  function ring(pos, r, color, o = {}) {
    return burst(pos, r * 2, color, { pts: 0, flat: o.flat !== false, y: o.y, dur: o.dur ?? 0.32, g0: o.g0 ?? 0.2, pop: o.pop ?? 0.75, hole0: o.hole0 ?? 0.72, hole1: 0.985, holeAt: 0.05, drift: 0.05, rimW: o.rimW ?? 0.24, rot: 0, order: o.order ?? 7 });
  }
  /** REEBOO 'Flare' 처럼 가는 4갈래 섬광 + 뾰족한 별: 타격 스파크 */
  function spark(pos, size, color, o = {}) {
    burst(pos, size, color, { pts: o.pts ?? 5, sharp: 1.8, inner: 0.36, jit: 0.6, dur: o.dur ?? 0.2, g0: 0.25, pop: 0.28, holeAt: 0.25, rimW: 0.17, depthTest: false, order: 9 });
    burst(pos, size * 1.25, color, { pts: 4, sharp: 8, inner: 0.07, jit: 0.2, dur: (o.dur ?? 0.2) * 0.6, g0: 0.5, pop: 0.2, holeAt: 0.35, hole1: 0.5, rimW: 0.3, depthTest: false, order: 9 });
  }

  const api = {
    ...fx, tele, burst, ring,
    loop: (name, pos, rate, o) => w.loop(name, pos, rate, o),
    light,
    update(dt) {
      fx.update(dt); tele.update(dt);
      for (let i = meshes.length - 1; i >= 0; i--) {
        const e = meshes[i]; e.t += dt; const k = Math.min(1, e.t / e.dur); e.tick(k, dt);
        if (k >= 1 && e.m.userData.pool === 'burst' && _bpool.length < 48) { scene.remove(e.m); _bpool.push(e.m); meshes.splice(i, 1); continue; }
        if (k >= 1) { scene.remove(e.m); if (!e.m.isSprite && !e.m.userData.keepGeo) e.m.geometry.dispose(); if (!e.m.userData.keepMat) e.m.material.dispose(); meshes.splice(i, 1); }
      }
    },
    dispose() { tele.clear(); for (const e of meshes) scene.remove(e.m); for (const m of _bpool) m.material.dispose(); _bpool.length = 0; fx.dispose(); },

    /** 플립북: kind=ATL 키, from/count=프레임(왼쪽 위부터), flat=바닥에 눕힘. size=월드 크기. (가산이라 밝기를 낮게 묶어 둠) */
    flip(kind, pos, size, color = '#ffe2b0', o = {}) {
      const [file, cols, rows] = ATL[kind], tex = atlas(file).clone();
      tex.repeat.set(1 / cols, 1 / rows);
      const from = o.from || 0, count = o.count || cols * rows, dur = o.dur || 0.4;
      size *= 0.8;
      // 일반 블렌딩 + 채도 높은 몸통색: 아틀라스는 흰색+밝기=알파라서 색 그대로 또렷하게 찍힌다 (가산이면 눈밭·들판에서 하얗게 날아감)
      const tint = new THREE.Color(palOf(color)[1]), blending = THREE.NormalBlending;
      const setF = i => { tex.offset.set((i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows); };
      setF(from);
      let m;
      if (o.flat) {
        m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color: tint, transparent: true, depthWrite: false, blending }));
        m.rotation.set(-Math.PI / 2, 0, o.rot ?? Math.random() * TAU); m.position.copy(pos).setY(o.y ?? 0.06);
      } else {
        m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: tint, blending, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, rotation: o.rot ?? 0 }));
        m.position.copy(pos);
      }
      m.renderOrder = o.order ?? 8; m.scale.set(size, size, size);
      addMesh(m, dur, (k, dt) => {
        if (count > 1) setF(from + Math.min(count - 1, Math.floor(k * count)));
        const g = o.grow ? 1 + (o.grow - 1) * (1 - Math.pow(1 - k, 3)) : 1; m.scale.set(size * g, size * g, size * g);
        if (o.spin) { if (o.flat) m.rotation.z += o.spin * dt; else m.material.rotation += o.spin * dt; }
        const fi = o.fadeIn ? Math.min(1, k / o.fadeIn) : 1, fo = o.hold ? (k < o.hold ? 1 : (1 - k) / (1 - o.hold)) : 1;
        m.material.opacity = fi * fo * (o.alpha ?? 0.9);
        if (k >= 1) tex.dispose();
      });
      return m;
    },
    /** 얼음 가시: 바깥으로 기울어 솟구쳤다가(오버슈트) 잠깐 버티고 → 쪼그라들며 파편으로 부서진다. 3단 툰 음영 + 남색 외곽선 */
    iceSpikes(pos, r = 2.5, n = 10) {
      if (dup('ice', pos, 120, 1.5)) return;
      n = Math.min(n, 12);
      const mat = crystalMaterial(PAL.frost, 2.4);
      const life = 0.95;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + Math.random() * 0.5, d = i === 0 ? 0 : r * (0.35 + Math.random() * 0.6);
        const h = (i === 0 ? 2.2 : 0.9 + Math.random() * 0.9) * (0.75 + r * 0.06), rad = i === 0 ? 0.34 : 0.17 + Math.random() * 0.13;
        const g = spikeGeo(rad, h);
        const m = new THREE.Mesh(g, mat); m.userData.keepGeo = true; m.userData.keepMat = true;
        const hull = new THREE.Mesh(g, _hullIce); hull.scale.set(1.16, 1.04, 1.16); hull.position.y = -0.02; m.add(hull);
        m.position.set(pos.x + Math.cos(a) * d, 0, pos.z + Math.sin(a) * d);
        const lean = i === 0 ? 0.05 : 0.25 + (d / r) * 0.45;   // 가장자리일수록 바깥으로 눕는다
        m.rotation.set(0, 0, 0); m.rotateOnWorldAxis(v3(-Math.sin(a), 0, Math.cos(a)), -lean); m.rotateY(Math.random() * TAU);
        m.renderOrder = 5;
        const delay = (d / r) * 0.1;
        addMesh(m, life, k => {
          const t = k * life - delay;
          const up = t <= 0 ? 0 : ease.outBack(Math.min(1, t / 0.1));
          const brk = k < 0.72 ? 1 : Math.max(0, 1 - (k - 0.72) / 0.2);
          m.scale.set(Math.max(0.001, brk), Math.max(0.001, up * (0.4 + 0.6 * brk)), Math.max(0.001, brk));
          if (!m.userData.sh && k > 0.72) { m.userData.sh = 1; if (i % 2 === 0) w.spawn('iceShard', m.position.clone().setY(h * 0.4), 3, { color: '#bfe6ff' }); }
          if (k >= 1) m.remove(hull);
        });
      }
      ring(pos, r * 0.7, PAL.frostLite, { dur: 0.3, hole0: 0.93, rimW: 0.16 });
      w.spawn('frostMist', pos.clone().setY(0.3), 5, { color: '#cfeaff', radius: r * 0.5, speed: r / 4 });
      light(pos.clone().setY(1.5), '#9ad8ff', 10, 0.4, r * 3);
    },
    /** 번개 줄기 (하늘 → 땅 등 임의 두 점): 카메라를 보는 지그재그 띠, 몇 번 다시 꺾이며(지직) 노이즈로 끊겨 사라진다 */
    bolt(a, b, color = '#fff4c0', dur = 0.25) {
      const pal = palOf(color);
      const m = new THREE.Mesh(zigzagGeo(a, b, cam(), 0.2), beamMaterial(pal, { top: 0, scroll: 8 }));
      m.renderOrder = 7; const u = m.material.uniforms; let flick = 0;
      dur = Math.max(0.22, dur);
      addMesh(m, dur, (k, dt) => {
        u.uAge.value += dt; u.uDiss.value = Math.max(0, (k - 0.35) / 0.65);
        u.uW.value = k < 0.08 ? 0.5 + k / 0.08 * 0.5 : 1;
        if (k > 0.25 * (flick + 1) && flick < 2) { flick++; m.geometry.dispose(); m.geometry = zigzagGeo(a, b, cam(), 0.2 * (1 - flick * 0.2)); }
      });
      burst(b.clone().setY(Math.max(0.3, b.y)), 1.3, pal, { pts: 6, sharp: 2.4, inner: 0.25, dur: 0.2, depthTest: false, order: 9 });
      w.spawn('spark', b.clone().setY(0.3), 6, { color: pal[1], speed: 0.9 });
    },
    /** 바닥 마법진: 펼쳐지며 돌다가 사라짐 (가산이라 밝기 낮게) */
    magicCircle(pos, r, color = '#ffe08a', dur = 0.9, variant) {
      const v = variant ?? Math.floor(Math.random() * 4);
      api.flip('circle', pos, r * 2.3, color, { flat: true, from: v, count: 1, dur, spin: 1.6, grow: 1.2, fadeIn: 0.12, hold: 0.6, alpha: 0.75, y: 0.07 });
      api.flip('circle', pos, r * 1.3, color, { flat: true, from: (v + 2) % 4, count: 1, dur: dur * 0.8, spin: -2.6, grow: 1.1, fadeIn: 0.2, hold: 0.5, alpha: 0.6, y: 0.08 });
    },
    /** 툰 검기: 머리가 빠르게 쓸고 지나가고(초반 가속), 꼬리가 얇아지며 노이즈로 깎여 사라진다. stab = 앞으로 뻗는 찌르기 */
    arc(pos, dir, size = 2, color = '#ffe2b0', o = {}) {
      const stab = o.stab, ang = stab ? 0.3 : (o.ang || 2.4);
      const m = new THREE.Mesh(arcGeo(ang, stab ? 0.12 : 0.3), arcMaterial(o.pal || color, { stab, width: stab ? 0.9 : (o.width ?? 0.6), trail: stab ? 0.9 : 0.75 }));
      m.userData.keepGeo = true; m.renderOrder = 7;
      m.position.copy(pos).setY(o.y ?? 1.0);
      m.rotation.order = 'YXZ'; m.rotation.set(o.tilt ?? 0, dir, o.roll ?? 0);
      m.scale.set((o.flip ? -1 : 1) * size, 1, size * (stab ? 1.5 : 1));
      const dur = (o.dur || (stab ? 0.18 : 0.24)) * 1.2, u = m.material.uniforms;
      addMesh(m, dur, k => { u.uAge.value = k; });
      return m;
    },
    /** 빛기둥: 가느다란 금빛 띠가 순식간에 내리꽂혔다가 가늘어지며 깎여 사라진다 (카메라 쪽으로 도는 띠 2장 + 바닥 고리) */
    pillar(pos, r = 1, h = 9, color = '#ffe08a', dur = 0.6) {
      if (dup('pillar', pos, 80, 0.6)) return;
      const pal = palOf(color), W = Math.min(1.1, r * 0.9);
      for (const [ws, sc, rk] of [[1, 3, 1], [0.55, 5, 0.85]]) {
        const m = new THREE.Mesh(_beamGeo, beamMaterial(rk === 1 ? pal : [pal[0], pal[0], pal[1]], { top: 0.35, scroll: sc }));
        m.userData.keepGeo = true; m.renderOrder = 6 + (rk === 1 ? 0 : 1); m.position.copy(pos).setY(0);
        const u = m.material.uniforms;
        addMesh(m, dur * rk, (k, dt) => {
          const c = cam(); if (c) m.rotation.y = Math.atan2(c.position.x - m.position.x, c.position.z - m.position.z);
          u.uAge.value += dt;
          const wk = k < 0.1 ? ease.outExpo(k / 0.1) : 1 - Math.pow((k - 0.1) / 0.9, 1.6);
          m.scale.set(W * 2 * ws * Math.max(0.02, wk), h * (k < 0.06 ? ease.outCubic(k / 0.06) : 1), 1);
          u.uDiss.value = Math.max(0, (k - 0.45) / 0.55);
        });
      }
      ring(pos, Math.max(1.1, r * 1.5), pal, { dur: 0.34 });
      burst(pos.clone().setY(0.6), Math.max(1.2, r * 2), pal, { pts: 8, sharp: 3.6, inner: 0.2, dur: 0.24, order: 8 });
      light(pos.clone().setY(2.5), color, 16, dur * 0.7, r * 6);
    },
    /** 충격파 고리: flat=바닥(기본), 아니면 카메라를 보는 고리 — 툰(진한 외곽선) */
    shock(pos, r = 2, color = '#ffe2b0', o = {}) {
      if (o.flat === false) return burst(pos, r * 1.6, color, { pts: 0, dur: o.dur || 0.28, g0: 0.25, pop: 0.6, hole0: Math.min(0.9, (o.inner ?? 0.82) * 0.95), hole1: 0.99, holeAt: 0.05, drift: 0.1, rimW: 0.25, rot: 0 });
      return ring(pos, r * 0.85, color, { y: o.y ?? 0.08, dur: o.dur || 0.3, hole0: Math.max(0.88, Math.min(0.93, o.inner ?? 0.88)), rimW: 0.26 });
    },
    /** 치명타: 큰 금색 뾰족 별 + 가는 4갈래 섬광 + 고리 + 불티 */
    critBurst(pos, color = '#ffd060', power = 1) {
      const p = pos.clone().setY(1.1), nowT = performance.now();
      if (nowT - (api._lastBurst || 0) < 140) { spark(p, 1.1 * power, PAL.holy); return; }   // 한꺼번에 여러 마리 치명타면 큰 섬광은 하나만
      api._lastBurst = nowT;
      burst(p, 2.3 * power, PAL.holy, { pts: 8, sharp: 3.2, inner: 0.24, jit: 0.55, dur: 0.3, g0: 0.2, pop: 0.22, holeAt: 0.3, depthTest: false, order: 9, spin: 0.6 });
      burst(p, 3.2 * power, PAL.holy, { pts: 4, sharp: 10, inner: 0.05, jit: 0.2, dur: 0.18, g0: 0.6, pop: 0.15, hole1: 0.4, rimW: 0.3, depthTest: false, order: 9 });
      w.spawn('spark', p, Math.round(14 * power), { color: '#ffd070', speed: 2.6 });
      w.spawn('streak', p, Math.round(5 * power), { color });
    },
    /* --- 무기 휘두름: 툰 검기 + 끝에서 튀는 불티 --- */
    swing(pos, dir, color = '#ffe2b0', size = 1.6, kind = 'cleave') {
      const fwd = v3(Math.sin(dir), 0, Math.cos(dir));
      const at = pos.clone().addScaledVector(fwd, size * 0.7).setY(1.0);
      if (kind === 'stab' || kind === 'pierce' || kind === 'thrust') {
        api.arc(pos, dir, size * 1.1, color, { stab: true, y: 1.0 });
        w.spawn('spark', at, 5, { color, speed: 0.8, dir: fwd });
      } else {
        const slam = kind === 'slam' || kind === 'smash', flip = (api._flip = !api._flip);
        api.arc(pos, dir, size * 1.05, color, { flip, tilt: slam ? -0.9 : (Math.random() - 0.5) * 0.5, roll: slam ? 0 : (flip ? 0.25 : -0.25), ang: kind === 'whirl' ? 6.2 : slam ? 2.0 : 2.5, y: slam ? 1.3 : 1.0, width: slam ? 0.7 : 0.6 });
        w.spawn('spark', at, slam ? 6 : 4, { color, speed: 0.7, dir: fwd });
      }
    },
    /** 타격 지점 반응 (power 0~2): 뾰족한 툰 스파크 + 가는 4갈래 섬광 + 불티 몇 개 */
    hitAt(pos, color, power = 1, crit = false) {
      const p = pos.clone().setY(1.0);
      spark(p, 0.6 + power * 0.3, color, { pts: 5 + Math.round(power), dur: 0.18 + power * 0.03 });
      w.spawn('spark', p, Math.round(4 + power * 5), { color, speed: 0.9 });
      w.spawn('bone', p, Math.round(1 + power), {});
      w.spawn('dustPuff', p, 1, { exact: true, color: '#e8dcc8', size: 1.4 });
      if (crit) api.critBurst(pos, '#ffc040', 0.85 + Math.min(power, 2) * 0.2);
    },
    hit(pos, color = '#ff8a6a', n = 10) {   // 맞는 쪽(플레이어) 반응 — 공용 fx.hit 대신 작은 툰 스파크
      spark(pos, 0.9, color, { pts: 5, dur: 0.18 });
      w.spawn('spark', pos, Math.min(n, 8), { color, speed: 0.8 });
    },
    groundSlam(pos, r, color = '#ffd27a') {
      const p = pos.clone().setY(0.08);
      ring(p, r * 0.75, color, { dur: 0.38 });
      w.spawn('dustPuff', p, Math.round(6 + r * 3), { color: '#bba892', size: 2.0, speed: 2.2, radius: r * 0.6 });
      w.spawn('debris', p.clone().setY(0.3), Math.round(5 + r * 2), { color: '#8a7a6a', speed: 1.3 });
      light(p.clone().setY(1), color, 6, 0.3, r * 2.2);
    },
    death(pos, big = false) {
      const p = pos.clone().setY(0.9);
      w.spawn('soul', p, big ? 8 : 3, { color: '#b8a0ff' });
      w.spawn('bone', p, big ? 26 : 10, {});
      w.spawn('poof', p.clone().setY(0.5), big ? 10 : 4, { color: '#8a8090', speed: 1 });
    },
    explode(pos, r = 2.5) {   // 운석·시체 폭발: 툰 불꽃 별 + 불덩이(일반 블렌딩) + 검댕 + 고리
      const p = pos.clone().setY(0.6);
      if (dup('boom', p, 60, 0.8)) return;
      burst(p.clone().setY(0.9), r * 1.25, PAL.fire, { pts: 9, sharp: 1.6, inner: 0.42, jit: 0.7, dur: 0.34, g0: 0.25, pop: 0.25, holeAt: 0.28, order: 8 });
      w.spawn('fireBall', p, Math.round(6 + r * 3), { radius: r * 0.3 });
      w.spawn('soot', p.clone().setY(1.0), Math.round(3 + r), {});
      w.spawn('emberUp', p, 10, {});
      ring(p, r * 0.85, PAL.fire, { y: 0.07, dur: 0.4 });
      light(p.clone().setY(1.5), '#ff7a2a', 14, 0.4, r * 3.5);
    },
    meteor(target, dur, r) {
      // 화면 안에서 떨어지게: 카메라 쪽 위에서 → 목표 (가속). 툰 핵(3단 음영+검붉은 외곽선) + 툰 불꼬리 + 연기
      const start = target.clone().add(v3(-1.8, 7.5, 2.2));
      const big = r > 1.5, rad = big ? 0.42 : 0.26;
      const trail = w.loop('fireBall', start, big ? 50 : 26, { size: big ? 0.85 : 0.55 });
      const core = w.loop('emberUp', start, big ? 18 : 8);
      const sm = w.loop('puff', start, big ? 10 : 5, { color: '#4a3a34' });
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 2), orbMaterial(PAL.meteor));
      const hull = new THREE.Mesh(orb.geometry, _hullMeteor); hull.scale.setScalar(1.22); orb.add(hull);
      orb.renderOrder = 6; orb.position.copy(start);
      const dirV = target.clone().sub(start).normalize();
      light(start, '#ff8a3a', 10, dur, 7);
      addMesh(orb, dur, (k, dt) => {
        const p = start.clone().lerp(target, k * k); p.y = Math.max(p.y, 0.3); orb.position.copy(p);
        orb.material.uniforms.uTime.value += dt; orb.rotation.x += dt * 6;
        orb.scale.set(1, 1, 1);
        trail.move(p.clone().addScaledVector(dirV, -rad * 0.8)); core.move(p); sm.move(p.clone().addScaledVector(dirV, -rad * 2));
        if (k >= 1) { trail.stop(); core.stop(); sm.stop(); orb.remove(hull); }
      });
    },
    /** 스킬 착탄: 툰 원소 별(뾰족) → 툰 고리 → 원소 입자 소량 → 파편 → 그을린 자국 (power 0.5~2) */
    skillImpact(pos, r, elem = 'fire', power = 1) {
      const pal = PAL[elem] || PAL.fire, col = pal[1], g = pos.clone().setY(0.05), c = pos.clone().setY(0.9);
      const [pts, sharp, inner] = ELEM_PTS[elem] || ELEM_PTS.fire;
      const sz = Math.min(3.6, r * (0.9 + power * 0.25));
      if (elem === 'frost') {   // 서리: 크고 진한 별 대신 작고 가는 눈꽃 (nova 가 방금 같은 자리에 그렸으면 생략)
        if (!dup('frostStar', g, 150, 1.5)) { burst(c, Math.min(2.2, sz * 0.6), PAL.frostLite, { pts: 6, sharp: 6, inner: 0.1, jit: 0.15, dur: 0.32, g0: 0.3, pop: 0.2, holeAt: 0.3, hole1: 0.5, rimW: 0.12, order: 8 }); ring(g, r * 0.6, PAL.frostLite, { dur: 0.3, hole0: 0.93, rimW: 0.16 }); }
      } else if (elem !== 'fire' || !dup('boom', g, 60, 0.8)) {   // 폭발(explode)이 방금 같은 자리에 별·고리를 냈으면 겹치지 않게
        burst(c, sz, pal, { pts, sharp, inner, jit: 0.65, dur: 0.3 + power * 0.04, g0: 0.25, pop: 0.25, holeAt: 0.28, order: 8 });
        ring(g, r * 0.85, pal, { dur: 0.32 + power * 0.04 });
      }
      light(c.clone().setY(2), col, 14 * power, 0.35, r * 4);
      if (elem === 'holy') { if (power >= 0.8) api.pillar(pos, Math.min(1.2, r * 0.4), 6 + power * 3, pal[1], 0.45 + power * 0.1); w.spawn('twinkle', c, 10, { color: pal[1], radius: r * 0.5 }); }
      else if (elem === 'fire') { w.spawn('fireBall', c, Math.round(6 * power + 2), { size: Math.min(1.4, r * 0.45), radius: r * 0.25 }); w.spawn('emberUp', c, Math.round(12 * power), { color: '#ffb060', radius: r * 0.5 }); w.spawn('spark', c, Math.round(10 * power), { color: '#ffb050', speed: 1.8 }); }
      else if (elem === 'frost') { api.iceSpikes(pos, r * 0.8, 6); w.spawn('iceShard', c, Math.round(10 * power), { color: '#bfe6ff' }); }
      else if (elem === 'shock') { const q = pos.clone().add(v3((Math.random() - 0.5) * r * 0.6, 0, (Math.random() - 0.5) * r * 0.6)); api.bolt(q.clone().add(v3((Math.random() - 0.5) * 2, 9, (Math.random() - 0.5) * 2)), q.clone().setY(0.1), '#c8a0ff', 0.24); w.spawn('spark', c, Math.round(12 * power), { color: '#c8a0ff', speed: 2.4 }); }
      else if (elem === 'poison') { burst(g, r * 1.5, pal, { flat: true, y: 0.06, pts: 7, sharp: 0.6, inner: 0.55, jit: 0.8, dur: 0.6, g0: 0.3, pop: 0.2, holeAt: 0.4, rimW: 0.2, order: 3 }); w.spawn('bubble', c.clone().setY(0.4), 10, { color: '#7adf4a', radius: r * 0.6 }); w.spawn('poof', c, 6, { color: '#3e8a2e', speed: 1.2 }); }
      w.spawn('debris', c.clone().setY(0.4), Math.round(4 + r * 2 * power), { color: '#6a5a4e', speed: 1.5 });
      w.spawn('dustPuff', g, Math.round(4 + r * 2), { color: '#9a8a7a', size: 2.0, speed: 2.0, radius: r * 0.5 });
      // 잔상: 그을린 자국(Kenney splat 데칼, 서서히 사라짐)
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: splatTex(), color: elem === 'frost' ? '#a8d0f0' : elem === 'poison' ? '#1e3a16' : elem === 'holy' ? '#6a4a14' : '#120806', transparent: true, depthWrite: false, opacity: 0.5 }));
      scorch.rotation.set(-Math.PI / 2, 0, Math.random() * TAU); scorch.position.copy(pos).setY(0.03); scorch.scale.setScalar(r * 1.5); scorch.renderOrder = 1;
      const so = elem === 'frost' ? 0.3 : 0.5;
      addMesh(scorch, 4, k => { scorch.material.opacity = so * (k < 0.7 ? 1 : (1 - k) / 0.3); });
    },
    nova(pos, r, color = '#9ad8ff') {   // 냉기 폭발: 바닥에 퍼지는 툰 고리 2겹 + 눈꽃 별 + 결정 파편
      // 2026-12-17: 판정 반경만 한 진한 남색 고리 → 가는 옅은 결정 고리 + 가느다란 6갈래 눈꽃(화면을 덜 덮게)
      const p = pos.clone().setY(0.4);
      dup('frostStar', p.clone().setY(0.05), 150, 1.5);   // skillImpact(frost) 가 같은 자리에 별을 또 찍지 않게
      ring(p, r * 0.72, PAL.frostLite, { dur: 0.34, hole0: 0.96, rimW: 0.14 });
      burst(p.clone().setY(0.08), r * 0.95, PAL.frostLite, { flat: true, y: 0.08, pts: 6, sharp: 7, inner: 0.07, jit: 0.12, dur: 0.42, g0: 0.25, pop: 0.18, holeAt: 0.3, hole1: 0.35, rimW: 0.1, order: 4 });
      burst(p.clone().setY(1.0), 1.5, PAL.frostLite, { pts: 6, sharp: 5, inner: 0.12, jit: 0.1, dur: 0.3, g0: 0.3, pop: 0.2, holeAt: 0.3, hole1: 0.5, rimW: 0.12, order: 9 });
      w.spawn('iceShard', p, 14, { color: '#bfe6ff' });
      w.spawn('frostMist', p, 6, { color: '#cfeaff', radius: 0.5, speed: r / 4 });
      light(p.clone().setY(1.2), color, 10, 0.5, r * 3);
    },
    /** 지속 장판: 반환 handle.stop() — 가산 대신 옅은 일반 블렌딩(들판이 하얗게 뜨지 않게) */
    field(kind, pos, r, dur) {
      const p = pos.clone().setY(0.05), hs = [];
      const color = kind === 'ice' ? '#6ab8f0' : kind === 'poison' ? '#2e8a24' : '#e0501a';
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: groundTex(), color, transparent: true, opacity: 0, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.copy(p); disc.renderOrder = 1;
      const dOp = kind === 'ice' ? 0.42 : kind === 'poison' ? 0.35 : 0.6;
      addMesh(disc, dur, k => { disc.material.opacity = (k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1) * dOp; });
      // 장판 가장자리: 진한 외곽선이 있는 얇은 툰 고리 (범위가 또렷하게 보이게), 끝날 때 노이즈로 깎여 사라짐
      // (얼음 지대는 가장자리 고리 생략: 반경 4m 고리가 화면을 크게 가로질러 무거웠음 — 옅은 바닥+눈송이로만)
      if (kind !== 'ice') { const edge = burstMesh(PAL[kind] || PAL.fire, { pts: 0, hole0: 0.9, rimW: 0.3, order: 2 });
      edge.rotation.x = -Math.PI / 2; edge.position.copy(p).setY(0.06); const eu = edge.material.uniforms; eu.uHole.value = 0.92;
      addMesh(edge, dur, k => { const t = k * dur; edge.scale.setScalar(2 * r * (0.6 + 0.4 * ease.outExpo(Math.min(1, t / 0.25)))); eu.uAge.value = t < dur - 0.5 ? 0.3 * Math.min(1, t / 0.2) : 0.55 + 0.45 * (t - (dur - 0.5)) / 0.5; }); }
      if (kind === 'ice') hs.push(w.loop('snow', p.clone().setY(0.6), 14, { radius: r * 0.9 }), w.loop('frostMist', p.clone().setY(0.2), 3, { color: '#cfeaff', radius: r * 0.7, size: 0.7 }));
      if (kind === 'poison') { hs.push(w.loop('poisonFog', p.clone().setY(0.6), 4, { color: '#3a8a3a', radius: r * 0.8 })); api.poisonPool(p, r, dur); }
      if (kind === 'fire') hs.push(w.loop('fireBall', p.clone().setY(0.3), 9, { radius: r * 0.7, size: 0.45 }));
      setTimeout(() => hs.forEach(h => h.stop()), dur * 1000);
      return { stop: () => hs.forEach(h => h.stop()) };
    },
    /** 연쇄 번개: 대상 사이를 잇는 보라 툰 번개 띠 + 대상마다 작은 별 스파크 */
    chain(points, color = '#c48bff') {
      const pal = palOf(color);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1].clone().setY(1.1), b = points[i].clone().setY(1.0);
        const m = new THREE.Mesh(zigzagGeo(a, b, cam(), 0.14, 0.8), beamMaterial(pal, { top: 0, scroll: 10 }));
        m.renderOrder = 7; const u = m.material.uniforms; let flick = 0; const d = 0.26 + i * 0.03;
        addMesh(m, d, (k, dt) => {
          u.uAge.value += dt; u.uDiss.value = Math.max(0, (k - 0.4) / 0.6);
          if (k > 0.3 * (flick + 1) && flick < 2) { flick++; m.geometry.dispose(); m.geometry = zigzagGeo(a, b, cam(), 0.14, 0.8); }
        });
        burst(b, 0.8, pal, { pts: 6, sharp: 2.4, inner: 0.25, dur: 0.2, depthTest: false, order: 9 });
        w.spawn('spark', b, 4, { color: pal[1], speed: 0.9 });
        if (i <= 2) light(b, color, 6, 0.2, 4);
      }
    },
    breath(pos, dir, r) {
      const p = pos.clone().setY(1.1), d = v3(Math.sin(dir), -0.05, Math.cos(dir));
      w.spawn('fireJet', p, 20, { dir: d, speed: r / 6.5 });
      w.spawn('emberUp', p.clone().addScaledVector(d, r * 0.5), 4, {});
    },
    ult(target, dur, r) { api.hammer(target, dur, r); },
    /* ===== 2026-12-17: 불 계열 실루엣 분리 — 운석=구덩이+파편+불씨 고리 / Q=앞으로 갈라지는 균열 / 궁극기=하늘에서 내리꽂히는 불꽃 망치 ===== */
    /** 바위 파편: 포물선으로 튀었다가 바닥에서 한 번 튀고 쪼그라든다. o: up, out, size, hot(달군 비율), dir(각도: 앞쪽 치우침), spread, delay, life */
    chunks(pos, n, o = {}) {
      const M = rockMats(), life = o.life ?? 1.1;
      for (let i = 0; i < n; i++) {
        const a = o.dir != null ? o.dir + (Math.random() - 0.5) * (o.spread ?? 1.2) : Math.random() * TAU;
        const sp = (o.out ?? 4) * (0.5 + Math.random() * 0.7), vy = (o.up ?? 6) * (0.6 + Math.random() * 0.6);
        const vel = v3(Math.sin(a) * sp, vy, Math.cos(a) * sp), s = (o.size ?? 0.22) * (0.6 + Math.random() * 0.8);
        const m = new THREE.Mesh(_rockGeo, Math.random() < (o.hot ?? 0.4) ? M.hot : M.dirt); m.userData.keepGeo = m.userData.keepMat = true;
        const hull = new THREE.Mesh(_rockGeo, M.hull); hull.scale.setScalar(1.22); m.add(hull);
        m.position.copy(pos).setY(Math.max(0.2, pos.y)); m.scale.setScalar(0.001); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.renderOrder = 5;
        const spin = v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14), delay = (o.delay ?? 0) + (o.stagger ?? 0) * i;
        let t = 0, rest = false;
        addMesh(m, life + delay, (k, dt) => {
          t += dt; if (t < delay) return;
          const lk = (t - delay) / life;
          if (!rest) {
            vel.y -= 18 * dt; m.position.addScaledVector(vel, dt); m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt;
            if (m.position.y < s * 0.6 && vel.y < 0) { m.position.y = s * 0.6; if (vel.y < -3) { vel.y *= -0.3; vel.x *= 0.5; vel.z *= 0.5; } else rest = true; }
          }
          m.scale.setScalar(Math.max(0.001, s * (lk < 0.75 ? 1 : 1 - (lk - 0.75) / 0.25)));
          if (k >= 1) m.remove(hull);
        });
      }
    },
    /** 바닥 균열: from 에서 ang 방향으로 지그재그로 뻗는 띠(가운데 달아오른 코어 + 진한 가장자리). 끝이 뾰족, 노이즈로 깎여 사라짐 */
    crack(from, ang, len, pal, o = {}) {
      const seg = Math.max(3, Math.round(len / 0.45)), pts = [v3(0, 0, 0)];
      let a = ang, q = v3(0, 0, 0);
      for (let i = 1; i <= seg; i++) { a += (Math.random() - 0.5) * (o.jag ?? 0.8); q = q.clone().add(v3(Math.sin(a) * len / seg, 0, Math.cos(a) * len / seg)); pts.push(q); }
      const dur = o.dur ?? 1.3, delay = o.delay ?? 0, grow = o.grow ?? 0.12;
      // 아래: 넓고 어두운 틈(흙이 갈라진 자국, 더 오래 남음) / 위: 가운데 달아오른 코어
      for (const [wk, pl, dk, yo] of [[1.9, ['#3a2214', '#2a160c', '#140a04'], 1.5, 0], [1, pal, 1, 0.004]]) {
        const m = new THREE.Mesh(crackGeo(pts, (o.width ?? 0.2) * wk), beamMaterial(pl, { top: 1, scroll: 0.5 }));
        m.position.copy(from).setY((o.y ?? 0.06) + yo); m.renderOrder = (o.order ?? 3) + (yo ? 1 : 0); m.scale.setScalar(0.001);
        const u = m.material.uniforms, D = dur * dk;
        addMesh(m, D, (k, dt) => {
          const t = k * D - delay; u.uAge.value += dt * 0.3;
          m.scale.setScalar(t <= 0 ? 0.001 : ease.outCubic(Math.min(1, t / grow)));
          u.uDiss.value = Math.max(0, (k - 0.5) / 0.5);
        });
      }
      // 가지: 중간쯤에서 짧게 갈라져 나감
      if (o.branch && len > 1.2) for (const sgn of [-1, 1]) if (Math.random() < 0.8) {
        const at = pts[Math.round(seg * (0.35 + Math.random() * 0.3))];
        api.crack(from.clone().add(at), a + sgn * (0.5 + Math.random() * 0.4), len * (0.25 + Math.random() * 0.2), pal, { ...o, branch: false, width: (o.width ?? 0.2) * 0.7, delay: delay + grow * 0.5 });
      }
      return pts[pts.length - 1].clone().add(from);
    },
    /** 운석 착탄: 둥글게 부푼 불덩이(뾰족 별 아님) → 진흙 구덩이(+가운데 녹은 용암) → 튀는 바위 파편 → 바깥으로 퍼지는 불씨 고리 */
    meteorImpact(pos, r = 2.5, power = 1) {
      const g = pos.clone().setY(0.05), c = pos.clone().setY(0.8);
      if (dup('boom', g, 60, 0.8)) return;
      burst(c, r * (0.85 + power * 0.15), PAL.fire, { pts: 7, sharp: 0.45, inner: 0.74, jit: 0.3, dur: 0.3, g0: 0.3, pop: 0.22, holeAt: 0.3, order: 8 });   // 뭉게 불덩이
      // 구덩이: 바깥 테두리(흙 둔덕) + 어두운 바닥, 천천히 사라짐
      burst(g, r * 1.25, ['#2a1208', '#8a5a36', '#24100a'], { flat: true, y: 0.045, pts: 17, sharp: 0.8, inner: 0.86, jit: 0.55, dur: 2.4, g0: 0.6, pop: 0.06, hole0: 0, hole1: 0, rimW: 0.1, drift: 0, order: 2 });
      burst(g, r * 0.5, ['#ffa040', '#d8400c', '#3a0c04'], { flat: true, y: 0.055, pts: 9, sharp: 0.5, inner: 0.78, jit: 0.5, dur: 1.0, g0: 0.5, pop: 0.1, hole0: 0, hole1: 0, rimW: 0.22, drift: 0, order: 3 });
      // 불씨 고리: 얇은 주황 고리가 바닥을 훑고 퍼지며 불씨를 흩뿌림
      ring(g, r * 1.05, PAL.ember, { dur: 0.42, hole0: 0.9, rimW: 0.3 });
      w.spawn('emberUp', g.clone().setY(0.3), Math.round(10 * power), { radius: r * 0.9 });
      api.chunks(c.clone().setY(0.5), Math.round(5 + 3 * power), { up: 5 + power * 1.5, out: 2.2 + r * 0.8, size: 0.07 + r * 0.025, hot: 0.45 });
      w.spawn('fireBall', c, Math.round(3 + r * 1.5 * power), { radius: r * 0.25, size: Math.min(1.2, r * 0.4) });
      w.spawn('soot', c.clone().setY(1.0), Math.round(2 + r), {});
      w.spawn('dustPuff', g, Math.round(3 + r * 1.5), { color: '#9a8a7a', size: 2.0, speed: 2.0, radius: r * 0.5 });
      light(c.clone().setY(2), '#ff7a2a', 12 * power, 0.4, r * 3.5);
    },
    /** Q 기술: 발밑에서 앞으로 갈라지는 균열 + 균열을 따라 차례로 튀어오르는 흙·돌 + 끝에서 작은 흙먼지 고리 (방향이 읽히게) */
    groundCrack(origin, dir, len = 3, elem = 'holy') {
      const ep = PAL[elem] || PAL.holy, pal = [ep[0], ep[1], '#1e1008'];
      if (dir == null) {   // 제자리 원형 기술(회전·난무): 발밑에서 사방으로 짧은 균열 + 흙먼지 고리
        const n = 5, a0 = Math.random() * TAU;
        for (let i = 0; i < n; i++) api.crack(origin, a0 + (i / n) * TAU + (Math.random() - 0.5) * 0.5, len * (0.45 + Math.random() * 0.25), pal, { width: 0.18, dur: 0.9, grow: 0.1, jag: 0.7 });
        ring(origin.clone().setY(0.07), len * 0.8, ['#fff0d8', '#d8b890', '#4a2a14'], { dur: 0.34, hole0: 0.86, rimW: 0.26 });
        api.chunks(origin.clone().setY(0.4), 5, { up: 4, out: 2.5, size: 0.12, hot: 0.1, life: 0.8 });
        light(origin.clone().setY(1.2), ep[1], 6, 0.25, len * 1.5);
        return;
      }
      const tip = api.crack(origin.clone().addScaledVector(v3(Math.sin(dir), 0, Math.cos(dir)), 0.4), dir, len, pal, { width: 0.24, dur: 1.1, grow: 0.14, jag: 0.6, branch: true });
      for (let i = 0; i < 4; i++) {   // 균열을 따라 흙이 차례로 튀어오름(앞으로 밀려나는 파동)
        const k = (i + 1) / 4, q = origin.clone().addScaledVector(v3(Math.sin(dir), 0, Math.cos(dir)), 0.4 + len * k);
        api.chunks(q, 2, { up: 4.5, out: 1.6, size: 0.09 + k * 0.04, hot: 0.15, dir, spread: 1.6, delay: 0.03 + k * 0.1, life: 0.8 });
        w.spawn('dustPuff', q.clone().setY(0.1), 2, { color: '#a89880', size: 1.4, speed: 1.4 });
      }
      ring(tip.setY(0.07), 0.9, pal, { dur: 0.3, hole0: 0.86, rimW: 0.3 });
      w.spawn('spark', tip.clone().setY(0.5), 6, { color: ep[1], speed: 1.4, dir: v3(Math.sin(dir), 0.6, Math.cos(dir)) });
      light(tip.clone().setY(1.2), ep[1], 8, 0.25, len * 1.5);
    },
    /** 궁극기 '불꽃 망치 강림': 하늘에서 거대한 툰 망치가 호를 그리며 내리꽂힌다 (그림자 원이 점점 진해짐) → 박힌 채 잠깐 버티다 가라앉음 */
    hammer(target, dur, r) {
      const s = Math.max(0.7, r / 4.2) * 0.95, M = rockMats();
      const headM = crystalMaterial(PAL.hammer, 99), woodM = crystalMaterial(['#e0a870', '#8a5430', '#2e1408'], 99);
      const hullM = hullMaterial('#3a0c04');
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.4 * s, 1.3 * s, 1.3 * s), headM);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.24 * s, 3.4 * s, 6), woodM);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 1.45 * s, 1.45 * s), M.hot);
      handle.position.y = 0.65 * s + 1.7 * s;
      for (const p of [head, handle, band]) { const h = new THREE.Mesh(p.geometry, hullM); h.scale.setScalar(p === handle ? 1.25 : 1.08); p.add(h); }
      const hm = new THREE.Group(); hm.add(head, handle, band); head.position.y = band.position.y = 0;
      // 피벗(손잡이 끝) 기준으로 휘두름: 피벗은 대상 위 높이 L, 망치 머리는 아래로 L
      const L = 0.65 * s + 3.4 * s, pivot = new THREE.Group(); pivot.add(hm); hm.position.y = -L;
      const side = (Math.random() < 0.5 ? -1 : 1);
      const camY = (() => { const c = cam(); return c ? Math.atan2(c.position.x - target.x, c.position.z - target.z) : 0; })();
      pivot.rotation.order = 'YXZ'; pivot.rotation.y = camY + side * 1.2;   // 카메라 옆쪽에서 휘둘러 실루엣이 보이게
      hm.rotation.y = Math.PI / 2;
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.3 * s, 28), new THREE.MeshBasicMaterial({ color: '#1a0804', transparent: true, opacity: 0, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.copy(target).setY(0.05); shadow.renderOrder = 1;
      const trail = w.loop('fireBall', target.clone().setY(8), 30, { size: 0.7 });
      const hold = 0.5, sink = 0.35, life = dur + hold + sink;
      pivot.renderOrder = 6; head.renderOrder = handle.renderOrder = band.renderOrder = 6;
      const _hp = v3();
      addMesh(shadow, life, k => { const t = k * life; shadow.material.opacity = t < dur ? 0.4 * (t / dur) : 0.4 * Math.max(0, 1 - (t - dur) / (hold + sink)); shadow.scale.setScalar(t < dur ? 0.5 + 0.5 * t / dur : 1); });
      pivot.userData.keepGeo = pivot.userData.keepMat = true;
      addMesh(pivot, life, k => {
        const t = k * life;
        if (t < dur) {
          const f = t / dur, fall = f * f;   // 가속
          pivot.position.set(target.x, L + 0.45 * s + 9 * (1 - fall), target.z);
          pivot.rotation.x = -2.1 * (1 - ease.outCubic(Math.min(1, f * 1.05))) * (1 - fall * 0.3);
          pivot.scale.setScalar(0.7 + 0.3 * f);
          head.getWorldPosition(_hp); trail.move(_hp);
        } else {
          if (!pivot.userData.hit) { pivot.userData.hit = 1; trail.stop(); }
          const h = t - dur;
          pivot.rotation.x = 0; pivot.scale.setScalar(1);
          const sq = h < 0.12 ? 1 - 0.18 * Math.sin(h / 0.12 * Math.PI) : 1;   // 쾅: 살짝 찌그러짐
          hm.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
          pivot.position.set(target.x, L + 0.3 * s - (h > hold ? (h - hold) / sink * 1.6 * s : 0), target.z);
          if (h > hold) { const q = 1 - (h - hold) / sink; hm.scale.multiplyScalar(Math.max(0.001, 0.4 + 0.6 * q)); }
        }
        if (k >= 1) { trail.stop(); for (const o of [head, handle, band]) o.geometry.dispose(); headM.dispose(); woodM.dispose(); hullM.dispose(); }
      });
    },
    /** 궁극기 착탄: 사방으로 갈라지는 용암 균열 + 균열 끝에서 치솟는 불기둥 왕관 + 두꺼운 흙먼지 고리 + 큰 파편 */
    ultImpact(pos, r = 4) {
      const g = pos.clone().setY(0.05);
      dup('boom', g, 0, 0);
      const n = 7, a0 = Math.random() * TAU;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU + (Math.random() - 0.5) * 0.4, len = r * (0.75 + Math.random() * 0.4);
        const tip = api.crack(g, a, len, PAL.ember, { width: 0.26, dur: 1.8, grow: 0.16, jag: 0.7, branch: i % 2 === 0, order: 3 });
        w.spawn('fireJet', tip.clone().setY(0.1), 4, { dir: v3(0, 1, 0), speed: 0.55 });   // 균열 끝: 위로 솟는 불꽃 혀
      }
      burst(g, r * 0.9, ['#2a1208', '#8a5a36', '#24100a'], { flat: true, y: 0.045, pts: 11, sharp: 0.6, inner: 0.82, jit: 0.4, dur: 2.0, g0: 0.7, pop: 0.06, hole0: 0, hole1: 0, rimW: 0.1, drift: 0, order: 2 });
      ring(g, r * 0.95, ['#fff0d8', '#d8b890', '#4a2a14'], { dur: 0.45, hole0: 0.84, rimW: 0.26 });   // 흙먼지 충격파 (불 색이 아니라 흙 색)
      ring(g, r * 0.75, PAL.ember, { dur: 0.36, hole0: 0.9, rimW: 0.3 });
      api.chunks(g.clone().setY(0.6), 10, { up: 7.5, out: 3 + r * 0.6, size: 0.16, hot: 0.5 });
      w.spawn('dustPuff', g, Math.round(8 + r * 3), { color: '#bba892', size: 2.4, speed: 2.6, radius: r * 0.6 });
      w.spawn('emberUp', g.clone().setY(0.4), 16, { radius: r * 0.8 });
      w.spawn('soot', g.clone().setY(1.2), 5, {});
      light(g.clone().setY(2), '#ff7a2a', 16, 0.5, r * 3.5);
    },
    /** 독 웅덩이: 꿀렁이는 툰 웅덩이 + 수면에서 올라와 터지는 거품 + 이따금 해골 눈을 가진 독 연기 뭉치 (빛 번짐 없음) */
    poisonPool(pos, r, dur) {
      const pool = burstMesh(PAL.pool, { pts: 10, sharp: 0.45, inner: 0.84, jit: 0.35, rimW: 0.12, order: 2 });
      pool.rotation.set(-Math.PI / 2, 0, Math.random() * TAU); pool.position.copy(pos).setY(0.055);
      const pu = pool.material.uniforms; let bt = 0, st = 0.2, n = 0;
      addMesh(pool, dur, (k, dt) => {
        const t = k * dur, grow = ease.outCubic(Math.min(1, t / 0.35)), wob = 1 + 0.03 * Math.sin(t * 5);
        pool.scale.set(2 * r * 0.88 * grow * wob, 2 * r * 0.88 * grow / wob, 1);
        pu.uAge.value = t < dur - 0.6 ? 0.25 : 0.55 + 0.45 * (t - (dur - 0.6)) / 0.6;
        pu.uSeed.value += dt * 0.08;   // 가장자리가 천천히 꿀렁
        if (t > dur - 0.5) return;
        if ((bt -= dt) <= 0) { bt = 0.06 + Math.random() * 0.06; api._bubble(pos, r * 0.78); }
        if ((st -= dt) <= 0) { st = 0.4 + Math.random() * 0.3; api._puff(pos, r * 0.6, (n++ % 2) === 0); }
      });
    },
    _bubble(c, R) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R, s = 0.22 + Math.random() * 0.26;
      const m = burstMesh(PAL.pool, { pts: 0, rimW: 0.32, order: 4 }), u = m.material.uniforms;
      const p0 = v3(c.x + Math.cos(a) * d, 0.1, c.z + Math.sin(a) * d), rise = 0.35 + Math.random() * 0.6, dur = 0.55 + Math.random() * 0.3;
      m.position.copy(p0);
      addMesh(m, dur, k => {
        const cm = cam(); if (cm) m.quaternion.copy(cm.quaternion);
        m.position.y = p0.y + rise * ease.outCubic(k);
        const pop = k > 0.8 ? (k - 0.8) / 0.2 : 0;
        m.scale.setScalar(s * (0.3 + 0.7 * ease.outBack(Math.min(1, k / 0.3))) * (1 + pop * 0.5));
        u.uHole.value = pop * 0.95; u.uAge.value = 0.2;
      });
    },
    _puff(c, R, skull) {
      const a = Math.random() * TAU, d = Math.random() * R, s = 0.9 + Math.random() * 0.5;
      const m = burstMesh(['#a8e07a', '#4e9a3a', '#163a10'], { pts: 6, sharp: 0.4, inner: 0.8, jit: 0.3, rimW: 0.16, order: 5 }), u = m.material.uniforms;
      const p0 = v3(c.x + Math.cos(a) * d, 0.5, c.z + Math.sin(a) * d), dur = 1.4;
      m.position.copy(p0);
      const eyes = [];
      if (skull) for (const ex of [-0.17, 0.17]) {   // 해골 눈: 진한 초록 구멍 두 개
        const e = burstMesh(['#0e2a0a', '#0e2a0a', '#0e2a0a'], { pts: 0, rimW: 0, order: 6 });
        e.position.set(ex, 0.04, 0.01); e.scale.set(0.2, 0.24, 1); m.add(e); eyes.push(e);
      }
      addMesh(m, dur, k => {
        const cm = cam(); if (cm) m.quaternion.copy(cm.quaternion);
        m.position.y = p0.y + 1.4 * ease.outCubic(k);
        m.scale.setScalar(s * (0.4 + 0.6 * ease.outCubic(Math.min(1, k / 0.35))));
        u.uAge.value = k < 0.5 ? 0.2 : 0.2 + (k - 0.5) * 1.6;
        for (const e of eyes) { e.material.uniforms.uAge.value = u.uAge.value; e.visible = k < 0.75; }
        if (k >= 1) for (const e of eyes) { m.remove(e); e.material.dispose(); }
      });
    },
    torch(pos) { return w.loop('torch', pos, 18); },
    lootBeam(pos, color) { return w.loop('lootRise', pos.clone().setY(0.1), 6, { color }); },
    spawnFx(name, pos, n, o) { w.spawn(name, pos, n, o); },
  };
  return api;
}
