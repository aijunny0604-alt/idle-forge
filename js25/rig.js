// 한 장의 원화를 부위로 나눠 뼈대로 움직이는 2D 리그. Actor 와 같은 방식으로 쓴다.
import * as THREE from 'three';
import { Actor, clamp, lerp, smooth, tex } from './engine.js';

/* 좌표: 원화 픽셀(아래가 +y). 발 가운데 = (X0, Y0), 1m = M px */
const X0 = 745, Y0 = 1932, M = 1100, RT = 2048, VIEW = { x: X0 - 1050, y: -760, s: 2800 };
const px = (x, y) => [X0 + x * M, Y0 - y * M];
export const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
/* 2D 변환 [a,b,c,d,e,f] : 원화 좌표 → 화면 좌표 */
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/* 뼈: 원화의 a→b 를 화면의 A→B 로 옮긴다 (길이는 늘어나고 굵기는 유지) */
export function bone(a, b, A, B, wide = 1) {
  const r0 = Math.atan2(b[1] - a[1], b[0] - a[0]), l0 = Math.hypot(b[0] - a[0], b[1] - a[1]), r1 = Math.atan2(B[1] - A[1], B[0] - A[0]), k = Math.hypot(B[0] - A[0], B[1] - A[1]) / l0;
  const R = q => [Math.cos(q), Math.sin(q), -Math.sin(q), Math.cos(q), 0, 0]; return mul([1, 0, 0, 1, A[0], A[1]], mul(R(r1), mul([k, 0, 0, wide, 0, 0], mul(R(-r0), [1, 0, 0, 1, -a[0], -a[1]]))));
}
export const pivot = (p, a, dx = 0, dy = 0, sx = 1, sy = 1) => mul([1, 0, 0, 1, p[0] + dx, p[1] + dy], mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [sx, 0, 0, sy, -p[0] * sx, -p[1] * sy]));
/* 두 마디 IK */
export function ik(S, T, l1, l2, side) { const dx = T[0] - S[0], dy = T[1] - S[1], d0 = Math.hypot(dx, dy) || 1, mx = l1 + l2, k = d0 > mx * .985 ? Math.min(1.16, d0 / (mx * .985)) : 1, a = l1 * k, b = l2 * k, d = clamp(d0, Math.abs(a - b) + 4, a + b - .5), q = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), r = Math.atan2(dy, dx) + side * q; return [S[0] + Math.cos(r) * a, S[1] + Math.sin(r) * a]; }

/* 원화의 관절 */
const J = { hip: [745, 900], waist: [745, 830], neck: [748, 478], shN: [598, 508], elN: [476, 680], wrN: [447, 868], shF: [866, 528], elF: [985, 662], wrF: [1135, 752], lH: [866, 1040], lK: [936, 1400], lA: [985, 1765], bow: [672, 180] };
const L1N = 222, L2N = 232, L1F = 190, L2F = 220, TH = 372, SH = 372, SOLE = Y0 - J.lA[1];
const TAIL = [[560, 74], [452, 150], [368, 330], [312, 540], [276, 760], [250, 980], [232, 1160]], TK = .66;

/* ---------- 동작 ----------
 p 골반 이동 x,y · r 골반 기울기 · c 가슴 · h 머리 · n/f 가까운/먼 손 위치(m) · ha 망치 각도 · ta 집게 각도 · a/b 가까운/먼 발 [x,y,각] · e 표정 · t 망치/집게 */
