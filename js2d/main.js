/* 손그림 2D 대장간 — 첫 시험판: 달구기 → 망치질 → 담금질 → 완성.
   재료 차감·등급·물건 생성은 기존 게임 로직(js/game.js)을 그대로 쓴다. 저장은 하지 않는다(본편 세이브 보호). */
import * as THREE from 'three';
import { Stage, Actor, Particles, quad, shader, tex, bgMat, spriteMat, shadowMat, blobMat, LIGHTS, TIME, ADD, BW, BH, MPX } from './stage.js';
import * as G from '../js/game.js';
import { GRADES } from '../js/data.js';
import { SFX, unlockAudio, setScene } from '../js/audio.js';
const $ = s => document.querySelector(s), R = (a = 1, b = 0) => b + Math.random() * (a - b), A2 = 'assets/2d/';
const S = new Stage($('#c')), json = u => fetch(u).then(r => r.json());
const [AM, PM] = await Promise.all([json(A2 + 'rine/anims.json'), json(A2 + 'props/meta.json')]);
const T = {}, PT = {};
await Promise.all([...Object.keys(AM).map(async k => { T[k] = await Promise.all([tex(`${A2}rine/${k}.webp`), tex(`${A2}rine/${k}_n.webp`)]); }), ...Object.keys(PM).map(async k => { PT[k] = await Promise.all([tex(`${A2}props/${k}.webp`), tex(`${A2}props/${k}_n.webp`)]); })]);
const bgT = await tex(A2 + 'forge_bg.webp');
G.load(); G.S.stage = Math.max(1, G.S.stage); G.S.bps.sword = true;   // 시험판: 장검·철을 바로 쓴다(저장 안 함)

/* ---------- 무대 ---------- */
const FIRE = { x: 1226, y: 690 }, HOME = { x: 700, y: 905 }, STRIKE = { x: HOME.x + 200, y: 650 }, BAR = { x: 517, y: 600 };
const bg = quad(bgMat(bgT), 0, 0, BW, BH, 0); S.scene.add(bg);
// 화덕 불길: 그림 위에 얹는 움직이는 불꽃
const flame = quad(shader(`uniform float k; void main(){ vec2 p = vec2(u.x * 2. - 1., 1. - u.y); float n = fbm(vec2(p.x * 2.6, p.y * 2.2 - t * 1.7)) * .75 + fbm(vec2(p.x * 6., p.y * 5. - t * 3.1)) * .35;
  float body = 1. - abs(p.x) * (1.05 + p.y * .9) - p.y * 1.15 + (n - .55) * 1.25; float f = smoothstep(.12, .75, body) * smoothstep(0., .12, p.y);
  vec3 c = mix(vec3(.75, .13, .02), vec3(1., .5, .10), smoothstep(.1, .6, f)); c = mix(c, vec3(1., .86, .45), smoothstep(.65, 1., f)); gl_FragColor = vec4(c * f * .55 * k, 1.); }`, { k: { value: 1 } }, ADD), FIRE.x - 84, FIRE.y - 92, 168, 168, 1); S.scene.add(flame);
// 창에서 드는 빛줄기
S.scene.add(quad(shader(`void main(){ vec2 p = u; float x = p.x - p.y * .52; float b = smoothstep(.0, .06, x) * smoothstep(.40, .30, x); b *= .55 + .45 * smoothstep(.35, .7, ns(vec2(x * 22., 3.))) ; b *= .75 + .25 * fbm(vec2(x * 9. + t * .03, p.y * 2. - t * .02)); gl_FragColor = vec4(vec3(.42, .56, .82) * b * smoothstep(1., .25, p.y) * smoothstep(0., .1, p.y) * .15, 1.); }`, {}, ADD), 170, 130, 640, 760, 30));

