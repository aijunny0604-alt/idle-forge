/* 망치 하나로 — 2.5D. 손님 주문 → 달구기 ↔ 두드리기(쇠가 실제로 변형) → 담금질 → 건네기 → 하루 끝 기술 하나.
   본편 세이브는 건드리지 않는다. 이 판의 진행은 'hammer-25d'에만 저장. */
import * as THREE from 'three';
import { Rig, loadRig } from './rig.js';
import { Folk } from './folk.js';
import { GEAR } from './gear.js';
import { SUNY, Stage, Particles, buildRoom, buildAnvil, tex, mat, at, LIGHTS, TIME, ADD, BW, BH, clamp, lerp, smooth } from './engine.js';
import { Metal } from './metal.js';
import { Place } from './world.js';
import { town, power } from './town.js';
import { hunt } from './hunt.js';
import { DAYS, MORE, SKILLS, WHO, WANT, BPN, PRAISE } from './story.js';
import * as G from '../js/game.js';
import { GRADES } from '../js/data.js';
import { SFX, unlockAudio, setScene, pushScene, popScene } from '../js/audio.js';
const $ = s => document.querySelector(s), R = (a = 1, b = 0) => b + Math.random() * (a - b), pick = a => a[Math.random() * a.length | 0], A2 = 'assets/2d/', json = u => fetch(u).then(r => r.json());
const S = new Stage($('#c')), names = Object.keys(WHO), META = {};
await Promise.all(names.map(async n => { META[n] = await loadRig(`${A2}${n}2/`); }));
const [bgT, anT, rigD] = await Promise.all([tex(A2 + 'forge_bg.webp', true), tex(A2 + 'props/anvil.webp'), loadRig(A2 + 'rine2/')]); for (const k in GEAR) GEAR[k].t = await tex(`${A2}props/${k}.webp`);

/* ---------- 무대 ---------- */
const FIRE = new THREE.Vector3(1.36, .52, -6.42), RIM = 1.0, AN = { x: .09, z: -5.32 }, HIT = { x: .013, y: .856 };
const ST = { fire: { x: .53, z: -5.85, n: '화덕', p: new THREE.Vector3(1.36, .95, -6.3) }, anvil: { x: -.654, z: -5.2, n: '모루', p: new THREE.Vector3(.02, 1.12, -5.3) }, tub: { x: -.62, z: -5.40, n: '물통', p: new THREE.Vector3(-1.39, 1.22, -5.5) }, cust: { x: -1.02, z: -4.72, n: '손님', p: new THREE.Vector3(-1.72, 1.86, -4.62) } };
const room = buildRoom(bgT); S.scene.add(room);
const anvil = buildAnvil(anT); { const m = (await json(A2 + 'props/meta.json')).anvil; anvil.children.forEach(q => { const u = q.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, clamp((u.getX(i) * m[4] - m[0]) / m[2], .012, .988), clamp((u.getY(i) * m[5] - m[1]) / m[3], .006, .994)); }); } anvil.position.set(AN.x, 0, AN.z); S.scene.add(anvil);
const plane = (w, h, x, y, z, m, ro) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.renderOrder = ro; q.frustumCulled = false; S.scene.add(q); return q; };
const flat = (w, d, x, z, m, ro) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.position.set(x, .007, z); q.renderOrder = ro; S.scene.add(q); return q; };
flat(1.5, .62, AN.x - .22, AN.z + .10, mat('void main(){ vec2 p = u * 2. - 1.; p.x -= .28; float a = smoothstep(1., .15, length(p * vec2(p.x < 0. ? .85 : 1.5, 1.))); gl_FragColor = vec4(.03, .015, .05, a * .62); }', {}, { transparent: true, depthWrite: false }), 0);
const FLAME = `uniform float k, air, front; void main(){ vec2 p = vec2(u.x * 2. - 1., u.y); float sp = 1.7 + air * 1.5; p.x += (fbm(vec2(p.y * 2.4 - t * 1.3, 4. + front * 9.)) - .47) * .34 * p.y; float n = fbm(vec2(p.x * 2.6 + front * 5., p.y * 2.2 - t * sp)) * .75 + fbm(vec2(p.x * 6., p.y * 5. - t * sp * 1.8)) * .35; float body = 1. - abs(p.x) * (1.05 + p.y * .9) - p.y * (1.15 - air * .40) + (n - .55) * (1.25 + air * .45) + air * .06; float f = smoothstep(.12, .75, body) * smoothstep(0., .12, p.y) * smoothstep(1., .82, p.y) * mix(.30 + .7 * front, 1., smoothstep(.05, .50, p.y));
  vec3 c = mix(vec3(.75, .13, .02), vec3(1., .5, .10), smoothstep(.1, .6, f)); c = mix(c, vec3(1., .86, .45), smoothstep(.65, 1., f) * (1. - front * .6)); gl_FragColor = vec4(c * f * mix(.50, .40, front) * k, 1.); }`;
let air = 0; const airU = { value: 0 }; const flame = plane(.80, .92, FIRE.x, FIRE.y + .28, -6.40, mat(FLAME, { k: { value: 1 }, air: airU, front: { value: 0 } }, ADD), 5), lick = plane(.62, .34, FIRE.x + .02, FIRE.y + .13, -5.76, mat(FLAME, { k: { value: 0 }, air: airU, front: { value: 1 } }, ADD), 301);
const shaftM = mat(`uniform vec3 c; void main(){ vec2 p = vec2(u.x, 1. - u.y); float x = p.x - p.y * .52; float b = smoothstep(.0, .06, x) * smoothstep(.40, .30, x); b *= .55 + .45 * smoothstep(.35, .7, ns(vec2(x * 22., 3.))); b *= .75 + .25 * fbm(vec2(x * 9. + t * .03, p.y * 2. - t * .02)); gl_FragColor = vec4(c * b * smoothstep(1., .25, p.y) * smoothstep(0., .1, p.y) * .16, 1.); }`, { c: { value: new THREE.Vector3(.42, .56, .82) } }, ADD); { const a = at(170, 130, 5.7), b = at(810, 890, 5.7); plane(b.x - a.x, a.y - b.y, (a.x + b.x) / 2, (a.y + b.y) / 2, -5.7, shaftM, 40); }
const foreM = mat(`uniform float k; void main(){ vec2 p = vec2(u.x, 1. - u.y); float a = 0., e = .04; a = max(a, smoothstep(e, -e, abs(p.x - .06 - .01 * sin(p.y * 5.)) - .034)); a = max(a, smoothstep(e, -e, 1. - p.y - .05 - .05 * smoothstep(.75, 1., p.x) - .02 * ns(vec2(p.x * 8., 1.)))); a = max(a, smoothstep(.05, -.05, abs(p.x - .985) - .02 - .05 * smoothstep(.55, 1., p.y))); gl_FragColor = vec4(.035, .022, .035, a * .9 * k); }`, { k: { value: 1 } }, { transparent: true, depthWrite: false }); { const a = at(-170, -130, 2.1), b = at(BW + 170, BH + 130, 2.1); plane(b.x - a.x, a.y - b.y, 0, (a.y + b.y) / 2, -2.1, foreM, 400); }
const SHOP = S.scene.children.slice();   // 대장간에 속한 것들
const rine = new Rig(S, rigD), P = new Particles(S); rine.x = -.2; rine.z = -4.85;

// 위에서 내려다본 쇠(실제 3D를 그대로 비춤)
const OV = S.over = { on: false, scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 10) }; OV.cam.position.y = 2; OV.cam.up.set(0, 0, -1); OV.cam.lookAt(0, 0, 0);
const ovB = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat('uniform float k; void main(){ vec2 p = u * 2. - 1.; float a = smoothstep(1., .25, length(p)); gl_FragColor = vec4(.045, .028, .034, a * .86 * k); }', { k: { value: 0 } }, { transparent: true, depthWrite: false })); ovB.position.y = -.5; ovB.frustumCulled = false; OV.scene.add(ovB);

