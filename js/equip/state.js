/* 옷장·망치·장비 저장 상태 + 변경 이벤트('equipChanged') + 얻는 길(제작·퀘스트·드롭·상점) */
import * as G from '../game.js';
import { slotOfBp, SLOT_OF } from '../data.js';
import { S } from '../game.js';
import { SET, SETS, ACC, SET_BP_QUEST, SET_BP_DROPS, SET_BP_SHOP, setBonuses, wornPieces } from './sets.js';
import { HAM, HAMMERS, OUTFIT, OUTFITS, HAT, HATS, DYE, DYES, CLOTH, TAILOR, OUTFIT_SHOP, QUEST_REWARDS, EQUIP_DROPS, migrateWardrobe, hammerOf } from './data.js';

export const W8 = () => (S.wardrobe = S.wardrobe && S.wardrobe.own ? S.wardrobe : migrateWardrobe(S.wardrobe));
const changed = (slot, id) => { G.emitEv('equipChanged', { slot, id }); G.save(); };
export const hammerBonus = () => { const h = hammerOf(S), m = setBonuses().mods; return { ...h, win: h.win * (1 + m.win), q: h.q + m.q, luck: h.luck + m.luck }; };   // 망치 + 세트 효과

/* ---------- 장착 ---------- */
/** 무기(w)·방어구(a) — 인벤토리 아이템 id (null = 맨손/앞치마) */
export function equipItem(k, id) {
  id = id == null || id === '' ? null : +id;
  if (k === 'a' || k === 'auto') { const it = id != null && S.inv.find(x => x.id === id); k = it ? slotOfBp(it.bp) : null; if (!k) return; }   // 옛 '방어구' 칸 → 실제 부위
  S.equip[k] = id; changed(k, id);
}
export function equipBest() { Object.assign(S.equip, G.bestGear()); changed('w', S.equip.w); }
export function equipHammer(id) { const w = W8(); if (!w.hams[id]) return false; w.ham = id; changed('hammer', id); return true; }
export function wearOutfit(id) { const w = W8(); if (!w.own[id]) return false; w.outfit = id; const o = OUTFIT[id]; if (o.hat && (w.hats[o.hat] || w.own[id])) w.hat = o.hat; else if (!o.hat && w.hat && !w.hats[w.hat]) w.hat = null; changed('outfit', id); return true; }
export function wearHat(id) { const w = W8(); if (id && !hatOwned(id)) return false; w.hat = id || null; changed('hat', w.hat); return true; }
export function setDye(id) { const w = W8(); if (id && !w.dyes[id]) return false; w.dye = id || null; changed('dye', w.dye); return true; }
/** 모자는 따로 얻었거나, 그 모자가 딸린 옷을 가지고 있으면 쓸 수 있다 */
export const hatOwned = id => { const w = W8(); return !!w.hats[id] || OUTFITS.some(o => o.hat === id && w.own[o.id]); };

/* ---------- 얻기 ---------- */
const META = { outfit: OUTFIT, hammer: HAM, hat: HAT, dye: DYE, cloth: CLOTH, acc: ACC, setbp: SET };
const BAG = { outfit: 'own', hammer: 'hams', hat: 'hats', dye: 'dyes', acc: 'accs', setbp: 'setBp' };
export const nameOf = (type, id) => META[type]?.[id]?.name || id;
export const iconOf = (type, id) => META[type]?.[id]?.icon || (type === 'dye' ? '🎨' : '✨');
export function owned(type, id) { const w = W8(); return type === 'hat' ? hatOwned(id) : !!w[BAG[type]]?.[id]; }
/** 하나 주기 → { type, id, n, name, icon, isNew } */
export function grant(type, id, from = '', n = 1) {
  const w = W8();
  if (type === 'cloth') { S.loot[id] = (S.loot[id] || 0) + n; return { type, id, n, name: nameOf(type, id), icon: iconOf(type, id), isNew: false }; }
  const bag = w[BAG[type]]; if (!bag || !META[type][id]) return null;
  const isNew = !bag[id]; bag[id] = 1;
  const r = { type, id, n: 1, name: nameOf(type, id), icon: iconOf(type, id), isNew };
  if (isNew) {
    const what = { outfit: '새 옷', hammer: '새 망치', hat: '머리 장식', dye: '염료', acc: '장신구', setbp: '세트 설계도' }[type];
    G.chron(`${r.icon} ${what} 「${r.name}」${G.jo(r.name, '을').slice(r.name.length)} 손에 넣었다${from ? ` — ${from}` : ''}.`);
    G.emitEv('banner', `${r.icon} ${what} 획득 — 「${r.name}」`);
    G.emitEv('wardrobeNew', r);
  }
  return r;
}
export const grantOutfit = (id, from) => grant('outfit', id, from);
export const grantHammer = (id, from) => grant('hammer', id, from);

