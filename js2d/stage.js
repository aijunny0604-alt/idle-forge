/* 손그림 2D 무대: 배경 그림 + 스프라이트(색·노멀 아틀라스) + 실시간 조명 + 입자.
   좌표 = 배경 그림 픽셀(1792×1024, y는 아래로). 색은 화면 색 그대로 다룬다(선형 변환 없음). */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export const BW = 1792, BH = 1024, MPX = 300;   // MPX = 무대 1미터당 픽셀
const TL = new THREE.TextureLoader();
export const tex = async (u) => { const t = await TL.loadAsync(u); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
const V = 'varying vec2 u; varying vec2 w; void main(){ u = uv; vec4 p = modelMatrix * vec4(position, 1.); w = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }';
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * ns(p); p = p * 2.03 + 17.; a *= .5; } return s; }`;
/* 빛: xy 위치, z 화면 앞쪽 높이, w 반지름 / 색(세기 포함) */
export const LIGHTS = { pos: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 100, 1)), col: Array.from({ length: 4 }, () => new THREE.Vector3()) };
const LU = { lp: { value: LIGHTS.pos }, lc: { value: LIGHTS.col } };
export const TIME = { value: 0 };
const geo = (() => { const g = new THREE.PlaneGeometry(1, 1); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i)); return g; })();   // y 아래 방향, uv (0,0) = 왼쪽 위
export function quad(mat, x, y, w, h, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x + w / 2, y + h / 2, z); m.scale.set(w, h, 1); m.frustumCulled = false; m.renderOrder = z; return m; }
export const shader = (frag, uni = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: NOISE + 'varying vec2 u; varying vec2 w; uniform float t; uniform vec4 lp[4]; uniform vec3 lc[4];' + frag, uniforms: { t: TIME, ...LU, ...uni }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });
export const ADD = { blending: THREE.AdditiveBlending };

export class Stage {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(0, 1, 0, 1, -100, 100); this.cam.position.z = 50;
    this.look = { x: 880, y: 560, z: 1.12 }; this.to = { ...this.look }; this.rate = 2.2; this.sh = 0; this.kick = 0; this.px = 0; this.py = 0; this.mx = 0; this.my = 0;
    this.comp = new EffectComposer(this.r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.comp.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.20, 0.5, 0.86); this.comp.addPass(this.bloom);
    this.fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: TIME, asp: { value: 1 }, vig: { value: 1 }, hz: { value: new THREE.Vector4(0, 0, 0, 0) }, dim: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: NOISE + `uniform sampler2D tDiffuse; uniform float t, asp, vig, dim; uniform vec4 hz; varying vec2 u;
      void main(){ vec2 p = u; vec2 d = (p - hz.xy) * vec2(asp, .62); float k = exp(-dot(d, d) * hz.z) * step(hz.y - .02, p.y); p.x += (ns(vec2(p.x * 60., p.y * 34. - t * 3.2)) - .5) * .0045 * k * hz.w;
        vec3 c = max(texture2D(tDiffuse, p).rgb, 0.); c = mix(c, .74 + .26 * (1. - exp(-(c - .74) / .26)), step(.74, c)); float l = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(l), c, 1.06); c = c * vec3(1.015, 1., .985) + (1. - smoothstep(0., .35, l)) * vec3(-.008, -.002, .014);   // 그늘은 푸르게
        c = mix(c, c * c * (3. - 2. * c), .28); vec2 q = (u - .5) * vec2(1.05, 1.15); c *= 1. - vig * smoothstep(.28, .92, length(q)) * .62;
        c *= 1. - dim * .72; c += (h21(u * 913. + fract(t) * 7.) - .5) * .016; gl_FragColor = vec4(c, 1.); }` });
    this.comp.addPass(this.fin); addEventListener('resize', () => this.size()); this.size();
    addEventListener('pointermove', e => { this.mx = e.clientX / innerWidth - 0.5; this.my = e.clientY / innerHeight - 0.5; });
  }
  size() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2, 2560 / w); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.fin.uniforms.asp.value = w / h; }
  view() { const a = innerWidth / innerHeight, L = this.look; let h = BH / L.z, w = h * a; const mw = BW - 24; if (w > mw) { w = mw; h = w / a; } return { w, h }; }
  frame(dt) {
    const L = this.look, k = 1 - Math.exp(-dt * this.rate); for (const c in L) L[c] += (this.to[c] - L[c]) * k;
    this.px += (this.mx * 26 - this.px) * Math.min(1, dt * 2.5); this.py += (this.my * 12 - this.py) * Math.min(1, dt * 2.5);
    this.sh *= Math.exp(-dt * 9); this.kick *= Math.exp(-dt * 8); const { w, h } = this.view(), kz = 1 - this.kick, vw = w * kz, vh = h * kz;
    const sx = (Math.sin(TIME.value * 71) + Math.sin(TIME.value * 113)) * this.sh, sy = Math.sin(TIME.value * 89 + 1) * this.sh * 1.4;
    const cx = Math.max(w / 2 + 6, Math.min(BW - w / 2 - 6, L.x + this.px)) + sx, cy = Math.max(h / 2 + 4, Math.min(BH - h / 2 - 4, L.y + this.py)) + sy;
    this.c = { x: cx, y: cy, w: vw, h: vh }; Object.assign(this.cam, { left: cx - vw / 2, right: cx + vw / 2, top: cy - vh / 2, bottom: cy + vh / 2 }); this.cam.updateProjectionMatrix();
    this.comp.render();
  }
  /** 무대 좌표 → 화면 px */
  toScreen(x, y) { const c = this.c || { x: 896, y: 512, w: 1, h: 1 }; return { x: ((x - c.x) / c.w + 0.5) * innerWidth, y: ((y - c.y) / c.h + 0.5) * innerHeight, s: innerWidth / c.w }; }
  heat(x, y, str) { const s = this.toScreen(x, y); this.fin.uniforms.hz.value.set(s.x / innerWidth, 1 - s.y / innerHeight, 26, str); }
}

/* ---------- 배경: 시차 + 불빛 반응 + 살아 있는 불길 ---------- */
export const bgMat = (map) => shader(`uniform sampler2D map; uniform vec2 par; uniform float fire;
  void main(){ float d = smoothstep(.74, 1., u.y); d += smoothstep(.12, 0., u.y) * .8;
    vec2 p = u + par * d;
    vec2 f = (u - vec2(.683, .672)) / vec2(.055, .10); float k = exp(-dot(f, f) * 1.4);   // 화덕 속 불길 그림을 일렁이게
    p += k * vec2((fbm(vec2(u.x * 30., u.y * 26. + t * 1.9)) - .47) * .013, (fbm(vec2(u.x * 26. + 9., u.y * 22. + t * 2.6)) - .47) * .024);
    vec3 c = texture2D(map, p).rgb; vec3 a = c * (1. + k * (fire - 1.) * .9);
    float warm = smoothstep(.02, .3, c.r - c.b); a *= 1. + (fire - 1.) * .55 * warm;   // 불빛 받은 곳만 함께 흔들림
    vec2 b1 = (u - vec2(.289, .581)) / vec2(.050, .0085); if (dot(b1, b1) < 1.) a += (ns(vec2(u.x * 150. + t * .5, u.y * 700. - t * .8)) - .5) * .10;   // 물통 수면
    for (int i = 1; i < 4; i++) { vec2 q = w - lp[i].xy; a += (c + .02) * lc[i] * exp(-dot(q, q * vec2(1., 1.25)) / (lp[i].w * lp[i].w)) * 1.1; }
    gl_FragColor = vec4(a, 1.); }`, { map: { value: map }, par: { value: new THREE.Vector2() }, fire: { value: 1 } }, { transparent: false });

/* ---------- 스프라이트: 노멀로 불빛을 실제 방향에서 받음 ---------- */
const LIT = `vec3 lit(vec3 c, vec3 n, vec3 amb, float rimK){ vec3 o = c * amb * (.86 + .14 * -n.y);
  float rim = pow(1. - clamp(n.z, 0., 1.), 2.2);
  for (int i = 0; i < 4; i++) { vec3 L = vec3(lp[i].xy - w, lp[i].z); float d2 = dot(L, L), at = 1. / (1. + d2 / (lp[i].w * lp[i].w)); L /= sqrt(d2); float nl = dot(n, L);
    o += c * lc[i] * at * (smoothstep(-.08, .55, nl) * 1.15 + .10); o += lc[i] * at * rim * smoothstep(.0, .5, dot(n.xy, normalize(L.xy))) * rimK * (.35 + c * 1.3); }
  return o; }`;
export const spriteMat = (map, nm, cols, rows) => shader(LIT + `uniform sampler2D map, nm; uniform vec4 fr; uniform vec3 amb; uniform float flip, rk; uniform vec2 px;
  void main(){ vec2 q = clamp(vec2(mix(u.x, 1. - u.x, flip), u.y), px, 1. - px); vec2 s = (q + fr.xy) * fr.zw; vec4 c = texture2D(map, s); if (c.a < .02) discard;
    vec3 n = texture2D(nm, s).xyz * 2. - 1.; n.y = -n.y; if (flip > .5) n.x = -n.x; n = normalize(n + vec3(0, 0, .001));
    vec3 o = lit(c.rgb, n, amb, rk); float g = fbm(w * .045); o *= .93 + .14 * g;   // 붓 자국 농담(무대에 고정)
    gl_FragColor = vec4(o, c.a); }`, { map: { value: map }, nm: { value: nm }, fr: { value: new THREE.Vector4(0, 0, 1 / cols, 1 / rows) }, amb: { value: new THREE.Vector3(.58, .56, .70) }, flip: { value: 0 }, rk: { value: .62 }, px: { value: new THREE.Vector2(.003, .003) } });
/** 바닥 그림자: 불 반대쪽으로 길게 눕힌 실루엣 */
export const shadowMat = (map, cols, rows) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: map }, fr: { value: new THREE.Vector4(0, 0, 1 / cols, 1 / rows) }, flip: { value: 0 }, sk: { value: -0.8 }, a: { value: .5 } },
  vertexShader: 'varying vec2 u; uniform float sk; void main(){ u = uv; vec4 p = modelMatrix * vec4(position.x, 0., 0., 1.); float up = 1. - uv.y; vec4 b = modelMatrix * vec4(position.x, .5, 0., 1.); float H = length(modelMatrix[1].xyz); b.x += up * H * sk; b.y += up * H * .17; gl_Position = projectionMatrix * viewMatrix * b; }',
  fragmentShader: `uniform sampler2D map; uniform vec4 fr; uniform float flip, a; varying vec2 u; void main(){ float up = 1. - u.y, s = 0.; for (int i = 0; i < 9; i++) { vec2 o = (vec2(float(i % 3), float(i / 3)) - 1.) * (.004 + up * .035); vec2 q = clamp(vec2(mix(u.x, 1. - u.x, flip), u.y) + o, .004, .996); s += texture2D(map, (q + fr.xy) * fr.zw).a; }
    gl_FragColor = vec4(.03, .015, .05, s / 9. * a * (1. - up * .75)); }` });
export const blobMat = () => shader('uniform float a; void main(){ vec2 p = u * 2. - 1.; gl_FragColor = vec4(.03, .015, .05, a * smoothstep(1., .1, length(p))); }', { a: { value: .55 } });

export class Actor {
  constructor(stage, base, meta, texs) {
    this.s = stage; this.meta = meta; this.tx = texs; this.x = 0; this.y = 0; this.flip = false; this.f = 0; this.k = null; this.z = 20; this.speed = 1;
    this.g = quad(spriteMat(texs.idle[0], texs.idle[1], 1, 1), 0, 0, 1, 1, 20); this.sh = quad(shadowMat(texs.idle[0], 1, 1), 0, 0, 1, 1, 5); this.bl = quad(blobMat(), 0, 0, 150, 30, 4);
    stage.scene.add(this.bl, this.sh, this.g); this.play('idle');
  }
  play(k, { loop = true, speed = 1, from = 0, to = null, done = null } = {}) { const a = this.meta[k]; if (this.k !== k) { for (const m of [this.g.material, this.sh.material]) m.uniforms.map.value = this.tx[k][0]; this.g.material.uniforms.nm.value = this.tx[k][1]; } this.k = k; this.a = a; this.loop = loop; this.speed = speed; this.f = from; this.end = to ?? a.n - 1; this.done = done; }
  get tip() { const a = this.a, t = a.tip?.[Math.min(a.n - 1, Math.floor(this.f))]; if (!t) return null; const s = MPX / a.m; return { x: this.x + (this.flip ? -1 : 1) * t[0] * s, y: this.y + t[1] * s }; }
  tick(dt) {
    const a = this.a; this.f += dt * a.fps * this.speed;
    if (this.loop) this.f %= a.n; else if (this.f >= this.end) { this.f = this.end; const d = this.done; this.done = null; d && d(); }
    const A = this.a, i = Math.min(A.n - 1, Math.floor(this.f)), s = MPX / A.m, w = A.w * s, h = A.h * s, ox = (this.flip ? A.w - A.px : A.px) * s, x = this.x - ox, y = this.y - A.py * s;
    for (const q of [this.g, this.sh]) { q.position.set(x + w / 2, y + h / 2, 0); q.scale.set(w, h, 1); q.material.uniforms.fr.value.set(i % A.cols, Math.floor(i / A.cols), 1 / A.cols, 1 / A.rows); q.material.uniforms.flip.value = +this.flip; }
    this.g.renderOrder = this.z; this.sh.position.y = y + h / 2 - (A.h - A.py) * s; this.bl.position.set(this.x, this.y - 6, 0);
    const F = LIGHTS.pos[0]; this.sh.material.uniforms.sk.value = Math.max(-1.1, Math.min(1.1, (this.x - F.x) / 420));
  }
}

/* ---------- 입자 (인스턴스 한 번에) ---------- */
const MAXP = 900;
export class Particles {
  constructor(stage) {
    this.p = []; const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes.position = geo.attributes.position; g.attributes.uv = geo.attributes.uv;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4);
    g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.setAttribute('c', this.c); this.g = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 a, b, c; varying vec2 u; varying vec4 vc; varying float k; void main(){ u = position.xy * 2.; vc = c; k = b.w; vec2 p = position.xy * vec2(a.z, a.w); float s = sin(b.x), q = cos(b.x); p = mat2(q, s, -s, q) * p; gl_Position = projectionMatrix * viewMatrix * vec4(a.xy + p, 0., 1.); }',
      fragmentShader: NOISE + `varying vec2 u; varying vec4 vc; varying float k; void main(){ float d = length(u); if (d > 1.) discard;
        if (k < .5) { float g = pow(1. - d, 1.6), c = smoothstep(.55, 0., d); gl_FragColor = vec4((vc.rgb * g + c * vc.rgb * .9) * vc.a, 0.); }   // 불티
        else { float n = fbm(u * 1.7 + k * 13.); float g = smoothstep(1., .1, d + (n - .5) * .9); gl_FragColor = vec4(vc.rgb, 1.) * vc.a * g; } }` });   // 연기·김
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 40; stage.scene.add(q);
  }
  add(o) { if (this.p.length < MAXP) this.p.push({ vx: 0, vy: 0, g: 0, dr: 0, s: 3, st: 0, life: 1, t: 0, r: 0, vr: 0, gr: 0, kind: 0, floor: 1e9, a: 1, ...o }); }
  tick(dt) {
    let n = 0; const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt; if (p.t > p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const d = Math.exp(-p.dr * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt; if (p.fl) { p.vx += Math.sin(TIME.value * 2.3 + p.seed) * p.fl * dt; } p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.s += p.gr * dt;
      if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.38; p.vx *= 0.6; if (p.vy > -30) { p.vy = 0; p.g = 0; p.vx *= .5; } }
    }
    for (const p of P) {
      const k = p.t / p.life, sp = Math.hypot(p.vx, p.vy); let al, r, w = p.s, h = p.s;
      if (p.kind === 0) { al = p.a * (k > .6 ? 1 - (k - .6) / .4 : Math.min(1, p.t * 30 + .3)) * (p.tw ? .55 + .45 * Math.sin(TIME.value * p.tw + p.seed) : 1); w = p.s + sp * p.st; r = Math.atan2(p.vy, p.vx); } else { al = p.a * Math.min(1, k * 5) * (1 - k) * (1 - k); r = p.r; }
      const c = p.c, cool = p.kind === 0 && !p.nc ? k : 0; this.a.setXYZW(n, p.x, p.y, w, h); this.b.setXYZW(n, r, 0, 0, p.kind ? 1 + (p.seed % 5) : 0); this.c.setXYZW(n, c[0], c[1] * (1 - cool * .55), c[2] * (1 - cool * .8), al); n++;
    }
    this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}