/* ---------- 이펙트 ---------- */
let stop = 0, flash = 0, fireK = 1, dimTo = 0;
const sparks = (x, y, z, n, pow = 1) => { for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (R(1, -1) ** 3 * .6 + R(1, -1)) * 1.25, v = R(2.2, .4) * pow; P.add({ x: x + R(.04, -.04), y, z: z + .06, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz: R(1.0, -.25) * pow, g: 3.2, dr: 1.3, s: R(.019, .008), st: .034, life: R(.95, .3), c: [1.25, .78, .34] }); } };
/* 망치가 닿는 순간: 모루 위로 낮게 뻗는 불줄기 + 떠오르는 잔불 + 떨어지는 쇠 비늘 + 받침 먼지. 화면이 멈춰도 보이도록 조금 진행된 자리에서 태어난다 */
const FIREP = new THREE.Vector3(FIRE.x - .16, .66, -5.8), HITP = new THREE.Vector3(HIT.x, HIT.y + .03, -5.25), burstU = { k: { value: 0 }, s: { value: 0 }, sz: { value: 1 } }; let burstT = 9, bump = 0, bumpV = 0;
const burst = plane(.86, .56, HIT.x, HIT.y + .112, -5.10, mat(`uniform float k, s, sz; void main(){ vec2 p = (u * 2. - 1.) + vec2(0., .25); float r = length(p) + .0001; vec2 d = p / r; float n = ns(d * 4.2 + s) * .6 + ns(d * 10. + s * 1.7) * .4, l = mix(.16, 1.05, pow(n, 2.4)) * (.55 + .5 * k) * sz; float ray = smoothstep(l, l * .12, r) * smoothstep(-.30, .02, d.y), core = exp(-r * r * mix(46., 24., k));
  vec3 c = mix(vec3(.95, .34, .07), vec3(1., .74, .38), smoothstep(.55, .0, r)); gl_FragColor = vec4((c * ray * .46 + vec3(1., .66, .34) * core * .30 * smoothstep(-.10, .03, p.y)) * (1. - k) * (1. - k), 1.); }`, burstU, ADD), 301); burst.visible = false;
const strikeFx = (q, fever) => {
  const pw = .55 + q * .6, add = (o, a) => P.add({ ...o, x: o.x + (o.vx || 0) * a, y: o.y + (o.vy || 0) * a, z: o.z + (o.vz || 0) * a }), an = { fy: HIT.y - .006, x0: AN.x - .25, x1: AN.x + .24 };
  for (let i = 0, n = (12 + q * (fever ? 74 : 50)) | 0; i < n; i++) { const e = i % 5 ? R(.80, .04) : R(1.5, .7), sd = Math.random() < .56 ? 1 : -1, v = R(3.3, .9) * pw; add({ x: HIT.x + sd * R(.05), y: HIT.y + .012, z: -5.22, vx: Math.cos(e) * v * sd, vy: Math.sin(e) * v * .85, vz: R(1.3, -.2) * pw, g: 4.6, dr: 1.5, s: R(.017, .006), st: .036, life: R(.85, .28), c: [1.25, .76, .32], ...an }, R(.045, .012)); }
  for (let i = 0; i < 4 + q * 9; i++) add({ x: HIT.x + R(.08, -.08), y: HIT.y + .03, z: -5.2, vx: R(.35, -.35), vy: R(1.0, .3) * pw, vz: R(.4, 0), g: .35, dr: 1.4, fl: .5, s: R(.013, .006), st: .012, life: R(2.4, 1.1), c: [1.15, .52, .16], tw: R(15, 6) }, .03);
  for (let i = 0; i < 3 + q * 8; i++) add({ x: HIT.x + R(.06, -.06), y: HIT.y + .02, z: -5.18, vx: R(1.1, -1.1), vy: R(1.1, .3), vz: R(.6, 0), g: 4.2, dr: .6, s: R(.012, .006), st: .006, life: R(1.3, .7), nc: true, c: [.34, .13, .07], a: .9, ...an }, .03);
  if (q > .5) for (let i = 0; i < 6; i++) P.add({ kind: 1, x: AN.x + (i % 2 ? 1 : -1) * R(.34, .16), y: R(.10, .02), z: -5.0, vx: (i % 2 ? 1 : -1) * R(.35, .1), vy: R(.14, .03), dr: 2.2, s: R(.14, .07), gr: .22, vr: R(.6, -.6), r: R(6), life: R(1.3, .7), a: R(.13, .06), c: [.46, .36, .31] });
  burstU.s.value = R(90); burstU.sz.value = .55 + q * .5; burstT = 0; bumpV = q * 3.2; S.jolt(.10 + q * .34);
};const steam = (x, y, z, n, pow = 1) => { for (let i = 0; i < n; i++) P.add({ kind: 1, x: x + R(.2, -.2), y: y + R(.03, -.02), z: z + R(.1, -.1), vx: R(.17, -.17) * pow, vy: R(.8, .2) * pow, dr: 1.1, s: R(.27, .11), gr: R(.4, .2), vr: R(.6, -.6), r: R(6), life: R(3.4, 1.5), a: R(.40, .15), c: [.80, .82, .88] }); };
let emT = 0;
function ambient(dt) {
  emT += dt; while (emT > .11) { emT -= .11;
    P.add({ x: FIRE.x + R(.24, -.24), y: FIRE.y + R(.08, -.08), z: -6.2, vx: R(.06, -.13), vy: R(.5, .2), vz: R(.35, 0), fl: .35, dr: .3, s: R(.016, .007), st: .01, life: R(3.6, 1.4), c: [1.1, .52, .16], tw: R(16, 6), a: .85 });
    if (Math.random() < .55) P.add({ x: R(1.6, -2.3), y: R(2.2, .3), z: R(-3.4, -5.8), vx: R(.025, -.025), vy: R(.02, -.02), fl: .03, s: R(.011, .005), life: R(6, 3), nc: true, c: [.52, .60, .74], a: .34, tw: 1.3 }); }
}
const pop = (txt, cls, v) => { const s = S.toScreen(v), d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = txt; d.style.left = s.x + 'px'; d.style.top = s.y + 'px'; $('#hud').append(d); setTimeout(() => d.remove(), 1100); };

/* ---------- 진행 상태 ---------- */
const KEY = 'hammer-25d', fresh = () => ({ day: 0, gold: 0, stars: 0, max: 0, sk: [], best: null, eve: 0, own: { bp: 'dagger', q: .5, t: 0, n: '낡은 단검' }, fang: 0, wolf: 0, hide: 0, tooth: 0, herb: 0, whet: 0, hunt: 0 });
let V = fresh(); const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && { ...fresh(), ...v }; } catch { return null; } }, save = () => { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch {} };
const has = k => V.sk.includes(k);
let mode = 'title', job = null, cust = null, queue = [], near = null, moveTo = null, want = null, run = 0;
// job = { o, m:Metal, heat, burn, crack, hits:[], done, q }
const say = (t, k = '') => { if (t || k) $('#say').innerHTML = (t ? `<b>${t}</b>` : '') + (k ? `<span>${k}</span>` : ''); $('#say').classList.toggle('on', !!(t || k)); };
const talk = (who, line) => { const e = $('#talk'); if (line) e.innerHTML = `<b>${who}</b>${line}`; e.classList.toggle('on', !!line); };
const stars = n => '<i class="s">' + '★'.repeat(n) + '</i><i class="s0">' + '★'.repeat(5 - n) + '</i>';
function hud() {
  $('#top').innerHTML = `<b>${V.day + 1}일째</b><span>${G.fmt(V.gold)} 골드</span><span>별 ${V.stars}</span>`; const o = job?.o;
  $('#order').innerHTML = o ? `<h3>${BPN[o.bp]}</h3><p>${job.own ? '내 무기' : `${WHO[o.who].name} · ${WANT[o.want].t}`}</p>` : ''; $('#order').classList.toggle('on', !!o && !job.done);
}
const dayTitle = (a, b) => { const e = $('#day'); e.innerHTML = `${a}<small>${b}</small>`; e.classList.add('on'); e.classList.toggle('hi', place === 'wood' || place === 'den'); clearTimeout(dayTitle.t); dayTitle.t = setTimeout(() => e.classList.remove('on'), 2300); };
const guide = () => say('');

