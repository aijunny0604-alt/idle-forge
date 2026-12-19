import * as THREE from 'three';
import { roulWheelHtml } from './roulette.js';
import * as Q from './story.js';
import * as G from './game.js';
import { S, fmt, fmtR, feel, BP, MT, GM, GRADES, METALS, GEMS, BLUEPRINTS, STAGES, KINDS, UPGRADES, BIZUP, AWAKEN, REGULARS, TRAITS, LEGEND } from './game.js';
import { itemIcon, toScreen, W } from './world.js';
import { emoSrc } from './emoji.js';
import { EQ_SLOTS, SLOT_NAME, SLOT_ICON, slotOfBp, TEMPER } from './data.js';
import { buildLoadout, compare as dgCompare, skillSlots } from './dungeon/loadout.js';
import { wardrobeHtml, outfitShopHtml, bindWardrobe, setTipHtml } from './equip/wardrobe.js';
import { SFX, AUDIO, setBgm, setSfx, setBgmVolume, setSfxVolume, pushScene, popScene } from './audio.js';
import { statCardHtml, charSheetHtml, levelPop } from './charsheet.js';
import { FXUI } from './fx.js';
import { QUALITY } from './post.js';
import { castHTML } from './intro.js';
import { mountShowcase, stopShowcase } from './showcase.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const UI = { panel: null, busy: false, dispGold: 0, revTab: 'rev', advTab: 'hunt', mktTab: 'whole' };
export const hearts = (h, xp = 0) => '<span class="hearts">' + [0, 1, 2, 3, 4].map(i => `<i class="${i < h ? 'on' : ''}">♥</i>`).join('') + '</span>';
const KIND_ICON = { tool: '🐴', weapon: '⚔️', armor: '🛡️', acc: '💍', any: '✨' };
/** 단골·등장인물이면 일러스트 초상, 아니면 이모지 */
const avOf = (R, fb) => { const k = R && R.id.replace(/^r_/, ''); return k && Q.CAST[k] ? `<img class="pt" src="${Q.portrait(k)}" onerror="this.replaceWith('${fb}')">` : fb; };
const ROLE_ICON = { farmer: '👨‍🌾', wanderer: '🧭', guard: '💂', soldier: '🪖', adventurer: '🎒', merc: '🪓', knight: '🛡️', noble: '🎩', collector: '🧐', prince: '👑' };
const gTag = g => `<b class="gt" style="--gc:${GRADES[g].color}">${GRADES[g].name}</b>`;
const icon = (d, size = 96, sil = false) => `<img class="ico" src="${itemIcon(d, size, sil)}" alt="">`;

/* ---------- 알림 ---------- */
// 가운데 창(제작·모달)이 열려 있으면 알림은 겹치지 않게 작은 칩 하나로 모아 두었다가, 닫힌 뒤에 보여 준다
const held = [];
const focusOpen = () => document.body.dataset.panel === 'craft' || !$('#modal').classList.contains('hidden') || document.body.classList.contains('mgOn') || document.body.classList.contains('forgeFocus') || document.body.classList.contains('dg');   // 던전 안: 대장간 알림은 돌아온 뒤에   // 제작 미니게임 중엔 알림을 모아 뒀다가 끝나고
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
function holdChip() {
  let c = $('#toastHold');
  if (!c) { c = document.createElement('div'); c.id = 'toastHold'; c.setAttribute('aria-live', 'polite'); $('#modal').parentNode.insertBefore(c, $('#modal')); }
  const n = held.length, cust = held.filter(h => /손님/.test(plain(h))).length;
  c.textContent = cust === n ? `🙋 손님 +${n}` : `🔔 알림 +${n}`;
  c.classList.toggle('on', n > 0); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
}
function flushHeld() {
  if (!held.length || focusOpen()) return;
  let list = held.splice(0);
  // 같은 사건의 짧은 알림·긴 알림이 함께 있으면 긴 것만
  if (list.some(h => /손님이 왔어요\s*—/.test(plain(h)))) list = list.filter(h => !/^\S*\s*손님이 왔어요!?$/.test(plain(h)));
  list = list.filter((h, i) => list.indexOf(h) === i).slice(-3);
  holdChip(); list.forEach(h => toast(h));
}
setInterval(flushHeld, 400);
/* 릴렉스 박자: 알림은 최소 2초 간격으로 하나씩. 몰리면 사소한 알림(룰렛 티켓 등)은 생략하고 최근 3개만 */
const TOAST_GAP = 2000, MINOR = /룰렛 티켓|판매 \d+건마다/;
let toastQ = [], lastToastAt = -1e9;
function pumpToast() {
  if (!toastQ.length || performance.now() - lastToastAt < TOAST_GAP) return;
  if (focusOpen()) { for (const h of toastQ.splice(0)) if (!held.includes(h)) held.push(h); holdChip(); return; }   // 제작 창·미니게임이 열리면 줄 선 알림도 보류
  lastToastAt = performance.now(); showToast(toastQ.shift());
}
setInterval(pumpToast, 250);
export function toast(html) {
  if (focusOpen()) { if (!held.includes(html)) held.push(html); holdChip(); return; }
  if (toastQ.includes(html)) return;
  if (toastQ.length && MINOR.test(plain(html))) return;          // 이미 줄 서 있으면 사소한 알림은 버림
  toastQ.push(html);
  if (toastQ.length > 3) { const i = toastQ.findIndex(h => MINOR.test(plain(h))); toastQ.splice(i >= 0 ? i : 0, 1); }
  pumpToast();
}
function showToast(html) {
  const box = $('#toasts');
  // 같은 알림이 아직 떠 있으면 새로 쌓지 않고 ×N 으로 합친다 (자동 판매 '룰렛 티켓 +1' 등이 줄줄이 쌓이던 것)
  const same = [...box.children].find(x => x._html === html && !x.classList.contains('out'));
  if (same) {
    same._n = (same._n || 1) + 1;
    let c = same.querySelector('.tN'); if (!c) { c = document.createElement('b'); c.className = 'tN'; same.appendChild(c); }
    c.textContent = ' ×' + same._n;
    clearTimeout(same._t); same._t = setTimeout(() => { same.classList.add('out'); setTimeout(() => same.remove(), 400); }, 5000);
    return;
  }
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html; t._html = html;
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  t._t = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 5000);
}
let bannerT, bannerWait = null, bannerPoll = 0;
// 던전에서 띄우면 안 되는 대장간 쪽 배너(손님·의뢰·가게 소식). 던전 전리품 배너(새 옷 획득 등)는 그대로 띄운다
const FORGE_NEWS = /손님|단골|의뢰|도제|가게|후기|판매|대장간|승급|명성/;
export function banner(text) {
  // 직접 단조(집중 모드) 중·던전 안(대장간 소식)에는 띄우지 않고 기다렸다가 끝나면 (가장 최근 것 하나만)
  // 손님 물건 고르기 창(offerM)이 열려 있는 동안에도 창 위로 띄우지 않고 기다린다
  const hold = () => document.body.classList.contains('forgeFocus') || (document.body.classList.contains('dg') && FORGE_NEWS.test(text)) || offerOpen();
  if (hold()) {
    bannerWait = text; clearInterval(bannerPoll);
    bannerPoll = setInterval(() => { const b = document.body; if (b.classList.contains('forgeFocus') || b.classList.contains('dg') || offerOpen()) return; clearInterval(bannerPoll); const t = bannerWait; bannerWait = null; if (t) setTimeout(() => banner(t), 900); }, 500);
    return;
  }
  const b = $('#banner'); b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), 4200);
}
export function floatText(x, y, text, cls = '') {
  const e = document.createElement('div'); e.className = 'float ' + cls; e.textContent = text;
  e.style.left = x + 'px'; e.style.top = y + 'px'; $('#fx2d').appendChild(e);
  setTimeout(() => e.remove(), 1200);
}
// 화면에 동시에 떠 있는 동전 수 상한 (후반 자동 판매가 0.3초마다 동전 수십 개를 뿌려 화면을 덮던 것 — 피드백 mxbo5mva)
const COIN_MAX = 36;
let coinLive = 0;
export function coinsFly(fromX, fromY, n = 10) {
  const tgt = $('#goldIcon').getBoundingClientRect();
  n = Math.min(n, COIN_MAX - coinLive);
  if (n <= 0) { bumpGold(); return; }
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div'); c.className = 'coin'; $('#fx2d').appendChild(c); coinLive++;
    const sx = fromX + (Math.random() - .5) * 60, sy = fromY + (Math.random() - .5) * 40;
    const mx = sx + (Math.random() - .5) * 160, my = sy - 80 - Math.random() * 80;
    c.animate([
      { transform: `translate(${sx}px,${sy}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${mx}px,${my}px) scale(1.1)`, opacity: 1, offset: .35 },
      { transform: `translate(${tgt.x + tgt.width / 2}px,${tgt.y + tgt.height / 2}px) scale(.6)`, opacity: 1 },
    ], { duration: 700 + i * 45, easing: 'cubic-bezier(.3,.1,.3,1)' }).onfinish = () => { c.remove(); coinLive--; bumpGold(); };
  }
}
function bumpGold() { const g = $('#goldBox'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); }

/* ---------- HUD ---------- */
export function hud(dt) {
  const target = S.gold;
  UI.dispGold += (target - UI.dispGold) * Math.min(1, dt * 6);
  if (Math.abs(target - UI.dispGold) < 1) UI.dispGold = target;
  $('#gold').textContent = fmt(UI.dispGold);
  const p = G.perSec();
  $('#gps').textContent = p.branch > 0 ? `+${fmtR(p.branch)}/초` : feel(S.gold);
  $('#rep').textContent = fmt(S.rep);
  $('#rps').textContent = p.rep > 0 ? `+${fmtR(p.rep)}/초` : '명성';
  $('#lv').textContent = `Lv.${S.lv}`;
  $('#xpbar').style.width = (S.xp / G.xpNeed(S.lv) * 100) + '%';
  $('#stageName').textContent = STAGES[S.stage].name;
  // 목표
  const ge = $('#goal'), html = goalHtml();
  if (ge._h !== html) { ge.innerHTML = html; ge._h = html; }
  // 뉴스
  const n = $('#news');
  if (S.news) { n.textContent = `📰 ${S.news.text}`; n.classList.add('on'); n.classList.toggle('down', !S.news.up); } else n.classList.remove('on');
  // 고물 줍기 진행
  const sc = $('#scavBtn'), cd = G.scavCDLeft();
  if (cd > 0) { sc.style.setProperty('--p', (100 - cd / (20000 / G.getSpeed()) * 100) + '%'); sc.classList.add('run'); sc.querySelector('span').textContent = `다시 쌓이는 중 ${Math.ceil(cd / 1000)}초`; }
  else { sc.classList.remove('run'); sc.querySelector('span').textContent = '고물 뒤지기'; }
  // 도제
  const ab = $('#apprBox');
  if (S.up.appr > 0) {
    ab.classList.remove('hidden');
    const k = S.work.on ? S.workT / G.workInterval() : 0;
    ab.innerHTML = `<img src="${itemIcon({ bp: S.work.bp, metal: S.work.metal, gem: S.work.gem }, 64)}"><div><b>도제 ${S.up.appr}명</b> ${S.work.on ? '작업 중' : '쉬는 중'}<div class="bar"><i style="width:${k * 100}%"></i></div></div>`;
  } else ab.classList.add('hidden');
  bubbles(); sayTick();
  auctionBox();
  if (UI.panel && UI.live) UI.live();
}

/* ---------- 손님 대사 (머리 위 말풍선) ---------- */
// 머리 꼭대기 월드 좌표: VRM은 실제 머리 뼈 위치(+머리 크기), 나무인형은 예전 키 기준. (VRM은 p.s=1이라 1.95m+로 잡혀 번호표가 벽 선반까지 떴음)
const _hp = new THREE.Vector3();
function headTop(p) {
  const hb = p.vrm?.humanoid?.getNormalizedBoneNode('head');
  if (hb) { hb.getWorldPosition(_hp); return _hp.setY(_hp.y + 0.22); }
  return p.root.position.clone().setY(p.s * 1.95 + 0.25);
}
const SAYS = new Map();
export function say(cid, text, ms = 3200) {
  let e = SAYS.get(cid)?.el;
  if (!e) { e = document.createElement('div'); e.className = 'say'; $('#bubbles').appendChild(e); }
  e.textContent = text; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
  const rec = { el: e, until: performance.now() + ms }; SAYS.set(cid, rec);
}
function sayTick() {
  const t = performance.now();
  for (const [cid, r] of SAYS) {
    const p = W.customers.get(cid);
    if (!p || t > r.until) { r.el.classList.add('out'); setTimeout(() => r.el.remove(), 300); SAYS.delete(cid); continue; }
    const s = toScreen(headTop(p));
    const w = r.el.offsetWidth / 2 + 12; r.el.style.transform = `translate(${Math.min(innerWidth - w, Math.max(w, s.x))}px,${s.y - 70}px) translateX(-50%)`;
  }
}
/** 손님이 찾는 물건을 말로: "강철 이상, 고급 이상 무기" (조건이 없으면 "무기") */
export function wantText(c) {
  const what = c.kind === 'any' ? '좋은 물건' : KINDS[c.kind];
  const cond = [c.minMetal > 0 && `${METALS[c.minMetal].name} 이상`, c.minGrade > 0 && `${GRADES[c.minGrade].name} 이상`].filter(Boolean);
  return cond.length ? `${cond.join(', ')} ${what}` : what;
}
/* ---------- 퀘스트 추적 카드(왼쪽 위) ---------- */
const qBar = (p, n) => `<div class="qBar"><i style="width:${Math.min(100, p / n * 100)}%"></i><span>${fmt(p)} / ${fmt(n)}</span></div>`;
function goalHtml() {
  const c = Q.mainCh(), st = Q.mainStep();
  let h = `<button class="gTog" data-act="goalTog" aria-label="퀘스트 펼치기/접기"></button>`;
  document.body.classList.toggle('firstMake', !!(st && S.mq.started && st.t === 'make' && !S.stats.crafted));   // 첫 제작 전: 하단 '제작' 버튼을 은은하게 짚어 준다
  if (c && S.mq.started && st) {
    const p = Q.progOf(st, S.mq.prog);
    h += `<div class="qM" data-act="quests"><div class="gl"><span class="qTag main">메인</span>${c.title}</div><b>${st.text}</b>${st.n > 1 ? qBar(p, st.n) : ''}</div>`;
  } else if (!c) h += `<div class="qM" data-act="quests"><div class="gl"><span class="qTag main">메인</span>에필로그</div><b>신화 등급 왕관에 도전!</b></div>`;
  const act = Object.entries(S.sq.act);
  for (const [id, a] of act) { const sb = Q.SUB[id]; if (!sb) continue; const p = Q.progOf(sb.step, a.prog); h += `<div class="qS" data-act="quests"><span class="qTag sub">서브</span><span class="qt">${sb.step.text}</span><em>${fmt(p)}/${fmt(sb.step.n)}</em></div>`; }
  for (const o of ordSorted()) {   // 단골 주문서 추적 줄 — 누르면 제작 창의 주문서가 펼쳐진다
    const R = G.REG[o.reg], ready = ordReady(o);
    h += `<div class="qS ord" data-act="ordView" data-id="${o.id}"><span class="qTag ord">주문</span><span class="qt">${esc(R.name.split(' ').pop())} · ${esc(G.ordName(o))}${o.tName ? ` · ${o.tName}` : ''}</span><em class="${ready ? 'rd' : ''}">${ready ? '✓ 준비됨' : G.ordLeft(o) + '일'}</em></div>`;
  }
  const open = Q.subsOpen().length;
  const nx = STAGES[S.stage].next;
  if (nx) {
    const ck = (ok, t) => `<span class="${ok ? 'ok' : ''}">${ok ? '✔' : '○'} ${t}</span>`;
    h += `<div class="qStage"><div class="gl">다음 단계 · ${nx.label}</div><div class="req">${ck(S.rep >= nx.rep, `명성 ${fmt(S.rep)}/${fmt(nx.rep)}`)}${ck(S.gold >= nx.gold, `골드 ${fmt(S.gold)}/${fmt(nx.gold)}`)}${nx.branches ? ck(S.branches.length >= nx.branches, `지점 ${S.branches.length}/${nx.branches}`) : ''}</div>
      ${G.stageReady() ? `<button class="btn primary sm" data-act="advance">${G.jo(STAGES[S.stage + 1].name, '으로')} ↗</button>` : ''}</div>`;
  }
  h += `<button class="qLog" data-act="quests">📖 퀘스트 목록${open ? ` <i>새 부탁 ${open}</i>` : ''}</button>`;
  return h;
}
function pQuest() {
  const c = Q.mainCh();
  let h = '<div class="sec">📖 메인 퀘스트</div>';
  if (c) {
    h += `<div class="qCard main"><b class="qcT">${c.title}</b>${!S.mq.started ? '<p class="hint">곧 이야기가 시작돼요.</p>' : ''}<ol class="qSteps">${c.steps.map((st, i) => { if (st.auto) return ''; const done = S.mq.started && i < S.mq.step, cur = S.mq.started && i === S.mq.step; return `<li class="${done ? 'ok' : cur ? 'cur' : ''}">${done ? '✔' : cur ? '▶' : '○'} ${st.text}${cur && st.n > 1 ? ` <em>${fmt(Q.progOf(st, S.mq.prog))}/${fmt(st.n)}</em>` : ''}</li>`; }).join('')}</ol><div class="qRew">🎁 장 보상 ${Q.rewardText(c.reward)}</div></div>`;
  } else h += '<p class="hint">모든 장을 마쳤어요. 이제는 자유롭게 — 신화 등급 왕관에 도전해 보세요!</p>';
  const act = Object.entries(S.sq.act), open = Q.subsOpen();
  h += `<div class="sec">📗 진행 중인 부탁 <small>${act.length}/3</small></div>`;
  h += act.length ? act.map(([id, a]) => { const sb = Q.SUB[id], w = Q.CAST[sb.who], p = Q.progOf(sb.step, a.prog); return `<div class="qCard"><div class="qWho" style="--c:${w.col}">${avOf({ id: sb.who }, w.icon)}</div><div class="grow"><b>${sb.title}</b> <small>${w.title} ${w.name}</small><div>${sb.step.text}</div>${qBar(p, sb.step.n)}<div class="qRew">🎁 ${Q.rewardText(sb.reward)}</div></div><button class="btn ghost sm" data-act="dropSub" data-id="${id}">포기</button></div>`; }).join('') : '<p class="hint">받은 부탁이 없어요. 아래에서 골라 보세요.</p>';
  h += '<div class="sec">💌 들어온 부탁</div>';
  h += open.length ? open.map(sb => { const w = Q.CAST[sb.who]; return `<div class="qCard"><div class="qWho" style="--c:${w.col}">${avOf({ id: sb.who }, w.icon)}</div><div class="grow"><b>${sb.title}</b> <small>${w.title} ${w.name}</small><div>${sb.step.text}</div><div class="qRew">🎁 ${Q.rewardText(sb.reward)}</div></div><button class="btn primary sm" data-act="acceptSub" data-id="${sb.id}" ${act.length >= 3 ? 'disabled' : ''}>수락</button></div>`; }).join('') : '<p class="hint">지금은 새 부탁이 없어요. 대장간이 커지면 더 많은 사람이 찾아와요.</p>';
  const dn = Object.keys(S.sq.done).length;
  if (dn) h += `<p class="dim" style="margin-top:10px">완료한 부탁 ${dn}개</p>`;
  return h;
}
/* ---------- 손님 요구 조건 칩 ---------- */
export function reqChips(c) {
  if (c.quest) return '<span class="rq kind quest"><em>❗</em>특별 의뢰</span>';
  const k = `<span class="rq kind"><em>${KIND_ICON[c.kind]}</em>${c.kind === 'any' ? '아무거나' : KINDS[c.kind]}</span>`;
  const m = c.minMetal > 0 ? `<span class="rq metal"><i class="msw" style="background:linear-gradient(135deg,${METALS[c.minMetal].c[0]},${METALS[c.minMetal].c[1]} 55%,${METALS[c.minMetal].c[2]})"></i>${METALS[c.minMetal].name}↑</span>` : '';
  const g = c.minGrade > 0 ? `<span class="rq grade" style="--gc:${GRADES[c.minGrade].color}">${GRADES[c.minGrade].name}↑</span>` : '';
  return k + m + g;
}
function reqHtml(c) { return c.quest ? '<div class="rqs"><span class="rq kind quest"><em>❗</em>특별 의뢰</span></div>' : `<div class="rqs">${reqChips(c)}</div>`; }
/* ---------- 손님 말풍선 ---------- */
function bubbles() {
  // 손님 요청: 겹치는 머리 위 말풍선 대신 화면 가장자리의 정돈된 줄(#custQ). 머리 위엔 번호표만.
  let q = $('#custQ');
  if (!q) { q = document.createElement('div'); q.id = 'custQ'; const m = $('#modal'); m.parentNode.insertBefore(q, m); }
  const box = $('#bubbles'), seen = new Set();
  const list = S.customers.filter(c => { const p = W.customers.get(c.id); return p && !p.leaving; });
  const arrivedOf = c => W.customers.get(c.id).anim.mode === 'idle';
  const matchOf = c => S.inv.some(it => G.custMatches(c, it));
  const act = list.find(c => arrivedOf(c) && matchOf(c)) || list.find(arrivedOf);
  const tags = [];
  list.forEach((c, i) => {
    const p = W.customers.get(c.id), id = String(c.id); seen.add(id);
    let b = q.querySelector(`.cq[data-cid="${id}"]`);
    if (!b) {
      b = document.createElement('button'); b.className = 'cq'; b.dataset.cid = id; b.dataset.act = 'cust'; b.dataset.id = c.id;
      if (c.quest) b.classList.add('quest'); if (c.reg) b.classList.add('reg');
      b.innerHTML = `<b class="cqN"></b><div class="cqM"><div class="cqT"><b>${esc(c.name)}</b>${c.reg ? `<i class="rb">${c.repair ? '🔧' : '♥' + G.regOf(c.reg).heart}</i>` : ''}<span class="okB">✓ 있음</span></div>${reqHtml(c)}<small class="cqH"></small><div class="pb"><i></i></div></div>`;
      q.appendChild(b);
    }
    b.querySelector('.cqN').textContent = i + 1;
    const arrived = arrivedOf(c), m = matchOf(c);
    b.classList.toggle('away', !arrived); b.classList.toggle('on', c === act);
    b.classList.toggle('hurry', c.patience < 30); b.classList.toggle('match', m);
    const guide = arrived && m && !c.quest && c === act && (S.stats.sold || 0) < 3;   // 처음 몇 번: 팔 수 있는 손님 카드를 은은하게 짚어 줌
    b.classList.toggle('guide', guide);
    b.querySelector('.pb i').style.width = Math.max(0, c.patience) + '%';
    b.querySelector('.cqH').textContent = !arrived ? '오는 중…' : c.quest ? '눌러서 의뢰 보기' : guide ? '👉 이 카드를 눌러 만든 물건을 팔아 보세요' : m ? '창고에 맞는 물건이 있어요 — 눌러서 흥정' : '맞는 물건이 없어요 — 제작해 보세요';
    // 머리 위 번호표
    let t = box.querySelector(`.hTag[data-cid="${id}"]`);
    if (!t) { t = document.createElement('div'); t.className = 'hTag'; t.dataset.cid = id; t.dataset.act = 'cust'; t.dataset.id = c.id; box.appendChild(t); }
    t.textContent = i + 1; t.classList.toggle('on', c === act); t.classList.toggle('match', m);
    const s2 = toScreen(headTop(p));
    tags.push({ t, x: s2.x, y: s2.y - 6, arrived });
  });
  // 번호표 겹침 풀기: 화면 x 순으로 훑으며 가까운(34px 안·높이 비슷) 이웃을 옆으로 밀어 줌
  const vis = tags.filter(g => g.arrived).sort((a, b) => a.x - b.x);
  for (let k = 1; k < vis.length; k++) { const a = vis[k - 1], b = vis[k]; if (Math.abs(a.y - b.y) < 30 && b.x - a.x < 34) b.x = a.x + 34; }
  for (const g of tags) g.t.style.transform = `translate(${g.x}px,${g.y}px) translate(-50%,-100%) scale(${g.arrived ? 1 : 0.001})`;
  // 순서가 바뀌었을 때만 다시 정렬 (매 프레임 옮기면 애니메이션이 다시 시작됨)
  const want = list.map(c => String(c.id)), have = [...q.querySelectorAll('.cq')].map(e => e.dataset.cid).filter(x => seen.has(x));
  if (want.join() !== have.join()) want.forEach(id => q.appendChild(q.querySelector(`.cq[data-cid="${id}"]`)));
  q.querySelectorAll('.cq').forEach(b => { if (!seen.has(b.dataset.cid)) b.remove(); });
  box.querySelectorAll('.hTag,.bubble').forEach(b => { if (!seen.has(b.dataset.cid)) b.remove(); });
}