const prop = (k, z, mat) => { const m = PM[k]; return { m, q: quad(mat || spriteMat(PT[k][0], PT[k][1], 1, 1), 0, 0, m[2], m[3], z) }; };
// 모루: 세로 1m = 1024px 로 구움
const an = prop('anvil', 15), as = MPX / 1024, AX = STRIKE.x + 24, AY = 914;
{ const m = an.m, x = AX + (m[0] - 512) * as, y = AY + (m[1] - 1024 * .92) * as, w = m[2] * as, h = m[3] * as; an.q.position.set(x + w / 2, y + h / 2, 0); an.q.scale.set(w, h, 1); an.q.material.uniforms.amb.value.set(.62, .60, .72); an.q.material.uniforms.rk.value = .35;
  const sh = quad(shadowMat(PT.anvil[0], 1, 1), x, y, w, h, 3); sh.material.uniforms.sk.value = -.7; sh.position.y -= 14; const b = quad(blobMat(), AX - 120, AY - 26, 230, 44, 3); S.scene.add(b, sh, an.q); }
// 물통 앞면(담근 쇠를 가림)
S.scene.add(quad(shader(`uniform sampler2D map; uniform float on; void main(){ vec2 g = w / vec2(${BW}., ${BH}.); vec4 c = texture2D(map, g); vec2 e = (w - vec2(517., 600.)) / vec2(92., 13.); float a = smoothstep(.95, 1.05, dot(e, e)) * smoothstep(596., 602., w.y) * smoothstep(-4., 4., 116. - abs(w.x - 517.)); vec3 o = c.rgb; for (int i = 1; i < 4; i++) { vec2 q = w - lp[i].xy; o += c.rgb * lc[i] * exp(-dot(q, q) / (lp[i].w * lp[i].w)) * 1.5; } gl_FragColor = vec4(o, a); }`, { map: { value: bgT }, on: { value: 1 } }), 395, 590, 245, 268, 24));

/* ---------- 달군 쇠 ---------- */
const HEAT = `vec3 glow(float h){ vec3 c = mix(vec3(.10, .015, .01), vec3(.50, .045, .015), smoothstep(.12, .38, h)); c = mix(c, vec3(.92, .20, .03), smoothstep(.38, .64, h)); c = mix(c, vec3(1., .46, .09), smoothstep(.64, .84, h)); return mix(c, vec3(1., .80, .42), smoothstep(.84, 1.08, h)); }`;
const hotMat = () => shader(HEAT + `uniform sampler2D map, nm; uniform float heat, hit, clip; uniform vec2 sz; void main(){ vec4 c = texture2D(map, u); if (c.a < .03 || w.y > clip) discard; vec3 n = texture2D(nm, u).xyz; float th = n.z; vec2 q = u * sz;
  float s1 = fbm(q * .055), s2 = fbm(q * .16 + 7.); float h = heat * (.40 + .68 * smoothstep(.16, .72, th)) - (s1 - .45) * .42 * heat; h += hit * exp(-pow((u.x - .34) * 5., 2.)) * .22;
  float scale = smoothstep(.55, .66, s2 + (.5 - th) * .3) * smoothstep(.15, .5, heat); vec3 cold = c.rgb * vec3(.40, .39, .46); vec3 L = normalize(vec3(.6, -.35, .6)); float nl = clamp(dot(normalize(vec3(n.x * 2. - 1., 1. - n.y * 2., .7)), L), 0., 1.);
  cold *= .6 + nl * .9; float g = smoothstep(.10, .34, h); vec3 o = mix(cold, glow(h) * (.62 + .50 * nl), g); o = mix(o, glow(h * .55) * .55, scale * .8); gl_FragColor = vec4(o, c.a); }`, { map: { value: null }, nm: { value: null }, heat: { value: 0 }, hit: { value: 0 }, clip: { value: 1e4 }, sz: { value: new THREE.Vector2(200, 30) } });
const PL = [104, 146, 182, 206];   // 단계별 길이(px)
const M = { on: false, stage: 0, heat: 0, hit: 0, sq: 0, rot: 0, x: 0, y: 0, q: quad(hotMat(), 0, 0, 1, 1, 18) }; S.scene.add(M.q);
function metalStage(i) { M.stage = i; const u = M.q.material.uniforms; [u.map.value, u.nm.value] = PT['st' + i]; const m = PM['st' + i]; M.w = PL[i]; M.h = PL[i] * m[3] / m[2] * (i < 2 ? .72 : .95); u.sz.value.set(M.w, M.h); }
metalStage(0);
const rine = new Actor(S, A2, AM, T), P = new Particles(S); Object.assign(rine, HOME);