/* ---------- 조작 ---------- */
let down = false, press = null; const K = new Set(), onP = () => { unlockAudio(); down = true; press && press(); }, offP = () => { down = false; };
const mouse = { x: 0, y: 0 }; addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('pointerdown', e => { if (e.target.closest('button')) return; mouse.x = e.clientX; mouse.y = e.clientY; if (mode === 'free') { unlockAudio(); clickMove(e.clientX, e.clientY); } else onP(); });
addEventListener('pointerup', offP); addEventListener('blur', () => { offP(); K.clear(); });
addEventListener('keydown', e => { const c = e.code; if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; K.add(c);
  if (c === 'Space' && mode !== 'free') onP(); });
addEventListener('keyup', e => { K.delete(e.code); if (e.code === 'Space' || e.code === 'KeyE') offP(); });
const open = k => k === 'cust' ? !!cust?.ready && (!job || job.done) : !!job && !job.done && k === nextStop();
function clickMove(x, y) {
  let b = null, bd = innerHeight * .15; for (const k in ST) { if (!open(k)) continue; const s = S.toScreen(ST[k].p), d = Math.hypot(s.x - x, (s.y + innerHeight * .05 - y) * .7); if (d < bd) { bd = d; b = k; } }
  if (b) { want = b; moveTo = { x: ST[b].x, z: ST[b].z }; }
}
const ticks = new Set(), loop = f => new Promise((res, rej) => { let e = 0; const id = run, g = dt => { e += dt; if (id !== run) { ticks.delete(g); return; } if (f(dt, e)) { ticks.delete(g); res(); } }; ticks.add(g); }), wait = s => loop((d, e) => e >= s), anim = (k, o) => new Promise(r => rine.play(k, { loop: false, ...o, done: r }));
/** 다음 할 일: 걷기는 라인이 알아서, 손님이 누르는 건 망치질뿐. 다른 곳을 누르면 그쪽으로 간다 */
function nextStop() { if (!job || job.done) return cust?.ready ? 'cust' : null; return !job.hot ? 'fire' : job.shaped ? 'tub' : 'anvil'; }
/** 정해진 자리로 스스로 걷기 */
async function walk(a, x, z, v = 1.35) { const s0 = a.x, z0 = a.z, D = Math.hypot(x - s0, z - z0) / v; if (D < .03) return; a.flip = x < s0; a.base(a === rine && carrying() ? carryK() : 'walk'); a.speed = 1; await loop((dt, e) => { const k = Math.min(1, e / D); a.x = lerp(s0, x, k); a.z = lerp(z0, z, k); return k >= 1; }); }
const carrying = () => !!job, carryK = () => job.done ? 'bring' : 'carry';
function rest() { if (carrying()) { rine.base(carryK()); rine.speed = 0; } else rine.base('idle'); }
function freeMove(dt) {
  let vx = 0, vz = 0; if (!moveTo) { const k = nextStop(); if (k && open(k)) { want = k; moveTo = { x: ST[k].x, z: ST[k].z }; } }
  const sp = (has('feet') ? 2.6 : 2.0); if (moveTo && !vx && !vz) { const dx = moveTo.x - rine.x, dz = moveTo.z - rine.z, d = Math.hypot(dx, dz); if (d < sp * dt * 1.2) { moveTo = null; if (want) { near = want; want = null; return act(); } } else { vx = dx / d; vz = dz / d; } }
  const l = Math.hypot(vx, vz); if (l > .01) { vx /= l; vz /= l; if (Math.abs(vx) > .1) rine.flip = vx < 0; rine.base(carrying() ? carryK() : 'walk'); rine.speed = sp / 1.4; rine.x += vx * sp * dt; rine.z += vz * sp * .85 * dt; } else rest();
  // 막힌 곳: 모루, 벽
  const ox = (rine.x - AN.x) / .46, oz = (rine.z - AN.z) / .34, o = Math.hypot(ox, oz); if (o < 1 && o > .001) { rine.x = AN.x + ox / o * .46; rine.z = AN.z + oz / o * .34 + (Math.abs(ox) < .3 ? dt : 0); } rine.x = clamp(rine.x, rine.z < -5.1 ? -.85 : -1.35, 2); rine.z = clamp(rine.z, -5.9, -4.2);

}
async function act() { const k = near; if (mode !== 'free' || !k || !open(k)) return; mode = 'busy'; moveTo = null; SFX.click(); await ({ fire: heatStep, anvil: hammerStep, tub: quenchStep, cust: job?.done ? handOver : takeOrder })[k](); if (mode === 'busy') { mode = 'free'; guide(); } }
const view = () => { S.shot([rine.x * .42, 1.52, -.75], [rine.x * .62, 1.08, -5.3], 33, 1.9); };

/* ---------- 계기: 얇은 호(온도·힘) + 아래쪽 쇠 도면 ---------- */
const gc = $('#g'), gx = gc.getContext('2d'); let ring = null, plan = 0;
const HC = ['#33201f', '#6b1409', '#b32a0a', '#ec5a12', '#ff9a2e', '#ffd27a', '#fff0c8'], hcol = h => { const x = clamp(h, 0, .999) * 6, i = x | 0, f = x - i, a = HC[i], b = HC[i + 1], g = k => Math.round(lerp(parseInt(a.substr(k, 2), 16), parseInt(b.substr(k, 2), 16), f)); return `rgb(${g(1)},${g(3)},${g(5)})`; };
function drawGauge() {
  const d = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; if (gc.width !== (W * d | 0) || gc.height !== (H * d | 0)) { gc.width = W * d; gc.height = H * d; } gx.setTransform(d, 0, 0, d, 0, 0); gx.clearRect(0, 0, W, H);
  if (ring) {
    const s = S.toScreen(ring.p), k = H / 900, r = (ring.r || 104) * k, a0 = Math.PI * (ring.a0 ?? .82), a1 = Math.PI * (ring.a1 ?? 1.68), A = v => a0 + (a1 - a0) * v; gx.lineCap = 'butt'; gx.lineWidth = 12 * k; gx.strokeStyle = 'rgba(14,10,14,.70)'; gx.beginPath(); gx.arc(s.x, s.y, r, a0 - .02, a1 + .02); gx.stroke();
    if (ring.heat) { const e = clamp(ring.v / ring.heat); gx.lineWidth = 6 * k; for (let i = 0; i < 60 * e; i++) { gx.strokeStyle = hcol(i / 60 * ring.heat); gx.beginPath(); gx.arc(s.x, s.y, r, A(i / 60), A(Math.min(e, (i + 1.2) / 60))); gx.stroke(); } }
    else {
      const ok = ring.v >= ring.lo && ring.v <= ring.hi; gx.lineWidth = 6 * k; gx.strokeStyle = 'rgba(236,190,104,.80)'; gx.beginPath(); gx.arc(s.x, s.y, r, A(ring.lo), A(ring.hi)); gx.stroke();
      if (ring.v > 0) { gx.lineWidth = (6 + 4 * (ring.hot || 0)) * k; ring.hot = (ring.hot || 0) * .90; gx.strokeStyle = ok ? '#ffe2a0' : '#b98a4e'; gx.beginPath(); gx.arc(s.x, s.y, r, a0, A(ring.v)); gx.stroke(); }
      gx.lineWidth = (ok ? 2.6 : 1.6) * k; gx.strokeStyle = 'rgba(240,212,158,.95)'; gx.beginPath(); gx.arc(s.x, s.y, r + 10 * k, A(ring.lo), A(ring.hi)); gx.stroke();
    }
  }
  plan = lerp(plan, mode === 'anvil' ? 1 : 0, .14); OV.on = plan > .02 && !!job; if (!OV.on) return; const m = job.m, w = PW(), x0 = (W - w) / 2, y0 = H - 138 * H / 900 + bump * 120 * H / 900, sc = w / (m.d.L1 * 1.10); gx.globalAlpha = plan; { const c = OV.cam, e = (1 - plan) * .35; c.left = -x0 / sc; c.right = (W - x0) / sc; c.top = (y0 + e * 300) / sc; c.bottom = -(H - y0 - e * 300) / sc; c.updateProjectionMatrix(); ovB.scale.set(w * 1.5 / sc, 1, 330 * H / 900 / sc); ovB.position.x = w / 2 / sc; ovB.material.uniforms.k.value = plan; m.top.visible = plan > .5; if (m.top.parent !== OV.scene) { OV.scene.children.filter(q => q !== ovB).forEach(q => OV.scene.remove(q)); OV.scene.add(m.top); } }
  // 목표 윤곽
  const N = m.w.length - 1, G2 = m.d.L1 * sc; gx.lineWidth = 1.4; gx.strokeStyle = 'rgba(236,206,150,.75)'; gx.setLineDash([4, 6]); gx.beginPath(); for (let i = 0; i <= N; i++) gx.lineTo(x0 + i / N * G2, y0 - m.goal(i / N) * sc); for (let i = N; i >= 0; i--) gx.lineTo(x0 + i / N * G2, y0 + m.goal(i / N) * sc); gx.closePath(); gx.stroke(); gx.setLineDash([]);
  gx.globalAlpha = 1;
}
const PW = () => Math.min(innerWidth * .40, 620); let seg = 0;

