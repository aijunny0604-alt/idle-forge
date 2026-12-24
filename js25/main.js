/* 망치 하나로 — 2.5D. 손님 주문 → 달구기 ↔ 두드리기(쇠가 실제로 변형) → 담금질 → 건네기 → 하루 끝 기술 하나.
   본편 세이브는 건드리지 않는다. 이 판의 진행은 'hammer-25d'에만 저장. */
import * as THREE from 'three';
import { Rig, loadRig } from './rig.js';
import { Folk } from './folk.js';
import { GEAR } from './gear.js';
import { Stage, Particles, buildRoom, buildAnvil, tex, mat, at, LIGHTS, TIME, ADD, BW, BH, clamp, lerp, smooth } from './engine.js';
import { Metal } from './metal.js';
import { DAYS, SKILLS, WHO, WANT, BPN, PRAISE } from './story.js';
import * as G from '../js/game.js';
import { GRADES } from '../js/data.js';
import { SFX, unlockAudio, setScene } from '../js/audio.js';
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
const KEY = 'hammer-25d', fresh = () => ({ day: 0, gold: 0, stars: 0, max: 0, sk: [], best: null });
let V = fresh(); const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, save = () => { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch {} };
const has = k => V.sk.includes(k);
let mode = 'title', job = null, cust = null, queue = [], near = null, moveTo = null, want = null, run = 0;
// job = { o, m:Metal, heat, burn, crack, hits:[], done, q }
const say = (t, k = '') => { if (t || k) $('#say').innerHTML = (t ? `<b>${t}</b>` : '') + (k ? `<span>${k}</span>` : ''); $('#say').classList.toggle('on', !!(t || k)); };
const talk = (who, line) => { const e = $('#talk'); if (line) e.innerHTML = `<b>${who}</b>${line}`; e.classList.toggle('on', !!line); };
const stars = n => '<i class="s">' + '★'.repeat(n) + '</i><i class="s0">' + '★'.repeat(5 - n) + '</i>';
function hud() {
  $('#top').innerHTML = `<b>${V.day + 1}일째</b><span>${G.fmt(V.gold)} 골드</span><span>별 ${V.stars}</span>`; const o = job?.o;
  $('#order').innerHTML = o ? `<h3>${BPN[o.bp]}</h3><p>${WHO[o.who].name} · ${WANT[o.want].t}</p>` : ''; $('#order').classList.toggle('on', !!o && !job.done);
}
const avg = () => job.m.p.reduce((a, b) => a + b) / job.m.d.n, guide = () => say('');

/* ---------- 조작 ---------- */
let down = false, press = null, leave = null; const K = new Set(), onP = () => { unlockAudio(); down = true; press && press(); }, offP = () => { down = false; };
const MV = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1] };
let sx = 0, useMouse = false;
addEventListener('pointermove', e => { sx = e.clientX; useMouse = true; });
addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sx = e.clientX; useMouse = true; if (mode === 'free') { unlockAudio(); clickMove(e.clientX, e.clientY); } else onP(); });
addEventListener('pointerup', offP); addEventListener('blur', () => { offP(); K.clear(); });
addEventListener('keydown', e => { const c = e.code; if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; K.add(c); if (MV[c]) useMouse = false;
  if (c === 'Space' && mode !== 'free') onP(); if (c === 'Escape' && leave) leave(); });
