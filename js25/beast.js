// 숲 짐승: 원화 한 장을 다리·머리·꼬리·갈기로 나눠 그물로 움직인다. 그림은 왼쪽(라인 쪽)을 본다.
import { clamp, lerp, smooth } from './engine.js';
import { Puppet, ap, mul, pivot } from './rig.js';

/* 좌표는 원화 픽셀. m 1m 픽셀, legs [엉덩이, 무릎, 발, 폭, 걸음 위상], neck 머리 회전 중심, head 머리가 끝나는 x·y, tail [뿌리 x, y, 길이], edge 꼬리와 뒷다리를 가르는 선 [y, x], eye 눈, mouth 입 */
export const BEAST = {
  wolf: { n: '회색 늑대', hp: 30, m: 640, x0: 600, y0: 812, legs: [[[620, 420], [570, 640], [545, 800], 46, 0], [[505, 510], [400, 680], [300, 795], 46, 3.1], [[860, 450], [955, 640], [950, 825], 46, 3.4], [[730, 500], [800, 650], [705, 795], 46, .3]], neck: [440, 300], head: [470, 520], tail: [955, 565, 230], edge: [[540, 948], [640, 984], [720, 986], [830, 1010]], eye: [201, 289], mouth: [205, 360], belly: 500, wind: 1.05, lunge: .95, cd: [1.5, 2.4], fur: [.62, .62, .72], bite: .95 },
  boar: { n: '성난 멧돼지', hp: 48, m: 690, x0: 620, y0: 832, legs: [[[610, 440], [520, 600], [572, 745], 60, 0], [[560, 600], [510, 700], [450, 825], 44, 3.1], [[950, 460], [1040, 620], [1035, 825], 55, 3.4], [[790, 560], [825, 670], [765, 795], 46, .3]], neck: [500, 380], head: [520, 640], tail: [1010, 400, 290], edge: [[395, 1000], [500, 1024], [590, 1066], [700, 1084], [830, 1100]], eye: [285, 420], mouth: [225, 560], belly: 560, wind: 1.25, lunge: 1.15, cd: [1.9, 2.9], fur: [.52, .36, .28], bite: .9 },
  alpha: { n: '흰갈기', hp: 118, m: 455, x0: 600, y0: 826, legs: [[[590, 430], [560, 640], [400, 812], 62, 0], [[860, 390], [950, 580], [840, 812], 62, 3.3]], far: [['farF', 120, -4, [590, 430], [400, 812], 3.1], ['farH', -128, -6, [860, 390], [840, 812], .2]], neck: [430, 330], head: [440, 560], tail: [900, 315, 420], edge: [[300, 894], [380, 926], [450, 960], [540, 1000], [640, 1008], [830, 1012]], eye: [176, 384], mouth: [165, 460], belly: 520, wind: 1.0, lunge: 1.25, cd: [1.2, 2.1], fur: [.92, .86, .88], bite: 1.25, boss: true } };
const CL = { idle: { n: 80, fps: 20 } };
/* 자세 목표값: cr 웅크림, sx 앞뒤 밀기(몸길이 비), st 몸 늘이기, r 몸 기울기(+ 앞이 들림), h 머리, t 꼬리, ex 다리 벌림, sh 떨림 */
const POSE = {
  idle: { cr: 0, sx: 0, st: 0, r: 0, h: 0, t: 0, ex: 0, sh: 0 }, wind: { cr: .135, sx: .075, st: -.05, r: -.05, h: -.10, t: .35, ex: .02, sh: 1 }, lunge: { cr: -.05, sx: -.05, st: .11, r: .20, h: .14, t: -.30, ex: .17, sh: 0 },
  bite: { cr: .02, sx: -.05, st: .05, r: .02, h: -.20, t: -.1, ex: .06, sh: 0 }, hit: { cr: .05, sx: .055, st: -.05, r: .07, h: .24, t: .2, ex: 0, sh: 0 }, stun: { cr: .09, sx: .03, st: 0, r: -.02, h: -.18, t: -.25, ex: .03, sh: .3 }, roar: { cr: .03, sx: .03, st: 0, r: .08, h: .36, t: .3, ex: .03, sh: .8 }, dead: { cr: .46, sx: 0, st: .06, r: -.06, h: -.30, t: -.45, ex: .12, sh: 0 } };