/* ---------- 손님 ---------- */
const actors = {}; const actorOf = n => actors[n] ||= new Folk(S, META[n], n);
async function nextCust() {
  const o = queue.shift(); if (!o) return dayEnd(); const a = actorOf(o.who); a.g.visible = a.s.visible = a.b.visible = true; a.x = -3.3; a.z = -4.62; a.reset(); cust = { o, a, ready: false }; guide(); SFX.bell();
  await walk(a, -1.72, -4.62, 1.05); a.flip = false; a.play('idle'); cust.ready = true; guide();
}
async function takeOrder() {
  const { o, a } = cust; S.shot([-1.0, 1.52, -2.0], [-1.22, 1.27, -4.7], 31, 2.2); await walk(rine, ST.cust.x, ST.cust.z); rine.flip = true; rest(); talk(WHO[o.who].name, o.line); say('', ''); press = () => { ok = true; }; let ok = false; await loop((d, e) => ok && e > .4); ok = false;
  talk(WHO[o.who].name, `${WANT[o.want].l} <em>${BPN[o.bp]}</em>`); await loop((d, e) => ok && e > .3); press = null; talk(); job = { o, m: new Metal(o.bp), heat: 0, hits: [], done: false }; S.scene.add(job.m.mesh); SFX.coin(); hud();
}
async function handOver() {
  const { o, a } = cust, n = job.st, pay = Math.round(job.it.base * (.55 + .2 * n) * (has('gold') ? 1.25 : 1)), gear = GEAR[o.bp]; let skip = false; press = null; const beat = s => loop((d, e) => skip || e >= s);
  S.shot([-1.0, 1.52, -2.0], [-1.22, 1.27, -4.7], 31, 2.2); say(''); $('#order').classList.remove('on'); await walk(rine, ST.cust.x, ST.cust.z); rine.flip = true; press = () => { skip = true; };
  // 두 손으로 내밀고, 손님이 받아 든다
  rine.play('offer', { loop: false }); await beat(.30); a.hold = 'reach'; await beat(.62); a.setGear(gear); rine.setGear(null); SFX.clank(.35); rine.play('idle'); S.scene.remove(job.m.mesh); job = null;
  // 세워서 날을 보고, 눕혀서 결을 본다
  const up = Math.max(0, gear.len - .9); S.shot([-1.16, 1.62, -2.15], [-1.46, 1.44 + up * .30, -4.7], 31 + up * 7, 1.7); await beat(.22); a.hold = 'look'; await beat(.55); a.glint(); await beat(.75); a.hold = 'turn'; a.nod(1, .05); await beat(.25); a.turnOver(1, .9); await beat(.85); a.glint(); await beat(.60);
  if (n >= 4) { a.hold = 'up'; a.shut = true; a.nod(2); rine.play('glad', { loop: false }); SFX.fanfare(); await beat(.30); if (n === 5) for (let i = 0; i < 16; i++) { const p = a.gearAt(Math.random() * .7); P.add({ x: p.x, y: p.y, z: a.z + .05, vx: R(.12, -.12), vy: R(.20, .02), g: 0, dr: 1, s: R(.012, .005), life: R(1.5, .7), c: [1, .82, .45], tw: 9, nc: 1, a: .8 }); } await beat(.45); }
  else if (n === 3) { a.hold = 'look'; a.nod(1); SFX.good(); await beat(.45); }
  else { a.hold = 'low'; a.nod(1, .16); rine.play('sorry', { loop: false }); SFX.miss(); await beat(.70); }
  a.shut = false; S.shot([-1.34, 1.52, -1.95], [-1.62, 1.30, -4.7], 32, 2.0); SFX.coin(); V.gold += pay; V.stars += n; V.max += 5; hud();
  talk(WHO[o.who].name, `<strong>${stars(n)}</strong>${PRAISE[o.who][n - 1]}<small>+${G.fmt(pay)} 골드</small>`); let ok = false; press = () => { ok = true; }; await loop((d, e) => ok && e > .5); press = null; talk(); a.hold = 'rest'; rine.play('idle'); cust = null; (async () => { await wait(.25); await walk(a, -3.4, -4.62, 1.15); a.g.visible = a.s.visible = a.b.visible = false; if (mode !== 'title') nextCust(); })();
}
/* ---------- 달구기 ---------- */
async function heatStep() {
  S.shot([.74, 1.32, -2.55], [.92, .97, -6.0], 30); if (rine.x < .2 && rine.z < -5.0) await walk(rine, -.3, -4.75); await walk(rine, ST.fire.x, ST.fire.z); rine.flip = false; rine.play('heat'); rine.pump = 0; job.at = 'tip'; mode = 'fire'; SFX.fire(); S.focus(FIREP, .3, 2);
  const lo = .80, top = .91; say('달구기', '쇠가 환해질 때까지 누르고 있기');
  ring = { heat: top, p: FIRE.clone().add(new THREE.Vector3(.10, .12, 0)), r: 165, a0: 1.42, a1: 2.08, v: job.heat }; let vel = 0, ph = -1; const BEAT = .62; down = false; const tipP = () => ({ x: mp.x, y: mp.y });
  /* 사슬을 한 번 당길 때마다: 바람 → 불길이 솟고 → 숯불이 튄다 */
  const puff = () => { const q = .55 + job.heat * .45; air = Math.min(1.25, air + .85); SFX.bellows({ q, heat: job.heat }); S.jolt(.05 + .05 * q); S.kick = .006; for (let i = 0; i < 16 + q * 18; i++) { const e = R(1, -1); P.add({ x: FIRE.x + e * .24, y: FIRE.y + R(.06, 0), z: R(-5.9, -6.3), vx: e * R(.5, .1) + R(.2, -.2), vy: R(1.9, .7) * (.7 + q * .4), vz: R(.9, 0), fl: .9, dr: 1.0, g: -.05, s: R(.015, .006), st: .022, life: R(1.7, .6), c: [1.2, .64, .22], tw: R(16, 8) }); } if (q > .8) for (let i = 0; i < 3; i++) P.add({ kind: 1, x: FIRE.x + R(.2, -.2), y: 1.02, z: -6.0, vx: R(.1, -.1), vy: R(.5, .25), dr: .8, s: R(.13, .07), gr: .16, vr: R(.5, -.5), r: R(6), life: R(1.8, 1), a: R(.10, .05), c: [.40, .30, .27] }); };
  await loop((dt, e) => {
    if (down) { vel = Math.min(has('coal') ? .46 : .34, vel + dt * .6); if (ph < 0) { ph = 0; puff(); } } else vel *= Math.exp(-dt * 9);
    if (ph >= 0) { const p0 = Math.floor(ph); ph += dt / BEAT; if (Math.floor(ph) > p0) down ? puff() : ph = -1; }
    const y = ph < 0 ? 0 : ph % 1; rine.pump = y; const h0 = job.heat; job.heat = Math.min(top, job.heat + vel * dt); ring.v = job.heat; if (h0 < lo && job.heat >= lo) SFX.ready();
    S.focus(FIREP, .34 + .52 * clamp(job.heat) + air * .10, 3); if (job.heat > .55 && Math.random() < dt * 26 * (job.heat - .45)) { const k = R(1), a = tipP(); P.add({ x: a.x + (k - .5) * job.m.L * .9, y: a.y + R(.03, -.02), z: -5.7, vx: R(.12, -.12), vy: R(.5, .15), fl: .4, dr: 1, s: R(.010, .005), life: R(.9, .4), c: [1.2, .7, .26], tw: 14 }); }
    return job.heat >= top || (!down && job.heat >= lo); });
  ring = null; rine.pump = null; job.hot = true; say(''); pop('알맞다', 'p', FIRE.clone().setY(1.25)); SFX.perfect();
  /* 꺼내는 순간: 불씨가 쇠를 따라 나온다 */
  SFX.whoosh(); air = .9; for (let i = 0; i < 34; i++) P.add({ x: mp.x + R(.5, -.5) * job.m.L, y: mp.y + R(.04, -.03), z: -5.7, vx: R(.3, -1.1), vy: R(1.2, .3), vz: R(.6, 0), g: 1.4, dr: 1.1, fl: .4, s: R(.014, .006), st: .026, life: R(1.3, .5), c: [1.25, .72, .28], tw: 10 }); S.focus(FIREP, 1, 14); await wait(.22); S.focus(null, 0, 3); job.at = 'carry'; view(); mode = 'busy'; await wait(.12);
}