/* ---------- 앞쪽 가림막(흐린 실루엣) ---------- */
const fore = quad(shader(`void main(){ vec2 p = u; float a = 0.; float e = .035; a = max(a, smoothstep(e, -e, abs(p.x - .035 - .01 * sin(p.y * 5.)) - .030)); a = max(a, smoothstep(e, -e, p.y - .035 - .05 * smoothstep(.75, 1., p.x) - .02 * ns(vec2(p.x * 8., 1.)))); a = max(a, smoothstep(.05, -.05, abs(p.x - 1.) - .02 - .05 * smoothstep(.55, 1., p.y))); gl_FragColor = vec4(.035, .022, .035, a * .92); }`), -60, -40, BW + 120, BH + 80, 50); S.scene.add(fore);

/* ---------- 이펙트 ---------- */
let stop = 0, flash = 0;
function sparks(x, y, n, pow = 1) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (R(1, -1) ** 3 * .6 + R(1, -1)) * 1.25, v = R(620, 120) * pow; P.add({ x: x + R(12, -12), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, g: 900, dr: 1.3, s: R(5.5, 2.2), st: .034, life: R(.95, .3), c: [1.25, .78, .34], floor: R(935, 885) }); } }
function steam(x, y, n, pow = 1) { for (let i = 0; i < n; i++) P.add({ kind: 1, seed: R(50), x: x + R(60, -60), y: y + R(6, -10), vx: R(50, -50) * pow, vy: R(-60, -240) * pow, dr: 1.1, s: R(80, 34), gr: R(120, 60), vr: R(.6, -.6), r: R(6), life: R(3.4, 1.5), a: R(.42, .16), c: [.80, .82, .88] }); }
let emT = 0;
function ambient(dt) {
  emT += dt; while (emT > .11) { emT -= .11;
    P.add({ x: FIRE.x + R(60, -60), y: FIRE.y + R(20, -20), vx: R(16, -34), vy: R(-55, -130), fl: 90, seed: R(9), dr: .3, s: R(4, 1.8), st: .01, life: R(3.6, 1.4), c: [1.1, .52, .16], tw: R(16, 6), a: .85 });
    if (Math.random() < .5) P.add({ x: R(820, 230), y: R(820, 260), vx: R(7, -7), vy: R(5, -6), fl: 9, seed: R(9), s: R(3.4, 1.4), life: R(6, 3), nc: true, c: [.52, .60, .74], a: .36, tw: 1.3 });
    if (Math.random() < .12) P.add({ kind: 1, seed: R(50), x: FIRE.x + R(40, -40), y: FIRE.y - 90, vx: R(6, -14), vy: -34, s: 60, gr: 34, vr: .1, r: R(6), life: 4, a: .07, c: [.42, .36, .38] }); }
}
function pop(txt, cls, x, y) { const s = S.toScreen(x, y), d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = txt; d.style.left = s.x + 'px'; d.style.top = s.y + 'px'; $('#hud').append(d); setTimeout(() => d.remove(), 1100); }
const JD = q => q >= .95 ? ['완벽', 'p'] : q >= .75 ? ['좋아', 'g'] : q >= .5 ? ['무난', 'o'] : ['빗맞음', 'm'];

/* ---------- 조작 ---------- */
let down = false, press = null; const onP = () => { unlockAudio(); down = true; press && press(); }, offP = () => { down = false; };
addEventListener('pointerdown', e => { if (!e.target.closest('button')) onP(); }); addEventListener('pointerup', offP); addEventListener('blur', offP);
addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) onP(); } }); addEventListener('keyup', e => { if (e.code === 'Space') offP(); });
const ticks = new Set(); let run = 0;
/** 매 프레임 f(dt, 경과) — true를 돌려주면 끝 */
const loop = f => new Promise(res => { let e = 0; const id = run, g = dt => { e += dt; if (id !== run || f(dt, e)) { ticks.delete(g); res(); } }; ticks.add(g); }), wait = s => loop((d, e) => e >= s);
const anim = (k, o) => new Promise(r => rine.play(k, { loop: false, ...o, done: r }));
function shot(x, y, z, rate = 2.2) { Object.assign(S.to, { x, y, z }); S.rate = rate; }
async function walk(x, y) { rine.flip = x < rine.x; rine.play(M.on && M.mode === 'carry' ? 'carry' : 'walk'); const d = Math.hypot(x - rine.x, y - rine.y), sx = rine.x, sy = rine.y, D = d / 400; rine.z = 12; await loop((dt, e) => { const k = Math.min(1, e / D); rine.x = sx + (x - sx) * k; rine.y = sy + (y - sy) * k; return k >= 1; }); }
const say = (t, k = '') => { $('#say').innerHTML = t ? `<b>${t}</b>${k ? `<span>${k}</span>` : ''}` : ''; $('#say').classList.toggle('on', !!t); }, step = i => document.querySelectorAll('#steps i').forEach((e, j) => { e.className = j === i ? 'on' : j < i ? 'ok' : ''; });