/** 두목·사냥 전리품. 이미 가진 옷/망치/모자는 천으로 바뀐다 */
export function rollBossDrops(huntId, { boss = false, luck = 0 } = {}) {
  const out = [];
  for (const d of EQUIP_DROPS[huntId] || []) {
    if (d.boss && !boss) continue;
    if (Math.random() >= d.p * (1 + luck)) continue;
    if (d.type === 'setbp' && owned('setbp', d.id)) continue;
    if (d.type === 'cloth') { out.push(grant('cloth', d.id, '', Math.round(d.n[0] + Math.random() * (d.n[1] - d.n[0])))); continue; }
    if (owned(d.type, d.id)) { const c = Object.keys(CLOTH)[Math.min(4, (HAM[d.id]?.tier || 1) >> 1)]; out.push(grant('cloth', c, '', 2)); continue; }
    out.push(grant(d.type, d.id, '두목 전리품'));
  }
  return out.filter(Boolean);
}

/* ---------- 재봉·대장 작업대 ---------- */
const haveOf = k => k === 'gold' ? S.gold : k in S.mats ? S.mats[k] : k in S.gems ? S.gems[k] : S.loot[k] || 0;
export const costName = k => k === 'gold' ? '골드' : CLOTH[k]?.name || G.lootName(k);
export const costIcon = k => k === 'gold' ? '💰' : CLOTH[k]?.icon || G.lootIcon(k);
export const canTailor = r => !owned(r.type, r.id) && r.stage <= S.stage && Object.entries(r.cost).every(([k, n]) => haveOf(k) >= n);
export function tailor(i) {
  const r = TAILOR[i]; if (!r || !canTailor(r)) return null;
  for (const [k, n] of Object.entries(r.cost)) {
    if (k === 'gold') S.gold -= n; else if (k in S.mats) S.mats[k] -= n; else if (k in S.gems) S.gems[k] -= n; else S.loot[k] -= n;
  }
  return grant(r.type, r.id, r.type === 'hammer' ? '직접 벼림' : '직접 재봉');
}
/* ---------- 옷가게 ---------- */
export const shopList = () => [...SET_BP_SHOP.filter(x => x.stage <= S.stage).map(x => ({ type: 'setbp', ...x })), ...OUTFIT_SHOP.filter(x => x.stage <= S.stage), ...DYES.map(d => ({ type: 'dye', id: d.id, price: d.price, stage: 0 }))];
export function buyShop(type, id) {
  const it = shopList().find(x => x.type === type && x.id === id);
  if (!it || owned(type, id) || S.gold < it.price) return null;
  S.gold -= it.price; return grant(type, id, '옷가게');
}

/* ---------- 얻는 길 연결 (game.js / story.js 이벤트) ---------- */
G.on('equipQuest', ({ id, who }) => { for (const r of QUEST_REWARDS[id] || []) grant(r.type, r.id, `${who} 보상`, r.n || 1); if (SET_BP_QUEST[id]) grant('setbp', SET_BP_QUEST[id], `${who} 보상`); });
G.on('equipHunt', ({ h, res }) => { res.equipDrops = rollBossDrops(h.id, { boss: !!res.boss }); for (const d of SET_BP_DROPS[h.id] || []) if (res.boss && !owned('setbp', d.id) && Math.random() < d.p) res.equipDrops.push(grant('setbp', d.id, '두목 전리품')); res.equipRolled = true; });

