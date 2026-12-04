/* 특별 공정 — 접쇠 단련: 같은 겹끼리 밀어 합치면 두 배로 접힌다 (2겹 → 4겹 → … → 1024겹).
   망치질 횟수가 정해져 있고, 한 번에 두 번 이상 접으면 '연속 접기'로 망치질 +1. */
import * as G from './game.js';
import { SFX } from './audio.js';

const N = 4;
const COLORS = { 2: '#f3e2c8', 4: '#f0cfa0', 8: '#f4b070', 16: '#f59050', 32: '#f26a3c', 64: '#e8452e', 128: '#ffd24a', 256: '#ffc020', 512: '#ffa800', 1024: '#7fd8ff', 2048: '#c890ff' };

export function foldGame(itemName, moves0 = 24) {
  return new Promise(resolve => {
    let grid = Array.from({ length: N }, () => Array(N).fill(null));
    let id = 0, moves = moves0, best = 2, folds = 0, ended = false;
    const box = document.createElement('div'); box.className = 'foldMg';
    box.innerHTML = `
      <div class="fHead"><b>✨ 특별 공정 · 접쇠 단련</b><small>${itemName}</small>
        <div class="fStat"><span>🔨 남은 망치질 <em class="mv">${moves}</em></span><span>최고 <em class="bs">2겹</em></span><span>품질 <em class="bq">+0%</em></span></div>
        <div class="fGoal"></div></div>
      <div class="fBoard"><div class="fBg">${'<i></i>'.repeat(N * N)}</div><div class="fTiles"></div></div>
      <div class="hHint">같은 겹끼리 밀어 합치기 · <kbd>←↑↓→</kbd> / <kbd>WASD</kbd> / 밀기 · 한 번에 2번 이상 접으면 망치질 +1</div>
      <div class="btns fBtns"><button class="btn" data-c="stop">여기서 마무리</button></div>
      <div class="hChoice"></div>`;
    document.body.appendChild(box);
    const tilesEl = box.querySelector('.fTiles');
    const goals = [16, 32, 64, 128, 256, 512, 1024];
    const upd = () => {
      box.querySelector('.mv').textContent = moves;
      box.querySelector('.bs').textContent = best + '겹';
      box.querySelector('.bq').textContent = '+' + Math.round(G.foldBonus(best) * 100) + '%';
      const nx = goals.find(g => g > best);
      box.querySelector('.fGoal').innerHTML = goals.map(g => `<i class="${g <= best ? 'on' : ''} ${g === nx ? 'nx' : ''}">${g}</i>`).join('');
      box.classList.toggle('low', moves <= 5);
    };
    function spawn() {
      const empty = []; grid.forEach((r, y) => r.forEach((c, x) => { if (!c) empty.push([x, y]); }));
      if (!empty.length) return;
      const [x, y] = empty[Math.floor(Math.random() * empty.length)];
      grid[y][x] = { id: ++id, v: Math.random() < 0.88 ? 2 : 4, isNew: true };
    }
    function draw(mergedIds = new Set()) {
      const seen = new Set();
      grid.forEach((r, y) => r.forEach((c, x) => {
        if (!c) return; seen.add(c.id);
        let el = tilesEl.querySelector(`[data-id="${c.id}"]`);
        if (!el) { el = document.createElement('div'); el.className = 'ft'; el.dataset.id = c.id; tilesEl.appendChild(el); if (c.isNew) el.classList.add('new'); }
        el.style.setProperty('--x', x); el.style.setProperty('--y', y);
        el.style.setProperty('--c', COLORS[c.v] || '#fff');
        el.className = 'ft v' + Math.min(c.v, 2048) + (c.isNew ? ' new' : '') + (mergedIds.has(c.id) ? ' merged' : '') + (c.v >= 128 ? ' hot' : '');
        el.innerHTML = `<b>${c.v}</b><small>겹</small>`;
        c.isNew = false;
      }));
      tilesEl.querySelectorAll('.ft').forEach(el => { if (!seen.has(+el.dataset.id)) { el.classList.add('gone'); setTimeout(() => el.remove(), 120); } });
    }
    function move(dir) {
      if (ended || moves <= 0) return;
      const vec = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }[dir];
      let moved = false, merges = 0; const mergedIds = new Set(); const old = grid.map(r => r.slice());
      const order = [...Array(N).keys()]; const xs = vec[0] > 0 ? [...order].reverse() : order, ys = vec[1] > 0 ? [...order].reverse() : order;
      const locked = new Set();
      for (const y of ys) for (const x of xs) {
        const c = grid[y][x]; if (!c) continue;
        let cx = x, cy = y;
        while (true) {
          const nx = cx + vec[0], ny = cy + vec[1];
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
          const t = grid[ny][nx];
          if (!t) { grid[ny][nx] = c; grid[cy][cx] = null; cx = nx; cy = ny; moved = true; continue; }
          if (t.v === c.v && !locked.has(t.id)) {
            // 합치기: 살아남는 타일 = 앞 칸 타일
            t.v *= 2; locked.add(t.id); mergedIds.add(t.id); grid[cy][cx] = null; moved = true; merges++; folds++;
            // 사라지는 타일도 앞 칸으로 미끄러지게
            const el = tilesEl.querySelector(`[data-id="${c.id}"]`); if (el) { el.style.setProperty('--x', nx); el.style.setProperty('--y', ny); }
            if (t.v > best) best = t.v;
          }
          break;
        }
      }
      if (!moved) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); SFX.miss(); return; }
      moves--;
      if (merges >= 2) { moves++; pop(`연속 접기 ×${merges}! 망치질 +1`, 'crit'); SFX.perfect(); }
      else if (merges) SFX.clank(0.7 + Math.min(0.5, Math.log2(best) / 20)); else SFX.click();
      spawn(); draw(mergedIds); upd();
      if (mergedIds.size) { const top = Math.max(...[...mergedIds].map(i => grid.flat().find(c => c && c.id === i)?.v || 0)); if (top >= 64) { SFX.good(); pop(`${top}겹!`, top >= 256 ? 'crit' : 'gain'); } }
      if (moves <= 0 || !canMove()) setTimeout(finish, 450);
    }
    function canMove() {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const c = grid[y][x]; if (!c) return true;
        if (x < N - 1 && grid[y][x + 1]?.v === c.v) return true;
        if (y < N - 1 && grid[y + 1][x]?.v === c.v) return true;
      }
      return false;
    }
    function pop(text, cls) {
      const e = document.createElement('div'); e.className = 'hpop ' + cls; e.textContent = text;
      e.style.left = '50%'; e.style.top = '150px'; box.appendChild(e); setTimeout(() => e.remove(), 1100);
    }
    // 입력
    const key = e => {
      const m = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D' }[e.code];
      if (m) { e.preventDefault(); move(m); }
    };
    addEventListener('keydown', key);
    let sp = null;
    const board = box.querySelector('.fBoard');
    box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sp = [e.clientX, e.clientY]; });
    box.addEventListener('pointerup', e => {
      if (!sp) return; const dx = e.clientX - sp[0], dy = e.clientY - sp[1]; sp = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    });
    box.querySelector('[data-c=stop]').onclick = () => { SFX.click(); finish(); };
    board.style.touchAction = 'none'; box.style.touchAction = 'none';

    spawn(); spawn(); spawn(); draw(); upd();
    window.__fold = { move, st: () => ({ moves, best, folds, ended }) };

    async function finish() {
      if (ended) return; ended = true; removeEventListener('keydown', key);
      const bonus = G.foldBonus(best), rec = G.recordFold(best);
      if (bonus >= 0.25) SFX.fanfare(); else SFX.good();
      const c = box.querySelector('.hChoice');
      c.innerHTML = `<div class="hCard"><h3>✨ ${best}겹 접쇠 완성!</h3>
        <p>접은 횟수 ${folds}번${rec ? ' · <span class="up">최고 기록!</span>' : ''}<br>품질 <b class="up">+${Math.round(bonus * 100)}%</b> — 좋은 등급이 나올 확률이 올라요</p>
        <div class="btns"><button class="btn primary" data-c="ok">담금질하러 가기</button></div></div>`;
      c.classList.add('on');
      await new Promise(res => { c.onclick = e => { if (e.target.closest('[data-c]')) { SFX.click(); res(); } }; });
      box.classList.add('end'); setTimeout(() => box.remove(), 400);
      resolve({ best, folds, bonus });
    }
  });
}
