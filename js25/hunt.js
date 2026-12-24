// 숲 사냥터: 길을 따라 셋, 달빛 공터에서 우두머리 하나. 조작은 대장간과 같다 — 누르고 있다가 금빛에서 놓기.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './engine.js';
import { Beast, BEAST } from './beast.js';
import { loadRig } from './rig.js';
import { power, town } from './town.js';
/* t 힘 모으는 시간, d 힘, r 닿는 거리 */
const ARMS = { dagger: { t: .62, d: 7.6, r: .92 }, sword: { t: .80, d: 10.4, r: 1.18 }, rapier: { t: .70, d: 9.2, r: 1.30, c: 'thrust' }, great: { t: 1.12, d: 16.5, r: 1.36 } };
const Z = -4.7, herd = {}, _v = new THREE.Vector3();
async function beast(X, k) { const b = herd[k] ||= new Beast(X.S, await loadRig(`assets/2d/${k}/`), k); b.al = 1; b.pz = 'idle'; b.fl = 0; b.z = Z - .05; b.g.visible = b.s.visible = b.b.visible = true; return b; }
const hide = b => { b.g.visible = b.s.visible = b.b.visible = false; };

export async function hunt(X) {
  X.fresh(); const { S, P, rine, V, SFX, R, wait, loop } = X, A = ARMS[V.own.bp], pw = power(V), cut = A.c || 'slash', grow = 1 + .32 * V.wolf; X.mode('hunt'); X.setScene('field'); let hp = 3 + V.herb, max = hp, combo = 0, foe = null; const got = { gold: 0, hide: 0, tooth: 0, fang: 0 };
  X.enter('wood'); X.places.wood.tone([1.22, 1.18, 1.14], 0); rine.setGear(X.GEAR[V.own.bp]); rine.z = Z; rine.x = -7.0; rine.flip = false; rine.mood = null; X.hearts(hp, max); X.hud();
  const cam = (x, r = 2.4, k = 0) => S.shot([x * .8, 1.62 - k * .1, 1.95 - k * .55], [x * .985 + .12, 1.44, -4.7], 35, r); cam(-6.0, 9); S.pos.copy(S.to.pos); S.aim.copy(S.to.aim); X.title('뒷산 숲', V.wolf ? '발자국이 더 깊어졌다' : '늑대 울음이 들린다');
  const march = async x => { rine.play('march'); rine.speed = 1.5; await loop(dt => { rine.x = Math.min(x, rine.x + 2.05 * dt); cam(rine.x + .8); return rine.x >= x; }); rine.play('guard'); };
  X.foe = () => foe;

  /* 한 마리와 겨루기. 이기면 true */
  async function fight(b, x, intro) {
    const d = b.d, full = d.hp * (d.boss ? 1 + .30 * V.wolf : grow), home = x; foe = b; b.hp = full; b.full = full; b.show = 1; b.bar = 0; b.x = b.lx = x + 3.4; b.flip = false; b.walk = 1; const stand = x - A.r - (d.boss ? .95 : .72);
    const m = march(stand); SFX.whoosh(); if (intro) await intro(b, x); else await loop(dt => { b.x = Math.max(x, b.x - 2.5 * dt); return b.x <= x; }); b.walk = 0; await m; const mid = (stand + x) / 2 + .08; cam(mid, 2.6, d.boss ? 0 : .6); b.bar = 1;
    let ch = 0, up = 1, rest = 0, st = 'ready', fs = 'idle', ft = R(1.5, .9), hits = 0, won = false, lost = false, press = false; const lo = X.has('eye') ? .62 : .74, ring = { p: new THREE.Vector3(stand + .62, 1.86, Z), r: 118, a0: 1.16, a1: 1.84, v: 0, lo, hi: 1 }; X.say(V.huntSeen ? '' : d.n, V.huntSeen ? '' : '누르고 있다가 금빛에서 놓기 · 덤벼들 때 치면 받아친다');
    const front = () => b.x - (d.x0 - d.mouth[0]) / d.m * .55, at = () => _v.set(front(), (d.y0 - d.mouth[1]) / d.m * .92, Z + .1);
    const strike = () => {                                    // 칼이 닿는 순간
      const ok = ch >= lo, tap = ch < .3, back = (fs === 'wind' || fs === 'lunge') && (d.boss ? ok : !tap), keep = fs !== 'idle' && fs !== 'hit' && !back, k = ok ? 1 : .30 + .45 * ch, dmg = A.d * pw * k * (back ? 1.5 : 1) * (1 + .05 * Math.min(6, combo)); combo = ok ? combo + 1 : 0; hits++; b.hp -= dmg; const p = at().clone(), q = ok ? (back ? 1.15 : 1) : .35 + .4 * ch, dead = b.hp <= 0;
      b.fl = .35 + .5 * q; rest = fs === 'idle' ? ft : 0; if (!keep || dead) { b.pz = 'hit'; fs = 'hit'; ft = back ? .85 : dead ? 9 : .26; b.x += .05 + .10 * q; }   // 덤벼드는 중에는 힘을 모은 한 번만 통한다
      X.hit(dead ? .16 : ok ? (back ? .12 : .08) : .03, q * .8, p); S.sh = 1 + 3.4 * q; S.kick = .012 + .022 * q; S.jolt(.10 + .22 * q); S.focus(p, .35 + .45 * q, 30); loop((_, e) => e > .15).then(() => S.focus(null, 0, 4));
      SFX.hit(d === BEAST.wolf ? 'flesh' : 'heavy', .5 + q * .8); if (back || dead) document.querySelectorAll('.pop.w').forEach(e => e.remove()); if (ok) SFX.crit(back || dead ? 1.4 : .5); X.pop(back ? '받아치기' : ok ? (combo > 1 ? `완벽 ${combo}` : '완벽') : tap ? '톡' : '좋다', ok || back ? 'p' : 'o', _v.set(p.x - .30, p.y + .52, Z));
      for (let i = 0; i < 8 + q * 22; i++) { const a = R(1.1, -.9), v = R(3.4, .8) * q; P.add({ x: p.x + R(.08, -.08), y: p.y + R(.10, -.10), z: Z + .12, vx: Math.cos(a) * v, vy: Math.sin(a) * v + .5, vz: R(.6, -.2), g: 4.2, dr: 1.6, s: R(.016, .006), st: .036, life: R(.55, .2), c: [1.2, .92, .56] }); }
      for (let i = 0; i < 4 + q * 9; i++) P.add({ x: p.x + R(.2, -.05), y: p.y + R(.16, -.16), z: Z + .14, vx: R(1.7, .2), vy: R(1.5, .2), vz: R(.3, -.2), g: 1.7, dr: 2.2, fl: .8, s: R(.026, .012), st: .02, life: R(1.1, .5), nc: true, c: d.fur, a: .9 }); if (cut === 'thrust') p.y = 1.16; X.slash(p, q, cut === 'thrust');
    };
    const hurt = () => { hp--; combo = 0; ch = 0; X.hearts(hp, max); b.pz = 'bite'; st = 'hurt'; rine.play('hurt', { loop: false }); rine.x = stand - .16; X.hit(.09, .5, _v.set(rine.x + .1, 1.1, Z)); S.sh = 4; S.jolt(.4); SFX.hit('flesh', 1); SFX.miss(); X.red(); X.pop('윽', 'm', _v.set(stand, 1.95, Z)); if (hp <= 0) lost = true; };
    X.press(() => { press = true; });
    await loop((dt, e) => {
      // 짐승: 노려봄 → 웅크림(눈빛) → 덤벼듦 → 물러남
      ft -= dt; b.bar = Math.min(1, b.bar + dt * 3); b.show += (Math.max(0, b.hp / full) - b.show) * Math.min(1, dt * 9);
      if (fs === 'idle') { b.pz = 'idle'; b.walk = Math.abs(b.x - home) > .03 ? .8 : 0; b.x += clamp(home - b.x, -1.6 * dt, 1.6 * dt); if (ft <= 0 && !won && !lost) { fs = 'wind'; ft = d.wind; b.pz = 'wind'; b.walk = 0; SFX.growl(d.boss ? .7 : 1); X.pop('온다', 'w', _v.set(b.x - .1, (d.y0 - 60) / d.m + .60, Z)); } }
      else if (fs === 'wind') { b.x += dt * .16; const p = b.pt(d.eye); if (Math.random() < dt * 40) P.add({ x: p.x, y: p.y, z: Z + .1, vx: R(.12, -.12), vy: R(.3, .05), s: R(.022, .010), life: .32, c: d.boss ? [1.3, .5, .2] : [1.2, .8, .25] }); if (ft <= 0) { fs = 'lunge'; ft = .24; b.pz = 'lunge'; b.fx = b.x; SFX.swing('slam', d.boss); } }
      else if (fs === 'lunge') { const k = 1 - Math.max(0, ft) / .24; b.x = lerp(b.fx, stand + (d.boss ? 1.18 : .86), k * k); if (ft <= 0) { hurt(); fs = 'back'; ft = .42; } }
      else if (fs === 'back') { if (ft <= 0) { fs = 'idle'; ft = R(d.cd[1], d.cd[0]); } }
      else if (fs === 'hit') { if (b.hp <= 0) { won = true; } else if (ft < .55 && ft > 0 && b.pz === 'hit') b.pz = 'stun'; if (ft <= 0) { fs = 'idle'; ft = rest > 0 ? Math.max(.12, rest) : R(d.cd[1], d.cd[0]) * .7; } }
      // 라인: 누르면 들고, 놓으면 벤다
      if (st === 'ready') { if (X.down) { st = 'up'; ch = 0; up = 1; rine.play(cut, { loop: false, speed: 0 }); rine.f = 0; } else if (press) { st = 'up'; ch = .02; up = 1; rine.play(cut, { loop: false, speed: 0 }); } }
      else if (st === 'up') { if (X.down) { const c0 = ch; ch += up * dt / A.t; if (ch >= 1) { ch = 1; up = -1; } else if (up < 0 && ch < .5) up = 1; if (c0 < lo && ch >= lo) { SFX.ready(); ring.hot = 1; } S.focus(_v.set(stand + .5, 1.2, Z), ch * .22, 5); } else { st = 'cut'; rine.trP = clamp(ch * 1.2, .3, 1); SFX.swing(cut === 'thrust' ? 'stab' : 'cleave', V.own.bp === 'great'); rine.speed = 1; rine.play(cut, { loop: false, from: Math.max(6, rine.f), to: 11, speed: 1.9, done: () => { if (st !== 'cut') return; strike(); st = 'end'; rine.play(cut, { loop: false, from: 11, speed: 1.5 }); } }); }
        if (st === 'up') { const tf = 7.6 * Math.sin(Math.min(1, ch / .85) * Math.PI / 2); rine.f += (tf - rine.f) * Math.min(1, dt * 18); rine.speed = 0; } }
      else if (st === 'end') { if (rine.f > (X.down ? 14.2 : 19.5)) { st = 'ready'; if (!X.down) rine.play('guard'); } }
      else if (st === 'hurt') { rine.x += (stand - rine.x) * Math.min(1, dt * 5); if (rine.f >= 11 && !lost) { rine.x = stand; st = 'ready'; rine.play('guard'); } }
      press = false; X.ring(st === 'up' ? ring : null); ring.v = ch; return (won && e > .2) || (lost && st === 'hurt' && rine.f >= 11); });
    X.ring(null); X.press(null); V.huntSeen = 1; X.say('');
    if (lost) { b.pz = 'roar'; b.bar = 0; return false; }
    // 쓰러짐: 주저앉고 빛가루로 흩어진다
    b.pz = 'dead'; b.bar = 0; SFX.kill(!!d.boss); await wait(.35); await loop((dt, e) => { b.al = 1 - smooth(.25, 1.1, e); if (Math.random() < dt * 90) P.add({ x: b.x + R(.8, -.7), y: R(.8, .05), z: Z + .1, vx: R(.1, -.1), vy: R(.7, .2), fl: .4, s: R(.014, .006), life: R(1.5, .7), c: d.boss ? [1.1, 1.0, .9] : [.9, .85, .6], tw: 9 }); return e > 1.15; }); hide(b); foe = null; loot(b.name, x); rine.play('cheer', { loop: false }); rine.glint(); await wait(.95); return true;
  }
  function loot(k, x) { const L = k === 'alpha' ? { gold: 60 + 20 * V.wolf, tooth: 3, hide: 3, fang: 1 } : k === 'boar' ? { gold: 8, hide: 2 + (Math.random() < .5 ? 1 : 0) } : { gold: 5, hide: 1, tooth: Math.random() < .7 ? 1 : 0 }; for (const q in L) got[q] += L[q]; SFX.coin(4); const T = [L.fang && '흰갈기의 송곳니', L.hide && `가죽 ${L.hide}`, L.tooth && `이빨 ${L.tooth}`].filter(Boolean); T.forEach((t, i) => setTimeout(() => X.pop(t, L.fang && !i ? 'p' : 'g', new THREE.Vector3(x - .2, 1.35 - i * .26, Z)), i * 260)); }
  const out = async win => { X.ring(null); X.press(null); V.hunt = V.day + 1; V.gold += got.gold; V.hide += got.hide; V.tooth += got.tooth; V.fang += got.fang; if (win) V.wolf++; X.save(); if (win) SFX.fanfare(); else SFX.sad(); const rows = [['골드', got.gold], ['가죽', got.hide], ['이빨', got.tooth], ['흰갈기의 송곳니', got.fang]].filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
    await X.card(`<div class="wide"><small>${win ? '숲이 조용해졌다' : '숨을 고르러 돌아간다'}</small><h2>${win ? '흰갈기를 쓰러뜨렸다' : '오늘은 여기까지'}</h2><dl>${rows || '<dt>얻은 것</dt><dd>없음</dd>'}</dl>${win && got.fang ? '<p>송곳니로 대장간에서 내 무기를 만들 수 있다</p>' : ''}<button>마을로</button></div>`); X.popScene('battle'); X.popScene('field'); X.hearts(0, 0); if (foe) hide(foe); foe = null; X.foe = null; X.fade(() => town(X, 'wood')); };
  const fall = async () => { rine.play('sorry', { loop: false }); await wait(.9); return out(false); };

  await wait(.5); for (const [k, x] of [['wolf', -3.4], ['boar', .4], ['wolf', 4.2]]) { const b = await beast(X, k); if (!await fight(b, x)) return fall(); }
  await march(6.6); await X.fadeP(async () => { X.enter('den'); X.places.den.tone([1.15, 1.15, 1.18], 0); rine.x = -2.6; rine.flip = false; cam(-1.8, 9); S.pos.copy(S.to.pos); S.aim.copy(S.to.aim); }); X.pushScene('battle');
  const boss = await beast(X, 'alpha'); if (!await fight(boss, 1.35, async (b, x) => {
    b.x = b.lx = x + 3.2; b.walk = .7; await loop(dt => { b.x = Math.max(x, b.x - 1.55 * dt); return b.x <= x; }); b.walk = 0; await loop(() => rine.k === 'guard'); S.shot([x - .5, 1.35, -.6], [x - .55, 1.35, -5], 33, 2.6); await wait(.55); b.pz = 'roar'; SFX.breathe(); S.sh = 6; X.title('흰갈기', '숲의 우두머리'); for (let i = 0; i < 14; i++) P.add({ kind: 1, x: x - 1.0 + R(.3, -.3), y: 1.0 + R(.2, -.2), z: Z + .2, vx: R(-.6, -1.6), vy: R(.3, -.1), dr: 1.6, s: R(.22, .10), gr: .4, vr: R(.5, -.5), r: R(6), life: R(1.4, .8), a: .16, c: [.75, .82, .95] }); await loop((dt, e) => { S.sh = Math.max(S.sh, 3 * (1 - e)); return e > 1.3; }); b.pz = 'idle'; })) return fall();
  return out(true);
}