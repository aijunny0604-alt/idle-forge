// 손님: 원화 한 장을 몸통·두 다리·뒷자락으로 나눠 움직인다. 서 있을 때는 원화 그대로.
import { clamp, lerp, smooth } from './engine.js';
import { Puppet, ap, bone, ik, mul, pivot, rot } from './rig.js';

/* 관절은 원화 픽셀. arm: [x, y, 반폭] 줄기, hem: 옷자락이 흔들리기 시작하는 y ~ 끝, back: 뒷자락이 매달린 점과 길이 */
export const FOLK = {
  knight: { h: 1.80, top: 95, x0: 650, y0: 1766, neck: [655, 345], waist: 730, N: { h: [630, 960], k: [612, 1270], a: [545, 1610], s: 1766 }, F: { h: [765, 960], k: [780, 1260], a: [725, 1560], s: 1656 }, arm: [[540, 450, 60], [530, 700, 60], [575, 1030, 50]], hem: [820, 1045, .5], back: [480, 480, 1050] },
  merc: { h: 1.85, top: 80, x0: 420, y0: 1796, neck: [470, 330], waist: 800, N: { h: [400, 960], k: [370, 1290], a: [305, 1620], s: 1796 }, F: { h: [570, 960], k: [590, 1290], a: [565, 1600], s: 1736 }, arm: [[290, 470, 80], [260, 750, 75], [310, 1090, 70]], hem: [5000, 6000, 0] },
  wanderer: { h: 1.80, top: 82, x0: 590, y0: 1786, neck: [700, 300], waist: 720, N: { h: [560, 900], k: [520, 1290], a: [470, 1610], s: 1786 }, F: { h: [765, 900], k: [745, 1290], a: [700, 1590], s: 1716 }, arm: [[560, 460, 70], [555, 700, 75], [595, 980, 60]], hem: [860, 1500, 1], back: [800, 640, 900] },
  trader: { h: 1.64, top: 58, x0: 590, y0: 1806, neck: [620, 330], waist: 700, N: { h: [600, 900], k: [575, 1220], a: [497, 1620], s: 1806 }, F: { h: [740, 900], k: [690, 1220], a: [670, 1580], s: 1694 }, arm: [[505, 430, 40], [510, 650, 38], [475, 1000, 40]], hem: [800, 965, .35] },
};
/* 받는 팔(먼 쪽): S 몸의 먼 어깨, s·e·h 팔 그림의 어깨·팔꿈치·쥔 손 */
const ARM = {
  knight: { S: [738, 480], s: [560, 470], e: [545, 700], h: [595, 1005] }, merc: { S: [535, 470], s: [310, 460], e: [275, 720], h: [325, 1045] },
  wanderer: { S: [775, 480], s: [570, 460], e: [570, 740], h: [612, 985] }, trader: { S: [735, 440], s: [520, 440], e: [522, 650], h: [476, 985] },
};
/* 무기를 쥔 자세: 손 위치(m)와 무기 각도 */
const HOLD = { down: [.12, .84, 1.5], reach: [.32, 1.10, 1.47], look: [.36, 1.12, .06], turn: [.36, 1.20, .40], up: [.33, 1.42, .16], low: [.31, 1.05, 2.64], rest: [.27, 1.13, -.52] };
const CL = { idle: { n: 80, fps: 20 }, walk: { n: 26, fps: 24 } };
export class Folk extends Puppet {
  constructor(stage, data, name) {
    const d = FOLK[name], m = (d.y0 - d.top) / d.h; super(stage, data, 1, CL, { x0: d.x0, y0: d.y0, m, view: { x: d.x0 - 850, y: d.y0 - 2200, s: 2300 }, rt: 2048 }); this.d = d; this.name = name; const a = this.add;
    if (data.T.back) a('back', 'back', 24, 30, 0, name === 'wanderer' ? [.8, .8, .85] : [1, 1, 1]); a('legF', 'legF', 10, 40, 2); a('legN', 'legN', 10, 40, 4); a('body', 'body', 40, 56, 6); a('lid', 'lid', 8, 6, 7); if (data.T.far) a('far', 'far', 8, 20, 5); a('arm', 'arm', 12, 30, 5, [.84, .82, .88]); this.addGear(data.T.arm, 4.6); this.reset(); this.ready = true; this.play('idle'); this.tick(.016);
  }
  reset() { this.setGear(null); this.hold = null; this.roll = null; this.pose = null; this.shut = false; this.nd = null; for (const k of ['hx', 'hy', 'ha']) delete this.sp[k]; }
  nod(n = 1, deep = .11) { this.nd = { t: 0, n, deep }; }
  solve(dt) {
    const d = this.d, P = this.P, T = this.T0, M = this.v.m; this.mv = lerp(this.mv ?? 0, this.k === 'walk' ? 1 : 0, Math.min(1, dt * 7)); const g = this.mv; if (this.k === 'walk') this.w = this.f / CL.walk.n * Math.PI * 2; const w = this.w ?? 0;
    const vx = clamp((this.x - (this.lx ?? this.x)) / Math.max(dt, .004), -3, 3) * (this.flip ? -1 : 1); this.lx = this.x; const VX = this.spring('v', vx, 60, 13, dt), br = Math.sin(T * 1.7);
    const dy = (-.014 + .020 * Math.cos(w * 2 - .9)) * -M * g, pel = pivot([d.x0, 900], .012 * Math.sin(w) * g + .022 * g, 0, dy);
    const st = M * .30, foot = q => { const s = ((q / Math.PI / 2) % 1 + 1) % 1; if (s < .56) { const k = s / .56; return [lerp(st, -st, k), k > .72 ? (k - .72) * .18 * M : 0, k < .14 ? -.25 * (1 - k / .14) : k > .66 ? (k - .66) / .34 * .6 : 0]; } const k = (s - .56) / .44, e = k * k * (3 - 2 * k); return [lerp(-st, st, e), (.05 * (1 - k) + .085 * Math.sin(k * Math.PI)) * M, lerp(.6, -.25, e)]; };
    const leg = (q, J, f) => { const mid = d.x0 + (J === d.N ? -25 : 25), an = f[2] * g, H = ap(pel, ...J.h), px = lerp(J.a[0], mid + f[0], g), L = J.s - J.a[1], r = an > 0 ? rot(-70, -L, an) : rot(0, -L, an), A = [px + (an > 0 ? 70 + r[0] : r[0]), J.s + (J.s < d.y0 ? (d.y0 - J.s) * .35 * g : 0) - f[1] * g + r[1]], l1 = Math.hypot(J.k[0] - J.h[0], J.k[1] - J.h[1]), l2 = Math.hypot(J.a[0] - J.k[0], J.a[1] - J.k[1]);
      const K1 = ik(H, A, l1, l2, -1), K = [lerp(J.k[0], K1[0], g), lerp(J.k[1] + dy * .5, K1[1], g)], b1 = bone(J.h, J.k, H, K), b2 = bone(J.k, J.a, K, A), b3 = mul([1, 0, 0, 1, A[0] - J.a[0], A[1] - J.a[1]], pivot(J.a, an));
      q.set((x, y) => { const h = smooth(J.h[1] - 40, J.h[1] + 170, y), k = smooth(J.k[1] - 75, J.k[1] + 75, y), t = smooth(J.a[1] - 45, J.a[1] + 35, y), p = ap(pel, x, y), a = ap(b1, x, y), b = ap(b2, x, y), c = ap(b3, x, y), u = [lerp(lerp(p[0], a[0], h), b[0], k), lerp(lerp(p[1], a[1], h), b[1], k)]; return [lerp(u[0], c[0], t), lerp(u[1], c[1], t)]; }); };
    leg(P.legN, d.N, foot(w)); leg(P.legF, d.F, foot(w + Math.PI));
    let nk = 0; if (this.nd) { const q = this.nd; q.t += dt / .42; if (q.t >= q.n) this.nd = null; else nk = q.deep * Math.sin(q.t % 1 * Math.PI) ** 2 * 1.5; }
    const hd = this.spring('h', Math.sin(T * .7) * .012 - .02 * g + Math.sin(w * 2) * .008 * g + nk, 120, 18, dt), hr = pivot(d.neck, hd), sw = this.spring('s', clamp(-VX * 55, -90, 90), 55, 7, dt), armA = this.spring('a', (Math.sin(w + 1.6) * .10 - .01) * g + Math.sin(T * 1.1) * .004, 90, 16, dt), A = d.arm, ay0 = A[0][1], ay1 = A[2][1], [h0, h1, hk] = d.hem;
    const body = (x, y) => {
      let X = x, Y = y; const hw = smooth(d.neck[1] + 45, d.neck[1] - 45, y); if (hw) { const p = ap(hr, x, y); X = lerp(X, p[0], hw); Y = lerp(Y, p[1], hw); }
      const up = smooth(d.waist + 60, d.neck[1] + 100, y); Y -= up * (br * 3.2 + 1); X += up * (x - d.x0) * .006 * br * smooth(d.neck[1], d.neck[1] + 120, y);
      if (y > ay0 && y < ay1 + 70) { const q = y < A[1][1] ? [A[0], A[1]] : [A[1], A[2]], t = clamp((y - q[0][1]) / (q[1][1] - q[0][1])), cx = lerp(q[0][0], q[1][0], t), r = lerp(q[0][2], q[1][2], t), k = smooth(r + 55, r - 8, Math.abs(x - cx)) * smooth(ay1 + 70, ay1 + 5, y); X -= k * (y - ay0) * armA; Y -= k * Math.abs(armA) * (y - ay0) * .12; }
      if (y > h0) { const k = clamp((y - h0) / (h1 - h0), 0, 1.1) ** 2 * hk; X += k * (sw + Math.sin(T * 1.4 + x * .012) * 5 + Math.sin(w + (x < d.x0 ? 0 : 3.1)) * 26 * g); Y -= k * (Math.abs(sw) * .16 + Math.sin(T * 1.6 + x * .02) * 2); }
      return ap(pel, X, Y); };
    P.body.set(body); P.lid.set(body); if (P.far) { P.far.m.visible = !this.hold; P.far.set(body); }
    P.arm.m.visible = !!this.hold; if (this.hold) {
      const J = ARM[this.name], [hx, h_, ha] = HOLD[this.hold], hy = this.gd ? Math.min(h_, 2170 / M - this.gd.len * this.gd.g * Math.cos(ha)) : h_, q = this.sp.hx ? 1 : 0, D = HOLD.down; if (!q) { this.sp.hx = { a: D[0], v: 0 }; this.sp.hy = { a: D[1], v: 0 }; this.sp.ha = { a: D[2], v: 0 }; }
      const H = [d.x0 + this.spring('hx', hx, 95, 15, dt) * M, d.y0 - this.spring('hy', hy + Math.sin(T * 1.7 - .6) * .004, 95, 15, dt) * M + dy], an = this.spring('ha', ha + Math.sin(T * 1.3) * .012, 80, 14, dt), Sh = body(...J.S), l1 = Math.hypot(J.e[0] - J.s[0], J.e[1] - J.s[1]), l2 = Math.hypot(J.h[0] - J.e[0], J.h[1] - J.e[1]), r = Math.hypot(H[0] - Sh[0], H[1] - Sh[1]), mx = (l1 + l2) * .98; if (r > mx) { H[0] = Sh[0] + (H[0] - Sh[0]) * mx / r; H[1] = Sh[1] + (H[1] - Sh[1]) * mx / r; }
      const E = ik(Sh, H, l1, l2, 1), b1 = bone(J.s, J.e, Sh, E), b2 = bone(J.e, J.h, E, H), [ex, ey] = J.e, a1 = Math.atan2(J.e[1] - J.s[1], J.e[0] - J.s[0]), a2 = Math.atan2(J.h[1] - J.e[1], J.h[0] - J.e[0]), nx = Math.cos(a1) + Math.cos(a2), ny = Math.sin(a1) + Math.sin(a2), nl = Math.hypot(nx, ny);
      P.arm.set((x, y) => { const k = smooth(-60, 60, ((x - ex) * nx + (y - ey) * ny) / nl), a = ap(b1, x, y), b = ap(b2, x, y); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }); if (this.gd) this.putGear(H, an, dt);
    }
    if (P.back) { const [bx, by, L] = d.back; P.back.set((x, y) => { const k = clamp(Math.hypot(x - bx, y - by) / L, 0, 1.2), kk = k * k; const p = ap(pel, x, y); p[0] += kk * (sw * 1.5 + Math.sin(T * 1.5 - k * 4) * 16 * (1 + g)); p[1] += kk * (Math.sin(T * 1.9 - k * 5) * 9 * (1 + g) - Math.abs(sw) * .35); return p; }); }
    this.bl -= dt; if (this.bl < -.13) this.bl = 2 + Math.random() * 3.5; P.lid.m.visible = this.bl < 0 || !!this.shut;
  }
}