/* ---------- 두드리기 ---------- */
/** 누르면 망치가 올라가고, 금빛에서 놓으면 완벽. 계속 누르고 있어도 힘이 오르내릴 뿐 지나쳐서 망치는 일은 없다 */
async function hammerStep() {
  S.shot([-.02, 1.66, -2.42], [-.19, 1.02, -5.25], 33); if (rine.x > .1) await walk(rine, .1, -4.7); await walk(rine, ST.anvil.x, ST.anvil.z); rine.flip = false; const m = job.m; job.at = 'anvil'; SFX.clank(.4); mode = 'anvil'; seg = m.next; let combo = 0; const lo = has('eye') ? .62 : .74; rine.play('swing', { loop: false, speed: 0 }); down = false;
  while (m.next >= 0) {
    seg = m.next; say(combo >= 4 ? '신들린 망치' : '두드리기', '누르고 있다가 금빛에서 놓기'); let ch = 0, up = 1, go = false; ring = { p: new THREE.Vector3(HIT.x - .03, 1.06, -5.2), r: 150, a0: 1.18, a1: 1.82, v: 0, lo, hi: 1 };
    await loop((dt, e) => {
      if (!down) { if (ch > .08) go = true; else ch = 0; } else { const c0 = ch; ch += up * dt / .9; if (ch >= 1) { ch = 1; up = -1; } else if (up < 0 && ch < .5) up = 1; if (c0 < lo && ch >= lo) { SFX.ready(); ring.hot = 1; } }
      S.focus(HITP, ch * .30, 5); ring.v = ch; const tf = 7.6 * Math.sin(Math.min(1, ch / .85) * Math.PI / 2); rine.f += (tf - rine.f) * Math.min(1, dt * 16); rine.speed = 0; return go; });
    ring = null; S.focus(HITP, .62, 13); const ok = ch >= lo, tap = ch < .35, fever = combo >= 4; rine.trP = clamp(ch * 1.2, .15, 1); SFX.whoosh(); rine.speed = 1; await anim('swing', { from: Math.max(6, rine.f), to: 11, speed: 1.7 });
    m.strike(seg, (ok ? .66 : .24 + .36 * ch) * (has('heavy') ? 1.35 : 1), .46); job.hits.push(ok ? 1 : tap ? .45 : .75); combo = ok ? combo + 1 : 0; job.run = Math.max(job.run || 0, combo); if (!fever) job.heat = Math.max(.62, job.heat - .026);
    pop(ok ? (combo > 1 ? `완벽 ${combo}` : '완벽') : tap ? '톡' : '좋다', ok ? 'p' : 'o', new THREE.Vector3(.30, 1.20, -5.2));
    const q = ok ? 1 : .35 + ch * .4; stop = ok ? .10 : .03; flash = q * (fever ? 1.1 : .95); S.sh = .6 + 2.4 * q; S.kick = .010 + .018 * q; strikeFx(ok ? q : q * ch, fever); rine.mood = ok && combo >= 3 ? 'joy' : null; S.focus(HITP, .45 + .55 * q, 34); SFX.strike({ q, kind: ok ? 'ok' : 'weak', prog: m.p[seg], step: Math.max(0, combo - 1) }); loop((d, e) => e > .16).then(() => S.focus(null, 0, 4)); if (combo === 4) { SFX.combo?.(5); if (cust) talk(WHO[cust.o.who].name, '…소리부터 다르군.'), setTimeout(() => talk(), 2200); }
    if (m.next < 0) { say('모양이 잡혔다'); await anim('swing', { from: 11, to: 18, speed: 1.35 }); SFX.good(); await wait(.35); break; }
    rine.play('swing', { loop: false, from: 11, to: 18, speed: 1.35 }); await loop((dt, e) => e > .26 && (down || rine.f >= 17.5) || e > .5); rine.play('swing', { loop: false, from: Math.min(rine.f, 18), to: 21 }); rine.f = down ? 1.5 : 0;
  }
  job.shaped = true; say(''); ring = null; rine.mood = null; S.focus(null, 0, 4); mode = 'busy'; job.at = 'carry'; view(); await wait(.1);
}

