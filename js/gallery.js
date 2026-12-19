/* 내 작품 갤러리 + 사진 모드
   - 갤러리: 자랑할 만한 작품만 기록(영웅 이상·처음 만든 종류/금속·이름 붙인 작품·뜨임 색을 낸 마무리·의뢰품·유니크)
     저장은 S.gallery(선택 필드, 옛 세이브는 빈 목록으로 시작) · 최대 120점, 넘치면 점수 낮은 것부터 뺀다
   - 기록 훅: game.js qHooks('make'·'sale') + 이벤트(equipQuest·auctionEnd·money) — game.js 본문은 건드리지 않음
   - 상세: 공개 카드와 같은 받침대 쇼케이스(js/showcase.js)를 재사용 — 닫으면 멈추고 캔버스를 뗀다
   - 사진 모드: HUD 숨김 + 자유 궤도 카메라(W.camHook, 벽 안쪽으로 제한) + 절제된 필터 + 리네 포즈 + PNG 저장
     Esc → 카메라(W.cam 프리셋 상태는 그대로 두었으므로 그대로 이어짐)·FOV·HUD·리네 손 원상 복구 */
import * as THREE from 'three';
import * as G from './game.js';
import { W, itemIcon, cheer, render } from './world.js';
import { mountShowcase, stopShowcase } from './showcase.js';
import { forgeItemMesh } from './equip/forgeitem.js';
import { UI, dockMore, closePanel, closeModal } from './ui.js';

const CAP = 120;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = () => (G.S.gallery ||= []);
const has = (e, c) => (e.w || '').includes(c);
const TAG = { f: '첫 작품', n: '이름', t: '뜨임', c: '의뢰', u: '유니크' };
// 뜨임 색 견본(css forge-gauge --gg-temper 띠와 같은 색)
const TEMPER_C = { 짚색: '#dccb92', 금빛: '#cf9a42', 구릿빛: '#9c5c30', 보라: '#6a3f86', 청색: '#3a5498' };

/* ---------- 기록 ---------- */
function score(e) { return e.g * 10 + (has(e, 'n') ? 6 : 0) + (has(e, 'c') ? 7 : 0) + (has(e, 'u') ? 8 : 0) + (has(e, 'f') ? 3 : 0) + (has(e, 't') ? 2 : 0) + (e.q || 0) * 4; }
function why(it) {
  let w = '';
  if (it.isNew) w += 'f';
  if (it.named) w += 'n';
  if (it.temper && !it.flaw) w += 't';
  if (it.uniq) w += 'u';
  return w;
}
const qualifies = (it, w) => it.g >= 3 || !!w;
function pack(it, w) {
  const e = { id: it.id, n: it.name, bp: it.bp, m: it.metal, g: it.g || 0, q: +(it.q || 0), t: Date.now(), w };
  if (it.gem && it.gem !== 'none') e.gm = it.gem;
  if (it.form) e.f = it.form;
  if (it.temper) e.tp = it.temper;
  if (it.en) e.en = it.en;
  return e;
}
function addEntry(e) {
  const L = list(), old = L.find(x => x.id === e.id);
  if (old) { for (const c of e.w) if (!has(old, c)) old.w += c; if (e.to && !old.to) old.to = e.to; return old; }
  L.push(e);
  if (L.length > CAP) {   // 점수 낮은 것(같으면 오래된 것)부터 뺀다
    let bi = 0; for (let i = 1; i < L.length; i++) { const a = score(L[i]), b = score(L[bi]); if (a < b || (a === b && L[i].t < L[bi].t)) bi = i; }
    L.splice(bi, 1);
  }
  GAL.dirty = true;
  return e;
}
const byId = id => list().find(x => x.id === id);
const liveItem = id => G.S.inv.find(x => x.id === id) || G.S.show.find(x => x.id === id);

