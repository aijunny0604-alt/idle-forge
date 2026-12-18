/* 옷장 UI: 모험 패널 → 👗 옷장 탭 (의상·머리 장식·염료·망치 + 3D 미리보기 + 재봉), 시장 → 👗 옷가게 탭 */
import * as THREE from 'three';
import * as G from '../game.js';
import { S, fmt } from '../game.js';
import { OUTFITS, OUTFIT, HATS, HAT, DYES, DYE, HAMMERS, HAM, TAILOR } from './data.js';
import * as EQ from './state.js';
import { equipPerson, equipReady } from './visual.js';
import { setOutfit } from './outfit.js';
import { SETS, SET, ACC, ACCS, wornPieces, ownedPieces, setBonuses } from './sets.js';
import { SFX } from '../audio.js';
import { SLOT_NAME, SLOT_ICON, SLOT_OF } from '../data.js';
import { FXUI } from '../fx.js';
import { hasChar, buildCharPerson } from '../chars.js';
import { buildPerson } from '../models.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const WD = { tab: 'outfit', sel: null };    // 미리보기 중인 항목
const SRC_ICON = { default: '🏠', craft: '🧵', quest: '⭐', drop: '⚔️', shop: '🛒' };
const pct = v => `+${Math.round(v * 100)}%`;

/* ---------- 3D 미리보기 (작은 캔버스, 드래그로 돌리기) ---------- */
const PV = { r: null, scene: null, cam: null, person: null, yaw: 0.5, drag: null, raf: 0, last: 0 };
function initPreview() {
  if (PV.r) return;
  PV.r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  PV.r.setPixelRatio(Math.min(devicePixelRatio, 2)); PV.r.outputColorSpace = THREE.SRGBColorSpace;
  PV.scene = new THREE.Scene();
  PV.scene.add(new THREE.HemisphereLight('#fff3e0', '#8a6a50', 2.0));
  const d = new THREE.DirectionalLight('#fff0d6', 2.2); d.position.set(2, 4, 3); PV.scene.add(d);
  PV.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32), new THREE.MeshBasicMaterial({ color: '#2a1608', transparent: true, opacity: 0.15 }));
  floor.rotation.x = -Math.PI / 2; PV.scene.add(floor);
  const el = PV.r.domElement; el.className = 'wdCanvas'; el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { PV.drag = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (PV.drag == null) return; PV.yaw += (e.clientX - PV.drag) * 0.012; PV.drag = e.clientX; });
  el.addEventListener('pointerup', () => PV.drag = null);
  try {
    PV.person = hasChar('rine') ? buildCharPerson('rine', { height: 1.62 }) : null;
  } catch (e) { PV.person = null; }
  if (!PV.person) PV.person = buildPerson({ female: true, height: 1.62, skin: '#ffe2cc', hair: '#e8553a', hairStyle: 'ponytail', hairTie: '#ffd166', eye: '#d98a2a', top: '#f6f0e6', sleeve: '#ffe2cc', bottom: '#3d4b6e', legs: '#3d4b6e', boots: '#6a4028', apron: '#8a5232', gloves: '#a86e3e', goggles: true });
  PV.scene.add(PV.person.root);
}
function dressPreview() {
  if (!PV.person) return;
  const w = S.wardrobe, s = WD.sel;
  const id = s?.type === 'outfit' ? s.id : w.outfit;
  const hat = s?.type === 'hat' ? s.id : s?.type === 'outfit' ? (OUTFIT[s.id].hat || null) : w.hat;
  const dye = s?.type === 'dye' ? s.id : s?.type === 'outfit' ? null : w.dye;
  equipPerson(PV.person, { mode: 'town', drawn: true, outfit: false });
  setOutfit(PV.person, id, { hat, dye });
  if (s?.type === 'hammer') { import('./visual.js').then(V => V.attachEquip(PV.person, 'mainHand', { ham: s.id })); }
}
function loop(t) {
  const el = PV.r.domElement;
  if (!el.isConnected) { PV.raf = 0; return; }
  const dt = Math.min(0.05, (t - (PV.last || t)) / 1000); PV.last = t;
  const box = el.parentElement.getBoundingClientRect(), wpx = Math.max(120, box.width), hpx = Math.max(160, box.height);
  if (el.width !== Math.round(wpx * PV.r.getPixelRatio())) { PV.r.setSize(wpx, hpx, false); PV.cam.aspect = wpx / hpx; PV.cam.updateProjectionMatrix(); }
  if (PV.drag == null) PV.yaw += dt * 0.35;
  const p = PV.person; p.rig?.update(dt);
  p.root.rotation.y = PV.yaw;
  PV.cam.position.set(0, 1.05, 4.1); PV.cam.lookAt(0, 0.86, 0);
  PV.r.render(PV.scene, PV.cam);
  PV.raf = requestAnimationFrame(loop);
}
function mountPreview() {
  const host = document.getElementById('wdPrev'); if (!host) return;
  initPreview(); host.appendChild(PV.r.domElement); dressPreview();
  if (!PV.raf) PV.raf = requestAnimationFrame(loop);
}