/* 반원 계기: 쇠 곁에 뜨는 얇은 눈금 */
const gc = $('#g'), gx = gc.getContext('2d'); let ring = null;
function drawGauge() {
  const d = Math.min(devicePixelRatio || 1, 2); if (gc.width !== innerWidth * d | 0 || gc.height !== innerHeight * d | 0) { gc.width = innerWidth * d; gc.height = innerHeight * d; }
  gx.setTransform(d, 0, 0, d, 0, 0); gx.clearRect(0, 0, innerWidth, innerHeight); if (!ring) return;
  const s = S.toScreen(ring.x, ring.y), k = s.s; gx.lineCap = 'round'; gx.globalAlpha = ring.a ?? 1;
  if (ring.type === 'arc') {   // 온도: 어두운 강철 호 + 쇠 색 띠 + 알맞은 구간 + 바늘
    const r = 118 * k, a0 = Math.PI * .80, a1 = Math.PI * 1.70, at = v => a0 + (a1 - a0) * v; gx.lineCap = 'butt';
    gx.lineWidth = 15 * k; gx.strokeStyle = 'rgba(14,10,14,.72)'; gx.beginPath(); gx.arc(s.x, s.y, r, a0 - .02, a1 + .02); gx.stroke();
    const C = ['#2a0f0d', '#6b1409', '#b32a0a', '#ec5a12', '#ff9a2e', '#ffd27a', '#fff0c8']; gx.lineWidth = 6 * k; for (let i = 0; i < 60; i++) { gx.strokeStyle = C[Math.min(6, i / 60 * 7 | 0)]; gx.globalAlpha = .9; gx.beginPath(); gx.arc(s.x, s.y, r, at(i / 60), at((i + 1.2) / 60)); gx.stroke(); }
    gx.globalAlpha = 1; gx.lineWidth = 1.6 * k; gx.strokeStyle = 'rgba(236,206,150,.9)'; for (const e of [ring.lo, ring.hi]) { const a = at(e); gx.beginPath(); gx.moveTo(s.x + Math.cos(a) * (r - 11 * k), s.y + Math.sin(a) * (r - 11 * k)); gx.lineTo(s.x + Math.cos(a) * (r + 14 * k), s.y + Math.sin(a) * (r + 14 * k)); gx.stroke(); }
    gx.beginPath(); gx.arc(s.x, s.y, r + 12 * k, at(ring.lo), at(ring.hi)); gx.stroke();
    const a = at(ring.v), n = (rr, da) => [s.x + Math.cos(a + da) * rr, s.y + Math.sin(a + da) * rr]; gx.fillStyle = '#f4e3c0'; gx.shadowColor = 'rgba(0,0,0,.8)'; gx.shadowBlur = 5; gx.beginPath(); gx.moveTo(...n(r - 24 * k, 0)); gx.lineTo(...n(r - 46 * k, .035)); gx.lineTo(...n(r - 46 * k, -.035)); gx.fill(); gx.shadowBlur = 0;
  } else {   // 타격 고리: 바깥 고리가 안쪽 표식에 닿는 순간
    const e = .36, el = (r, w, c) => { gx.lineWidth = w; gx.strokeStyle = c; gx.beginPath(); gx.ellipse(s.x, s.y, r * k, r * k * e, 0, 0, 7); gx.stroke(); }, r0 = 34;
    el(r0, 5, 'rgba(10,6,8,.55)'); el(r0, 1.8, ring.hot ? '#fff2cf' : 'rgba(240,212,158,.95)');
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), q = Math.sin(a) * e; gx.beginPath(); gx.lineWidth = 1.8; gx.moveTo(s.x + c * (r0 + 3) * k, s.y + q * (r0 + 3) * k); gx.lineTo(s.x + c * (r0 + 10) * k, s.y + q * (r0 + 10) * k); gx.stroke(); }
    if (ring.v > 0) el(r0 + ring.v * 88, 2.4, `rgba(255,178,86,${.25 + .7 * (1 - ring.v)})`);
  }
  gx.globalAlpha = 1;
}