// 새 작품 (직접 단조·반제품 마무리 둘 다 qProg('make') 를 지난다)
let saleQ = [];
G.qHooks.push((t, v, it) => {
  if (!it || typeof it !== 'object') return;
  if (t === 'make') { const w = why(it); if (qualifies(it, w)) addEntry(pack(it, w)); }
  else if (t === 'sale' && it.id != null && byId(it.id)) { saleQ.push({ id: it.id, p: v, how: null, name: it.name }); setTimeout(flushSales, 0); }
});
// 판 방법(손님/도매/경매)은 바로 뒤 'money' 이벤트로 온다 · 손님 이름은 그 뒤 장부(S.ledger)에 남는다
G.on('money', d => { const s = saleQ[saleQ.length - 1]; if (s && !s.how) s.how = d?.how || null; });
let lastAuction = null;
G.on('auctionEnd', ({ A, price }) => { lastAuction = { id: A.it.id, who: A.bids.length ? A.bids[A.bids.length - 1].who : '상인 길드', p: price }; });
function flushSales() {
  for (const s of saleQ.splice(0)) {
    const e = byId(s.id); if (!e || e.to) continue;
    e.n = s.name || e.n;
    const led = [...G.S.ledger].reverse().find(x => x.id === s.id);
    if (lastAuction && lastAuction.id === s.id) e.to = { k: 'auc', w: lastAuction.who, p: lastAuction.p };
    else if (led) e.to = { k: 'sale', w: led.owner, p: s.p };
    else e.to = { k: 'whole', p: s.p };
    GAL.dirty = true;
  }
}
// 의뢰품: 건넨 물건은 무조건 기록(의뢰 = 자랑거리)
G.on('equipQuest', ({ who }) => setTimeout(() => {
  const led = [...G.S.ledger].reverse().find(x => x.owner === who); if (!led) return;
  const e = byId(led.id) || addEntry({ id: led.id, n: led.it.name, bp: led.it.bp, m: led.it.metal, g: led.it.g || 0, q: +(led.it.q || 0), t: Date.now(), w: '', ...(led.it.gem && led.it.gem !== 'none' ? { gm: led.it.gem } : {}) });
  if (!has(e, 'c')) e.w += 'c';
  e.to = { k: 'quest', w: who, p: led.price || 0 };
  GAL.dirty = true;
}, 0));
// 이름 붙이기·강화는 만든 뒤에 일어난다 → 가끔 창고·진열장과 맞춘다(배열이 작아 비용 무시 가능)
function sync() {
  const S = G.S; if (!S || !S.inv) return;
  for (const it of [...S.inv, ...S.show]) {
    const e = byId(it.id);
    if (e) { if (e.n !== it.name || (e.en || 0) !== (it.en || 0)) { e.n = it.name; if (it.en) e.en = it.en; GAL.dirty = true; } if (it.named && !has(e, 'n')) { e.w += 'n'; GAL.dirty = true; } }
    else if (it.named && (Date.now() - (it.made || 0)) < 864e5 * 30) addEntry(pack(it, why(it)));
  }
}
setInterval(sync, 4000);

