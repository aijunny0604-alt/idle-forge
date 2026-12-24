// 액션 전투: 던전 엔진의 판정·피해·전리품은 그대로 쓰고, 린의 손놀림과 짐승의 움직임만 새로 짠다.
// 조작은 마우스뿐 — 왼쪽: 베기·걷기(누르고 있으면 이어진다), 오른쪽: 구르기.
import * as THREE from 'three';
import { SFX, playBgm } from '../js/audio.js';
import { QUALITY } from '../js/post.js';
import { clamp, lerp } from './engine.js';

/* 다섯 번의 칼질. T 박자, hit 맞는 때(초), s 판정, arc 칼바람 모양, roll 카메라 기울기 */
export const STEPS = [
  { k: 'slash', T: .30, hit: .095, s: { t: 'cone', r: 2.3, a: 2.7 }, dmg: .72, kb: .8, arc: 'cut', roll: -.022, snd: 'cleave' },
  { k: 'up', T: .28, hit: .09, s: { t: 'cone', r: 2.3, a: 2.7 }, dmg: .72, kb: .8, arc: 'up', roll: .026, snd: 'cleave' },
  { k: 'thrust', T: .28, hit: .09, s: { t: 'line', len: 3.2, w: 1.4 }, dmg: .95, kb: 1.7, arc: 'stab', roll: 0, snd: 'stab' },
  { k: 'spin', T: .38, hit: .12, s: { t: 'circle', r: 2.5 }, dmg: .95, kb: 2.3, arc: 'ring', roll: -.03, snd: 'spin' },
  { k: 'smash', T: .62, hit: .25, s: { t: 'circle', r: 2.7, off: 1.0 }, dmg: 2.1, kb: 2.8, launch: 4.4, fin: true, arc: 'down', roll: .035, snd: 'slam' }];
const REACH = 4.7, HOT = 7;   // 한 번에 파고드는 거리, 칼이 달아오른 시간