/* ---------- 경매 상자 ---------- */
function auctionBox() {
  const a = S.auction, box = $('#auctionBox');
  if (!a) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const left = Math.max(0, Math.ceil((a.end - G.now()) / 1000));
  const last = a.bids[a.bids.length - 1];
  const html = `<img src="${itemIcon(a.it, 64)}"><div><div class="al">🔨 경매 진행 중 · ${left}초</div><b style="color:${GRADES[a.it.g].color}">${esc(a.it.name)}</b><div class="ap">💰 ${fmt(a.price)}</div><small>${last ? `${last.who} 입찰!` : '첫 입찰을 기다리는 중…'} · 입찰 ${a.bids.length}회</small></div>`;
  if (box._h !== html) { box.innerHTML = html; box._h = html; }
}

/* ---------- 패널 ---------- */
const PANELS = { hunt: '🏹 모험', craft: '🔨 제작', inv: '📦 창고', market: '🛒 시장', codex: '📖 도감', grow: '⭐ 성장', biz: '🏪 사업', rev: '💬 모험가 후기', chron: '📜 연대기', quest: '📖 퀘스트', settings: '⚙️ 설정' };
export function openPanel(name) {
  if (UI.busy) return;
  UI.panel = name; name === 'market' ? pushScene('market') : popScene('market');
  $('#panel').classList.remove('hidden'); $('#panel').dataset.p = name; document.body.dataset.panel = name;
  $('#panelTitle').textContent = PANELS[name];
  document.querySelectorAll('#dock button').forEach(b => b.classList.toggle('on', b.dataset.id === name));
  $('#moreBtn')?.classList.toggle('on', !!$(`#dockMoreBox [data-id="${name}"]`));
  renderPanel(); W.onPanel?.(true);
}
export function closePanel() { popScene('market'); W.onPanel?.(false); UI.panel = null; UI.live = null; $('#panel').classList.add('hidden'); delete document.body.dataset.panel; document.querySelectorAll('#dock button').forEach(b => b.classList.remove('on')); }
/** 하단 메뉴 '더보기' — 자주 안 쓰는 5개(도감·성장·사업·후기·연대기)를 접어 둔 작은 서랍 */
export function dockMore(open) {
  const box = $('#dockMoreBox'), btn = $('#moreBtn'); if (!box) return;
  const on = open ?? box.classList.contains('hidden');
  box.classList.toggle('hidden', !on); btn.classList.toggle('open', on); btn.setAttribute('aria-expanded', on);
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('.dockMore')) dockMore(false); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') dockMore(false); });
export function renderPanel() {
  const b = $('#panelBody'); UI.live = null;
  const f = { hunt: pHunt, craft: pCraft, inv: pInv, market: pMarket, codex: pCodex, grow: pGrow, biz: pBiz, rev: pRev, chron: pChron, quest: pQuest, settings: pSettings }[UI.panel];
  if (f) { const st = b.scrollTop; b.innerHTML = f(); b.scrollTop = st; }
  refreshDisabled();
}
export function refreshDisabled() {
  document.querySelectorAll('#panel [data-need]').forEach(el => { el.disabled = S.gold < +el.dataset.need; });
}