/* ---------- 한 자루 만들기 ---------- */
const sel = { bp: 'sword', metal: 'iron', gem: 'none' };
async function heatStep() {
  step(0); shot(1040, 610, 1.32); await walk(FIRE.x - 214, 918); rine.flip = false; rine.z = 20; rine.play('heat'); M.on = true; M.mode = 'tip'; metalStage(0); M.heat = .12; SFX.fire();
  say('쇠를 달군다', '누르고 있으면 풀무질 · 밝은 주황에서 놓기'); let v = .10, vel = 0, started = false, sc = 0; const lo = .60, hi = .76; ring = { type: 'arc', x: FIRE.x + 16, y: FIRE.y - 60, v, lo, hi };
  let ft = 0; await loop((dt, e) => { if (down) { started = true; vel += dt * .62; ft += dt; if (ft > .5) { ft = 0; SFX.fire(); } } vel = Math.min(vel, .36) * (down ? 1 : Math.exp(-dt * 9)); v = Math.min(1, v + vel * dt); fireK += ((down ? 1.18 : 1) - fireK) * Math.min(1, dt * 5); ring.v = v; M.heat = .12 + v * .92;
    if (down && Math.random() < dt * 40) P.add({ x: FIRE.x + R(60, -60), y: FIRE.y + 10, vx: R(60, -60), vy: R(-140, -330), fl: 200, seed: R(9), dr: .6, s: R(4.5, 2), st: .02, life: R(1.6, .6), c: [1.2, .66, .24], tw: 12 });
    return (started && !down && vel < .03) || v >= 1; });
  const c = (lo + hi) / 2; sc = v >= lo && v <= hi ? 1 - Math.abs(v - c) / (hi - lo) * .2 : Math.max(.25, 1 - Math.min(Math.abs(v - lo), Math.abs(v - hi)) * 3.2);
  fireK = 1; ring = null; say(''); const j = JD(sc); pop(j[0], j[1], FIRE.x - 30, FIRE.y - 130); sc >= .95 ? SFX.perfect() : sc >= .75 ? SFX.good() : SFX.miss(); await wait(.5); return sc;
}
async function hammerStep() {
  step(1); shot(840, 660, 1.46); rine.flip = true; M.mode = 'carry'; await walk(HOME.x + 130, HOME.y - 6); await walk(HOME.x, HOME.y); rine.flip = false; rine.z = 20; M.mode = 'anvil'; SFX.clank(.4); M.sq = .4; rine.play('swing', { loop: false, from: 0, to: 0 }); await wait(.25);
  const H = []; const N = 9;
  for (let i = 0; i < N; i++) {
    say('망치질', `고리가 닿는 순간 누르기 · ${i + 1} / ${N}`); const Tm = .92; let hitAt = null; rine.play('swing', { loop: false, from: 0, to: 7.6, speed: 7.6 / (Tm * .82) / 20 }); ring = { type: 'ring', x: STRIKE.x + 2, y: STRIKE.y, v: 1 };
    press = () => { hitAt = -1; }; await loop((dt, e) => { ring.v = Math.max(0, 1 - e / Tm); ring.hot = Math.abs(e - Tm) < .06; if (hitAt === -1) { hitAt = e; return true; } return e > Tm + .30; }); press = null;
    const d = hitAt == null ? .4 : Math.abs(hitAt - Tm), q = hitAt == null ? .35 : d < .055 ? 1 : d < .11 ? .85 : d < .2 ? .6 : .35; H.push(q); ring = null;
    SFX.whoosh(); await anim('swing', { from: 8, to: 11, speed: 1.55 });
    // 타격
    const pw = .55 + q * .6; stop = q >= .95 ? .085 : .045; flash = .35 + q * .75; S.sh = 2 + 6 * q; S.kick = .012 + .022 * q; M.sq = 1; M.hit = 1; sparks(STRIKE.x, STRIKE.y - 4, 16 + q * 54 | 0, pw); SFX.clank(.35 + q); if (q >= .95) SFX.perfect();
    if (i % 3 === 2) metalStage(Math.min(3, M.stage + 1)); M.heat = Math.max(.56, M.heat - .035); const j = JD(q); pop(j[0], j[1], STRIKE.x + 10, STRIKE.y - 120);
    await anim('swing', { from: 11, to: 19, speed: 1.15 });
  }
  say(''); return H.reduce((a, b) => a + b) / N;
}
async function quenchStep() {
  step(2); const q0 = AM.quench, t0 = q0.tip[0][0] * MPX / q0.m, x = BAR.x + q0.tip.at(-1)[0] * MPX / q0.m; shot(640, 640, 1.42); M.mode = 'carry'; await walk(x, 902); rine.flip = true; rine.z = 20; rine.play('quench', { loop: false, from: 0, to: 2 }); M.mode = 'tip';
  say('담금질', '붉은빛이 알맞게 가라앉으면 누르기'); const lo = .44, hi = .56, h0 = M.heat; let v = .92, go = false; ring = { type: 'arc', x: BAR.x - 10, y: BAR.y - 70, v, lo, hi }; press = () => { go = true; };
  await loop(dt => { v -= dt * .17; ring.v = v; M.heat = h0 * (.35 + .65 * v); return go || v < .12; }); press = null; ring = null; const c = .5, sc = v >= lo && v <= hi ? 1 - Math.abs(v - c) / (hi - lo) * .2 : Math.max(.25, 1 - Math.min(Math.abs(v - lo), Math.abs(v - hi)) * 3.4);
  SFX.whoosh(); await anim('quench', { from: 2, to: 6.4, speed: 1.3 }); SFX.hiss(); S.sh = 3; S.kick = .02; steam(BAR.x, BAR.y, 34, 1.1); for (let i = 0; i < 26; i++) P.add({ x: BAR.x + R(40, -40), y: BAR.y, vx: R(170, -170), vy: R(-140, -380), g: 1100, s: R(6, 2.5), st: .012, life: .8, nc: true, c: [.42, .52, .66], a: .6, floor: 890 });
  const j = JD(sc); pop(j[0], j[1], BAR.x + 20, BAR.y - 170); say(''); rine.play('quench', { loop: false, from: 6.4, speed: .9 }); let st = 0; await loop((dt, e) => { M.heat = Math.max(0, M.heat - dt * 1.1); st += dt; if (st > .07) { st = 0; steam(BAR.x, BAR.y, 1, .8 * Math.max(.3, 1 - e / 2)); } return e > 1.7; }); sc >= .75 ? SFX.good() : SFX.miss(); return sc;
}
async function reveal(it) {
  step(3); M.on = false; shot(1010, 610, 1.36, 1.6); await walk(HOME.x + 40, HOME.y); rine.flip = false; rine.play('cheer', { loop: false }); await wait(.42); SFX.reveal(it.g); flash = .5; sparks(HOME.x + 60, 560, 40, .9); await wait(.75);
  const g = GRADES[it.g]; $('#card').innerHTML = `<img src="${A2}props/sword.webp" alt=""><div><small style="color:${g.color}">${g.name} 등급</small><h2>${it.name}</h2><p>${it.flavor || ''}</p><dl><dt>공격력</dt><dd>${it.atk}</dd><dt>완성도</dt><dd>${Math.round(it.q * 100)}%</dd><dt>감정가</dt><dd>${G.fmt(it.base)} 골드</dd></dl><button id="again">한 자루 더</button></div>`;
  $('#card').classList.add('on'); dimTo = 1; await new Promise(r => { $('#again').onclick = () => { SFX.click(); r(); }; }); $('#card').classList.remove('on'); dimTo = 0;
}
let fireK = 1, dimTo = 0, busy = false;
async function craft() {
  if (busy) return; busy = true; document.body.classList.add('play'); try {
    G.S.gold = Math.max(G.S.gold, 9999); const job = G.startForge(sel); if (!job) { say('재료가 모자라다'); return; }
    for (;;) { const h = await heatStep(), k = await hammerStep(), q = await quenchStep(); const it = G.finishForge(job, .25 * h + .5 * k + .25 * q)[0]; await reveal(it); rine.play('idle'); G.S.gold = Math.max(G.S.gold, 9999); G.startForge(sel); }
  } finally { busy = false; document.body.classList.remove('play'); step(-1); shot(880, 560, 1.12); rine.play('idle'); }
}
$('#start').onclick = () => { unlockAudio(); setScene('shop'); SFX.click(); craft(); };