/* ---------- 세트 ---------- */
export function wearAcc(id) { const w = W8(); if (id && !w.accs[id]) return false; w.acc = id || null; changed('acc', w.acc); return true; }
export function setTitle(id) { const w = W8(); if (id && !w.titles[id]) return false; w.title = id || null; G.save(); return true; }
/** 세트 공방: 설계도로 조각 제작. 무기·방어구는 세트 테마 아이템, 장신구는 지급 */
export function setPieceCost(st, p) { const k = p.slot === 'acc' || /ring|neck|ear/.test(p.slot) ? 0.6 : p.slot === 'w' ? 1 : /hands|feet/.test(p.slot) ? 0.7 : 0.9; return Object.fromEntries(Object.entries(st.cost).map(([m, n]) => [m, Math.max(1, Math.round(n * k))])); }
export function canCraftSet(setId, i) {
  const st = SET[setId], p = st?.pieces[i], w = W8(); if (!p || !w.setBp[setId]) return false;
  if (!p.bp && p.slot !== 'acc') return false;
  if (p.slot === 'acc' && w.accs[p.id]) return false;
  return Object.entries(setPieceCost(st, p)).every(([k, n]) => haveOf(k) >= n);
}
export function craftSetPiece(setId, i) {
  if (!canCraftSet(setId, i)) return null;
  const st = SET[setId], p = st.pieces[i];
  for (const [k, n] of Object.entries(setPieceCost(st, p))) { if (k === 'gold') S.gold -= n; else if (k in S.mats) S.mats[k] -= n; else if (k in S.gems) S.gems[k] -= n; else S.loot[k] -= n; }
  if (p.slot === 'acc') { const r = grant('acc', p.id, `${st.name} 세트 공방`); G.save(); return r; }
  const th = st.theme, it = G.makeItem({ bp: p.bp, metal: th.metal, gem: th.gem }, th.g, 1.05);
  it.set = setId; it.name = `${st.icon} ${p.name}`; it.opts.unshift(`⚜️ ${st.name} 세트`);
  S.inv.push(it); G.chron(`⚜️ 세트 조각 「${p.name}」${G.jo(p.name, '을').slice(p.name.length)} 벼려 냈다.`); G.emitEv('toast', `⚜️ 세트 조각 <b>${p.name}</b> 완성 — 장착하면 세트 효과!`); G.save();
  return it;
}
/** 세트 완성 감지 → 연출 이벤트 + 첫 완성 보상 */
const lastFull = new Set();
export function checkSets(silent = false) {
  const w = W8();
  for (const st of SETS) {
    const full = wornPieces(st.id).every(Boolean);
    if (full && !lastFull.has(st.id)) {
      lastFull.add(st.id);
      if (!silent) G.emitEv('setComplete', { set: st, first: !w.setDone[st.id] });
      if (!w.setDone[st.id]) {
        w.setDone[st.id] = Date.now(); const R = st.reward || {};
        if (R.title) { w.titles[R.title] = 1; if (!w.title) w.title = R.title; }
        if (R.outfit) grant('outfit', R.outfit, `${st.name} 세트 완성`);
        if (R.hat) grant('hat', R.hat, `${st.name} 세트 완성`);
        if (R.dye) grant('dye', R.dye, `${st.name} 세트 완성`);
        if (R.blueprint) { S.goldHam = (S.goldHam || 0) + 3; G.emitEv('toast', '🔨✨ 전설 설계 보상 — 황금 망치 3회'); }
        G.chron(`⚜️ 「${st.name}」 세트를 처음으로 갖춰 입었다. 칭호 「${R.title}」.`); G.save();
      }
    } else if (!full) lastFull.delete(st.id);
  }
}
G.on('equipChanged', () => checkSets());
queueMicrotask(() => { try { if (S.wardrobe) checkSets(true); } catch {} });

/* 디버그 (Playwright): window.__equip */
if (typeof window !== 'undefined') window.__equipState = { craftSetPiece, wearAcc, setTitle, checkSets, grant, rollBossDrops, tailor, buyShop, wearOutfit, wearHat, setDye, equipHammer, equipItem, TAILOR, HAMMERS, OUTFITS, HATS };