/** 지금 기다리는 손님 중 이 도안(종류)을 찾는 사람 — 모양 취향 포함 */
function craftWanters(bp) {
  const kind = BP[bp].kind;
  return S.customers.filter(c => !c.quest && !c.leaving && (c.kind === kind || c.kind === 'any'));
}
/** 예상 등급: 보통 솜씨면 likely, 잘 두드리면 reach 까지 */
function craftOutlook(sel) {
  const pn = G.gradeProbs(0.5, sel.gem, true), pr = G.gradeProbs(1, sel.gem, true);
  const likely = pn.indexOf(Math.max(...pn));
  let reach = likely; for (let i = GRADES.length - 1; i > likely; i--) if (pr[i] >= 0.05) { reach = i; break; }
  return { likely, reach };
}
/* ---------- 단골 맞춤 주문서 (P3) — 제작 창 의뢰 줄 + 접히는 작은 주문서, 흥정 창 '주문품' 줄, 퀘스트 카드 줄 ---------- */
const ordStars = n => `<span class="oStars" aria-label="별 ${n}개">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;
const ordFormName = o => o.form ? (G.formsOf(o.bp).find(f => f.id === o.form)?.name || '') : '';
/** 조건 요약 한 줄: "금빛 뜨임 · 묵직형 · 품질 70%↑" */
const ordCondTxt = o => [o.tName && `${o.tName} 뜨임`, o.form && ordFormName(o), o.minQ && `품질 ${Math.round(o.minQ * 100)}%↑`].filter(Boolean).join(' · ');
const ordDumTxt = o => [o.wantName && '이름', o.engr && `각인 ${o.engr}`].filter(Boolean).join(' · ');
const ordReady = o => [...S.inv, ...S.show].some(it => G.orderFits(o, it));
const ordSorted = () => [...(S.orders || [])].sort((a, b) => G.ordLeft(a) - G.ordLeft(b));
/** 작은 주문서: 단골 말투 사연 + 필수(종류·금속) + 채점 조건 2개 + 덤 + 기한·보상 */
function orderSheet(o) {
  const R = G.REG[o.reg], left = G.ordLeft(o), blank = S.rack.find(b => b.ord === o.id), ready = ordReady(o);
  const li = (k, html) => `<li class="${k}">${html}</li>`;
  const conds = [li('must', `<i class="osK">필수</i><b>${esc(G.ordName(o))}</b><small>더 좋은 금속도 괜찮아요</small>`)];
  if (o.tName) conds.push(li('c', `<i class="osK">별</i><i class="tSw" style="--tc:${temperCss(o.tx)}"></i>뜨임 색 <b>${o.tName}</b>`));
  if (o.form) conds.push(li('c', `<i class="osK">별</i>모양 <b>${esc(ordFormName(o))}</b>`));
  if (o.minQ) conds.push(li('c', `<i class="osK">별</i>품질 <b>${Math.round(o.minQ * 100)}%</b> 이상`));
  const dum = ordDumTxt(o);
  if (dum) conds.push(li('dum', `<i class="osK">덤</i>${o.wantName && o.engr ? `이름을 지어 주고 각인 <b class="osEn">${o.engr}</b>도 새겨 주면` : o.wantName ? '이름을 지어 주면' : `각인 <b class="osEn">${o.engr}</b> 하나 새겨 주면`} <small>골드·호감 조금 더 · 안 해도 괜찮아요</small>`));
  const tabs = (S.orders || []).length > 1 ? `<div class="osTabs">${ordSorted().map(x => `<button class="${x.id === o.id ? 'on' : ''}" data-act="ordView" data-id="${x.id}">${esc(G.REG[x.reg].name.split(' ').pop())}</button>`).join('')}</div>` : '';
  const act = ready ? `<span class="osReady">✓ 창고에 주문품이 있어요 — ${esc(R.name.split(' ').pop())}${G.jo(R.name.split(' ').pop(), '이').slice(R.name.split(' ').pop().length)} 곧 찾으러 와요</span>`
    : blank && UI.craftTab === 'rack' ? `<span class="osReady">🧰 아래 주문용 반제품을 마무리하면 돼요</span>` : blank ? `<button class="cfFill" data-act="craftTab" data-id="rack">🧰 선반의 주문용 반제품 마무리</button>`
    : `<button class="cfFill" data-act="ordFill" data-id="${o.id}">이 주문으로 맞추기</button>`;
  return `<div class="ordSheet">${tabs}
    <div class="osHead"><span class="osAv">${avOf(R, R.icon)}</span><div class="osWho"><b>${esc(R.name)}의 주문서</b><small>${left > 0 ? `${left}일 남음` : '오늘까지'} · 보상 시세의 ${G.ORD_STAR_MULT[2]}~${G.ORD_STAR_MULT[5]}배</small></div></div>
    <p class="osStory">"${esc(o.story)}"</p>
    <ul class="osConds">${conds.join('')}</ul>
    <div class="osAct">${act}</div></div>`;
}
/** 제작 창(단조·선반 공통) 맨 위 주문 줄 + 펼친 주문서 */
function ordBlock() {
  const L = ordSorted(); if (!L.length) return '';
  const o = L.find(x => x.id === UI.ordOpen) || L[0], R = G.REG[o.reg];
  const open = UI.ordOpen === o.id, ready = ordReady(o), blank = S.rack.find(b => b.ord === o.id);
  const cond = ordCondTxt(o);
  const tail = ready ? '<span class="cfOk">✓ 준비됨</span>' : blank && UI.craftTab !== 'rack' ? `<button class="cfFill" data-act="craftTab" data-id="rack">선반</button>` : !blank && (S.sel.bp !== o.bp || UI.craftTab === 'rack') ? `<button class="cfFill" data-act="ordFill" data-id="${o.id}">맞추기</button>` : '';
  return `<div class="cfOrder ord ${open ? 'open' : ''}"><span class="cfOi">📜</span><button class="cfOt cfOb" data-act="ordView" data-id="${o.id}" title="주문서 펼치기">${esc(R.name.split(' ').pop())}의 주문 · <b>${esc(G.ordName(o))}</b>${cond ? ` · ${esc(cond)}` : ''} · ${G.ordLeft(o)}일${L.length > 1 ? ` <em>+${L.length - 1}</em>` : ''}</button>${tail}<i class="cfCar">${open ? '▴' : '▾'}</i></div>${open ? orderSheet(o) : ''}`;
}
/** 손님 의뢰 한 줄: 의뢰 손님 > 단골 주문서 > 종류가 안 맞는 손님 > 이 물건을 기다리는 손님. 없으면 빈 칸 */
function craftOrderLine(sel, fm) {
  const bp = BP[sel.bp];
  const row = (ic, txt, btn) => `<div class="cfOrder ${btn ? '' : 'ok'}"><span class="cfOi">${ic}</span><span class="cfOt">${txt}</span>${btn || ''}</div>`;
  const fill = (bpId, form, label = '채우기') => `<button class="cfFill" data-act="cfFill" data-bp="${bpId}" data-form="${form || ''}">${label}</button>`;
  const okForm = (bpId, f) => f && G.formsOf(bpId).some(x => x.id === f);
  const qc = S.customers.find(c => c.quest), q = qc && G.questOf(qc);
  if (q && S.bps[q.bp]) {
    const need = `<b>${BP[q.bp].name}</b>${q.minGrade ? ` · ${GRADES[q.minGrade].name} 이상` : ''}`;
    return sel.bp !== q.bp ? row(q.icon, `${esc(q.who)}의 의뢰 · ${need}`, fill(q.bp)) : row('✓', `${esc(q.who)}의 의뢰 · ${need}`);
  }
  if (S.orders?.length) return ordBlock();
  const wait = S.customers.filter(c => !c.quest && !c.leaving && c.kind);
  if (wait.length && !wait.some(c => c.kind === 'any' || c.kind === bp.kind)) {
    const c = wait[0], alt = BLUEPRINTS.filter(x => S.bps[x.id] && G.bpOpen(x.id) && x.kind === c.kind).sort((x, y) => x.qty - y.qty)[0];
    if (alt) return row('🛎️', `${esc(c.name)} 손님 · <b>${KINDS[c.kind]}</b> 찾는 중`, fill(alt.id, okForm(alt.id, c.likes) ? c.likes : ''));
  }
  const wants = craftWanters(sel.bp), fan = wants.find(c => c.likes === fm.id) || wants.find(c => !c.likes) || wants[0];
  if (!fan) return '';
  const lf = likeForm(fan);
  if (lf && fan.likes !== fm.id && okForm(sel.bp, fan.likes)) return row('🛎️', `${esc(fan.name)} 손님 · <b>${lf.name}</b> 취향`, fill(sel.bp, fan.likes, '맞추기'));
  return row('🛎️', `${esc(fan.name)} 손님이 기다리는 물건${fan.likes === fm.id ? ' · 취향 <b class="up">+8%</b>' : ''}`);
}
function pCraft() {
  // 한 화면 제작: 종류 → 금속 → 단조 시작. 모양·보석·유니크·특별 공정·도제 지시는 '세부 설정'에 접어 둔다.
  const sel = S.sel, bp = BP[sel.bp], fm = G.formOf(sel);
  const rackOn = S.up.appr > 0 || S.rack.length;
  if (!rackOn) UI.craftTab = 'forge';
  const tabs = rackOn ? `<div class="cfSeg">${[['forge', '🔥 단조'], ['rack', `🧰 선반 <small>${S.rack.filter(b => !b.ord).length}/${G.rackCap()}${S.rack.some(b => b.ord) ? ' 📜' : ''}</small>`]].map(([k, n]) => `<button class="${(UI.craftTab || 'forge') === k ? 'on' : ''}" data-act="craftTab" data-id="${k}">${n}</button>`).join('')}</div>` : '';
  if (UI.craftTab === 'rack') return tabs + pRack();
  const bps = BLUEPRINTS.filter(b => G.bpOpen(b.id) && S.bps[b.id]);
  const mts = METALS.filter(m => G.metalUse(m.id));
  let h = tabs + craftOrderLine(sel, fm);
  // 1) 종류
  h += `<div class="cfLbl">종류${BLUEPRINTS.some(b => G.bpOpen(b.id) && !S.bps[b.id]) ? '<small>새 도안은 🛒 시장에서</small>' : ''}</div>
    <div class="cfBps">${bps.map(b => `<button class="cfBp ${sel.bp === b.id ? 'on' : ''}" data-act="selBp" data-id="${b.id}" title="${KINDS[b.kind]}">${icon({ bp: b.id, metal: sel.metal, gem: 'none' }, 96)}<span>${b.name}</span></button>`).join('')}</div>`;
  // 2) 금속
  h += `<div class="cfLbl">금속</div><div class="cfMts">${mts.map(m => `<button class="cfMt ${sel.metal === m.id ? 'on' : ''}" data-act="selMetal" data-id="${m.id}"><i style="background:linear-gradient(135deg,${m.c[0]},${m.c[1]} 55%,${m.c[2]})"></i><span>${m.name}</span><small>${fmt(S.mats[m.id])}</small></button>`).join('')}</div>`;
  // 3) 요약 + 단조 시작
  const cost = G.craftCost(sel), ol = craftOutlook(sel);
  const lo = G.baseValue(sel, ol.likely, 0.3), hi = G.baseValue(sel, ol.reach, 1);
  const have = Math.floor(S.mats[sel.metal]), haveOk = have >= bp.qty;
  const gemHave = sel.gem !== 'none' ? (S.gems[sel.gem] || 0) : 0;
  const extra = [fm.id !== 'std' ? fm.name : '', sel.gem !== 'none' ? GM[sel.gem].name : '', sel.uniq ? (G.UNIQUES.find(u => u.id === sel.uniq)?.name || '') : ''].filter(Boolean);
  h += `<div class="cfSum">
    <div class="cfPv">${icon({ ...sel, g: 0 }, 120)}</div>
    <div class="cfSi"><b>${MT[sel.metal].name} ${bp.name}</b>${extra.length ? `<small class="cfEx">${esc(extra.join(' · '))}</small>` : ''}
      <div class="cfOl">예상 ${gTag(ol.likely)}${ol.reach > ol.likely ? `~${gTag(ol.reach)}` : ''} <span>💰 ${fmt(lo)}~${fmt(hi)}</span></div>
      <div class="cfMat"><span class="${haveOk ? 'ok' : 'lack'}">${MT[sel.metal].name} ${fmt(have)}/${bp.qty}</span>${sel.gem !== 'none' ? `<span class="${gemHave >= 1 ? 'ok' : 'lack'}">${GM[sel.gem].name} ${gemHave}/1</span>` : ''}${cost.gold ? `<em>부족분 💰${fmt(cost.gold)}</em>` : ''}</div>
    </div></div>`;
  h += `<button class="btn primary wide cfGo" data-act="forge" ${G.canCraft(sel) ? '' : 'disabled'}>🔥 직접 단조하기${S.special && S.stage >= 1 ? ' ✨' : ''}</button>`;
  // 4) 세부 설정 (접힘)
  const on = !!UI.craftMore;
  const sumBits = [S.special && S.stage >= 1 ? '룬 각인' : '', S.goldHam > 0 ? `황금 망치 ${S.goldHam}` : ''].filter(Boolean);
  h += `<button class="cfMore ${on ? 'on' : ''}" data-act="craftMore"><span>세부 설정</span><small>${esc(sumBits.join(' · ') || '모양' + (GEMS.filter(g => G.gemUse(g.id)).length > 1 ? ' · 보석' : '') + (S.stage >= 1 ? ' · 특별 공정' : '') + (S.up.appr > 0 ? ' · 도제' : ''))}</small><i>${on ? '▴' : '▾'}</i></button>`;
  if (on) {
    const wants = craftWanters(sel.bp);
    let d = `<div class="cfRow"><span class="cfK">모양</span><div class="cfChips">${G.formsOf(sel.bp).map(f => { const who = wants.find(c => c.likes === f.id); return `<button class="cfChip ${fm.id === f.id ? 'on' : ''}" data-act="selForm" data-id="${f.id}" title="${esc(f.line)}">${f.ico} ${f.name}${who ? '<em>🛎️</em>' : ''}</button>`; }).join('')}</div></div>`;
    d += `<p class="cfNote">${esc(fm.line || '')}</p>`;
    const gems = GEMS.filter(g => G.gemUse(g.id));
    if (gems.length > 1) d += `<div class="cfRow"><span class="cfK">보석</span><div class="cfChips">${gems.map(g => `<button class="cfChip ${sel.gem === g.id ? 'on' : ''}" data-act="selGem" data-id="${g.id}" title="${esc(g.id !== 'none' ? g.opt + (g.b ? ' · 등급↑' : '') : '보석 없이')}">${g.id === 'none' ? '없음' : `<i class="cfGem" style="--a:${g.c[0]};--b:${g.c[1]}"></i>${g.name}<small>${S.gems[g.id] || 0}</small>`}</button>`).join('')}</div></div>`;
    if (sel.gem !== 'none') d += `<p class="cfNote">${esc(GM[sel.gem].opt)}${GM[sel.gem].b ? ' · 등급↑' : ''}</p>`;
    const myU = G.UNIQUES.filter(u => S.uniq[u.id] > 0);
    if (myU.length) d += `<div class="cfRow"><span class="cfK">유니크</span><div class="cfChips">${[{ id: '' }, ...myU].map(u => u.id ? `<button class="cfChip ${sel.uniq === u.id ? 'on' : ''}" data-act="selUniq" data-id="${u.id}" title="${esc(u.desc || '')} · ${GRADES[u.minG].name} 이상 보장">${u.icon} ${esc(u.name.length > 6 ? u.name.slice(0, 6) + '…' : u.name)}<small>${S.uniq[u.id]}</small></button>` : `<button class="cfChip ${!sel.uniq ? 'on' : ''}" data-act="selUniq" data-id="">안 넣기</button>`).join('')}</div></div>`;
    if (S.stage >= 1) d += `<button class="cfSw ${S.special ? 'on' : ''}" data-act="special"><i></i><span>특별 공정 · 룬 각인<small>망치질 뒤 길 잇기 퍼즐 · 품질 최대 +60%${S.fold.wins ? ` · 성공 ${S.fold.wins}번` : ''}</small></span></button>`;
    const ms = G.mastery(sel), st = craftStyle(sel.bp);
    d += `<p class="cfInfo">${G.isMastered(sel) ? '⚡ 손에 익은 조합' : `숙련 <span class="cfPips">${[0, 1, 2].map(i => `<i class="${i < ms.n ? 'on' : ''}"></i>`).join('')}</span>`} · 제작법 ${st.icon} ${st.name}${S.goldHam > 0 ? ` · 🔨 황금 망치 ${S.goldHam}개` : ''}</p>`;
    if (S.up.appr > 0) {
      const w = S.work;
      d += `<div class="cfAppr"><div class="cfK">도제 ${S.up.appr}명 <small>${G.workInterval().toFixed(1)}초마다 1점 · 지금 ${MT[w.metal].name} ${BP[w.bp].name}${w.gem !== 'none' ? ' + ' + GM[w.gem].name : ''}</small></div>
        <div class="cfBtns"><button class="cfB" data-act="workSet">이 조합으로 지시</button><button class="cfB ${w.on ? 'on' : ''}" data-act="workToggle">${w.on ? '작업 중' : '쉬는 중'}</button><button class="cfB" data-act="workDest">${w.dest === 'sell' ? '일반품 도매' : '일반품 창고'}</button></div></div>`;
    }
    h += `<div class="cfDet">${d}</div>`;
  }
  UI.live = () => { document.querySelectorAll('#panel [data-act=forge]').forEach(b => b.disabled = !G.canCraft(S.sel) || UI.busy); };
  return h;
}

/* ---------- 작업대 선반: 도제가 모양을 잡아 둔 반제품 → 리네가 담금질로 마무리 ---------- */
function pRack() {
  const L = [...S.rack].sort((a, b) => b.g0 - a.g0 || b.rough - a.rough), cap = G.rackCap();
  document.querySelector('#dock [data-id=craft]')?.classList.remove('nb');
  let h = ordBlock() + `<p class="rackLead">도제가 모양까지 잡아 둔 쇠예요. 담금질하고 뜨임 색을 맞춰 마무리하면 값이 몇 배로 뛰어요.</p>`;
  L.sort((a, b) => (b.ord ? 1 : 0) - (a.ord ? 1 : 0));   // 주문용 반제품은 맨 위
  if (!L.length) return h + `<div class="rackEmpty">${S.up.appr > 0 ? '선반이 비었어요 — 도제가 결 좋은 쇠를 뽑으면 여기 올려 둬요' : '도제를 들이면 고급 이상 반제품이 여기 쌓여요'}</div>`;
  h += `<div class="rackList">${L.map(b => {
    const gr = GRADES[b.g0], est = G.baseValue(b, b.g0, b.rough * 0.4 + 0.54), fm = G.finMastery(b.bp), qk = G.canQuickFinish(b);
    const pips = Math.round(b.rough / 0.6 * 4);
    const od = G.orderForBlank(b), oR = od && G.REG[od.reg];
    const ordTag = od ? `<span class="bOrd" title="${esc(oR.name)}의 주문">📜 ${esc(oR.name.split(' ').pop())} 주문${od.tName ? ` · <i class="tSw" style="--tc:${temperCss(od.tx)}"></i>${od.tName}` : ''}</span>` : '';
    return `<div class="blank ${b.ord ? 'ord' : ''}" style="--gc:${gr.color}">
      <div class="bIc">${icon({ bp: b.bp, metal: b.metal, gem: b.gem, form: b.form, g: 0 }, 96)}</div>
      <div class="bInfo"><b>${G.blankName(b)}</b><span class="bG">${gr.name} 결</span>${ordTag}
        <div class="bRough" title="결이 고를수록 마무리 품질이 높아요"><small>결</small>${[0, 1, 2, 3].map(i => `<i class="${i < pips ? 'on' : ''}"></i>`).join('')}</div>
        <small class="bVal">도매 ${fmt(G.blankValue(b))} → 마무리 <b>약 ${fmt(est)}</b></small></div>
      <div class="bAct"><button class="btn sm primary" data-act="finish" data-id="${b.id}" ${UI.busy ? 'disabled' : ''}>마무리하기</button>
        ${qk ? `<button class="btn sm" data-act="quickFin" data-id="${b.id}" title="손에 익은 마무리 · 품질 ${Math.round(G.quickFinishScore(b) * 100)}%">⚡ 숙련</button>` : ''}
        ${b.ord ? '' : `<button class="btn sm ghost" data-act="sellBlank" data-id="${b.id}">도매</button>`}</div></div>`;
  }).join('')}</div>`;
  const anyM = L.find(b => !G.canQuickFinish(b));
  if (anyM) { const n = G.finMastery(anyM.bp).n; h += `<p class="hint soft">${BP[anyM.bp].name} 마무리를 '좋아!' 이상으로 ${G.MASTER_N}번 하면 숙련 마무리가 열려요 (${n}/${G.MASTER_N})</p>`; }
  h += `<p class="hint soft">선반 ${L.filter(b => !b.ord).length}/${cap} · 꽉 차면 가장 거친 반제품부터 도매로 넘겨요${L.some(b => b.ord) ? ' · 주문용은 칸을 차지하지 않아요' : ''}</p>`;
  return h;
}
/** 마무리 담금질: 물(빠르고 위험·끝이 높음) / 기름(느리고 안전·끝이 8할)을 고른 뒤 바늘이 색 구간에 올 때 넣기 */
export function finishQuenchGame(diff, anchor) {
  const c = 0.32 + Math.random() * 0.4, p = toScreen(anchor);
  const PR = { water: { hw: 0.05, T: 0.9 }, oil: { hw: 0.1, T: 1.55 } };
  let proc = null, t0 = null, hw = 0, keyH = null, box = null;
  const pickP = k => {
    if (proc || !box) return; proc = k; hw = PR[k].hw * diff * skillW();
    box.classList.add('go', k);
    const z = box.querySelector('.zone'); z.style.left = (c - hw) * 100 + '%'; z.style.width = hw * 200 + '%';
    box.querySelector('.mgH').innerHTML = k === 'water' ? '물 — 빠르게 식어요 · 색이 맞을 때 <kbd>Space</kbd>' : '기름 — 천천히 식어요 · 색이 맞을 때 <kbd>Space</kbd>';
    SFX.click();
  };
  return miniLoop({ kind: 'quench', hold: 380,
    html: `<div class="mg quench fin" style="left:${p.x}px;top:${Math.max(60, p.y - 220)}px">${gTitle('quench', '담금질', '마무리')}
      <div class="qPick"><button data-proc="water">${glyph('quench')}<b>물</b><small>빠름 · 끝이 높음<br>빗나가면 잔금</small><kbd>1</kbd></button><button data-proc="oil">${glyph('quench')}<b>기름</b><small>순함 · 안전<br>품질 끝 8할</small><kbd>2</kbd></button></div>
      <div class="gScale h">${gScale(false)}<div class="bar2"><div class="zone"><i></i></div><div class="needle"></div></div></div>
      <div class="mgH">무엇에 식힐까요? <kbd>1</kbd> 물 · <kbd>2</kbd> 기름</div></div>`,
    frame(t, el) {
      if (!box) { box = el.querySelector('.mg'); keyH = e => { if (e.key === '1') pickP('water'); else if (e.key === '2') pickP('oil'); }; addEventListener('keydown', keyH); }
      if (!proc) { if (t > 14) pickP('oil'); return; }   // 오래 고르지 않으면 순한 기름으로
      if (t0 == null) t0 = t;
      const T = PR[proc].T, tt = t - t0, ph = (tt / T) % 2, x = ph < 1 ? ph : 2 - ph;
      this.x = x; (this.nd ||= box.querySelector('.needle')).style.left = x * 100 + '%'; mgw('quench', { x, c, hw });
      if (tt > T * 4) return { score: 0.15 };
    },
    press(t, e) {
      if (!proc) { const b = e?.target?.closest?.('[data-proc]'); if (b) pickP(b.dataset.proc); return null; }
      if (t0 == null) return null;
      const d = Math.abs(this.x - c); return { score: d < hw * 0.4 ? 1 : d < hw ? 0.75 : Math.max(0.15, 0.5 - d * 2) };
    } }).then(score => { removeEventListener('keydown', keyH); return { score, proc: proc || 'oil' }; });
}
/* 뜨임 색 눈금 (css --gg-temper · forgeitem tmpCol 과 같은 흐름) — 안내 글의 작은 색 조각용 */
const TSTOPS = [[0, '#b0b4b8'], [0.12, '#ded4b6'], [0.25, '#e2c478'], [0.39, '#ce983e'], [0.52, '#9c5c30'], [0.61, '#7c3e52'], [0.69, '#603a84'], [0.8, '#344e96'], [0.92, '#607c98'], [1.05, '#848e96']];
const temperCss = x => { let i = 0; while (i < TSTOPS.length - 2 && x > TSTOPS[i + 1][0]) i++; const [a, ca] = TSTOPS[i], [b, cb] = TSTOPS[i + 1]; return new THREE.Color(ca).lerp(new THREE.Color(cb), Math.max(0, Math.min(1, (x - a) / (b - a)))).getStyle(); };
/** 뜨임 색: 다 식힌 쇠를 따뜻한 모루에 눕히면 색 띠가 짚색 → 금빛 → 구릿빛 → 보라 → 청색으로 기어간다.
 *  물건에 알맞은 색이 날 가운데에 오면 Space(한 번). 안 누르면 끝까지 가서 지나침. 약 3~6초 */
export function temperGame(bp, diff, ord) {   // ord = { x, who } — 단골 주문서가 정한 색이 있으면 그 색이 목표
  const c = ord?.x ?? G.temperTarget(bp), edge = G.temperIsEdge(bp), hw = 0.085 * Math.min(1.25, diff) * skillW(), T = 5.4, lead = 0.6;
  const nm = G.temperName(c);
  const why = ord ? `📜 ${esc(ord.who)} 주문 · ` : `${BP[bp].name} · ${G.temperWhy(bp)}엔 `;
  let X = -0.06;
  const sc = x => { if (edge && x >= TEMPER.blue) return 0.2; const d = Math.abs(x - c); return d < hw * 0.4 ? 1 : d < hw ? 0.75 : Math.max(0.2, 0.6 - (d - hw) * 2.2); };
  return miniLoop({ kind: 'temper', hold: 380,
    html: `<div class="mg temper">${gTitle('temper', '뜨임 색', '마무리')}
      <div class="gScale h">${gScale(false, true)}<div class="bar2">${gZone(false, c, hw)}<div class="needle"></div></div></div>
      <div class="mgH"><i class="tSw" style="--tc:${temperCss(c)}"></i>${why}<b>${nm}</b> — 그 색이 날 가운데 오면 <kbd>Space</kbd></div></div>`,
    frame(t, box) {
      const u = Math.max(0, t - lead) / T, x = -0.06 + 1.1 * u * (0.8 + 0.2 * u);   // 처음엔 느긋하게, 뒤로 갈수록 조금 빨리(진짜 뜨임처럼)
      X = x; (this.nd ||= box.querySelector('.needle')).style.left = Math.max(0, Math.min(1, x)) * 100 + '%';
      mgw('temper', { x, c, hw });
      if (x >= 1.04) return { score: sc(x) };
    },
    press() { return X < 0.05 ? null : { score: sc(X) }; },   // 색이 오르기 전 누름(담금질 때 누른 손)은 무시
  }).then(score => ({ score, x: X, soft: edge && X >= TEMPER.blue }));
}

function pHunt() {
  const bReady = S.bounty && (S.bounty.list.some(b => b.done && !b.got) || G.chestReady());
  const tabs = `<div class="tabs">${[['hunt', '🏹 사냥'], ['mine', '⛏️ 광산'], ['bounty', '📜 현상 의뢰' + (bReady ? ' •' : '')], ['ward', '👗 옷장']].map(([k, n]) => `<button class="tab ${UI.advTab === k ? 'on' : ''}" data-act="advTab" data-id="${k}">${n}</button>`).join('')}</div>`;
  return tabs + (UI.advTab === 'ward' ? wardrobeHtml() : UI.advTab === 'mine' ? pMine() : UI.advTab === 'bounty' ? pBounty() : pHuntList());
}
function pBounty() {
  G.tickBounty();
  const B = S.bounty;
  let h = `<p class="hint">매일 새 의뢰 3개. 다 끝내면 <b>보물상자</b>에서 <b>유니크 소재</b>가 반드시 나와요. 특별 의뢰(손님 의뢰)를 끝내도 유니크 소재를 받습니다.</p>`;
  h += B.list.map((b, i) => `<div class="row bnt ${b.done ? 'done' : ''} ${b.got ? 'got' : ''}"><span class="hIco">${b.icon}</span><div class="grow"><b>${b.name}</b><div class="bar"><i style="width:${Math.min(100, b.prog / b.n * 100)}%"></i></div><small>${fmt(b.prog)} / ${fmt(b.n)} · 보상 💰${fmt(b.gold)} 🎟️1</small></div>
    ${b.got ? '<span class="ok">✔</span>' : `<button class="btn sm ${b.done ? 'primary' : ''}" data-act="claimB" data-id="${i}" ${b.done ? '' : 'disabled'}>받기</button>`}</div>`).join('');
  const ready = G.chestReady(), opened = B.chest;
  h += `<button class="chest ${ready ? 'ready' : ''} ${opened ? 'open' : ''}" data-act="openChest" ${ready ? '' : 'disabled'}><span class="cIco">${opened ? '📭' : '🎁'}</span><div><b>${opened ? '오늘 보물상자는 열었어요' : ready ? '보물상자 열기!' : '보물상자'}</b><small>${opened ? '내일 새 의뢰가 와요' : `의뢰 ${B.list.filter(b => b.got).length}/3 · 유니크 소재 확정 + 티켓 2장`}</small></div></button>`;
  const own = G.UNIQUES.filter(u => S.firsts['u_' + u.id]).length;
  h += `<div class="sec">유니크 소재 도감 <small>${own}/${G.UNIQUES.length}</small></div><div class="uqGrid">${G.UNIQUES.map(u => { const seen = S.firsts['u_' + u.id]; return `<div class="uqCard ${seen ? '' : 'lock'}" style="--uc:${u.col}" title="${seen ? u.desc : ''}"><span>${seen ? u.icon : '❔'}</span><b>${seen ? u.name : '???'}</b><small>${seen ? `보유 ${S.uniq[u.id] || 0} · ${GRADES[u.minG].name}↑ 보장` : STAGES[u.stage].name}</small></div>`; }).join('')}</div>`;
  UI.live = null;
  return h;
}
function pMine() {
  const cd = G.mineCDLeft();
  let h = `<p class="hint">곡괭이 하나 들고 갱도로. 바위의 ✨약점을 때리면 빨리 깨지고, 깰수록 깊이 내려가 좋은 광석이 나옵니다.</p>`;
  h += `<div class="sec">갱도 ${cd > 0 ? `<small class="down">⏳ 숨 고르는 중 ${Math.ceil(cd / 1000)}초</small>` : ''}</div>`;
  for (const v of G.VEINS) {
    if (!G.mineOpen(v)) { h += `<div class="row lock hunt"><span class="hIco">🔒</span><div class="grow"><b>???</b><br><small>${STAGES[v.stage].name}부터</small></div></div>`; continue; }
    const M = S.mines[v.id];
    h += `<div class="row hunt" style="--b1:${v.bg[0]};--b2:${v.bg[1]}"><span class="hIco">${v.icon}</span><div class="grow"><b>${v.name}</b><br><small>${v.desc}</small><br><small>나오는 것 ${v.ores.map(o => (o.gem ? '✨' : '') + G.lootName(o.k)).join(' · ')}</small>${M ? `<br><small>${M.runs}회 · 바위 ${M.rocks} · 최고 깊이 ${M.best} <span class="up">(다음엔 깊이 ${Math.floor(M.best / 2)}부터)</span></small>` : ''}</div>
      <button class="btn sm primary" data-act="mineGo" data-id="${v.id}" ${cd > 0 ? 'disabled' : ''}>캐러 가기</button></div>`;
  }
  if (S.stage < 1) h += `<p class="hint">길바닥 신세엔 광산 출입증이 없어요. 골목 대장간을 빌리면 열립니다.</p>`;
  UI.live = () => { const left = G.mineCDLeft(); document.querySelectorAll('#panel [data-act=mineGo]').forEach(b => b.disabled = left > 0 || UI.busy); };
  return h;
}
function pHuntList() {
  const st = G.huntStats(), cd = G.huntCDLeft();
  const ws = S.inv.filter(x => x.atk > 0).sort((a, b) => b.atk - a.atk).slice(0, 8);
  const as = S.inv.filter(x => x.def > 0).sort((a, b) => b.def - a.def).slice(0, 8);
  const LO = buildLoadout(st.w, st.a);
  const dlt = (k, it) => { if (cur0(k) === it) return ''; const c = dgCompare(LO, k, it), d = k === 'w' ? c.dDps : c.dHp; return Math.abs(d) < 0.5 ? '' : ` <b class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${fmt(Math.abs(Math.round(d)))}</b>`; };
  const cur0 = k => (k === 'w' ? st.w : st.a) || null;
  const gear = (list, k, cur) => `<div class="chips">${k === 'w' ? `<button class="chip ${!cur ? 'on' : ''}" data-act="equip" data-k="w" data-id=""><span class="big">🔨</span><span>낡은 망치</span><small>⚔️ 4</small></button>` : `<button class="chip ${!cur ? 'on' : ''}" data-act="equip" data-k="a" data-id=""><span class="big">👕</span><span>앞치마</span><small>🛡️ 0</small></button>`}
    ${list.map(it => `<button class="chip ${cur && cur.id === it.id ? 'on' : ''}" data-act="equip" data-k="${k}" data-id="${it.id}" style="--gc:${GRADES[it.g].color}">${icon(it, 56)}<span>${esc(it.name.length > 9 ? it.name.slice(0, 9) + '…' : it.name)}</span><small>${k === 'w' ? '⚔️ ' + it.atk : '🛡️ ' + it.def}${it.hk ? ' · 처치 ' + it.hk : ''}${dlt(k, it)}</small></button>`).join('')}</div>`;
  let h = `<div class="meCard"><div class="mePic">👩‍🦰</div><div class="grow"><b>리네</b> <small>Lv.${S.lv}</small><div class="stat3"><span>❤️ ${st.hp}</span><span>⚔️ ${Math.round(st.atk)}</span><span>🛡️ ${st.def}</span></div></div><button class="btn xs" data-act="equipBest">최고 장비 자동</button></div>`;
  const sk = skillSlots(LO);
  let g = `<div class="dgLoadout"><div class="row1"><b>${LO.cls}</b> <small>초당 피해</small> <b class="up">${fmt(Math.round(LO.dps))}</b> <small>· ❤️ ${fmt(Math.round(LO.hp))}${LO.metalTag ? ' · ' + esc(LO.metalTag) : ''}</small></div>
    <div class="row2">${sk.map(x => `<span class="${x.ab ? '' : 'off'}" title="${esc(x.ab ? x.ab.desc : x.lock)}"><kbd>${x.key}</kbd>${x.ab ? x.ab.icon + ' ' + esc(x.ab.name) : '🔒 ' + x.lock}</span>`).join('')}</div>
    ${LO.aspects.length ? `<div class="row3">${LO.aspects.map(a => `<span>✦ ${esc(a.name)}</span>`).join('')}</div>` : ''}</div>`;
  g += `<div class="sec">무기 <small>내가 만든 무기의 공격력이 그대로 전투력</small></div>${gear(ws, 'w', st.w)}`;
  // 방어구·장신구: 종이 인형 칸 + 고른 칸의 후보
  const E = G.equipOf(), SL = UI.eqSlot && EQ_SLOTS.includes(UI.eqSlot) ? UI.eqSlot : 'chest', curS = E[SL];
  const val = it => (it?.def || 0) + (it?.atk || 0);
  g += `<div class="sec">방어구 · 장신구 <small>부위마다 하나씩 — 방어는 모두 더해지고, 세트 조각을 모으면 세트 효과</small></div>
    <div class="paperDoll">${EQ_SLOTS.filter(k => k !== 'w').map(k => { const it = E[k]; return `<button class="pdSlot pd_${k} ${SL === k ? 'on' : ''} ${it ? 'has' : ''}" data-act="eqSlot" data-k="${k}" style="--gc:${it ? GRADES[it.g].color : 'transparent'}" title="${SLOT_NAME[k]}${it ? ' · ' + esc(it.name) : ''}">${it ? icon(it, 44) : `<span class="big">${SLOT_ICON[k]}</span>`}<small>${SLOT_NAME[k]}</small></button>`; }).join('')}</div>`;
  const cand = S.inv.filter(x => slotOfBp(x.bp) === SL).sort((a, b) => val(b) - val(a)).slice(0, 8);
  g += `<div class="chips"><button class="chip ${!curS ? 'on' : ''}" data-act="equip" data-k="${SL}" data-id=""><span class="big">${SLOT_ICON[SL]}</span><span>비우기</span><small>${SLOT_NAME[SL]}</small></button>
    ${cand.map(it => { const d = val(it) - val(curS); return `<button class="chip ${curS && curS.id === it.id ? 'on' : ''}" data-act="equip" data-k="${SL}" data-id="${it.id}" style="--gc:${GRADES[it.g].color}">${icon(it, 56)}<span>${esc(it.name.length > 9 ? it.name.slice(0, 9) + '…' : it.name)}</span><small>🛡️ ${it.def}${it.atk ? ' ⚔️ ' + it.atk : ''}${curS !== it && d ? ` <b class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</b>` : ''}</small></button>`; }).join('')}
    ${cand.length ? '' : `<p class="hint">${SLOT_NAME[SL]} 장비가 없어요 — 제작에서 ${esc(BLUEPRINTS.filter(b => slotOfBp(b.id) === SL).map(b => b.name).join('·'))} 설계도로 벼려 보세요.</p>`}</div>`;
  g += `<p class="hint">⚔️ 지하 묘실 — 클릭(터치)으로 이동·공격, Q 무기 기술 · W 보석 주문 · E 방어구 기술 · R 필살기 · Space 구르기. 무기 종류가 공격 방식을, 금속이 능력치를, 보석이 주문을 정합니다.</p>`;
  h += `<div class="sec">사냥터 ${cd > 0 ? `<small class="down">⏳ 쉬는 중 ${Math.ceil(cd / 1000)}초</small>` : ''}</div>`;
  for (const hh of G.HUNTS) {
    const open = G.huntOpen(hh), boss = hh.foes[hh.foes.length - 1], rec = Math.round(boss.hp / 6), R = S.hunts[hh.id];
    if (!open) { h += `<div class="row lock hunt"><span class="hIco">🔒</span><div class="grow"><b>???</b><br><small>${STAGES[hh.stage].name}부터</small></div></div>`; continue; }
    const drops = [...new Set(hh.foes.flatMap(f => f.drops.map(d => d.k)))];
    h += `<div class="row hunt" style="--b1:${hh.bg[0]};--b2:${hh.bg[1]}"><span class="hIco">${hh.icon}</span><div class="grow"><b>${hh.name}</b> <small>${hh.foes.map(f => f.icon).join(' ')}</small><br><small>${hh.desc}</small><br>
      <small>얻는 것 ${drops.map(k => G.lootIcon(k) + G.lootName(k)).join(' · ')}</small><br><small class="${st.atk >= rec ? 'up' : 'down'}">권장 공격 ${G.fmt(rec)}</small>${R ? ` <small>· ${R.runs}회 · 처치 ${R.kills}${R.boss ? ' · 👑' + R.boss : ''}</small>` : ''}</div>
      <button class="btn sm primary" data-act="huntGo" data-id="${hh.id}" ${cd > 0 ? 'disabled' : ''}>출발</button></div>`;
  }
  h += `<div class="sec">장비 <small>사냥에 들고 갈 것</small></div>` + g;   // 사냥터·출발이 먼저, 장비는 그 아래
  UI.live = () => { const left = G.huntCDLeft(); document.querySelectorAll('#panel [data-act=huntGo]').forEach(b => b.disabled = left > 0 || UI.busy); };
  return h;
}
function itemCard(it, extra = '') {
  return `<button class="item g${it.g}" style="--gc:${GRADES[it.g].color}" data-act="item" data-id="${it.id}">${icon(it, 88)}${engrB(it)}<span class="nm">${esc(it.name)}</span><span class="pv">💰 ${fmt(G.marketValue(it))}</span>${extra}</button>`;
}
/* 나만의 무기: 각인 배지 · 손님 취향 모양 */
const engrB = it => it.engr ? `<i class="engrB" title="각인">${esc(it.engr)}</i>` : '';
const likeForm = c => c && c.likes ? (G.FORMS[c.kind] || G.FORMS.weapon).find(f => f.id === c.likes) : null;
function pInv() {
  let h = `<div class="sec">진열장 <small>${S.show.length}/${G.showCap()} · 진열품은 명성을 만들고 부자 손님을 부릅니다</small></div>`;
  h += !G.showCap() ? `<p class="hint">길바닥엔 진열장이 없어요. 골목 대장간을 빌리면 생깁니다.</p>` : S.show.length ? `<div class="grid">${S.show.map(it => itemCard(it, '<em class="tagS">진열 중</em>')).join('')}</div>` : `<p class="hint">아끼는 작품을 진열장에 걸어 보세요.</p>`;
  h += `<div class="sec">창고 <small>${S.inv.length}/${G.invCap()}</small> <button class="btn xs" data-act="sellLow">일반·고급 모두 도매</button></div>`;
  h += S.inv.length ? `<div class="grid">${[...S.inv].sort((a, b) => b.g - a.g || b.base - a.base).map(it => itemCard(it)).join('')}</div>` : `<p class="hint">창고가 비었어요. 🔨 제작에서 무언가를 만들어 보세요.</p>`;
  return h;
}
function trend(v) { return v > 1.15 ? `<b class="up">▲${Math.round((v - 1) * 100)}%</b>` : v < 0.87 ? `<b class="down">▼${Math.round((1 - v) * 100)}%</b>` : `<span class="dim">보합</span>`; }
function pMarket() {
  const tabs = `<div class="tabs mkt">${[['whole', '🏭 도매상'], ['shop', '🧺 잡화점' + (S.shop?.ped ? ' 🎒' : '')], ['lot', '🔨 경매' + (S.lot ? ' •' : '')], ['roul', '🎡 룰렛' + (G.roulFree() || S.tix > 0 ? ' •' : '')], ['wear', '👗 옷가게']].map(([k, n]) => `<button class="tab ${UI.mktTab === k ? 'on' : ''}" data-act="mktTab" data-id="${k}">${n}</button>`).join('')}</div>`;
  if (UI.mktTab === 'shop') return tabs + pShop();
  if (UI.mktTab === 'lot') return tabs + pLot();
  if (UI.mktTab === 'roul') return tabs + pRoul();
  if (UI.mktTab === 'wear') return tabs + outfitShopHtml();
  return tabs + pWhole();
}
function pWhole() {
  let h = '';
  if (S.news) h += `<div class="newsCard ${S.news.up ? '' : 'down'}">📰 ${S.news.text}</div>`;
  h += `<div class="sec">물건 시세 <small>손님·도매 가격에 반영</small></div><div class="trends">${Object.entries(KINDS).map(([k, n]) => `<div>${KIND_ICON[k]} ${n}<br>${trend(S.demand[k])}</div>`).join('')}</div>`;
  h += `<div class="sec">금속 <small>시세는 계속 변합니다. 쌀 때 사 두세요</small></div>`;
  for (const m of METALS) {
    if (!G.metalOpen(m.id)) { h += `<div class="row lock"><i class="sw" style="background:#555"></i><div class="grow">???<br><small>${STAGES[m.stage].name}부터</small></div></div>`; break; }
    const p = G.matPrice(m.id);
    h += `<div class="row"><i class="sw" style="background:linear-gradient(135deg,${m.c[0]},${m.c[1]} 55%,${m.c[2]})"></i><div class="grow"><b>${m.name}</b> <small>보유 ${fmt(S.mats[m.id])}</small><br>개당 💰${fmt(p)} ${trend(1 / S.matMod[m.id])}</div>
      <div class="btns">${[1, 10, 50].map(n => `<button class="btn xs" data-act="buyMat" data-id="${m.id}" data-n="${n}" data-need="${p * n}">×${n}</button>`).join('')}</div></div>`;
  }
  const loots = Object.entries(S.loot).filter(([, n]) => n >= 1);
  if (loots.length) {
    h += `<div class="sec">전리품 <small>사냥에서 얻은 것. 잡화상이 사 갑니다</small></div>`;
    for (const [k, n] of loots) { const L = G.LOOT[k]; h += `<div class="row"><span class="hIco sm">${L.icon}</span><div class="grow"><b>${L.name}</b> <small>보유 ${fmt(n)}</small><br>개당 💰${fmt(L.price)}</div><div class="btns"><button class="btn xs" data-act="sellLoot" data-id="${k}" data-n="1">1개</button><button class="btn xs" data-act="sellLoot" data-id="${k}" data-n="9999">모두 💰${fmt(L.price * Math.floor(n))}</button></div></div>`; }
  }
  const gems = GEMS.filter(g => g.id !== 'none' && G.gemOpen(g.id));
  if (gems.length) {
    h += `<div class="sec">보석</div>`;
    for (const g of gems) h += `<div class="row"><i class="sw gemsw" style="--a:${g.c[0]};--b:${g.c[1]};--c:${g.c[2]}"></i><div class="grow"><b>${g.name}</b> <small>보유 ${S.gems[g.id]} · 값 ×${g.mult}${g.b ? ' · 높은 등급 확률↑' : ''}</small><br>💰${fmt(g.price)}</div><div class="btns">${[1, 5].map(n => `<button class="btn xs" data-act="buyGem" data-id="${g.id}" data-n="${n}" data-need="${g.price * n}">×${n}</button>`).join('')}</div></div>`;
  }
  h += `<div class="sec">도안 상점</div><div class="grid">`;
  for (const b of BLUEPRINTS) {
    if (S.bps[b.id]) continue;
    const open = G.bpOpen(b.id);
    h += `<div class="item bpc ${open ? '' : 'lock'}">${icon({ bp: b.id, metal: 'iron' }, 80, !open)}<span class="nm">${open ? b.name : '???'}</span>${open ? `<button class="btn xs primary" data-act="buyBp" data-id="${b.id}" data-need="${b.cost}">💰 ${fmt(b.cost)}</button>` : `<small>${STAGES[b.stage].name}</small>`}</div>`;
  }
  h += `</div>`;
  UI.live = refreshDisabled;
  return h;
}
const sw = k => G.MT[k] ? `<i class="sw" style="background:linear-gradient(135deg,${G.MT[k].c[0]},${G.MT[k].c[1]} 55%,${G.MT[k].c[2]})"></i>` : G.GM[k] ? `<i class="sw gemsw" style="--a:${G.GM[k].c[0]};--b:${G.GM[k].c[1]};--c:${G.GM[k].c[2]}"></i>` : `<span class="hIco sm">${G.lootIcon(k)}</span>`;
const have = k => G.MT[k] ? S.mats[k] : G.GM[k] ? S.gems[k] : S.loot[k] || 0;
const leftTxt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`; };
function pRoul() {
  const c = G.ROUL_COST(), pity = S.roul.pity || 0;
  let h = roulWheelHtml();
  h += `<div class="roulInfo"><span>🎟️ 티켓 <b>${S.tix || 0}</b></span><span>🔨✨ 황금 망치 <b>${S.goldHam || 0}</b></span></div>`;
  h += `<div class="pity"><small>대박 게이지 ${pity}/10 — 10번 안에 황금 망치나 대박이 꼭!</small><div class="bar"><i style="width:${pity * 10}%"></i></div></div>`;
  h += `<div class="btns roulBtns">
    <button class="btn primary" data-act="spin" data-id="free" ${G.roulFree() ? '' : 'disabled'}>${G.roulFree() ? '🎁 오늘의 무료' : '무료는 내일'}</button>
    <button class="btn" data-act="spin" data-id="tix" ${(S.tix || 0) > 0 ? '' : 'disabled'}>🎟️ 티켓</button>
    <button class="btn" data-act="spin" data-id="gold" ${S.gold >= c ? '' : 'disabled'}>💰 ${fmt(c)}</button></div>`;
  h += `<p class="hint">티켓은 판매 8건마다, 두목을 쓰러뜨릴 때, 광산 최고 깊이를 갱신할 때 생겨요. 황금 망치는 다음 직접 단조의 등급을 한 단계 올려 줍니다.</p>`;
  return h;
}
function pShop() {
  const sh = S.shop; if (!sh) return '<p class="hint">가게 문을 여는 중…</p>';
  let h = `<div class="sec">오늘의 특가 <small>${sh.day}일째 · 물건 교체까지 <span class="shopLeft">${leftTxt(sh.until - Date.now())}</span></small></div>`;
  h += `<p class="hint">잡화점 주인이 매일 떨이 물건을 들여놓아요. 수량이 다 떨어지면 끝!</p>`;
  sh.deals.forEach((d, i) => {
    h += `<div class="row deal ${d.stock ? '' : 'out'}"><em class="off">-${d.off}%</em>${sw(d.k)}<div class="grow"><b>${G.lootName(d.k)}</b> <small>보유 ${fmt(have(d.k))} · 남은 수량 ${d.stock}</small><br>개당 💰${fmt(d.price)} <s>${fmt(d.base)}</s></div>
      <div class="btns">${d.stock ? [1, 10].filter(n => n === 1 || d.stock >= n).map(n => `<button class="btn xs" data-act="buyDeal" data-id="${i}" data-n="${n}" data-need="${d.price * n}">×${n}</button>`).join('') + `<button class="btn xs primary" data-act="buyDeal" data-id="${i}" data-n="${d.stock}" data-need="${d.price * d.stock}">싹쓸이</button>` : '<small>품절</small>'}</div></div>`;
  });
  if (sh.ped) {
    h += `<div class="pedCard"><div class="who"><span>🧙‍♂️</span><div><b>떠돌이 행상</b> <small class="pedT">떠나기까지 <span class="pedLeft">${leftTxt(sh.ped.until - Date.now())}</span></small><p>"${esc(sh.ped.line)}"</p></div></div>`;
    sh.ped.items.forEach((d, i) => {
      const early = G.MT[d.k] ? !G.metalOpen(d.k) : G.GM[d.k] ? !G.gemOpen(d.k) : false;
      h += `<div class="row">${sw(d.k)}<div class="grow"><b>${G.lootName(d.k)}</b> ${early ? '<small class="up">아직 시장에 없는 재료!</small>' : ''}<br><small>개당 💰${fmt(d.price)} · 남은 ${d.stock}${early ? ` · 산 만큼은 바로 제작에 쓸 수 있어요${G.MT[d.k] ? ` (도안 하나에 최소 ${Math.min(...BLUEPRINTS.filter(b => S.bps[b.id]).map(b => b.qty))}개)` : ''}` : ''}</small></div>
        <div class="btns">${d.stock ? `<button class="btn xs primary" data-act="buyPed" data-id="${i}" data-n="1" data-need="${d.price}">1개</button>${d.stock > 1 ? `<button class="btn xs" data-act="buyPed" data-id="${i}" data-n="${d.stock}" data-need="${d.price * d.stock}">전부</button>` : ''}` : '<small>품절</small>'}</div></div>`;
    });
    h += `</div>`;
  } else h += `<p class="hint">🎒 떠돌이 행상이 가끔 들러 아직 구할 수 없는 재료를 팔고 가요.</p>`;
  UI.live = () => {
    refreshDisabled();
    const a = document.querySelector('#panel .shopLeft'), b = document.querySelector('#panel .pedLeft');
    if (a) a.textContent = leftTxt(S.shop.until - Date.now());
    if (b && S.shop.ped) b.textContent = leftTxt(S.shop.ped.until - Date.now());
  };
  return h;
}
export function lotCardHtml() {
  const L = S.lot;
  if (!L) return `<div class="lotCard"><div class="lotIco">⏳</div><p>다음 경매 물건을 준비하고 있어요<br><small>${leftTxt((S.lotNext || 0) - Date.now())} 뒤 시작</small></p></div>`;
  const me = L.top === 'me', next = G.lotNextPrice();
  return `<div class="lotCard"><div class="lotIco">${sw(L.k)}</div><div class="lotName">${G.lootName(L.k)} ${fmt(L.n)}개 묶음</div>
    <small>시세 약 💰${fmt(L.value)}</small>
    <div class="lotPrice ${me ? 'me' : ''}">💰 ${fmt(L.price)}</div>
    <div class="lotWho">${L.top ? (me ? '🙋 지금 리네가 최고가!' : `🏷️ ${esc(G.jo(L.who, '이'))} 최고가`) : '아직 입찰자가 없어요 — 시작가'}</div>
    <div class="bar"><i class="lotBar" style="width:${Math.max(0, (L.end - Date.now()) / L.dur * 100)}%"></i></div><small class="lotLeft">${leftTxt(L.end - Date.now())} 남음</small>
    <div class="btns" style="justify-content:center;margin-top:8px"><button class="btn primary" data-act="bidLot" data-need="${next}" ${me ? 'disabled' : ''}>${me ? '최고가 유지 중' : `💰 ${fmt(next)}에 입찰`}</button></div>
    <div class="bids">${[...L.bids].reverse().slice(0, 5).map(b => `<span class="${b.who === '리네' ? 'me' : ''}">${esc(b.who)} — ${fmt(b.price)}</span>`).join('')}</div></div>`;
}
function pLot() {
  if (!G.lotOpen()) return `<p class="hint">재료 경매장은 골목 대장간부터 드나들 수 있어요.</p>`;
  let h = `<p class="hint">재료 묶음을 두고 상인들과 경쟁 입찰! 밀리면 건 돈은 돌려받아요. 막판 입찰은 시간이 조금 늘어납니다. 잘하면 시세보다 싸게 삽니다.</p>`;
  h += `<div class="lotWrap">${lotCardHtml()}</div>`;
  UI.live = () => {
    const L = S.lot, bar = document.querySelector('#panel .lotBar'), lt = document.querySelector('#panel .lotLeft');
    if (L && bar) { bar.style.width = Math.max(0, (L.end - Date.now()) / L.dur * 100) + '%'; bar.parentElement.classList.toggle('low', L.end - Date.now() < 6000); lt.textContent = leftTxt(L.end - Date.now()) + ' 남음'; }
    if (!L) { const w = document.querySelector('#panel .lotWrap'); if (w) w.innerHTML = lotCardHtml(); }
    const b = document.querySelector('#panel [data-act=bidLot]'); if (b) b.disabled = S.lot?.top === 'me' || S.gold < G.lotNextPrice();
  };
  return h;
}
function pCodex() {
  const c = G.codexStats();
  let h = `<div class="codexHead"><b>${c.found}</b> / ${c.total} 발견 <small>칸 하나마다 판매가 +1% · 한 줄을 다 채우면 +15%</small><div class="bar big"><i style="width:${c.found / c.total * 100}%"></i></div></div>`;
  h += `<div class="codex"><div></div>${METALS.map(m => `<div class="ch ${c.cols[m.id] ? 'done' : ''}">${m.name}</div>`).join('')}`;
  for (const b of BLUEPRINTS) {
    h += `<div class="rh ${c.rows[b.id] ? 'done' : ''}">${b.name}</div>`;
    for (const m of METALS) {
      const g = S.codex[b.id + '_' + m.id];
      h += g == null ? `<div class="cc empty">${S.bps[b.id] && G.metalOpen(m.id) ? icon({ bp: b.id, metal: m.id }, 56, true) : '<span>?</span>'}</div>`
        : `<div class="cc" style="--gc:${GRADES[g].color}" title="${m.name} ${b.name} · 최고 ${GRADES[g].name}">${icon({ bp: b.id, metal: m.id, g }, 56)}</div>`;
    }
  }
  return h + `</div>` + castHTML(); // 등장인물 다시 보기 (js/intro.js)
}
function upRow(u) {
  if (u.stage > S.stage) return '';
  const l = S.up[u.k], max = l >= u.max, c = u.cost(l);
  return `<div class="row"><div class="grow"><b>${u.name}</b> <small>${l}단계</small><br><small>${u.desc}</small></div>${max ? '<span class="dim">최대</span>' : `<button class="btn sm" data-act="up" data-id="${u.k}" data-need="${c}">💰 ${fmt(c)}</button>`}</div>`;
}
function pGrow() {
  let h = `<div class="sec">대장간</div>` + UPGRADES.map(upRow).join('');
  h += `<div class="sec">스킬 각성 <small>숙련도가 오르면 열립니다</small></div>`;
  for (const a of AWAKEN) h += `<div class="row ${S.lv >= a.lv ? '' : 'lock'}"><div class="grow"><b>${S.lv >= a.lv ? '✨ ' + a.name : '🔒 ???'}</b> <small>Lv.${a.lv}</small><br><small>${S.lv >= a.lv ? a.desc : '아직 손이 모른다.'}</small></div></div>`;
  UI.live = refreshDisabled;
  return h;
}
function pBiz() {
  if (S.stage < 3) return `<div class="row lock"><div class="grow"><b>🏪 체인점</b><br><small>${STAGES[3].name} 단계가 되면 여러 도시에 내 이름을 단 가게를 열 수 있습니다.</small></div></div>${S.stage >= 2 ? '' : `<div class="row lock"><div class="grow"><b>🔨 경매장</b><br><small>${STAGES[2].name}부터 희귀 이상 작품을 경매에 올릴 수 있습니다.</small></div></div>`}`;
  const p = G.perSec();
  let h = `<div class="stat2"><div>🏪 지점 <b>${S.branches.length}</b>곳</div><div>💰 <b>${fmtR(p.branch)}</b>/초</div><div>⭐ <b>+${fmtR(p.rep)}</b>/초</div></div>`;
  h += `<div class="sec">새 지점 <small>전문 분야 시세가 높을수록 많이 법니다</small></div><div class="btns">${['tool', 'weapon', 'armor', 'acc'].map(k => `<button class="btn sm" data-act="branch" data-id="${k}" data-need="${G.branchCost()}">${KIND_ICON[k]} ${KINDS[k]} 전문점</button>`).join('')}</div><small class="dim">개점 비용 💰 ${fmt(G.branchCost())}</small>`;
  h += `<div class="sec">사업</div>` + BIZUP.map(upRow).join('');
  h += `<div class="sec">지점 목록</div>` + S.branches.map((b, i) => `<div class="row"><div class="grow"><b>${i + 1}호점 · ${b.town}</b> <small>${KIND_ICON[b.kind]} ${KINDS[b.kind]} 전문 · 시세 ${trend(S.demand[b.kind])}</small></div></div>`).join('');
  UI.live = refreshDisabled;
  return h;
}
export const stars = n => '<span class="stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
function pRev() {
  const tabs = `<div class="tabs">${[['rev', '💬 후기'], ['legend', '⚔️ 무기의 여정'], ['regs', '♥ 단골']].map(([k, n]) => `<button class="tab ${UI.revTab === k ? 'on' : ''}" data-act="revTab" data-id="${k}">${n}</button>`).join('')}</div>`;
  if (UI.revTab === 'legend') return tabs + pLegend();
  if (UI.revTab === 'regs') return tabs + pRegs();
  const avg = G.fameAvg();
  let h = tabs + `<div class="codexHead"><b>${S.revStat.n ? avg.toFixed(1) : '-'}</b> ${S.revStat.n ? stars(Math.round(avg)) : ''} <small>후기 ${S.revStat.n}개 · 평점이 높을수록 손님들이 더 비싸게 삽니다</small></div>`;
  if (S.pendingRev.length) h += `<p class="hint">⏳ ${S.pendingRev.length}명이 내 물건을 들고 모험 중이에요. 곧 후기가 도착합니다.</p>`;
  if (!S.reviews.length) h += `<p class="hint">손님에게 물건을 팔면, 그 손님이 실전에서 써 보고 후기를 남깁니다.</p>`;
  h += S.reviews.map(r => `<div class="rev ${r.quest ? 'q' : ''} s${r.stars}"><div class="rh"><span class="av">${ROLE_ICON[r.role] || '🙂'}</span><div class="grow"><b>${esc(r.who)}</b> ${stars(r.stars)}<br><small>${esc(r.it.name)}${r.quest ? ' · ⭐특별 의뢰' : ''}</small></div><img src="${itemIcon(r.it, 56)}"></div>
    <p>${esc(r.text)}</p>${r.dmg ? `<div class="dmg">💥 ${r.dmg.toLocaleString()} 피해 · vs ${esc(r.foe)}</div>` : ''}${r.rep ? `<small class="${r.rep > 0 ? 'up' : 'down'}">명성 ${r.rep > 0 ? '+' : ''}${r.rep}</small>` : ''}</div>`).join('');
  return h;
}
function pLegend() {
  const L = [...S.ledger].sort((a, b) => b.lv - a.lv || b.feats.length - a.feats.length || b.t - a.t);
  let h = `<p class="hint">내가 판 물건은 주인과 함께 모험을 떠납니다. 공적이 쌓이면 <b>이름이 알려진 → 노래가 된 → 전설의</b> 무기가 되고, 대장간 명성도 오릅니다.</p>`;
  if (!L.length) return h + `<p class="hint">아직 세상에 나간 작품이 없어요.</p>`;
  for (const e of L) {
    const lg = LEGEND[e.lv];
    h += `<div class="jour lv${e.lv}"><div class="rh"><img src="${itemIcon(e.it, 64)}"><div class="grow"><small class="lgn">${lg.name} 무기</small><br><b style="color:${GRADES[e.it.g].color}">${esc(e.it.name)}</b><br><small>주인 ${ROLE_ICON[e.role] || ''} ${esc(e.owner)} · ⚔️ 적 ${e.kills} · 공적 ${e.feats.filter(f => !f.bad && !f.fix).length}</small></div></div>
      ${e.feats.length ? `<ol class="feats">${e.feats.slice(-4).map(f => `<li class="${f.bad ? 'bad' : f.fix ? 'fix' : ''}">${f.fix ? '🔧 ' : f.bad ? '💢 ' : '⚔️ '}${esc(f.text.length > 70 ? f.text.slice(0, 70) + '…' : f.text)}</li>`).join('')}</ol>` : '<small class="dim">주인과 함께 첫 모험을 떠났다…</small>'}</div>`;
  }
  return h;
}
function pRegs() {
  let h = `<p class="hint">단골은 성격마다 흥정 방식이 달라요. 물건을 팔수록 호감(♥)이 오르고, 이야기와 선물이 열립니다. 호감 1당 손님 예산 +6%.</p>`;
  for (const R of REGULARS) {
    const st = S.regs[R.id], T = TRAITS[R.trait], met = st && st.visits;
    if (R.stage > S.stage && !met) { h += `<div class="reg lock"><span class="av">❔</span><div class="grow"><b>???</b><br><small>${STAGES[R.stage].name}부터 찾아옵니다</small></div></div>`; continue; }
    h += `<div class="reg"><span class="av">${met ? avOf(R, R.icon) : R.icon}</span><div class="grow"><b>${met ? esc(R.name) : '아직 만나지 못한 손님'}</b> ${met ? hearts(st.heart) : ''}<br>
      <small class="trait">${T.icon} ${T.name} — ${T.desc}</small>${met ? `<p>${esc(R.lines[st.heart])}</p>${st.heart < 5 ? `<div class="bar"><i style="width:${st.xp / G.heartNeed(st.heart) * 100}%"></i></div>` : '<small class="up">평생 단골</small>'}` : ''}</div></div>`;
  }
  return h;
}
export function heartCard(ev) {
  const box = document.createElement('div'); box.className = 'battle heart'; box.dataset.act = 'dock'; box.dataset.id = 'rev';
  const g = ev.gift ? [...Object.entries(ev.gift.gems || {}).map(([k, n]) => `💎 ${GM[k].name} ×${n}`), ...Object.entries(ev.gift.mats || {}).map(([k, n]) => `⛏️ ${MT[k].name} ×${n}`)].join(' · ') : '';
  box.innerHTML = `<div class="bt">♥ 호감 상승</div><div class="bb"><div class="bi big">${ev.R.icon}</div><div class="bx"><b>${esc(ev.R.name)}</b> ${hearts(ev.heart)}<p>${esc(ev.line)}</p>${g ? `<div class="gift">🎁 선물: ${g}</div>` : ''}</div></div>`;
  placeCard(box, 6500);
}
/** 주문 완료 소식 카드 — 별·한마디·사례(골드·호감·선물) */
export function orderCard({ R, it, sc, gift, line }) {
  const box = document.createElement('div'); box.className = 'battle heart ordDone'; box.dataset.act = 'dock'; box.dataset.id = 'rev';
  const st = G.regOf(R.id);
  const g = [gift.gem && `💎 ${GM[gift.gem].name}`, gift.mat && `⛏️ ${MT[gift.mat[0]].name} ×${gift.mat[1]}`, gift.uniq && `✦ ${esc(G.UNIQUES.find(u => u.id === gift.uniq)?.name || '')}`, gift.mark && `각인 <b class="osEn">${gift.mark}</b> 해금`].filter(Boolean).join(' · ');
  box.innerHTML = `<div class="bt">📜 주문 완료 ${ordStars(sc.stars)}</div><div class="bb"><div class="bi"><img src="${itemIcon(it, 96)}"></div><div class="bx"><b>${esc(R.name)}</b> ${hearts(st.heart)}<p>"${esc(line)}"</p><div class="gift">💰 ${fmt(sc.gold)}${sc.nb ? ` <small>(덤 +${sc.nb * 8}%)</small>` : ''} · ♥ 호감 ${sc.heart >= 2.5 ? '듬뿍' : '조금'}${g ? ` · 🎁 ${g}` : ''}</div></div></div>`;
  placeCard(box, 7500);
}
/* 소식 카드(호감·전설·전투)도 제작 창·쇼케이스·미니게임이 열려 있으면 모아 뒀다가 닫힌 뒤 하나씩 */
const cardHeld = [];
function placeCard(box, ms, onShow) {
  if (focusOpen()) { cardHeld.push([box, ms, onShow]); return; }
  $('#battleBox').appendChild(box); onShow?.();
  setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 500); }, ms);
}
setInterval(() => { if (cardHeld.length && !focusOpen() && !$('#battleBox').children.length) placeCard(...cardHeld.shift()); }, 1200);
export function legendCard({ e, L }) {
  const box = document.createElement('div'); box.className = 'battle legend'; box.dataset.act = 'dock'; box.dataset.id = 'rev';
  box.innerHTML = `<div class="bt">🎵 ${L.name} 무기 탄생</div><div class="bb"><div class="bi"><img src="${itemIcon(e.it, 96)}"></div><div class="bx"><b style="color:${GRADES[e.it.g].color}">${esc(e.it.name)}</b><p>${esc(e.owner)}의 손에서 적 ${e.kills}을 쓰러뜨렸다. 사람들이 이 무기를 만든 대장간을 묻기 시작했다.</p></div></div>`;
  placeCard(box, 7000);
}
/** 전투 소식 카드 (별 4개 이상) */
export function battleNews(r) {
  const box = document.createElement('div'); box.className = 'battle'; box.dataset.act = 'dock'; box.dataset.id = 'rev';
  box.innerHTML = `<div class="bt">⚔️ 전투 소식</div><div class="bb"><div class="bi"><img src="${itemIcon(r.it, 96)}"><i class="slash"></i></div>
    <div class="bx"><b>${esc(r.who)}</b> ${stars(r.stars)}<p>${esc(r.text)}</p>${r.dmg ? `<div class="dmg big">💥 <span>0</span></div>` : ''}</div></div>`;
  placeCard(box, 7000, () => { if (r.dmg) { const el = box.querySelector('.dmg span'); const t0 = performance.now(); const up = () => { const k = Math.min(1, (performance.now() - t0) / 900); el.textContent = Math.round(r.dmg * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(up); }; setTimeout(up, 500); } });
}
export function questOpen(cid) {
  const c = S.customers.find(x => x.id === cid), q = G.questOf(c); if (!q) return;
  UI.modalCtx = { type: 'quest', cid };
  const list = S.inv.filter(it => G.custMatches(c, it));
  const R = q.reward;
  const rw = [R.gold ? `💰 ${fmt(R.gold)}` : '', R.rep ? `⭐ ${fmt(R.rep)}` : '', ...(R.gems ? Object.entries(R.gems).map(([k, n]) => `💎 ${GM[k].name} ×${n}`) : []), R.bp ? `📜 「${BP[R.bp].name}」 도안` : ''].filter(Boolean);
  modal(`<div class="qbadge">⭐ 특별 의뢰</div><div class="cust"><div class="av">${q.icon}</div><div><h2>${esc(q.who)}</h2></div></div>
    <p class="story">${q.story}</p>
    <div class="reqBox"><span class="rl">요청 물건</span><div class="rqs"><span class="rq kind"><img class="rqI" src="${itemIcon({ bp: q.bp, metal: METALS[q.minMetal].id, gem: 'none', g: q.minGrade }, 48)}">${BP[q.bp].name}</span><span class="rq metal"><i class="msw" style="background:linear-gradient(135deg,${METALS[q.minMetal].c[0]},${METALS[q.minMetal].c[1]} 55%,${METALS[q.minMetal].c[2]})"></i>${METALS[q.minMetal].name}↑</span><span class="rq grade" style="--gc:${GRADES[q.minGrade].color}">${GRADES[q.minGrade].name}↑</span></div><span class="cnt ${list.length ? 'ok' : 'no'}">${list.length ? `✓ 맞는 물건 ${list.length}개` : S.bps[q.bp] ? '✗ 아직 없음' : '📜 도안 필요 — 시장'}</span></div>
    <div class="qrew"><b>보상</b> ${rw.map(x => `<span>${x}</span>`).join('')}</div>
    ${list.length ? `<div class="sec">건넬 물건</div><div class="grid">${list.map(it => `<button class="item g${it.g}" style="--gc:${GRADES[it.g].color}" data-act="questGive" data-id="${it.id}">${icon(it, 88)}<span class="nm">${esc(it.name)}</span></button>`).join('')}</div>` : `<p class="hint">조건에 맞는 물건이 아직 없어요. 의뢰인은 한동안 기다려 줍니다.</p>`}
    <div class="acts"><button class="btn ghost" data-act="close">조금만 기다려 주세요</button></div>`, '#ffc93c', 'quest');
}
/* 볼륨 슬라이더 (황동) — audio.js 의 setBgmVolume/setSfxVolume 에 연결 */
function volRow(k, label, v) {
  const p = Math.round(v * 100);
  return `<label class="vol"><span>${label}</span><input type="range" class="brass" min="0" max="100" step="1" value="${p}" data-vol="${k}" style="--p:${p}%" aria-label="${label} 볼륨"><b>${p}%</b></label>`;
}
document.addEventListener('input', e => {
  const t = e.target; if (!t.matches || !t.matches('input[data-vol]')) return;
  const v = +t.value; t.style.setProperty('--p', v + '%'); const b = t.parentNode.querySelector('b'); if (b) b.textContent = v + '%';
  (t.dataset.vol === 'bgm' ? setBgmVolume : setSfxVolume)(v / 100);
});
document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('input[data-vol="sfx"]')) SFX.click(); });
function pChron() {
  const s = S.stats, mins = Math.floor((G.now() - s.start) / 60000);
  let h = '';
  if (s.firstSale) h += `<div class="wall"><div>🖼️ 벽에 걸린 첫 작품<br><b>${esc(s.firstSale.name)}</b><br><small>${fmt(s.firstSale.price)}골드</small></div><div>🏆 최고 판매<br><b style="color:${GRADES[s.best.g].color}">${esc(s.best.name)}</b><br><small>${fmt(s.best.price)}골드 · 첫 판매의 ${fmt(s.best.price / s.firstSale.price)}배</small></div></div>`;
  h += `<div class="stat2"><div>만든 작품 <b>${fmt(s.crafted)}</b></div><div>판 작품 <b>${fmt(s.sold)}</b></div><div>완벽 단조 <b>${fmt(s.perfect)}</b></div><div>번 돈 <b>${fmt(s.earned)}</b></div><div>플레이 <b>${Math.floor(mins / 60)}시간 ${mins % 60}분</b></div></div>`;
  h += `<div class="sec">연대기</div><ol class="chron">${[...S.chron].reverse().map(c => `<li>${c.html}</li>`).join('')}</ol>`;
  if (S.vault?.gold) h += `<div class="vault">🗝️ <div><b>옛 금고</b> · 봉인된 옛 돈 ${fmt(S.vault.gold)}골드<br><small>화폐 개편 전 장부에서 넘친 몫 — 쓸 수는 없지만 그 시절의 기념으로 남겨 둠</small></div></div>`;
  h += `<div class="btns"><button class="btn sm ghost" data-act="dock" data-id="settings">⚙️ 설정 (소리·그래픽·데이터)</button></div>`;
  return h;
}