addEventListener('keyup', e => { K.delete(e.code); if (e.code === 'Space' || e.code === 'KeyE') offP(); });
const open = k => k === 'cust' ? !!cust?.ready && (!job || job.done) : !!job && !job.done && (k === 'fire' ? job.heat < .97 : k === 'anvil' ? job.heat > .30 : job.heat > .40 && job.m.p.reduce((a, b) => a + b) / job.m.d.n > .5);
function clickMove(x, y) {
  let b = null, bd = innerHeight * .15; for (const k in ST) { if (!open(k)) continue; const s = S.toScreen(ST[k].p), d = Math.hypot(s.x - x, (s.y + innerHeight * .05 - y) * .7); if (d < bd) { bd = d; b = k; } }
  if (b) { want = b; moveTo = { x: ST[b].x, z: ST[b].z }; }
}
const ticks = new Set(), loop = f => new Promise((res, rej) => { let e = 0; const id = run, g = dt => { e += dt; if (id !== run) { ticks.delete(g); return; } if (f(dt, e)) { ticks.delete(g); res(); } }; ticks.add(g); }), wait = s => loop((d, e) => e >= s), anim = (k, o) => new Promise(r => rine.play(k, { loop: false, ...o, done: r }));
/** 다음 할 일: 걷기는 라인이 알아서, 손님이 누르는 건 망치질뿐. 다른 곳을 누르면 그쪽으로 간다 */
function nextStop() { if (!job || job.done) return cust?.ready ? 'cust' : null; if (job.force) return 'fire'; return job.goal === 'tub' ? (job.heat < .72 ? 'fire' : 'tub') : job.heat < .5 ? 'fire' : 'anvil'; }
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
    if (ring.heat) { gx.lineWidth = 5 * k; for (let i = 0; i < 60; i++) { gx.strokeStyle = hcol(i / 60); gx.beginPath(); gx.arc(s.x, s.y, r, A(i / 60), A((i + 1.2) / 60)); gx.stroke(); } }
    else if (ring.v > 0) { gx.lineWidth = (5 + 4 * (ring.hot || 0)) * k; ring.hot = (ring.hot || 0) * .90; const ok = ring.v >= ring.lo && ring.v <= ring.hi; gx.strokeStyle = ok ? '#ffe2a0' : ring.v > ring.hi ? '#c9603a' : '#b98a4e'; gx.beginPath(); gx.arc(s.x, s.y, r, a0, A(ring.v)); gx.stroke(); }
    gx.lineWidth = 1.6 * k; gx.strokeStyle = 'rgba(240,212,158,.95)'; for (const e of [ring.lo, ring.hi]) { const a = A(e), c = Math.cos(a), q = Math.sin(a); gx.beginPath(); gx.moveTo(s.x + c * (r - 9 * k), s.y + q * (r - 9 * k)); gx.lineTo(s.x + c * (r + 12 * k), s.y + q * (r + 12 * k)); gx.stroke(); } gx.beginPath(); gx.arc(s.x, s.y, r + 10 * k, A(ring.lo), A(ring.hi)); gx.stroke();
    if (ring.heat) { const a = A(clamp(ring.v)), n = (rr, da) => [s.x + Math.cos(a + da) * rr, s.y + Math.sin(a + da) * rr]; gx.fillStyle = '#f4e3c0'; gx.shadowColor = 'rgba(0,0,0,.8)'; gx.shadowBlur = 5; gx.beginPath(); gx.moveTo(...n(r - 11 * k, 0)); gx.lineTo(...n(r - 31 * k, .04)); gx.lineTo(...n(r - 31 * k, -.04)); gx.fill(); gx.shadowBlur = 0; }
  }
  plan = lerp(plan, mode === 'anvil' ? 1 : 0, .14); OV.on = plan > .02 && !!job; if (!OV.on) return; const m = job.m, w = PW(), x0 = (W - w) / 2, y0 = H - 150 * H / 900 + bump * 120 * H / 900, sc = w / (m.d.L1 * 1.10); gx.globalAlpha = plan; { const c = OV.cam, e = (1 - plan) * .35; c.left = -x0 / sc; c.right = (W - x0) / sc; c.top = (y0 + e * 300) / sc; c.bottom = -(H - y0 - e * 300) / sc; c.updateProjectionMatrix(); ovB.scale.set(w * 1.5 / sc, 1, 330 * H / 900 / sc); ovB.position.x = w / 2 / sc; ovB.material.uniforms.k.value = plan; m.top.visible = plan > .5; if (m.top.parent !== OV.scene) { OV.scene.children.filter(q => q !== ovB).forEach(q => OV.scene.remove(q)); OV.scene.add(m.top); } }
  // 목표 윤곽
  const N = m.w.length - 1, G2 = m.d.L1 * sc; gx.lineWidth = 1.4; gx.strokeStyle = 'rgba(236,206,150,.75)'; gx.setLineDash([4, 6]); gx.beginPath(); for (let i = 0; i <= N; i++) gx.lineTo(x0 + i / N * G2, y0 - m.goal(i / N) * sc); for (let i = N; i >= 0; i--) gx.lineTo(x0 + i / N * G2, y0 + m.goal(i / N) * sc); gx.closePath(); gx.stroke(); gx.setLineDash([]);
  // 지금 모양
  const L = m.L * sc;
  // 고른 자리
  const a = x0 + seg / m.d.n * L + 4, b = x0 + (seg + 1) / m.d.n * L - 4, v = m.p[seg], hh = 34 * H / 900; gx.strokeStyle = v > 1.14 ? '#d0623c' : v > .9 ? '#ffe2a0' : '#d8ab62'; gx.lineWidth = 2; gx.beginPath(); gx.moveTo(a, y0 - hh + 7); gx.lineTo(a, y0 - hh); gx.lineTo(b, y0 - hh); gx.lineTo(b, y0 - hh + 7); gx.moveTo(a, y0 + hh - 7); gx.lineTo(a, y0 + hh); gx.lineTo(b, y0 + hh); gx.lineTo(b, y0 + hh - 7); gx.stroke(); gx.fillStyle = '#efe0c2'; gx.font = `${15 * H / 900 | 0}px "Noto Serif KR",serif`; gx.textAlign = 'center'; gx.fillText(v > 1.14 ? '너무 얇다' : v > .9 ? '알맞다' : v > .6 ? '조금 더' : '두껍다', (a + b) / 2, y0 + hh + 20 * H / 900); gx.globalAlpha = 1;
}
const PW = () => Math.min(innerWidth * .5, 760); let seg = 0;