/* ---------- 패널 HTML ---------- */
const lockHint = o => `${SRC_ICON[o.src?.type] || '❔'} ${esc(o.src?.hint || '')}`;
function card({ type, id, icon, name, own, on, hint, sub, col }) {
  const sel = WD.sel && WD.sel.type === type && WD.sel.id === id;
  return `<button class="wdCard ${own ? '' : 'lock'} ${on ? 'on' : ''} ${sel ? 'sel' : ''}" data-act="wdSel" data-k="${type}" data-id="${id}" ${col ? `style="--wc:${col}"` : ''}>
    <span class="wdIco">${icon}</span><b>${esc(own ? name : '???')}</b><small>${own ? (on ? '✔ 착용 중' : esc(sub || '')) : hint}</small></button>`;
}
export function wardrobeHtml() {
  const w = EQ.W8(), t = WD.tab;
  const tabs = [['outfit', '👗 의상'], ['hat', '🎀 머리'], ['dye', '🎨 염료'], ['hammer', '🔨 망치'], ['set', '⚜️ 세트'], ['sew', '🧵 재봉']];
  let h = `<div class="wdWrap"><div class="wdPrevBox"><div id="wdPrev"></div><small class="wdTip">드래그해서 돌려 보기</small></div><div class="wdSide">`;
  const s = WD.sel;
  if (s) {
    const own = EQ.owned(s.type, s.id), worn = (s.type === 'outfit' && w.outfit === s.id) || (s.type === 'hat' && w.hat === s.id) || (s.type === 'dye' && w.dye === s.id) || (s.type === 'hammer' && w.ham === s.id);
    const meta = { outfit: OUTFIT, hat: HAT, dye: DYE, hammer: HAM }[s.type][s.id];
    h += `<div class="wdInfo"><b>${esc(meta.name)}</b>${s.type === 'hammer' ? `<div class="wdStat">⏱ 판정 ${pct(meta.win - 1)} · ✨ 품질 ${pct(meta.q)} · 🍀 등급 ${pct(meta.luck)}</div>` : ''}<p>${esc(meta.desc || (s.type === 'dye' ? '옷의 주색을 물들입니다.' : ''))}</p>
      ${own ? (worn ? (s.type === 'hammer' || s.type === 'outfit' ? '<span class="wdOk">✔ 착용 중</span>' : `<button class="btn sm" data-act="wdOff" data-k="${s.type}">벗기</button>`) : `<button class="btn sm primary" data-act="wdWear" data-k="${s.type}" data-id="${s.id}">입기</button>`)
        : `<div class="wdLock">🔒 얻는 법 — ${s.type === 'outfit' ? lockHint(meta) : s.type === 'hammer' ? esc(meta.src) : s.type === 'dye' ? '🛒 시장 · 옷가게' : '🧵 재봉 · 의상에 딸림'}</div>`}</div>`;
  } else h += `<div class="wdInfo"><b>옷장</b><p>옷을 눌러 미리 입어 보세요. 잠긴 옷은 얻는 법이 나와요 — 재봉, 의뢰 보상, 두목 전리품, 옷가게.</p></div>`;
  h += `</div></div><div class="tabs wdTabs">${tabs.map(([k, n]) => `<button class="tab ${t === k ? 'on' : ''}" data-act="wdTab" data-id="${k}">${n}</button>`).join('')}</div>`;
  if (t === 'outfit') h += `<div class="wdGrid">${OUTFITS.map(o => card({ type: 'outfit', id: o.id, icon: o.icon, name: o.name, own: !!w.own[o.id], on: w.outfit === o.id, hint: lockHint(o), sub: (o.hat ? HAT[o.hat].name + ' 포함' : ''), col: o.pal.top })).join('')}</div>`;
  if (t === 'hat') h += `<div class="wdGrid">${HATS.map(x => card({ type: 'hat', id: x.id, icon: x.icon, name: x.name, own: EQ.hatOwned(x.id), on: w.hat === x.id, hint: '🧵 재봉 · 의상에 딸림', col: x.col })).join('')}</div>`;
  if (t === 'dye') h += `<div class="wdGrid">${DYES.map(d => card({ type: 'dye', id: d.id, icon: `<i class="wdSw" style="background:${d.col}"></i>`, name: d.name, own: !!w.dyes[d.id], on: w.dye === d.id, hint: `🛒 옷가게 💰${fmt(d.price)}`, col: d.col })).join('')}</div>`;
  if (t === 'hammer') h += `<p class="hint">장착한 망치는 대장간에서 실제로 손에 들려요. 망치마다 단조 판정 구간·품질·등급 운이 조금씩 좋아집니다.</p><div class="wdGrid">${HAMMERS.map(x => card({ type: 'hammer', id: x.id, icon: x.icon, name: x.name, own: !!w.hams[x.id], on: w.ham === x.id, hint: esc(x.src), sub: `판정 ${pct(x.win - 1)} · 품질 ${pct(x.q)}`, col: x.c[1] })).join('')}</div>`;
  if (t === 'sew') {
    h += `<p class="hint">🧵 재봉틀과 작업대 — 사냥·고물에서 모은 천과 가죽으로 옷과 망치를 만들어요.</p>`;
    h += TAILOR.map((r, i) => {
      const meta = { outfit: OUTFIT, hat: HAT, hammer: HAM }[r.type][r.id], own = EQ.owned(r.type, r.id), open = r.stage <= S.stage;
      const cost = Object.entries(r.cost).map(([k, n]) => { const have = k === 'gold' ? S.gold : k in S.mats ? S.mats[k] : k in S.gems ? S.gems[k] : S.loot[k] || 0; return `<span class="${have >= n ? '' : 'down'}">${EQ.costIcon(k)} ${EQ.costName(k)} ${fmt(Math.min(have, n))}/${fmt(n)}</span>`; }).join(' ');
      return `<div class="row wdRecipe ${own ? 'got' : ''}"><span class="hIco">${meta.icon}</span><div class="grow"><b>${esc(open ? meta.name : '???')}</b> <small>${{ outfit: '의상', hat: '머리 장식', hammer: '망치' }[r.type]}</small><br><small class="wdCost">${open ? cost : G.STAGES[r.stage].name + '부터'}</small></div>
        ${own ? '<span class="ok">✔</span>' : `<button class="btn sm primary" data-act="wdSew" data-id="${i}" ${EQ.canTailor(r) ? '' : 'disabled'}>${r.type === 'hammer' ? '벼리기' : '재봉'}</button>`}</div>`;
    }).join('');
  }
  if (t === 'set') h += setCodexHtml();
  queueMicrotask(mountPreview);
  return h;
}
export function outfitShopHtml() {
  let h = `<p class="hint">👗 옷가게 — 리네에게 어울릴 옷과 소품, 염료를 팔아요.</p>`;
  for (const it of EQ.shopList()) {
    const meta = { outfit: OUTFIT, hat: HAT, dye: DYE, hammer: HAM, setbp: SET }[it.type][it.id], own = EQ.owned(it.type, it.id);
    const ic = it.type === 'dye' ? `<i class="wdSw" style="background:${meta.col}"></i>` : meta.icon;
    h += `<div class="row"><span class="hIco">${ic}</span><div class="grow"><b>${esc(meta.name)}</b> <small>${{ outfit: '의상', hat: '머리 장식', dye: '염료', hammer: '망치', setbp: '⚜️ 세트 설계도 · 희귀 입고' }[it.type]}</small><br><small>${esc(meta.desc || (it.type === 'setbp' ? '세트 공방에서 이 세트의 무기·방어구·장신구를 벼릴 수 있어요.' : ''))}</small></div>
      ${own ? '<span class="ok">✔</span>' : `<button class="btn sm" data-act="wdBuy" data-k="${it.type}" data-id="${it.id}" data-need="${it.price}">💰 ${fmt(it.price)}</button>`}</div>`;
  }
  return h;
}