/* ---------- 담금질 ---------- */
async function quenchStep() {
  S.shot([-.92, 1.42, -2.75], [-1.0, 1.02, -5.4], 32); const m = job.m; if (rine.x > .1) await walk(rine, -.1, -4.75); const tx = .69; await walk(rine, -1.39 + tx, -5.40); rine.flip = true; rine.play('quench', { loop: false, from: 0, to: 2 }); job.at = 'tip'; mode = 'quench'; const lo = has('oil') ? .50 : .58, hi = has('oil') ? .92 : .86, T = has('apron') ? 2.5 : 1.8, h0 = job.heat; say('담금질', '누르고 있다가 금빛에서 놓기'); down = false;
  ring = { p: new THREE.Vector3(-1.39, 1.25, -5.4), v: 0, lo, hi }; let v = 0, st = 0, dip = false; const puffs = (dt, k) => { st += dt; if (st > .07) { st = 0; steam(-1.39, 1, -5.4, 1, .8 * k); } };
  /* 누르면 날이 물에 들어가고, 물이 가라앉는 때에 놓는다. 너무 일찍 떼면 그대로 기다린다 */
  await loop(dt => {
    if (down && !dip) { dip = true; SFX.whoosh(); rine.play('quench', { loop: false, from: 2, to: 6.4, speed: 1.3, done: () => { SFX.hiss(); S.sh = 3; S.kick = .02; steam(-1.39, 1.0, -5.4, 34); for (let i = 0; i < 26; i++) P.add({ x: -1.39 + R(.13, -.13), y: 1, z: -5.38, vx: R(.6, -.6), vy: R(1.3, .4), vz: R(.3, 0), g: 3.6, s: R(.02, .009), st: .012, life: .8, nc: true, c: [.42, .52, .66], a: .6 }); rine.play('quench', { loop: false, from: 6.4, to: 11, speed: .35 }); } }); }
    if (down) { const v0 = v; v = Math.min(1, v + dt / T); if (v0 < lo && v >= lo) { SFX.ready(); ring.hot = 1; } } if (v > .16) puffs(dt, 1 - v * .7); job.heat = lerp(h0, .22, v); ring.v = v; return v >= 1 || (!down && v >= .35); });
  ring = null; const ok = v >= lo && v <= hi, qs = ok ? 1 : .75; pop(ok ? '완벽' : '좋다', ok ? 'p' : 'o', new THREE.Vector3(-1.3, 1.62, -5.4)); say(''); ok ? SFX.perfect() : SFX.good(); rine.play('quench', { loop: false, from: Math.max(6.4, rine.f), speed: 1.2 }); await loop((dt, e) => { job.heat = Math.max(0, job.heat - dt * 1.1); puffs(dt, .4 * Math.max(.2, 1 - e)); return e > .8; }); mode = 'busy';
  /* 모양은 완벽이 얼마나 끊기지 않았는지, 손맛은 한 타 한 타의 평균 */
  const n = job.hits.length, hs = job.hits.reduce((a, b) => a + b) / n, sh = .72 + .28 * (job.run || 0) / n, W = { shape: .4, quench: .25, hand: .35 }; W[job.o.want] += .25; await reveal(clamp((sh * W.shape + qs * W.quench + hs * W.hand) / 1.25, .05, 1), [['모양', sh], ['담금질', qs], ['손맛', hs]]);
}
async function reveal(q, parts) {
  const pr = G.gradeProbs(q); let r = Math.random(), g = 0; for (; g < pr.length - 1; g++) { if (r < pr[g]) break; r -= pr[g]; } const sel = { bp: job.o.bp, metal: 'iron', gem: 'none' }; job.it = G.makeItem(sel, g, q); job.done = true; job.at = 'hide'; job.st = q >= .91 ? 5 : q >= .80 ? 4 : q >= .55 ? 3 : q >= .35 ? 2 : 1; if (!V.best || q > V.best.q) V.best = { q, n: job.it.name };
  hud(); S.shot([-.55, 1.45, -2.6], [-.05, 1.12, -5.1], 32); await walk(rine, -.45, -4.8); rine.flip = false; rine.setGear(GEAR[job.o.bp]); rine.play('cheer', { loop: false }); setTimeout(() => rine.glint(), 520); await wait(.42); SFX.reveal(g); flash = .4; sparks(rine.x + .15, 1.4, -4.8, 36, .9); await wait(.7); const gr = GRADES[g], w = v => v >= .9 ? '훌륭함' : v >= .72 ? '좋음' : v >= .5 ? '무난' : '아쉬움';
  await card(`<img src="${A2}props/${job.o.bp}.webp" alt=""><div>${job.own ? '<small>내 무기</small>' : `<small style="color:${gr.color}">${gr.name} 등급</small>`}<h2>${job.own ? `송곳니 ${BPN[job.o.bp]}` : job.it.name}</h2><dl>${parts.map(p => `<dt>${p[0]}</dt><dd>${w(p[1])}</dd>`).join('')}${job.own ? `<dt>힘</dt><dd>${Math.round(power(V) * 100)} → ${Math.round(power({ ...V, own: { q, t: V.own.t + 1 } }) * 100)}</dd>` : `<dt>감정가</dt><dd>${G.fmt(job.it.base)} 골드</dd>`}</dl><button>${job.own ? '허리에 차기' : '손님에게 가져가기'}</button></div>`); if (job.own) { V.own = { bp: job.o.bp, q: Math.round(q * 100) / 100, t: V.own.t + 1, n: `송곳니 ${BPN[job.o.bp]}` }; V.fang--; return fade(() => town(X, 'forge')); } job.at = 'hide'; view();
}
const card = html => new Promise(r => { const c = $('#card'); c.innerHTML = html; c.classList.add('on'); dimTo = 1; say(''); c.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { SFX.click(); c.classList.remove('on'); dimTo = 0; r(i); }; }); });

/* ---------- 하루 ---------- */
let dayMax = 0;
const newRun = () => { ++run; ticks.clear(); stop = 0; if (job) S.scene.remove(job.m.mesh); job = cust = null; press = null; spk = null; ring = null; rine.mood = null; rine.setGear(null); talk(); say(''); S.focus(null, 0, 9); $('#order').classList.remove('on'); $('#spots').classList.remove('on'); $('#card').classList.remove('on'); dimTo = 0; };
async function startDay() { newRun(); enter('shop'); setScene('shop'); const id = run; mode = 'free'; for (const k in actors) { const a = actors[k]; a.g.visible = a.s.visible = a.b.visible = false; } queue = V.day < DAYS.length ? DAYS[V.day].slice() : [0, 1, 2].map(i => { const w = names[(V.day * 3 + i) % names.length]; return { who: w, bp: pick(Object.keys(BPN)), want: pick(Object.keys(WANT)), line: pick(MORE[w]) }; }); dayMax = queue.length; rine.x = -.75; rine.z = -4.75; rine.play('idle'); $('#order').classList.remove('on'); hud(); view(); S.pos.copy(S.to.pos); S.aim.copy(S.to.aim); save(); await wait(.7); if (id === run) nextCust(); }
async function dayEnd() {
  while (mode !== 'free') await wait(.1); mode = 'busy'; say(''); S.shot([-.25, 1.46, -2.1], [-.12, 1.16, -5.1], 33, 1.4); await wait(.9); if (V.day === DAYS.length - 1) { SFX.fanfare(); const best = V.best; await card(`<div class="wide"><small>닷새가 지났다</small><h2>화덕은 다시 뜨겁다</h2><dl><dt>받은 별</dt><dd>${V.stars} / ${V.max}</dd><dt>번 돈</dt><dd>${G.fmt(V.gold)} 골드</dd><dt>가장 잘 만든 것</dt><dd>${best?.n || '-'}</dd></dl><p>소문은 이제 산 너머까지 간다</p><button>계속하기</button></div>`); }
  const pool = SKILLS.filter(s => !has(s.k)).sort(() => Math.random() - .5).slice(0, 3); if (pool.length) { const i = await card(`<div class="wide"><small>${V.day + 1}일째가 저문다</small><h2>오늘 손에 익은 것</h2><div class="sk">${pool.map(s => `<button><b>${s.n}</b><span>${s.d}</span></button>`).join('')}</div></div>`); V.sk.push(pool[i].k); } V.eve = 1; save(); fade(() => town(X, 'forge'));
}
const old = load(); if (old && (old.day > 0 || old.eve)) { $('#cont').hidden = false; $('#cont').textContent = `${old.day + 1}일째부터 이어하기`; }
const begin = (v, shop) => { V = v; unlockAudio(); setScene('shop'); SFX.click(); document.body.classList.add('play'); shop ? startDay() : fade(() => town(X)); };
$('#start').onclick = () => begin(fresh()); $('#cont').onclick = () => begin(old);

/* ---------- 바깥 ---------- */
const O2 = A2 + 'out/', [tT, wT, dT, fernT, fontT, postT] = await Promise.all([tex(O2 + 'town.webp', true), tex(O2 + 'wood.webp', true), tex(O2 + 'den.webp', true), tex(O2 + 'fern.webp'), tex(O2 + 'font.webp'), tex(O2 + 'post.webp')]);
const places = {
  town: new Place(S, { map: tT, hz: .60, base: [[0, .845], [.09, .84], [.14, .80], [.21, .757], [.26, .742], [.33, .716], [.42, .70], [.56, .70], [.70, .738], [.765, .75], [.785, .835], [.88, .84], [.93, .85], [1, .85]], fog: [.95, .78, .52, .20], amb: [.80, .74, .74], sun: [-1.5, 3.2, -8.5, 5.5, .62, .44, .24] }),
  wood: new Place(S, { map: wT, hz: .55, base: [[0, .67], [.09, .67], [.16, .69], [.20, .745], [.25, .745], [.30, .70], [.36, .665], [.46, .665], [.52, .74], [.57, .775], [.64, .765], [.70, .73], [.78, .70], [.86, .73], [.91, .77], [.96, .80], [1, .80]], fog: [.98, .84, .58, .42], lift: .84, amb: [.68, .67, .65], sun: [1.6, 3.4, -8.5, 5.0, .86, .62, .34] }),
  den: new Place(S, { map: dT, hz: .50, base: [[0, .67], [.12, .64], [.17, .635], [.27, .665], [.32, .655], [.40, .61], [.50, .61], [.60, .63], [.68, .67], [.75, .72], [.86, .72], [.92, .70], [1, .70]], fog: [.30, .48, .78, .42], amb: [.50, .55, .72], sun: [-.5, 3.8, -8.5, 5.5, .50, .66, 1.0] }) };