/* ---------- 손님 ---------- */
const actors = {}; const actorOf = n => actors[n] ||= new Folk(S, META[n], n);
async function nextCust() {
  const o = queue.shift(); if (!o) return dayEnd(); const a = actorOf(o.who); a.g.visible = a.s.visible = a.b.visible = true; a.x = -3.3; a.z = -4.62; a.reset(); cust = { o, a, ready: false }; guide(); SFX.bell();
  await walk(a, -1.72, -4.62, 1.05); a.flip = false; a.play('idle'); cust.ready = true; guide();
}
async function takeOrder() {
  const { o, a } = cust; S.shot([-1.0, 1.52, -2.0], [-1.22, 1.27, -4.7], 31, 2.2); await walk(rine, ST.cust.x, ST.cust.z); rine.flip = true; rest(); talk(WHO[o.who].name, o.line); say('', ''); press = () => { ok = true; }; let ok = false; await loop((d, e) => ok && e > .4); ok = false;
  talk(WHO[o.who].name, `${WANT[o.want].l} <em>${BPN[o.bp]}</em>`); await loop((d, e) => ok && e > .3); press = null; talk(); job = { o, m: new Metal(o.bp), heat: 0, burn: 0, crack: 0, hits: [], done: false }; S.scene.add(job.m.mesh); SFX.coin(); hud();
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
  job.force = false;
  S.shot([.74, 1.32, -2.55], [.92, .97, -6.0], 30); if (rine.x < .2 && rine.z < -5.0) await walk(rine, -.3, -4.75); await walk(rine, ST.fire.x, ST.fire.z); rine.flip = false; rine.play('heat'); rine.pump = 0; job.at = 'tip'; mode = 'fire'; SFX.fire(); S.focus(FIREP, .3, 2);
  const lo = .80, hi = .93, HUE = [[.26, '아직 검다'], [.50, '검붉은 빛'], [.70, '붉은 빛'], [lo, '주황 빛'], [hi, '지금이다'], [.985, '너무 밝다'], [9, '쇠가 탄다']]; let hue = -1; const tell = () => { const i = HUE.findIndex(q => job.heat < q[0]); if (i !== hue) { hue = i; say(HUE[i][1], '누르고 있으면 풀무질 · 밝은 주황에서 놓기'); } }; tell();
  ring = { heat: 1, p: FIRE.clone().add(new THREE.Vector3(.10, .12, 0)), r: 165, a0: 1.42, a1: 2.08, v: job.heat, lo, hi }; let vel = 0, on = false, out = false, ph = -1, fz = 0; const BEAT = .62; leave = () => { out = true; }; down = false; const tipP = () => ({ x: mp.x, y: mp.y });
  /* 사슬을 한 번 당길 때마다: 바람 → 불길이 솟고 → 숯불이 튄다 */
  const puff = () => { const q = .55 + job.heat * .45; air = Math.min(1.25, air + .85); SFX.bellows({ q, heat: job.heat }); S.jolt(.05 + .05 * q); S.kick = .006; for (let i = 0; i < 16 + q * 18; i++) { const e = R(1, -1); P.add({ x: FIRE.x + e * .24, y: FIRE.y + R(.06, 0), z: R(-5.9, -6.3), vx: e * R(.5, .1) + R(.2, -.2), vy: R(1.9, .7) * (.7 + q * .4), vz: R(.9, 0), fl: .9, dr: 1.0, g: -.05, s: R(.015, .006), st: .022, life: R(1.7, .6), c: [1.2, .64, .22], tw: R(16, 8) }); } if (q > .8) for (let i = 0; i < 3; i++) P.add({ kind: 1, x: FIRE.x + R(.2, -.2), y: 1.02, z: -6.0, vx: R(.1, -.1), vy: R(.5, .25), dr: .8, s: R(.13, .07), gr: .16, vr: R(.5, -.5), r: R(6), life: R(1.8, 1), a: R(.10, .05), c: [.40, .30, .27] }); };
  await loop((dt, e) => {
    if (down) { on = true; vel = Math.min(has('coal') ? .46 : .34, vel + dt * .6); if (ph < 0) { ph = 0; puff(); } } else vel *= Math.exp(-dt * 9);
    if (ph >= 0) { const p0 = Math.floor(ph); ph += dt / BEAT; if (Math.floor(ph) > p0) down ? puff() : ph = -1; }
    const y = ph < 0 ? 0 : ph % 1; rine.pump = y; const h0 = job.heat; job.heat = Math.min(1.06, job.heat + vel * dt); ring.v = job.heat; tell(); if (h0 < lo && job.heat >= lo) { SFX.ready(); ring.hot = 1; }
    S.focus(FIREP, .34 + .52 * clamp(job.heat) + air * .10, 3); if (job.heat > .55 && Math.random() < dt * 26 * (job.heat - .45)) { const k = R(1), a = tipP(); P.add({ x: a.x + (k - .5) * job.m.L * .9, y: a.y + R(.03, -.02), z: -5.7, vx: R(.12, -.12), vy: R(.5, .15), fl: .4, dr: 1, s: R(.010, .005), life: R(.9, .4), c: [1.2, .7, .26], tw: 14 }); }
    if (job.heat > .985) { job.burn += dt * .16; fz += dt; if (fz > .13) { fz = 0; SFX.sizzle(); } if (Math.random() < dt * 60) { const a = tipP(); for (let i = 0; i < 4; i++) { const g = R(6.28), v = R(1.7, .6); P.add({ x: a.x + R(.12, -.12), y: a.y, z: -5.65, vx: Math.cos(g) * v, vy: Math.sin(g) * v + .5, g: 2.6, dr: 2, s: R(.011, .005), st: .04, life: R(.45, .18), c: [1.3, 1.05, .72] }); } } } return out || (on && !down && vel < .03 && job.heat > .5); });
  leave = null; ring = null; rine.pump = null; const h = job.heat, okH = h >= lo && h <= hi; say(''); pop(h > .985 ? '쇠가 탔다' : okH ? '알맞다' : h > hi ? '조금 뜨겁다' : '조금 미지근하다', okH ? 'p' : h > .985 ? 'm' : 'o', FIRE.clone().setY(1.25)); okH ? SFX.perfect() : SFX.good();
  /* 꺼내는 순간: 불씨가 쇠를 따라 나온다 */
  SFX.whoosh(); air = okH ? .9 : .5; for (let i = 0; i < (okH ? 34 : 14); i++) P.add({ x: mp.x + R(.5, -.5) * job.m.L, y: mp.y + R(.04, -.03), z: -5.7, vx: R(.3, -1.1), vy: R(1.2, .3), vz: R(.6, 0), g: 1.4, dr: 1.1, fl: .4, s: R(.014, .006), st: .026, life: R(1.3, .5), c: [1.25, .72, .28], tw: 10 }); if (okH) S.focus(FIREP, 1, 14); await wait(.22); S.focus(null, 0, 3); job.at = 'carry'; view(); mode = 'busy'; await wait(.12);
}