/* ---------- 입력 ---------- */
let rerender = () => {};
export function bindWardrobe(fn) { rerender = fn; }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act^="wd"]'); if (!el || el.disabled) return;
  const a = el.dataset.act, k = el.dataset.k, id = el.dataset.id;
  if (a === 'wdTab') { WD.tab = id; WD.sel = null; }
  else if (a === 'wdSel') { WD.sel = { type: k, id }; if (PV.person) dressPreview(); }
  else if (a === 'wdWear') { ({ outfit: EQ.wearOutfit, hat: EQ.wearHat, dye: EQ.setDye, hammer: EQ.equipHammer })[k](id); }
  else if (a === 'wdOff') { if (k === 'hat') EQ.wearHat(null); if (k === 'dye') EQ.setDye(null); }
  else if (a === 'wdSew') { const r = EQ.tailor(+id); if (r) { WD.sel = { type: r.type, id: r.id }; G.save(); } }
  else if (a === 'wdSetCraft') { const r = EQ.craftSetPiece(k, +id); if (!r) G.emitEv('toast', '재료가 모자라요'); }
  else if (a === 'wdAcc') EQ.wearAcc(id === '-' ? null : id);
  else if (a === 'wdTitle') EQ.setTitle(id);
  else if (a === 'wdBuy') { const r = EQ.buyShop(k, id); if (!r) G.emitEv('toast', '💰 골드가 모자라요'); else G.save(); }
  rerender();
});
G.on('wardrobeNew', r => { if (r.type !== 'cloth') G.emitEv('toast', `${r.icon} <b>${esc(r.name)}</b>${G.jo(r.name, '을').slice(r.name.length)} 옷장에 넣었어요 — 🏹 모험 › 👗 옷장`); });
equipReady.then(() => { if (PV.person) dressPreview(); });
if (typeof window !== 'undefined') window.__wardrobe = { WD, PV, dressPreview };

