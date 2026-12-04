/* 광산 채굴 미니게임: 바위의 빛나는 약점을 때려 빨리 깨고, 깰수록 더 깊이 내려간다 */
import * as G from './game.js';
import { SFX, pushScene, popScene } from './audio.js';
import { FXUI } from './fx.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHAPES = [
  'polygon(12% 30%,30% 8%,62% 4%,86% 20%,96% 52%,84% 86%,52% 98%,18% 88%,3% 60%)',
  'polygon(8% 44%,24% 14%,52% 6%,80% 12%,97% 40%,90% 78%,64% 96%,28% 94%,6% 74%)',
  'polygon(16% 22%,44% 4%,74% 10%,94% 34%,92% 70%,70% 94%,34% 96%,10% 78%,4% 48%)',
];

function pop(box, text, cls, x, y) {
  const e = document.createElement('div'); e.className = 'hpop ' + cls; e.textContent = text;
  e.style.left = x + 'px'; e.style.top = y + 'px'; box.appendChild(e);
  setTimeout(() => e.remove(), 1100);
}

export function mineGame(v) {
  return new Promise(resolve => {
    pushScene('mine');
    const M = S0().mines[v.id];
    let depth = Math.floor((M?.best || 0) / 2), rocks = 0, combo = 0, bestCombo = 0, ended = false;
    let T = 15000, t0 = performance.now(), bonus = 0;
    const got = {};
    const box = document.createElement('div'); box.className = 'mineMg';
    box.style.setProperty('--b1', v.bg[0]); box.style.setProperty('--b2', v.bg[1]);
    box.style.setProperty('--r1', v.rock[0]); box.style.setProperty('--r2', v.rock[1]);
    box.innerHTML = `
      <div class="mHead"><b>${v.icon} ${esc(v.name)}</b><span class="mDepth">깊이 <em>${depth}</em></span><span class="mCombo"></span><div class="bar"><i></i></div></div>
      <div class="rocks"></div>
      <div class="mGot"></div>
      <div class="hHint">✨ 빛나는 약점을 때리면 세게 깨져요 · 연속으로 맞히면 콤보 · 바위를 깨면 시간 +0.4초</div>
      <div class="hChoice"></div>`;
    document.body.appendChild(box);
    const rocksEl = box.querySelector('.rocks'), bar = box.querySelector('.mHead .bar i'), comboEl = box.querySelector('.mCombo'), depthEl = box.querySelector('.mDepth em');

    const showGot = () => { box.querySelector('.mGot').innerHTML = Object.entries(got).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} ${G.fmt(n)}</span>`).join(''); };
    const setCombo = () => { comboEl.innerHTML = combo >= 2 ? `🔥 콤보 ${combo}${combo >= 5 ? ' · 약점 피해 ↑' : ''}` : ''; comboEl.classList.toggle('hot', combo >= 5); };

    function placeWeak(r) {
      const w = r.querySelector('.weak');
      const a = Math.random() * Math.PI * 2, d = 0.12 + Math.random() * 0.22;
      w.style.left = (50 + Math.cos(a) * d * 100) + '%'; w.style.top = (52 + Math.sin(a) * d * 90) + '%';
      w.classList.remove('in'); void w.offsetWidth; w.classList.add('in');
    }
    function makeRock(slot) {
      const ore = G.rollOre(v, depth);
      const hp = Math.round(G.rockHp(depth) * (ore.gem ? 1.5 : 1));
      const r = document.createElement('div');
      r.className = 'rock' + (ore.gem ? ' gem' : ''); r.style.setProperty('--oc', ore.c); r.style.clipPath = '';
      r.innerHTML = `<div class="stone" style="clip-path:${SHAPES[Math.floor(Math.random() * SHAPES.length)]}">${Array.from({ length: ore.gem ? 4 : 6 }, () => `<i class="fleck" style="left:${15 + Math.random() * 70}%;top:${15 + Math.random() * 70}%;--s:${0.6 + Math.random() * 0.8}"></i>`).join('')}<div class="crack"></div></div>
        <button class="weak" aria-label="약점"></button><div class="pips"></div><small class="oreName">${ore.gem ? '✨ ' : ''}${G.lootName(ore.k)}</small>`;
      r._ore = ore; r._hp = hp; r._max = hp;
      const pips = () => { r.querySelector('.pips').innerHTML = `<i style="width:${r._hp / r._max * 100}%"></i>`; r.querySelector('.crack').style.opacity = 1 - r._hp / r._max; };
      pips(); r._pips = pips;
      if (slot) rocksEl.replaceChild(r, slot); else rocksEl.appendChild(r);
      placeWeak(r);
      return r;
    }
    function hit(r, weak, ev) {
      if (ended || r._dead) return;
      const x = ev.clientX, y = ev.clientY;
      let dmg;
      if (weak) { combo++; bestCombo = Math.max(bestCombo, combo); dmg = combo >= 5 ? 4 : 3; pop(box, combo >= 5 ? '쩡!!' : '쩡!', 'crit', x, y); SFX.clank(1.2); placeWeak(r); }
      else { combo = 0; dmg = 1; pop(box, '탁', 'weak', x, y); SFX.clank(0.6); }
      setCombo();
      if (weak) FXUI.impact(x, y, combo >= 5 ? 0.85 : 0.55, r._ore.c); else FXUI.hit(x, y, '#e8d8c0', 6);
      r._hp -= dmg; r._pips();
      r.classList.remove('hit'); void r.offsetWidth; r.classList.add('hit');
      if (r._hp <= 0) breakRock(r, x, y);
    }
    function breakRock(r, x, y) {
      r._dead = true; rocks++; depth++; depthEl.textContent = depth;
      const o = r._ore, mult = 1 + Math.floor(combo / 5) * 0.5, n = Math.max(1, Math.round(o.n * mult));
      got[o.k] = (got[o.k] || 0) + n; showGot();
      pop(box, `+${n} ${G.lootName(o.k)}`, o.gem ? 'crit' : 'gain', x, y - 40);
      if (o.gem) { SFX.perfect(); SFX.fanfare(); } else SFX.good();
      T = Math.min(T + 400, 24000);      // 깰 때마다 시간 조금 (최대 24초)
      r.classList.add('broke');
      { const b = r.getBoundingClientRect(); FXUI.rockBreak(b.x + b.width / 2, b.y + b.height / 2, '#a8a096', !!o.gem); if (o.gem) FXUI.sparkle(b.x + b.width / 2, b.y + b.height / 2, o.c || '#9fe8ff', 14, 0.4); }
      setTimeout(() => { if (!ended) makeRock(r); }, 260);
    }
    rocksEl.addEventListener('pointerdown', e => {
      const r = e.target.closest('.rock'); if (!r) return;
      e.preventDefault();
      hit(r, !!e.target.closest('.weak'), e);
    });
    for (let i = 0; i < 3; i++) makeRock();
    setCombo();

    let raf;
    const loop = () => {
      const left = T - (performance.now() - t0);
      bar.style.width = Math.max(0, left / T * 100) + '%';
      bar.parentElement.classList.toggle('low', left < 4000);
      if (left <= 0) return finish();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    async function finish() {
      ended = true; cancelAnimationFrame(raf); box.classList.add('done');
      SFX.fanfare();
      const c = box.querySelector('.hChoice');
      c.innerHTML = `<div class="hCard"><h3>⛏️ 채굴 끝!</h3><p>바위 ${rocks}개 · 깊이 <b>${depth}</b>${depth > (M?.best || 0) ? ' <span class="up">최고 기록!</span>' : ''} · 최고 콤보 ${bestCombo}</p>
        <div class="lootList">${Object.entries(got).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} <b>${G.fmt(n)}</b></span>`).join('') || '<small>건진 게 없다</small>'}</div>
        <div class="btns"><button class="btn primary" data-c="ok">대장간으로</button></div></div>`;
      c.classList.add('on');
      await new Promise(res => { c.onclick = e => { if (e.target.closest('[data-c]')) { SFX.click(); res(); } }; });
      box.classList.add('end'); setTimeout(() => box.remove(), 400);
      popScene('mine'); resolve({ got, rocks, depth, combo: bestCombo });
    }
  });
}
const S0 = () => G.S;
