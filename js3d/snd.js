// 소리: 실제 녹음을 겹쳐 만든 은행(bank.ogg 하나 + bank.json 시각표)을 WebAudio 로 바로 재생. 긴장(심장·낮은 울림·먹먹한 음악) ↔ 이완(음악이 확 열림)
// 은행: forest_pro(Sonniss, 게임 안에만·깃 금지) 가 있으면 그것, 없으면 forest(CC0). 만드는 법: C:\ai\sprite2d\sfx3d.py
import { SFX, AUDIO, unlockAudio } from '../js/audio.js';
export { SFX };
let c = null, buf = null, map = {}, out, fx, fd, hot, bd, rev, mg, mf, dr, wd, bg, hb = 0, open = 0, quiet = 0, swT = -9, live = []; const last = {}, prev = {};
const now = () => c ? c.currentTime : 0, G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), R = (a, b) => a + (b - a) * Math.random();
const grab = d => fetch(`assets/audio/${d}/bank.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => fetch(`assets/audio/${d}/bank.ogg`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ({ d, s: j.s, b })));
const pre = grab('forest_pro').catch(() => grab('forest')).catch(() => null);   // 첫 클릭 전에 미리 받아 둔다. 프로 은행이 없으면 조용히 CC0
/* 종류: [기본 크기, 같은 소리 최소 간격 초, 동시 최대, 음정 흔들림, 숲 울림] */
const K = { whoosh: [.62, .04, 3, .06, .10], whooshL: [.72, .04, 3, .05, .14], edge: [.62, .03, 3, .05, .22], body: [.86, .012, 4, .05, .10], heavy: [.92, .03, 3, .04, .16], sub: [1.15, .07, 2, .04, 0], tail: [.55, .03, 3, .08, .12], boom: [.85, .09, 2, .04, .20], ring: [.80, .25, 2, .02, .9], shing: [.62, .10, 2, .04, .45], ting: [.55, .08, 2, .05, .6], suck: [.75, .10, 2, .04, .1], growl: [1.5, .12, 3, .05, .16], growlB: [1.05, .3, 2, .03, .22], snarl: [.74, .06, 3, .05, .2], snarlB: [.70, .15, 2, .03, .32], bite: [.8, .1, 2, .05, .12], yelp: [.72, .07, 3, .06, .28], yelpB: [.85, .3, 1, .03, .35], howl: [.55, .3, 3, .02, 1.1], howlB: [.62, .5, 1, .01, .9], step: [2.5, .09, 3, .08, .05], paw: [1.35, .05, 4, .08, .08], pawB: [1.5, .10, 3, .06, .16], land: [1.1, .06, 3, .06, .12], landB: [1.15, .2, 2, .03, .26], cloth: [.6, .06, 2, .08, .06], dodge: [.85, .1, 1, .05, .1], hurt: [.95, .1, 1, .04, .14], beat: [1.05, .05, 3, .02, 0] };
/** 한 소리: t 뒤에, r 배 음정, x 좌우(-1~1), d 초 뒤 사라짐, at 파일 속 시작 자리('pk' = 정점), peak 초 뒤에 정점이 오게 맞춤, h = 덕킹을 받지 않는 큰 타격 */
function V(n, g, { t = 0, r = 1, x = 0, d = 0, at = 0, h = 0, rv = 1, peak = 0 } = {}) {
  const L = map[n], q = K[n]; if (!c || !buf || !L || g <= .002) return 0; const T0 = now() + t; if (T0 - (last[n] ?? -9) < q[1] && T0 >= (last[n] ?? -9)) return 0; last[n] = T0;
  live = live.filter(v => v.e > now()); const same = live.filter(v => v.n === n); if (same.length >= q[2]) cut(same[0]); if (live.length >= 28) cut(live[0]);   // 겹침 한도: 가장 오래된 것부터 부드럽게 끊는다
  let i = Math.random() * L.length | 0; if (i === prev[n] && L.length > 1) i = (i + 1 + (Math.random() * (L.length - 1) | 0)) % L.length; prev[n] = i;   // 같은 녹음 연속 금지
  const [o, len, pk] = L[i], s = c.createBufferSource(), a = c.createGain(); s.buffer = buf; r *= 1 + R(-q[3], q[3]); s.playbackRate.value = r; if (at === 'pk') at = Math.max(0, pk - .02); if (peak) at = Math.max(0, pk - peak * r); const T = T0 + (peak ? Math.max(0, peak - pk / r) : 0); const lv = g * q[0] * R(.9, 1.06), D = (len - at) / r;
  a.gain.setValueAtTime(at ? 0 : lv, T); if (at) a.gain.linearRampToValueAtTime(lv, T + .005); if (d && d < D) { a.gain.setValueAtTime(lv, T + d * .75); a.gain.setTargetAtTime(0, T + d * .75, d * .12 + .02); } s.connect(a); let z = a; if (x) { z = c.createStereoPanner(); z.pan.value = clamp(x, -1, 1) * .75; a.connect(z); } z.connect(h ? hot : fd); if (q[4]) z.connect(G(q[4] * rv, h ? rev.hot : rev.in)); s.start(T, o + at, len - at); live.push({ n, s, a, e: T + D }); return 1;
}
const cut = v => { v.a.gain.cancelScheduledValues(now()); v.a.gain.setTargetAtTime(0, now(), .012); try { v.s.stop(now() + .08); } catch (e) { } live.splice(live.indexOf(v), 1); };
/** 큰 타격 순간 나머지 모두를 잠깐 눌러 무게를 만든다 */
const duck = (k, hold, rel) => { if (!c) return; const t = now(); for (const g of [fd.gain, bd.gain]) { g.cancelScheduledValues(t); g.setTargetAtTime(k, t, .006); g.setTargetAtTime(1, t + hold, rel / 3); } };
/** 숲 울림: 나무 기둥에 튕긴 몇 번의 반사 + 고음이 먼저 죽는 짧은 여운 */
function forest() {
  const n = c.sampleRate * 1.9 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0, y2 = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, a = .55 * Math.exp(-t * 5) + .05; y += ((Math.random() * 2 - 1) - y) * a; y2 += (y - y2) * Math.min(1, a * 1.6); d[i] = t < .022 ? 0 : y2 * Math.exp(-t * 3.4) * Math.min(1, (t - .022) * 14) * .5; } for (const [t, v] of [[.019, .5], [.031, -.36], [.047, .4], [.068, -.28], [.094, .24], [.131, -.17], [.178, .12]]) { const s = (t * (1 + (k ? .11 : -.07))) * c.sampleRate | 0; for (let j = 0; j < 40; j++) d[s + j] += v * Math.exp(-j / 9) * .5; } }
  const m = c.createConvolver(); m.buffer = ir; m.connect(G(.55, out)); return m;
}
const loop = (n, to, x, off) => { const L = map[n]?.[0]; if (!L) return; const s = c.createBufferSource(), p = c.createStereoPanner(); s.buffer = buf; s.loop = true; s.loopStart = L[0]; s.loopEnd = L[0] + L[1]; p.pan.value = x; s.connect(p); p.connect(to); s.start(now(), L[0] + L[1] * off); };
export const S = {
  /** cx = 시험용 OfflineAudioContext (게임에서는 비운다) */
  start(cx) {
    if (c) { c.resume(); return S.ready; } if (!cx) unlockAudio(); c = cx || new (window.AudioContext || window.webkitAudioContext)();
    // 마지막 단: 느슨한 압축 → 부드러운 천장(-1dB). 어떤 연타에도 찢어지지 않는다
    const ws = c.createWaveShaper(), cv = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const v = (i / 2048 - 1) * 2, a = Math.abs(v); cv[i] = Math.sign(v) * (a < .6 ? a : .6 + .28 * Math.tanh((a - .6) / .28)); } ws.curve = cv; ws.oversample = '2x'; ws.connect(c.destination); const lm = c.createDynamicsCompressor(); lm.threshold.value = -13; lm.knee.value = 12; lm.ratio.value = 3; lm.attack.value = .006; lm.release.value = .16; lm.connect(G(.36, ws));
    out = G(1, lm); fx = G(AUDIO.sfx ? AUDIO.sfxVol : 0, out); hot = G(1, fx); fd = G(1, fx); bd = G(1, out); const rv = forest(), rg = G(1, rv); rev = { hot: G(1, rg), in: G(1, rg) }; S._rg = rg;
    dr = G(0, bd); wd = G(0, bd); bg = G(0, bd); mg = G(0, bd); mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 180; mf.Q.value = .8; mf.connect(mg);
    fetch('assets/audio/bgm/battle.ogg').then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => { const m = c.createBufferSource(); m.buffer = b; m.loop = true; m.connect(mf); m.start(); }).catch(() => { });
    return S.ready = pre.then(p => p && c.decodeAudioData(p.b.slice(0)).then(b => { buf = b; map = p.s; S.bank = p.d; loop('amb', wd, -.7, 0); loop('amb', wd, .7, .47); loop('bug', bg, -.5, .2); loop('bug', bg, .6, .66); loop('drone', dr, 0, 0); })).catch(() => { });
  },
  /** 매 프레임: 긴장 0~1, 폭발 0~1, 정적 0~1 */
  mood(dt, ten, burst, hush) {
    if (!c) return; const t = now(), b = AUDIO.bgm ? AUDIO.bgmVol : 0, s = AUDIO.sfx ? AUDIO.sfxVol : 0; open += (burst - open) * Math.min(1, dt * (burst > open ? 9 : 1.6)); quiet += (hush - quiet) * Math.min(1, dt * 7); const k = 1 - quiet;
    fx.gain.setTargetAtTime(s, t, .1); S._rg.gain.setTargetAtTime(s, t, .1); mf.frequency.setTargetAtTime(140 * Math.pow(110, open), t, .03); mg.gain.setTargetAtTime((.10 + ten * .16 + open * .34) * b * k, t, .05); dr.gain.setTargetAtTime(ten * .6 * k * s, t, .15); wd.gain.setTargetAtTime((.75 - .4 * ten - .15 * open) * (1 - quiet * .35) * s, t, .35); bg.gain.setTargetAtTime(.5 * Math.pow(1 - Math.min(1, ten), 1.6) * k * (1 - open * .7) * s, t, .5);   // 긴장하면 벌레가 먼저 입을 다문다
    if (ten > .15 && burst < .5) { hb -= dt; if (hb <= 0) { hb = 1.15 - ten * .55; S.beat(.22 + ten * .5); } }
  },
  beat(v) { V('beat', v); last.beat = -9; V('beat', v * .65, { t: .19, r: 1.1 }); },
  /** 짐승 소리: p < .75 면 흰갈기(크고 느린 녹음), 아니면 늑대 */
  growl(v = .5, p = 1, d = .9, x = 0) { p < .75 ? V('growlB', v, { r: p / .6, d: d + .5, x }) : V('growl', v, { r: p, d: d + .25, x }); },
  bark(v = .8, p = 1, x = 0) { p < .75 ? V('snarlB', v, { r: p / .55, d: .85, x }) : V('snarl', v, { r: p, x }); },
  bite(v = .8, p = 1, x = 0) { V('bite', v, { r: p, x }); },
  yelp(v = .5, p = 1, x = 0) { p < .7 ? V('yelpB', v, { r: p / .55, x }) : V('yelp', v * 1.3, { r: p, x }); },
  howl(v = .7, p = 1, d = 3.2, x = 0) { if (p < .75) { V('howlB', v, { r: p / .62, d: d + 1, x }); if (v > .9) { V('howl', .20, { t: d * .72, r: .96, x: -.8, rv: 1.6 }); last.howl = -9; V('howl', .14, { t: d * .72 + .9, r: 1.08, x: .75, rv: 1.8 }); } } else V('howl', v, { r: p, d: d + .8, x }); },   // 흰갈기가 울면 멀리서 무리가 답한다
  ting(v = .5, x = 0) { V('ting', v, { x }); },
  /** 빨려드는 숨: d 초 뒤에 정점 */
  suck(d = .35, v = .5) { V('suck', v, { peak: d }); if (v >= .3) duck(.45, d, .5); },
  /** 휘두름을 미리 건다: 바람 소리의 정점이 d 초 뒤 베는 순간에 닿는다 */
  swing(k = 1, d = .1, x = 0) { const v = clamp(.6 + .3 * k, .7, 1.1); swT = now() + d; V(k > 1.05 ? 'whooshL' : 'whoosh', v, { peak: d, x }); V('cloth', .35 * v, { x }); },
  slash(k = 1, x = 0) { if (!c || now() - swT < .16 && now() - swT > -.25 && k < 1.5) return; const h = k >= 1.5 ? 1 : 0; V(k > 1 ? 'whooshL' : 'whoosh', clamp(.6 + .3 * k, .7, 1.15) * (h ? .6 : 1), { at: 'pk', x, h }); },
  /** 베기 = 쇠날(0) → 살·뼈(14ms) → 낮은 주먹(28ms) → 털·천(85ms). kind: cut | boss | counter | hurt */
  hit(k = 1, kind = k >= 1.9 ? 'counter' : 'cut', x = 0) {
    if (!c) return; const a = clamp(.55 + .32 * k, .6, 1.08);
    if (kind === 'counter') { duck(.14, .34, 1.2); const h = 1; V('edge', 1.5, { x, h }); V('heavy', 1.12, { t: .012, x, h }); V('sub', 1.25, { t: .028, r: .84, h }); V('body', .8, { t: .040, r: .86, x, h }); V('ring', 1, { t: .02, h, rv: 1.3 }); V('tail', .9, { t: .10, r: .85, x, h }); return; }
    if (kind === 'hurt') { duck(.4, .10, .5); V('hurt', a, { h: 1 }); V('sub', .8, { t: .012, h: 1 }); V('cloth', 1, { t: .06, h: 1 }); return; }
    const big = k >= 1.5, b = kind === 'boss'; if (big) duck(.45, .12, .6); const o = { x, h: big ? 1 : 0 }; V('edge', a * (b ? .85 : 1), o); if (!big) V('body', a, { t: .014, r: b ? .84 : 1, ...o }); if (big || b) V('heavy', big ? a : a * .55, { t: .014, r: b ? .88 : 1, ...o }); V('sub', a * (big ? 1.05 : .62 + .1 * k), { t: .028, r: b ? .85 : 1, ...o }); V('tail', a * .9, { t: .085, r: b ? .82 : 1, ...o }); if (big) V('ring', .42, { t: .03, ...o });
  },
  boom(k = 1, x = 0) { k < .3 ? V('pawB', k * 2.6, { x }) : V('boom', k, { x, h: k >= .9 ? 1 : 0 }); },
  shing(v = .5, x = 0) { V('shing', v, { x }); },
  step(v = .1, who = v < .2 ? 'hero' : 'wolf', x = 0) { V(who === 'boss' ? 'pawB' : who === 'wolf' ? 'paw' : 'step', v, { x }); },
  /** 땅에 떨어짐: k ≥ 1 이면 흰갈기의 무게 */
  land(k = .5, x = 0) { k >= 1 ? (duck(.22, .16, .7), V('landB', k, { x, h: 1 }), V('sub', .9, { t: .02, r: .8, h: 1 })) : V('land', k, { x }); },
  dodge(x = 0) { V('dodge', 1, { x }); }, cloth(v = .5, x = 0) { V('cloth', v, { x }); },
};
