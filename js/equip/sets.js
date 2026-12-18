/* =========================================================
   장비 세트 — 오리지널 세트 7종 · 세트 효과(2/3/4/5) · 첫 완성 보상 · 세트 도감
   부위(slot): w 무기 · off 방패 · head 투구/관 · chest 흉갑 · hands 장갑 · feet 장화 · back 망토 · ring/neck/ear 장신구(제작) · ham 망치 · acc 세트 부적 · outfit 의상
   무기·방어구 조각 = 인벤토리 아이템에 it.set = 세트 id (세트 공방에서 설계도로 제작)
   setBonuses({w,a}?) → { mods, flags, sets:[{id, n, total, tiers}] }   (game.js 에서 G.setBonuses 로 재수출)
   ========================================================= */
import { S, equipOf } from '../game.js';
import { dCost } from '../data.js';

/* 장신구 (세트 전용) */
export const ACCS = [
  { id: 'smith_glove', name: '그을린 무쇠 장갑', icon: '🧤', set: 'smith', desc: '불똥이 튀어도 손끝이 떨리지 않는다.' },
  { id: 'oath_brooch', name: '은빛 맹세 브로치', icon: '🛡️', set: 'guard', desc: '지키겠다고 말한 날 받은 브로치.' },
  { id: 'ember_ring', name: '잉걸불 반지', icon: '💍', set: 'ember', desc: '식지 않는 불씨 한 톨이 박혀 있다.' },
  { id: 'frost_pin', name: '서리꽃 머리핀', icon: '❄️', set: 'frost', desc: '여름에도 차갑다.' },
  { id: 'leaf_charm', name: '숲숨 부적', icon: '🍃', set: 'grove', desc: '바람이 불면 숲 냄새가 난다.' },
  { id: 'storm_chain', name: '뇌명 목걸이', icon: '⚡', set: 'storm', desc: '만지면 손끝이 찌릿하다.' },
  { id: 'master_seal', name: '명장의 인장', icon: '🏵️', set: 'master', desc: '왕국에 단 하나, 쇠를 다스리는 자의 증표.' },
];
export const ACC = Object.fromEntries(ACCS.map(a => [a.id, a]));

/* 세트 정의
   pieces: { slot, bp?, id?, name }  (w/a 는 bp + 세트 테마 금속·보석으로 제작)
   bonus[n]: { txt, mods?, flags? }  — 장착 조각 수 n 이상이면 발동(누적) */
