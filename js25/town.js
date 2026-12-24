// 마을 광장: 누른 곳으로 걷고, 사람·가게·숲길을 누르면 다가가서 알아서 한다.
import * as THREE from 'three';
import { clamp, lerp } from './engine.js';
import { WHO, BPN, TALK, WARES } from './story.js';

const Z = -4.9, FX = .55, FZ = -8.6;   // 분수 자리
const STAND = { wanderer: [-2.55, -7.4, false], knight: [-1.95, -10.6, false], trader: [2.75, -7.5, true], merc: [2.45, -10.2, true] };
const who = V => ['wanderer', 'trader', ...(V.day > 0 || V.eve ? ['merc'] : []), ...(V.day > 1 ? ['knight'] : [])];
export const power = V => { const o = V.own; return Math.round((.7 + .6 * o.q) * (1 + .30 * o.t) * (1 + .15 * V.whet) * 100) / 100; };

export async function town(X, from = '') {
  X.fresh(); X.enter('town'); X.setScene('town'); const { S, rine, V, SFX, $ } = X, eve = !!V.eve; X.places.town.tone(eve ? [.50, .50, .74] : [1.20, 1.15, 1.12], eve ? 1 : 0); X.eve = eve;
  rine.setGear(null); [rine.x, rine.z] = from === 'forge' ? [-4.5, -9.2] : from === 'wood' ? [-3.1, Z] : [-.35, Z]; rine.flip = false; rine.play('idle'); X.hud(); X.save();
  const spots = [{ k: 'forge', x: -4.75, tz: -9.6, lx: -5.60, y: 3.15, z: -13.6, n: '대장간', act: forge }, { k: 'market', x: 4.45, tz: -7.6, lx: 5.35, y: 2.45, z: -8.6, n: '장터', act: market }, { k: 'wood', x: -3.35, tz: -5.0, lx: -3.95, y: 1.98, z: -5.5, n: '숲길', act: wood }];
  for (const n of who(V)) { const a = X.actorOf(n), [x, z, f] = STAND[n]; a.reset(); a.x = a.lx = x; a.z = z; a.flip = f; a.g.visible = a.s.visible = a.b.visible = true; a.play('idle'); spots.push({ k: n, x: x + (f ? -.85 : .85), tz: z + .12, lx: x, y: 1.98, z, n: WHO[n].name.split(' ').pop(), a, act: chat }); }
  const box = $('#spots'); box.innerHTML = ''; for (const s of spots) { s.e = document.createElement('div'); s.e.className = 'spot'; s.e.textContent = s.n; box.append(s.e); }
  let tx = null, tz = Z, goal = null, open = true, hold = 0, stuck = 0; const show = v => { open = v; box.classList.toggle('on', v); }, cam = (r = 2.2) => { const x = clamp(rine.x, -5, 5) * .30, z = clamp(rine.z + 4.9, -4.7, .7) * .30; S.shot([x, 1.72, 2.15 + z], [x * 1.08, 1.66, -5], 37, r); };
  cam(9); S.pos.copy(S.to.pos); S.aim.copy(S.to.aim); X.mode('town'); show(true); if (from !== 'wood') X.title(`${V.day + 1}일째 ${eve ? '저녁' : '아침'}`, eve ? '장사를 마쳤다' : ['화덕에 불을 지필 시간', '소문이 돈다', '이름난 손', '긴 줄', '기사의 대검'][V.day] || '화덕은 오늘도 뜨겁다'); if (!V.seen) setTimeout(() => X.place === 'town' && open && !V.seen && X.say('', '가고 싶은 곳을 누르기'), 2600);
  const pickAt = (x, y) => { let b = null, bd = innerHeight * .12; for (const s of spots) for (const h of [s.y, s.y - .55, s.y - 1.15]) { const p = S.toScreen(_v.set(s.lx, h, s.z)), d = Math.hypot((p.x - x) * .9, p.y - y); if (d < bd) { bd = d; b = s; } } return b; };
  const floor = f => { tx = clamp(f.x, -5, 5.2); tz = clamp(f.z, -11, -4.3); }, press = () => { if (!open) return; hold = 0; const m = X.mouse; goal = pickAt(m.x, m.y); const f = goal ? null : S.floor(m.x, m.y); if (goal) { tx = goal.x; tz = goal.tz; } else if (f) floor(f); V.seen = 1; X.say(''); SFX.click(); }; X.press(press);
  X.go = k => { goal = spots.find(s => s.k === k); tx = goal.x; tz = goal.tz; };
  X.loop(dt => {
    for (const s of spots) { const p = S.toScreen(_v.set(s.lx, s.y, s.z)); s.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; s.e.classList.toggle('near', s === goal || Math.hypot(rine.x - s.x, rine.z - s.tz) < .9); }
    if (!open) return false; cam();
    if (X.down && !goal) { hold += dt; if (hold > .18) { const f = S.floor(X.mouse.x, X.mouse.y); if (f) floor(f); } }
    if (tx !== null) { const d = tx - rine.x, e = tz - rine.z, D = Math.hypot(d, e), sp = X.has('feet') ? 3.7 : 3.1; if (D < sp * dt * 1.3 || (!goal && stuck > .4)) { tx = null; stuck = 0; rine.base('idle'); if (goal) { const g = goal; goal = null; run(g); } } else { if (Math.abs(d) > .12) rine.flip = d < 0; rine.base('walk'); rine.speed = sp / 1.75; const x0 = rine.x, z0 = rine.z; rine.x += d / D * sp * dt; rine.z += e / D * sp * dt;
      const u = (rine.x - FX) / 1.55, v = (rine.z - FZ) / .95, q = Math.hypot(u, v); if (q < 1) { const w = Math.atan2(v, u), gd = Math.atan2(tz - FZ, tx - FX); let t = gd - w; t = Math.atan2(Math.sin(t), Math.cos(t)); const n = w + Math.sign(t || 1) * sp * dt * .75; rine.x = FX + Math.cos(n) * 1.56; rine.z = FZ + Math.sin(n) * .96; }   // 분수는 돌아간다
      stuck = Math.hypot(rine.x - x0, rine.z - z0) < sp * dt * .3 ? stuck + dt : 0; } } else rine.base('idle');
    return false; });
  async function run(g) { show(false); X.say(''); rine.play('idle'); await g.act(g); if (X.place === 'town' && X.modeIs('town')) { X.press(press); show(true); } }
  async function chat(g) {
    const a = g.a; rine.flip = g.lx < rine.x; const f0 = a.flip; a.flip = rine.x < a.x; const mx = (rine.x + a.x) / 2; S.shot([mx, 1.62, a.z + 5.5], [mx, 1.36, a.z], 32, 2.4); X.bubble(a); a.nod(1, .07); let n = 0;
    const T = TALK[g.k], line = V.wolf && !V['t' + g.k] ? (V['t' + g.k] = 1, T.wolf) : T.day[(V.day * 2 + (eve ? 1 : 0)) % T.day.length]; X.talk(WHO[g.k].name, line); X.press(() => n++); await X.loop((d, e) => n && e > .45); X.talk(); X.bubble(null); a.flip = f0; await X.wait(.1);
  }
  async function forge() {
    const own = V.fang > 0, list = []; if (!eve && !own) return X.fade(() => X.openShop());
    list.push(eve ? ['쉬고 내일로', '하루를 마친다'] : ['가게 열기', '손님을 받는다']); if (own) list.push(['내 무기 만들기', `흰갈기의 송곳니 ${V.fang}개`]); list.push(['돌아서기', '']);
    const i = await X.list('대장간', `${V.own.n} · 힘 ${Math.round(power(V) * 100)}`, list); if (i === 0) return X.fade(eve ? () => { V.day++; V.eve = 0; town(X); } : () => X.openShop());
    if (own && i === 1) { const K = Object.keys(BPN), j = await X.list('무엇을 만들까', '송곳니 하나를 쓴다', [['단검', '빠르고 가볍다'], ['장검', '두루 알맞다'], ['세검', '빠르고 멀리 닿는다'], ['대검', '느리지만 묵직하다']]); return X.fade(() => X.openOwn(K[j])); }
  }
  async function market() {
    rine.flip = false; for (;;) { const sell = V.hide * 6 + V.tooth * 14, L2 = [[`전리품 팔기`, sell ? `가죽 ${V.hide} · 이빨 ${V.tooth}   +${sell} 골드` : '팔 것이 없다', !sell]];
      for (const w of WARES) { const lv = V[w.k], p = w.p[lv]; L2.push([w.n, p ? `${w.d}   ${p} 골드` : '다 갖췄다', !p || V.gold < p]); } L2.push(['돌아서기', '']);
      const i = await X.list('장터', `${V.gold} 골드`, L2); if (i === L2.length - 1) return; if (i === 0) { V.gold += sell; V.hide = V.tooth = 0; SFX.coin(8); } else { const w = WARES[i - 1]; V.gold -= w.p[V[w.k]]; V[w.k]++; SFX.reveal(1); } X.hud(); X.save(); }
  }
  async function wood() { if (V.hunt === V.day + 1) { X.say('', '오늘은 이미 다녀왔다. 내일 다시 가자'); await X.wait(1.6); X.say(''); return; } return X.fade(() => X.openHunt()); }
}
const _v = new THREE.Vector3();