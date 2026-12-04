/* 강화 화면: 확률·비용을 보고 두드린다. 세 번 내려치는 긴장 → 성공/실패/파괴 */
import * as G from './game.js';
import { SFX } from './audio.js';
import { itemIcon } from './world.js';
import { FXUI } from './fx.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const RISK = { keep: '실패해도 그대로', down: '실패하면 -1', break: '실패하면 -1 또는 💥파괴' };

export function enhanceOpen(id, onClose) {
  const S = G.S;
  const box = document.createElement('div'); box.className = 'enhMg';
  document.body.appendChild(box);
  let busy = false, guard = S.guard > 0, cur = id;
  const find = () => S.inv.find(x => x.id === cur) || S.show.find(x => x.id === cur);
  function render(msg = '') {
    const it = find();
    if (!it) { box.innerHTML = `<div class="enCard broke"><h3>💥 부서졌다…</h3><p>${msg}</p><div class="btns"><button class="btn primary" data-e="close">닫기</button></div></div>`; return; }
    const en = it.en || 0, maxed = en >= G.ENH_MAX, c = G.enhCost(it), rate = G.enhRate(it), risk = G.enhRisk(en);
    const pity = Math.min(20, (S.enhFail || 0) * 2);
    box.innerHTML = `<div class="enCard" style="--gc:${G.GRADES[it.g].color}">
      <div class="enTop"><span class="enLv">+${en}</span><img class="enIco" src="${itemIcon(it, 200)}"><span class="enLv nx">${maxed ? 'MAX' : '+' + (en + 1)}</span></div>
      <h3>${esc(it.name)}</h3>
      <div class="enStars">${Array.from({ length: G.ENH_MAX }, (_, i) => `<i class="${i < en ? 'on' : ''} ${i >= 9 ? 'hi' : ''}"></i>`).join('')}</div>
      ${maxed ? '<p class="up">더 이상 강해질 수 없을 만큼 단단하다.</p>' : `
      <div class="enRate"><b>${Math.round(rate * 100)}%</b><small>성공 확률${pity ? ` (연속 실패 보정 +${pity}%p)` : ''}</small></div>
      <div class="enInfo"><span>💰 ${G.fmt(c.gold)}</span><span>${G.lootName(c.mat)} ${c.n}개 <small>(보유 ${G.fmt(Math.floor(S.mats[c.mat]))})</small></span></div>
      <div class="enRisk ${risk}">${RISK[risk]}</div>
      <div class="enVal">값 ×${G.enhMult(en).toFixed(2)} → <b>×${G.enhMult(en + 1).toFixed(2)}</b> · 💰 ${G.fmt(G.marketValue(it))}</div>
      ${risk === 'break' ? `<label class="enGuard ${S.guard > 0 ? '' : 'off'}"><input type="checkbox" data-e="guard" ${guard && S.guard > 0 ? 'checked' : ''} ${S.guard > 0 ? '' : 'disabled'}> 📜 보호 주문서 쓰기 (파괴 막기 · 보유 ${S.guard || 0})</label>` : ''}`}
      <div class="enMsg">${msg}</div>
      <div class="btns">${maxed ? '' : `<button class="btn primary big" data-e="go" ${G.canEnh(it) ? '' : 'disabled'}>⚒️ 강화!</button>`}<button class="btn ghost" data-e="close">닫기</button></div>
      <small class="dim">단축키: <kbd>Space</kbd> 강화 · <kbd>Esc</kbd> 닫기</small></div>`;
  }
  async function go() {
    const it = find(); if (busy || !it || !G.canEnh(it)) return;
    busy = true;
    const card = box.querySelector('.enCard'); card.classList.add('charging');
    const ico = () => { const b = (box.querySelector('.enIco') || card).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const gc = G.GRADES[it.g].color;
    for (let i = 0; i < 3; i++) { SFX.clank(0.7 + i * 0.2); card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit'); FXUI.impact(...ico(), 0.4 + i * 0.35); await sleep(260 + i * 90); }
    const r = G.enhance(cur, guard && S.guard > 0);
    card.classList.remove('charging');
    let msg = '';
    if (r.res === 'up') { SFX.perfect(); if (r.en >= 7) SFX.fanfare(); msg = `<b class="okm">✨ +${r.en} 강화 성공!</b>`; }
    else if (r.res === 'keep') { SFX.miss(); msg = '<b class="ng">실패… 그래도 그대로예요</b>'; }
    else if (r.res === 'down') { SFX.sad(); msg = `<b class="ng">실패! +${r.from} → +${r.en}</b>`; }
    else if (r.res === 'guarded') { SFX.good(); msg = `<b class="ng">실패! 📜 주문서가 부서짐을 막았다 (+${r.en})</b>`; }
    else { SFX.sad(); msg = `+${r.from}까지 버티던 쇠가 끝내 갈라졌다.`; }
    render(msg);
    const nc = box.querySelector('.enCard');
    nc.classList.add(r.res === 'up' ? 'win' : r.res === 'broke' ? 'shatter' : 'lose');
    { const [x, y] = ico();   // 결과 이펙트 (three.quarks 오버레이)
      if (r.res === 'up') { FXUI.burst(x, y, gc, 30 + r.en * 4); FXUI.magic(x, y, gc); if (r.en >= 7) FXUI.flash(gc, 0.35, 0.5); }
      else if (r.res === 'guarded') FXUI.shield(x, y, '#9ad8ff');
      else if (r.res === 'broke') { FXUI.shatter(x, y); FXUI.flash('#ff5a3a', 0.35, 0.4); }
      else FXUI.fizzle(x, y); }
    busy = false;
    G.save();
  }
  const close = () => { removeEventListener('keydown', key); box.classList.add('out'); setTimeout(() => box.remove(), 250); onClose && onClose(find()); };
  const key = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); go(); } else if (e.code === 'Escape') close(); };
  addEventListener('keydown', key);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) { if (e.target === box && !busy) close(); return; }
    if (b.dataset.e === 'go') go();
    else if (b.dataset.e === 'close' && !busy) { SFX.click(); close(); }
  });
  box.addEventListener('change', e => { if (e.target.dataset.e === 'guard') guard = e.target.checked; });
  render();
}