/* ---------- 두드리기 ---------- */
const HOT = h => h >= .60 ? 1 : h >= .42 ? .66 : .22;
async function hammerStep() {
  S.shot([-.02, 1.66, -2.42], [-.19, 1.02, -5.25], 33); if (rine.x > .1) await walk(rine, .1, -4.7); await walk(rine, ST.anvil.x, ST.anvil.z); rine.flip = false; const m = job.m; job.at = 'anvil'; SFX.clank(.4); mode = 'anvil'; seg = m.p.indexOf(Math.min(...m.p)); let out = false, combo = 0, ch = 0; job.goal = null; $('#leave').classList.add('on'); leave = $('#leave').onclick = () => { out = true; if (avg() > .8) job.goal = 'tub'; else job.force = true; }; const lo = has('eye') ? .66 : .72, hi = .90; rine.play('swing', { loop: false, speed: 0 }); down = false; const hint = () => { say(combo >= 5 ? '신들린 망치' : '', avg() > .8 ? '모양이 잡혔다 · 더 다듬거나 담금질하기' : '마우스로 자리를 고르고, 누르고 있다가 눈금에서 놓기'); $('#leave').textContent = avg() > .8 ? '담금질하기' : '다시 달구기'; }; hint(); useMouse = false; let kd = false;
  while (!out) {
    ch = 0; ring = { p: new THREE.Vector3(HIT.x - .03, 1.06, -5.2), r: 150, a0: 1.18, a1: 1.82, v: 0, lo, hi }; let go = false;
    await loop((dt, e) => {
      if (!down && job.heat < .38) { job.force = true; out = true; say('쇠가 식었다'); return true; }
      if (!down) { if (useMouse) seg = clamp(Math.floor((sx - (innerWidth - PW()) / 2) / (m.L / (m.d.L1 * 1.10) * PW()) * m.d.n), 0, m.d.n - 1); const kx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0); if (kx && !kd) { seg = clamp(seg + kx, 0, m.d.n - 1); SFX.tick(); } kd = !!kx; if (ch > .08) go = true; else ch = 0; }
      else { const c0 = ch; ch = Math.min(1, ch + dt / .95); if (c0 < lo && ch >= lo) { SFX.ready(); ring.hot = 1; } } S.focus(HITP, ch * .30, 5); ring.v = ch; const tf = 7.6 * Math.sin(Math.min(1, ch / .85) * Math.PI / 2); rine.f += (tf - rine.f) * Math.min(1, dt * 16); rine.speed = 0; if (ch >= 1) rine.f = 7.4 + Math.sin(e * 40) * .12; return go || out; });
    if (!go) break; ring = null; S.focus(HITP, .62, 13); const ok = ch >= lo && ch <= hi, over = ch > hi, pw = ok ? 1 : over ? 1.15 : .22 + ch * .8, hf = HOT(job.heat), fever = combo >= 5; rine.trP = clamp(ch * 1.2, .15, 1); SFX.whoosh(); rine.speed = 1; await anim('swing', { from: Math.max(6, rine.f), to: 11, speed: 1.7 });
    const gain = .30 * pw * hf * m.d.k * (has('heavy') ? 1.2 : 1) * (ok ? 1.12 : 1); m.strike(seg, gain, over ? .32 : .16, fever ? .10 : 0); if (ch > .45) job.hits.push(ok ? 1 : .55); combo = ok && hf === 1 ? combo + 1 : 0; if (!fever) job.heat = Math.max(0, job.heat - .026 * (has('apron') ? .75 : 1));
    if (hf < .3 && ch > .5 && Math.random() < .35) { job.crack += .05; pop('금이 갔다', 'm', new THREE.Vector3(.1, 1.45, -5.2)); SFX.sad(); } else if (ok) pop(combo > 1 ? `완벽 ${combo}` : '완벽', 'p', new THREE.Vector3(.30, 1.20, -5.2)); else pop(over ? '너무 셌다' : ch < .45 ? '톡' : '약하다', over ? 'm' : 'o', new THREE.Vector3(.30, 1.20, -5.2));
    const q = (ok ? 1 : .35 + pw * .3) * (.35 + hf * .65); stop = ok ? .10 : over ? .12 : .03; flash = q * (fever ? 1.1 : .95); S.sh = .6 + 2.4 * q; S.kick = .010 + .018 * q; strikeFx(ok || over ? q : q * ch * .8, fever); rine.mood = ok && combo >= 3 ? 'joy' : null; S.focus(HITP, .45 + .55 * q, 34); SFX.strike({ q, kind: hf < .3 ? 'cold' : ok ? 'ok' : over ? 'over' : 'weak', prog: m.p[seg], step: Math.max(0, combo - 1) }); loop((d, e) => e > .16).then(() => S.focus(null, 0, 4)); if (combo === 5) { SFX.combo?.(5); if (cust) talk(WHO[cust.o.who].name, '…소리부터 다르군.'), setTimeout(() => talk(), 2200); }
    hint(); if (job.heat < .42) { say('쇠가 식었다'); await anim('swing', { from: 11, to: 18, speed: 1.35 }); await wait(.25); if (!out) { if (m.p.every(v => v > .88)) job.goal = 'tub'; job.force = true; } break; } rine.play('swing', { loop: false, from: 11, to: 18, speed: 1.35 }); await loop((dt, e) => e > .26 && (down || rine.f >= 17.5) || e > .5); if (out) break; rine.play('swing', { loop: false, from: Math.min(rine.f, 18), to: 21 }); rine.f = down ? 1.5 : 0;
  }
  $('#leave').classList.remove('on'); leave = null; ring = null; rine.mood = null; S.focus(null, 0, 4); mode = 'busy'; job.at = 'carry'; view(); await wait(.1);
}