/* ---------- 매 프레임 ---------- */
let last = performance.now(), fl = 1; const LP = LIGHTS.pos, LC = LIGHTS.col;
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last) / 1000); last = now; TIME.value += dt; const t = TIME.value;
  let ad = dt; if (stop > 0) { stop -= dt; ad = 0; }   // 타격 순간 멈칫
  for (const f of [...ticks]) f(ad); rine.tick(ad);
  const n = .5 + .5 * Math.sin(t * 7.3) * Math.sin(t * 4.1 + 1) + .25 * Math.sin(t * 17.7); fl += ((.90 + n * .20) * fireK - fl) * Math.min(1, dt * 14);
  LP[0].set(FIRE.x, FIRE.y - 10, 150, 430); LC[0].set(1.30, .62, .24).multiplyScalar(fl); bg.material.uniforms.fire.value = fl; bg.material.uniforms.par.value.set(S.px / BW * -.55, S.py / BH * -.4); flame.material.uniforms.k.value = fl; fore.position.x = BW / 2 - S.px * 1.6; fore.position.y = BH / 2 - S.py * 1.4;
  // 쇠
  M.sq *= Math.exp(-dt * 13); M.hit *= Math.exp(-dt * 5); let rot = 0; const q = M.q; q.visible = M.on;
  if (M.on) {
    if (M.mode === 'tip' && rine.tip) { const p = rine.tip, d = rine.flip ? -1 : 1; if (rine.k === 'heat') rot = .55; else { const y = (p.y - rine.y) / MPX; const k = Math.max(0, Math.min(1, (rine.f - 2) / 4)); rot = .16 + 1.30 * k * k * (3 - 2 * k); } M.x = p.x + d * Math.cos(rot) * M.w * .36; M.y = p.y + Math.sin(rot) * M.w * .36; rot *= d; q.renderOrder = 19; }
    else if (M.mode === 'carry' && rine.tip) { const d = rine.flip ? -1 : 1, p = rine.tip; rot = -.04; M.x = p.x + d * M.w * .38; M.y = p.y; rot *= d; q.renderOrder = rine.z - .5; }
    else { M.x = STRIKE.x + 34; M.y = STRIKE.y + 9; rot = -.012; q.renderOrder = 18; }
    q.position.set(M.x, M.y, 0); q.rotation.z = rot; q.scale.set(M.w * (1 + M.sq * .05) * (rine.flip && M.mode !== 'anvil' ? -1 : 1), M.h * (1 - M.sq * .22), 1); q.material.uniforms.heat.value = M.heat; q.material.uniforms.clip.value = rine.k === 'quench' && rine.f > 4 ? 790 : 1e4; q.material.uniforms.hit.value = M.hit;
  }
  const hk = M.on ? Math.max(0, M.heat - .25) * 1.15 : 0; LP[1].set(M.x, M.y - 6, 60, 150); LC[1].set(.95, .34, .09).multiplyScalar(hk);
  flash *= Math.exp(-dt * 11); LP[2].set(STRIKE.x, STRIKE.y - 20, 110, 330); LC[2].set(.62, .36, .16).multiplyScalar(flash);
  LP[3].set(300, 300, 260, 560); LC[3].set(.05, .075, .12);   // 창가의 찬빛
  ambient(dt); P.tick(ad); S.fin.uniforms.dim.value += (dimTo - S.fin.uniforms.dim.value) * Math.min(1, dt * 4); S.frame(dt); S.heat(FIRE.x, FIRE.y + 10, 1); drawGauge(); FPS.n++;
}
const FPS = { n: 0 }; window.__f2 = { S, rine, M, P, G, FPS, get ring() { return ring; }, press: onP, release: offP, craft };
requestAnimationFrame(frame); document.body.classList.add('ready'); window.ready = true;
