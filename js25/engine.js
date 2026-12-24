/* 2.5D 무대: 손그림을 깊이 있는 방에 되비춰 입히고(시차 진짜), 인물은 그림 스프라이트, 모루·쇠는 실제 3D.
   단위 = 미터(x 오른쪽, y 위, z 앞). 그림을 그린 기준 카메라 = (0, EYE, 0)에서 -z 방향. 색은 화면 색 그대로 다룬다. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export const BW = 1792, BH = 1024, EYE = 1.58, F = 1576, HZ = 430;
/** 그림 픽셀 + 거리 → 월드 */
export const at = (px, py, d) => new THREE.Vector3((px - BW / 2) / F * d, EYE + (HZ - py) / F * d, -d);
const TL = new THREE.TextureLoader();
export const tex = async (u, mir) => { const t = await TL.loadAsync(u); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; if (mir) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
export const TIME = { value: 0 }, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const LIGHTS = { pos: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)), col: Array.from({ length: 4 }, () => new THREE.Vector3()) };
/** 그림자를 드리우는 빛의 높이: 실내 2.5, 바깥은 해·달 */
export const SUNY = { value: 2.5 };
export const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * ns(p); p = p * 2.03 + 17.; a *= .5; } return s; }`;
/* 인물·모루용 조명: 그림처럼 옆에서 드는 빛(앞뒤 거리는 절반만 반영) */
const LIT = `uniform vec4 lp[4]; uniform vec3 lc[4]; vec3 lit(vec3 c, vec3 n, vec3 amb, float rk, vec3 w){ vec3 o = c * amb * (.88 + .12 * n.y); float rim = pow(1. - clamp(n.z, 0., 1.), 2.2);
  for (int i = 0; i < 4; i++) { vec3 L = vec3(lp[i].xy - w.xy, .48), D = lp[i].xyz - w; D.z *= .5; float a = 1. / (1. + dot(D, D) / (lp[i].w * lp[i].w)); L = normalize(L); float nl = dot(n, L);
    o += c * lc[i] * a * (smoothstep(-.08, .55, nl) * 1.15 + .10); o += lc[i] * a * rim * smoothstep(0., .5, dot(n.xy, normalize(L.xy + 1e-4))) * rk * (.35 + c * 1.3); } return o; }`;
const VS = 'varying vec2 u; varying vec3 w, vn; void main(){ u = uv; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; vn = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }';
export const mat = (frag, uni = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: NOISE + LIT + 'varying vec2 u; varying vec3 w, vn; uniform float t;' + frag, uniforms: { t: TIME, lp: { value: LIGHTS.pos }, lc: { value: LIGHTS.col }, ...uni }, side: THREE.DoubleSide, ...o });
export const GLOW = `vec3 glow(float h){ vec3 c = mix(vec3(.10, .015, .01), vec3(.50, .045, .015), smoothstep(.12, .38, h)); c = mix(c, vec3(.92, .20, .03), smoothstep(.38, .64, h)); c = mix(c, vec3(1., .46, .09), smoothstep(.64, .84, h)); return mix(c, vec3(1., .80, .42), smoothstep(.84, 1.08, h)); }`;
export const ADD = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };

export class Stage {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(34, 1, 0.1, 40); this.pos = new THREE.Vector3(0, EYE, 0.1); this.aim = new THREE.Vector3(0, 1.2, -5.3); this.to = { pos: this.pos.clone(), aim: this.aim.clone(), fov: 34 }; this.rate = 2.4; this.sh = 0; this.kick = 0; this.mx = this.my = this.px = this.py = 0; this.fp = new THREE.Vector3(); this.fk = this.fTo = this.jy = this.jv = 0; this.fR = 6;
    this.comp = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); this.comp.addPass(new RenderPass(this.scene, this.cam)); this.comp.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.18, 0.5, 0.88));
    this.fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: TIME, asp: { value: 1 }, dim: { value: 0 }, hz: { value: new THREE.Vector4(0, 0, 26, 1) } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: NOISE + `uniform sampler2D tDiffuse; uniform float t, asp, dim; uniform vec4 hz; varying vec2 u; void main(){ vec2 p = u, d = (p - hz.xy) * vec2(asp, .62); float k = exp(-dot(d, d) * hz.z) * step(hz.y - .02, p.y); p.x += (ns(vec2(p.x * 60., p.y * 34. - t * 3.2)) - .5) * .0045 * k * hz.w;
      vec3 c = max(texture2D(tDiffuse, p).rgb, 0.); c = mix(c, .74 + .26 * (1. - exp(-(c - .74) / .26)), step(.74, c)); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.06); c = c * vec3(1.015, 1., .985) + (1. - smoothstep(0., .35, l)) * vec3(-.008, -.002, .014); c = mix(c, c * c * (3. - 2. * c), .28);
      vec2 q = (u - .5) * vec2(1.05, 1.15); c *= 1. - smoothstep(.28, .92, length(q)) * .6; c *= 1. - dim * .66; c += (h21(u * 913. + fract(t) * 7.) - .5) * .016; gl_FragColor = vec4(c, 1.); }` }); this.comp.addPass(this.fin);
    addEventListener('resize', () => this.size()); this.size(); addEventListener('pointermove', e => { this.mx = e.clientX / innerWidth - .5; this.my = e.clientY / innerHeight - .5; });
  }
  size() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2, 2560 / w); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.fin.uniforms.asp.value = w / h; this.cam.aspect = w / h; }
  shot(p, a, fov = 34, rate = 2.4) { this.to.pos.set(...p); this.to.aim.set(...a); this.to.fov = fov; this.rate = rate; }
  /** 타격 쪽으로 순간 다가가기: focus(점, 세기 0~1, 붙는 속도) · jolt(세기) 아래로 쿵 */
  focus(p, k, rate = 6) { if (p) this.fp.copy(p); this.fTo = k; this.fR = rate; }
  jolt(v) { this.jv -= v; }
  frame(dt) {
    this.fk += (this.fTo - this.fk) * (1 - Math.exp(-dt * this.fR)); for (let i = 0, h = Math.min(dt, .05) / 4; i < 4; i++) { this.jv += (-this.jy * 900 - this.jv * 26) * h; this.jy += this.jv * h; }
    const k = 1 - Math.exp(-dt * this.rate), c = this.cam, T = TIME.value; this.pos.lerp(this.to.pos, k); this.aim.lerp(this.to.aim, k); this.fov = lerp(this.fov ?? 34, this.to.fov, k);
    this.px += (this.mx - this.px) * Math.min(1, dt * 2.5); this.py += (this.my - this.py) * Math.min(1, dt * 2.5); this.sh *= Math.exp(-dt * 9); this.kick *= Math.exp(-dt * 8);
    c.position.set(this.pos.x + this.px * .34 + Math.sin(T * .31) * .012, this.pos.y - this.py * .14 + Math.sin(T * .43) * .008 + this.jy * .4, this.pos.z); const s = this.sh * .004;
    const f = this.fk * .42; c.lookAt(lerp(this.aim.x, this.fp.x, f) + this.px * .10 + Math.sin(T * 71) * s, lerp(this.aim.y, this.fp.y, f) - this.py * .05 + Math.sin(T * 89 + 1) * s + this.jy, this.aim.z);
    c.fov = this.fov * (1 - this.kick) * (1 - this.fk * .20) * (c.aspect < 1.7 ? Math.min(1.25, 1 + (1.7 - c.aspect) * .3) : 1); c.updateProjectionMatrix(); this.comp.render(); if (this.over?.on) { const r = this.r; r.autoClear = false; r.setRenderTarget(null); r.clearDepth(); r.render(this.over.scene, this.over.cam); r.autoClear = true; }
  }
  toScreen(v) { const p = _p.copy(v).project(this.cam); return { x: (p.x * .5 + .5) * innerWidth, y: (.5 - p.y * .5) * innerHeight }; }
  heat(v) { const s = this.toScreen(v); const q = this.fin.uniforms.hz.value; q.set(s.x / innerWidth, 1 - s.y / innerHeight, 26, q.w); }
  /** 화면 점 → 바닥 좌표 */
  floor(x, y) { const r = _p.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(this.cam).sub(this.cam.position); if (r.y > -.01) return null; return r.multiplyScalar(-this.cam.position.y / r.y).add(this.cam.position).clone(); }
}
const _p = new THREE.Vector3();

/* ---------- 방: 그림 픽셀마다 깊이를 정해 이은 그물 ---------- */
const box = (x0, y0, x1, y1, f = 7) => (x, y) => smooth(-f, f, Math.min(x - x0, x1 - x, y - y0, y1 - y)), bulge = (cx, r, k) => x => k * Math.sqrt(Math.max(0, 1 - ((x - cx) / r) ** 2));
const THINGS = [   // [마스크, 거리, 볼록]
  [box(1145, 60, 1338, 560), 6.62], [box(1060, 575, 1465, 775), 6.38], [box(1046, 535, 1462, 592), 6.08], [box(1300, 745, 1445, 842), 6.12], [box(862, 742, 1310, 838), 6.1],
  [box(1572, 390, 2400, 780, 14), 6.35], [box(1500, 748, 1736, 985), 4.72, bulge(1618, 118, .32)], [box(388, 582, 642, 866), 5.78, bulge(515, 127, .42)], [box(640, 640, 710, 832), 6.4], [box(916, 640, 1080, 750), 6.3],
  [box(62, 588, 412, 678), 5.62], [box(62, 670, 205, 905), 5.4], [box(300, 650, 372, 832), 5.8],
  [box(398, 55, 458, 376), 6.05], [box(584, 140, 650, 442), 6.05], [box(66, 200, 200, 560), 5.9], [box(1486, 20, 1550, 448), 5.95], [box(505, 278, 548, 548), 6.7], [box(1342, 268, 1470, 552), 6.6]];
export function roomDepth(x, y) {
  let d = y > 792 ? 2490 / (y - HZ) : 6.92; d = lerp(d, 5.1, smooth(170, -60, y));
  for (const [m, z, b] of THINGS) { const k = m(x, y); if (k > 0) d = lerp(d, Math.min(d, z - (b ? b(x) : 0)), k); }
  const o = ((x - 1226) / 92) ** 2 + ((y - 700) / 98) ** 2; if (o < 1.3 && y < 772) d = lerp(6.85, d, smooth(.8, 1.2, o));   // 화덕 안
  return d;
}
export function buildRoom(map) {
  const X0 = -420, X1 = BW + 420, Y0 = -160, Y1 = BH + 260, NX = 420, NY = 230, P = [], U = [], I = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const x = lerp(X0, X1, i / NX), y = lerp(Y0, Y1, j / NY), v = at(x, y, roomDepth(x, y)); P.push(v.x, v.y, v.z); U.push(x / BW, y / BH); }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const m = mat(`uniform sampler2D map; uniform float fire, dusk; void main(){ vec2 f = (u - vec2(.683, .672)) / vec2(.055, .10); float k = exp(-dot(f, f) * 1.4); vec2 p = u + k * vec2((fbm(vec2(u.x * 30., u.y * 26. + t * 1.9)) - .47) * .013, (fbm(vec2(u.x * 26. + 9., u.y * 22. + t * 2.6)) - .47) * .024);
    vec3 c = texture2D(map, p).rgb; { float l = dot(c, vec3(.3, .59, .11)); c = mix(c, l * vec3(1.42, .84, .50), dusk * smoothstep(-.02, .10, c.b - c.r) * smoothstep(.12, .4, l)); } vec3 a = c * (1. + k * (fire - 1.) * .9); a *= 1. + (fire - 1.) * .55 * smoothstep(.02, .3, c.r - c.b); a = mix(a, a * vec3(.86, .66, .40), k * smoothstep(.62, 1.25, dot(a, vec3(.33))) * .8); vec2 b = (u - vec2(.289, .581)) / vec2(.050, .0085); if (dot(b, b) < 1.) a += (ns(vec2(u.x * 150. + t * .5, u.y * 700. - t * .8)) - .5) * .10;
    for (int i = 1; i < 4; i++) { vec3 q = w - lp[i].xyz; a += (c + .02) * lc[i] * exp(-dot(q, q) / (lp[i].w * lp[i].w)) * 1.1; } gl_FragColor = vec4(a, 1.); }`, { map: { value: map }, fire: { value: 1 }, dusk: { value: 0 } });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; return q;
}

/* ---------- 인물 스프라이트 ---------- */
const PG = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
{ const uv = PG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
const FR = 'uniform vec4 fr; uniform float flip; vec2 cell(vec2 q){ q = clamp(vec2(mix(q.x, 1. - q.x, flip), q.y), .003, .997); return (q + fr.xy) * fr.zw; }';
export class Actor {
  constructor(stage, meta, texs, scale = 1) {
    this.meta = meta; this.tx = texs; this.k0 = scale; this.x = 0; this.z = -5.25; this.flip = false; this.f = 0; this.a_ = 1;
    const fr = { value: new THREE.Vector4() }, fl = { value: 0 }, map = { value: null }, nm = { value: null }; this.U = { fr, flip: fl, map, nm, al: { value: 1 }, amb: { value: new THREE.Vector3(.68, .65, .78) } };
    this.g = new THREE.Mesh(PG, mat(FR + `uniform sampler2D map, nm; uniform vec3 amb; uniform float al; void main(){ vec2 s = cell(u); vec4 c = texture2D(map, s); if (c.a < .02) discard; vec3 n = texture2D(nm, s).xyz * 2. - 1.; if (flip > .5) n.x = -n.x; n = normalize(n + vec3(0., 0., .001));
      vec3 o = lit(c.rgb, n, amb, .62, w); o *= .93 + .14 * fbm(w.xy * 14.); gl_FragColor = vec4(o, c.a * al); }`, this.U, { transparent: true, depthWrite: false }));
    // 그림자: 불빛에서 바닥으로 실제 투영
    this.s = new THREE.Mesh(PG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.U, L: { value: LIGHTS.pos[0] }, ly: SUNY },
      vertexShader: 'varying vec2 u; uniform vec4 L; uniform float ly; void main(){ u = uv; vec3 p = (modelMatrix * vec4(position, 1.)).xyz, l = vec3(L.x, ly, L.z - .5); p = l + (p - l) * (l.y / max(l.y - p.y, .5)); p.y = .006; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= .004 * gl_Position.w; }',
      fragmentShader: FR + 'uniform sampler2D map; uniform float al; varying vec2 u; void main(){ float up = 1. - u.y, s = 0.; for (int i = 0; i < 9; i++) s += texture2D(map, cell(u + (vec2(float(i % 3), float(i / 3)) - 1.) * (.005 + up * .03))).a; gl_FragColor = vec4(.03, .015, .05, s / 9. * .5 * al * (1. - up * .8)); }' }));
    this.b = new THREE.Mesh(new THREE.PlaneGeometry(.56, .22).rotateX(-Math.PI / 2), mat('void main(){ gl_FragColor = vec4(.03, .015, .05, .5 * smoothstep(1., .1, length(u * 2. - 1.))); }', {}, { transparent: true, depthWrite: false }));
    this.g.frustumCulled = this.s.frustumCulled = false; this.b.renderOrder = 1; this.s.renderOrder = 2; stage.scene.add(this.b, this.s, this.g); this.play('idle');
  }
  play(k, { loop = true, speed = 1, from = 0, to = null, done = null } = {}) { const a = this.meta[k]; if (this.k !== k) { this.U.map.value = this.tx[k][0]; this.U.nm.value = this.tx[k][1]; } this.k = k; this.a = a; this.loop = loop; this.speed = speed; this.f = from; this.end = to ?? a.n - 1; this.done = done; }
  base(k) { if (this.k !== k) this.play(k); }
  get tip() { const a = this.a, t = a.tip?.[Math.min(a.n - 1, Math.floor(this.f))]; if (!t) return null; return { x: this.x + (this.flip ? -1 : 1) * t[0] / a.m, y: -t[1] / a.m }; }
  tick(dt) {
    this.f += dt * this.a.fps * this.speed; if (this.loop) this.f %= this.a.n; else if (this.f >= this.end) { this.f = this.end; const d = this.done; this.done = null; d && d(); }
    const a = this.a, i = Math.min(a.n - 1, Math.floor(this.f)), m = a.m / this.k0, w = a.w / m, h = a.h / m, foot = (a.h - a.py) / m;
    for (const q of [this.g, this.s]) { q.position.set(this.x + ((this.flip ? a.px : a.w - a.px) - a.w / 2) / m, -foot, this.z); q.scale.set(w, h, 1); } this.U.fr.value.set(i % a.cols, Math.floor(i / a.cols), 1 / a.cols, 1 / a.rows); this.U.flip.value = +this.flip; this.g.renderOrder = 100 + this.z * 10; this.b.position.set(this.x, .008, this.z);
  }
}

/* ---------- 모루 (실제 3D, 손그림을 정면에서 입힘) ---------- */
export function buildAnvil(map, stumpH = .56) {
  const g = new THREE.Group(), pt = 14 * Math.PI / 180, m = mat(`uniform sampler2D map; void main(){ vec3 c = texture2D(map, u).rgb, n = normalize(vn), am = vec3(.66, .63, .74); float iron = step(.562, w.y), sp = 0.;
    if (iron > .5) { vec2 q = abs(n.z) > .6 ? w.xy : abs(n.y) > .6 ? w.xz : w.zy; float a = fbm(q * 26.), b = fbm(q * 90. + 3.), s = fbm(vec2(q.x * 14. + q.y * 5., q.y * 160.)), top = smoothstep(.835, .845, w.y); n = normalize(n + vec3(a - .47, b - .47, 0.) * .26 * (1. - top * .7)); c = mix(c, vec3(.27, .27, .31), .62) * (.74 + .38 * a + .16 * (b - .4)); c = mix(c, vec3(.34, .19, .12), smoothstep(.60, .78, a) * .30 * (1. - top)); c += (s - .4) * .05 + top * vec3(.13, .13, .15); c *= 1. - .35 * smoothstep(.70, .60, w.y); sp = .55 + top * .5; am *= .85; }
    else if (n.y > .7) { float r = length(w.xz - vec2(.09, -5.32)), g = ns(vec2(r * 150. + fbm(w.xz * 14.) * 5., 1.)); c = vec3(.235, .140, .088) * (.70 + .45 * g) * (.82 + .3 * fbm(w.xz * 40.)); }
    vec3 o = lit(c, n, am, .30, w); if (iron > .5) for (int i = 0; i < 4; i++) { vec3 D = lp[i].xyz - w; float at = 1. / (1. + dot(D, D) / (lp[i].w * lp[i].w)); o += lc[i] * at * pow(clamp(dot(n, normalize(normalize(D) + vec3(0., .25, 1.))), 0., 1.), 22.) * sp * .55; } gl_FragColor = vec4(o, 1.); }`, { map: { value: map } }), add = (geo, x, y, z, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.z = rz; g.add(q); return q; };
  const s = new THREE.Shape(), P = [[-.17, 0], [.17, 0], [.165, .035], [.10, .065], [.072, .10], [.072, .145], [.12, .19], [.13, .27], [-.24, .27], [-.24, .225], [-.12, .175], [-.072, .145], [-.072, .10], [-.10, .065], [-.165, .035]]; s.moveTo(...P[0]); P.slice(1).forEach(p => s.lineTo(...p)); s.closePath();
  add(new THREE.ExtrudeGeometry(s, { depth: .10, bevelEnabled: true, bevelSize: .008, bevelThickness: .012, bevelSegments: 3 }), 0, stumpH, -.05); add(new THREE.BoxGeometry(.375, .014, .125), -.055, stumpH + .282, 0);
  const hp = []; for (let i = 0; i <= 12; i++) { const k = i / 12; hp.push(new THREE.Vector2(Math.max(.004, .052 * Math.sqrt(1 - k * k * .985)), k * .25)); } add(new THREE.LatheGeometry(hp, 24), .125, stumpH + .225, 0, -Math.PI / 2 + .10);
  const R0 = .27, cg = new THREE.CylinderGeometry(R0 * .94, R0 * 1.1, stumpH, 60, 10, true), a = cg.attributes.position; for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getZ(i), a.getX(i)), k = 1 + .03 * Math.sin(an * 9) + .02 * Math.sin(an * 23 + a.getY(i) * 5) + .012 * Math.sin(an * 41); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } cg.computeVertexNormals(); add(cg, 0, stumpH / 2, 0);
  add(new THREE.CircleGeometry(R0 * .97, 48).rotateX(-Math.PI / 2), 0, stumpH, 0); for (const y of [.22, .8]) add(new THREE.CylinderGeometry(R0 * (1.135 - .15 * y), R0 * (1.15 - .15 * y), .045, 60, 1, true), 0, stumpH * y, 0);
  g.updateMatrixWorld(true); const v = new THREE.Vector3(); g.children.forEach(q => { const p = q.geometry.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(q.matrixWorld); uv[i * 2] = .5 + v.x; uv[i * 2 + 1] = .92 - (v.y * Math.cos(pt) - v.z * Math.sin(pt)); } q.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); });
  return g;
}

/* ---------- 입자 ---------- */
const MAXP = 900, QG = new THREE.PlaneGeometry(1, 1);
export class Particles {
  constructor(stage) {
    this.p = []; const g = this.g = new THREE.InstancedBufferGeometry(); g.index = QG.index; g.attributes.position = QG.attributes.position; this.A = ['a', 'b', 'c'].map(k => { const x = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, x); return x; });
    const q = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 a, b, c; varying vec2 u; varying vec4 vc; varying float k; void main(){ u = position.xy * 2.; vc = c; k = b.w; vec2 p = position.xy * b.yz; float s = sin(b.x), q = cos(b.x); p = mat2(q, s, -s, q) * p; gl_Position = projectionMatrix * viewMatrix * vec4(a.x + p.x, a.y + p.y, a.z, 1.); }',
      fragmentShader: NOISE + 'varying vec2 u; varying vec4 vc; varying float k; void main(){ float d = length(u); if (d > 1.) discard; if (k < .5) { float g = pow(1. - d, 1.6), c = smoothstep(.55, 0., d); gl_FragColor = vec4((vc.rgb * g + c * vc.rgb * .9) * vc.a, 0.); } else { float n = fbm(u * 1.7 + k * 13.); gl_FragColor = vec4(vc.rgb, 1.) * vc.a * smoothstep(1., .1, d + (n - .5) * .9); } }' })); q.frustumCulled = false; q.renderOrder = 300; stage.scene.add(q);
  }
  add(o) { if (this.p.length < MAXP) this.p.push({ z: -5.2, vx: 0, vy: 0, vz: 0, g: 0, dr: 0, s: .01, st: 0, life: 1, t: 0, r: 0, vr: 0, gr: 0, kind: 0, a: 1, seed: Math.random() * 50, ...o }); }
  tick(dt) {
    const P = this.p, [A, B, C] = this.A; let n = 0;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t > p.life) { P[i] = P[P.length - 1]; P.pop(); continue; } const d = Math.exp(-p.dr * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; if (p.fl) p.vx += Math.sin(TIME.value * 2.3 + p.seed) * p.fl * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; p.s += p.gr * dt; const fy = p.fy && p.x > p.x0 && p.x < p.x1 ? p.fy : .01; if (p.g && p.y < fy && p.y > fy - .12 && p.vy < 0) { p.y = fy; p.vy *= -.38; p.vx *= .6; if (p.vy < .12) { p.vy = 0; p.g = 0; p.vx = p.vz = 0; } } }
    for (const p of P) { const k = p.t / p.life, sp = Math.hypot(p.vx, p.vy); let al, r, w = p.s; if (!p.kind) { al = p.a * (k > .6 ? 1 - (k - .6) / .4 : Math.min(1, p.t * 30 + .3)) * (p.tw ? .55 + .45 * Math.sin(TIME.value * p.tw + p.seed) : 1); w += sp * p.st; r = Math.atan2(p.vy, p.vx); } else { al = p.a * Math.min(1, k * 5) * (1 - k) * (1 - k); r = p.r; }
      const c = p.c, q = p.kind || p.nc ? 0 : k; A.setXYZW(n, p.x, p.y, p.z, 0); B.setXYZW(n, r, w, p.s, p.kind ? 1 + p.seed % 5 : 0); C.setXYZW(n, c[0], c[1] * (1 - q * .55), c[2] * (1 - q * .8), al); n++; }
    this.g.instanceCount = n; for (const x of this.A) x.needsUpdate = true;
  }
}
