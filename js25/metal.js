/* 두드리는 대로 실제로 펴지는 쇠. 구간(seg)마다 진행도 p: 0 = 막대 그대로, 1 = 알맞음, 1.14↑ = 너무 얇음 */
import * as THREE from 'three';
import { mat, GLOW, clamp, lerp, smooth } from './engine.js';
export const SHAPES = {   // 구간 수, 처음/끝 길이, 날 폭, 좁아짐, 타격 효율
  dagger: { n: 3, L0: .24, L1: .36, W: .056, tp: .28, k: 1 }, sword: { n: 5, L0: .32, L1: .62, W: .064, tp: .30, k: 1 }, rapier: { n: 5, L0: .34, L1: .72, W: .034, tp: .35, k: 1.08 }, great: { n: 6, L0: .42, L1: .76, W: .104, tp: .22, k: .92 } };
const N = 132, M = 20, W0 = .046, T0 = .044;
export class Metal {
  constructor(bp) {
    this.bp = bp; this.d = SHAPES[bp]; this.p = new Array(this.d.n).fill(0); this.show = this.p.slice(); this.dent = new Float32Array(N + 1); this.heat = 0; this.hit = 0; this.hitS = .5; this.sq = this.sv = 0; this.w = new Float32Array(N + 1);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * M * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((N + 1) * M * 2), 2)); const I = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, e = b + M; I.push(a, b, c, b, e, c); } for (let j = 1; j < M - 1; j++) { I.push(0, j + 1, j); I.push(N * M, N * M + j, N * M + j + 1); } g.setIndex(I);
    this.mat = mat(GLOW + `uniform float heat, hit, hs, clip, inF; void main(){ if (w.y < clip) discard; vec2 q = vec2(u.x * 15., u.y * 1.7 + 5. + step(vn.y, 0.) * 9.); vec3 n = normalize(vn); { vec2 e = vec2(.35, 0.), k = q * 1.5; float a = ns(k); n = normalize(n + vec3(0., 0., u.y * .55) + vec3(a - ns(k + e.xy), 0., a - ns(k + e.yx)) * 1.7); } float s1 = fbm(q), s2 = fbm(q * 3.1 + 7.), core = 1. - abs(u.y); float h = heat * (.80 + .26 * core) - (s1 - .45) * .36 * heat - smoothstep(.10, .0, u.x) * .30 * heat; h += hit * exp(-pow((u.x - hs) * 7., 2.)) * .22;
      float sc = smoothstep(.57, .70, s2 + (.5 - core) * .16) * smoothstep(.15, .5, heat), nl = clamp(dot(n, normalize(vec3(.45, .75, .45))), 0., 1.); vec3 cold = lit(vec3(.36, .37, .42) * (.70 + .6 * s2), n, vec3(.45) + nl * .55, .8, w) + pow(nl, 14.) * .35; cold = mix(cold, vec3(.085, .055, .06) * (.6 + .8 * s2) + vec3(.55, .20, .05) * pow(1. - core, 3.) * .55, inF);
      vec3 o = mix(cold, glow(h) * mix(.55 + .80 * nl, 1.22, smoothstep(.80, 1.02, h)), smoothstep(.10, .34, h)); o = mix(o, glow(h * .55) * .62, sc * .55); { float up = smoothstep(-.95, .95, vn.y), q2 = heat + (s1 - .47) * .16 - (1. - up) * .07; vec3 f = mix(vec3(.42, .03, .012), vec3(.88, .13, .02), smoothstep(.34, .60, q2)); f = mix(f, vec3(1., .33, .03), smoothstep(.60, .78, q2)); f = mix(f, vec3(1., .52, .08), smoothstep(.76, .92, q2)); f = mix(f, vec3(1., .86, .52), smoothstep(.94, 1.04, q2)); o = mix(o, f * (.90 + .18 * up), inF * smoothstep(.26, .46, heat)); o *= 1. - inF * .5 * smoothstep(.16, .0, vn.y + .95); } gl_FragColor = vec4(o, 1.); }`, { heat: { value: 0 }, hit: { value: 0 }, hs: { value: .5 }, clip: { value: -9 }, inF: { value: 0 } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.top = new THREE.Mesh(g, this.mat.clone()); this.top.material.uniforms.t = this.mat.uniforms.t; this.top.material.uniforms.lp = this.mat.uniforms.lp; this.top.material.uniforms.lc = { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }; this.top.frustumCulled = false; this.build();
  }
  /** s(0..1) 위치의 진행도(구간 사이는 부드럽게) */
  prog(s, a = this.show) { const n = a.length, x = clamp(s * n - .5, 0, n - 1), i = Math.floor(x), f = smooth(0, 1, x - i); return lerp(a[i], a[Math.min(n - 1, i + 1)], f); }
  /** 목표 폭(반쪽) */
  goal(s) { const d = this.d, tang = lerp(.42, 1, smooth(.085, .10, s)), tip = s > .84 ? Math.sqrt(Math.max(0, 1 - ((s - .84) / .16) ** 1.7)) : 1; return d.W / 2 * tang * (1 - d.tp * s) * tip; }
  get len() { return lerp(this.d.L0, this.d.L1, clamp(this.show.reduce((a, b) => a + b) / this.d.n, 0, 1.15)); }
  build() {
    const P = this.g.attributes.position, U = this.g.attributes.uv, L = this.len; this.L = L;
    for (let i = 0; i <= N; i++) { const s = i / N, p = this.prog(s), k = clamp(p, 0, 1), sq = this.sq * Math.exp(-(((s - this.hitS) * this.d.n * 1.05) ** 2)), over = Math.max(0, p - 1.08), end = Math.min(1, Math.min(s, 1 - s) * 26 + .72), de = this.dent[i];
      let w = lerp(W0 / 2 * end, this.goal(s), smooth(0, 1, k)) * (1 + over * .9 + de * (.9 - .4 * k) + sq * .34), t = lerp(T0 / 2 * end, .0055, Math.pow(k, .8)) * (1 - de * .5) * (1 - sq * .45) / (1 + over); w = Math.max(w, .0012); this.w[i] = w;
      for (let j = 0; j < M; j++) { const a = (j + .5) / M * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = lerp(.35, 1.35, k), z = Math.sign(c) * Math.pow(Math.abs(c), e) * w, y = Math.sign(q) * Math.pow(Math.abs(q), e) * t; P.setXYZ(i * M + j, s * L, y, z); U.setXY(i * M + j, s, c); } }
    P.needsUpdate = U.needsUpdate = true; this.g.computeVertexNormals();
  }
  strike(seg, gain, spill, all = 0) {
    const n = this.d.n; this.p = this.p.map((v, i) => v + gain * (i === seg ? 1 : Math.abs(i - seg) === 1 ? spill : all)); this.hit = 1; this.sq = clamp(gain * 3.4, .25, 1.1); this.sv = 0; this.hitS = (seg + .5) / n; const c = this.hitS + (Math.random() - .5) * .08;
    for (let i = 0; i <= N; i++) { const s = i / N, k = Math.exp(-(((s - c) * n * 1.4) ** 2)); this.dent[i] = this.dent[i] * (1 - k * .55) + k * .055 * Math.cos((s - c) * n * 5.5); }
  }
  tick(dt, held = false) { let mv = false; if (!held && (Math.abs(this.sq) > .004 || Math.abs(this.sv) > .05)) { for (let i = 0; i < 4; i++) { this.sv += (-this.sq * 620 - this.sv * 24) * dt / 4; this.sq += this.sv * dt / 4; } mv = true; } else if (held) mv = true; for (let i = 0; i < this.p.length; i++) { const d = this.p[i] - this.show[i]; if (Math.abs(d) > .0005) { this.show[i] += d * Math.min(1, dt * 22); mv = true; } } if (mv) this.build(); this.hit *= Math.exp(-dt * 5); for (const m of [this.mat, this.top.material]) { const u = m.uniforms; u.heat.value = this.heat; u.hit.value = this.hit; u.hs.value = this.hitS; } }
  /** 모양 점수 0..1 */
  get shape() { return this.p.reduce((a, p) => a + clamp(1 - Math.max(0, Math.abs(p - 1.02) - .10) * 1.7), 0) / this.p.length; }
}