const STAND = { p: [0, 0], r: 0, c: 0, h: 0, n: [-.185, .90], f: [.19, .905], ha: 1.45, ga: -1.45, ta: 0, a: [-.15, 0, 0], b: [.13, 0, 0], sq: 0, e: 'open', el: 1, ef: -1 };
const K = (f, o, ease = 'io') => ({ f, ease, o: { ...STAND, ...o } });
const HAM = { h: 1 }, TON = { t: 1 };
const CHG = .967;   // 사슬 그림에서 쥐는 자리
const FT = { a: [-.27, 0, -.02], b: [.24, 0, 0] };
export const CLIPS = {
  idle: { n: 80, fps: 20, keys: [K(0, {}), K(40, { p: [.012, -.006], c: .012, h: -.02, n: [-.19, .896], f: [.195, .90] }), K(80, {})] },
  walk: { n: 24, fps: 24, gait: 1, keys: [K(0, { c: .05, h: -.03 }), K(24, { c: .05, h: -.03 })] },
  carry: { n: 24, fps: 24, gait: 1, prop: TON, keys: [K(0, { c: -.02, n: [-.19, .97], f: [.33, 1.09], ta: -.30, el: 1 }), K(24, { c: -.02, n: [-.19, .97], f: [.33, 1.09], ta: -.30 })] },
  heat: { n: 48, fps: 12, prop: TON, keys: [K(0, { ...FT, p: [.03, -.045], c: .20, h: -.05, n: [-.13, .87], f: [.31, .80], ta: .30, e: 'focus' }), K(14, { ...FT, p: [.06, -.05], c: .23, h: -.06, n: [-.11, .86], f: [.36, .79], ta: .30, e: 'focus' }), K(30, { ...FT, p: [.00, -.045], c: .18, h: -.02, n: [-.15, .88], f: [.28, .81], ta: .30, e: 'focus' }), K(48, { ...FT, p: [.03, -.045], c: .20, h: -.05, n: [-.13, .87], f: [.31, .80], ta: .30, e: 'focus' })] },
  /* 0 준비 → 7.6 힘껏 들어 올림(차지) → 8 멈칫 → 11 내리침 → 14 눌러 버팀 → 21 되돌아옴 */
  swing: { n: 22, fps: 20, prop: HAM, keys: [
    K(0, { ...FT, p: [.05, -.035], c: .16, h: -.02, n: [.29, 1.10], f: [.20, .93], ha: -.38, e: 'focus' }),
    K(2.2, { ...FT, p: [.02, -.05], c: .12, h: -.02, n: [.17, 1.20], f: [.24, .95], ha: -1.05, e: 'focus' }),
    K(4.8, { ...FT, p: [-.05, -.03], c: -.06, h: .08, n: [-.20, 1.42], f: [.29, 1.04], ha: -2.05, e: 'focus' }),
    K(7.6, { ...FT, p: [-.095, -.012], r: -.03, c: -.20, h: .17, n: [-.30, 1.60], f: [.34, 1.14], ha: -2.75, e: 'focus' }, 'out'),
    K(8.6, { ...FT, p: [-.075, .004], r: -.03, c: -.21, h: .18, n: [-.29, 1.64], f: [.34, 1.15], ha: -2.95, e: 'focus' }, 'in'),
    K(9.8, { ...FT, p: [.05, -.02], c: .08, h: .02, n: [.06, 1.52], f: [.20, 1.02], ha: -1.75, e: 'focus' }, 'lin'),
    K(11, { ...FT, p: [.12, -.075], r: .03, c: .34, h: -.16, n: [.345, .985], f: [.05, .92], ha: .06, e: 'shut' }, 'lin'),
    K(12.4, { ...FT, p: [.125, -.088], r: .03, c: .355, h: -.18, n: [.345, 1.085], f: [.03, .90], ha: -.44, e: 'shut' }, 'out'), K(13.6, { ...FT, p: [.12, -.075], r: .025, c: .32, h: -.14, n: [.345, 1.015], f: [.05, .91], ha: -.10, e: 'focus' }),
    K(14.5, { ...FT, p: [.11, -.065], r: .02, c: .29, h: -.10, n: [.34, 1.06], f: [.08, .92], ha: -.30, e: 'focus' }),
    K(18, { ...FT, p: [.06, -.04], c: .18, h: -.03, n: [.30, 1.10], f: [.18, .93], ha: -.38, e: 'focus' }), K(21, { ...FT, p: [.05, -.035], c: .16, h: -.02, n: [.29, 1.10], f: [.20, .93], ha: -.38, e: 'focus' })] },
  quench: { n: 19, fps: 15, prop: TON, keys: [K(0, { ...FT, c: .02, n: [-.20, .96], f: [.31, 1.25], ta: -.18, e: 'focus' }), K(2, { ...FT, p: [-.03, .0], c: -.05, h: .05, n: [-.23, .97], f: [.30, 1.38], ta: -.12, e: 'focus' }, 'out'), K(3.2, { ...FT, p: [-.03, .004], c: -.06, h: .06, n: [-.24, .98], f: [.30, 1.40], ta: .05, e: 'focus' }), K(6.4, { ...FT, p: [.07, -.055], c: .20, h: -.04, n: [-.23, .95], f: [.38, 1.22], ta: 1.02, e: 'shut' }, 'out'), K(11, { ...FT, p: [.06, -.05], c: .17, h: -.02, n: [-.22, 1.0], f: [.37, 1.24], ta: 1.0, e: 'focus' }), K(18, { ...FT, p: [.05, -.045], c: .15, h: .0, n: [-.20, .97], f: [.37, 1.25], ta: .98, e: 'open' })] },
  /* 사냥: 무기 겨눔 · 베기(0 준비 → 7.6 들어 올림 → 11 닿음 → 14 흘려보냄 → 21 되돌림) · 찌르기 · 맞음 · 무기 들고 걷기 */
  guard: { n: 60, fps: 20, blade: 1, keys: [K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(30, { ...FT, p: [.03, -.055], c: .12, h: -.05, n: [.205, 1.008], f: [.135, .92], ha: -.93, e: 'focus' }), K(60, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  slash: { n: 22, fps: 20, blade: 1, cut: 1, keys: [
    K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(3, { ...FT, p: [-.03, -.04], c: -.02, h: .04, n: [-.02, 1.30], f: [.17, 1.10], ha: -1.75, e: 'focus' }),
    K(7.6, { ...FT, p: [-.11, -.05], r: -.03, c: -.20, h: .15, n: [-.34, 1.50], f: [.24, 1.20], ha: -2.62, e: 'focus' }, 'out'), K(8.6, { ...FT, p: [-.09, -.03], r: -.03, c: -.21, h: .16, n: [-.33, 1.54], f: [.25, 1.22], ha: -2.80, e: 'focus' }, 'in'),
    K(9.8, { ...FT, b: [.38, .03, -.1], p: [.10, -.05], c: .10, h: .0, n: [.16, 1.52], f: [.30, 1.20], ha: -1.35, e: 'focus' }, 'lin'), K(11, { a: [-.36, 0, .35], b: [.46, 0, 0], p: [.20, -.115], r: .04, c: .33, h: -.14, n: [.50, 1.10], f: [.40, 1.02], ha: .02, e: 'focus' }, 'lin'),
    K(12.6, { a: [-.36, 0, .40], b: [.46, 0, 0], p: [.22, -.135], r: .05, c: .40, h: -.18, n: [.40, .80], f: [.32, .76], ha: .98, e: 'shut' }, 'out'), K(15, { a: [-.34, 0, .30], b: [.44, 0, 0], p: [.19, -.12], r: .04, c: .34, h: -.13, n: [.36, .80], f: [.28, .77], ha: .86, e: 'focus' }),
    K(21, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  thrust: { n: 22, fps: 20, blade: 1, cut: 1, keys: [
    K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(3, { ...FT, p: [-.03, -.05], c: .02, h: .0, n: [.04, 1.10], f: [.22, 1.08], ha: -.35, e: 'focus' }),
    K(7.6, { ...FT, p: [-.12, -.075], r: -.02, c: -.10, h: .08, n: [-.27, 1.18], f: [.30, 1.12], ha: -.05, e: 'focus' }, 'out'), K(8.8, { ...FT, p: [-.12, -.08], r: -.02, c: -.11, h: .08, n: [-.29, 1.18], f: [.30, 1.12], ha: -.04, e: 'focus' }, 'in'),
    K(11, { a: [-.38, 0, .40], b: [.50, 0, 0], p: [.24, -.13], r: .04, c: .30, h: -.14, n: [.66, 1.16], f: [-.16, 1.08], ha: .0, e: 'focus' }, 'out'), K(13.2, { a: [-.38, 0, .40], b: [.50, 0, 0], p: [.24, -.13], r: .04, c: .30, h: -.14, n: [.65, 1.155], f: [-.15, 1.07], ha: .02, e: 'focus' }),
    K(21, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  /* 액션: 올려베기 · 회전 · 뛰어내려찍기 · 질주 (모두 11프레임에 맞는다) */
  up: { n: 22, fps: 20, blade: 1, cut: 1, q: 1, keys: [
    K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(5, { ...FT, p: [-.07, -.13], r: -.02, c: .20, h: -.06, n: [-.27, .80], f: [.24, 1.02], ha: 2.45, e: 'focus' }, 'out'), K(8.4, { ...FT, p: [-.06, -.14], r: -.02, c: .21, h: -.06, n: [-.29, .82], f: [.25, 1.03], ha: 2.62, e: 'focus' }, 'in'),
    K(9.7, { a: [-.32, 0, .2], b: [.42, .02, -.1], p: [.10, -.10], c: .12, h: -.02, n: [.18, .74], f: [.14, 1.04], ha: 1.25, e: 'focus' }, 'lin'), K(11, { a: [-.36, 0, .34], b: [.46, 0, 0], p: [.21, -.05], r: .02, c: -.04, h: .05, n: [.55, 1.20], f: [-.08, 1.02], ha: -.22, e: 'focus' }, 'lin'),
    K(12.8, { a: [-.36, 0, .40], b: [.46, 0, 0], p: [.21, .0], r: .0, c: -.17, h: .13, n: [.34, 1.60], f: [-.16, 1.0], ha: -1.62, e: 'shut' }, 'out'), K(15.5, { a: [-.34, 0, .30], b: [.44, 0, 0], p: [.18, -.01], c: -.13, h: .10, n: [.28, 1.57], f: [-.12, .99], ha: -1.80, e: 'focus' }), K(21, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  spin: { n: 22, fps: 20, blade: 1, cut: 1, q: 1, keys: [
    K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(5, { ...FT, p: [-.03, -.13], r: -.02, c: -.05, h: .06, n: [-.32, 1.10], f: [.26, 1.12], ha: 3.0, e: 'focus' }, 'out'), K(8, { a: [-.20, 0, .2], b: [.20, 0, 0], p: [.03, -.12], c: .05, h: 0, n: [.30, 1.06], f: [-.34, 1.10], ha: .2, e: 'focus' }, 'lin'),
    K(11, { a: [-.22, 0, .3], b: [.24, 0, 0], p: [.05, -.12], c: .08, h: -.02, n: [.56, 1.08], f: [-.40, 1.12], ha: .04, e: 'shut' }, 'lin'), K(15, { a: [-.30, 0, .3], b: [.36, 0, 0], p: [.08, -.13], c: .14, h: -.05, n: [.52, 1.0], f: [-.36, 1.08], ha: .22, e: 'focus' }), K(21, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  smash: { n: 22, fps: 20, blade: 1, cut: 1, q: 1, keys: [
    K(0, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' }), K(5, { ...FT, p: [-.03, -.20], r: -.02, c: .16, h: -.02, n: [-.22, 1.20], f: [.10, 1.16], ha: -2.3, e: 'focus' }, 'out'), K(7, { a: [-.24, .20, .8], b: [.16, .24, .3], p: [.02, .02], r: -.05, c: -.20, h: .14, n: [-.10, 1.62], f: [.02, 1.56], ha: -2.55, e: 'focus' }, 'out'), K(9.6, { a: [-.26, .22, .9], b: [.20, .24, .2], p: [.03, .02], r: -.05, c: -.24, h: .16, n: [-.14, 1.62], f: [-.02, 1.57], ha: -2.8, e: 'focus' }),
    K(11, { a: [-.44, 0, .45], b: [.52, 0, 0], p: [.17, -.27], r: .06, c: .46, h: -.18, n: [.55, .80], f: [.44, .82], ha: .55, e: 'shut' }, 'in'), K(12.6, { a: [-.44, 0, .45], b: [.52, 0, 0], p: [.18, -.30], r: .06, c: .52, h: -.22, n: [.48, .62], f: [.38, .66], ha: .86, e: 'shut' }, 'out'), K(16, { a: [-.42, 0, .40], b: [.50, 0, 0], p: [.17, -.27], r: .05, c: .46, h: -.18, n: [.46, .64], f: [.36, .68], ha: .80, e: 'focus' }), K(21, { ...FT, p: [.02, -.045], c: .10, h: -.04, n: [.20, 1.02], f: [.13, .93], ha: -.98, e: 'focus' })] },
  dash: { n: 20, fps: 20, blade: 1, q: 1, keys: [K(0, { a: [-.56, .10, .9], b: [.44, .03, -.1], p: [.06, -.20], r: .04, c: .44, h: -.30, n: [-.36, .94], f: [.26, .92], ha: 2.80, e: 'focus' }), K(20, { a: [-.60, .13, 1.0], b: [.46, .05, -.1], p: [.06, -.19], r: .04, c: .46, h: -.31, n: [-.38, .97], f: [.28, .90], ha: 2.86, e: 'focus' })] },
  run: { n: 24, fps: 24, gait: 1, blade: 1, keys: [K(0, { c: .17, h: -.12, n: [-.26, .94], f: [.19, .94], ha: 2.74, e: 'focus' }), K(24, { c: .17, h: -.12, n: [-.26, .94], f: [.19, .94], ha: 2.74, e: 'focus' })] },
  hurt: { n: 14, fps: 20, blade: 1, keys: [K(0, { ...FT, p: [-.05, -.03], c: -.16, h: .10, n: [.10, 1.10], f: [.16, 1.10], ha: -1.5, e: 'shut' }), K(3, { ...FT, a: [-.34, 0, 0], p: [-.12, -.06], r: -.04, c: -.24, h: .20, n: [.06, 1.16], f: [.18, 1.16], ha: -1.9, e: 'shut' }, 'out'), K(13, { ...FT, p: [.0, -.05], c: .08, h: -.02, n: [.18, 1.02], f: [.13, .94], ha: -1.05, e: 'focus' })] },
  march: { n: 24, fps: 24, gait: 1, blade: 1, keys: [K(0, { c: .05, h: -.03, n: [-.16, .90], f: [.17, .92], ha: 2.52 }), K(24, { c: .05, h: -.03, n: [-.16, .90], f: [.17, .92], ha: 2.52 })] },
  /* 완성품 들고 걷기 · 두 손으로 내밀기 · 기뻐하기 · 미안해하기 */
  bring: { n: 24, fps: 24, gait: 1, gear: 1, keys: [K(0, { c: -.02, n: [.05, 1.02], f: [.29, 1.05], ga: -1.45 }), K(24, { c: -.02, n: [.05, 1.02], f: [.29, 1.05], ga: -1.45 })] },
  offer: { n: 16, fps: 20, gear: 1, keys: [K(0, { n: [.05, 1.02], f: [.29, 1.05], ga: -1.45 }), K(5, { p: [-.01, -.012], c: -.02, h: .03, n: [.03, 1.00], f: [.27, 1.03], ga: -1.45 }), K(11, { p: [.03, -.004], c: .09, h: -.08, n: [.13, 1.08], f: [.38, 1.11], ga: -1.47, e: 'joy' }, 'back'), K(15, { p: [.03, -.004], c: .08, h: -.07, n: [.13, 1.08], f: [.38, 1.11], ga: -1.47, e: 'joy' })] },
  glad: { n: 34, fps: 20, keys: [K(0, {}), K(4, { p: [0, -.05], c: .06, h: -.05, n: [.02, 1.10], f: [.13, 1.12], e: 'joy' }, 'out'), K(8, { p: [0, .030], c: -.05, h: .10, n: [.06, 1.20], f: [.14, 1.21], a: [-.15, .014, .1], b: [.13, .014, .1], e: 'shut' }, 'out'), K(13, { p: [0, -.02], c: .01, h: .04, n: [.05, 1.17], f: [.13, 1.18], e: 'joy' }), K(33, { p: [0, 0], c: 0, h: .07, n: [.05, 1.18], f: [.13, 1.19], e: 'joy' })] },
  sorry: { n: 24, fps: 20, keys: [K(0, {}), K(9, { p: [-.01, -.012], c: .10, h: -.16, n: [.02, .90], f: [.09, .90], e: 'shut' }), K(23, { p: [-.01, -.010], c: .08, h: -.13, n: [.02, .90], f: [.09, .90] })] },
  cheer: { n: 26, fps: 15, prop: HAM, keys: [K(0, { n: [-.10, 1.0], ha: -.9 }), K(4, { p: [0, -.09], c: .12, h: -.08, n: [-.06, .98], f: [.18, .96], ha: -.6, e: 'shut' }, 'out'), K(8, { p: [.0, .035], c: -.10, h: .10, n: [-.24, 1.66], f: [.24, 1.18], ha: -1.75, a: [-.15, .015, .1], b: [.13, .015, .1], e: 'joy' }, 'back'), K(13, { p: [0, -.01], c: -.07, h: .09, n: [-.23, 1.61], f: [.22, 1.16], ha: -1.62, e: 'joy' }), K(25, { p: [0, 0], c: -.05, h: .07, n: [-.225, 1.62], f: [.22, 1.165], ha: -1.66, e: 'joy' })] },
};
const EASE = { io: k => k * k * (3 - 2 * k), in: k => k * k * k, out: k => 1 - (1 - k) ** 3, lin: k => k, back: k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2 };
function sample(c, f) {
  const Q = c.keys; let i = 0; while (i < Q.length - 2 && f >= Q[i + 1].f) i++; const A = Q[i], B = Q[Math.min(i + 1, Q.length - 1)], t = clamp((f - A.f) / ((B.f - A.f) || 1), 0, 1), k = EASE[B.ease](t), r = {};
  for (const n in A.o) { const a = A.o[n], b = B.o[n]; r[n] = Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], k)) : typeof a === 'number' ? lerp(a, b, k) : t > .5 ? b : a; } return r;
}
const mix = (a, b, k) => { const r = {}; for (const n in b) { const v = a[n], w = b[n]; r[n] = Array.isArray(w) ? w.map((q, j) => lerp(v[j], q, k)) : typeof w === 'number' ? lerp(v, w, k) : w; } return r; };

/* ---------- 부위 메시 ---------- */
class Part {
  constructor(rect, map, nx, ny, order, tint = [1, 1, 1]) {
    this.r = rect; const g = new THREE.PlaneGeometry(1, 1, nx, ny), uv = g.attributes.uv, n = uv.count; this.X = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const u = uv.getX(i), v = 1 - uv.getY(i); uv.setY(i, v); this.X[i * 2] = rect[0] + u * rect[2]; this.X[i * 2 + 1] = rect[1] + v * rect[3]; }
    this.n = n; this.p = g.attributes.position; this.p.setUsage(THREE.DynamicDrawUsage); this.u = { map: { value: map }, tint: { value: new THREE.Vector3(...tint) }, R: { value: new THREE.Vector4(1, 0, 0, 1) }, nrm: null, px: { value: new THREE.Vector2(1 / map.image.width, 1 / map.image.height) } };
    this.m = new THREE.Mesh(g, null); this.m.renderOrder = order; this.m.frustumCulled = false;
  }
  set(fn) { const X = this.X, p = this.p.array; for (let i = 0; i < this.n; i++) { const q = fn(X[i * 2], X[i * 2 + 1]); p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = 0; } this.p.needsUpdate = true; }
}
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * vec4(position, 1.); gl_Position.z = 0.; }';
const PM = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

export async function loadRig(dir) { const r = await (await fetch(dir + 'parts.json')).json(), T = {}; await Promise.all(Object.keys(r).map(async k => { T[k] = await tex(dir + k + '.webp'); })); return { r, T }; }

export class Puppet extends Actor {
  constructor(stage, data, scale, clips, v) {
    const meta = {}; for (const k in clips) { const c = clips[k]; meta[k] = { n: c.n, fps: c.fps, cols: 1, rows: 1 }; } super(stage, meta, null, scale); this.st = stage; this.v = v; const { r, T } = data, VIEW = v.view, RT = v.rt; this.T = T;
    const mk = n => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.anisotropy = 8; return t; }; this.rt = [mk(RT), mk(RT / 2)]; this.U.map.value = this.rt[0].texture; this.U.nm.value = this.rt[1].texture; this.U.fr.value.set(0, 0, 1, 1);
    this.sc = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(VIEW.x, VIEW.x + VIEW.s, VIEW.y + VIEW.s, VIEW.y, -1, 1); this.cam.updateProjectionMatrix();
    const P = this.P = {}; this.add = (n, k, nx, ny, o, tint, rect) => { const q = P[n] = new Part(rect || r[k], T[k], nx, ny, o, tint); q.c = new THREE.ShaderMaterial({ ...PM, vertexShader: VS, uniforms: q.u, fragmentShader: 'uniform sampler2D map; uniform vec3 tint; varying vec2 u; void main(){ vec4 c = texture2D(map, u); gl_FragColor = vec4(c.rgb * tint * c.a, c.a); }' });
      q.q = new THREE.ShaderMaterial({ ...PM, vertexShader: VS, uniforms: q.u, fragmentShader: `uniform sampler2D map; uniform vec2 px; uniform vec4 R; varying vec2 u; float A(vec2 q, float b){ return texture2D(map, u + q * px, b).a; } float Y(vec2 q){ return dot(texture2D(map, u + q * px, 2.).rgb, vec3(.33)); }
        void main(){ float a = texture2D(map, u).a; vec2 g = vec2(A(vec2(22., 0.), 4.) - A(vec2(-22., 0.), 4.), A(vec2(0., 22.), 4.) - A(vec2(0., -22.), 4.)) * -.75 + vec2(Y(vec2(5., 0.)) - Y(vec2(-5., 0.)), Y(vec2(0., 5.)) - Y(vec2(0., -5.))) * -.55; g = vec2(g.x * R.x + g.y * R.z, g.x * R.y + g.y * R.w); vec3 n = normalize(vec3(g.x, -g.y, .8)); gl_FragColor = vec4((n * .5 + .5) * a, a); }` });
      q.m.material = q.c; this.sc.add(q.m); return q; };
    this.g.material.fragmentShader = this.g.material.fragmentShader.replace('if (c.a < .02) discard;', 'if (c.a < .02) discard; c.rgb /= c.a;').replace('texture2D(nm, s).xyz * 2. - 1.', 'texture2D(nm, s).xyz / max(texture2D(nm, s).a, .02) * 2. - 1.').replace('gl_FragColor = vec4(o, c.a * al);', 'o = mix(o, c.rgb * vec3(.94, .88, .87), .56); float L = max(o.r, max(o.g, o.b)); if (L > .72) o *= (.72 + .26 * (1. - exp(-(L - .72) / .42))) / L; gl_FragColor = vec4(o, c.a * al);');
    this.sp = {}; this.bl = 2 + Math.random(); this.T0 = Math.random() * 9; this.mixK = 1;
  }
  /* 완성한 무기: { t 그림, len 길이(m), g 쥐는 자리(0 끝 ~ 1 자루 끝) } */
  addGear(map, order) {
    this.T.gear = map; const q = this.add('gear', 'gear', 1, 1, order, [1, 1, 1], [-.5, 0, 1, 1]); this.gu = q.u.gp = { value: -9 }; q.c.uniforms.gp = this.gu; q.c.fragmentShader = 'uniform sampler2D map; uniform vec3 tint; uniform float gp; varying vec2 u; void main(){ vec4 c = texture2D(map, u); float b = exp(-pow((u.y + (u.x - .5) * .12 - gp) * 11., 2.)) * smoothstep(.80, .62, u.y); gl_FragColor = vec4((c.rgb * tint + vec3(1., .95, .84) * b * .62) * c.a, c.a); }'; q.m.visible = false;
  }
  setGear(d) { this.gd = d; if (d) { const q = this.P.gear; q.u.map.value = d.t; q.u.px.value.set(1 / d.t.image.width, 1 / d.t.image.height); } this.P.gear.m.visible = !!d; this.gu.value = -9; }
  glint() { this.gl = 0; }
  /* 손목을 돌려 칼을 뒤집어 본다 */
  turnOver(n = 1, s = .8) { this.roll = { t: 0, n, s }; }
  putGear(H, a, dt) { let rk = 1; if (this.roll) { const q = this.roll; q.t += dt / q.s; if (q.t >= 1) this.roll = null; else rk = Math.max(.10, Math.abs(Math.cos(smooth(0, 1, q.t) * Math.PI * q.n))); } const d = this.gd, h = d.len * this.v.m, w = h * d.t.image.width / d.t.image.height * rk, m = mul([1, 0, 0, 1, H[0], H[1]], mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [w, 0, 0, h, 0, -d.g * h])); this.P.gear.set((x, y) => ap(m, x, y)); this.gm = m; if (this.gl != null) { this.gl += dt / .55; this.gu.value = 1 - this.gl * 1.25; if (this.gl > 1) { this.gl = null; this.gu.value = -9; } } }
  /* 칼날 위 한 점의 월드 좌표 (0 칼끝) */
  gearAt(v) { const p = ap(this.gm, 0, v), { x0, y0, m } = this.v; return { x: this.x + (this.flip ? -1 : 1) * (p[0] - x0) / m * this.k0, y: (y0 - p[1]) / m * this.k0 }; }
  play(k, o = {}) { if (this.ready && k !== this.k && this.pose) { this.from = this.pose; this.mixK = 0; } if (this.ready) { this.k = k; this.a = this.meta[k]; this.loop = o.loop ?? true; this.speed = o.speed ?? 1; this.f = o.from ?? 0; this.end = o.to ?? this.a.n - 1; this.done = o.done ?? null; } else { this.k = 'idle'; this.a = this.meta.idle; this.f = 0; this.end = 1; this.loop = true; this.speed = 1; } }
  spring(n, to, k, c, dt) { const s = this.sp[n] ||= { a: to, v: 0 }; s.v += ((to - s.a) * k - s.v * c) * dt; s.a += s.v * dt; return s.a; }
  tick(dt) {
    this.f += dt * this.a.fps * this.speed; if (this.loop) this.f %= this.a.n; else if (this.f >= this.end) { this.f = this.end; const d = this.done; this.done = null; d && d(); }
    if (!this.g.visible) return; this.T0 += dt; this.solve(dt); this.draw();
    const { x0: X0, y0: Y0, m: M, view: VIEW } = this.v, s = VIEW.s / M * this.k0, cx = (VIEW.x + VIEW.s / 2 - X0) / M * this.k0, cy = (Y0 - VIEW.y - VIEW.s / 2) / M * this.k0; for (const q of [this.g, this.s]) { q.position.set(this.x + (this.flip ? -cx : cx), cy - s / 2, this.z); q.scale.set(s, s, 1); } this.U.flip.value = +this.flip; this.g.renderOrder = 100 + this.z * 10; this.b.position.set(this.x, .008, this.z);
  }
  draw() {
    const R = this.st.r, o = R.getRenderTarget(), ac = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.autoClear = true; R.setClearColor(0, 0);
    R.setRenderTarget(this.rt[0]); R.render(this.sc, this.cam); const v = this.tr?.visible; if (v) this.tr.visible = false; for (const k in this.P) this.P[k].m.material = this.P[k].q; R.setRenderTarget(this.rt[1]); R.render(this.sc, this.cam); for (const k in this.P) this.P[k].m.material = this.P[k].c; if (v) this.tr.visible = true;
    R.setRenderTarget(o); R.autoClear = ac; R.setClearColor(cc, ca);
  }
}

export class Rig extends Puppet {
  constructor(stage, data, scale = 1) {
    super(stage, data, scale, CLIPS, { x0: X0, y0: Y0, m: M, view: VIEW, rt: RT }); const { T } = data, P = this.P, add = this.add;
    const F = [.80, .76, .84]; add('tail', 'tail', 8, 34, 0); add('armF', 'armF', 16, 14, 5, [.90, .87, .92]); add('fistF', 'fist', 2, 2, 4.5, [.88, .84, .9]); add('legF', 'leg', 6, 40, 8, F); add('legN', 'leg', 6, 40, 9); add('torso', 'torso', 14, 22, 12); add('skirt', 'skirt', 22, 18, 11); add('head', 'head_open', 24, 30, 16);
    add('tongs', 'tongs', 1, 1, 4); add('hammer', 'hammer', 1, 1, 18, [1.06, .98, .90]); add('armN', 'armN', 14, 20, 21); add('fist', 'fist', 2, 2, 20); if (T.chain) add('chain', 'chain', 1, 24, 19); this.H = {}; for (const k of ['open', 'shut', 'joy', 'focus']) this.H[k] = T['head_' + k];
    this.addGear(T.hammer, 19);
    // 망치 궤적(내리칠 때만)
    const g = new THREE.BufferGeometry(); this.trN = 16; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trN * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.trN * 4), 2)); const ix = []; for (let i = 0; i < this.trN - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); for (let i = 0; i < this.trN; i++) { g.attributes.uv.setXY(i * 2, i / (this.trN - 1), 0); g.attributes.uv.setXY(i * 2 + 1, i / (this.trN - 1), 1); }
    this.tr = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PM, vertexShader: VS, uniforms: { k: this.trK = { value: 0 } }, fragmentShader: 'uniform float k; varying vec2 u; void main(){ float v = (u.y - .5) / mix(1., .30, u.x) + .5, a = pow(1. - u.x, 2.2) * smoothstep(0., .5, v) * smoothstep(1.02, .7, v) * (.62 + .38 * sin(v * 23. + 1.)) * k; gl_FragColor = vec4(vec3(1., .86, .66) * a, a * .75); }' })); this.tr.renderOrder = 17; this.tr.frustumCulled = false; this.sc.add(this.tr); this.hist = [];
    this.ta = TAIL.slice(1).map(() => ({ a: 0, v: 0 })); this.ready = true; this.play('idle'); this.tick(.016);
  }
  get tip() { return this.tp && CLIPS[this.k].prop === TON ? { x: this.x + (this.flip ? -1 : 1) * (this.tp[0] - X0) / M * this.k0, y: (Y0 - this.tp[1]) / M * this.k0 } : null; }
  solve(dt) {
    const c = CLIPS[this.k], T = this.T0, P = this.P; let o = sample(c, this.f); const pl = this.k === 'heat' && this.pump != null, pd = pl ? (this.pump < .34 ? EASE.io(this.pump / .34) : 1 - EASE.io((this.pump - .34) / .66)) : 0;
    if (pl) { o.n = [lerp(-.235, -.215, pd), lerp(1.47, 1.13, pd)]; o.p = [o.p[0] - .012 * pd, o.p[1] - .040 * pd]; o.c += .055 * pd - .05; o.h += -.05 * pd + .03; o.f = [o.f[0] + .022 * pd, o.f[1] - .010 * pd]; }
    if (c.gait) { // 걸음: 접지 → 밀기 → 들기, 골반 상하·비틀림
      const w = this.f / c.n * Math.PI * 2, mv = this.speed ? 1 : 0; this.mv = lerp(this.mv ?? mv, mv, Math.min(1, dt * 12)); const g = this.mv, foot = q => { const s = ((q / Math.PI / 2) % 1 + 1) % 1; if (s < .56) { const k = s / .56; return [lerp(.33, -.33, k), k > .72 ? (k - .72) * .20 : 0, k < .14 ? -.30 * (1 - k / .14) : k > .66 ? (k - .66) / .34 * .75 : 0]; } const k = (s - .56) / .44, e = EASE.io(k); return [lerp(-.33, .33, e), .055 + .10 * Math.sin(Math.min(1, k * 1.25) * Math.PI) * (1 - k * .5) - .055 * k, lerp(.75, -.30, e)]; };
      const A = foot(w), B = foot(w + Math.PI); o.a = [lerp(o.a[0], A[0] - .03, g), A[1] * g, A[2] * g]; o.b = [lerp(o.b[0], B[0] + .03, g), B[1] * g, B[2] * g]; o.p = [.01 * g, (-.030 + .020 * Math.cos(w * 2 - .9)) * g - .006]; o.r = .015 * Math.sin(w) * g; o.c += .018 * Math.sin(w * 2) * g; o.h -= .014 * Math.sin(w * 2 - .6) * g;
      if (c.blade) { const s = Math.cos(w) * g; o.n = [o.n[0] - s * .05, o.n[1] + Math.abs(s) * .015]; o.f = [.17 + s * .13, .915 + Math.max(0, s) * .05]; o.ha += s * .07; } else if (!c.prop) { const s = Math.cos(w) * g; o.n = [-.17 - s * .13, .905 + Math.abs(s) * .035 - (s > 0 ? .0 : -.02)]; o.f = [.17 + s * .13, .915 + Math.max(0, s) * .05]; } else { const s = Math.sin(w * 2 - .5) * .014 * g; o.n = [o.n[0], o.n[1] + s]; o.f = [o.f[0], o.f[1] + s]; }
    }
    if (this.mixK < 1) { this.mixK = Math.min(1, this.mixK + dt * (c.q ? 24 : this.k === 'swing' || this.k === 'hurt' || c.cut ? 9 : 5.5)); o = mix(this.from, o, EASE.io(this.mixK)); } this.pose = o;
    const br = Math.sin(T * 1.9), M1 = M; let [gx, gy] = o.p; const hipP = [gx * M1, -gy * M1 - br * 1.2];
    const pel = pivot(J.hip, o.r, hipP[0], hipP[1]), ch = mul(pel, pivot(J.waist, o.c + br * .004)), chB = mul(ch, pivot([745, 640], 0, 0, -br * 1.6, 1 + br * .005, 1 + br * .006));
    const spx = (this.x - (this.lx ?? this.x)) / Math.max(dt, .004) * (this.flip ? -1 : 1); this.lx = this.x; const hp = ap(ch, ...J.neck), vh = dt ? [(hp[0] - (this.hp?.[0] ?? hp[0])) / dt / M + clamp(spx, -4, 4), (hp[1] - (this.hp?.[1] ?? hp[1])) / dt / M] : [0, 0]; this.hp = hp; if (this.lf !== this.flip) { this.lf = this.flip; vh[0] = vh[1] = 0; }
    const VX = this.spring('vx', vh[0], 90, 19, dt), VY = this.spring('vy', vh[1], 90, 19, dt);
    const hr = this.spring('head', o.h - o.c * .55 + Math.sin(T * .83) * .010, 160, 21, dt), hd = mul(ch, pivot(J.neck, hr, 0, -br * 1.2));
    /* 몸통: 허리에서 부드럽게 굽음 */
    const w2 = (A, B, k) => (x, y) => { const q = k(x, y), a = ap(A, x, y), b = ap(B, x, y); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    P.torso.set(w2(pel, chB, (x, y) => 1 - smooth(745, 885, y)));
    /* 다리 */
    const leg = (q, foot, hx, dz) => { const H = ap(pel, hx, J.lH[1]), G = px(foot[0], foot[1]), an = foot[2], heel = [G[0] - 20, G[1]], A0 = rot(20 + 4, -SOLE, an), A = an > 0 ? (() => { const t = rot(-80, -SOLE, an); return [heel[0] + 104 + t[0], heel[1] + t[1]]; })() : [heel[0] + A0[0], heel[1] + A0[1]], Kn = ik(H, A, TH, SH, -1);
      const b1 = bone(J.lH, J.lK, H, Kn), b2 = bone(J.lK, J.lA, Kn, A), b3 = mul([1, 0, 0, 1, A[0] - J.lA[0], A[1] - J.lA[1]], pivot(J.lA, an + .02));
      q.set((x, y) => { const k = smooth(1330, 1470, y), f = smooth(1722, 1800, y), a = ap(b1, x, y), b = ap(b2, x, y), d = ap(b3, x, y); const u = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; return [lerp(u[0], d[0], f), lerp(u[1], d[1], f)]; }); return Kn; };
    const kF = leg(P.legF, o.b, 815), kN = leg(P.legN, o.a, 690);
    /* 치마: 무릎이 밀고, 관성으로 출렁 */
    const sk = this.spring('sk', clamp(-VX * 62, -70, 70), 70, 8.5, dt), sy = this.spring('sy', clamp(-VY * 34, -40, 40), 110, 10, dt), rw = Math.max(0, Math.max(kN[0], kF[0]) - 930 - hipP[0]) * .34, lw = Math.min(0, Math.min(kN[0], kF[0]) - 600 - hipP[0]) * .34;
    P.skirt.set((x, y) => { const p = ap(pel, x, y), k = Math.max(0, (y - 850) / 385), kk = k * k, s = (x - 445) / 575; p[0] += kk * (sk + Math.sin(T * 1.5 + x * .013) * 3.5 + Math.sin(x * .03 + T * 2.2) * sk * .06) + kk * (rw * smooth(.35, 1, s) + lw * smooth(.65, 0, s)); p[1] += kk * (sy * (1 + .5 * Math.sin(x * .02)) - Math.abs(sk) * .22 * (sk > 0 ? s : 1 - s) - (rw * smooth(.4, 1, s) - lw * smooth(.6, 0, s)) * .28 + Math.sin(T * 1.7 + x * .02) * 1.6); return p; });
    /* 팔 */
    const W = (h) => { const q = px(h[0], h[1]); return q; }, SN = ap(ch, ...J.shN), SF = ap(ch, ...J.shF); let HN = W(o.n), HF = W(o.f); const lim = (S, H, m) => { const d = Math.hypot(H[0] - S[0], H[1] - S[1]); return d > m ? [S[0] + (H[0] - S[0]) * m / d, S[1] + (H[1] - S[1]) * m / d] : H; }; HN = lim(SN, HN, (L1N + L2N) * 1.13); HF = lim(SF, HF, (L1F + L2F) * 1.13);
    const EN = ik(SN, HN, L1N, L2N, o.el >= 0 ? 1 : -1), EF = ik(SF, HF, L1F, L2F, 1);
    const arm = (q, S, E, H, s, e, w, l2, cuff) => { const d = Math.hypot(H[0] - E[0], H[1] - E[1]), k = (l2 - cuff) / l2, WR = [E[0] + (H[0] - E[0]) * k, E[1] + (H[1] - E[1]) * k], b1 = bone(s, e, S, E), b2 = bone(e, w, E, WR), dx = w[0] - s[0], dy = w[1] - s[1], a1 = Math.atan2(e[1] - s[1], e[0] - s[0]), a2 = Math.atan2(w[1] - e[1], w[0] - e[0]), nx = Math.cos(a1) + Math.cos(a2), ny = Math.sin(a1) + Math.sin(a2), nl = Math.hypot(nx, ny);
      q.set((x, y) => { const k = smooth(-46, 46, ((x - e[0]) * nx + (y - e[1]) * ny) / nl), a = ap(b1, x, y), b = ap(b2, x, y); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }); q.u.R.value.set(1, 0, 0, 1); return Math.atan2(H[1] - E[1], H[0] - E[0]); };
    const aN = arm(P.armN, SN, EN, HN, J.shN, J.elN, J.wrN, L2N, 44), aF = arm(P.armF, SF, EF, HF, J.shF, J.elF, J.wrF, L2F, 46);
    /* 주먹: 그림에서 손목 방향 1.35rad, 쥔 자리 (462,878) */
    const prop = c.prop, hold = h => mul([1, 0, 0, 1, HN[0], HN[1]], [1, 0, 0, 1, -462, -878]); const fist = (q, H, a, grip, mir, sc = 1) => { let r = a - 1.35; const m = mul([1, 0, 0, 1, H[0], H[1]], mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0], mul([mir * sc, 0, 0, sc, 0, 0], [1, 0, 0, 1, -462, -874]))); q.set((x, y) => ap(m, x, y)); };
    fist(P.fist, HN, aN, 0, 1, .9); fist(P.fistF, HF, aF, 0, 1, .86);
    /* 망치·집게: 그림은 세로, 손잡이 아래(망치)/위(집게) */
    const gear = this.gd && (c.gear || c.blade || this.k === 'cheer'); P.gear.m.visible = !!gear; if (gear) { const two = c.gear; P.gear.m.renderOrder = two ? 22 : 19; this.putGear(two ? HF : HN, two ? o.ga : o.ha + Math.PI / 2, dt); } P.hammer.m.visible = prop === HAM && !gear; P.tongs.m.visible = prop === TON; this.hm = null; const put = (q, H, a, gx, gy, len, w = 1) => { const R = q.r, k = len / R[3], m = mul([1, 0, 0, 1, H[0], H[1]], mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [k * w, 0, 0, k, -(R[0] + gx * R[2]) * k * w, -(R[1] + gy * R[3]) * k])); q.set((x, y) => ap(m, x, y)); return (u, v) => ap(m, R[0] + u * R[2], R[1] + v * R[3]); };
    if (P.chain) { P.chain.m.visible = pl; if (pl) { const R = P.chain.r, k = .645, sw = this.spring('ch', clamp(-VX * 30, -40, 40), 60, 5, dt) + Math.sin(T * 1.2) * 5; P.chain.set((x, y) => { const v = (R[1] + R[3] * CHG - y) / R[3]; return [HN[0] + (x - R[0] - R[2] * .5) * k + sw * v * (1.2 - v) * 1.6 + v * 26, HN[1] - v * R[3] * k]; }); } }
    if (prop === HAM) { const h = put(P.hammer, HN, o.ha + Math.PI / 2, .52, .80, 500, 1.2); this.hm = [h(.5, .02), h(.5, .30)]; }
    if (prop === TON) { const h = put(P.tongs, HF, o.ta - Math.PI / 2, .5, .20, 540); this.tp = h(.5, .985); }
    if (gear && c.blade) this.hm = [ap(this.gm, 0, .03), ap(this.gm, 0, .52)];
    /* 궤적 */
    const act = this.k === 'swing' || c.cut, fast = act && this.f > 8.6 && this.f < 13 && !this.loop, H = this.hist; if (this.hm) { if (!H.length || !act || Math.abs(this.f - (this.hf ?? 0)) >= .16) { H.unshift(this.hm); this.hf = this.f; if (H.length > this.trN) H.length = this.trN; } else H[0] = this.hm; } this.trK.value = lerp(this.trK.value, fast && this.f < (c.cut ? 12.6 : 11.6) ? .62 * (this.trP ?? 1) : 0, Math.min(1, dt * (fast ? 40 : 14))); this.tr.visible = !!this.hm && this.trK.value > .01; if (this.tr.visible) { const a = this.tr.geometry.attributes.position; for (let i = 0; i < this.trN; i++) { const q = H[Math.min(i, H.length - 1)]; a.setXYZ(i * 2 + 1, q[0][0], q[0][1], 0); a.setXYZ(i * 2, q[1][0], q[1][1], 0); } a.needsUpdate = true; }
    /* 머리: 옆머리·더듬이 머리·리본이 따로 흔들림 */
    const s1 = this.spring('s1', clamp(-VX * 42 - hr * 150, -55, 55), 120, 8, dt), s2 = this.spring('s2', clamp(-VX * 60 - hr * 170, -80, 80), 75, 6.5, dt), s3 = this.spring('s3', clamp(-VX * 26 + VY * 12, -30, 30), 190, 8, dt);
    P.head.set((x, y) => { const p = ap(hd, x, y); if (y > 385) { const side = Math.max(smooth(728, 700, x), smooth(846, 868, x) * smooth(360, 420, y)), k = side * ((y - 385) / 150); p[0] += k * k * s1 * 1.3 + k * (s1 * .35 + Math.sin(T * 1.6 + x * .01) * 2); p[1] -= k * k * Math.abs(s1) * .2; } const rb = smooth(655, 585, x) * smooth(250, 450, y); p[0] += rb * (s2 + Math.sin(T * 1.9) * 5); p[1] -= rb * Math.abs(s2) * .3; const an = smooth(150, 60, Math.hypot(x - 885, y - 170)) * smooth(800, 860, x) * 0; p[0] += an * s3 * .7; p[1] += an * Math.sin(T * 2.3) * 1.5 + an * s3 * .25; return p; });
    this.bl -= dt; if (this.bl < -.13) this.bl = 1.8 + Math.random() * 3.2; let e = o.e; if (this.mood && act && this.f > 13) e = this.mood; if (this.bl < 0 && (e === 'open' || e === 'focus')) e = 'shut'; P.head.u.map.value = this.H[e];
    /* 머리채: 마디마다 앞 마디를 늦게 따라감 */
    const root = ap(hd, ...J.bow), A = this.ta, pts = [root], base = hr * .5 + o.c * .2; let acc = 0; const n = TAIL.length - 1; for (let i = 0; i < n; i++) { const q = A[i], pr = i ? A[i - 1].a : base * .5, wind = Math.sin(T * 1.35 - i * .75) * .022 * (1 + i * .35), drv = clamp(VX * .26 + VY * -.10 * (i ? 1 : .4), -1.1, 1.1) * (.35 + i * .16); q.v += ((pr * .85 + drv * .5 + wind - q.a) * (150 - i * 17) - q.v * (11 - i * .9)) * dt; q.a = clamp(q.a + q.v * dt, -1.3, 1.3); const d = [(TAIL[i + 1][0] - TAIL[i][0]) * TK, (TAIL[i + 1][1] - TAIL[i][1]) * TK], r = rot(d[0], d[1], q.a), l = pts[i]; pts.push([l[0] + r[0], l[1] + r[1]]); }
    const Bn = TAIL.slice(1).map((b, i) => { const a = TAIL[i]; return bone(a, b, pts[i], pts[i + 1], TK * (1 + .0)); }), LEN = TAIL.slice(1).map((b, i) => Math.hypot(b[0] - TAIL[i][0], b[1] - TAIL[i][1]));
    if (!this.tw) { const X = P.tail.X; this.tw = []; for (let v = 0; v < P.tail.n; v++) { const x = X[v * 2], y = X[v * 2 + 1]; let bi = 0, bt = 0, bd = 1e9; for (let i = 0; i < n; i++) { const a = TAIL[i], b = TAIL[i + 1], t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / LEN[i] ** 2, tc = clamp(t, 0, 1), d = Math.hypot(x - a[0] - (b[0] - a[0]) * tc, y - a[1] - (b[1] - a[1]) * tc); if (d < bd) { bd = d; bi = i; bt = tc; } } this.tw.push(bt > .5 && bi < n - 1 ? [bi, bi + 1, bt - .5] : bt < .5 && bi ? [bi, bi - 1, .5 - bt] : [bi, bi, 0]); } }
    let vi = 0; P.tail.set((x, y) => { const t = this.tw[vi++], p = ap(Bn[t[0]], x, y); if (!t[2]) return p; const q = ap(Bn[t[1]], x, y); return [lerp(p[0], q[0], t[2]), lerp(p[1], q[1], t[2])]; });
  }
}
