/* 후기 레인 — 모험가 후기를 화면 가장자리 한 줄로 보여 준다.
   - 큰 카드(주인공) 1장 + 작은 칩 최대 2개, 나머지는 줄 세움(줄이 길면 빨리 넘김)
   - 큰 카드: 옆에서 쾅 들어오며 튕김 · 아이콘 펀치 · 별 하나씩 반짝 · 피해량 굴러 올라감 · 명성 숫자가 HUD 로 날아감 · 가장자리 빛
   - 2초 안에 3개 이상이면 "후기 ×N 연속!" 콤보, 끝나면 평균·명성 요약 칩
   - 별 1~3개는 흐린 작은 칩 (토스트로 쌓지 않음)
   - 아무 카드·콤보 클릭 → 후기 패널 (data-act="dock" data-id="rev")
   스타일: css/cozy.css 「후기 레인」.  ※ #revLane 과 조상에 transform/filter 를 걸지 않는다(고정 위치 함정). */
import { itemIcon } from './world.js';
import { GRADES } from './game.js';
import { SFX } from './audio.js';
import { FXUI } from './fx.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mobile = () => matchMedia('(max-width:760px)').matches;
const center = el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };

let lane, featBox, miniBox, comboEl;
const queue = [];          // 큰 카드로 보여 줄 후기
let showing = false;
const burst = { t: [], n: 0, sum: 0, rep: 0, active: false, endT: 0 };

function ensure() {
  if (lane && lane.isConnected) return;
  lane = document.createElement('div'); lane.id = 'revLane';
  lane.innerHTML = `<button class="rvCombo hidden" data-act="dock" data-id="rev"><b>후기 ×<span>0</span></b><small>연속!</small></button><div class="rvFeat"></div><div class="rvMinis"></div>`;
  const ui = document.getElementById('ui') || document.body, m = document.getElementById('modal');
  if (m && m.parentNode === ui) ui.insertBefore(lane, m); else ui.appendChild(lane);   // 모달보다 아래에 그려지게
  featBox = lane.querySelector('.rvFeat'); miniBox = lane.querySelector('.rvMinis'); comboEl = lane.querySelector('.rvCombo');
}

/** 새 후기 도착 (main.js 의 G.on('review')) */
export function reviewIn(r) {
  ensure();
  const now = performance.now();
  burst.t = burst.t.filter(t => now - t < 2000); burst.t.push(now);
  if (!burst.active && burst.t.length >= 3) { burst.active = true; burst.n = burst.t.length - 1; }
  burst.n++; burst.sum += r.stars; burst.rep += r.rep || 0; burst.endT = now;
  if (burst.active) pumpCombo();
  clearTimeout(burst.timer); burst.timer = setTimeout(endBurst, 2400);
  // 별 4개 이상 = 큰 카드. 연속 중엔 5개짜리와 첫 장만 크게, 나머지는 칩으로
  const big = r.stars >= 5 || (r.stars >= 4 && (!burst.active || (!showing && !queue.length)));
  if (big) { queue.push(r); if (queue.length > 6) mini(queue.splice(queue.findIndex(x => x.stars < 5) >>> 0, 1)[0]); pump(); }
  else mini(r);
}

function pumpCombo() {
  comboEl.classList.remove('hidden', 'pump'); void comboEl.offsetWidth; comboEl.classList.add('pump');
  comboEl.querySelector('span').textContent = burst.n;
  comboEl.classList.toggle('hot', burst.n >= 6);
  if (burst.n % 3 === 0) { const [x, y] = center(comboEl); FXUI.sparkle(x, y, '#ffd166', 6, 0.25); }
}

function endBurst() {
  const n = burst.n, avg = n ? burst.sum / n : 0, rep = Math.round(burst.rep), was = burst.active;
  burst.active = false; burst.n = 0; burst.sum = 0; burst.rep = 0; burst.t = [];
  comboEl.classList.add('hidden');
  if (!was || n < 3) return;
  const c = document.createElement('button'); c.className = 'rvSum'; c.dataset.act = 'dock'; c.dataset.id = 'rev';
  c.innerHTML = `<b>후기 ${n}개</b><span>★${avg.toFixed(1)} 평균</span>${rep ? `<span class="${rep > 0 ? 'up' : 'dn'}">명성 ${rep > 0 ? '+' : ''}${rep.toLocaleString()}</span>` : ''}`;
  miniBox.prepend(c); trimMinis();
  if (avg >= 4) { SFX.coin(6); const [x, y] = center(c); FXUI.coins(x, y, 10); }
  setTimeout(() => out(c), 3600);
}

function out(el) { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 380); }
function trimMinis() { const max = mobile() ? 1 : 2; [...miniBox.children].filter(e => !e.classList.contains('out')).slice(max).forEach(out); }

