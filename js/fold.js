/* 특별 공정 — 룬 각인: 시작 룬에서 끝 룬까지 칸을 이어 회로를 새긴다.
   ✦ 마력석을 많이 지날수록 품질↑ · 바위 칸은 못 지나감 · 제한 시간 안에 끝 룬에 닿으면 성공.
   조작: 마우스로 끌기/클릭 · 터치로 끌기 · 방향키/WASD. 왔던 칸으로 되돌아가면 지워진다. */
import * as G from './game.js';
import { SFX } from './audio.js';

const W = 6, H = 5, TIME = 12000;
const key = (x, y) => x + ',' + y;

function makeBoard() {
  for (let tries = 0; tries < 50; tries++) {
    const sy = Math.floor(Math.random() * H);
    const path = [[0, sy]], seen = new Set([key(0, sy)]);
    let x = 0, y = sy, guard = 0;
    while (x < W - 1 && guard++ < 60) {
      const opts = [];
      const add = (dx, dy, w) => { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen.has(key(nx, ny))) for (let i = 0; i < w; i++) opts.push([nx, ny]); };
      add(1, 0, 2); add(0, 1, 2); add(0, -1, 2);
      if (!opts.length) break;
      [x, y] = opts[Math.floor(Math.random() * opts.length)];
      path.push([x, y]); seen.add(key(x, y));
    }
    if (x !== W - 1 || path.length < 7) continue;
    const goal = path[path.length - 1];
    const inner = path.slice(2, -1).sort(() => Math.random() - 0.5);
    const gems = new Set(inner.slice(0, 2).map(([a, b]) => key(a, b)));
    // 세 번째 마력석은 길 옆에 (돌아가야 먹을 수 있는 욕심 칸)
    const side = [];
    for (const [a, b] of path.slice(1, -1)) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const k = key(a + dx, b + dy); if (a + dx >= 0 && b + dy >= 0 && a + dx < W && b + dy < H && !seen.has(k)) side.push(k); }
    if (side.length) gems.add(side[Math.floor(Math.random() * side.length)]);
    const rocks = new Set();
    for (let a = 0; a < W; a++) for (let b = 0; b < H; b++) { const k = key(a, b); if (!seen.has(k) && !gems.has(k) && Math.random() < 0.38) rocks.add(k); }
    return { start: [0, sy], goal, gems, rocks };
  }
  return { start: [0, 2], goal: [W - 1, 2], gems: new Set([key(2, 2), key(3, 2)]), rocks: new Set() };
}

