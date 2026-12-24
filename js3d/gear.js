// 린의 장비: 검과 어깨 갑옷을 단면·곡면으로 직접 깎는다 (금속은 달빛을 받을 때만 번쩍인다)
import * as THREE from 'three';
import { MOON } from './world.js';
const V3 = THREE.Vector3, C = h => new THREE.Color(h), sst = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const STEEL = '#8794a8', EDGE = '#d5deea', DARK = '#262c3b', DARK2 = '#3a4358', GOLD = '#b98a3e', RED = '#8e1626', LEATH = '#3a1218';
const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([80, 80, 130, 190, 235, 255, 255, 255]), 8, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
/** 삼각형을 모으는 통: 색과 금속 정도를 꼭짓점마다 적는다 */
class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
  tri(a, b, c, col, me, na, nb, nc) { const f = na ? null : new V3().subVectors(b, a).cross(new V3().subVectors(c, a)).normalize(); for (const [v, n] of [[a, na], [b, nb], [c, nc]]) { this.p.push(v.x, v.y, v.z); const q = n || f; this.n.push(q.x, q.y, q.z); this.c.push(col.r, col.g, col.b); this.m.push(me); } }
  quad(a, b, c, d, col, me) { this.tri(a, b, c, col, me); this.tri(a, c, d, col, me); }
  /** 격자 곡면: 법선을 이어 붙여 매끈하게 */
  grid(G, col, me, flip) {
    const U = G.length, W = G[0].length, N = G.map((r, i) => r.map((_, j) => { const a = G[Math.min(U - 1, i + 1)][j], b = G[Math.max(0, i - 1)][j], c = G[i][Math.min(W - 1, j + 1)], d = G[i][Math.max(0, j - 1)]; const n = new V3().subVectors(a, b).cross(new V3().subVectors(c, d)); if (n.lengthSq() < 1e-14) n.set(0, 1, 0); return n.normalize().multiplyScalar(flip ? -1 : 1); }));
    for (let i = 0; i < U - 1; i++) for (let j = 0; j < W - 1; j++) { const k = typeof col === 'function' ? col(i / (U - 1), j / (W - 1)) : col, a = [i, j], b = [i + 1, j], c = [i + 1, j + 1], d = [i, j + 1], g = q => G[q[0]][q[1]], n = q => N[q[0]][q[1]]; const T = (x, y, z) => flip ? this.tri(g(x), g(z), g(y), k, me, n(x), n(z), n(y)) : this.tri(g(x), g(y), g(z), k, me, n(x), n(y), n(z)); T(a, b, c); T(a, c, d); }
  }
  tube(P, r, col, me, S = 8) { const G = P.map((p, i) => { const t = new V3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), u = new V3(0, 0, 1).cross(t); if (u.lengthSq() < .01) u.set(1, 0, 0).cross(t); u.normalize(); const v = new V3().crossVectors(t, u), R = typeof r === 'function' ? r(i / (P.length - 1)) : r; return Array.from({ length: S + 1 }, (_, j) => { const a = -j / S * Math.PI * 2; return p.clone().addScaledVector(u, Math.cos(a) * (R.x ?? R)).addScaledVector(v, Math.sin(a) * (R.y ?? R)); }); }); this.grid(G, col, me); }
  geo() {
    const g = new THREE.BufferGeometry(), A = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('color', A(this.c, 3)); g.setAttribute('aM', A(this.m, 1));
    const M = new Map(), K = i => `${Math.round(this.p[i * 3] * 4e3)},${Math.round(this.p[i * 3 + 1] * 4e3)},${Math.round(this.p[i * 3 + 2] * 4e3)}`, n = this.p.length / 3, o = []; for (let i = 0; i < n; i++) { const k = K(i); if (!M.has(k)) M.set(k, new V3()); const s = M.get(k); s.x += this.n[i * 3]; s.y += this.n[i * 3 + 1]; s.z += this.n[i * 3 + 2]; } for (let i = 0; i < n; i++) { const s = M.get(K(i)).clone().normalize(); o.push(s.x, s.y, s.z); } g.setAttribute('oN', A(o, 3)); return g;
  }
}
const mat = (() => {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide }), moon = MOON.toArray().map(x => x.toFixed(3)).join(', ');
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aM; varying float vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vM;').replace('#include <opaque_fragment>', `vec3 gv = normalize(vViewPosition), gm = normalize((viewMatrix * vec4(${moon}, 0.)).xyz), gr = reflect(-gv, normal); float gb = dot(gr, gm), gu = dot(gr, (viewMatrix * vec4(0., 1., 0., 0.)).xyz), gf = pow(1. - abs(dot(gv, normal)), 3.); outgoingLight *= mix(1., .62 + .38 * smoothstep(-.5, .4, gu), vM); outgoingLight += diffuseColor.rgb * vM * vec3(.85, .95, 1.1) * (.35 * smoothstep(.42, .50, gb) + .75 * smoothstep(.84, .88, gb)); outgoingLight += vec3(.45, .65, .85) * gf * .22;\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'gear'; return m;
})();
const line = th => { const m = new THREE.MeshBasicMaterial({ color: '#080a10', side: THREE.BackSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(oN) * ${th.toFixed(5)};`).replace('#include <common>', '#include <common>\nattribute vec3 oN;'); }; m.customProgramCacheKey = () => 'gearl' + th; return m; };
const wrap = (b, th) => { const g = b.geo(), G = new THREE.Group(), m = new THREE.Mesh(g, mat); m.castShadow = true; G.add(m, new THREE.Mesh(g, line(th))); G.traverse(o => { o.raycast = () => {}; }); return G; };
const lathe = (b, P, col, me, S = 14) => b.grid(P.map(([y, r]) => Array.from({ length: S + 1 }, (_, j) => { const a = j / S * Math.PI * 2; return new V3(Math.cos(a) * r, y, -Math.sin(a) * r); })), C(col), me, true);

/** 장검: 손잡이가 원점, 날은 +y. 길고 곧은 날, 가운데는 검게 파내고 날끝만 하얗게 벼렸다 */
export function makeSword(L = .98) {
  const b = new Bag(), y0 = .115, N = 26, st = i => { const t = i / N, y = y0 + (L - y0) * t, tip = sst(.86, 1, t); let w = (.0265 - .0075 * t) * Math.sqrt(Math.max(0, 1 - tip * tip)); w += .012 * Math.pow(Math.max(0, 1 - t / .07), 2); return { y, w: Math.max(w, .0006), d: (.0062 - .0024 * t) * (1 - .85 * tip), f: 1 - sst(.60, .74, t) }; };
  const E = C(EDGE), S = C(STEEL), D = C(DARK), G = C(GOLD);
  for (let i = 0; i < N; i++) { const a = st(i), c = st(i + 1); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const v = (q, x, z) => new V3(q.w * x * sx, q.y, q.d * z * sz), Q = (x0, z0, x1, z1, col, me) => { const A = v(a, x0, z0), B = v(c, x0, z0), K = v(c, x1, z1), J = v(a, x1, z1); if (sx * sz > 0) b.quad(A, B, K, J, col, me); else b.quad(A, J, K, B, col, me); };
    Q(1, 0, .66, .72, E, 1); Q(.66, .72, .34, 1, S, 1); if ((a.f + c.f) / 2 > .5) { Q(.34, 1, .27, .5, G, 1); Q(.27, .5, 0, .42, D, .55); } else Q(.34, 1, 0, 1.06, S, 1); } }
  // 날밑: 날 쪽으로 휘어 오르는 두 가지, 끝은 잎처럼 벌어진다
  for (const s of [-1, 1]) { const P = Array.from({ length: 15 }, (_, i) => { const t = i / 14; return new V3(s * (.010 + .108 * t), .104 - .012 * Math.sin(t * Math.PI) + .040 * t * t * t, 0); }); b.tube(P, t => { const k = t < .74 ? 1 - t * .55 : .59 + Math.sin((t - .74) / .26 * Math.PI * .92); return { x: .0105 * k, y: .0085 * k }; }, C(DARK2), 1, 10); b.tube(P.slice(1, 11).map(p => p.clone().add(new V3(0, .0085, 0))), .0024, G, 1, 6); }
  lathe(b, [[.080, 0], [.081, .0150], [.090, .0205], [.104, .0215], [.116, .0170], [.124, .0105], [.125, 0]], DARK2, 1, 8);
  for (const z of [-1, 1]) { const P = Array.from({ length: 13 }, (_, i) => new V3(Math.cos(i / 6 * Math.PI) * .0098, .102 + Math.sin(i / 6 * Math.PI) * .0118, z * .0208)), top = new V3(0, .102, z * .0272); b.tube(P, .0025, G, 1, 6); for (let i = 0; i < 12; i++) z > 0 ? b.tri(top, P[i], P[i + 1], C(RED), .9) : b.tri(top, P[i + 1], P[i], C(RED), .9); }
  // 손잡이: 가죽을 비스듬히 감고 금 고리로 조인다
  const H = [], R = 46, SS = 14; for (let i = 0; i <= R; i++) { const t = i / R, y = -.105 + .185 * t; H.push(Array.from({ length: SS + 1 }, (_, j) => { const a = j / SS * Math.PI * 2, u = ((t * 9 + a / Math.PI / 2) % 1 + 1) % 1, r = .0118 + .0016 * Math.sin(t * Math.PI) + .0014 * Math.sqrt(Math.max(0, Math.sin(u * Math.PI))); return new V3(Math.cos(a) * r * .88, y, -Math.sin(a) * r * 1.08); })); } b.grid(H, C(LEATH), .15, true);
  for (const y of [-.104, -.012, .078]) lathe(b, [[y - .005, .0120], [y - .003, .0158], [y + .003, .0158], [y + .005, .0120]], GOLD, 1, 12);
  lathe(b, [[-.150, 0], [-.148, .0075], [-.139, .0150], [-.127, .0195], [-.116, .0160], [-.106, .0110]], DARK2, 1, 8); lathe(b, [[-.129, .0190], [-.127, .0212], [-.125, .0190]], GOLD, 1, 12);
  const g = wrap(b, .0016); g.name = 'rineSword'; return g;
}
/** 어깨 갑옷: 겹쳐 내려오는 철판 석 장, 가장자리는 금테. s = 팔이 뻗는 쪽(+1/-1), f = 앞쪽(+1/-1) */
export function makePauldron(s, f, r = .092) {
  const b = new Bag(), rad = Math.PI / 180, O = new V3(-s * .014, -.012, 0), g1 = C(GOLD), pt = (a, q, k) => { a *= rad; q *= rad; const cy = Math.cos(q); return new V3(s * Math.sin(a) * cy * 1.10, Math.cos(a) * cy * .98, f * Math.sin(q) * 1.02).multiplyScalar(r * k).add(O); };
  const plate = (a0, a1, qm, k, pk, base) => { const U = 14, W = 26, G = [], In = [], hi = q => a1 + pk * Math.pow(1 - Math.abs(q), 1.4), lo = q => a0 - 6 * (1 - q * q); for (let i = 0; i <= U; i++) { const t = i / U, row = [], ir = []; for (let j = 0; j <= W; j++) { const q = j / W * 2 - 1, a = lo(q) + (hi(q) - lo(q)) * t, rg = .055 * Math.exp(-Math.pow(q / .10, 2)) * sst(0, .4, t), fl = .055 * Math.pow(t, 5) + .03 * Math.pow(Math.abs(q), 8), gr = -.018 * Math.exp(-Math.pow((t - .74) / .035, 2)); row.push(pt(a, q * qm, k * (1 + rg + fl + gr))); ir.push(pt(a, q * qm, k * (.955 + fl))); } G.push(row); In.push(ir); }
    const c0 = C(base), c1 = C(DARK2); b.grid(G, (u, v) => Math.abs(u - .74) < .045 ? g1 : c0.clone().lerp(c1, .55 * u + .35 * Math.exp(-Math.pow((v - .5) / .08, 2))), 1, s * f > 0); b.grid(In, C('#15171f'), .1, s * f < 0);
    b.tube([...G.map(x => x[0]), ...G[U].slice(1), ...G.map(x => x[W]).reverse().slice(1)], .0036, g1, 1, 7); return G; };
  plate(56, 88, 50, .90, 13, DARK); plate(26, 60, 60, .955, 12, DARK); const T = plate(-46, 30, 68, 1.02, 13, DARK);
  const c = T[6][13].clone(), n = c.clone().sub(O).normalize(), u = new V3(0, 0, 1).cross(n).normalize(), v = new V3().crossVectors(n, u), P = Array.from({ length: 17 }, (_, i) => c.clone().addScaledVector(n, .003).addScaledVector(u, Math.cos(i / 8 * Math.PI) * .0165).addScaledVector(v, Math.sin(i / 8 * Math.PI) * .0105)), top = c.clone().addScaledVector(n, .0135); b.tube(P, .0034, g1, 1, 7); for (let i = 0; i < 16; i++) b.tri(top, P[i], P[i + 1], C(RED), .9);
  const g = wrap(b, .0016); g.name = 'rinePauldron'; return g;
}
/** 어깨뼈와 위팔뼈 사이 절반쯤을 따라가게 붙인다 */
export function wearPauldron(root, side = 'L') {
  let sh, up; root.traverse(o => { if (o.name === `J_Bip_${side}_Shoulder`) sh = o; if (o.name === `J_Bip_${side}_UpperArm`) up = o; }); if (!sh || !up) return null;
  const s = Math.sign(up.position.x) || 1, g = makePauldron(s, 1), id = new THREE.Quaternion(), tick = () => { g.quaternion.copy(id).slerp(up.quaternion, .42); }; g.scale.setScalar(1.06); g.position.copy(up.position); sh.add(g); tick(); return { g, tick };
}