/* ---------- 담금질 ---------- */
async function quenchStep() {
  S.shot([-.92, 1.42, -2.75], [-1.0, 1.02, -5.4], 32); const m = job.m; if (rine.x > .1) await walk(rine, -.1, -4.75); const tx = .69; await walk(rine, -1.39 + tx, -5.40); rine.flip = true; rine.play('quench', { loop: false, from: 0, to: 2 }); job.at = 'tip'; mode = 'quench'; const lo = has('oil') ? .52 : .56, hi = has('oil') ? .74 : .69; say('담금질', '붉은빛이 알맞게 가라앉으면 누르기'); ring = { heat: 1, p: new THREE.Vector3(-1.39, 1.25, -5.4), v: job.heat, lo, hi }; let go = false, out = false; press = () => { go = true; }; leave = () => { out = true; };
  await loop(dt => { job.heat = Math.max(0, job.heat - dt * .075); ring.v = job.heat; return go || out || job.heat < .3; }); press = leave = null; ring = null; if (!go) { job.at = 'carry'; view(); return; }
  const h = job.heat, qs = h >= lo && h <= hi ? 1 : clamp(1 - Math.min(Math.abs(h - lo), Math.abs(h - hi)) * 4.2, .2); SFX.whoosh(); await anim('quench', { from: 2, to: 6.4, speed: 1.3 }); SFX.hiss(); S.sh = 3; S.kick = .02; steam(-1.39, 1.0, -5.4, 34); for (let i = 0; i < 26; i++) P.add({ x: -1.39 + R(.13, -.13), y: 1, z: -5.38, vx: R(.6, -.6), vy: R(1.3, .4), vz: R(.3, 0), g: 3.6, s: R(.02, .009), st: .012, life: .8, nc: true, c: [.42, .52, .66], a: .6 });
  pop(qs === 1 ? '알맞다' : h > hi ? '너무 뜨거웠다' : '조금 식었다', qs === 1 ? 'p' : 'o', new THREE.Vector3(-1.3, 1.62, -5.4)); say(''); rine.play('quench', { loop: false, from: 6.4, speed: .9 }); let st = 0; await loop((dt, e) => { job.heat = Math.max(0, job.heat - dt * 1.1); st += dt; if (st > .07) { st = 0; steam(-1.39, 1, -5.4, 1, .8 * Math.max(.3, 1 - e / 2)); } return e > 1.7; }); qs === 1 ? SFX.good() : SFX.miss(); mode = 'busy';
  const hs = job.hits.length ? job.hits.reduce((a, b) => a + b) / job.hits.length : .4, W = { shape: .5, quench: .25, hand: .25 }; W[job.o.want] += .25; const T = W.shape + W.quench + W.hand; const q = clamp((m.shape * W.shape + qs * W.quench + hs * W.hand) / T - Math.min(.2, job.burn) - Math.min(.2, job.crack), .05, 1); await reveal(q, [['모양', m.shape], ['담금질', qs], ['손맛', hs]]);
}
async function reveal(q, parts) {
  const pr = G.gradeProbs(q); let r = Math.random(), g = 0; for (; g < pr.length - 1; g++) { if (r < pr[g]) break; r -= pr[g]; } const sel = { bp: job.o.bp, metal: 'iron', gem: 'none' }; job.it = G.makeItem(sel, g, q); job.done = true; job.at = 'hide'; job.st = q >= .91 ? 5 : q >= .80 ? 4 : q >= .55 ? 3 : q >= .35 ? 2 : 1; if (!V.best || q > V.best.q) V.best = { q, n: job.it.name };
  hud(); S.shot([-.55, 1.45, -2.6], [-.05, 1.12, -5.1], 32); await walk(rine, -.45, -4.8); rine.flip = false; rine.setGear(GEAR[job.o.bp]); rine.play('cheer', { loop: false }); setTimeout(() => rine.glint(), 520); await wait(.42); SFX.reveal(g); flash = .4; sparks(rine.x + .15, 1.4, -4.8, 36, .9); await wait(.7); const gr = GRADES[g], w = v => v >= .9 ? '훌륭함' : v >= .72 ? '좋음' : v >= .5 ? '무난' : '아쉬움';
  await card(`<img src="${A2}props/${job.o.bp}.webp" alt=""><div><small style="color:${gr.color}">${gr.name} 등급</small><h2>${job.it.name}</h2><dl>${parts.map(p => `<dt>${p[0]}</dt><dd>${w(p[1])}</dd>`).join('')}<dt>감정가</dt><dd>${G.fmt(job.it.base)} 골드</dd></dl><button>손님에게 가져가기</button></div>`); job.at = 'hide'; view();
}
const card = html => new Promise(r => { const c = $('#card'); c.innerHTML = html; c.classList.add('on'); dimTo = 1; say(''); c.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { SFX.click(); c.classList.remove('on'); dimTo = 0; r(i); }; }); });