/** 작은 칩: 별 1~3 은 흐리게, 연속 중 별 4 는 밝게 */
function mini(r) {
  if (!r) return; ensure();
  const c = document.createElement('button'); c.className = `rvMini s${r.stars} ${r.stars <= 3 ? 'mute' : ''}`; c.dataset.act = 'dock'; c.dataset.id = 'rev';
  c.innerHTML = `<img src="${itemIcon(r.it, 48)}" alt=""><b>${esc(r.who)}</b><span class="rvSt" data-noemo>${'★'.repeat(r.stars)}<i>${'★'.repeat(5 - r.stars)}</i></span>`;
  miniBox.prepend(c); trimMinis();
  if (r.stars >= 4 && !r._seen) { SFX.coin(2); const [x, y] = center(c); FXUI.sparkle(x - 40, y, '#ffd166', 3, 0.15); }
  setTimeout(() => out(c), r.stars <= 3 ? 2600 : 3200);
}

async function pump() {
  if (showing) return; showing = true;
  while (queue.length) {
    const r = queue.shift();
    const dur = queue.length >= 4 ? 1100 : queue.length >= 2 ? 1700 : 2500;
    const card = feature(r);
    await sleep(dur);
    card.classList.add('out');
    // 다 본 큰 카드는 작은 칩으로 남겨 흐름을 이어 준다
    if (queue.length || burst.active) mini({ ...r, _seen: true });
    await sleep(260); card.remove();
  }
  showing = false;
}

function feature(r) {
  const five = r.stars >= 5, gc = GRADES[r.it.g]?.color || '#ffb648';
  const card = document.createElement('button');
  card.className = 'rvCard' + (five ? ' five' : ''); card.dataset.act = 'dock'; card.dataset.id = 'rev'; card.style.setProperty('--gc', gc);
  card.innerHTML = `<div class="rvTop">${five ? '🏆 전설적인 후기!' : '⚔️ 전투 소식'}</div>
    <div class="rvBody"><div class="rvIco"><img src="${itemIcon(r.it, 96)}" alt=""></div>
    <div class="rvTx"><b>${esc(r.who)}</b><div class="rvStars" data-noemo>${[0, 1, 2, 3, 4].map(i => `<i class="${i < r.stars ? 'y' : ''}">★</i>`).join('')}</div>
    <p>${esc(r.text)}</p>${r.dmg ? `<div class="rvDmg">💥 <span>0</span></div>` : ''}</div></div>`;
  featBox.appendChild(card);
  // 가장자리 빛
  const glow = document.createElement('div'); glow.className = 'rvGlow' + (five ? ' five' : '') + (mobile() ? ' top' : '');
  document.body.appendChild(glow); setTimeout(() => glow.remove(), 900);
  // 착지 순간: 아이콘 펀치 + 충격
  setTimeout(() => {
    if (!card.isConnected) return;
    const [x, y] = center(card.querySelector('.rvIco'));
    FXUI.impact(x, y, five ? 1.1 : 0.6, five ? '#ffd166' : gc);
    if (five) { FXUI.burst(x, y, '#ffd166', 36); FXUI.flash('#fff3c4', 0.22, 0.35); SFX.fanfare(); } else SFX.coin(4);
  }, 240);
  // 별 하나씩
  card.querySelectorAll('.rvStars i.y').forEach((s, i) => setTimeout(() => {
    if (!card.isConnected) return; s.classList.add('on'); const [x, y] = center(s);
    FXUI.sparkle(x, y, five ? '#ffd166' : '#ffe9a8', five ? 5 : 3, 0.14); if (i === r.stars - 1 && five) FXUI.ring(x, y, '#ffe08a', 0.6);
  }, 380 + i * 110));
  // 피해량 굴러 올라감
  if (r.dmg) {
    const el = card.querySelector('.rvDmg span'), t0 = performance.now() + 420;
    const up = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 700)); el.textContent = Math.round(r.dmg * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1 && card.isConnected) requestAnimationFrame(up); else if (k >= 1) card.querySelector('.rvDmg').classList.add('done'); };
    requestAnimationFrame(up);
  }
  // 명성이 HUD 로 날아감
  if (r.rep > 0) setTimeout(() => flyRep(card, r.rep), 700);
  return card;
}

function flyRep(card, rep) {
  const tgt = document.getElementById('rep'); if (!tgt || !card.isConnected) return;
  const [sx, sy] = center(card.querySelector('.rvIco')), t = tgt.getBoundingClientRect();
  const e = document.createElement('div'); e.className = 'rvFly'; e.textContent = `⭐ +${rep.toLocaleString()}`;
  (document.getElementById('fx2d') || document.body).appendChild(e);
  const tx = t.x + t.width / 2, ty = t.y + t.height / 2;
  e.animate([
    { transform: `translate(${sx}px,${sy}px) translate(-50%,-50%) scale(.5)`, opacity: 0 },
    { transform: `translate(${sx - 30}px,${sy - 40}px) translate(-50%,-50%) scale(1.25)`, opacity: 1, offset: .25 },
    { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.7)`, opacity: .9 },
  ], { duration: 820, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => {
    e.remove(); const box = tgt.closest('.hcard'); if (box) { box.classList.remove('rvBump'); void box.offsetWidth; box.classList.add('rvBump'); }
    FXUI.sparkle(tx, ty, '#ffd166', 4, 0.2);
  };
}