places.town.prop(fontT, 1.85, .55, -8.6, [.96, .92, .92]); places.town.prop(postT, 1.80, -3.95, -5.5, [.95, .90, .88]).scale.x = -1; places.town.fore(fernT, .02, .62, -2.35, 6, [.030, .022, .035], .96);
places.wood.fore(fernT, .16, .95, -2.45, 5, [.018, .026, .024], .97); places.wood.fore(fernT, 3.02, .95, -2.7, 5, [.018, .024, .022], .95, true); places.den.fore(fernT, .10, .80, -2.45, 5, [.014, .018, .034], .97);
let place = 'shop', spk = null, red = 0; const flashP = new THREE.Vector3(0, 1, -4.7);
function enter(k) { place = k; SUNY.value = k === 'shop' ? 2.5 : 5.6; for (const o of SHOP) o.visible = k === 'shop'; for (const n in places) places[n].g.visible = n === k; for (const n in actors) { const a = actors[n]; a.g.visible = a.s.visible = a.b.visible = false; } burst.visible = false; P.p.length = 0; rine.U.amb.value.set(...(places[k]?.o.amb || [.68, .65, .78])); S.fin.uniforms.hz.value.w = 0; }
const fadeE = $('#fade'), fadeP = async f => { fadeE.classList.add('on'); await new Promise(r => setTimeout(r, 420)); await f(); await new Promise(r => setTimeout(r, 160)); fadeE.classList.remove('on'); }, fade = f => { mode = 'busy'; fadeP(f); };
/* 베는 순간의 빛줄기 */
const cutU = { k: { value: 1 }, q: { value: 1 }, st: { value: 0 } }; let cutT = 9; const cutM = plane(1.5, 1.5, 0, 0, -4.5, mat(`uniform float k, q, st; void main(){ vec2 p = u * 2. - 1.; float a; if (st > .5) { float w = .030 * (1. - k) + .002; a = smoothstep(w, 0., abs(p.y) * (1. + 2. * abs(p.x))) * smoothstep(-1., -.2, p.x) * smoothstep(1., .5, p.x); } else { float r = length(p - vec2(-.55, .05)), g = atan(p.y - .05, p.x + .55); float w = .10 * smoothstep(-1.1, .2, g) * smoothstep(1.35, .35, g) * (1. - k * .8); a = smoothstep(w, w * .1, abs(r - 1.0 - k * .08)) * step(.01, w); a *= .6 + .4 * ns(vec2(g * 9., r * 40.)); } gl_FragColor = vec4(mix(vec3(1., .72, .36), vec3(1., .95, .82), a) * a * (1. - k) * q * .85, 1.); }`, cutU, ADD), 302); cutM.visible = false;
const listCard = (t, sub, rows) => card(`<div class="wide"><small>${sub}</small><h2>${t}</h2><div class="sk">${rows.map(r => `<button${r[2] ? ' disabled' : ''}><b>${r[0]}</b><span>${r[1]}</span></button>`).join('')}</div></div>`);
const X = { S, P, rine, SFX, $, R, GEAR, mouse, places, actorOf, setScene, pushScene, popScene, enter, fade, fadeP, card, list: listCard, talk, say, wait, loop, has, hud, save, title: dayTitle, fresh: newRun, pop: (t, c, v) => pop(t, c, v.clone()), get V() { return V; }, get place() { return place; }, get down() { return down; },
  mode: m => { mode = m; }, modeIs: m => mode === m, press: f => { press = f; }, ring: r => { ring = r; }, bubble: a => { spk = a; }, hit: (s, f, p) => { stop = s; flash = f; flashP.copy(p); }, slash: (p, q, st) => { cutM.position.set(p.x - (st ? .15 : .25), p.y + .05, -4.5); cutM.scale.setScalar(st ? 1.2 : 1); cutU.q.value = q; cutU.st.value = st ? 1 : 0; cutT = 0; }, red: () => { red = 1; },
  hearts: (n, m) => { $('#hp').innerHTML = m ? '<i>♥</i>'.repeat(n) + '<i class="x">♥</i>'.repeat(m - n) : ''; },
  openShop: () => startDay(), openHunt: () => { hunt(X); }, openOwn: bp => { newRun(); enter('shop'); setScene('shop'); queue = []; job = { own: true, o: { who: 'me', bp, want: 'hand' }, m: new Metal(bp), heat: 0, hits: [], done: false }; S.scene.add(job.m.mesh); rine.x = -.75; rine.z = -4.75; rine.play('idle'); hud(); view(); S.pos.copy(S.to.pos); S.aim.copy(S.to.aim); mode = 'free'; } };
/* 바깥의 빛·입자 */
function outside(dt) {
  const o = places[place].o, c = S.pos.x, e = X.eve && place === 'town', q = o.sun, d = e ? .30 : 1; LP[0].set(c + q[0], q[1], q[2], q[3]); LC[0].set(q[4], q[5], q[6]).multiplyScalar(d); LP[1].set(rine.x - 1.6, 2.0, rine.z + 1.1, 1.8); if (e) LC[1].set(.34, .21, .09); else LC[1].set(0, 0, 0); flash *= Math.exp(-dt * 11); LP[2].set(flashP.x, flashP.y, -4.4, 1.2); LC[2].set(.8, .56, .30).multiplyScalar(flash); LP[3].set(0, -9, 0, .1); LC[3].set(0, 0, 0);
  const am = o.amb, k = e ? .70 : 1; for (const a of [rine, ...Object.values(actors), X.foe?.()]) if (a && a.g.visible) a.U.amb.value.set(am[0] * k, am[1] * k, am[2] * (e ? .92 : 1));
  emT += dt; while (emT > .09) { emT -= .09; const x = c + R(4.4, -4.4);
    if (place === 'town') { if (Math.random() < .5) P.add({ x, y: R(3.2, .3), z: R(-3.2, -6.5), vx: R(.10, .02), vy: R(.03, -.03), fl: .05, s: R(.012, .005), life: R(6, 3), nc: true, c: e ? [.5, .55, .8] : [1, .85, .55], a: .5, tw: 1.5 }); if (Math.random() < .10) P.add({ x: x + 1.5, y: 3.3, z: R(-4, -7), vx: R(-.2, -.6), vy: R(-.25, -.45), fl: .9, s: R(.022, .013), st: .02, life: 7, nc: true, c: [.72, .42, .12], a: .85 }); }
    else if (place === 'wood') { P.add({ x, y: R(3, .2), z: R(-3, -7), vx: R(.06, -.10), vy: R(.05, -.03), fl: .08, s: R(.014, .005), life: R(6, 3), nc: true, c: [1, .86, .50], a: .55, tw: 1.7 }); if (Math.random() < .2) P.add({ x, y: 3.3, z: R(-3.4, -6.5), vx: R(.1, -.4), vy: R(-.25, -.5), fl: 1.0, s: R(.024, .013), st: .02, life: 7.5, nc: true, c: [.50, .52, .16], a: .85 }); if (Math.random() < .10) P.add({ kind: 1, x, y: R(.35, .05), z: R(-5.4, -7), vx: R(.12, -.05), s: R(.9, .5), gr: .10, vr: R(.05, -.05), r: R(6), life: R(7, 4), a: .10, c: [.95, .84, .62] }); }
    else { if (Math.random() < .35) P.add({ x, y: R(1.8, .2), z: R(-3.4, -6.5), vx: R(.10, -.10), vy: R(.08, -.05), fl: .3, s: R(.018, .008), life: R(5, 2.5), c: [.45, .85, .75], a: .8, tw: 2.6 }); if (Math.random() < .22) P.add({ kind: 1, x, y: R(.4, .05), z: R(-4.2, -7), vx: R(.25, .08), s: R(1.0, .5), gr: .10, vr: R(.05, -.05), r: R(6), life: R(7, 4), a: .13, c: [.42, .56, .80] }); } }
}
/* 짐승 위의 가는 체력 줄 */
function drawFoe() { const b = X.foe?.(); if (!b || !(b.bar > .01)) return; const H = innerHeight, k = H / 900, p = S.toScreen(new THREE.Vector3(b.x - .1, (b.d.y0 - 60) / b.d.m + .16, b.z)), w = (b.d.boss ? 300 : 170) * k, x = p.x - w / 2, y = Math.max(92 * k, p.y); gx.globalAlpha = b.bar; const bar = (v, c, h) => { const X1 = x + w * clamp(v); gx.fillStyle = c; gx.beginPath(); gx.moveTo(x - h, y + h); gx.lineTo(x, y); gx.lineTo(X1, y); gx.lineTo(X1 + h, y + h); gx.lineTo(X1, y + 2 * h); gx.lineTo(x, y + 2 * h); gx.fill(); }; gx.shadowColor = 'rgba(0,0,0,.8)'; gx.shadowBlur = 5 * k; bar(1, 'rgba(20,13,16,.78)', 3.4 * k); gx.shadowBlur = 0; bar(b.show, '#f0c27a', 2.4 * k); if (b.hp > 0) bar(b.hp / b.full, '#c4432c', 2.4 * k); gx.fillStyle = '#efe0c2'; gx.font = `${(b.d.boss ? 19 : 15) * k | 0}px "Noto Serif KR",serif`; gx.textAlign = 'center'; gx.shadowColor = '#000'; gx.shadowBlur = 6; gx.fillText(b.d.n, p.x, y - 9 * k); gx.shadowBlur = 0; gx.globalAlpha = 1; }