/* ---------- 세트 도감 · 세트 공방 ---------- */
const SLOT_NM = { ...SLOT_NAME, a: '방어구', ham: '망치', acc: '부적', outfit: '의상' };
const pieceName = p => p.name || ACC[p.id]?.name || p.id;
const pieceIcon = p => p.slot === 'acc' ? ACC[p.id].icon : p.slot === 'ham' ? '🔨' : p.slot === 'outfit' ? '👗' : ({ dagger: '🗡️', sword: '⚔️', great: '⚔️', rapier: '🤺', axe: '🪓', spear: '🔱', shield: '🛡️', helm: '⛑️', armor: '🥋', crown: '👑' }[p.bp] || SLOT_ICON[SLOT_OF[p.bp]] || '⚔️');
/** 세트 효과 목록 (활성 단계 강조) — 툴팁·도감 공용 */
export function setBonusHtml(st, n) {
  return `<ul class="setB">${Object.entries(st.bonus).map(([k, b]) => `<li class="${n >= +k ? 'on' : ''}"><b>${k}세트</b> ${esc(b.txt)}</li>`).join('')}</ul>`;
}
/** 아이템 상세에 붙는 세트 정보 */
export function setTipHtml(it) {
  const st = it && it.set && SET[it.set]; if (!st) return '';
  const worn = wornPieces(st.id), own = ownedPieces(st.id), n = worn.filter(Boolean).length;
  return `<div class="setTip" style="--sc:${st.col}"><div class="setH">${st.icon} <b>${esc(st.name)}</b> <small>착용 ${n}/${st.pieces.length} · 보유 ${own.filter(Boolean).length}/${st.pieces.length}</small></div>
    <div class="setPcs">${st.pieces.map((p, i) => `<span class="${worn[i] ? 'on' : own[i] ? 'own' : ''}">${pieceIcon(p)} ${esc(pieceName(p))}</span>`).join('')}</div>${setBonusHtml(st, n)}</div>`;
}
function setCodexHtml() {
  const w = EQ.W8(), act = setBonuses();
  let h = `<p class="hint">⚜️ 세트 조각을 모두 착용하면 특별한 효과가 깨어나요. 설계도는 의뢰 보상 · 두목 전리품 · 시장 희귀 입고에서. 처음 완성하면 칭호와 보상!</p>`;
  const titles = Object.keys(w.titles || {});
  if (titles.length) h += `<div class="setTitles">🏷️ 칭호 ${titles.map(t => `<button class="chip ${w.title === t ? 'on' : ''}" data-act="wdTitle" data-id="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  const accs = ACCS.filter(a => w.accs?.[a.id]);
  if (accs.length) h += `<div class="setTitles">💍 장신구 <button class="chip ${!w.acc ? 'on' : ''}" data-act="wdAcc" data-id="-">없음</button>${accs.map(a => `<button class="chip ${w.acc === a.id ? 'on' : ''}" data-act="wdAcc" data-id="${a.id}">${a.icon} ${esc(a.name)}</button>`).join('')}</div>`;
  for (const st of SETS) {
    const bp = !!w.setBp?.[st.id], done = !!w.setDone?.[st.id], worn = wornPieces(st.id), own = ownedPieces(st.id), n = worn.filter(Boolean).length, known = bp || own.some(Boolean);
    h += `<div class="setCard ${done ? 'done' : ''} ${known ? '' : 'lock'}" style="--sc:${st.col}">
      <div class="setArt">${done ? `<span class="setEmb">${st.icon}</span><small>도감 삽화</small>` : `<span class="setEmb q">?</span><small>완성하면 삽화</small>`}</div>
      <div class="grow"><div class="setH">${st.icon} <b>${known ? esc(st.name) : '??? 세트'}</b> ${st.legend ? '<em class="leg">전설</em>' : ''} <small>${n}/${st.pieces.length} 착용</small> ${bp ? '<span class="ok">📜 설계도</span>' : ''}</div>
      <div class="setPcs">${st.pieces.map((p, i) => {
        const can = bp && (!!p.bp || (p.slot === 'acc' && !own[i]));
        return `<span class="${worn[i] ? 'on' : own[i] ? 'own' : 'sil'}" title="${SLOT_NM[p.slot]}">${known || own[i] ? pieceIcon(p) + ' ' + esc(pieceName(p)) : '❔ ???'}${can ? ` <button class="btn xs ${EQ.canCraftSet(st.id, i) ? 'primary' : ''}" data-act="wdSetCraft" data-k="${st.id}" data-id="${i}" ${EQ.canCraftSet(st.id, i) ? '' : 'disabled'}>벼리기</button>` : ''}</span>`;
      }).join('')}</div>
      ${known ? setBonusHtml(st, n) : '<p class="hint">설계도를 얻으면 세트 효과가 보여요.</p>'}
      ${bp ? `<small class="setCost">조각 재료 ${Object.entries(st.cost).map(([k, v]) => `${EQ.costIcon(k)} ${EQ.costName(k)} ${fmt(v)}`).join(' · ')}</small>` : ''}
      <small class="setRw">🎁 첫 완성 — 칭호 「${known ? esc(st.reward.title) : '???'}」${st.reward.outfit ? ' · 전용 의상' : ''}${st.reward.blueprint ? ' · 전설 설계 보상' : ''}</small></div></div>`;
  }
  return h;
}
/* 세트 완성 연출: 애니풍 "세트 완성!" 버스트 */
G.on('setComplete', ({ set, first }) => {
  const el = document.createElement('div'); el.className = 'setBurst'; el.style.setProperty('--sc', set.col);
  el.innerHTML = `<div class="sbRays"></div><div class="sbTxt"><small>${set.icon} ${esc(set.name)}</small><b>세트 완성!</b>${first ? `<em>칭호 「${esc(set.reward.title)}」 획득</em>` : ''}</div>`;
  document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
  try { SFX.fanfare(); SFX.perfect(); } catch {}
  try { FXUI.burst(innerWidth / 2, innerHeight * 0.42, set.col, 90); FXUI.flash(set.col, 0.35, 0.5); } catch {}
  G.emitEv('banner', `⚜️ ${set.name} — 세트 효과 발동`);
});