export function action(D, { kind, enemies, boss }) {
  const { P, L, A, fx, level, mouse, cds } = D, hud = A.hud, V = new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), diff = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; }, soft = QUALITY.reduceMotion ? .3 : 1;
  const M = { left: false, buf: 0, chase: null }, S = { t: 0, step: 0, focus: 0, heat: 0, hot: 0, dodgeAt: -9, perfAt: -9, fightAt: -9, lastAtk: 0, repath: 0, bgm: false }, waves = [], bodies = [], J = { roll: 0, zoom: 0, blur: 0, dx: 0, dz: 0 }, ev = { swing: null, wave: null, ink: null, spark: null, dust: null, glint: null, perfect: null, land: null };
  const open = (a, b, r = .3) => { const n = Math.max(1, Math.ceil(dist(a, b) / .5)); for (let i = 1; i <= n; i++) if (!level.walkable(lerp(a.x, b.x, i / n), lerp(a.z, b.z, i / n), r)) return false; return true; };
  const reachTo = (from, dir, d, r = .35) => { const to = from.clone(); for (let q = .25; q <= d + .001; q += .25) { const x = from.x + Math.sin(dir) * q, z = from.z + Math.cos(dir) * q; if (!level.walkable(x, z, r)) break; to.set(x, 0, z); } return to; };
  const say = (p, t, k = 1.1) => hud.num(p.clone().setY(2.5), t, 'comboStep', k), foes = () => enemies.filter(e => !e.dead && !e.gone && !e.breakable && !e.reserve);

  /* ---------- 입력: 오른쪽 단추는 구르기 ---------- */
  const view = hud.view, inside = e => view.contains(e.target) || e.target === view; let prev = 0;
  const onPtr = e => { if (e.pointerType === 'touch') { if (e.type === 'pointerdown') { M.left = true; M.buf = .28; } else if (e.type !== 'pointermove') M.left = false; return; } const b = e.type === 'pointercancel' ? 0 : e.buttons, dn = b & ~prev; prev = b; if (dn && !inside(e)) return; if (dn & 1) { M.left = true; M.buf = .28; M.chase = null; } if (!(b & 1)) M.left = false; if (dn & 2) { mouse.x = e.clientX; mouse.y = e.clientY; if (!hud.modal) D.dodge(); } if (e.type === 'pointerdown' && e.button === 2) { e.preventDefault(); e.stopPropagation(); } };
  const EVS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'], blur = () => { M.left = false; prev = 0; }; for (const k of EVS) addEventListener(k, onPtr, true); addEventListener('blur', blur);

  /* ---------- 린 ---------- */
  function pick() {
    const m = mouse.world, md = dist(P.pos, m), ax = ang(P.pos, m); let best = null, bs = 1e9;
    for (const e of enemies) { if (e.dead || e.gone || e.reserve || e.inv || e.state === 'dormant') continue; const d = dist(P.pos, e.pos) - e.r, mc = dist(m, e.pos); if (d > REACH || (e.breakable && mc > .9)) continue; const da = md < .8 ? 0 : Math.abs(diff(ax, ang(P.pos, e.pos))); if (mc > 1.6 && da > (d < 1.7 ? 1.45 : .85)) continue; if (d > 1.6 && !open(P.pos, e.pos, .2)) continue; const s = d * .5 + da * 1.5 + Math.min(mc, 4) * .55 - (e.ac === 'leap' ? 1 : 0); if (s < bs) { bs = s; best = e; } }
    return best;
  }
  function attack(t) {
    if (P.comboIdle > .5) S.step = 0; const ctr = S.focus > 0, i = ctr ? 4 : S.step % 5, Q = STEPS[i], sp = S.hot > 0 ? 1.24 : 1, d = dist(P.pos, t.pos), dir = d > .05 ? ang(P.pos, t.pos) : P.face, go = clamp(d - t.r - .95, 0, 4.3), to = reachTo(P.pos, dir, go), dash = dist(P.pos, to), hit = (Q.hit + Math.max(0, dash - 1) * .017) / sp, T = Q.T / sp + hit - Q.hit / sp;
    P.act = { ab: {}, kind: 'combo', t: 0, hitAt: hit, len: T + .17, cancelAt: T, dir, hits: 0, hitsDone: 0, start: P.pos.clone(), to, dash, step: i, S: Q, target: t, ctr, done: false };
    P.face = dir; P.vel.set(0, 0, 0); P.path = []; P.target = null; P.atkQueued = false; S.step = ctr ? 0 : i + 1; P.comboIdle = 0; S.focus = 0; M.buf = 0; if (Q.fin || dash > 1.8) SFX.whoosh(); SFX.swing(Q.snd, Q.fin);
  }
  function strike(a) {
    const Q = a.S, hot = S.hot > 0; A.rebuildHash(); const list = A.inShape(Q.s, P.pos, a.dir).filter(e => !e.inv), base = L.atk * Q.dmg * (hot ? 1.3 : 1) * (a.ctr ? 1.8 : 1); let n = 0;
    if (hot) ev.wave?.(P.pos, a.dir), shots.push({ p: P.pos.clone(), dir: a.dir, t: 0, hit: new Set(list) });
    for (const e of list) { const heavy = e.boss || kind(e) === 'boar'; if (D.hurtEnemy(e, base, { kb: Q.kb * (heavy ? .5 : 1), from: P.pos, finisher: Q.fin, launch: Q.launch && !heavy ? Q.launch : 0, forceCrit: a.ctr, color: '#ffb45e' })) n++; }
    J.roll += Q.roll * (Math.sin(a.dir) < 0 ? -1 : 1) * soft; if (n) { J.zoom = Math.max(J.zoom, (Q.fin ? .085 : .022) * soft); if (Q.fin) { J.blur = Math.max(J.blur, .55 * soft); A.stop(.10); A.slow(.10); } SFX.combo?.(a.step + 1); }
    if (Q.fin) { V.copy(P.pos).addScaledVector(new THREE.Vector3(Math.sin(a.dir), 0, Math.cos(a.dir)), 1); fx.groundSlam(V.clone(), 2.3, hot ? '#ff7a2a' : '#ffc27a'); A.shake(n ? .30 : .16); if (a.ctr && n) say(P.pos, '받아치기!', 1.35); }
  }
  const shots = [];

  /* ---------- 짐승 ---------- */
  const busy = e => e.ac && e.ac !== 'circle' && e.ac !== 'hurt' && e.ac !== 'stun', attackers = () => enemies.reduce((n, e) => n + (!e.dead && !e.boss && busy(e) && e.ac !== 'land' && e.ac !== 'enter' ? 1 : 0), 0);
  const set = (e, ac, st) => { e.ac = ac; e.at = 0; e.state = st || 'chase'; e.t = 9; }, calm = e => { e.tele?.cancel?.(); e.tele = null; e.ac = 'circle'; e.at = 0; e.hy = 0; e.q = null; e.inv = false; };
  const slide = (e, dx, dz) => { const x = e.pos.x + dx, z = e.pos.z + dz, r = e.r * .6; if (level.walkable(x, z, r)) { e.pos.x = x; e.pos.z = z; return true; } if (level.walkable(x, e.pos.z, r)) { e.pos.x = x; return false; } if (level.walkable(e.pos.x, z, r)) e.pos.z = z; return false; };
  function prowl(e, dt, R, v, far) {   // 둘레를 돌며 틈을 본다
    const d = dist(e.pos, P.pos), a = ang(P.pos, e.pos); if (d > far) { A.moveEnemy(e, P.pos, v * 1.75, dt); return d; }
    e.w ||= Math.random() < .5 ? 1 : -1; if (Math.random() < dt * .35) e.w *= -1; const rr = clamp((R - d) * 1.6, -1.5, 1.5), k = 1 / Math.hypot(1, rr), tx = Math.cos(a) * e.w, tz = -Math.sin(a) * e.w; if (!slide(e, (tx + Math.sin(a) * rr) * k * v * dt, (tz + Math.cos(a) * rr) * k * v * dt)) if (Math.random() < dt * 6) e.w *= -1; e.face = ang(e.pos, P.pos); return d;
  }
  const leapTo = (e, to, ac = 'leap') => { e.from = e.pos.clone(); e.to = to; e.hitP = false; set(e, ac, 'recover'); };
  const arcMove = (e, q, h) => { const k = clamp(q); e.pos.set(lerp(e.from.x, e.to.x, k), 0, lerp(e.from.z, e.to.z, k)); e.hy = Math.sin(k * Math.PI) * h; };
  const enter = (e, dt) => { e.inv = true; arcMove(e, e.at / .62, 1.9); e.face = ang(e.pos, P.pos); if (e.at >= .62) { e.inv = false; e.hy = 0; ev.dust?.(e.pos, 1); set(e, 'circle'); e.cd = rnd(.2, 1.2); } };
  const AI = {
    wolf(e, dt) {
      if (e.ac === 'enter') return enter(e, dt);
      if (e.ac === 'crouch') { e.face = ang(e.pos, P.pos); if (e.at >= .40) { const p = P.pos.clone().addScaledVector(P.vel, .22), dir = ang(e.pos, p), to = reachTo(e.pos, dir, Math.min(5.4, dist(e.pos, p) + .7)); leapTo(e, to); e.face = dir; e.tele = fx.tele.add({ t: 'circle', r: .95 }, p, null, .32, '#ff3a2a'); SFX.growl(rnd(1.2, 1.5)); } return; }
      if (e.ac === 'leap') { const q = e.at / .34; arcMove(e, q, 1.05); if (!e.hitP && q > .4 && dist(e.pos, P.pos) < .98) { e.hitP = true; e.tele = null; A.hurtPlayer(e.atk * 1.05, e, { kb: 2.4 }); } if (q >= 1) { e.hy = 0; e.tele = null; ev.dust?.(e.pos, .7); set(e, 'land', 'recover'); } return; }
      if (e.ac === 'land') { if (e.at >= .46) { calm(e); e.state = 'chase'; e.cd = rnd(1.0, 2.2); e.R = rnd(2.7, 3.8); } return; }
      const d = prowl(e, dt, e.R ||= rnd(2.7, 3.8), 3.1, 5.2); if (e.cd <= 0 && d < 5 && S.t - S.lastAtk > .30 && attackers() < 3 && open(e.pos, P.pos, .25)) { S.lastAtk = S.t; set(e, 'crouch', 'windup'); ev.glint?.(e); }
    },
    boar(e, dt) {
      if (e.ac === 'enter') return enter(e, dt);
      if (e.ac === 'scrape') { if (e.at < .42) { e.face = ang(e.pos, P.pos); if (e.tele && e.at > .05) e.dirC = e.face; } if (Math.random() < dt * 14) ev.dust?.(e.pos, .5); if (!e.tele && e.at >= .42) e.tele = fx.tele.add({ t: 'line', len: 8.5, w: 1.5 }, e.pos.clone(), e.face, .30, '#ff3a2a'); if (e.at >= .72) { e.tele = null; e.dirC = e.face; e.left = 9.5; e.hitP = false; set(e, 'charge', 'recover'); SFX.whoosh(); SFX.growl(.8); } return; }
      if (e.ac === 'charge') { const s = Math.min(e.left, 14.5 * dt), x = e.pos.x + Math.sin(e.dirC) * s, z = e.pos.z + Math.cos(e.dirC) * s; e.face = e.dirC; if (Math.random() < .5) ev.dust?.(e.pos, .8); if (!level.walkable(x, z, e.r * .6)) { calm(e); e.state = 'chase'; e.st.stun = 1.7; e.cd = 1; A.shake(.26); A.stop(.05); SFX.hit('stone', 1.6); ev.dust?.(e.pos, 1.8); say(e.pos, '쿵!', 1.2); return; } e.pos.x = x; e.pos.z = z; e.left -= s;
        if (!e.hitP && dist(e.pos, P.pos) < e.r + P.r + .42) { e.hitP = true; A.hurtPlayer(e.atk * 1.25, e, { kb: 7.5 }); } for (const o of enemies) if (o !== e && !o.dead && !o.boss && !o.reserve && !o.inv && kind(o) === 'wolf' && o.state !== 'dormant' && !(o.hy > .3) && dist(o.pos, e.pos) < 1.1 && S.t - (o.ran || -9) > 1) { o.ran = S.t; D.hurtEnemy(o, o.max * .4, { kb: 3.4, from: e.pos, launch: 4.2, noCrit: true, color: '#d8a070' }); }
        if (e.left <= 0) { calm(e); set(e, 'land', 'recover'); } return; }
      if (e.ac === 'gore') { if (e.at < .2) e.face = ang(e.pos, P.pos); if (e.at >= .46) { e.tele = null; fx.swing(e.pos, e.face, '#ff9a8a', 2, 'cleave'); SFX.whoosh(); slide(e, Math.sin(e.face) * .5, Math.cos(e.face) * .5); if (dist(e.pos, P.pos) < 2.1 + P.r && Math.abs(diff(e.face, ang(e.pos, P.pos))) < 1.1) A.hurtPlayer(e.atk * .9, e, { kb: 4 }); set(e, 'land', 'recover'); } return; }
      if (e.ac === 'land') { if (e.at >= .6) { calm(e); e.state = 'chase'; e.cd = rnd(1.2, 2.2); } return; }
      const d = prowl(e, dt, e.R ||= rnd(3.6, 5), 2.2, 7.5); if (e.cd > 0 || S.t - S.lastAtk < .4 || attackers() >= 3) return;
      if (d < 2.3) { S.lastAtk = S.t; set(e, 'gore', 'windup'); e.face = ang(e.pos, P.pos); e.tele = fx.tele.add({ t: 'cone', r: 2.2, a: 2.2 }, e.pos.clone(), e.face, .46, '#ff3a2a'); } else if (d < 8.5 && open(e.pos, P.pos, .4)) { S.lastAtk = S.t; set(e, 'scrape', 'windup'); ev.glint?.(e); SFX.growl(.62); }
    },
    alpha(e, dt) {
      const two = e.phase === 2, sp = two ? 1.2 : 1, q = e.q;
      if (e.ac === 'wind') {   // 예비 동작
        if (q.k !== 'charge' || e.at < q.w * .6) { if (q.k !== 'bite' || e.at < q.w * .7) e.face = ang(e.pos, P.pos); } if (!e.tele && !q.sh && e.at >= q.w * .35) { q.sh = true; const w = q.w - e.at; if (q.k === 'bite') e.tele = fx.tele.add({ t: 'cone', r: 3.6, a: 1.7 }, e.pos.clone(), e.face, w, '#ff3a2a'); if (q.k === 'tail') e.tele = fx.tele.add({ t: 'circle', r: 3.1 }, e.pos.clone(), null, w, '#ff3a2a'); if (q.k === 'charge') { e.dirC = e.face; e.tele = fx.tele.add({ t: 'line', len: 11, w: 1.9 }, e.pos.clone(), e.face, w, '#ff3a2a'); } } if (q.k === 'charge' && q.sh) e.face = e.dirC;
        if (e.at < q.w) return; e.tele = null; e.hitP = false;
        if (q.k === 'bite') { const to = reachTo(e.pos, e.face, clamp(dist(e.pos, P.pos) - .9, .3, 3.6)); leapTo(e, to, 'lunge'); SFX.whoosh(); SFX.growl(.9); } else if (q.k === 'pounce') { const p = P.pos.clone().addScaledVector(P.vel, .3), to = level.walkable(p.x, p.z, .5) ? p : P.pos.clone(); leapTo(e, to, 'sky'); e.tele = fx.tele.add({ t: 'circle', r: 2.8 }, to, null, .66 / sp, '#ff3a2a'); SFX.growl(.7); } else if (q.k === 'charge') { e.left = 11; set(e, 'charge', 'recover'); SFX.whoosh(); SFX.growl(.75); } else if (q.k === 'tail') { fx.swing(e.pos, e.face, '#ff9a8a', 3, 'cleave'); fx.shock(e.pos.clone(), 3, '#cfdcff'); A.shake(.18); SFX.swing('spin', true); if (dist(e.pos, P.pos) < 3.1 + P.r * .5) A.hurtPlayer(e.atk * .9, e, { kb: 6 }); rest(e, .5); } else if (q.k === 'howl') { deploy(5, two ? 4 : 3); rest(e, .4); } return; }
      if (e.ac === 'lunge') { arcMove(e, e.at / .15, .25); if (!e.hitP && dist(e.pos, P.pos) < 1.75) { e.hitP = true; A.hurtPlayer(e.atk * .85, e, { kb: 2.6 }); } if (e.at >= .2) { e.hy = 0; ev.dust?.(e.pos, 1); if (--q.n > 0) { q.w = .30 / sp; q.sh = false; set(e, 'wind', 'windup'); } else rest(e, .62); } return; }
      if (e.ac === 'sky') { const T = .66 / sp; arcMove(e, e.at / T, 3.0); if (e.at >= T) { e.hy = 0; e.tele = null; fx.groundSlam(e.pos.clone(), 2.8, '#cfdcff'); A.shake(.42); J.zoom = Math.max(J.zoom, .05 * soft); SFX.explosion(.7); ev.dust?.(e.pos, 2.4); if (dist(e.pos, P.pos) < 2.8 + P.r * .5) A.hurtPlayer(e.atk * 1.4, e, { kb: 7 }); rest(e, .8); } return; }
      if (e.ac === 'charge') { const s = Math.min(e.left, 19 * dt), x = e.pos.x + Math.sin(e.dirC) * s, z = e.pos.z + Math.cos(e.dirC) * s; e.face = e.dirC; if (Math.random() < .6) ev.dust?.(e.pos, 1.1); const ok = level.walkable(x, z, e.r * .6); if (ok) { e.pos.x = x; e.pos.z = z; } e.left = ok ? e.left - s : 0; if (!e.hitP && dist(e.pos, P.pos) < e.r + P.r + .45) { e.hitP = true; A.hurtPlayer(e.atk * 1.1, e, { kb: 6 }); } if (e.left <= 0) { if (!ok) A.shake(.2); if (--q.n > 0) { q.w = .34 / sp; q.sh = false; set(e, 'wind', 'windup'); } else rest(e, .85); } return; }
      if (e.ac === 'land') { if (e.at >= e.rest) { calm(e); e.state = 'chase'; e.cd = rnd(.35, .8) / sp; } return; }
      const d = prowl(e, dt, 3.6, two ? 4.2 : 3.4, 6.5); if (e.cd > 0) return; const list = two ? ['charge', 'bite', 'pounce', 'howl', 'bite', 'pounce', 'tail'] : ['bite', 'pounce', 'bite', 'charge']; let k = list[e.pattern++ % list.length]; if (d < 2.6 && Math.random() < .3) k = 'tail'; if (d > 5 && k === 'bite') k = 'pounce'; if (k === 'howl' && !waves.some(w => w.room === 5 && w.list.length)) k = 'pounce';
      e.q = { k, n: k === 'bite' ? 3 : k === 'charge' ? (two ? 3 : 2) : 1, w: { bite: .48, pounce: .46, charge: .58, tail: .46, howl: .95 }[k] / sp }; set(e, 'wind', 'windup'); if (k === 'howl') { SFX.breathe(); hud.feed('🐺 <b>흰갈기</b>가 무리를 부른다!'); } else ev.glint?.(e);
    } };
  const rest = (e, t) => { set(e, 'land', 'recover'); e.rest = t; };

  /* ---------- 무리: 숲에서 뛰쳐나온다 ---------- */
  function deploy(room, n) {
    const w = waves.find(w => w.room === room && w.list.length); if (!w) return 0; let k = 0; const a0 = Math.random() * 6.28; while (k < n && w.list.length) { const e = w.list.shift(); let to = null; for (let i = 0; i < 22 && !to; i++) { const a = a0 + k * 2.4 + i * .5, r = rnd(3.2, 5.4), x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r; if (level.walkable(x, z, .6)) to = new THREE.Vector3(x, 0, z); } to ||= P.pos.clone().add(new THREE.Vector3(.8, 0, -.8)); const a = ang(P.pos, to), from = to.clone().add(new THREE.Vector3(Math.sin(a) * 4.2, 0, Math.cos(a) * 4.2)); e.reserve = false; e.pos.copy(from); (e._prev ||= from.clone()).copy(from); leapTo(e, to, 'enter'); e.at = -k * .13; e.inv = true; k++; }
    if (k) { SFX.growl(1); SFX.hiss(); A.shake(.10); } return k;
  }
  function plan() { const n = {}; for (const e of enemies) if (!e.breakable && !e.boss && e.room >= 0) n[e.room] = (n[e.room] || 0) + 1; const add = (room, kinds) => { const at = enemies.find(e => e.room === room), list = []; for (const k of kinds) { const e = D.spawn(k, (at?.home || P.pos).clone(), room, { state: 'dormant' }); e.reserve = true; list.push(e); } waves.push({ room, list, on: false }); }; for (const r in n) if (+r > 0 && +r < 5 && n[r] >= 3) add(+r, +r % 2 ? ['minion', 'rogue', 'minion', 'minion', 'rogue'] : ['minion', 'warrior', 'rogue', 'minion', 'minion']); if (boss) add(boss.room, ['minion', 'minion', 'rogue', 'minion', 'minion', 'rogue', 'minion', 'rogue']); }

  const api = {
    P, S, J, ev, M, STEPS, plan, deploy, poiseK: .36, get stopK() { return P.act?.S?.fin ? 1 : .55; },
    player(dt) {
      M.buf -= dt; if (P.dodgeT > 0 || P.recall > 0) return; const want = M.left || M.buf > 0;
      if (want) { const t = pick(); if (t) { if (A.canAct()) attack(t); return; } if (M.left && (!P.act || P.act.done)) { if ((S.repath -= dt) <= 0) { S.repath = .1; if (P.act?.kind === 'combo' && P.act.t > P.act.hitAt + .08) { P.act = null; P.y = 0; } D.moveTo(mouse.world); } } if (P.target) M.chase = P.target; return; }
      const c = M.chase; if (c) { if (c.dead || c.gone) { M.chase = null; P.path = []; } else if (dist(c.pos, P.pos) - c.r < REACH - .4 && open(P.pos, c.pos, .2)) { if (A.canAct()) { attack(c); M.chase = null; } } else if (!P.act && (S.repath -= dt) <= 0) { S.repath = .15; D.moveTo(c.pos); } }
    },
    act(a) {
      const k = clamp(a.t / (a.hitAt * .92)), e = 1 - (1 - k) ** 2; if (a.t <= a.hitAt + .03 && a.dash > .02) { const x = lerp(a.start.x, a.to.x, e), z = lerp(a.start.z, a.to.z, e); if (level.walkable(x, z, P.r * .6)) { P.pos.x = x; P.pos.z = z; } }
      if (a.S.fin) P.y = a.t < a.hitAt ? Math.sin(Math.PI * Math.pow(clamp(a.t / a.hitAt), 1.25)) * 1.25 : 0; if (!a.sw && a.t >= a.hitAt - (a.S.fin ? .075 : .045)) { a.sw = true; ev.swing?.(a, S.hot > 0); } if (!a.done && a.t >= a.hitAt) { a.done = true; a.hitsDone = 1; strike(a); }
    },
    mul(e, o) { let m = 1; if (e.ac === 'leap' && e.hy > .12 && P.act?.kind === 'combo') { o.forceCrit = true; o.launch = 4.6; o.kb = 3; m = 1.6; e.ctr = true; } if (e.st.stun > 0 && (e.boss || kind(e) === 'boar')) m *= 1.55; return m; },
    hit(e, dmg, crit, o) {
      S.fightAt = S.t; if (e.breakable || o.quiet) return; if (S.hot <= 0) S.heat = Math.min(100, S.heat + (o.finisher ? 3.2 : 2)); const dir = o.from ? ang(o.from, e.pos) : P.face, big = o.finisher || crit; ev.ink?.(e, dir, big ? 1.5 : .8); ev.spark?.(e, dir, big ? 1.6 : .8);
      if (e.ctr) { e.ctr = false; say(e.pos, '쳐냈다!', 1.2); A.stop(.09); J.zoom = Math.max(J.zoom, .05 * soft); S.heat = Math.min(100, S.heat + 6); }
      if (e.boss) { if (e.st.stun > 0 && e.ac !== 'stun') { calm(e); e.ac = 'stun'; J.blur = Math.max(J.blur, .5 * soft); } return; } const tough = kind(e) === 'boar'; if (tough && !o.finisher && e.st.stun <= 0) return; calm(e); e.state = 'chase'; e.ac = 'hurt'; e.hitAnim = 0; e.flinch = tough ? .5 : .30; e.cd = Math.max(e.cd, rnd(.3, .8)); if (o.launch) { e.drag = 4.6; e.vel.multiplyScalar(1.15); e.dragT = .6; }
    },
    killed(e, o) { e.hy = 0; S.heat = S.hot > 0 ? S.heat : Math.min(100, S.heat + 4); if (e.boss) { J.blur = .9 * soft; J.zoom = .14 * soft; return; } const d = o.from ? ang(o.from, e.pos) : ang(P.pos, e.pos), v = o.finisher || o.launch ? 13 : 8.5; e.vel.set(Math.sin(d) * v, 0, Math.cos(d) * v); e.drag = 4.2; e.air = { t: 0, v: o.finisher || o.launch ? 4.6 : 3 }; e.spin = Math.sin(d) < 0 ? 1 : -1; bodies.push({ e, t: 0, hit: new Set([e]) }); },
    dodge() { S.dodgeAt = S.t; M.buf = 0; M.chase = null; P.y = 0; cds.dodge.max = .55; },
    dodged(from) { if (S.t - S.dodgeAt > .32) return S.t - S.perfAt < .6; if (S.t - S.perfAt < .9) return true; S.perfAt = S.t; S.focus = 1.6; S.heat = Math.min(100, S.heat + 16); cds.dodge.left = 0; A.slow(.42); J.blur = Math.max(J.blur, .8 * soft); J.zoom = Math.max(J.zoom, .07 * soft); say(P.pos, '간파!', 1.35); SFX.crit?.(1.1); ev.perfect?.(from); return true; },
    hurt(dmg) { S.fightAt = S.t; J.blur = Math.max(J.blur, clamp(dmg / P.max * 2.2, .15, .6) * soft); J.roll += (Math.random() < .5 ? .03 : -.03) * soft; },
    enemy(e, dt) {
      const st = e.st; if (e.state === 'wake' && !e.boss && e.t > .45) e.t = .45; if (st.freeze > 0 || e.state === 'wake' || e.state === 'intro') { if (busy(e)) calm(e); return false; } if (e.boss && e.phase === 1 && e.hp < e.max * .5 && !P.dead) { calm(e); A.bossPhase2(e); return true; }
      if (e.state === 'patrol') return false; if (st.stun > 0 && e.ac !== 'enter') { st.stun -= dt; if (e.ac !== 'stun') { calm(e); e.ac = 'stun'; } e.state = 'chase'; if (st.stun <= 0) calm(e); return true; } if (e.flinch > 0) { e.flinch -= dt; if (e.flinch <= 0) calm(e); return true; }
      e.cd -= dt; e.at = (e.at || 0) + dt; if (P.dead) { calm(e); e.state = 'chase'; return true; } S.fightAt = S.t; AI[kind(e)](e, dt); return true;
    },
    step(dt) {
      S.t += dt; S.focus -= dt; if (!P.act) P.y = 0; if (S.hot > 0) { S.hot -= dt; S.heat = Math.max(0, S.hot / HOT * 100); if (S.hot <= 0) S.heat = 0; } else if (S.heat >= 100) { S.hot = HOT; say(P.pos, '칼이 달아오른다!', 1.4); SFX.fire?.(); fx.nova(P.pos.clone(), 2.6, '#ff8a3c'); A.shake(.2); J.zoom = Math.max(J.zoom, .06 * soft); } else if (S.t - S.fightAt > 5) S.heat = Math.max(0, S.heat - dt * 4);
      for (const e of enemies) if (e.dragT > 0 && (e.dragT -= dt) <= 0) e.drag = null;
      for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; b.t += dt; if (b.t > .45 || b.e.vel.length() < 3) { bodies.splice(i, 1); continue; } for (const o of enemies) { if (b.hit.has(o) || o.dead || o.reserve || o.inv || o.breakable || o.state === 'dormant' || dist(o.pos, b.e.pos) > o.r + .55) continue; b.hit.add(o); D.hurtEnemy(o, L.atk * .55, { kb: 1.8, from: b.e.pos, noCrit: true, color: '#ffb45e' }); } }
      for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.t += dt; s.p.x += Math.sin(s.dir) * 16 * dt; s.p.z += Math.cos(s.dir) * 16 * dt; if (s.t > .34) { shots.splice(i, 1); continue; } for (const o of enemies) { if (s.hit.has(o) || o.dead || o.reserve || o.inv || o.state === 'dormant' || dist(o.pos, s.p) > o.r + 1.0) continue; s.hit.add(o); D.hurtEnemy(o, L.atk * .45, { kb: 1, from: P.pos, noCrit: true, color: '#ff8a3c' }); } }
      if ((S.wt = (S.wt || 0) - dt) <= 0) { S.wt = .25; for (const w of waves) { if (!w.list.length || (boss && w.room === boss.room)) continue; const L0 = enemies.filter(e => e.room === w.room && !e.breakable && !e.reserve), live = L0.filter(e => !e.dead); if (!w.on && L0.some(e => e.dead || (e.state !== 'dormant' && e.state !== 'patrol'))) w.on = true; if (w.on && live.length <= 2) deploy(w.room, w.list.length); }
        const f = S.t - S.fightAt < 5; if (f !== S.bgm) { S.bgm = f; playBgm(f ? 'battle' : null); } }
    },
    /* 화면: 흔들림·기울기는 그림 쪽에서 매 프레임 읽어 간다 */
    ease(dt) { const k = Math.exp(-dt * 9); J.roll *= k; J.zoom *= Math.exp(-dt * 7); J.blur *= Math.exp(-dt * 5.5); },
    off() { for (const k of EVS) removeEventListener(k, onPtr, true); removeEventListener('blur', blur); playBgm(null); }
  };
  return api;
}