/* ---------- 매 프레임 ---------- */
let last = performance.now(), fl = 1, dayK = 0; const LP = LIGHTS.pos, LC = LIGHTS.col, U = room.material.uniforms, mp = new THREE.Vector3(0, -9, 0);
function placeMetal() {
  const m = job.m, q = m.mesh, d = rine.flip ? -1 : 1; q.visible = job.at !== 'hide'; q.rotation.order = 'ZYX'; m.mat.uniforms.clip.value = -9; m.mat.uniforms.inF.value = lerp(m.mat.uniforms.inF.value, mode === 'fire' ? 1 : 0, .08); const tip = rine.tip;
  if (job.at === 'anvil') { const tx = HIT.x - (seg + .5) / m.d.n * m.L; job.x = lerp(job.x ?? tx, tx, .22); q.position.set(job.x, .572 + .285 + .006 + (1 - clamp(m.show[seg])) * .016 - bump * .10, -5.30); q.rotation.set(0, 0, 0); q.scale.set(1, 1, 1); mp.set(HIT.x, HIT.y, -5.28); return; }
  job.x = undefined; if (!tip) { q.visible = false; return; } let r = .04, z = rine.z + .015; if (rine.k === 'heat') r = -.36; else if (rine.k === 'quench') { const k = smooth(2, 6, rine.f); r = -.16 - 1.30 * k; if (rine.f > 4) m.mat.uniforms.clip.value = RIM; }
  q.position.set(tip.x, tip.y, z); q.rotation.set(1.15, 0, r * d); q.scale.set(d, 1, 1); mp.set(tip.x + d * Math.cos(r) * m.L * .5, tip.y + Math.sin(r) * m.L * .5, z);
}
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last) / 1000 * (window.__spd || 1)); last = now; TIME.value += dt; const t = TIME.value; let ad = dt, pd = dt; const held = stop > 0; if (held) { stop -= dt; ad = 0; pd = dt * .16; }
  for (const f of [...ticks]) f(ad); if (mode === 'free') { freeMove(dt); if (mode === 'free') view(); } rine.tick(ad); for (const k in actors) if (actors[k].g.visible) actors[k].tick(ad);
  if (X.foe?.() && !held) X.foe().tick(ad); cutT += dt / .20; cutM.visible = cutT < 1; cutU.k.value = clamp(cutT); if (red > 0) { red = Math.max(0, red - dt * 2.4); $('#red').style.opacity = red * .7; }
  if (place === 'shop') {
  const n = .5 + .5 * Math.sin(t * 7.3) * Math.sin(t * 4.1 + 1) + .25 * Math.sin(t * 17.7); air *= Math.exp(-dt * 2.6); airU.value += (air - airU.value) * Math.min(1, dt * 12); lick.material.uniforms.k.value = lerp(lick.material.uniforms.k.value, mode === 'fire' ? .28 + airU.value * .45 : 0, Math.min(1, dt * 6)); S.fin.uniforms.hz.value.w = 1 + airU.value * 1.6; fl += ((.90 + n * .20) * (fireK + airU.value * .42) - fl) * Math.min(1, dt * 14); LP[0].set(FIRE.x, FIRE.y + .1, -6.0, 1.45); LC[0].set(1.30, .62, .24).multiplyScalar(fl); U.fire.value = fl; flame.material.uniforms.k.value = fl;
  if (job) { if (mode !== 'fire' && mode !== 'quench' && !job.done && mode !== 'busy') job.heat = Math.max(job.hot ? .62 : 0, job.heat - dt * .013); job.m.heat = job.heat; job.m.tick(dt, held); placeMetal(); }
  const hk = job && job.m.mesh.visible ? Math.max(0, job.heat - .25) * 1.15 : 0; LP[1].set(mp.x, mp.y + .03, mp.z + .15, .5); LC[1].set(.95, .34, .09).multiplyScalar(hk); flash *= Math.exp(-dt * 11); LP[2].set(HIT.x, HIT.y + .08, -5.1, 1.1); if (job?.at !== 'anvil') LP[2].x = rine.x; LC[2].set(.62, .36, .16).multiplyScalar(flash);
  // 창밖: 아침 → 저녁
  const tk = dayMax ? 1 - (queue.length + (cust ? 1 : 0)) / dayMax : 0; dayK = lerp(dayK, tk, dt * .5); U.dusk.value = dayK; LP[3].set(-2.0, 2.0, -5.2, 1.9); LC[3].set(lerp(.05, .13, dayK), lerp(.075, .06, dayK), lerp(.12, .04, dayK)); shaftM.uniforms.c.value.set(lerp(.42, .95, dayK), lerp(.56, .50, dayK), lerp(.82, .28, dayK)); foreM.uniforms.k.value = smooth(-1.6, -.5, S.pos.z);
  } else outside(dt);
  const sp = spk || cust?.a; if (sp) { const e = $('#talk'), rs = !!spk && rine.x < spk.x; if (e.classList.contains('on')) { const s = S.toScreen(new THREE.Vector3(sp.x + (rs ? .40 : -.40), 1.52, sp.z)); e.style.transform = rs ? 'translate(0,-50%)' : ''; e.style.left = (rs ? clamp(s.x, 22, innerWidth - e.offsetWidth - 22) : clamp(s.x, e.offsetWidth + 22, innerWidth - 30)) + 'px'; e.style.top = Math.max(120, s.y) + 'px'; } }
  if (place === 'shop') { burstT += (held ? .35 : 1) * dt / .15; burst.visible = burstT < 1; burstU.k.value = clamp(burstT); for (let i = 0; i < 4; i++) { bumpV += (-bump * 1100 - bumpV * 30) * dt / 4; bump += bumpV * dt / 4; } anvil.position.y = -bump * .10; }
  if (place === 'shop') ambient(held ? pd : dt); P.tick(pd); const D = S.fin.uniforms.dim; D.value += (dimTo - D.value) * Math.min(1, dt * 4); S.frame(dt); S.heat(FIRE); drawGauge(); drawFoe(); FPS.n++;
}
const FPS = { n: 0 }; window.__f = { S, rine, P, G, FPS, ST, room, anvil, actors, press: onP, release: offP, act, go: k => { want = k; moveTo = { x: ST[k].x, z: ST[k].z }; }, X, begin: d => begin({ ...fresh(), day: d || 0 }, true), town: v => begin({ ...fresh(), ...v }), get place() { return place; }, get ring() { return ring; }, get mode() { return mode; }, get job() { return job; }, get cust() { return cust; }, get V() { return V; } };
S.shot([.25, 1.5, -.9], [.35, 1.12, -5.3], 34, 9); requestAnimationFrame(frame); setTimeout(() => { S.rate = 1.9; document.body.classList.add('ready'); window.ready = true; }, 400);