/* ---------- 행방 ---------- */
function whereOf(e) {
  const S = G.S, fmt = G.fmt;
  if (e.to) {
    const p = e.to.p ? ` · ${fmt(e.to.p)}골드` : '';
    if (e.to.k === 'sale') return `${esc(e.to.w)}에게 팔림${p}`;
    if (e.to.k === 'quest') return `${esc(e.to.w)}의 의뢰품으로 건넴${p}`;
    if (e.to.k === 'auc') return `경매 낙찰 — ${esc(e.to.w)}${p}`;
    return `도매상에게 넘김${p}`;
  }
  if (S.auction?.it?.id === e.id) return '경매에 올라 있음';
  if (S.show.some(x => x.id === e.id)) return '진열장에 걸려 있음';
  if (S.inv.some(x => x.id === e.id)) return Object.values(S.equip || {}).includes(e.id) ? '리네가 쓰는 중' : '창고에 보관 중';
  return '대장간을 떠남';
}
const descOf = e => ({ id: e.id, bp: e.bp, metal: e.m, gem: e.gm || 'none', form: e.f, g: e.g, q: e.q, en: e.en || 0, name: e.n });
const dateOf = t => { const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- 갤러리 창 ---------- */
export const GAL = { open: false, view: 'list', sel: null, filter: 'all', dirty: true, stop: null, iconJob: 0 };
const FILTERS = [['all', '전체'], ['h', '영웅 이상'], ['n', '이름'], ['f', '첫 작품'], ['t', '뜨임'], ['c', '의뢰']];
const pass = (e, f) => f === 'all' ? true : f === 'h' ? e.g >= 3 : has(e, f);

function box() {
  let b = $('#galBox');
  if (!b) { b = document.createElement('section'); b.id = 'galBox'; b.className = 'hidden'; b.setAttribute('aria-label', '내 작품 갤러리'); ($('#ui') || document.body).appendChild(b); }
  return b;
}
export function openGallery(view = 'list', sel = null) {
  if (UI.busy || W.town || W.mg || UI.modalCtx?.type === 'reveal') return;
  dockMore(false); closePanel(); if (UI.modalCtx) closeModal();
  GAL.open = true; GAL.view = view; GAL.sel = sel;
  sync(); draw();
  box().classList.remove('hidden'); document.body.classList.add('galOn');
}
export function closeGallery() {
  if (!GAL.open) return;
  GAL.open = false; stopDetail();
  cancelAnimationFrame(GAL.iconJob); GAL.iconJob = 0;
  box().classList.add('hidden'); box().innerHTML = ''; document.body.classList.remove('galOn');
}
function stopDetail() { if (GAL.stop) { GAL.stop(); GAL.stop = null; } stopShowcase(); }

function draw() {
  const b = box(); stopDetail(); cancelAnimationFrame(GAL.iconJob);
  const head = `<header class="galHd"><h2>${GAL.view === 'detail' ? '<button class="galBack" data-gal="back" aria-label="목록으로">‹</button>' : ''}내 작품 갤러리</h2>
    <div class="galHdBtns"><button class="galIco" data-gal="photo" title="사진 모드" aria-label="사진 모드"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="13.3" r="3.3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button><button class="galIco" data-gal="close" aria-label="닫기"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div></header>`;
  if (GAL.view === 'detail' && byId(GAL.sel)) { b.innerHTML = head + detailHtml(byId(GAL.sel)); requestAnimationFrame(mountDetail); return; }
  GAL.view = 'list';
  const L = list().filter(e => pass(e, GAL.filter)).sort((a, b) => b.t - a.t);
  const chips = FILTERS.map(([k, n]) => `<button class="${GAL.filter === k ? 'on' : ''}" data-gal="filter" data-k="${k}">${n}</button>`).join('');
  const cells = L.map(e => `<button class="galCell" data-gal="pick" data-id="${e.id}" style="--gc:${G.GRADES[e.g].color}" title="${esc(e.n)}"><span class="galTh" data-icon="${e.id}"></span><b>${esc(e.n)}</b><small>${G.GRADES[e.g].name}${e.tp ? ` · <i class="galSw" style="background:${TEMPER_C[e.tp] || '#888'}"></i>` : ''}</small></button>`).join('');
  b.innerHTML = head + `<div class="galBar"><div class="galChips">${chips}</div><span class="galCnt">${L.length}점${GAL.filter === 'all' ? ` / 최대 ${CAP}` : ''}</span></div>
    <div class="galGrid">${cells || `<p class="galEmpty">${list().length ? '이 조건에 맞는 작품이 아직 없어요.' : '아직 남긴 작품이 없어요.<br><small>영웅 등급 이상, 처음 만든 종류·금속, 이름 붙인 작품, 뜨임 색을 낸 마무리, 의뢰품이 여기에 차곡차곡 남아요.</small>'}</p>`}</div>`;
  GAL.dirty = false;
  // 썸네일: 실제 3D 모델 아이콘(world.js itemIcon, 캐시됨) — 한 프레임에 몇 개씩 나눠 그린다
  const todo = [...b.querySelectorAll('.galTh[data-icon]')];
  const job = () => {
    const t0 = performance.now();
    while (todo.length && performance.now() - t0 < 8) {
      const el = todo.shift(), e = byId(+el.dataset.icon); if (!e || !el.isConnected) continue;
      try { el.style.backgroundImage = `url(${itemIcon(descOf(e), 96)})`; } catch (err) { /* 모델 로딩 전이면 다음에 */ }
    }
    if (todo.length && GAL.open) GAL.iconJob = requestAnimationFrame(job);
  };
  GAL.iconJob = requestAnimationFrame(job);
}
function detailHtml(e) {
  const gr = G.GRADES[e.g], tags = [...(e.w || '')].filter(c => TAG[c]).map(c => `<span>${TAG[c]}</span>`).join('');
  const BPn = G.BP[e.bp]?.name || e.bp, Mn = G.MT[e.m]?.name || e.m, GMn = e.gm ? G.GM[e.gm]?.name : null;
  return `<div class="galDet" style="--gc:${gr.color}">
    <div class="galStage"><div class="scHost galHost"></div></div>
    <div class="galInfo">
      <h3>${esc(e.n)}</h3>
      <div class="galMeta"><em class="galG">${gr.name}</em>${tags}</div>
      <dl>
        <dt>품질</dt><dd><span class="galQ"><i style="width:${Math.min(100, Math.round(e.q * 100 / 1.25))}%"></i></span>${Math.round(e.q * 100)}%</dd>
        <dt>재료</dt><dd>${esc(Mn)} ${esc(BPn)}${GMn ? ` · ${esc(GMn)}` : ''}</dd>
        <dt>뜨임 색</dt><dd>${e.tp ? `<i class="galSw" style="background:${TEMPER_C[e.tp] || '#888'}"></i>${esc(e.tp)}` : '<span class="galDim">—</span>'}</dd>
        <dt>만든 날</dt><dd>${dateOf(e.t)}</dd>
        <dt>행방</dt><dd>${whereOf(e)}</dd>
      </dl>
      <button class="galPhotoBtn" data-gal="photo" data-id="${e.id}">사진 모드 — 리네가 들고 찍기</button>
    </div></div>`;
}
function mountDetail() {
  const host = $('#galBox .galHost'), e = byId(GAL.sel); if (!host || !e || !GAL.open) return;
  GAL.stop = mountShowcase(host, descOf(e));
}

/* ---------- 입력 ---------- */
document.addEventListener('click', ev => {
  if (ev.target.closest('[data-act="gallery"]')) { GAL.open ? closeGallery() : openGallery(); return; }
  if (ev.target.closest('[data-act="dock"],[data-act="town"]') && GAL.open) { closeGallery(); return; }
  const el = ev.target.closest('[data-gal]'); if (!el) return;
  const a = el.dataset.gal;
  if (a === 'close') closeGallery();
  else if (a === 'back') { GAL.view = 'list'; draw(); }
  else if (a === 'filter') { GAL.filter = el.dataset.k; draw(); }
  else if (a === 'pick') { GAL.view = 'detail'; GAL.sel = +el.dataset.id; draw(); }
  else if (a === 'photo') enterPhoto(el.dataset.id ? +el.dataset.id : (GAL.view === 'detail' ? GAL.sel : null));
});
addEventListener('keydown', e => {
  if (PH.on) {
    if (e.key === 'Escape') { exitPhoto(); }
    else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('galBarOff');
    else return;
    e.preventDefault(); e.stopImmediatePropagation(); return;
  }
  if (e.target.closest?.('input,textarea')) return;
  if (GAL.open && e.key === 'Escape') { closeGallery(); }
}, true);

/* ---------- 사진 모드 ---------- */
const PH = { on: false };
const FILT = {
  none:  { n: '원본', css: '', vig: 0 },
  film:  { n: '따뜻한 필름', css: 'sepia(.2) saturate(1.06) contrast(1.04) brightness(1.02) hue-rotate(-5deg)', vig: 0.22 },
  mono:  { n: '흑백', css: 'grayscale(1) sepia(.08) contrast(1.07) brightness(1.03)', vig: 0.16 },
  soft:  { n: '부드러운 비네트', css: 'saturate(.96) brightness(1.01)', vig: 0.52 },
};
const POSES = [['idle', '기본'], ['hold', '작품 들기'], ['proud', '뽐내기']];
// 방 안쪽 한계(벽 env.js: 뒤 z=-3.6, 왼쪽 x=-5.0) + 천장 아래 + 앞쪽은 기본 화면 조금 뒤까지
// 앞에서 보는 반구만(오른쪽 짧은 벽 너머·천장 위 바깥이 안 보이게): 좌우 각도·높이 각도 제한
const BOX = { x: [-4.55, 4.7], y: [0.3, 3.4], z: [-3.15, 8.6] };
const TGT = { x: [-3.8, 3.4], y: [0.2, 2.6], z: [-3.0, 3.0] };
const YAW = [-0.5, 0.95], PITCH = [-0.08, 0.85];
const clampV = (v, B) => v.set(THREE.MathUtils.clamp(v.x, ...B.x), THREE.MathUtils.clamp(v.y, ...B.y), THREE.MathUtils.clamp(v.z, ...B.z));

export function enterPhoto(itemId = null) {
  if (PH.on || UI.busy || W.town || W.mg || !W.camera || UI.modalCtx?.type === 'reveal') return;
  const reopen = GAL.open ? { view: GAL.view, sel: GAL.sel } : null;
  closeGallery(); dockMore(false); if (UI.modalCtx) closeModal();
  const cam = W.camera, look = W.cam.look.clone();
  const off = cam.position.clone().sub(look), r = off.length();
  Object.assign(PH, {
    on: true, reopen, itemId: itemId ?? bestId(),
    fov0: cam.fov, filt: 'none', pose: 'idle',
    tgt: look.clone(), yaw: Math.atan2(off.x, off.z), pitch: Math.asin(THREE.MathUtils.clamp(off.y / r, -1, 1)), r,
    cur: cam.position.clone(), curT: look.clone(), fov: cam.fov,
    ham: [W.hammer?.visible, W.hammerEq?.visible], proudT: 0,
  });
  PH.home = { tgt: PH.tgt.clone(), yaw: PH.yaw, pitch: PH.pitch, r: PH.r, fov: PH.fov };
  W.camHook = photoCam;
  document.body.classList.add('galPhoto');
  buildBar(); applyFilter();
}
function bestId() { let b = null; for (const e of list()) if (!e.to && liveItem(e.id) && (!b || score(e) > score(b))) b = e; return b?.id ?? list().slice().sort((a, c) => score(c) - score(a))[0]?.id ?? null; }
const _p = new THREE.Vector3();
function photoCam(dt) {
  const k = 1 - Math.exp(-dt * 10);
  PH.yaw = THREE.MathUtils.clamp(PH.yaw, ...YAW); PH.pitch = THREE.MathUtils.clamp(PH.pitch, ...PITCH); PH.r =THREE.MathUtils.clamp(PH.r, 0.9, 10.5); clampV(PH.tgt, TGT);
  _p.set(Math.sin(PH.yaw) * Math.cos(PH.pitch), Math.sin(PH.pitch), Math.cos(PH.yaw) * Math.cos(PH.pitch)).multiplyScalar(PH.r).add(PH.tgt);
  clampV(_p, BOX);
  PH.cur.lerp(_p, k); PH.curT.lerp(PH.tgt, k);
  const cam = W.camera; cam.position.copy(PH.cur); cam.lookAt(PH.curT);
  if (Math.abs(cam.fov - PH.fov) > 0.01) { cam.fov = PH.fov; cam.updateProjectionMatrix(); }
  if (PH.pose === 'proud' && (PH.proudT -= dt) <= 0) { PH.proudT = 3.2; cheer(W.smith, 0.8); }
}
export function exitPhoto() {
  if (!PH.on) return;
  setPose('idle');
  W.camHook = null; PH.on = false;
  W.camera.fov = PH.fov0; W.camera.updateProjectionMatrix();   // 위치·시선은 다음 프레임 updateWorld 가 W.cam(프리셋)대로 다시 놓는다
  W.renderer.domElement.style.filter = '';
  document.body.classList.remove('galPhoto', 'galBarOff');
  $('#galPhoto')?.remove(); $('#galHit')?.remove(); $('#galVig')?.remove();
  if (PH.reopen) openGallery(PH.reopen.view, PH.reopen.sel);
}
function buildBar() {
  const vig = Object.assign(document.createElement('div'), { id: 'galVig' });
  const hit = Object.assign(document.createElement('div'), { id: 'galHit' });
  const bar = Object.assign(document.createElement('div'), { id: 'galPhoto' });
  const e = PH.itemId != null ? byId(PH.itemId) : null;
  bar.innerHTML = `<div class="gpGrp"><span class="gpK">필터</span>${Object.entries(FILT).map(([k, f]) => `<button data-ph="filt" data-k="${k}" class="${PH.filt === k ? 'on' : ''}">${f.n}</button>`).join('')}</div>
    <div class="gpGrp"><span class="gpK">리네</span>${POSES.map(([k, n]) => `<button data-ph="pose" data-k="${k}" class="${PH.pose === k ? 'on' : ''}" ${k === 'hold' && !e ? 'disabled title="갤러리에 작품이 없어요"' : ''}>${n}</button>`).join('')}</div>
    <div class="gpGrp gpEnd"><button data-ph="focus" title="리네를 가까이">리네 보기</button><button data-ph="reset" title="처음 구도로">구도 초기화</button><button data-ph="save" class="gpSave">PNG 저장</button><button data-ph="exit" class="gpExit">나가기 <kbd>Esc</kbd></button></div>
    <div class="gpHint">드래그 회전 · 오른쪽 드래그 이동 · 휠 확대 · H 막대 숨기기${e ? ` · 들 작품 「${esc(e.n)}」` : ''}</div>`;
  document.body.append(vig, hit, bar);
  bar.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ph]'); if (!b || b.disabled) return;
    const a = b.dataset.ph;
    if (a === 'filt') { PH.filt = b.dataset.k; applyFilter(); }
    else if (a === 'pose') setPose(b.dataset.k);
    else if (a === 'reset') Object.assign(PH, { tgt: PH.home.tgt.clone(), yaw: PH.home.yaw, pitch: PH.home.pitch, r: PH.home.r, fov: PH.home.fov });
    else if (a === 'focus') { const s = W.smith.root.position; Object.assign(PH, { tgt: new THREE.Vector3(s.x + 0.1, 1.08, s.z), yaw: 0.62, pitch: 0.1, r: 2.9, fov: 30 }); }
    else if (a === 'save') savePng(b);
    else if (a === 'exit') exitPhoto();
    bar.querySelectorAll('[data-ph=filt]').forEach(x => x.classList.toggle('on', x.dataset.k === PH.filt));
    bar.querySelectorAll('[data-ph=pose]').forEach(x => x.classList.toggle('on', x.dataset.k === PH.pose));
  });
  // 궤도: 왼쪽 드래그 = 회전, 오른쪽(또는 Shift) 드래그 = 이동, 휠 = 거리
  let drag = null;
  hit.addEventListener('contextmenu', ev => ev.preventDefault());
  hit.addEventListener('pointerdown', ev => { drag = { x: ev.clientX, y: ev.clientY, pan: ev.button === 2 || ev.shiftKey }; hit.setPointerCapture(ev.pointerId); hit.classList.add('drag'); });
  hit.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.x = ev.clientX; drag.y = ev.clientY;
    if (drag.pan) {
      const s = PH.r * 0.0016, cy = Math.cos(PH.yaw), sy = Math.sin(PH.yaw);
      PH.tgt.x += -dx * s * cy; PH.tgt.z += dx * s * sy; PH.tgt.y += dy * s;
    } else { PH.yaw -= dx * 0.006; PH.pitch += dy * 0.005; }
  });
  const up = () => { drag = null; hit.classList.remove('drag'); };
  hit.addEventListener('pointerup', up); hit.addEventListener('pointercancel', up);
  hit.addEventListener('wheel', ev => { ev.preventDefault(); if (ev.altKey) PH.fov = THREE.MathUtils.clamp(PH.fov + Math.sign(ev.deltaY) * 2, 18, 55); else PH.r *= Math.exp(ev.deltaY * 0.0012); }, { passive: false });
}
function applyFilter() {
  const f = FILT[PH.filt] || FILT.none;
  W.renderer.domElement.style.filter = f.css;
  const v = $('#galVig'); if (v) v.style.setProperty('--vig', f.vig);
}
/* 리네 포즈: 기본 / 작품 들기(손님이 들고 가는 것과 같은 방식) / 뽐내기(환호 동작을 천천히 반복) */
function setPose(k) {
  const p = W.smith, A = p?.anim; if (!A) return;
  if (PH.holdM) { PH.holdM.removeFromParent(); PH.holdM = null; A.carry = false; A.carryM = null; A.carryGrip = null; }
  if (W.hammer && PH.ham[0] != null) W.hammer.visible = PH.ham[0];
  if (W.hammerEq && PH.ham[1] != null) W.hammerEq.visible = PH.ham[1];
  PH.pose = k;
  if (k === 'hold') {
    const e = byId(PH.itemId); if (!e || A.work) { PH.pose = 'idle'; return; }
    let m = forgeItemMesh(descOf(e));
    const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3());
    const gy = m.userData.art && m.userData.gripY != null && ['dagger', 'sword', 'great', 'rapier', 'axe', 'spear'].includes(e.bp) ? m.userData.gripY : null;
    if (gy == null) {
      const kk = Math.min(1.6, 0.3 / Math.max(sz.x, sz.y, sz.z, 0.01)), wrap = new THREE.Group();
      m.position.copy(bb.getCenter(new THREE.Vector3())).negate(); wrap.add(m); wrap.scale.setScalar(kk); wrap.userData = { ...m.userData, carryH: sz.y * kk }; m = wrap;
    } else {   // 사진용: 쥔 점(손잡이)을 축으로 바깥쪽으로 더 눕혀 칼날이 얼굴을 가리지 않게
      const kk = ({ dagger: 0.34, sword: 0.56, rapier: 0.58, great: 0.72, axe: 0.55, spear: 0.8 }[e.bp] || 0.6) / Math.max(sz.y, 0.01);
      const wrap = new THREE.Group(), piv = new THREE.Group(); m.scale.setScalar(kk); m.position.y = -gy * kk;
      piv.rotation.set(0.1, 0, -0.75); piv.add(m); wrap.add(piv); wrap.userData = { ...m.userData }; m = wrap;
    }
    p.root.add(m); Object.assign(A, { carry: true, carryM: m, carryGrip: gy == null ? null : 0 }); PH.holdM = m;
    if (W.hammer) W.hammer.visible = false; if (W.hammerEq) W.hammerEq.visible = false;
    p.setMood?.('smile');
  } else if (k === 'proud') { PH.proudT = 0; }
  else p.setMood?.('smile');
}
function savePng(btn) {
  const src = W.renderer.domElement, f = FILT[PH.filt] || FILT.none;
  try {
    render();   // 같은 작업 안에서 다시 그려서 바로 읽는다(preserveDrawingBuffer 없이)
    const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
    const c = cv.getContext('2d');
    if (f.css) c.filter = f.css;
    c.drawImage(src, 0, 0); c.filter = 'none';
    if (f.vig > 0) {
      const w = cv.width, h = cv.height, gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) / 2);
      gr.addColorStop(0, 'rgba(18,11,7,0)'); gr.addColorStop(1, `rgba(18,11,7,${f.vig})`); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    }
    cv.toBlob(b => {
      if (!b) return;
      const d = new Date(), z = n => String(n).padStart(2, '0');
      const name = `hammer-hearth-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`;
      const url = URL.createObjectURL(b);
      Object.assign(document.createElement('a'), { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      PH.lastSaved = { name, size: b.size, w: cv.width, h: cv.height };
      flash(btn, '저장했어요');
    }, 'image/png');
  } catch (err) { console.warn('[photo]', err); flash(btn, '저장 실패'); }
}
function flash(btn, txt) {
  const v = $('#galVig'); if (v) { v.classList.remove('shut'); void v.offsetWidth; v.classList.add('shut'); }
  if (!btn) return; const t = btn.textContent; btn.textContent = txt; btn.disabled = true;
  setTimeout(() => { btn.textContent = t; btn.disabled = false; }, 1300);
}

window.__gallery = { GAL, PH, list, open: openGallery, close: closeGallery, enterPhoto, exitPhoto, sync, addEntry, pack, why };