/* ---------- 설정 창 (그래픽 · 소리 · 데이터) ---------- */
const UKEY = 'hammer-hearth-ui';
const UP = (() => { const d = { scale: 1, calm: false }; try { return { ...d, ...JSON.parse(localStorage.getItem(UKEY) || '{}') }; } catch (e) { return d; } })();
const sysCalm = QUALITY.reduceMotion;
function applyUiPrefs() {
  document.documentElement.style.setProperty('--ui-user', UP.scale);
  document.body.classList.toggle('calm', !!UP.calm);
  QUALITY.reduceMotion = !!UP.calm || sysCalm;
}
applyUiPrefs();
const UI_SCALES = [[0.85, '작게'], [1, '보통'], [1.15, '크게']], ONOFF = [[0, '끔'], [1, '켬']];
const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-act="${act}" data-id="${v}">${l}</button>`).join('')}</div>`;
const setRow = (label, body) => `<div class="setRow"><span>${label}</span>${body}</div>`;
function pSettings() {
  const g = window.__gfx;
  let h = `<div class="sec">그래픽</div><div class="setGrp">`;
  if (g) h += setRow('화질', seg('gfx', g.GFX.preset, g.presets));
  h += setRow('UI 크기', seg('uiScale', UP.scale, UI_SCALES));
  if (document.fullscreenEnabled) h += setRow('전체 화면', seg('fullscreen', document.fullscreenElement ? 1 : 0, ONOFF));
  h += setRow('움직임 줄이기', seg('calm', UP.calm ? 1 : 0, ONOFF)) + `</div>`;
  h += `<div class="sec">소리</div><div class="setGrp">${volRow('bgm', '배경음 크기', AUDIO.bgmVol)}${volRow('sfx', '효과음 크기', AUDIO.sfxVol)}`;
  h += setRow('배경음 켜기', seg('bgmOn', AUDIO.bgm ? 1 : 0, ONOFF)) + setRow('효과음 켜기', seg('sfxOn', AUDIO.sfx ? 1 : 0, ONOFF)) + `</div>`;
  h += `<div class="sec">데이터</div><div class="btns"><button class="btn sm" data-act="exportSave">저장 내보내기</button><button class="btn sm" data-act="importSave">저장 불러오기</button></div>`;
  h += `<details class="danger"><summary>위험 구역 · 처음부터 다시</summary><p>모든 진행이 지워지며 되돌릴 수 없어요. 계속하려면 아래 칸에 <b>초기화</b>라고 적어 주세요.</p><div class="dzRow"><input id="resetTxt" type="text" autocomplete="off" spellcheck="false" placeholder="초기화"><button class="btn sm" id="resetBtn" data-act="reset" disabled>모두 지우기</button></div></details>`;
  return h;
}
document.addEventListener('input', e => { if (e.target.id === 'resetTxt') $('#resetBtn').disabled = e.target.value.trim() !== '초기화'; });
document.addEventListener('keydown', e => { if (e.target.id === 'resetTxt' && e.key !== 'Escape') e.stopPropagation(); });
document.addEventListener('fullscreenchange', () => { if (UI.panel === 'settings') renderPanel(); });
/** 설정 창 버튼 처리 — 처리했으면 true */
export function settingsAct(a, id) {
  switch (a) {
    case 'gfx': window.__gfx?.setGfxPreset(id); break;
    case 'uiScale': UP.scale = +id || 1; break;
    case 'calm': UP.calm = id === '1'; break;
    case 'bgmOn': setBgm(id === '1'); break;
    case 'sfxOn': setSfx(id === '1'); break;
    case 'fullscreen': {
      const p = id === '1' ? document.documentElement.requestFullscreen?.() : document.fullscreenElement ? document.exitFullscreen?.() : null;
      p?.catch?.(() => toast('전체 화면을 바꿀 수 없어요 (F11)'));
      return true;
    }
    case 'exportSave': {
      G.save();
      const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      const url = URL.createObjectURL(new Blob([localStorage.getItem(G.SAVE_KEY) || '{}'], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: `hammer-hearth-save-${stamp}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('💾 저장 파일을 내보냈어요');
      return true;
    }
    case 'importSave': {
      const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        if (G.importSave(await f.text())) location.reload(); else toast('⚠️ 망치 하나로 저장 파일이 아니에요');
      };
      inp.click();
      return true;
    }
    default: return false;
  }
  try { localStorage.setItem(UKEY, JSON.stringify(UP)); } catch (e) {}
  applyUiPrefs(); renderPanel();
  return true;
}

/* ---------- 모달 ---------- */
export function modal(html, color = '#c8925a', cls = '') {
  const m = $('#modal'); m.className = cls; const c = $('#card');
  c.style.setProperty('--gc', color); c.innerHTML = html; m.classList.remove('hidden');
}
/** 쇼케이스 이름·각인을 아이템에 저장 (공개 카드 버튼을 누를 때) */
function commitShowcase() {
  const id = UI.modalCtx?.id, inp = $('#card .scName');
  if (id != null && inp) {
    const it = G.nameItem(id, inp.value, UI.scEngr);
    if (it && (it.named || it.engr) && !S.firsts.named) { S.firsts.named = 1; G.chron(`처음으로 무기에 이름을 붙였다 — ${it.engr ? it.engr + ' ' : ''}「${esc(it.name)}」. 이제 이 아이는 세상에 하나뿐이다.`); }
  }
  UI.scStop?.(); UI.scStop = null;
}
export function closeModal() {
  stopShowcase();
  const m = $('#modal'); UI.modalCtx = null;
  if (m.classList.contains('hidden') || m.classList.contains('leaving')) return;
  m.classList.add('leaving');            // 페이드 아웃 후 숨김 (그 사이 새 modal()이 열리면 취소됨)
  setTimeout(() => { if (m.classList.contains('leaving')) { m.classList.remove('leaving'); m.classList.add('hidden'); } }, 170);
}
export function itemDetail(it) {
  UI.modalCtx = { type: 'item', id: it.id };
  const inShow = S.show.some(x => x.id === it.id);
  const G0 = GRADES[it.g], mv = G.marketValue(it);
  modal(`${statCardHtml(it)}
    <div class="acts">
      ${inShow ? `<button class="btn" data-act="unshow">진열에서 내리기</button>` : `<button class="btn" data-act="show" ${S.show.length >= G.showCap() ? 'disabled' : ''}>🖼️ 진열장에 걸기</button>`}
      ${!inShow && S.stage >= 2 && it.g >= 2 ? `<button class="btn" data-act="auction" ${S.auction ? 'disabled' : ''}>🔨 경매에 올리기</button>` : ''}
      <button class="btn enhB" data-act="enh">⚒️ 강화 ${it.en ? `(+${it.en})` : ''}</button>
      ${!inShow ? `<button class="btn" data-act="whole">도매로 팔기 (${fmt(mv * 0.6)})</button>` : ''}
      <button class="btn ghost" data-act="close">닫기</button></div>`, G0.color, 'itemM');
}

/* 흥정 */
export function haggleOpen(cid) {
  const c = S.customers.find(x => x.id === cid); if (!c) return;
  if (c.quest) return questOpen(cid);
  UI.modalCtx = { type: 'haggle', cid };
  const od = c.reg ? G.orderOfReg(c.reg) : null;   // 단골 주문서: 맞는 물건은 '주문품'으로 맨 위에, 흥정 없이 건네기
  const ordIts = od ? [...S.inv, ...S.show].filter(it => G.orderFits(od, it)).map(it => ({ it, sc: G.orderScore(od, it) })).sort((a, b) => b.sc.gold - a.sc.gold) : [];
  const list = S.inv.filter(it => G.custMatches(c, it) && !ordIts.some(x => x.it === it));
  const want = `${c.kind === 'any' ? '쓸 만한 물건' : KINDS[c.kind]}${c.minMetal > 0 ? ` · ${METALS[c.minMetal].name} 이상` : ''}${c.minGrade > 0 ? ` · ${GRADES[c.minGrade].name} 등급 이상` : ''}`;
  const R = c.reg ? G.REG[c.reg] : null, st = R ? G.regOf(R.id) : null, T = c.trait ? TRAITS[c.trait] : null;
  const rep = c.repair ? S.ledger.find(e => e.id === c.repair) : null;
  // 손님에게 보여 줄 물건: 카드 격자 대신 비교하기 쉬운 한 줄 목록 (제안가 높은 순, 추천 하나 표시)
  const rows = list.map(it => ({ it, p: G.offerPrice(c, it), s: offerScore(c, it) })).sort((a, b) => b.p - a.p || b.s - a.s);
  const best = rows.length ? rows.reduce((a, b) => b.s > a.s ? b : a) : null;
  const lf = likeForm(c);
  const meta = [R && esc(R.lines[st.heart]),lf && `💭 ${lf.name} 모양이면 +8%`, T && `<span title="${esc(T.desc)}">${T.icon} ${T.name}</span>`, !R && G.hint(c)].filter(Boolean);
  modal(`<div class="oHead"><div class="oAv">${R ? avOf(R, R.icon) : ROLE_ICON[c.role]}</div>
      <div class="oWho"><div class="oNm"><b>${esc(c.name)}</b>${R ? hearts(st.heart) : ''}</div><p class="oReq">"${G.josa(want, '을', '를')} 찾고 있어요."</p>${meta.length ? `<div class="oMeta">${meta.join('<i>·</i>')}</div>` : ''}</div>
      <div class="oTop"><button class="oTb" data-act="close" title="손님을 기다리게 두고 닫기">잠깐만요</button><button class="oTb send" data-act="dismiss" title="Esc">돌려보내기</button></div></div>
    ${rep ? `<div class="repairReq"><img src="${itemIcon(rep.it, 64)}"><div class="grow"><b>🔧 수리 부탁</b><br><small>"예전에 산 ${esc(rep.it.name)}, 공적 ${rep.feats.length}번에 날이 좀 상했어요. 다시 벼려 줄 수 있어요?"</small></div><button class="btn sm primary" data-act="repair">망치 들기</button></div>` : ''}
    ${od ? `<div class="oOrd"><span class="oOrdT">📜 주문서</span><b>${esc(G.ordName(od))}</b>${ordCondTxt(od) ? `<span>${esc(ordCondTxt(od))}</span>` : ''}${ordDumTxt(od) ? `<span class="dum">덤 ${esc(ordDumTxt(od))}</span>` : ''}<em>${ordIts.length ? `주문품 ${ordIts.length}개` : `${G.ordLeft(od)}일 남음 · 천천히 해도 돼요`}</em></div>
      ${ordIts.length ? `<div class="oList ordL" role="listbox">${ordIts.map(x => ordRow(od, x)).join('')}</div>` : ''}` : ''}
    ${rows.length ? `<div class="oBar"><span>맞는 물건 <b>${rows.length}</b>개 · 제안가 높은 순</span><span class="oKeys"><kbd>↑↓</kbd>고르기<kbd>Enter</kbd>보여주기<kbd>Esc</kbd>돌려보내기</span></div>
      <div class="oList" role="listbox">${rows.map(r => offerRow(c, r, r === best)).join('')}</div>`
      : ordIts.length ? '' : `<p class="oNone">${od ? `주문품은 아직이에요.<br><small>${S.rack.some(b => b.ord === od.id) ? '🧰 선반의 주문용 반제품을 마무리해 보세요.' : '🔨 제작 창 맨 위 주문 줄에서 바로 맞춰 만들 수 있어요.'}</small>` : `맞는 물건이 창고에 없어요.<br><small>🔨 제작에서 ${G.josa(want, '을', '를')} 만들어 보세요.</small>`}</p>`}`, '#c8925a', 'offerM');
  const first = $('#card .oRow.ord') || $('#card .oRow.rec') || $('#card .oRow');
  if (first) offerSel(first, false);
  // 이미 떠 있던 알림도 창 위에 겹치지 않게 보류함으로 옮겼다가, 창을 닫은 뒤 다시 보여 준다
  const live = [...$('#toasts').children].filter(t => t._html && !t.classList.contains('out'));
  if (live.length) { live.forEach(t => { clearTimeout(t._t); if (!held.includes(t._html)) held.push(t._html); t.remove(); }); holdChip(); }
}
/** 추천 점수: 제안가 + 손님 성격·취향을 반영한 '팔릴 만한 정도' */
function offerScore(c, it) {
  let s = G.offerPrice(c, it);
  if (c.trait === 'picky') s *= it.q >= 0.85 ? 1.15 : 0.75;
  if (c.trait === 'showoff' && it.g >= 3) s *= 1.2;
  return s;
}
function offerRow(c, { it, p }, rec) {
  const gd = GRADES[it.g], ep = (it.name.match(/「[^」]*」/) || [''])[0], nm = it.name.replace(/\s*「[^」]*」/, '');
  const st = it.atk ? ['공격', it.atk] : it.def ? ['방어', it.def] : ['품질', Math.round((it.q || 0) * 100) + '%'];
  const like = G.likesIt(c, it);
  const sub = [`<em>${gd.name}</em>`, ep && esc(ep), it.engr && `각인 ${esc(it.engr)}`, like && '<u>💛 취향</u>'].filter(Boolean).join(' · ');
  return `<button class="oRow g${it.g}${rec ? ' rec' : ''}" role="option" style="--gc:${gd.color}" data-act="offer" data-id="${it.id}" title="${esc(it.name)}">
    <img class="oIc" src="${itemIcon(it, 64)}" alt=""><span class="oTx"><b>${esc(nm)}${rec ? '<i class="oRec">추천</i>' : ''}</b><small>${sub}</small></span>
    <span class="oSt"><small>${st[0]}</small>${st[1]}</span><span class="oPr">${fmt(p)}<small>골드</small></span><span class="oGo">보여주기</span></button>`;
}
/** 주문품 줄: 별(채점) · 맞힌 조건 · 덤 · 사례금 — 누르면 흥정 없이 바로 건넨다 */
function ordRow(o, { it, sc }) {
  const gd = GRADES[it.g], nm = it.name.replace(/\s*「[^」]*」/, '');
  const ck = (k, t) => k in sc.met ? `<span class="${sc.met[k] ? 'ok' : 'no'}">${sc.met[k] ? '✓' : '✗'} ${t}</span>` : '';
  const sub = [`<u>주문품</u>`, ck('temper', `${o.tName} 뜨임`), ck('form', ordFormName(o)), ck('q', `품질 ${Math.round(o.minQ * 100)}%`), sc.nb ? `<span class="ok">덤 ${[sc.bonus.name && '이름', sc.bonus.engr && '각인'].filter(Boolean).join('·')} +${sc.nb * 8}%</span>` : ''].filter(Boolean).join(' ');
  return `<button class="oRow ord g${it.g}" role="option" style="--gc:${gd.color}" data-act="ordGive" data-id="${it.id}" title="${esc(it.name)}">
    <img class="oIc" src="${itemIcon(it, 64)}" alt=""><span class="oTx"><b>${it.engr ? `<i class="oEn">${esc(it.engr)}</i>` : ''}${esc(nm)}</b><small>${sub}</small></span>
    <span class="oSt">${ordStars(sc.stars)}</span><span class="oPr">${fmt(sc.gold)}<small>골드</small></span><span class="oGo">건네기</span></button>`;
}
function offerSel(el, scroll = true) {
  $('#card').querySelectorAll('.oRow.sel').forEach(x => x.classList.remove('sel'));
  el.classList.add('sel'); el.setAttribute('aria-selected', 'true');
  if (scroll) el.scrollIntoView({ block: 'nearest' });
}
const offerOpen = () => UI.modalCtx?.type === 'haggle' && !$('#modal').classList.contains('hidden') && $('#modal').classList.contains('offerM');
// 손님 물건 고르기 창: ↑↓ 고르기 · Enter 보여주기 · Esc 돌려보내기 (main.js 의 Esc=닫기보다 먼저 받는다)
addEventListener('keydown', e => {
  if (!offerOpen() || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
  const rows = [...document.querySelectorAll('#card .oRow')], cur = rows.findIndex(r => r.classList.contains('sel'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopImmediatePropagation();
    if (rows.length) offerSel(rows[Math.max(0, Math.min(rows.length - 1, cur < 0 ? 0 : cur + (e.key === 'ArrowDown' ? 1 : -1)))]);
  } else if (e.key === 'Enter') {
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && rows[cur]) rows[cur].click();
  } else if (e.key === 'Escape') {
    e.preventDefault(); e.stopImmediatePropagation(); $('#card [data-act="dismiss"]')?.click();
  }
}, true);
document.addEventListener('pointerover', e => { const r = offerOpen() && e.target.closest?.('#card .oRow'); if (r && !r.classList.contains('sel')) offerSel(r, false); });
export function haggleOffer(cid, itemId, msg, counter) {
  const c = S.customers.find(x => x.id === cid), it = S.inv.find(x => x.id === itemId);
  if (!c || !it) return closeModal();
  UI.modalCtx = { type: 'offer', cid, itemId };
  const p = G.offerPrice(c, it);
  const opt = (ask, label, risk, cls) => `<button class="btn ask ${cls}" data-act="ask" data-n="${ask}"><b>${label}</b><span>💰 ${fmt(p * ask)}</span><small>${risk}</small></button>`;
  const RR = c.reg ? G.REG[c.reg] : null;
  modal(`<div class="cust"><div class="av">${RR ? avOf(RR, RR.icon) : ROLE_ICON[c.role]}</div><div><h2>${esc(c.name)}</h2><p>${msg || `"${esc(it.name)}… 이거 ${fmt(p)}골드에 주실래요?"`}</p><small class="dim">${G.hint(c, it)}${c.fails ? ` · 남은 인내 ${G.maxFails(c) - c.fails}번` : ''}</small></div></div>
    <div class="offerItem">${icon(it, 110)}<div><b style="color:${GRADES[it.g].color}">${esc(it.name)}</b><div class="price">💰 ${fmt(p)}</div><div class="feel">${feel(p)}</div></div></div>
    ${counter ? `<button class="btn ask counter" data-act="ask" data-n="${counter}"><b>🤝 역제안 받기</b><span>💰 ${fmt(p * counter)}</span><small>${esc(c.name)}의 마지막 제안</small></button>` : ''}
    <div class="asks">${opt(1, '좋아요, 팔게요', '확실', 'safe')}${opt(1.15, '조금만 더…', '거의 성공', '')}${opt(1.3, '더 받아야죠', '반반', 'risk')}${opt(1.5, '배짱 장사', '도박', 'gamble')}</div>
    <div class="acts"><button class="btn ghost" data-act="cust" data-id="${cid}">다른 물건 보여주기</button></div>`, '#c8925a');
}

/* ---------- 미니게임 (타이밍) ---------- */
/* 미니게임 창은 항상 화면 한가운데, 손님 줄·알림보다 위 (피드백 mxbo661x: 오른쪽 아래 구석에 떠서 손님 카드에 가려짐)
   - 예전엔 모루의 화면 좌표(카메라가 아직 움직이는 중일 때 잰 값) 기준이라 구석으로 밀려나곤 했다
   - 미니게임 동안 body.mgOn: 손님 줄·알림·콤보 알약을 숨기고, 새 알림은 모아 뒀다가 끝난 뒤 보여 준다 (focusOpen) */
let mgOffT = 0;
/** 월드 판정 훅: 단조 무대(js/craftstage.js)가 미니게임 상태를 쇠 위에 그린다. dieg = 망치질 판정을 월드로(창은 아래 안내 띠만) */
export const MGW = { on: null, dieg: false };
const mgw = (k, st) => { try { MGW.on?.(k, st); } catch (e) { console.warn('[mgw]', e); } };
const STROKE_KINDS = new Set(['ring', 'grind', 'dent', 'set']);
function centerMg(box) {
  const el = box.querySelector('.mg'); if (!el) return;
  el.style.left = '50%';
  if (el.classList.contains('ring')) { el.style.top = Math.round(innerHeight * 0.46) + 'px'; return; }   // 원 과녁: 중심 기준
  const h = el.offsetHeight || 300;
  if (el.classList.contains('temper')) { el.style.top = Math.max(64, innerHeight - h - Math.max(28, innerHeight * 0.05)) + 'px'; return; }   // 뜨임: 쇠 색을 봐야 하므로 화면 아래
  el.style.top = Math.max(64, Math.round((innerHeight - h) / 2 - innerHeight * 0.03)) + 'px';
}
function miniLoop(setup) {
  return new Promise(res => {
    const box = $('#mini'), dieg = MGW.dieg && STROKE_KINDS.has(setup.kind);
    box.innerHTML = setup.html; box.classList.remove('hidden'); box.classList.toggle('dieg', !!dieg);
    clearTimeout(mgOffT); document.body.classList.add('mgOn'); if (!dieg) centerMg(box);
    mgw('start', { kind: setup.kind, dieg });
    const t0 = performance.now(); let done = false, raf;
    delete box.dataset.j;
    const finish = (score, label) => {
      if (done) return; done = true; cancelAnimationFrame(raf);
      removeEventListener('keydown', key); box.removeEventListener('pointerdown', ptr); removeEventListener('keyup', kup); removeEventListener('pointerup', pup);
      box.dataset.j = judgeText(score)[1];   // 게이지 위 짧은 불꽃 색 (css/forge-gauge.css)
      box.querySelector('.needle')?.insertAdjacentHTML('beforeend', '<b class="gSpark"></b>');
      box.classList.add('judged');
      mgw('press', { kind: setup.kind, score });   // 누른 순간 = 망치가 내려오는 순간
      setTimeout(() => {
        box.classList.add('hidden'); box.classList.remove('judged', 'dieg'); box.innerHTML = ''; mgw('end', { kind: setup.kind, score }); res(score);
        clearTimeout(mgOffT); mgOffT = setTimeout(() => document.body.classList.remove('mgOn'), 900);   // 단계 사이 짧은 틈엔 손님 줄이 깜빡이지 않게
      }, dieg ? 520 : setup.hold ?? 260);
    };
    const press = e => { if (done) return; const t = (performance.now() - t0) / 1000; const r = setup.press(t, e); if (r) finish(r.score, r.label); };
    const rel = () => { if (done || !setup.release) return; const t = (performance.now() - t0) / 1000; const r = setup.release(t); if (r) finish(r.score, r.label); };
    const kup = e => { if (e.code === 'Space' || e.code === 'Enter') rel(); }, pup = () => rel();
    const key = e => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); press(null); } };
    const ptr = e => { e.preventDefault(); press(e); };
    addEventListener('keydown', key); box.addEventListener('pointerdown', ptr); addEventListener('keyup', kup); addEventListener('pointerup', pup);
    const loop = () => { const t = (performance.now() - t0) / 1000; const r = setup.frame(t, box); if (r) { finish(r.score, r.label); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  });
}
function judgeText(score) { return score >= 0.95 ? ['완벽!', 'perfect'] : score >= 0.65 ? ['좋아!', 'good'] : ['아쉽다…', 'miss']; }
export function judgePop(x, y, score) {
  const [t, c] = judgeText(score);
  x = Math.max(90, Math.min(innerWidth - 90, x)); y = Math.max(90, Math.min(innerHeight - 120, y));   // 근접 샷에서 기준점이 화면 밖이어도 보이게
  // 판정 글자: 세리프 + 양옆 가는 황동 장식선 (상자 없음, css/forge-gauge.css)
  const e = document.createElement('div'); e.className = 'float judge ' + c;
  e.innerHTML = `<i class="jf"></i><b>${t}</b><i class="jf r"></i>`;
  e.style.left = x + 'px'; e.style.top = y + 'px'; $('#fx2d').appendChild(e);
  setTimeout(() => e.remove(), 1200);
  if (c === 'perfect') SFX.perfect(); else if (c === 'good') SFX.good(); else SFX.miss();
}
const skillW = () => (1 + Math.min(S.lv, 30) * 0.012);
/* ---------- 게이지 그림 (css/forge-gauge.css) ----------
   단조 계기판: 쇠 색 눈금관(암적 → 선홍 → 주황 → 황백 / 담금질은 거꾸로 강철까지) + 황동 눈금·이름 + 불씨 구간 + 광낸 바늘
   눈금·글자는 한 번 만든 SVG 문자열을 재사용(프레임마다 새로 만들지 않음). 판정·난이도·입력은 그대로 */
const GLYPH = {
  heat: '<path d="M8 1.2c.7 2.6 3.9 3.9 3.9 7.6A3.9 3.9 0 0 1 8 12.7a3.9 3.9 0 0 1-3.9-3.9c0-1.7.9-2.8 1.8-3.5.1 1.3.8 2.1 1.5 2.3C6.9 5.6 7.1 3.2 8 1.2z"/><path class="gL" d="M3.2 14.6h9.6"/>',
  quench: '<path d="M8 1.4C9.6 4 12.3 6.6 12.3 9.6A4.3 4.3 0 0 1 8 13.9a4.3 4.3 0 0 1-4.3-4.3C3.7 6.6 6.4 4 8 1.4z"/><path class="gL" d="M5.8 10.2a2.3 2.3 0 0 0 1.6 1.9"/>',
  ring: '<g transform="rotate(-38 8 8)"><path d="M3.2 2.6h6.2l1.6 1.2v2.4l-1.6 1.2H3.2z"/><path d="M5.3 7.4h1.7v7.4H5.3z"/></g>',
  grind: '<path d="M1.6 12.4 11.2 2.8l2.6-.6-.6 2.6-9.6 9.6z"/><path class="gL" d="M3.4 10.6l2 2"/>',
  dent: '<path d="M8 1.4 13.4 3.4v4.2c0 3.4-2.3 5.6-5.4 7-3.1-1.4-5.4-3.6-5.4-7V3.4z"/>',
  set: '<path d="M4.4 2.4h7.2L14.4 6 8 14 1.6 6z"/><path class="gL" d="M1.6 6h12.8M6 2.4 8 6l2-3.6M8 6v8"/>',
  temper: '<path d="M1.4 11.8h11.2l2-1.1v2.2l-2 1.1H1.4z"/><path class="gL" d="M4.6 9.2c-.8-.9.8-1.8 0-2.7s.8-1.8 0-2.7M8.4 9.2c-.8-.9.8-1.8 0-2.7s.8-1.8 0-2.7"/>',
};
const glyph = k => `<svg class="gI" viewBox="0 0 16 16" aria-hidden="true">${GLYPH[k] || ''}</svg>`;
const gTitle = (k, name, sub = '') => `<div class="mgT">${glyph(k)}<span>${name}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
// 눈금 SVG — vert: 가열(아래 0 → 위 1), 가로: 담금질(왼쪽 뜨거움 → 오른쪽 강철)
const GSCALE = {};
function gScale(vert, temper = false) {
  const k = vert ? 'v' : temper ? 't' : 'h'; if (GSCALE[k]) return GSCALE[k];
  let s = '';
  const defs = '<defs><linearGradient id="gBr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e2b0"/><stop offset=".45" stop-color="#c9a25c"/><stop offset=".55" stop-color="#8a6630"/><stop offset="1" stop-color="#d8b874"/></linearGradient></defs>';
  if (vert) {   // 관: x 44..56, y 8..208 (높이 200)
    for (let i = 0; i <= 40; i++) { const y = 208 - i * 5, mj = i % 10 === 0, md = i % 5 === 0; s += `<path class="${mj ? 'tM' : md ? 'tm' : 'tn'}" d="M60 ${y}h${mj ? 9 : md ? 6 : 3.5}"/>`; }
    for (const [v, n] of [[0.12, '암적'], [0.4, '선홍'], [0.63, '주황'], [0.9, '황백']]) s += `<text x="38" y="${208 - v * 200 + 3.6}" text-anchor="end">${n}</text>`;
    s = `<svg class="gSvg" viewBox="0 0 96 216" width="96" height="216" aria-hidden="true">${defs}<rect class="gCap" x="41" y="2" width="18" height="6" rx="1"/><rect class="gCap" x="41" y="208" width="18" height="6" rx="1"/><rect class="gFrame" x="43.5" y="7.5" width="13" height="201" rx="1"/><path class="gSpine" d="M60 8v200"/>${s}</svg>`;
  } else {      // 관: x 10..290, y 20..30 (너비 280)
    for (let i = 0; i <= 40; i++) { const x = 10 + i * 7, mj = i % 10 === 0, md = i % 5 === 0; s += `<path class="${mj ? 'tM' : md ? 'tm' : 'tn'}" d="M${x} 16v-${mj ? 8 : md ? 5.5 : 3}"/>`; }
    for (const [v, n] of temper ? TEMPER.marks : [[0.06, '황백'], [0.3, '주황'], [0.52, '선홍'], [0.74, '암적'], [0.95, '강철']]) s += `<text x="${10 + v * 280}" y="48" text-anchor="middle">${n}</text>`;
    s = `<svg class="gSvg" viewBox="0 0 300 52" width="300" height="52" aria-hidden="true">${defs}<rect class="gCap" x="4" y="17" width="6" height="16" rx="1"/><rect class="gCap" x="290" y="17" width="6" height="16" rx="1"/><rect class="gFrame" x="9.5" y="19.5" width="281" height="11" rx="1"/><path class="gSpine" d="M10 16h280"/>${s}</svg>`;
  }
  return (GSCALE[k] = s);
}
// 구간: 바깥 = 좋음(어두운 호박색), 가운데 4할 = 완벽(따뜻한 불씨) — 점수 공식의 hw·0.4와 같은 비율
const gZone = (vert, c, hw) => `<div class="zone" style="${vert ? `bottom:${(c - hw) * 100}%;height:${hw * 200}%` : `left:${(c - hw) * 100}%;width:${hw * 200}%`}"><i style="${vert ? 'bottom:30%;height:40%' : ''}"></i></div>`;
/** 가열: 온도계 바늘이 오르내림. 최적 구간에서 누르기 */
export function heatGame(diff, anchor) {
  const c = 0.6 + Math.random() * 0.22, hw = 0.075 * diff * skillW() * (S.lv >= 8 ? 1.3 : 1) * (1 + 0.03 * S.up.furnace), T = 1.7;
  const pos = toScreen(anchor);
  return miniLoop({
    kind: 'heat',
    html: `<div class="mg heat" style="left:${Math.min(innerWidth - 120, pos.x + 120)}px;top:${Math.max(40, pos.y - 260)}px">
      ${gTitle('heat', '가열')}<div class="gScale v">${gScale(true)}<div class="therm">${gZone(true, c, hw)}<div class="needle"></div></div></div>
      <div class="mgH">불씨 구간에서<br><kbd>Space</kbd> · 클릭</div></div>`,
    frame(t, box) { const x = 0.5 - 0.5 * Math.cos(t / T * Math.PI * 2); (this.nd ||= box.querySelector('.needle')).style.bottom = (x * 100) + '%'; this.x = x; W.fireBoost = 1 + x * 0.4; mgw('heat', { x, c, hw }); if (t > T * 3.5) return { score: 0.15 }; },
    press() { const d = Math.abs(this.x - c); return { score: d < hw * 0.4 ? 1 : d < hw ? 0.75 : Math.max(0.15, 0.55 - d * 2) }; },
  });
}
/** 망치질: 줄어드는 원이 과녁 원과 겹칠 때 */
export function ringGame(diff, anchor, k) {
  const dg = MGW.dieg, target = 0.34, tol = 0.07 * diff * skillW() * (S.lv >= 16 ? 1.3 : 1) * (dg ? 1.15 : 1);
  const T = dg ? 1.55 / (1 + k * 0.08) : 1.05 / (1 + k * 0.12), loops = dg ? 3 : 1;   // 월드 판정: 느긋한 박자 + 놓치면 고리가 다시 내려옴(3번까지)
  const p = toScreen(anchor);
  return miniLoop({
    kind: 'ring', hold: 120,
    html: `<div class="mg ring" style="left:${p.x}px;top:${p.y}px">${dg ? head('ring', k) : ''}<div class="tgt" style="width:${target * 360}px;height:${target * 360}px"></div><div class="tol" style="width:${(target + tol) * 360}px;height:${(target + tol) * 360}px"></div><div class="shr"></div><div class="mgH">${dg ? CRAFT_STYLE.ring.howW : `${k + 1} / 3 번째 망치질`}</div></div>`,
    frame(t, box) { if (t / T >= loops) return { score: 0.1 }; const r = 1 - (t % T) / T; this.r = r; const s = box.querySelector('.shr'); s.style.width = s.style.height = Math.max(0, r) * 360 + 'px'; mgw('ring', { r, target, tol, k }); },
    press() { const d = Math.abs(this.r - target); return { score: d < tol * 0.45 ? 1 : d < tol ? 0.7 : 0.2 }; },
  });
}
/* ---------- 장비별 제작법: 망치질 단계가 물건 종류마다 다르다 ---------- */
export const CRAFT_STYLE = {
  ring:  { icon: '🔨', name: '망치질',   how: '흰 원에 주황 원이 겹칠 때 <kbd>Space</kbd> / 클릭', howW: '쇠 위 고리가 <b>금빛 원</b>에 겹칠 때 <kbd>Space</kbd> / 클릭', tip: '달군 쇠 위에서 줄어드는 고리가 금빛 원과 딱 겹칠 때 내려치세요. 놓쳐도 고리는 다시 내려와요.' },
  grind: { icon: '🗡️', name: '날 세우기', how: '<b>꾹 누르고</b> 있다가 초록 칸에서 <b>떼기</b>',     howW: '<b>꾹 눌러</b> 망치를 들고, 빛이 <b>초록 칸</b>에 오면 <b>떼기</b>', tip: '누르고 있는 동안 망치를 들어 올리며 날을 따라 빛이 차올라요. 초록 칸에서 손을 떼면 내려쳐요! 너무 오래 끌면 날이 망가져요.' },
  dent:  { icon: '🛡️', name: '판금 펴기', how: '움푹 팬 곳(💢)을 <b>빨리 클릭</b>',                howW: '쇠에 <b>붉은 자국</b>이 빛나면 바로 <kbd>Space</kbd> / 클릭', tip: '판에 붉게 빛나는 자국이 생기면 최대한 빨리 두드리세요. 빠를수록 매끈해져요.' },
  set:   { icon: '💎', name: '보석 물리기', how: '보석이 홈 위에 올 때 <kbd>Space</kbd> / 클릭',     howW: '보석이 <b>금빛 홈</b> 위에 올 때 <kbd>Space</kbd> / 클릭', tip: '흔들리는 보석이 금빛 홈 바로 위에 왔을 때 톡 두드려 물리세요.' },
};
const STYLE_OF = { horseshoe: 'ring', axe: 'ring', dagger: 'grind', sword: 'grind', rapier: 'grind', great: 'grind', spear: 'grind', shield: 'dent', helm: 'dent', armor: 'dent', crown: 'set' };
export const craftStyle = bp => CRAFT_STYLE[STYLE_OF[bp] || 'ring'];
export const craftStyleId = bp => STYLE_OF[bp] || 'ring';
/** 처음 만나는 제작법이면 하는 법을 알려 준다.
    단조 무대(쇠 위 판정)에선 판정 고리 아래에 하는 법이 이미 뜨므로, 막는 카드 대신 위쪽에 짧은 한 줄만 잠깐 띄운다 */
export function craftHowFirst(bp) {
  const id = craftStyleId(bp), st = CRAFT_STYLE[id];
  if (S.firsts['craft_' + id]) return Promise.resolve();
  S.firsts['craft_' + id] = 1; G.save();
  if (document.body.classList.contains('forgeFocus')) {   // 단조 무대 중(곧 MGW.dieg로 쇠 위 판정)
    const tip = document.createElement('div'); tip.className = 'howTip';
    tip.innerHTML = `<span class="new">새 제작법</span><b>${st.icon} ${st.name}</b><small>세 번에 걸쳐 모양을 잡아요 · 하는 법은 아래 띠에</small>`;
    document.body.appendChild(tip); SFX.good();
    setTimeout(() => tip.classList.add('out'), 5200); setTimeout(() => tip.remove(), 5800);
    return Promise.resolve();
  }
  return new Promise(res => {
    const box = document.createElement('div'); box.className = 'howCard';
    box.innerHTML = `<div class="hc"><span class="new">새 제작법</span><div class="hi">${st.icon}</div><h3>${st.name}</h3><p>${st.tip}</p><div class="hk">${st.how}</div><button class="btn primary big">알겠어요!</button></div>`;
    document.body.appendChild(box); SFX.good();
    const go = () => { removeEventListener('keydown', k); box.remove(); setTimeout(res, 150); };
    const k = e => { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); go(); } };
    box.querySelector('button').onclick = go; setTimeout(() => addEventListener('keydown', k), 300);
  });
}
/** 망치질 단계 한 번: 물건 종류에 맞는 미니게임 */
export function strokeGame(bp, diff, anchor, k) {
  const id = craftStyleId(bp);
  if (id === 'grind') return grindGame(diff, anchor, k);
  if (id === 'dent') return dentGame(diff, anchor, k);
  if (id === 'set') return setGame(diff, anchor, k);
  return ringGame(diff, anchor, k);
}
const head = (id, k) => gTitle(id, CRAFT_STYLE[id].name, `${k + 1}/3`);
/** 날 세우기: 누르는 동안 날이 차오르고, 초록 칸에서 떼면 성공 */
function grindGame(diff, anchor, k) {
  const dg = MGW.dieg, c = 0.55 + Math.random() * 0.25, hw = 0.07 * diff * skillW() * (dg ? 1.15 : 1), sp = dg ? 0.36 + k * 0.05 : 0.42 + k * 0.09;
  const p = toScreen(anchor);
  return miniLoop({
    kind: 'grind',
    html: `<div class="mg grind" style="left:${p.x}px;top:${Math.max(70, p.y - 230)}px">${head('grind', k)}
      <div class="blade"><div class="zone" style="left:${(c - hw) * 100}%;width:${hw * 200}%"></div><div class="fill"></div><div class="stone"></div></div>
      <div class="mgH">${dg ? CRAFT_STYLE.grind.howW : CRAFT_STYLE.grind.how}</div></div>`,
    frame(t, box) {
      if (this.on) { this.x = Math.min(1, (this.x || 0) + (t - this.lt) * sp); }
      this.lt = t; const x = this.x || 0;
      box.querySelector('.fill').style.width = x * 100 + '%'; box.querySelector('.stone').style.left = x * 100 + '%';
      box.querySelector('.blade').classList.toggle('hot', x > c + hw);
      mgw('grind', { x, c, hw, on: !!this.on });
      if (x >= 1) return { score: 0.15 };
      if (!this.on && !this.x && t > (dg ? 12 : 5)) return { score: 0.1 };
    },
    press(t) { this.on = true; this.lt = t; return null; },
    release() { if (!this.on) return null; this.on = false; const d = Math.abs((this.x || 0) - c); return { score: d < hw * 0.45 ? 1 : d < hw ? 0.7 : 0.2 }; },
  });
}
/** 판금 펴기: 판 위 아무 곳에 생긴 💢를 빨리 클릭 */
function dentGame(diff, anchor, k) {
  const p = toScreen(anchor), W2 = 300, H2 = 190;
  const dx = 40 + Math.random() * (W2 - 80), dy = 40 + Math.random() * (H2 - 80), delay = 0.5 + Math.random() * 0.7;
  const dg = MGW.dieg, gen = dg ? 1.15 : 1, fast = 0.55 * diff * skillW() * gen, ok = 1.15 * diff * skillW() * gen;
  const st = { u: dx / W2, v: (dy / H2) * 2 - 1, shown: false };
  return miniLoop({
    kind: 'dent',
    html: `<div class="mg dent" style="left:${p.x}px;top:${Math.max(70, p.y - 270)}px">${head('dent', k)}
      <div class="plate" style="width:${W2}px;height:${H2}px"><button class="dentX" style="left:${dx}px;top:${dy}px" aria-label="자국"></button></div>
      <div class="mgH">${dg ? CRAFT_STYLE.dent.howW : CRAFT_STYLE.dent.how}</div></div>`,
    frame(t, box) {
      const d = box.querySelector('.dentX');
      if (t > delay && !this.shown) { this.shown = t; d.classList.add('on'); st.shown = true; }
      mgw('dent', st);
      if (this.shown && t - this.shown > 2.2) return { score: 0.15 };
    },
    press(t, e) {
      if (!this.shown) return e ? { score: 0.2 } : null;
      const rt = t - this.shown, onT = !e || dg || e.target.closest('.dentX');
      if (!onT) return { score: 0.2 };
      return { score: rt < fast ? 1 : rt < ok ? 0.7 : 0.3 };
    },
  });
}
/** 보석 물리기: 좌우로 흔들리는 보석을 홈 위에서 떨어뜨리기 */
function setGame(diff, anchor, k) {
  const dg = MGW.dieg, c = 0.3 + Math.random() * 0.4, hw = 0.06 * diff * skillW() * (dg ? 1.15 : 1), T = dg ? 1.45 / (1 + k * 0.1) : 1.1 / (1 + k * 0.15);
  const p = toScreen(anchor);
  return miniLoop({
    kind: 'set',
    html: `<div class="mg setG" style="left:${p.x}px;top:${Math.max(70, p.y - 240)}px">${head('set', k)}
      <div class="rail"><div class="gem">${glyph('set')}</div></div><div class="crownBase"><div class="slot" style="left:${(c - hw) * 100}%;width:${hw * 200}%"></div></div>
      <div class="mgH">${dg ? CRAFT_STYLE.set.howW : CRAFT_STYLE.set.how}</div></div>`,
    frame(t, box) { const ph = (t / T) % 2, x = ph < 1 ? ph : 2 - ph; this.x = 0.5 - 0.5 * Math.cos(x * Math.PI); box.querySelector('.gem').style.left = this.x * 100 + '%'; mgw('set', { x: this.x, c, hw }); if (t > T * 6) return { score: 0.15 }; },
    press() { const d = Math.abs(this.x - c); return { score: d < hw * 0.45 ? 1 : d < hw ? 0.7 : 0.2 }; },
  });
}
/** 담금질: 가로 게이지 */
export function quenchGame(diff, anchor) {
  const c = 0.3 + Math.random() * 0.45, hw = 0.065 * diff * skillW(), T = 1.25;
  const p = toScreen(anchor);
  return miniLoop({
    kind: 'quench',
    html: `<div class="mg quench" style="left:${p.x}px;top:${Math.max(60, p.y - 200)}px">${gTitle('quench', '담금질')}<div class="gScale h">${gScale(false)}<div class="bar2">${gZone(false, c, hw)}<div class="needle"></div></div></div><div class="mgH">색이 맞을 때 물에 넣기 <kbd>Space</kbd></div></div>`,
    frame(t, box) { const ph = (t / T) % 2; const x = ph < 1 ? ph : 2 - ph; this.x = x; (this.nd ||= box.querySelector('.needle')).style.left = x * 100 + '%'; mgw('quench', { x, c, hw }); if (t > T * 4) return { score: 0.15 }; },
    press() { const d = Math.abs(this.x - c); return { score: d < hw * 0.4 ? 1 : d < hw ? 0.75 : Math.max(0.15, 0.5 - d * 2) }; },
  });
}

/** 고물 뒤지기: 더미에서 반짝이는 걸 빨리 누르기. 쥐는 건드리지 말 것 */
export function scavGame(pile, dur = 8) {
  return new Promise(res => {
    const box = document.createElement('div'); box.className = 'scavMg';
    box.innerHTML = `<div class="scHead"><b>🧺 반짝이는 걸 잡아라!</b><small>✨ 고철 · 🌟 대박 · 💎 보물 · 🐀 쥐는 건드리지 마세요</small><div class="bar big"><i></i></div></div>`;
    document.body.appendChild(box);
    const bar = box.querySelector('.bar i'), loot = [];
    let t0 = performance.now(), left = dur, nextAt = 0.3, done = false, combo = 0, penalty = 0;
    const spawn = () => {
      const r = Math.random(), kind = r < 0.08 ? 'rat' : r < 0.12 ? 'gem' : r < 0.3 ? 'gold' : 'scrap';
      const a = Math.random() * Math.PI * 2, d = Math.random() * 0.55;
      const s = toScreen(pile.clone().add({ x: Math.cos(a) * d, y: 0.15 + Math.random() * 0.5, z: Math.sin(a) * d * 0.7 }));
      const g = document.createElement('button'); g.className = 'glint ' + kind;
      g.textContent = { scrap: '✨', gold: '🌟', gem: '💎', rat: '🐀' }[kind];
      g.style.left = s.x + 'px'; g.style.top = s.y + 'px';
      const life = { scrap: 1.25, gold: 0.95, gem: 0.7, rat: 1.4 }[kind] * 1000;
      g.style.setProperty('--life', life + 'ms');
      g.onpointerdown = e => {
        e.stopPropagation(); if (done || g.dataset.hit) return; g.dataset.hit = 1; g.classList.add('hit');
        if (kind === 'rat') { penalty += 1.5; combo = 0; SFX.miss(); floatText(s.x, s.y - 20, '찍찍! -1.5초', 'miss'); }
        else {
          combo++; const got = G.scavRoll(kind); loot.push(got);
          if (combo >= 5 && combo % 5 === 0) { loot.push(G.scavRoll('gold')); floatText(s.x, s.y - 46, `${combo}연속!`, 'perfect'); }
          const [k, n] = Object.entries(got)[0] || ['', 0];
          floatText(s.x, s.y - 20, `+${n} ${k === 'gold' ? '골드' : k === 'scrap' ? '고철' : (MT[k] || GM[k] || { name: k }).name}`, kind === 'scrap' ? 'gain' : 'money');
          kind === 'scrap' ? SFX.pop() : SFX.coin(kind === 'gem' ? 6 : 4);
        }
        setTimeout(() => g.remove(), 260);
      };
      box.appendChild(g);
      setTimeout(() => { if (!g.dataset.hit) { g.remove(); if (kind !== 'rat') combo = 0; } }, life);
    };
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      left = dur - t - penalty; bar.style.width = Math.max(0, left / dur * 100) + '%';
      if (t >= nextAt) { spawn(); if (Math.random() < 0.35) spawn(); nextAt = t + 0.32 + Math.random() * 0.25; }
      if (left <= 0) { done = true; box.classList.add('end'); setTimeout(() => { box.remove(); res(loot); }, 450); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/* ---------- 공개 카드 ---------- */
/** 완성 쇼케이스: 왼쪽 받침대 위에서 무기가 천천히 돌고(js/showcase.js), 오른쪽엔 이름 짓기·각인 + 능력치가 차례로 떠오른다.
    빛줄기·번쩍임 없음(눈부심 피드백) — 등급색은 받침 테두리·뱃지·카드 테두리에만 */
export function revealCard(it, idx, total) {
  return new Promise(res => {
    UI.revealRes = res;
    UI.scEngr = it.engr || '';
    const G0 = GRADES[it.g], mv = G.marketValue(it), c = G.codexStats(), fm = G.formOf(it);
    const od = G.orderFor(it), oR = od && G.REG[od.reg], osc = od && G.orderScore(od, it);
    const cust = (od && S.customers.find(c => c.reg === od.reg)) || S.customers.find(c => G.custMatches(c, it));
    // 주문품이면 이름 칸 머리글을 주문 한 줄로(카드 높이는 그대로): "📜 브람 주문품 ★★★★★ · 덤: 이름 · 각인 ☾"
    const ordHint = od ? `<label class="scOrd">📜 ${esc(oR.name.split(' ').pop())} 주문품 ${ordStars(osc.stars)}${ordDumTxt(od) ? `<small>덤: ${esc(ordDumTxt(od))} — 붙이면 골드·호감 조금 더</small>` : '<small>이름은 그대로 둬도 괜찮아요</small>'}</label>` : '';
    modal(`<div class="scWrap">
      <div class="scStage"><div class="scHost"></div>
        <div class="scBadge"><span class="scGrade">${G0.name}</span>${it.isNew ? '<small>📖 도감 신규!</small>' : ''}</div>
        ${fm.id !== 'std' ? `<div class="scForm">${fm.ico} ${fm.name}</div>` : ''}
        <div class="scQ">품질 <b>${Math.round(it.q * 100)}%</b></div>
      </div>
      <div class="scSide">
        <div class="scNameBox">${ordHint || '<label>이름을 지어 줄까요? <small>그대로 둬도 괜찮아요</small></label>'}
          <div class="scNameRow"><span class="scEngrPv">${esc(UI.scEngr)}</span><input class="scName" maxlength="18" value="${esc(it.name)}" spellcheck="false" autocomplete="off" aria-label="무기 이름"></div>
          <div class="scSugs">${G.suggestNames(it).map(n => `<button class="scSug" data-act="scSug" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
          <div class="scEngr"><span>각인</span>${G.engraves().map(s => `<button data-act="scEngr" data-id="${s}" class="${UI.scEngr === s ? 'on' : ''}" aria-label="각인 ${s}">${s}</button>`).join('')}</div>
        </div>
        ${statCardHtml(it)}
        <div class="acts">${cust ? `<button class="btn primary sellTo" data-act="revealCust" data-id="${cust.id}">🤝 ${esc(cust.name)}에게 ${cust.quest || (od && cust.reg === od.reg) ? '건네기' : '팔러 가기'}${G.likesIt(cust, it) ? ' 💛' : ''}</button>` : ''}<button class="btn ${cust ? '' : 'primary'}" data-act="revealOk">창고에 넣기</button>${S.show.length < G.showCap() ? `<button class="btn" data-act="revealShow">🖼️ 진열하기</button>` : ''}<button class="btn" data-act="revealSell">도매 (${fmt(mv * 0.6)})</button></div>
        <small class="dim revCnt">도감 ${c.found}/${c.total}${total > 1 ? ` · ${idx + 1}/${total}` : ''}</small>
      </div></div>`, G0.color, 'itemM reveal showcase g' + it.g);
    UI.modalCtx = { type: 'reveal', id: it.id };
    const inp = $('#card .scName'), nm = $('#card .icName');
    if (inp) {
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
      inp.addEventListener('keyup', e => e.stopPropagation());
      inp.addEventListener('input', () => { if (nm && nm.firstChild) nm.firstChild.textContent = inp.value || it.name; });
    }
    requestAnimationFrame(() => {
      const host = $('#card .scHost'); if (!host || UI.revealRes !== res) return;
      UI.scStop = mountShowcase(host, it);
      const r = host.getBoundingClientRect();
      FXUI.burst(r.x + r.width / 2, r.y + r.height * 0.62, G0.color, 8 + it.g * 4);
    });
  });
}
export function intro() {
  modal(`<div class="introKey"><img src="assets/ui/keyart.webp" alt="" onerror="this.parentNode.outerHTML='<div class=introArt>🔨</div>'"></div><h2 class="introTitle">망치 하나로</h2><p class="sub">Hammer & Hearth</p>
    <p>빈털터리 대장장이 <b>리네</b>의 전 재산은 쓰레기 더미에서 주운 망치 한 자루.<br>
    잘 곳도 없어 골목 바닥에 박스를 깔고, 깡통에 불을 피웁니다.</p>
    <ul class="howto"><li>🧺 <b>고물 더미</b>를 뒤져 쇠붙이를 모으고</li><li>🔨 <b>도안·금속·보석</b>을 골라 직접 단조 — 타이밍이 좋을수록 높은 등급</li>
    <li>🤝 손님과 <b>흥정</b>해서 비싸게 팔고, 시세가 오를 때를 노리세요</li>
    <li>📖 <b>도감</b>을 채우고 <b>진열장</b>에 명품을 걸어 두세요</li>
    <li>♥ <b>단골</b>을 만들고, 내 무기가 <b>전설</b>이 되는 걸 지켜보세요</li>
    <li>🏪 골목 대장간 → 왕국의 명장 → 체인점 → 대륙 상단</li></ul>
    <div class="acts"><button class="btn primary" data-act="close">화로에 불 붙이기</button></div>`, '#e8553a');
}
export function offlineCard(r) {
  const h = Math.floor(r.el / 3600), m = Math.floor(r.el % 3600 / 60);
  modal(`<div class="introArt">🌙</div><h2>다녀오셨어요?</h2><p class="dim">자리를 비운 ${h ? h + '시간 ' : ''}${m}분 동안</p>
    <div class="offl">${r.gold >= 1 ? `<div>💰 <b>+${fmt(r.gold)}</b><small>${feel(r.gold)}</small></div>` : ''}${r.rep >= 1 ? `<div>⭐ <b>+${fmt(r.rep)}</b></div>` : ''}${r.n ? `<div>🔨 도제가 <b>${r.n}</b>점 제작</div>` : ''}${r.blanks ? `<div>🧰 반제품 <b>${r.blanks}</b>점 · 선반 ${S.rack.length}/${G.rackCap()}</div>` : ''}${r.revs && r.revs.length ? `<div>💬 새 후기 <b>${r.revs.length}</b>개 ${stars(Math.round(r.revs.reduce((a, x) => a + x.stars, 0) / r.revs.length))}</div>` : ''}</div>
    ${r.best.length ? `<div class="sec">도제의 수작</div><div class="grid">${r.best.map(it => `<div class="item g${it.g}" style="--gc:${GRADES[it.g].color}">${icon(it, 80)}<span class="nm">${esc(it.name)}</span></div>`).join('')}</div>` : ''}
    ${!r.n && !r.gold ? '<p class="hint">도제를 고용하면 자리를 비운 동안에도 물건을 만듭니다.</p>' : ''}
    <p class="fl">${G.teaser()}</p><div class="acts"><button class="btn primary" data-act="close">다시 망치를 든다</button></div>`, '#8a7ad8');
}

/* 유니크 소재 획득 연출 (게임 흐름을 막지 않는 덮개) */
export function uniqCard(u, first) {
  const d = document.createElement('div'); d.className = 'uqPop';
  d.innerHTML = `<div class="uqIn" style="--uc:${u.col}"><div class="rays"></div><small>${first ? '✦ 처음 보는 유니크 소재 ✦' : '유니크 소재 획득'}</small><img class="uqBig" src="${emojiPng(u.icon)}" alt=""><b>${esc(u.name)}</b><p>${esc(u.desc)}</p><em>제작 때 넣으면 ${GRADES[u.minG].name} 이상 보장 · 「${esc(u.pre)} …」 · ${esc(u.opt)}</em><button class="btn primary">좋아!</button></div>`;
  document.body.appendChild(d);
  const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 300); };
  d.querySelector('button').onclick = () => { SFX.click(); close(); };
  setTimeout(close, 7000);
}

const EMO = new Map();
/** 큰 이모지는 애니메이션 중 사라지는 문제가 있어 캔버스 그림으로 */
function emojiPng(ch) {
  const s = emoSrc(ch); if (s) return s.replace('.webp', '@2x.webp');
  if (EMO.has(ch)) return EMO.get(ch);
  const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d');
  g.font = '120px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 80, 88);
  const u = c.toDataURL(); EMO.set(ch, u); return u;
}

/* ---------- 돈 버는 연출 (단계별: 0 보통 · 1 두둑 · 2 대박) ---------- */
let comboEl = null, comboT = 0;
/* 소란 조절 (피드백 mxbo5mva: 후반엔 화면을 다 가리고 정신없다)
   - 도제 자동 판매(auto)는 1.5초 동안 모아서 숫자 하나(합계)로, 동전도 몇 개만, 대박 도장·콤보 알약·화면 번쩍임 없음
   - 내가 직접 판 것(손님·경매)은 예전처럼 크게. 단, '대박 판매!' 도장은 4초에 한 번까지
   - 금고 밑 '+금액' 꼬리표는 하나로 합쳐 갱신 */
const AUTO_WIN = 6000, BIG_GAP = 6000;   // 릴렉스 박자: 도제 판매는 6초에 한 번만 표시
let lastBig = -1e9, autoAcc = null, gTagEl = null, gTagSum = 0, gTagT = 0;
function goldTag(amount) {
  const fx = $('#fx2d'), gb = $('#goldBox');
  gb.classList.remove('rich'); void gb.offsetWidth; gb.classList.add('rich');
  const r = gb.getBoundingClientRect();
  if (gTagEl && gTagEl.isConnected) { gTagSum += amount; gTagEl.style.animation = 'none'; void gTagEl.offsetWidth; gTagEl.style.animation = ''; }
  else { gTagSum = amount; gTagEl = document.createElement('div'); gTagEl.className = 'gTag'; fx.appendChild(gTagEl); }
  gTagEl.textContent = '+' + fmt(gTagSum); gTagEl.style.left = (r.left + r.width / 2) + 'px'; gTagEl.style.top = (r.bottom + 4) + 'px';
  clearTimeout(gTagT); const el = gTagEl; gTagT = setTimeout(() => { el.remove(); if (gTagEl === el) gTagEl = null; }, 1600);
}
function flushAuto() {
  const a = autoAcc; autoAcc = null; if (!a) return;
  const fx = $('#fx2d');
  const p = document.createElement('div'); p.className = 'mPop auto';
  p.style.left = a.x + 'px'; p.style.top = (a.y - 40) + 'px';
  p.innerHTML = `<span>+${fmt(a.sum)}</span>${a.n > 1 ? `<small>도제 판매 ×${a.n}</small>` : ''}`;
  fx.appendChild(p); setTimeout(() => p.remove(), 2200);
  coinsFly(a.x, a.y, Math.min(3, 1 + (a.n >> 1)));
  SFX.coin(Math.min(3, 1 + (a.n >> 1)));
}
export function moneyFx(x, y, price, tier, combo, bonus, auto = false) {
  const fx = $('#fx2d');
  if (auto) {   // 도제 자동 판매: 모아서 한 번에, 조용하게
    const a = autoAcc || (autoAcc = { sum: 0, n: 0, x, y });
    a.sum += price + bonus; a.n++; a.x = x; a.y = y;
    if (a.n === 1) setTimeout(flushAuto, AUTO_WIN);
    goldTag(price + bonus);
    return;
  }
  // 1) 숫자가 0부터 굴러 올라가는 큰 금액
  const p = document.createElement('div'); p.className = 'mPop t' + tier;
  p.style.left = x + 'px'; p.style.top = (y - 40) + 'px';
  p.innerHTML = `<span>+0</span>${tier >= 1 ? `<small>${tier >= 2 ? '대박!' : '두둑하다!'}</small>` : ''}`;
  fx.appendChild(p);
  const sp = p.querySelector('span'), dur = 450 + tier * 350, t0 = performance.now();
  const roll = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); sp.textContent = '+' + fmt(Math.round(price * e)); if (k < 1) requestAnimationFrame(roll); else p.classList.add('done'); };
  requestAnimationFrame(roll);
  setTimeout(() => p.remove(), 1500 + tier * 500);
  // 2) 동전: 튀어 오른 뒤 금고로 빨려 들어간다 (동시 개수 상한 — coinsFly)
  coinsFly(x, y, [8, 16, 24][tier]);
  // 3) 소리: 동전이 쏟아지는 소리, 콤보가 높을수록 길게
  SFX.coin(Math.min(12, 4 + tier * 3 + Math.min(4, combo)));
  if (tier >= 1) SFX.perfect();
  const now = performance.now();
  if (tier >= 2 && now - lastBig > BIG_GAP) { lastBig = now; SFX.fanfare(); bigWin(price); }
  // 4) 금고(골드 칸) 반짝 + 들어온 금액 꼬리표 (하나로 합쳐 갱신)
  goldTag(price + bonus);
  // 5) 연속 판매 콤보
  if (combo >= 2) showCombo(combo, bonus);
}
function bigWin(price) {
  const fx = $('#fx2d');
  const fl = document.createElement('div'); fl.className = 'goldFlash'; fx.appendChild(fl); setTimeout(() => fl.remove(), 900);
  const st = document.createElement('div'); st.className = 'bigStamp'; st.innerHTML = `<b>💰 대박 판매!</b><span>${fmt(price)} 골드</span>`; fx.appendChild(st); setTimeout(() => st.remove(), 2200);
  const rain = Math.min(24, Math.max(0, COIN_MAX + 12 - coinLive));
  for (let i = 0; i < rain; i++) {   // 위에서 쏟아지는 동전 비 (동전 상한 안에서)
    const c = document.createElement('div'); c.className = 'coin rain'; fx.appendChild(c); coinLive++;
    const x0 = Math.random() * innerWidth, d = 900 + Math.random() * 900, rot = (Math.random() - 0.5) * 720;
    c.animate([{ transform: `translate(${x0}px,-40px) rotate(0)` }, { transform: `translate(${x0 + (Math.random() - 0.5) * 120}px,${innerHeight + 40}px) rotate(${rot}deg)` }], { duration: d, delay: Math.random() * 500, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'both' }).onfinish = () => { c.remove(); coinLive--; };
  }
}
function showCombo(n, bonus) {
  if (!comboEl) { comboEl = document.createElement('div'); comboEl.className = 'comboPill'; document.body.appendChild(comboEl); }
  comboEl.innerHTML = `<b>🔥 연속 판매 ×${n}</b><small>보너스 +${fmt(bonus)} (+${Math.min(30, (n - 1) * 5)}%)</small><i></i>`;
  comboEl.classList.remove('on', 'hot'); void comboEl.offsetWidth; comboEl.classList.add('on'); if (n >= 5) comboEl.classList.add('hot');
  // 상단을 가리지 않게 잠깐(2.4초)만 띄우고 사라진다 (콤보 자체는 12초 유지 — game.js)
  const bar = comboEl.querySelector('i'); bar.animate([{ width: '100%' }, { width: '0%' }], { duration: 2400, fill: 'forwards' });
  clearTimeout(comboT); comboT = setTimeout(() => comboEl.classList.remove('on', 'hot'), 2400);
}
bindWardrobe(() => { if (UI.panel) renderPanel(); });   // 옷장 (js/equip/wardrobe.js)

/* ---------- 제작 단계 · 캐릭터 시트 · 착용 레벨 (capture: main.js 의 클릭 처리보다 먼저) ---------- */
export function openCharSheet() {
  modal(`${charSheetHtml()}<div class="acts"><button class="btn ghost" data-act="close">닫기</button></div>`, '#ff8e74', 'csM');
  UI.modalCtx = { type: 'cs' };
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act, stop = () => { e.stopPropagation(); e.preventDefault(); };
  if (a === 'goalTog' || (el.closest('#goal') && !$('#goal').classList.contains('open'))) { stop(); $('#goal').classList.toggle('open'); SFX.click(); return; }
  if (a === 'craftTab') { stop(); UI.craftTab = el.dataset.id; UI.ordOpen = null; SFX.click(); renderPanel(); }
  else if (a === 'craftMore') { stop(); UI.craftMore = !UI.craftMore; SFX.click(); renderPanel(); if (UI.craftMore) setTimeout(() => $('#panel .cfDet')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); }
  else if (a === 'selForm') { stop(); S.sel.form = el.dataset.id; SFX.click(); renderPanel(); }
  else if (a === 'cfFill') {   // 손님 의뢰 한 줄의 '채우기': 도안(+취향 모양)으로 한 번에
    stop(); S.sel.bp = el.dataset.bp; if (!G.metalUse(S.sel.metal)) S.sel.metal = 'scrap';
    if (el.dataset.form) S.sel.form = el.dataset.form; SFX.click(); renderPanel();
  }
  else if (a === 'scSug') { stop(); const inp = $('#card .scName'); if (inp) { inp.value = el.dataset.n; inp.dispatchEvent(new Event('input')); inp.classList.remove('pop'); void inp.offsetWidth; inp.classList.add('pop'); } SFX.click(); }
  else if (a === 'scEngr') { stop(); UI.scEngr = UI.scEngr === el.dataset.id ? '' : el.dataset.id; document.querySelectorAll('#card [data-act=scEngr]').forEach(b => b.classList.toggle('on', b.dataset.id === UI.scEngr)); const pv = $('#card .scEngrPv'); if (pv) pv.textContent = UI.scEngr || ''; SFX.click(); }
  else if (/^reveal(Ok|Show|Sell|Cust)$/.test(a) && UI.modalCtx?.type === 'reveal') commitShowcase();
  else if (a === 'charSheet') { stop(); SFX.click(); openCharSheet(); }
  else if (a === 'csItem') { stop(); const id = +el.dataset.id, it = S.inv.find(x => x.id === id) || S.show.find(x => x.id === id); if (it) itemDetail(it); }
  else if (a === 'csWard') { stop(); closeModal(); UI.advTab = 'ward'; openPanel('hunt'); }
  else if (a === 'equip' && el.dataset.id) { const it = S.inv.find(x => x.id === +el.dataset.id); if (it && !G.canWear(it)) { stop(); toast(`🔒 착용 레벨 <b>${G.reqLv(it)}</b> 필요 — 지금 Lv.${S.lv}`); } }
  else if (a === 'equipBest' && UI.modalCtx?.type === 'cs') setTimeout(openCharSheet, 0);
}, true);
addEventListener('keydown', e => {
  if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  if (document.querySelector('.vn') || document.body.classList.contains('dg') || UI.busy) return;
  if (UI.modalCtx?.type === 'cs' && !$('#modal').classList.contains('hidden')) closeModal(); else openCharSheet();
});
// 레벨 업 팝업은 제작 연출·공개 카드가 끝난 뒤에 (공개 카드 위에 겹치지 않게). 그 사이 여러 번 오르면 마지막 레벨 하나만
let lvPending = null, lvT = 0;
const lvFlush = () => { lvT = 0; if (UI.busy || UI.modalCtx?.type === 'reveal') { lvT = setTimeout(lvFlush, 400); return; } const lv = lvPending; lvPending = null; if (lv != null) levelPop(lv); };
G.on('levelup', lv => { lvPending = lv; if (!lvT) lvT = setTimeout(lvFlush, 50); });