export class Beast extends Puppet {
  constructor(stage, data, name, q = {}) {
    const d = BEAST[name]; super(stage, data, 1, CL, { x0: d.x0, y0: d.y0, m: d.m, view: { x: -262, y: -640, s: 1740 }, rt: q.rt || 1536 }); this.d = d; this.name = name;
    if (d.far) for (const [k] of d.far) this.add(k, k, 10, 22, 2, [.46, .46, .58]); this.add('body', 'body', q.nx || 76, q.ny || 56, 5); this.pz = 'idle'; this.gait = 0; this.fl = 0; this.al = 1; this.ready = true; this.play('idle'); this.tick(.016);
  }
  pt(p) { const q = this.fn(...p), { x0, y0, m } = this.v; return { x: this.x + (this.flip ? -1 : 1) * (q[0] - x0) / m * this.k0, y: (y0 - q[1]) / m * this.k0 }; }
  solve(dt) {
    const d = this.d, T = this.T0, q = POSE[this.pz], M = d.m, quick = this.pz === 'lunge' || this.pz === 'hit' || this.pz === 'bite', K = this.pz === 'dead' ? 34 : quick ? 420 : 110, C = this.pz === 'dead' ? 9 : quick ? 30 : 15, s = n => this.spring(n, q[n], K, C, dt);
    const cr = s('cr'), st = s('st'), r = s('r'), ex = s('ex'), sx = s('sx') * 1100, sh = s('sh'), h = this.spring('h', q.h + Math.sin(T * 1.3) * .022, K * .8, C * .8, dt), ta = this.spring('t', q.t + Math.sin(T * 1.7) * .10, 60, 8, dt), br = Math.sin(T * 2.1);
    const vx = clamp((this.x - (this.lx ?? this.x)) / Math.max(dt, .004), -6, 6); this.lx = this.x; const g = this.gait = lerp(this.gait, this.walk ? 1 : 0, Math.min(1, dt * 8)); this.w = (this.w ?? 0) + dt * 8.2 * (this.walk || 0);
    const hz = Math.sin(T * 47) * 2.6 * sh, cx = (d.legs[0][0][0] + d.legs[d.far ? 1 : 2][0][0]) / 2, by = d.belly - 90, B = mul([1, 0, 0, 1, sx + hz, cr * M * 1.05 + br * 2.4 + Math.sin(this.w * 2) * 7 * g], mul(pivot([cx + 180, by], r), pivot([cx, by], 0, 0, 0, 1 + st, 1 - st * .4 + br * .006)));
    const foot = ph => { const a = this.w + ph; return [Math.cos(a) * -58 * g, -Math.max(0, Math.sin(a)) * 46 * g]; }, H = pivot(d.neck, -h), mx = (d.legs[0][2][0] + d.legs[d.far ? 1 : 2][2][0]) / 2;
    const fd = d.legs.map(L => { const f = foot(L[4]), e = L[0][0] < cx ? -1 : 1; return [f[0] + e * ex * 1000, f[1] - Math.abs(ex) * 160 * (e < 0 ? 1 : .2)]; }), tl = d.tail, ts = Math.max(0, r) * .6;
    const seg = (x, y, a, b) => { const X = b[0] - a[0], Y = b[1] - a[1], t = clamp(((x - a[0]) * X + (y - a[1]) * Y) / (X * X + Y * Y)); return [Math.hypot(x - a[0] - X * t, y - a[1] - Y * t), t]; };
    this.fn = (x, y) => {
      let X = x, Y = y; const legTop = d.belly - 60, low = smooth(legTop, legTop + 150, y);
      // 머리: 목을 축으로. 앞다리 쪽으로는 번지지 않게
      const hw = smooth(d.head[0], d.neck[0] - 130, x) * (1 - smooth(d.head[1] - 70, d.head[1] + 40, y)); if (hw > 0) { const p = ap(H, x, y); X = lerp(X, p[0], hw); Y = lerp(Y, p[1], hw); }
      // 꼬리: 뒤로 갈수록 늦게 휜다
      const ed = d.edge; let ei = 0; while (ei < ed.length - 2 && y > ed[ei + 1][0]) ei++; const tw = smooth(-9, 14, x - lerp(ed[ei][1], ed[ei + 1][1], clamp((y - ed[ei][0]) / (ed[ei + 1][0] - ed[ei][0])))) * smooth(ed[0][0] - 60, ed[0][0], y); if (tw > 0) { const k = clamp(Math.hypot(x - tl[0], y - tl[1]) / tl[2], 0, 1.2), a = -(ta * k + Math.sin(T * 2.2 - k * 2.4) * .10 * k + clamp(vx * .05, -.3, .3) * k), p = ap(pivot([tl[0], tl[1]], a), x, y); X = lerp(X, p[0], tw); Y = lerp(Y, p[1], tw); }
      // 갈기·등털
      const mane = smooth(330, 90, y) * smooth(1000, 700, x); if (mane > 0) { X += mane * Math.sin(T * 2.4 + x * .013 + y * .01) * 5; Y += mane * Math.sin(T * 2.9 + x * .017) * 3.4; }
      const p = ap(B, X, Y); if (low <= 0 || tw >= 1) return p;
      let fx = 0, fy = 0, ws = 1e-4, lt = 0; for (let i = 0; i < d.legs.length; i++) { const L = d.legs[i], a = seg(x, y, L[0], L[1]), b = seg(x, y, L[1], L[2]), D = Math.min(a[0], b[0]), t = a[0] < b[0] ? a[1] * .5 : .5 + b[1] * .5, w = Math.exp(-((D / L[3]) ** 2)) + 1e-5; fx += fd[i][0] * w * t; fy += fd[i][1] * w * t; lt += t * w; ws += w; }
      const k = low * (1 - tw) * clamp(lt / ws * 1.25), F = [x + fx / ws, y + fy / ws]; return [lerp(p[0], F[0], k), lerp(p[1], F[1], k)];
    };
    this.P.body.set(this.fn);
    if (d.far) for (const [k, ox, oy, a, b, ph] of d.far) { const f = foot(ph), e = a[0] < cx ? -1 : 1, F = [f[0] + e * ex * 620, f[1]]; this.P[k].set((x, y) => { const t = clamp((y - a[1]) / (b[1] - a[1])), kk = smooth(.12, .95, t), p = ap(B, x + ox, y + oy); return [lerp(p[0], x + ox + F[0], kk), lerp(p[1], y + oy + F[1], kk)]; }); }
    this.fl *= Math.exp(-dt * 13); for (const k in this.P) { const v = this.P[k].u.tint.value, b = k === 'body' ? 1 : .46; v.set(b + this.fl * 1.5, b + this.fl * 1.3, b * (k === 'body' ? 1 : 1.2) + this.fl * 1.1); } this.U.al.value = this.al;
  }
}