/* ---------- 하루 ---------- */
let dayMax = 0;
async function startDay() { const id = ++run; ticks.clear(); mode = 'free'; job = cust = null; for (const k in actors) { const a = actors[k]; a.g.visible = a.s.visible = a.b.visible = false; } queue = DAYS[V.day].slice(); dayMax = queue.length; rine.x = -.75; rine.z = -4.75; rine.play('idle'); $('#order').classList.remove('on'); hud(); view(); save(); const b = $('#day'); b.innerHTML = `${V.day + 1}일째<small>${['첫 손님', '소문', '이름난 손', '긴 줄', '기사의 대검'][V.day]}</small>`; b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 2400); await wait(1.4); if (id === run) nextCust(); }
async function dayEnd() {
  while (mode !== 'free') await wait(.1); mode = 'busy'; say(''); S.shot([-.25, 1.46, -2.1], [-.12, 1.16, -5.1], 33, 1.4); await wait(.9); if (V.day >= DAYS.length - 1) { SFX.fanfare(); const best = V.best; await card(`<div class="wide"><small>닷새가 지났다</small><h2>화덕은 다시 뜨겁다</h2><dl><dt>받은 별</dt><dd>${V.stars} / ${V.max}</dd><dt>번 돈</dt><dd>${G.fmt(V.gold)} 골드</dd><dt>가장 잘 만든 것</dt><dd>${best?.n || '-'}</dd></dl><button>처음부터 다시</button></div>`); V = fresh(); return startDay(); }
  const pool = SKILLS.filter(s => !has(s.k)).sort(() => Math.random() - .5).slice(0, 3), i = await card(`<div class="wide"><small>${V.day + 1}일째가 저문다</small><h2>오늘 손에 익은 것</h2><div class="sk">${pool.map(s => `<button><b>${s.n}</b><span>${s.d}</span></button>`).join('')}</div></div>`); V.sk.push(pool[i].k); V.day++; startDay();
}
const old = load(); if (old && (old.day > 0) && DAYS[old.day]) { $('#cont').hidden = false; $('#cont').textContent = `${old.day + 1}일째부터 이어하기`; }
const begin = v => { V = v; unlockAudio(); setScene('shop'); SFX.click(); document.body.classList.add('play'); startDay(); };
$('#start').onclick = () => begin(fresh()); $('#cont').onclick = () => begin(old);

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
  const n = .5 + .5 * Math.sin(t * 7.3) * Math.sin(t * 4.1 + 1) + .25 * Math.sin(t * 17.7); air *= Math.exp(-dt * 2.6); airU.value += (air - airU.value) * Math.min(1, dt * 12); lick.material.uniforms.k.value = lerp(lick.material.uniforms.k.value, mode === 'fire' ? .28 + airU.value * .45 : 0, Math.min(1, dt * 6)); S.fin.uniforms.hz.value.w = 1 + airU.value * 1.6; fl += ((.90 + n * .20) * (fireK + airU.value * .42) - fl) * Math.min(1, dt * 14); LP[0].set(FIRE.x, FIRE.y + .1, -6.0, 1.45); LC[0].set(1.30, .62, .24).multiplyScalar(fl); U.fire.value = fl; flame.material.uniforms.k.value = fl;
  if (job) { if (mode !== 'fire' && mode !== 'quench' && !job.done && mode !== 'busy') job.heat = Math.max(0, job.heat - dt * .013 * (has('apron') ? .75 : 1)); job.m.heat = job.heat; job.m.tick(dt, held); placeMetal(); }
  const hk = job && job.m.mesh.visible ? Math.max(0, job.heat - .25) * 1.15 : 0; LP[1].set(mp.x, mp.y + .03, mp.z + .15, .5); LC[1].set(.95, .34, .09).multiplyScalar(hk); flash *= Math.exp(-dt * 11); LP[2].set(HIT.x, HIT.y + .08, -5.1, 1.1); if (job?.at !== 'anvil') LP[2].x = rine.x; LC[2].set(.62, .36, .16).multiplyScalar(flash);
  // 창밖: 아침 → 저녁
  const tk = dayMax ? 1 - (queue.length + (cust ? 1 : 0)) / dayMax : 0; dayK = lerp(dayK, tk, dt * .5); U.dusk.value = dayK; LP[3].set(-2.0, 2.0, -5.2, 1.9); LC[3].set(lerp(.05, .13, dayK), lerp(.075, .06, dayK), lerp(.12, .04, dayK)); shaftM.uniforms.c.value.set(lerp(.42, .95, dayK), lerp(.56, .50, dayK), lerp(.82, .28, dayK)); foreM.uniforms.k.value = smooth(-1.6, -.5, S.pos.z);
  if (cust) { const e = $('#talk'); if (e.classList.contains('on')) { const s = S.toScreen(new THREE.Vector3(cust.a.x - .40, 1.52, cust.a.z)); e.style.left = clamp(s.x, e.offsetWidth + 22, innerWidth - 30) + 'px'; e.style.top = Math.max(120, s.y) + 'px'; } }
  burstT += (held ? .35 : 1) * dt / .15; burst.visible = burstT < 1; burstU.k.value = clamp(burstT); for (let i = 0; i < 4; i++) { bumpV += (-bump * 1100 - bumpV * 30) * dt / 4; bump += bumpV * dt / 4; } anvil.position.y = -bump * .10;
  ambient(held ? pd : dt); P.tick(pd); const D = S.fin.uniforms.dim; D.value += (dimTo - D.value) * Math.min(1, dt * 4); S.frame(dt); S.heat(FIRE); drawGauge(); FPS.n++;
}
const FPS = { n: 0 }; window.__f = { S, rine, P, G, FPS, ST, room, anvil, actors, press: onP, release: offP, act, go: k => { want = k; moveTo = { x: ST[k].x, z: ST[k].z }; }, begin: d => begin({ ...fresh(), day: d || 0 }), leave: () => leave && leave(), seg: i => { useMouse = false; seg = i; }, get ring() { return ring; }, get mode() { return mode; }, get job() { return job; }, get cust() { return cust; }, get V() { return V; } };
S.shot([.25, 1.5, -.9], [.35, 1.12, -5.3], 34, 9); requestAnimationFrame(frame); setTimeout(() => { S.rate = 1.9; document.body.classList.add('ready'); window.ready = true; }, 400);