export function foldGame(itemName) {
  return new Promise(resolve => {
    const B = makeBoard();
    let path = [B.start], ended = false, t0 = 0, raf;
    const box = document.createElement('div'); box.className = 'runeMg';
    box.innerHTML = `
      <div class="fHead"><b>✨ 특별 공정 · 룬 각인</b><small>${itemName}</small>
        <div class="fStat"><span>✦ 마력석 <em class="gc">0</em>/${B.gems.size}</span><span>완성하면 품질 <em class="bq">+0%</em></span></div>
        <div class="bar"><i></i></div></div>
      <div class="rBoard" style="--w:${W};--h:${H}">${Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => {
        const k = key(x, y), c = B.rocks.has(k) ? 'rock' : B.gems.has(k) ? 'gem' : '';
        const s = x === B.start[0] && y === B.start[1] ? 'start' : x === B.goal[0] && y === B.goal[1] ? 'goal' : '';
        return `<div class="rc ${c} ${s}" data-x="${x}" data-y="${y}"><i></i></div>`;
      }).join('')).join('')}</div>
      <div class="hHint">시작 룬(주황)에서 끝 룬(파랑)까지 이어요 · 🖱️ 끌기/클릭 · <kbd>←↑↓→</kbd> · ✦를 많이 지날수록 품질↑ · 되돌아가면 지워져요</div>
      <div class="hChoice"></div>`;
    document.body.appendChild(box);
    const cell = (x, y) => box.querySelector(`.rc[data-x="${x}"][data-y="${y}"]`);
    const bar = box.querySelector('.bar i');
    const gemsOn = () => path.filter(([x, y]) => B.gems.has(key(x, y))).length;
    const bonusOf = (ok, g, timeK) => ok ? Math.min(0.6, 0.1 + 0.13 * g + (timeK > 0.5 ? 0.06 : 0)) : 0;
    function paint() {
      box.querySelectorAll('.rc').forEach(e => e.classList.remove('on', 'head'));
      path.forEach(([x, y], i) => { const e = cell(x, y); e.classList.add('on'); e.style.setProperty('--i', i); });
      const [hx, hy] = path[path.length - 1]; cell(hx, hy).classList.add('head');
      box.querySelector('.gc').textContent = gemsOn();
      box.querySelector('.bq').textContent = '+' + Math.round(bonusOf(true, gemsOn(), 1) * 100) + '%';
    }
    function step(x, y) {
      if (ended) return;
      if (!t0) { t0 = performance.now(); raf = requestAnimationFrame(loop); }
      const [hx, hy] = path[path.length - 1];
      if (Math.abs(x - hx) + Math.abs(y - hy) !== 1) return;
      const prev = path[path.length - 2];
      if (prev && prev[0] === x && prev[1] === y) { path.pop(); SFX.click(); paint(); return; }   // 되돌리기
      const k = key(x, y);
      if (x < 0 || y < 0 || x >= W || y >= H || B.rocks.has(k) || path.some(([a, b]) => a === x && b === y)) { const e = cell(x, y); if (e) { e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); } SFX.miss(); return; }
      path.push([x, y]);
      if (B.gems.has(k)) { SFX.perfect(); pop(x, y, '✦'); } else SFX.clank(0.5 + path.length * 0.02);
      paint();
      if (x === B.goal[0] && y === B.goal[1]) finish(true);
    }
    function pop(x, y, t) {
      const e = cell(x, y), r = e.getBoundingClientRect(), p = document.createElement('div');
      p.className = 'hpop crit'; p.textContent = t; p.style.left = (r.left + r.width / 2) + 'px'; p.style.top = r.top + 'px'; box.appendChild(p); setTimeout(() => p.remove(), 900);
    }
    function loop() {
      const k = 1 - (performance.now() - t0) / TIME;
      bar.style.width = Math.max(0, k * 100) + '%'; bar.parentElement.classList.toggle('low', k < 0.3);
      if (k <= 0) return finish(false);
      if (!ended) raf = requestAnimationFrame(loop);
    }
    // 입력: 키보드
    const onKey = e => {
      const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
      if (!d) return; e.preventDefault(); const [hx, hy] = path[path.length - 1]; step(hx + d[0], hy + d[1]);
    };
    addEventListener('keydown', onKey);
    // 입력: 마우스/터치 끌기 (지나간 칸을 차례로 잇는다)
    let down = false;
    const at = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rc'); return el ? [+el.dataset.x, +el.dataset.y] : null; };
    const board = box.querySelector('.rBoard');
    board.addEventListener('pointerdown', e => { down = true; board.setPointerCapture(e.pointerId); const c = at(e); if (c) step(...c); });
    board.addEventListener('pointermove', e => { if (!down) return; const c = at(e); if (c) step(...c); });
    board.addEventListener('pointerup', () => { down = false; });
    board.style.touchAction = 'none';
    paint();
    window.__rune = { B, step, st: () => ({ path: path.map(p => p.join(',')), ended }) };

    async function finish(ok) {
      if (ended) return; ended = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey);
      const g = gemsOn(), timeK = t0 ? 1 - (performance.now() - t0) / TIME : 1, bonus = bonusOf(ok, g, timeK);
      const stars = ok ? g : 0;
      G.recordFold(ok, stars);
      if (ok) { box.classList.add('win'); SFX.fanfare(); } else SFX.sad();
      await new Promise(r => setTimeout(r, 500));
      const c = box.querySelector('.hChoice');
      c.innerHTML = `<div class="hCard"><h3>${ok ? `✨ 각인 성공! ${'★'.repeat(g)}${'☆'.repeat(B.gems.size - g)}` : '⌛ 시간이 다 됐다…'}</h3>
        <p>${ok ? `마력석 ${g}개 · ${timeK > 0.5 ? '빠른 손놀림 보너스 · ' : ''}품질 <b class="up">+${Math.round(bonus * 100)}%</b>` : '각인 없이 그대로 담금질로 넘어가요'}</p>
        <div class="btns"><button class="btn primary" data-c="ok">담금질하러 가기</button></div></div>`;
      c.classList.add('on');
      await new Promise(res => { c.onclick = e => { if (e.target.closest('[data-c]')) { SFX.click(); res(); } }; });
      box.classList.add('end'); setTimeout(() => box.remove(), 400);
      resolve({ ok, stars, bonus });
    }
  });
}