export const SETS = [
  { id: 'smith', name: '풋내기 대장장이', icon: '🔥', col: '#ff9a4a', theme: { metal: 'iron', gem: 'none', g: 2 }, stage: 0,
    pieces: [{ slot: 'w', bp: 'dagger', name: '견습생의 단검' }, { slot: 'hands', bp: 'gloves', name: '불똥막이 가죽 장갑' }, { slot: 'feet', bp: 'boots', name: '징 박은 작업화' }, { slot: 'chest', bp: 'armor', name: '가죽 덧댄 작업 갑옷' }, { slot: 'ham', id: 'iron', name: '무쇠 망치' }, { slot: 'acc', id: 'smith_glove' }, { slot: 'outfit', id: 'apron', name: '대장간 앞치마' }],
    bonus: { 2: { txt: '단조 판정 구간 +8%', mods: { win: 0.08 } }, 3: { txt: '제작 품질 +3%', mods: { q: 0.03 } }, 4: { txt: '손님 지불 +10%', mods: { price: 0.1 } },
      5: { txt: '【불꽃 손끝】 판정 구간 +35% · 품질 +5%', mods: { win: 0.35, q: 0.05 }, flags: { perfect2: true } } },
    cost: { gold: 600, iron: 6, linen: 4 }, reward: { title: '불꽃 손끝', hat: 'headband' } },
  { id: 'guard', name: '은빛 수호기사', icon: '🛡️', col: '#cfe2ff', theme: { metal: 'silver', gem: 'none', g: 3 }, stage: 1,
    pieces: [{ slot: 'w', bp: 'sword', name: '맹세의 은검' }, { slot: 'head', bp: 'helm', name: '맹세의 은투구' }, { slot: 'chest', bp: 'armor', name: '수호의 은흉갑' }, { slot: 'hands', bp: 'gloves', name: '은사슬 건틀릿' }, { slot: 'feet', bp: 'boots', name: '은박 정강이 장화' }, { slot: 'back', bp: 'cloak', name: '맹세의 청색 망토' }, { slot: 'off', bp: 'shield', name: '수호의 은방패' }, { slot: 'ham', id: 'silver', name: '은빛 망치' }, { slot: 'acc', id: 'oath_brooch' }, { slot: 'outfit', id: 'knight', name: '기사단 제복' }],
    bonus: { 2: { txt: '방어 +15%', mods: { def: 0.15 } }, 3: { txt: '막기 확률 +10%', mods: { blockC: 0.1 } }, 4: { txt: '체력 +20%', mods: { hp: 0.2 } },
      5: { txt: '【은빛 맹세】 3번째 공격마다 방패 강타(기절) · 받은 피해 20% 반사', mods: { def: 0.1 }, flags: { stun3: true, reflect: 0.2 } } },
    cost: { gold: 2500, silver: 8, wool: 4 }, reward: { title: '은빛 수호자', outfit: 'royal' } },
  { id: 'ember', name: '홍염의 맹세', icon: '❤️‍🔥', col: '#ff4a3a', theme: { metal: 'steel', gem: 'ruby', g: 3 }, stage: 1, elem: 'fire',
    pieces: [{ slot: 'w', bp: 'great', name: '잉걸불 대검' }, { slot: 'chest', bp: 'armor', name: '잉걸 비늘 흉갑' }, { slot: 'hands', bp: 'gloves', name: '불씨 건틀릿' }, { slot: 'ring', bp: 'ring', name: '홍염석 반지' }, { slot: 'head', bp: 'helm', name: '불꽃 깃 투구' }, { slot: 'acc', id: 'ember_ring' }, { slot: 'outfit', id: 'festival', name: '축제 옷' }],
    bonus: { 2: { txt: '주문 위력 +15%', mods: { spell: 0.15 } }, 3: { txt: '3번째 공격마다 화염 폭발', flags: { burst3: 'fire' } }, 4: { txt: '【홍염】 주문이 두 번 연쇄 · 공격 +10%', mods: { atk: 0.1 }, flags: { chain2: true } } },
    cost: { gold: 1800, steel: 6, ruby: 2 }, reward: { title: '불씨를 품은 자', hat: 'wreath' } },
  { id: 'frost', name: '서리꽃 왈츠', icon: '❄️', col: '#8fd8ff', theme: { metal: 'steel', gem: 'sapphire', g: 3 }, stage: 1, elem: 'frost',
    pieces: [{ slot: 'w', bp: 'rapier', name: '서리꽃 레이피어' }, { slot: 'back', bp: 'cloak', name: '서리꽃 망토' }, { slot: 'feet', bp: 'boots', name: '얼음 결정 장화' }, { slot: 'ear', bp: 'earring', name: '눈송이 귀걸이' }, { slot: 'head', bp: 'crown', name: '얼음꽃 관' }, { slot: 'acc', id: 'frost_pin' }, { slot: 'outfit', id: 'winter', name: '겨울 코트' }],
    bonus: { 2: { txt: '주문 위력 +15%', mods: { spell: 0.15 } }, 3: { txt: '3번째 공격마다 냉기 폭발', flags: { burst3: 'frost' } }, 4: { txt: '【서리꽃】 주문 두 번 연쇄 · 공격 속도 +12%', mods: { aspd: 0.12 }, flags: { chain2: true } } },
    cost: { gold: 1800, steel: 6, sapphire: 2 }, reward: { title: '서리의 춤꾼', dye: 'sky' } },
  { id: 'grove', name: '숲숨 사냥꾼', icon: '🍃', col: '#6fdc8c', theme: { metal: 'steel', gem: 'emerald', g: 3 }, stage: 1, elem: 'poison',
    pieces: [{ slot: 'w', bp: 'spear', name: '숲숨 창' }, { slot: 'hands', bp: 'gloves', name: '덩굴 감은 장갑' }, { slot: 'feet', bp: 'boots', name: '이끼 밟는 장화' }, { slot: 'back', bp: 'cloak', name: '잎사귀 망토' }, { slot: 'chest', bp: 'armor', name: '덩굴 가죽 갑옷' }, { slot: 'acc', id: 'leaf_charm' }, { slot: 'outfit', id: 'ranger', name: '숲지기 옷' }],
    bonus: { 2: { txt: '치명타 +8%', mods: { crit: 0.08 } }, 3: { txt: '3번째 공격마다 독 폭발', flags: { burst3: 'poison' } }, 4: { txt: '【숲숨】 주문 두 번 연쇄 · 체력 +15%', mods: { hp: 0.15 }, flags: { chain2: true } } },
    cost: { gold: 1800, steel: 6, emerald: 2 }, reward: { title: '숲의 숨결', hat: 'flower' } },
  { id: 'storm', name: '뇌명의 장막', icon: '⚡', col: '#c38bff', theme: { metal: 'star', gem: 'amethyst', g: 4 }, stage: 2, elem: 'shock',
    pieces: [{ slot: 'w', bp: 'axe', name: '뇌명 도끼' }, { slot: 'chest', bp: 'armor', name: '뇌운 흉갑' }, { slot: 'back', bp: 'cloak', name: '폭풍 장막' }, { slot: 'neck', bp: 'neck', name: '번개 사슬 목걸이' }, { slot: 'head', bp: 'helm', name: '번개 뿔 투구' }, { slot: 'acc', id: 'storm_chain' }, { slot: 'outfit', id: 'witch', name: '마녀 옷' }],
    bonus: { 2: { txt: '주문 위력 +20%', mods: { spell: 0.2 } }, 3: { txt: '3번째 공격마다 번개 폭발', flags: { burst3: 'shock' } }, 4: { txt: '【뇌명】 주문 두 번 연쇄 · 치명 피해 +30%', mods: { critDmg: 0.3 }, flags: { chain2: true } } },
    cost: { gold: 5000, star: 6, amethyst: 3 }, reward: { title: '폭풍을 부르는 자', hat: 'witch' } },
  { id: 'master', name: '별을 벼린 명장', icon: '🌟', col: '#ffcc55', theme: { metal: 'star', gem: 'dragon', g: 5 }, stage: 3, legend: true,
    pieces: [{ slot: 'w', bp: 'sword', name: '명장의 별검' }, { slot: 'chest', bp: 'armor', name: '별무늬 명장 흉갑' }, { slot: 'hands', bp: 'gloves', name: '별을 쥔 장갑' }, { slot: 'feet', bp: 'boots', name: '명장의 장화' }, { slot: 'back', bp: 'cloak', name: '별빛 망토' }, { slot: 'ring', bp: 'ring', name: '별의 인장 반지' }, { slot: 'neck', bp: 'neck', name: '별 목걸이' }, { slot: 'ear', bp: 'earring', name: '별조각 귀걸이' }, { slot: 'head', bp: 'crown', name: '명장의 관' }, { slot: 'ham', id: 'sun', name: '햇살 망치' }, { slot: 'acc', id: 'master_seal' }, { slot: 'outfit', id: 'master', name: '명장의 작업복' }],
    bonus: { 2: { txt: '전설 등급 확률 +2%', mods: { luck: 0.04 } }, 3: { txt: '제작 품질 +6%', mods: { q: 0.06 } }, 4: { txt: '공격·방어·체력 +15%', mods: { atk: 0.15, def: 0.15, hp: 0.15 } },
      5: { txt: '【명장의 경지】 전설 확률 대폭↑ · 판정 구간 +50% · 손님 +30% · 주문 연쇄 · 3타 폭발', mods: { luck: 0.12, win: 0.5, price: 0.3 }, flags: { chain2: true, burst3: 'holy', perfect2: true } } },
    cost: { gold: 20000, star: 12, abyss: 4, dragon: 1 }, reward: { title: '왕국의 명장', outfit: 'abyss', blueprint: true } },
];
export const SET = Object.fromEntries(SETS.map(s => [s.id, s]));

