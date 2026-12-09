/* 던전 HUD (DOM): 생명·마나 구슬, 스킬 칸(재사용 대기), 보스 체력, 방 이름, 데미지 숫자(풀), 적 체력바, 전리품 이름표, 결과 카드.
   루트 #dg 는 body 바로 아래 position:fixed — 조상에 transform/filter/animation 없음 (고정 위치 함정 회피). */
import { skillSlots, hitOf } from './loadout.js';
import { GRADES } from '../data.js';
import { itemIcon } from '../world.js';
import * as G from '../game.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => G.fmt(Math.round(n));

export function createHud(L, h, { onSkill, onDodge, onPotion, onExit }) {
  const root = document.createElement('div'); root.id = 'dg'; if (h.cls) root.className = h.cls;
  const slots = skillSlots(L);
  const wName = L.w ? L.w.name : '낡은 망치';
  root.innerHTML = `
    <div class="dgView"></div>
    <div class="dgLayer dgLabels"></div><div class="dgLayer dgBars"></div><div class="dgLayer dgNums"></div><div class="dgCritFx"></div><div class="dgCombo"><b>0</b><small>HIT</small></div>
    <div class="dgTop"><div class="dgRoom"><b></b><small></small></div></div>
    <div class="dgBoss"><b></b><div class="bb"><i class="lag"></i><i class="cur"></i></div><small></small></div>
    <div class="dgGear">
      ${L.w ? `<img src="${itemIcon(L.w, 64)}" alt="">` : '<span class="ham">🔨</span>'}
      <div><b style="color:${L.w ? GRADES[L.w.g].color : '#e8dcc8'}">${esc(wName)}</b>
      <small>${L.weapon.cls} · ${L.metalTag || '맨손 망치'}${L.gemName ? ' · 💎' + L.gemName : ''}</small>
      <small class="dps">초당 피해 <em>${fmt(L.dps)}</em></small>
      ${L.aspects.map(a => `<small class="asp">✦ ${esc(a.name)}</small>`).join('')}</div>
    </div>
    <button class="dgExit btn xs" data-dg="exit" title="${h.exitTip || '귀환 (T) — 1.6초 집중, 맞으면 끊김'}">${h.exitLabel || '🌀 귀환'}</button>
    <canvas class="dgMap" width="168" height="168"></canvas>
    <div class="dgFeed"></div>
    <div class="dgBottom">
      <div class="orb hp"><i></i><span></span></div>
      <div class="dgSkills">
        ${slots.map(s => `<button class="sk ${s.lock ? 'lock' : ''}" data-sk="${s.key.toLowerCase()}" data-tip="${s.ab ? esc(`${s.ab.name} — ${s.ab.desc}${s.ab.dmg ? ` (피해 ${fmt(hitOf(L, s.ab))})` : ''}${s.ab.mana ? ` · 마나 ${s.ab.mana}` : ''} · ${s.ab.cd}초`) : esc(s.lock)}">
          <em>${s.ab ? s.ab.icon : '🔒'}</em><kbd>${s.key}</kbd><i class="cd"></i><span class="cdT"></span>${s.lock ? `<small>${s.lock}</small>` : ''}</button>`).join('')}
        <button class="sk dodge" data-sk="dodge" data-tip="구르기 — 잠깐 무적 (Space)"><em>💨</em><kbd>␣</kbd><i class="cd"></i></button>
        <button class="sk pot" data-sk="pot" data-tip="회복 물약 — 생명력 40% (1)"><em>🧪</em><kbd>1</kbd><b class="n"></b><i class="cd"></i></button>
      </div>
      <div class="orb mp"><i></i><span></span></div>
    </div>
    <div class="dgHint">${h.hint || `🖱️ 누르고 있기: 이동 · 적 클릭: 공격(누르고 있으면 연계) · <kbd>Shift</kbd>+클릭: 제자리 공격 · <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd> 기술 · <kbd>Space</kbd> 구르기 · <kbd>1</kbd> 물약 · <kbd>2</kbd>~<kbd>7</kbd> 마법 바꿔 쓰기(테스트) · <kbd>T</kbd> 귀환`}</div>
    <div class="dgEnd"></div>
    <div class="dgLoad"><div><b>${h.loadTitle || `${h.icon} ${esc(h.name)} — 지하 묘실`}</b><small>${h.loadSub || '횃불을 켜는 중…'}</small><i></i></div></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const view = $('.dgView'), nums = $('.dgNums'), bars = $('.dgBars'), labels = $('.dgLabels');
  const hpI = $('.orb.hp i'), hpS = $('.orb.hp span'), mpI = $('.orb.mp i'), mpS = $('.orb.mp span');
  const skBtn = {}; root.querySelectorAll('.sk').forEach(b => skBtn[b.dataset.sk] = b);
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-sk],[data-dg]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (b.dataset.dg === 'exit') return onExit();
    const k = b.dataset.sk;
    if (k === 'dodge') onDodge(); else if (k === 'pot') onPotion(); else onSkill(k);
  });

  /* --- 데미지 숫자: DOM 풀, 월드 좌표를 매 프레임 화면으로 투영 --- */
  const POOL = [], live = [];
  const getNum = () => { const e = POOL.pop() || document.createElement('div'); nums.appendChild(e); return e; };
  function num(pos, text, kind, scale = 1, o = {}) {
    const e = getNum(), big = o.critHit; e.className = 'dgNum ' + kind + (big ? ' critHit' : '');
    if (big) e.innerHTML = `<small>CRITICAL</small>${esc(text)}`; else e.textContent = text;
    e.style.fontSize = Math.round((big ? 40 : kind === 'crit' ? 30 : kind === 'hurt' ? 26 : 22) * scale) + 'px';
    let stack = 0; for (const n of live) if (n.t < 0.3 && n.pos.distanceToSquared(pos) < 4) stack++;   // 같은 자리에 겹치면 위로 쌓기
    live.push({ e, pos: pos.clone(), t: 0, sy: Math.min(stack, 6) * (big ? 34 : 22), dx: (Math.random() - 0.5) * (big ? 30 : 70) + (stack % 2 ? 1 : -1) * Math.min(stack, 4) * 14, life: big ? 1.35 : kind === 'crit' ? 1.15 : 0.85, big, rot: big ? (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 5) : 0 });
    if (live.length > 60) { const o = live.shift(); o.e.remove(); POOL.push(o.e); }
  }
  /* --- 적 체력바 (피해 입은 적만) --- */
  const barEls = new Map();
  function enemyBar(e) {
    let b = barEls.get(e);
    if (!b) { b = document.createElement('div'); b.className = 'dgEBar' + (e.elite ? ' elite' : ''); b.innerHTML = `${e.elite ? `<small>${esc(e.name)}</small>` : ''}<div><i class="lag"></i><i class="cur"></i></div>`; bars.appendChild(b); barEls.set(e, b); b._c = b.querySelector('.cur'); b._l = b.querySelector('.lag'); }
    return b;
  }
  function dropBar(e) { const b = barEls.get(e); if (b) { b.remove(); barEls.delete(e); } }
  /* --- 전리품 이름표 --- */
  function lootLabel(text, cls) { const d = document.createElement('div'); d.className = 'dgLootL ' + cls; d.textContent = text; labels.appendChild(d); return d; }
  function feed(html) { const f = $('.dgFeed'); const d = document.createElement('div'); d.innerHTML = html; f.prepend(d); setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3200); while (f.children.length > 6) f.lastChild.remove(); }

  let bossLag = 1;
  /* --- 미니맵: 지나온 칸만 밝혀지는 안개 지도 (카메라와 같은 방향: 위 = 북쪽(-z)) --- */
  const map = $('.dgMap'), mctx = map.getContext('2d'), seen = new Set(), base = document.createElement('canvas');
  base.width = map.width; base.height = map.height;
  let mapDirty = true, mapT = 0, mb = null;
  function drawMap(level, P, enemies, loots, portals) {
    if ((mapT = (mapT + 1) % 3)) return;                 // 3프레임에 한 번
    const T = 2.4, cells = level.cells;
    if (!mb) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const k of cells.keys()) { const [x, z] = k.split(',').map(Number); x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } mb = { x0, z0, w: x1 - x0 + 1, h: z1 - z0 + 1 }; mb.s = Math.min((map.width - 8) / mb.w, (map.height - 8) / mb.h); }
    const cx = Math.floor(P.pos.x / T), cz = Math.floor(P.pos.z / T);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = (cx + i) + ',' + (cz + j); if (cells.has(k) && !seen.has(k)) { seen.add(k); mapDirty = true; } }
    const X = x => 4 + (x / T - mb.x0) * mb.s, Z = z => 4 + (z / T - mb.z0) * mb.s;
    if (mapDirty) {
      mapDirty = false; const b = base.getContext('2d'); b.clearRect(0, 0, base.width, base.height);
      for (const k of seen) { const [x, z] = k.split(',').map(Number); const c = cells.get(k); b.fillStyle = c.col ? c.col : c.room === 5 ? 'rgba(150,90,200,.75)' : c.room >= 0 ? 'rgba(210,180,140,.7)' : 'rgba(170,150,120,.55)'; b.fillRect(4 + (x - mb.x0) * mb.s, 4 + (z - mb.z0) * mb.s, mb.s + 0.5, mb.s + 0.5); }
    }
    mctx.clearRect(0, 0, map.width, map.height); mctx.drawImage(base, 0, 0);
    for (const p of portals) { mctx.fillStyle = '#7ad8ff'; mctx.beginPath(); mctx.arc(X(p.pos.x), Z(p.pos.z), 3.5, 0, 7); mctx.fill(); }
    mctx.fillStyle = '#ffd166'; for (const l of loots) if (!l.picked && seen.has(Math.floor(l.pos.x / T) + ',' + Math.floor(l.pos.z / T))) mctx.fillRect(X(l.pos.x) - 1.5, Z(l.pos.z) - 1.5, 3, 3);
    for (const e of enemies) { if (e.dead || e.state === 'dormant' || Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) > 16) continue; mctx.fillStyle = e.breakable ? '#ffe08a' : e.boss ? '#c06aff' : '#ff4a3a'; mctx.beginPath(); mctx.arc(X(e.pos.x), Z(e.pos.z), e.boss ? 3.5 : 2.2, 0, 7); mctx.fill(); }
    // 플레이어 화살표
    const px = X(P.pos.x), pz = Z(P.pos.z), a = P.face; mctx.save(); mctx.translate(px, pz); mctx.rotate(-a + Math.PI);
    mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.beginPath(); mctx.moveTo(0, -5); mctx.lineTo(3.5, 4); mctx.lineTo(-3.5, 4); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
  }
  const api = {
    root, view, modal: false, minimap: drawMap,
    loaded() { $('.dgLoad').classList.add('off'); setTimeout(() => $('.dgLoad')?.remove(), 600); },
    room(name, sub) { $('.dgRoom b').textContent = name; $('.dgRoom small').textContent = sub; },
    boss(e) {
      const B = $('.dgBoss');
      if (!e) { B.classList.remove('on'); return; }
      B.classList.add('on'); $('.dgBoss b').textContent = e.name; const k = Math.max(0, e.hp / e.max);
      bossLag += (k - bossLag) * 0.04; if (bossLag < k) bossLag = k;
      $('.dgBoss .cur').style.width = k * 100 + '%'; $('.dgBoss .lag').style.width = bossLag * 100 + '%';
      $('.dgBoss small').textContent = e.phase === 2 ? '2페이즈 — 분노' : '';
      B.classList.toggle('p2', e.phase === 2);
    },
    vitals(P, L) {
      hpI.style.height = Math.max(0, P.hp / P.max) * 100 + '%'; hpS.textContent = `${Math.ceil(Math.max(0, P.hp))}`;
      mpI.style.height = Math.max(0, P.mp / L.mana) * 100 + '%'; mpS.textContent = `${Math.floor(P.mp)}`;
      root.classList.toggle('low', P.hp < P.max * 0.3);
      root.classList.toggle('ward', P.ward > 0);
    },
    cooldowns(cds, P, L) {
      for (const [k, b] of Object.entries(skBtn)) {
        const c = cds[k]; if (!c) continue;
        const left = Math.max(0, c.left), k01 = c.max ? left / c.max : 0;
        b.style.setProperty('--cd', (k01 * 360).toFixed(1) + 'deg');
        const t = b.querySelector('.cdT'); if (t) t.textContent = left > 0.05 && left >= 1 ? Math.ceil(left) : '';
        b.classList.toggle('ready', left <= 0 && !b.classList.contains('lock'));
        b.classList.toggle('nomana', !!c.mana && P.mp < c.mana);
      }
      skBtn.pot.querySelector('.n').textContent = P.pots;
      skBtn.pot.classList.toggle('lock', P.pots <= 0);
    },
    flashSkill(k) { const b = skBtn[k]; if (!b) return; b.classList.remove('fire'); void b.offsetWidth; b.classList.add('fire'); },
    num, enemyBar, dropBar, lootLabel, feed,
    /** 치명타 화면 연출: 섬광 + 집중선 */
    critFlash(power = 1) { const c = $('.dgCritFx'); c.style.setProperty('--p', Math.min(1, power).toFixed(2)); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); },
    /** 연타 카운터 */
    combo(n) { const c = $('.dgCombo'); if (n < 3) { c.classList.remove('on'); return; } c.querySelector('b').textContent = n; c.classList.add('on'); c.classList.toggle('hot', n >= 20); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); },
    /** 매 프레임: 숫자·체력바·이름표 투영 */
    frame(dt, project, enemies, loots) {
      for (let i = live.length - 1; i >= 0; i--) {
        const n = live[i]; n.t += dt; const k = n.t / n.life;
        if (k >= 1) { n.e.remove(); POOL.push(n.e); live.splice(i, 1); continue; }
        const s = project(n.pos); let pop, y, x, r = 0;
        if (n.big) {   // 치명타: 크게 쾅 박히고(3배→0.9) 튕긴 뒤 잠깐 머물렀다가 떠오름
          const a = n.t;
          pop = a < 0.07 ? 3 - a / 0.07 * 2.1 : a < 0.16 ? 0.9 + (a - 0.07) / 0.09 * 0.28 : a < 0.26 ? 1.18 - (a - 0.16) / 0.1 * 0.18 : 1;
          r = n.rot * Math.max(0, 1 - a / 0.2); x = s.x + n.dx * k; y = s.y - 56 - n.sy - Math.max(0, k - 0.45) * 120;
        } else {       // 일반: 톡 튀어 오르며 옆으로 포물선
          pop = k < 0.08 ? 1.7 - k / 0.08 * 0.85 : k < 0.18 ? 0.85 + (k - 0.08) / 0.1 * 0.15 : 1;
          x = s.x + n.dx * k; y = s.y - 40 - n.sy - (k * 150 - k * k * 90);
        }
        n.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(2)}) rotate(${r.toFixed(1)}deg)`;
        n.e.style.opacity = k > 0.75 ? ((1 - k) / 0.25).toFixed(2) : '1';
      }
      for (const e of enemies) {
        if (e.dead || e.boss || (e.hp >= e.max && !e.elite) || e.state === 'dormant') { if (barEls.has(e)) dropBar(e); continue; }
        const b = enemyBar(e), s = project(e.headPos);
        if (!s.vis) { b.style.display = 'none'; continue; }
        b.style.display = ''; b.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
        const k = Math.max(0, e.hp / e.max); e._lag = Math.max(k, (e._lag ?? 1) - dt * 0.6);
        b._c.style.width = k * 100 + '%'; b._l.style.width = e._lag * 100 + '%';
      }
      for (const l of loots) {
        if (!l.label) continue;
        const s = project(l.labelPos);
        l.label.style.display = s.vis ? '' : 'none';
        l.label.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
      }
    },
    end(html) { const E = $('.dgEnd'); E.innerHTML = `<div class="card">${html}</div>`; E.classList.add('on'); api.modal = true; return new Promise(res => { E.onclick = e => { const b = e.target.closest('[data-c]'); if (b) res(b.dataset.c); }; }); },
    confirm(html) { return api.end(html).then(c => { $('.dgEnd').classList.remove('on'); api.modal = false; return c; }); },
    dispose() { root.remove(); },
  };
  return api;
}