/* 설계도 얻는 곳 (state.js 가 퀘스트·드롭·상점에 연결) */
export const SET_BP_QUEST = { ch1: 'smith', q_dora: 'guard', ch3: 'master', s_hilda: 'guard' };
export const SET_BP_DROPS = { forest: [{ id: 'grove', p: 0.25 }], mine: [{ id: 'smith', p: 0.3 }], swamp: [{ id: 'storm', p: 0.2 }], frost: [{ id: 'frost', p: 0.25 }], abyss: [{ id: 'master', p: 0.08 }, { id: 'ember', p: 0.25 }], sewer: [{ id: 'smith', p: 0.2 }] };
export const SET_BP_SHOP = [{ id: 'smith', price: 1500, stage: 0 }, { id: 'ember', price: 6000, stage: 1 }, { id: 'frost', price: 6000, stage: 1 }, { id: 'grove', price: 6000, stage: 1 }];
// 경제 디플레이션 (js/data.js): 세트 제작비·설계도 값을 그 세트 단계 물가로 환산
for (const s of SETS) if (s.cost?.gold) s.cost.gold = dCost(s.cost.gold, s.stage || 0);
for (const x of SET_BP_SHOP) x.price = dCost(x.price, x.stage);

/* ---------- 계산 ---------- */
const inv = id => id == null ? null : (S.inv || []).find(x => x.id === id) || (S.show || []).find(x => x.id === id);
/** 세트별 장착 조각 */
export function wornPieces(setId, eq) {
  const st = SET[setId], W = S.wardrobe || {}, w = eq ? eq.w : inv(S.equip?.w);
  return st.pieces.map(p => {
    if (p.slot === 'w') return !!(w && w.set === setId);
    if (p.bp) { const it = inv(S.equip?.[p.slot]); return !!(it && it.set === setId && it.bp === p.bp); }   // 방어구·장신구 칸 (off·head·chest·hands·feet·back·ring·neck·ear)
    if (p.slot === 'ham') return W.ham === p.id;
    if (p.slot === 'acc') return W.acc === p.id;
    if (p.slot === 'outfit') return W.outfit === p.id;
    return false;
  });
}
/** 보유 조각 (도감·툴팁용) */
export function ownedPieces(setId) {
  const st = SET[setId], W = S.wardrobe || {}, all = [...(S.inv || []), ...(S.show || [])];
  return st.pieces.map(p => p.bp ? all.some(x => x.set === setId && x.bp === p.bp) : p.slot === 'ham' ? !!W.hams?.[p.id] : p.slot === 'acc' ? !!W.accs?.[p.id] : !!W.own?.[p.id]);
}
const ZERO = () => ({ win: 0, q: 0, luck: 0, price: 0, atk: 0, def: 0, hp: 0, crit: 0, critDmg: 0, spell: 0, blockC: 0, aspd: 0 });
/** 세트 효과 합계. eq = {w, a} 가상 장비(던전 비교용) — 없으면 현재 장비 */
export function setBonuses(eq) {
  const mods = ZERO(), flags = {}, sets = [];
  if (!S?.wardrobe) return { mods, flags, sets };
  for (const st of SETS) {
    const n = wornPieces(st.id, eq).filter(Boolean).length; if (!n) continue;
    const tiers = Object.keys(st.bonus).map(Number).filter(k => n >= k);
    for (const k of tiers) { const b = st.bonus[k]; for (const [m, v] of Object.entries(b.mods || {})) mods[m] += v; Object.assign(flags, b.flags || {}); }
    sets.push({ id: st.id, n, total: st.pieces.length, tiers, full: n >= st.pieces.length, col: st.col });
  }
  return { mods, flags, sets };
}
/** 꽉 찬 세트 (오라·완성 연출용) */
export const fullSet = () => setBonuses().sets.find(s => s.full) || null;

/** 던전 로드아웃에 세트 효과 적용 (js/dungeon/loadout.js 훅) */
export function applySetBonus(L) {
  const { mods: m, flags, sets } = setBonuses({ w: L.w, a: L.a });
  try { L.atk += equipOf().xatk || 0; } catch {}   // 장갑·장신구 공격력 (방어는 equipOf().a 보기에 합산됨)
  L.atk *= 1 + m.atk; L.def = Math.round(L.def * (1 + m.def)); L.hp = Math.round(L.hp * (1 + m.hp));
  L.crit = Math.min(0.8, L.crit + m.crit); L.critDmg += m.critDmg; L.blockC = Math.min(0.5, L.blockC + m.blockC);
  if (L.basic) L.basic.rate *= 1 + m.aspd;
  if (L.spell) { L.spell.pow *= 1 + m.spell; if (flags.chain2) L.spell.chain = 2; }
  L.setFlags = flags; L.sets = sets;
  if (flags.burst3) L.burst3 = { every: 3, elem: flags.burst3, pow: L.atk * 0.8 };
  if (flags.stun3) L.stunEvery = 3;
  if (flags.reflect) L.reflect = flags.reflect;
  return L;
}
