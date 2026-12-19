/* 게임 규칙·경제 (화면과 분리된 순수 로직) */
import { GRADES, METALS, GEMS, BLUEPRINTS, STAGES, ROLES, GIVEN, BIDDERS, BRANCH_TOWNS, PREFIX, EPITHET, OPTS, FLAVOR, NEWS, AWAKEN, FEEL, UPGRADES, BIZUP, KINDS, BP, MT, GM, QUESTS, FOES, PLACES, GEM_FX, REGULARS, TRAITS, REG_CHANCE, LEGEND, HUNTS, LOOT, VEINS, UNIQUES, UQ, BOSS_UNIQ, BOUNTY_T, dCost, dStage, priceIdx, ECON_OLD, niceGold, TEMPER, ORDER_TALK } from './data.js';
import { freshWardrobe, migrateWardrobe, hammerOf } from './equip/data.js';
import { EQ_SLOTS, SLOT_OF, slotOfBp } from './data.js';
import { setBonuses } from './equip/sets.js';
export { setBonuses };   // 장비 세트 효과 (js/equip/sets.js)

export const SAVE_KEY = 'hammer-hearth-v2';
export const now = () => Date.now();
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
let SPEED = 1, HOLD = false;
export function setSpeed(s) { SPEED = s; }
export const getSpeed = () => SPEED;
/** 단조·흥정 중에는 손님이 참고 기다려 줌 */
export function setHold(v) { HOLD = v; }

/* ---------- 이벤트 버스 ---------- */
const listeners = {};
export function on(t, f) { (listeners[t] ||= []).push(f); }
export function emitEv(t, d) { (listeners[t] || []).forEach(f => f(d)); }

/* ---------- 상태 ---------- */
export function fresh() {
  return {
    v: 2, econ: 4, gold: 20, rep: 0, lv: 1, xp: 0, stage: 0,
    mats: Object.fromEntries(METALS.map(m => [m.id, m.id === 'scrap' ? 8 : 0])),
    gems: Object.fromEntries(GEMS.map(g => [g.id, 0])),
    bps: { horseshoe: true, dagger: true },
    up: Object.fromEntries([...UPGRADES, ...BIZUP].map(u => [u.k, 0])),
    inv: [], show: [], rack: [], codex: {},
    sel: { bp: 'horseshoe', metal: 'scrap', gem: 'none' },
    work: { bp: 'dagger', metal: 'scrap', gem: 'none', on: true, dest: 'inv' }, workT: 0,
    customers: [], nextCustAt: 0,
    demand: { tool: 1, weapon: 1, armor: 1, acc: 1 }, news: null, nextNewsAt: 0, trendT: 0,
    matMod: Object.fromEntries(METALS.map(m => [m.id, 1])),
    auction: null, branches: [], scav: null,
    chron: [], firsts: {}, uid: 1, ended: false, tut: 0,
    reviews: [], pendingRev: [], revStat: { n: 0, sum: 0 }, quests: { done: {} }, nextQuestAt: 0, orders: [], ordNext: 0, ordStat: { n: 0, late: 0, stars: 0 }, engrX: [],
    mastery: {}, regs: {}, ledger: [], loot: {}, equip: Object.fromEntries(EQ_SLOTS.map(k => [k, null])), huntCD: 0, hunts: {}, mines: {}, tix: 1, goldHam: 0, guard: 1, enhFail: 0, uniq: {}, bounty: null, special: false, mq: { ch: 0, step: 0, prog: 0, started: false }, sq: { act: {}, done: {}, track: null }, roul: { free: 0, n: 0, pity: 0 }, fold: { best: 0, runs: 0 }, shop: null, lot: null, lotNext: 0, wardrobe: freshWardrobe(),
    stats: { crafted: 0, sold: 0, earned: 0, best: null, firstSale: null, perfect: 0, start: now() },
    last: now(),
  };
}
export let S = fresh();
export function load() {
  const f = fresh();
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (d && d.v === 2) S = { ...f, ...d, mats: { ...f.mats, ...d.mats }, gems: { ...f.gems, ...d.gems }, up: { ...f.up, ...d.up }, stats: { ...f.stats, ...d.stats }, quests: { ...f.quests, ...d.quests }, mastery: { ...d.mastery }, regs: { ...d.regs }, ledger: d.ledger || [], loot: { ...d.loot }, equip: { ...f.equip, ...d.equip }, hunts: { ...d.hunts }, mines: { ...d.mines }, roul: { ...f.roul, ...d.roul }, uniq: { ...d.uniq }, fold: { ...f.fold, ...d.fold }, mq: { ...f.mq, ...d.mq }, sq: { ...f.sq, ...d.sq }, revStat: { ...f.revStat, ...d.revStat }, demand: { ...f.demand, ...d.demand }, matMod: { ...f.matMod, ...d.matMod }, econ: d.econ || 0 };
    else S = f;
  } catch (e) { S = f; }
  if ((S.econ || 0) < 2) migrateEcon(S);
  if (S.econ < 3) migrateEcon3(S);
  if (S.econ < 4) migrateRack(S);
  S.wardrobe = migrateWardrobe(S.wardrobe); // 옷장·망치 (js/equip)
  migrateEquip(S);
  if (!Array.isArray(S.orders)) S.orders = [];   // 단골 주문서(P3) — 옛 세이브엔 없음
  if (!Array.isArray(S.engrX)) S.engrX = [];
  S.ordStat = { n: 0, late: 0, stars: 0, ...S.ordStat };
  S.customers = []; S.nextCustAt = now() + 4000; // 손님은 접속 때 새로 옴
  return S;
}
/* 옛 세이브(억 단위 경제) → 디플레이션 경제 한 번 환산 (data.js '경제 디플레이션' 참고)
   · 물건 값(base)은 금속 단가가 줄어든 비율만큼 → 새로 만든 물건과 같은 기준
   · 가진 골드·기록 금액은 지금 단계의 물가 지수로 나눔(같은 단계 안의 구매력 유지)
   · 다음 승급액의 3배를 넘게 쌓아 둔 골드는 부드럽게 눌러, 환산 직후 모든 걸 한 번에 사 버리지 않게 */
function migrateEcon(S) {
  const dm = m => (ECON_OLD.metal[m] || 1) / (MT[m]?.price || 1);
  const idx = priceIdx(S.stage || 0);
  const seen = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
    if (typeof o.base === 'number' && o.bp && o.metal) o.base = o.base / dm(o.metal);
    for (const k in o) walk(o[k]);
  })(S);
  if (S.lot) { if (S.lot.top === 'me' && S.lot.mine) S.gold += S.lot.mine; S.lot = null; }   // 진행 중이던 재료 경매는 건 돈 돌려주고 닫기
  let g = (S.gold || 0) / idx;
  const nx = STAGES[S.stage]?.next?.gold || STAGES[3].next.gold * 3, cap = nx * 3;
  if (g > cap) g = cap * (1 + Math.log(g / cap));
  S.gold = Math.round(g);
  if (S.stats) {
    S.stats.earned = Math.round((S.stats.earned || 0) / idx);
    if (S.stats.best) S.stats.best.price = Math.max(1, Math.round(S.stats.best.price / idx));
  }
  for (const e of S.ledger || []) if (e.price) e.price = Math.max(1, Math.round(e.price / (e.it?.metal ? dm(e.it.metal) : idx)));
  if (S.auction) { const d = S.auction.it?.metal ? dm(S.auction.it.metal) : idx; S.auction.price = Math.round(S.auction.price / d); for (const b of S.auction.bids || []) b.price = Math.round(b.price / d); }
  if (S.bounty?.list) for (const b of S.bounty.list) b.gold = niceGold(b.gold / idx);
  if (S.shop?.deals) S.shop.until = 0;   // 오늘의 시장은 새 시세로 다시 열림
  S.econ = 2;
}
/* 2차 환산 (2026-12-18 비평: 1차 환산 뒤에도 3단계 세이브에 1,319만 골드·연대기 「1469만골드」 같은 옛 숫자가 남음)
   · 골드: 1차의 로그 누르기가 너무 너그러웠음 → 다음 승급액의 3배에서 딱 자르고, 넘친 몫은 「옛 금고」 기념으로 남김(S.vault, 연대기 맨 위에 표시)
   · 연대기 문장 속 금액: 1차 환산이 건드리지 않아 옛 단위 그대로 → 문장에 나온 금속의 단가 축소 비율로 나눔(물건 값·최고 판매 기록과 같은 기준).
     금속이 안 나오는 문장(흥정·재료 경매 등)은 그대로 둠. 「(군마 N마리 값)」 같은 체감 문구도 새 금액으로 다시 씀
   · 최고 판매·번 돈 기록은 1차 환산에서 이미 물건 값과 같은 기준(금속 단가 비율 ≈ 단계 지수)이라 그대로 둠
   · 디플레이션 이후에 새로 시작한 세이브(econ 2로 시작)는 숫자가 이미 새 단위라 골드 자르기만 해당 */
const DEFLATE_AT = Date.parse('2026-12-18T12:28:48Z');
/* econ 4 (2026-12-19): 도제는 반제품을 선반에 올리고 마무리는 리네 몫. 기존 창고·진열품은 그대로 둔다 */
function migrateRack(S) {
  S.rack = Array.isArray(S.rack) ? S.rack : [];
  S.up.rack = S.up.rack || 0;
  S.econ = 4;
}
function migrateEcon3(S) {
  const nx = STAGES[S.stage]?.next?.gold || STAGES[3].next.gold * 3, cap = nx * 3;
  if ((S.gold || 0) > cap) {
    const extra = Math.round(S.gold - cap);
    S.vault = { gold: extra + (S.vault?.gold || 0), t: now() };
    S.gold = cap;
    (S.chron ||= []).push({ t: now(), html: `🗝️ 옛 장부를 새 돈으로 정리했다. 넘치던 ${fmt(extra)}골드는 「옛 금고」에 봉인해 기념으로 남겼다.` });
  }
  if ((S.stats?.start || 0) < DEFLATE_AT) {
    const names = METALS.map(m => m.id).sort((a, b) => MT[b].name.length - MT[a].name.length);
    const dm = m => (ECON_OLD.metal[m] || 1) / (MT[m]?.price || 1);
    const UNIT = { 만: 1e4, 억: 1e8, 조: 1e12, 경: 1e16 };
    for (const c of S.chron || []) {
      if (!/골드/.test(c.html) || c.html.startsWith('🗝️')) continue;
      const plain = c.html.replace(/<[^>]*>/g, '');
      const m = names.find(id => plain.includes(MT[id].name));
      if (!m || dm(m) <= 1) continue;
      let last = 0;
      c.html = c.html.replace(/(\d[\d,]*(?:\.\d+)?)(만|억|조|경)?골드/g, (_, n, u) => { last = Math.max(1, Math.round(parseFloat(n.replace(/,/g, '')) * (UNIT[u] || 1) / dm(m))); return fmt(last) + '골드'; });
      if (last) c.html = c.html.replace(/\(([^()]*) 값\)/, `(${feel(last)})`);
    }
  }
  S.econ = 3;
}
let saveLock = false;   // 저장 불러오기 직후: 새로고침 전에 현재 판이 덮어쓰지 않게
/** 설정 창 '저장 불러오기' — 내용 검사 후 저장칸에 넣는다(성공하면 호출 쪽이 새로고침) */
export function importSave(txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return false; }
  if (!o || typeof o !== 'object' || typeof o.gold !== 'number' || typeof o.stage !== 'number' || !Array.isArray(o.inv)) return false;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) { return false; }
  saveLock = true; return true;
}
export function save() { if (saveLock) return; S.last = now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
export function resetGame() { localStorage.removeItem(SAVE_KEY); S = fresh(); S.nextCustAt = now() + 4000; }

/* ---------- 계산 ---------- */
export function fmt(n) {
  n = Math.floor(n || 0);
  if (n < 100000) return n.toLocaleString('ko-KR');   // 디플레이션 후엔 대부분 여기서 끝남(쉼표 숫자가 '만'보다 손으로 센 값 같음)
  for (const [v, s] of [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']]) {
    if (n >= v) { const x = n / v; return (x >= 100 ? String(Math.floor(x)) : (x >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/\.?0+$/, '')) + s; }
  }
}
export const fmtR = n => n < 10 ? n.toFixed(1) : fmt(n);
export function feel(g) {
  for (const f of FEEL) if (g >= f.v) { const k = g / f.v; return `${f.n} ${k >= 100 ? fmt(k) : k.toFixed(k < 10 ? 1 : 0).replace(/\.0$/, '')}${f.u} 값`; }
  return '빵 한 조각 값';
}
export function josa(w, a, b) {
  for (let i = w.length - 1; i >= 0; i--) { const c = w.charCodeAt(i); if (c >= 0xac00 && c <= 0xd7a3) return w + ((c - 0xac00) % 28 ? a : b); }
  return w + a;
}
/** 받침 보고 조사 붙이기: jo('검','을') → '검을', jo('도끼','을') → '도끼를'. t = 을·이·은·과·으로·이에요
    (으)로는 ㄹ 받침도 '로'. 태그·숫자가 섞여도 마지막 한글 글자로 판단 */
const JO = { 을: ['을', '를'], 이: ['이', '가'], 은: ['은', '는'], 과: ['과', '와'], 으로: ['으로', '로'], 이에요: ['이에요', '예요'] };
export function jo(w, t) {
  const [a, b] = JO[t] || [t, t]; w = String(w);
  const p = w.replace(/<[^>]*>/g, '');
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p.charCodeAt(i), d = p[i];
    if (c >= 0xac00 && c <= 0xd7a3) { const f = (c - 0xac00) % 28; return w + (f && !(t === '으로' && f === 8) ? a : b); }
    if (/[0-9]/.test(d)) return w + ('013678'.includes(d) && !(t === '으로' && '178'.includes(d)) ? a : b);   // 영·일·삼·육·칠·팔 → 받침
    if (/[a-zA-Z]/.test(d)) break;
  }
  return w + a;
}
export const invCap = () => 12 + 4 * S.up.storage;
export const showCap = () => S.stage === 0 ? 0 : Math.min(8, 2 + S.up.showcase);
export const metalOpen = m => MT[m].stage <= S.stage;
export const gemOpen = g => GM[g].stage <= S.stage;
export const bpOpen = b => BP[b].stage <= S.stage;
export const matPrice = id => Math.max(1, Math.round(MT[id].price * S.matMod[id]));
export const xpNeed = lv => Math.floor(10 * Math.pow(1.3, lv - 1));

export function craftCost(sel) {
  const bp = BP[sel.bp];
  const lackMetal = Math.max(0, bp.qty - Math.floor(S.mats[sel.metal]));
  const lackGem = sel.gem !== 'none' && S.gems[sel.gem] < 1 ? 1 : 0;
  return { gold: lackMetal * matPrice(sel.metal) + lackGem * GM[sel.gem].price, lackMetal, lackGem };
}
export function canCraft(sel) {
  if (!S.bps[sel.bp] || !bpOpen(sel.bp) || !metalUse(sel.metal) || !gemUse(sel.gem)) return false;
  if (sel.uniq && !(S.uniq[sel.uniq] > 0)) return false;
  const c = craftCost(sel);
  if ((!metalOpen(sel.metal) && c.lackMetal) || (!gemOpen(sel.gem) && c.lackGem)) return false;   // 행상 물건은 산 만큼만
  return c.gold <= S.gold;
}
function payCraft(sel) {
  const c = craftCost(sel); if (c.gold > S.gold) return false;
  S.gold -= c.gold;
  S.mats[sel.metal] = Math.max(0, S.mats[sel.metal] + c.lackMetal - BP[sel.bp].qty);
  if (sel.gem !== 'none') S.gems[sel.gem] = Math.max(0, S.gems[sel.gem] + c.lackGem - 1);
  if (sel.uniq) { S.uniq[sel.uniq]--; if (S.uniq[sel.uniq] <= 0) { delete S.uniq[sel.uniq]; S.sel.uniq = null; } }
  return true;
}
// 품삯 바닥값(2026-12-18): 고철(단가 1)로 만든 작은 물건이 3~4골드라 첫 판매가 허무했다 →
// 손으로 만든 물건은 재료값이 아무리 싸도 최소 품삯(HAND_FLOOR 단위)만큼은 받는다. 철·강철 큰 물건은 원래 값이 더 커서 영향 없음.
const HAND_FLOOR = 13;
export function baseValue(sel, g = 0, q = 0.5) {
  const bp = BP[sel.bp], m = MT[sel.metal], gm = GM[sel.gem];
  return Math.max(bp.qty * m.price, HAND_FLOOR) * bp.mult * gm.mult * GRADES[g].mult * (0.75 + 0.5 * q);
}
export function gradeProbs(q, gem = 'none', manual = true) {
  const b = 0.025 * (S.lv - 1) + 0.05 * S.up.anvil + (manual ? 1.3 * q * q : 0.1) + GM[gem].b + (manual ? hammerOf(S).luck + setBonuses().mods.luck : 0);
  const w = GRADES.map((G, i) => G.w * Math.pow(1 + b, i));
  const s = w.reduce((a, x) => a + x, 0);
  return w.map(x => x / s);
}
function rollGrade(q, gem, manual) {
  const p = gradeProbs(q, gem, manual); let r = Math.random(), g = 0;
  for (; g < p.length - 1; g++) { if (r < p[g]) break; r -= p[g]; }
  if (manual && S.lv >= 16 && g < 5 && Math.random() < 0.05) { g++; emitEv('toast', '🔊 쇠의 목소리! 등급이 한 단계 올랐습니다'); }
  return g;
}

/* 도감 보너스 */
export function codexStats() {
  const found = Object.keys(S.codex).length;
  const rows = {}, cols = {};
  for (const b of BLUEPRINTS) rows[b.id] = METALS.every(m => S.codex[b.id + '_' + m.id] != null);
  for (const m of METALS) cols[m.id] = BLUEPRINTS.every(b => S.codex[b.id + '_' + m.id] != null);
  return { found, total: BLUEPRINTS.length * METALS.length, rows, cols };
}
export function valueMult(it) {
  const c = codexStats();
  return (1 + Math.min(0.3, (it.hk || 0) * 0.01)) * (1 + 0.01 * c.found + (c.rows[it.bp] ? 0.15 : 0) + (c.cols[it.metal] ? 0.15 : 0)) * Math.pow(1.12, S.up.route);
}
export const itemValue = it => Math.round(it.base * valueMult(it) * enhMult(it.en || 0));
export const marketValue = it => Math.round(itemValue(it) * S.demand[BP[it.bp].kind]);

/* ---------- 나만의 무기: 모양 · 이름 · 각인 ----------
   모양(form)은 종류별 3가지. 값(base)은 건드리지 않고 능력치 ±8% 안팎 + 작은 옵션 하나 + 그 모양을 좋아하는 손님(c.likes)이 +8% 더 쳐 줌.
   옛 세이브: sel.form·it.form 없음 → 기본형(std)으로 취급. sc = 3D 모델 비율 [가로, 세로(길이), 두께] */
export const FORMS = {
  weapon: [
    { id: 'light', name: '날렵형', adj: '날렵한', ico: '🪶', line: '가볍고 빠름', mul: 0.94, opt: '공격 속도', sc: [0.74, 1.1, 0.8] },
    { id: 'std', name: '균형형', adj: '', ico: '⚖️', line: '무난하고 손에 착', mul: 1, sc: [1, 1, 1] },
    { id: 'heavy', name: '묵직형', adj: '묵직한', ico: '🪨', line: '느려도 한 방이 셈', mul: 1.08, opt: '기절 확률', sc: [1.38, 0.9, 1.3] },
  ],
  armor: [
    { id: 'light', name: '가벼운 짜임', adj: '가벼운', ico: '🪶', line: '움직이기 편함', mul: 0.94, opt: '이동 속도', sc: [0.9, 0.97, 0.82] },
    { id: 'std', name: '표준 짜임', adj: '', ico: '⚖️', line: '무난한 기본형', mul: 1, sc: [1, 1, 1] },
    { id: 'heavy', name: '두툼한 판', adj: '두툼한', ico: '🪨', line: '무겁지만 든든함', mul: 1.08, opt: '막기 확률', sc: [1.12, 1.03, 1.3] },
  ],
  tool: [
    { id: 'light', name: '얇은 편자', adj: '가벼운', ico: '🪶', line: '말이 가볍게 달림', mul: 1, opt: '이동 속도', sc: [0.92, 1.04, 0.72] },
    { id: 'std', name: '보통 편자', adj: '', ico: '⚖️', line: '어디에나 맞음', mul: 1, sc: [1, 1, 1] },
    { id: 'heavy', name: '두꺼운 편자', adj: '튼튼한', ico: '🪨', line: '오래오래 버팀', mul: 1, opt: '내구도', sc: [1.12, 0.96, 1.45] },
  ],
  acc: [
    { id: 'light', name: '섬세한 세공', adj: '섬세한', ico: '🪡', line: '은은하고 단정함', mul: 0.94, opt: '행운', sc: [0.88, 0.94, 0.85] },
    { id: 'std', name: '기본 세공', adj: '', ico: '⚖️', line: '누구에게나 어울림', mul: 1, sc: [1, 1, 1] },
    { id: 'heavy', name: '화려한 장식', adj: '화려한', ico: '👑', line: '눈에 확 띔', mul: 1.08, opt: '신비', sc: [1.15, 1.08, 1.15] },
  ],
};
export const formsOf = bp => FORMS[BP[bp]?.kind] || FORMS.weapon;
export const formOf = d => { const l = formsOf(d.bp); return l.find(f => f.id === d.form) || l[1]; };
/** 3D 비율 (기본형이면 null) */
export const formScale = d => { if (!d || !d.form || d.form === 'std') return null; const f = formOf(d); return f.id === 'std' ? null : f.sc; };
export const ENGRAVE = ['☾', '✶', '❀', '♧', '♡', '✧'];
/** 공개 화면 이름 추천 3개 */
export function suggestNames(it) {
  const bp = BP[it.bp], m = MT[it.metal], f = formOf(it), gm = it.gem && it.gem !== 'none' ? GM[it.gem] : null;
  const POET = ['바람결', '새벽불', '골목별', '잿불', '여름비', '달그림자', '첫눈', '작은 용기', '모닥불', '은방울', '아침 이슬', '들꽃'];
  const out = new Set();
  out.add(`${f.adj ? f.adj + ' ' : ''}${m.name} ${bp.name}`);
  if (gm) out.add(`${gm.name}빛 ${bp.name}`);
  out.add(`${pick(POET)}의 ${bp.name}`);
  out.add(`리네의 ${S.stats.crafted}번째 ${bp.name}`);
  out.add(pick(POET) + (it.g >= 2 ? ' 「' + pick(EPITHET) + '」' : ''));
  return [...out].filter(n => n !== it.name).slice(0, 3);
}
/** 이름·각인 붙이기 (강화 접두 +N 유지) */
export function nameItem(id, name, engr) {
  const it = S.inv.find(x => x.id === id) || S.show.find(x => x.id === id); if (!it) return null;
  const n = String(name || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
  if (n && n !== it.name.replace(/^\+\d+ /, '')) { it.name = (it.en ? `+${it.en} ` : '') + n; it.named = true; }
  if (engr && engraves().includes(engr)) it.engr = engr; else delete it.engr;
  return it;
}
/** 손님이 좋아하는 모양 (일반 손님 절반 정도만) */
const rollLikes = () => Math.random() < 0.55 ? pick(['light', 'heavy']) : undefined;
export const likesIt = (c, it) => !!(c && c.likes && it && (it.form || 'std') === c.likes);

/** 종류별로 말이 되는 무작위 옵션만 (검에 막기 확률 같은 조합 방지). 옛 세이브의 옵션 문자열은 그대로 둔다 */
const OPT_BY = {
  weapon: ['치명타 확률', '공격 속도', '내구도', '기절 확률', '생명력 흡수', '방어 관통'],
  shield: ['막기 확률', '내구도', '기절 확률', '행운'],
  armor:  ['내구도', '이동 속도', '막기 확률', '행운'],
  tool:   ['내구도', '행운', '이동 속도', '치명타 확률'],
  acc:    ['치명타 확률', '생명력 흡수', '행운', '이동 속도', '공격 속도'],
};
const OPT_BP = { boots: ['이동 속도', '내구도', '행운', '막기 확률'], gloves: ['공격 속도', '치명타 확률', '내구도', '막기 확률'], cloak: ['이동 속도', '내구도', '행운', '생명력 흡수'], helm: ['내구도', '기절 확률', '막기 확률', '행운'] };
const optPool = bp => [...(OPT_BP[bp] || (bp === 'shield' ? OPT_BY.shield : OPT_BY[BP[bp]?.kind]) || OPTS)];

export function makeItem(sel, g, q) {
  const bp = BP[sel.bp], m = MT[sel.metal], gm = GM[sel.gem];
  let name = `${m.name} ${bp.name}`;
  const pre = pick(PREFIX[g]); if (pre) name = pre + ' ' + name;
  if (g >= 3) name += ` 「${pick(EPITHET)}」`;
  const opts = [];
  if (gm.opt) opts.push(`${gm.opt} +${Math.round(rnd(5, 10 + g * 6))}%`);
  const fm0 = formOf(sel), taken = [gm.opt, fm0.id === 'std' ? null : fm0.opt];
  const pool = optPool(sel.bp).filter(o => !taken.includes(o));
  for (let i = 0; i < [0, 1, 1, 2, 3, 4][g] && pool.length; i++) opts.push(`${pool.splice(Math.floor(Math.random() * pool.length), 1)[0]} +${Math.round(rnd(2, 5 + g * 6))}%`);
  let k = (1 + m.tier * 0.9) * Math.pow(GRADES[g].mult, 0.5) * (0.8 + 0.4 * q);
  const u = sel.uniq && UQ[sel.uniq];
  if (u) { name = `${u.pre} ${name} ✦`; opts.unshift(`${u.icon} ${u.opt}`); k *= 1 + (u.mult - 1) * 0.25; }
  const fm = formOf(sel), form = fm.id === 'std' ? undefined : fm.id;
  if (form && fm.opt) opts.push(`${fm.opt} +${Math.round(rnd(3, 6 + g))}%`);
  return {
    id: S.uid++, bp: sel.bp, metal: sel.metal, gem: sel.gem, form, g, q: +q.toFixed(2), name, opts,
    atk: Math.round(bp.atk * k * fm.mul), def: Math.round(bp.def * k * fm.mul),
    base: Math.round(baseValue(sel, g, q) * (u ? u.mult : 1)), flavor: u ? u.desc : pick(FLAVOR[g]), made: now(), ench: null, uniq: u ? u.id : undefined,
  };
}
/** 착용 필요 레벨: 금속 단계 × 4 + 등급 × 2 (고철 일반 = Lv.1, 심연석 신화 = Lv.29) */
export const reqLv = it => !it ? 1 : Math.max(1, (MT[it.metal]?.tier || 0) * 4 + (it.g || 0) * 2 - 1);
export const canWear = it => !it || reqLv(it) <= S.lv;
export function gainXp(x) {
  S.xp += x;
  while (S.xp >= xpNeed(S.lv)) {
    S.xp -= xpNeed(S.lv); S.lv++;
    emitEv('levelup', S.lv);
    const a = AWAKEN.find(a => a.lv === S.lv);
    if (a) { emitEv('banner', `✨ 스킬 각성 — 「${a.name}」`); chron(`숙련 Lv.${S.lv}, 「${a.name}」에 눈을 떴다. ${a.desc}`); }
  }
}
function recordItem(it, manual) {
  S.stats.crafted++;
  const key = it.bp + '_' + it.metal, prev = S.codex[key];
  const isNew = prev == null;
  if (isNew || it.g > prev) S.codex[key] = it.g;
  if (isNew) {
    emitEv('codex', it);
    const c = codexStats();
    if (c.rows[it.bp]) { chron(`도감: ${BP[it.bp].name} 금속 전부 수집! 판매가 +15%`); emitEv('banner', `📖 도감 완성 — ${BP[it.bp].name} 세트 (판매가 +15%)`); }
    if (c.cols[it.metal]) { chron(`도감: ${MT[it.metal].name} 도안 전부 수집! 판매가 +15%`); emitEv('banner', `📖 도감 완성 — ${MT[it.metal].name} 세트 (판매가 +15%)`); }
  }
  if (it.g >= 2 && !S.firsts['g' + it.g]) {
    S.firsts['g' + it.g] = 1;
    chron(`처음으로 <b style="color:${GRADES[it.g].color}">[${GRADES[it.g].name}]</b> 등급을 만들었다 — ${it.name}`);
    emitEv('banner', `📢 우리 대장간 최초! [${GRADES[it.g].name}] ${it.name}`);
  }
  if (it.bp === 'crown' && it.metal === 'abyss' && it.g >= 4 && !S.ended) { S.ended = true; emitEv('ending'); }
  return isNew;
}

/* ---------- 직접 단조 ---------- */
export function startForge(sel) {
  if (!canCraft(sel)) return null;
  const copy = { ...sel };          // 유니크를 다 쓰면 S.sel.uniq가 비워지므로 먼저 복사
  payCraft(sel);
  return { sel: copy };
}
/* ---------- 숙련 (반복 해소) ---------- */
export const MASTER_N = 3;
export const mKey = sel => sel.bp + '_' + sel.metal;
export const mastery = sel => S.mastery[mKey(sel)] || { n: 0, best: 0 };
export const isMastered = sel => mastery(sel).n >= MASTER_N;
export const quickQ = sel => +(mastery(sel).best * 0.9).toFixed(2);
export const canQuick = () => false;   // 직접 단조는 언제나 손으로(사용자 결정 2026-12-19). 숙련 제작은 반제품 마무리에만
/* ---------- 작업대 선반 · 반제품 마무리 (docs/plans/apprentice-finishing.md P1) ---------- */
// 마무리 공정 목록 — 담금질(P1) → 뜨임 색(P2). 날 세우기는 그 뒤
export const FINISH_STEPS = ['quench', 'temper'];
/* 뜨임 색: 담금질 점수를 바탕으로 더하고 빼는 공정(릴렉스 — 크게 망치지 않음)
   알맞은 색에서 떼면 +0.14까지, 살짝 빗나가면 거의 그대로, 날붙이를 청색까지 끌면 조금 깎인다 */
export const temperTarget = bp => TEMPER.tgt[bp] ?? 0.66;
export const temperIsEdge = bp => TEMPER.edge.has(bp);
export const temperName = x => TEMPER.marks.reduce((a, m) => Math.abs(m[0] - x) < Math.abs(a[0] - x) ? m : a)[1];
export const temperWhy = bp => TEMPER.why[temperIsEdge(bp) ? 'edge' : temperTarget(bp) >= TEMPER.blue ? 'blue' : 'tough'];
const TEMPER_W = 0.35, TEMPER_MID = 0.6;
export const rackCap = () => Math.min(12, 6 + 2 * (S.up.rack || 0));
export const blankName = b => `${MT[b.metal].name} ${BP[b.bp].name}`;
// 반제품 도매가: 다 마무리한 물건의 1할 남짓(마무리하면 5~10배) — 선반이 차면 가장 거친 것부터 이 값에 넘긴다
export const blankValue = b => Math.max(1, Math.round(baseValue(b, b.g0, b.rough) * 0.3 * Math.pow(1.12, S.up.route || 0)));
export const finKey = bp => 'fin_' + bp;
export const finMastery = bp => S.mastery[finKey(bp)] || { n: 0, best: 0 };
export const canQuickFinish = b => !!b && finMastery(b.bp).n >= MASTER_N;
export const quickFinishScore = b => +(finMastery(b.bp).best * 0.85).toFixed(2);
export function sellBlank(id, how = 'auto') {
  const b = S.rack.find(x => x.id === id); if (!b) return 0;
  const price = blankValue(b);
  S.rack = S.rack.filter(x => x !== b);
  S.gold += price; S.stats.earned += price;
  if (how !== 'auto') emitEv('money', { price, how: 'wholesale', combo: 0, bonus: 0 });
  return price;
}
/** 반제품 하나를 마무리한다. res = { quench: { score, proc: 'water'|'oil' }, temper?: { score, x, soft } }
 *  물: 빠르고 위험 — 크게 빗나가면 잔금이 갈 수 있지만 품질 끝이 높다. 기름: 순하고 안전 — 끝이 0.8에서 멈춘다
 *  뜨임 색(있을 때만): 담금질 점수에 ±로 얹힌다(숙련 마무리는 뜨임 없이 담금질 점수만) */
export function finishBlank(id, res, quick = false) {
  const b = S.rack.find(x => x.id === id); if (!b) return null;
  const qn = res.quench || { score: 0.5, proc: 'oil' };
  const qs = qn.proc === 'oil' ? Math.min(0.8, qn.score) : qn.score;
  const tp = res.temper;
  const score = tp ? Math.max(0, Math.min(1.08, qs + (tp.score - TEMPER_MID) * TEMPER_W)) : qs;
  const cracked = !quick && qn.proc === 'water' && qn.score < 0.45 && Math.random() < 0.5;
  let q = b.rough * 0.4 + score * 0.6;
  if (cracked) q *= 0.7;
  S.rack = S.rack.filter(x => x !== b);
  if (b.ord) { const o = (S.orders || []).find(x => x.id === b.ord); if (o) o.blank = null; }
  if (!quick && score >= 0.6) {
    const m = S.mastery[finKey(b.bp)] ||= { n: 0, best: 0 };
    m.n++; m.best = Math.max(m.best, score);
    if (m.n === MASTER_N) { chron(`${BP[b.bp].name} 마무리, 이제 손이 먼저 안다. 반제품은 숙련 마무리로 넘길 수 있다.`); emitEv('finMastered', b); }
  }
  let g = rollGrade(Math.min(1.4, q), b.gem, true);
  if (g < b.g0) g = b.g0;   // 도제가 잡아 둔 결은 지킨다
  const it = makeItem(b, g, Math.min(1.25, q));
  if (cracked) { it.opts.push('잔금 — 물에서 실금이 갔다'); it.flaw = 'crack'; }
  if (tp) {   // 뜨임 색은 물건에 한 줄로 남는다(맞힌 색 = 자랑, 날을 청색까지 = 흠)
    const nm = temperName(tp.x);
    if (tp.soft) { it.opts.push('뜨임 지나침 — 날이 조금 무르다'); it.flaw ||= 'soft'; }
    else if (tp.score >= 0.65) it.opts.push(`${nm} 뜨임`);
    it.temper = nm;
  }
  it.isNew = recordItem(it, true);
  gainXp(Math.ceil(Math.sqrt(it.base)) * (1 + q) * (quick ? 0.5 : 0.9));
  it.quick = quick; it.fin = qn.proc;
  S.inv.push(it);
  bountyProg('craft', it.g); qProg('make', 1, it);
  if (!quick && score >= 0.95) S.stats.perfect++;
  emitEv('finished', { it, cracked, score, q, proc: qn.proc, quick });
  return { it, cracked, score, q };
}
export function finishForge(job, q, quick = false, sp = 0) {
  if (!quick && q >= 0.6) {
    const k = mKey(job.sel), m = S.mastery[k] ||= { n: 0, best: 0 };
    m.n++; m.best = Math.max(m.best, q);
    if (m.n === MASTER_N) { chron(`${MT[job.sel.metal].name} ${BP[job.sel.bp].name}, 이제 손이 기억한다. 첫 망치부터 결이 곧다.`); emitEv('mastered', job.sel); }
  }
  let n = S.lv >= 25 && Math.random() < 0.1 ? 2 : 1;
  const items = [];
  for (let i = 0; i < n; i++) {
    let g = rollGrade(Math.min(1.4, q + sp), job.sel.gem, true);
    const uq = job.sel.uniq && UQ[job.sel.uniq];
    if (uq && g < uq.minG) g = uq.minG;
    if (!quick && i === 0 && S.goldHam > 0 && g < 5) { S.goldHam--; g++; emitEv('toast', '🔨✨ 황금 망치! 등급이 한 단계 올랐습니다'); }
    const it = makeItem(job.sel, g, Math.min(1.25, q + sp));
    it.isNew = recordItem(it, true);
    gainXp(Math.ceil(Math.sqrt(it.base)) * (1 + q) * (quick ? 0.6 : 1));
    it.quick = quick;
    S.inv.push(it); items.push(it);
    bountyProg('craft', it.g); qProg('make', 1, it);
    if (uq) chron(`${uq.icon} ${jo(uq.name, '을')} 녹여 넣었다 — 「${it.name}」.`);
  }
  if (q >= 0.95 && !quick) S.stats.perfect++;
  if (n === 2) emitEv('toast', '🌅 새벽 단조! 한 번에 두 점이 나왔습니다');
  return items;
}

/* ---------- 판매 ---------- */
export function removeItem(id) { S.inv = S.inv.filter(x => x.id !== id); S.show = S.show.filter(x => x.id !== id); }
function gotMoney(price, it, how) {
  if (how === 'customer') price = Math.round(price * (1 + setBonuses().mods.price));   // 세트 효과: 손님 지불
  S.gold += price; S.stats.earned += price; S.stats.sold++;
  bountyProg('sell', 1); qProg('sale', price, it);
  if (S.stats.sold % 8 === 0) { S.tix = (S.tix || 0) + 1; emitEv('toast', '🎟️ 판매 8건마다 — 룰렛 티켓 +1'); }
  if (!S.stats.firstSale) { S.stats.firstSale = { name: it.name, price, g: it.g }; chron(`첫 판매. ${josa(it.name, '을', '를')} ${fmt(price)}골드에 팔았다. 오늘은 빵을 먹는다.`); }
  if (!S.stats.best || price > S.stats.best.price) {
    const old = S.stats.best; S.stats.best = { name: it.name, price, g: it.g };
    if (old && price >= 150 && price > old.price * 2) { chron(`최고가 판매 갱신 — ${it.name}, ${fmt(price)}골드 (${feel(price)})`); emitEv('record', { it, price }); }
  }
  // 연속 판매 콤보: 12초 안에 또 팔면 콤보가 쌓이고 보너스 골드 (최대 +30%)
  const t = Date.now(), C = S.combo ||= { n: 0, at: 0 };
  C.n = t - C.at < 12000 ? C.n + 1 : 1; C.at = t;
  const bonus = C.n >= 2 ? Math.round(price * Math.min(0.3, (C.n - 1) * 0.05)) : 0;
  if (bonus) { S.gold += bonus; S.stats.earned += bonus; }
  emitEv('money', { price, how, combo: C.n, bonus });
}
export const comboLeft = () => S.combo ? Math.max(0, 12000 - (Date.now() - S.combo.at)) : 0;
const MONEY_REF = [25, 400, 4000, 40000, 400000].map((x, i) => x / priceIdx(i));
export const moneyTier = p => { const ref = MONEY_REF[S.stage] || MONEY_REF[4]; return p >= ref * 5 ? 2 : p >= ref ? 1 : 0; };
export function wholesale(it) {
  const price = Math.max(1, Math.round(marketValue(it) * 0.6));
  removeItem(it.id); gotMoney(price, it, 'wholesale');
  return price;
}
export const repGain = it => GRADES[it.g].rep * (1 + BP[it.bp].tier * 0.3) * (1 + MT[it.metal].tier * 0.3);

/* ---------- 손님 ---------- */
export function custMatches(c, it) {
  if (c.quest) { const q = QUESTS.find(q => q.id === c.quest); return it.bp === q.bp && MT[it.metal].tier >= q.minMetal && it.g >= q.minGrade; }
  return (c.kind === 'any' || BP[it.bp].kind === c.kind) && it.g >= c.minGrade && MT[it.metal].tier >= c.minMetal;
}
export const regOf = id => S.regs[id] ||= { heart: 0, xp: 0, visits: 0, gifted: false };
export const REG = Object.fromEntries(REGULARS.map(r => [r.id, r]));
export const heartNeed = h => 2 + h;
function spawnRegular(R) {
  const role = ROLES.find(x => x.id === R.role), st = regOf(R.id);
  const maxMetal = Math.max(...METALS.filter(m => metalOpen(m.id)).map(m => m.tier));
  let kind = R.kind;
  if (kind !== 'any' && !BLUEPRINTS.some(b => b.kind === kind && S.bps[b.id])) kind = 'any';
  const t = R.trait;
  let will = rnd(1.05, 1.5);
  if (t === 'generous') will += 0.15; if (t === 'stingy') will = Math.max(1, will - 0.22);
  const c = {
    id: S.uid++, role: R.role, name: R.name, kind, reg: R.id, trait: t,
    minGrade: Math.max(0, role.minGrade - 1), minMetal: Math.min(Math.max(0, role.minMetal - 1), maxMetal),
    budget: rnd(...role.budget) * (1 + S.show.filter(x => x.g >= 2).length * 0.04 + fameBoost() + st.heart * 0.06),
    will, fails: 0, patience: 100, born: now(), life: 220000, likes: rollLikes(),
  };
  st.visits++;
  // 예전에 사 간 무기 소식 + 수리 의뢰
  const own = S.ledger.filter(e => e.reg === R.id);
  if (own.length) {
    const e = own[own.length - 1];
    S.pendingRev.push({ at: now() + 6000 / SPEED, it: e.it, who: R.name, role: R.role, ledger: e.id, back: true });
    const worn = own.filter(e => e.feats.length >= 2 && now() - (e.fixed || 0) > 300000 / SPEED);
    if (worn.length && Math.random() < 0.55) c.repair = worn[Math.floor(Math.random() * worn.length)].id;
  }
  const oo = orderOfReg(R.id); if (oo) c.order = oo.id;
  S.customers.push(c);
  emitEv('custIn', c);
  if (!oo) maybeOrder(R, c);
}
function spawnCustomer(forceKind) {
  if (!forceKind && Math.random() < REG_CHANCE) {
    const here = new Set(S.customers.map(c => c.reg));
    const cand = REGULARS.filter(r => r.stage <= S.stage && !here.has(r.id));
    if (cand.length) return spawnRegular(pick(cand));
  }
  const roles = ROLES.filter(r => r.stage <= S.stage);
  const w = roles.map((r, i) => 1 + i * 0.6);
  let x = Math.random() * w.reduce((a, b) => a + b, 0), role = roles[0];
  for (let i = 0; i < roles.length; i++) { if (x < w[i]) { role = roles[i]; break; } x -= w[i]; }
  let kind = pick(role.wants);
  if (kind !== 'any' && !BLUEPRINTS.some(b => b.kind === kind && S.bps[b.id])) kind = BLUEPRINTS.filter(b => S.bps[b.id]).map(b => b.kind)[0];
  if (forceKind) { kind = forceKind; role = roles[0]; }   // 첫 판매 길잡이 손님: 가장 소박한 손님이 방금 만든 종류를 찾아옴
  const maxMetal = Math.max(...METALS.filter(m => metalOpen(m.id)).map(m => m.tier));
  const showBoost = S.show.filter(x => x.g >= 2).length * 0.04 + fameBoost();
  const c = {
    id: S.uid++, role: role.id, name: `${role.name} ${pick(GIVEN)}`, kind,
    minGrade: role.minGrade, minMetal: Math.min(role.minMetal, maxMetal),
    budget: rnd(...role.budget) * (1 + showBoost), will: rnd(1.0, 1.6), fails: 0,
    patience: 100, born: now(), life: 240000, likes: rollLikes(),
  };
  S.customers.push(c);
  emitEv('custIn', c);
}
export function offerPrice(c, it) { return Math.round(marketValue(it) * c.budget * (likesIt(c, it) ? 1.08 : 1)); }
export function willFor(c, it) {
  let w = c.will;
  if (c.trait === 'showoff' && it && it.g >= 3) w += 0.35;
  if (c.trait === 'picky' && it) w += it.q >= 0.85 ? 0.25 : -0.12;
  return Math.max(0.95, w);
}
export const maxFails = c => c.trait === 'shy' ? 3 : 2;
function heartGain(id, x) {
  const st = regOf(id), R = REG[id]; if (!R || st.heart >= 5) return;
  st.xp += x;
  while (st.heart < 5 && st.xp >= heartNeed(st.heart)) {
    st.xp -= heartNeed(st.heart); st.heart++;
    const ev = { R, heart: st.heart, line: R.lines[st.heart] };
    if (st.heart >= 3 && !st.gifted) {
      st.gifted = true; const g = R.gift;
      if (g.gems) for (const [k, n] of Object.entries(g.gems)) S.gems[k] += n;
      if (g.mats) for (const [k, n] of Object.entries(g.mats)) S.mats[k] += n;
      ev.gift = g;
    }
    if (st.heart === 5) chron(`<b>${R.name}</b>${jo(R.name, '이').slice(R.name.length)} 평생 단골이 되었다. "${R.lines[5].replace(/"/g, '')}"`);
    else if (st.heart === 3) chron(`${jo(R.name, '이')} 선물을 들고 왔다.`);
    emitEv('heart', ev);
  }
}
export function hint(c, it) {
  const w = it ? willFor(c, it) : c.will;
  if (c.trait === 'picky' && it && it.q < 0.85) return '품질을 꼼꼼히 살피더니 고개를 갸웃한다';
  if (c.trait === 'showoff' && it && it.g >= 3) return '눈이 휘둥그레졌다! 자랑하고 싶어 안달이다';
  if (likesIt(c, it)) return `"딱 제가 찾던 ${formOf(it).name}이에요!" (+8%)`;
  return w > 1.42 ? '눈이 반짝인다' : w > 1.2 ? '관심이 있어 보인다' : '지갑을 만지작거린다';
}
/** ask: 1 / 1.15 / 1.3 / 1.5 → {ok, price, left} */
export function haggle(cid, itemId, ask) {
  const c = S.customers.find(x => x.id === cid), it = S.inv.find(x => x.id === itemId) || S.show.find(x => x.id === itemId);
  if (!c || !it) return null;
  const w = willFor(c, it);
  if (ask <= w + 1e-6) {
    const price = Math.round(offerPrice(c, it) * ask);
    removeItem(it.id); S.customers = S.customers.filter(x => x !== c);
    S.rep += repGain(it) * (ask > 1 ? 1.2 : 1);
    gotMoney(price, it, 'customer');
    const lid = addLedger(it, c, price);
    scheduleReview(it, c, null, lid);
    if (c.reg) heartGain(c.reg, (c.trait === 'stingy' ? 2 : 1) + (it.g >= 3 ? 0.5 : 0));
    if (!S.firsts.haggle && ask >= 1.3) { S.firsts.haggle = 1; chron(`배짱 흥정 성공! ${c.name}에게 ${fmt(price)}골드를 받아냈다.`); }
    return { ok: true, price, c, it };
  }
  c.fails++; c.will = Math.max(1, c.will - 0.05);
  if (c.fails >= maxFails(c)) { S.customers = S.customers.filter(x => x !== c); if (c.reg) { const st = regOf(c.reg); st.xp = Math.max(0, st.xp - 1); } return { ok: false, left: true, c }; }
  let counter = null;
  if (c.trait === 'haggler' && ask > 1) counter = Math.max(1, Math.floor(Math.min(ask - 0.02, willFor(c, it)) * 100) / 100);
  return { ok: false, left: false, c, counter };
}

/* ---------- 전투 후기 ---------- */
export const fameAvg = () => S.revStat.n ? S.revStat.sum / S.revStat.n : 0;
function fameBoost() { return S.revStat.n >= 3 ? (fameAvg() - 3) * 0.05 : 0; }
const itSnap = it => ({ name: it.name, g: it.g, q: it.q, bp: it.bp, metal: it.metal, gem: it.gem, atk: it.atk, def: it.def });
function scheduleReview(it, c, quest, lid) {
  if (c.role === 'collector') return;
  S.pendingRev.push({ at: now() + rnd(40000, 110000) / SPEED, it: itSnap(it), who: c.name, role: c.role, quest: quest || null, ledger: lid || null });
}
/* ---------- 무기의 여정 ---------- */
function addLedger(it, c, price) {
  const e = { id: it.id, it: itSnap(it), owner: c.name, reg: c.reg || null, role: c.role, price, t: now(), feats: [], kills: 0, lv: 0 };
  S.ledger.push(e);
  if (S.ledger.length > 80) { const i = S.ledger.reduce((bi, x, i, a) => x.feats.length < a[bi].feats.length ? i : bi, 0); S.ledger.splice(i, 1); }
  return e.id;
}
export const legendOf = e => { let L = LEGEND[0]; for (const x of LEGEND) if (e.feats.length >= x.n) L = x; return L; };
function addFeat(lid, r) {
  const e = S.ledger.find(x => x.id === lid); if (!e) return;
  if (r.stars < 3) { e.feats.push({ t: now(), text: r.text, stars: r.stars, bad: true }); return; }
  const k = Math.round(rnd(1, 4) * (r.stars - 2) * (1 + e.it.g * 0.5));
  e.kills += k;
  e.feats.push({ t: now(), text: r.text, stars: r.stars, foe: r.foe, dmg: r.dmg, kills: k });
  const good = e.feats.filter(f => !f.bad).length;
  const lv = LEGEND.reduce((a, x, i) => good >= x.n ? i : a, 0);
  if (lv > e.lv) {
    e.lv = lv; const L = LEGEND[lv];
    S.rep += GRADES[e.it.g].rep * 4 * lv;
    chron(`⚔️ ${e.owner}의 ${josa(e.it.name, '이', '가')} <b>${L.name} 무기</b>가 되었다. (적 ${e.kills}을 쓰러뜨림)`);
    emitEv('legend', { e, L, lv });
  }
}
export function repair(cid, score) {
  const c = S.customers.find(x => x.id === cid); if (!c || !c.repair) return null;
  const e = S.ledger.find(x => x.id === c.repair); c.repair = null; if (!e) return null;
  e.fixed = now();
  const pay = Math.max(5, Math.round(e.price * (0.15 + 0.25 * score)));
  S.gold += pay; S.stats.earned += pay;
  e.feats.push({ t: now(), text: score >= 0.95 ? '리네가 손본 뒤 처음 샀을 때보다 더 날카로워졌다.' : score >= 0.65 ? '리네의 대장간에서 이가 빠진 곳을 다시 벼렸다.' : '급하게 손봤다. 그래도 아직 쓸 만하다.', stars: 0, fix: true });
  if (c.reg) heartGain(c.reg, score >= 0.65 ? 1 : 0.5);
  emitEv('money', { price: pay, how: 'customer' });
  return { e, pay };
}
const FEATS = ['첫 일격에 놈의 방패째로 갈라 버렸다.', '한 번 휘두르자 셋이 한꺼번에 나가떨어졌다.', '갑옷 틈을 정확히 파고들었다. 손맛이 소름 돋을 정도였다.', '밤새 싸웠는데 날이 하나도 상하지 않았다.', '동료가 "그 칼 어디서 샀냐"고 세 번이나 물었다.'];
function genReview(p) {
  const it = p.it, kind = BP[it.bp].kind, role = ROLES.find(r => r.id === p.role) || ROLES[0];
  let sc = 1.7 + it.g * 0.65 + it.q * 1.3 + (MT[it.metal].tier - role.minMetal) * 0.35 + rnd(-0.6, 0.6);
  if (p.quest) sc = 5;
  const stars = Math.max(1, Math.min(5, Math.round(sc)));
  const fl = Math.min(4, Math.max(0, MT[it.metal].tier - 1 + Math.floor(it.g / 2)));
  const foe = pick(FOES.filter(f => f.lv <= fl && f.lv >= fl - 1)) || FOES[0];
  const place = pick(PLACES);
  const dmg = Math.round(Math.max(it.atk, it.def, 4) * rnd(9, 16) * (1 + it.g * 0.35));
  const eul = josa(foe.n, '을', '를').slice(foe.n.length), wa = josa(foe.n, '과', '와').slice(foe.n.length);
  let text;
  if (p.quest) text = QUESTS.find(q => q.id === p.quest).after;
  else if (kind === 'weapon') text = stars >= 4 ? `${place}에서 ${foe.n}${wa} 맞붙었다. ${pick(FEATS)} 한 방에 ${dmg.toLocaleString()} 피해가 들어가는 걸 다들 똑똑히 봤다.`
    : stars === 3 ? `${place}에서 ${foe.n}${eul} 상대로 써 봤다. 무난하다. 손에 익으니 믿음이 간다.`
    : `${foe.n}에게 두어 번 휘둘렀더니 날에 이가 나갔다. ${place}에서 겨우 살아 돌아왔다…`;
  else if (kind === 'armor') text = stars >= 4 ? `${foe.n}의 일격을 정면으로 받아냈다. ${Math.round(rnd(3, 9))}번을 막았는데 찌그러진 곳 하나 없다. ${place}에서 살아 돌아온 건 이 덕분이다.`
    : stars === 3 ? '튼튼하다. 조금 무겁지만 믿을 만하다.' : `${foe.n}의 한 방에 이음새가 벌어졌다. 다음엔 더 좋은 걸 사야겠다.`;
  else if (kind === 'tool') text = stars >= 4 ? '말발굽 소리가 경쾌해졌다! 장날까지 한 번도 안 빠졌다.' : stars === 3 ? '쓸 만하다. 말이 싫어하진 않는다.' : '사흘 만에 빠져 버렸다. 말이 절뚝거린다…';
  else text = stars >= 4 ? '연회장에 들어서자 모든 시선이 머리 위로 쏠렸다. 다들 어느 대장간 솜씨냐고 묻더라.' : '예쁘긴 한데 좀 무겁다.';
  if (it.gem !== 'none' && stars >= 3 && GEM_FX[it.gem] && kind !== 'tool') text += ` 게다가 ${GEM_FX[it.gem]}.`;
  if (p.back) text = `(다시 찾아와서) ` + text;
  const r = { id: S.uid++, t: now(), who: p.who, role: p.role, stars, text, it, foe: foe.n, dmg: kind === 'weapon' && stars >= 4 ? dmg : 0, quest: p.quest, back: !!p.back };
  if (p.ledger) addFeat(p.ledger, r);
  const regId = REGULARS.find(x => x.name === p.who)?.id;
  if (regId && stars >= 4 && !p.back) heartGain(regId, 1);
  S.revStat.n++; S.revStat.sum += stars;
  const d = (stars - 3) * GRADES[it.g].rep * 2 * (1 + MT[it.metal].tier * 0.3);
  S.rep = Math.max(0, S.rep + d); r.rep = Math.round(d);
  S.demand[kind] = Math.min(1.8, Math.max(0.6, S.demand[kind] + (stars - 3) * 0.03));
  S.reviews.unshift(r); if (S.reviews.length > 60) S.reviews.pop();
  if (stars === 5 && !S.firsts.rev5) { S.firsts.rev5 = 1; chron(`처음으로 별 다섯 개 후기를 받았다 — ${p.who}: "${text.slice(0, 40)}…"`); }
  return r;
}
function tickReviews() {
  const t = now();
  for (const p of [...S.pendingRev]) if (t >= p.at) { S.pendingRev = S.pendingRev.filter(x => x !== p); emitEv('review', genReview(p)); }
}

/* ---------- 특별 의뢰 ---------- */
export const questOf = c => c && c.quest ? QUESTS.find(q => q.id === c.quest) : null;
function tickQuests() {
  const t = now();
  if (!S.nextQuestAt) S.nextQuestAt = t + 70000 / SPEED;
  if (t < S.nextQuestAt || S.customers.some(c => c.quest)) return;
  const q = QUESTS.find(q => !S.quests.done[q.id] && q.stage <= S.stage);
  S.nextQuestAt = t + rnd(150000, 220000) / SPEED;
  if (!q || S.customers.length >= 3) return;
  const c = { id: S.uid++, role: q.role, name: q.who, kind: BP[q.bp].kind, minGrade: q.minGrade, minMetal: q.minMetal, budget: 1, will: 1, fails: 0, patience: 100, born: t, life: 480000, quest: q.id };
  S.customers.push(c);
  emitEv('custIn', c); emitEv('questIn', q);
}
export function fulfillQuest(cid, itemId) {
  const c = S.customers.find(x => x.id === cid), q = questOf(c), it = S.inv.find(x => x.id === itemId);
  if (!q || !it || !custMatches(c, it)) return null;
  removeItem(it.id); S.customers = S.customers.filter(x => x !== c);
  const R = q.reward;
  S.rep += R.rep || 0;
  if (R.gems) for (const [k, n] of Object.entries(R.gems)) S.gems[k] += n;
  if (R.uniq) giveUniq(R.uniq, `${q.who}의 의뢰`);
  if (R.bp && !S.bps[R.bp]) { S.bps[R.bp] = true; chron(`${q.who}에게서 「${BP[R.bp].name}」 도안을 선물받았다.`); }
  S.quests.done[q.id] = true; emitEv('equipQuest', { id: q.id, who: q.who });
  chron(`<b>특별 의뢰 완료</b> — ${q.who}에게 ${jo(it.name, '을')} 건넸다.`);
  if (R.gold) gotMoney(R.gold, it, 'customer');
  scheduleReview(it, c, q.id, addLedger(it, c, R.gold || 0));
  return { q, it, c };
}

/* ---------- 단골 맞춤 주문서 (docs/plans/apprentice-finishing.md P3) ----------
   호감 ♥1 이상 단골이 들르면 가끔(5~8분에 한 번) 주문서를 남긴다. 한 번에 1~3장(단계에 따라).
   필수: 종류(도안) + 금속(그 이상도 OK). 채점 조건 두 개: 뜨임 색 / 모양 / 품질 중에서 — 맞힐수록 별이 오른다(2~5).
   이름·각인은 '덤'(사용자 결정 2026-12-19: 채점 대상 아님) — 골드 +8%씩·호감 조금 더.
   도제가 있으면 손님이 맡긴 재료로 주문용 반제품을 선반에 올려 둔다(선반 → 담금질 → 주문한 뜨임 색이 정석 루트).
   기한은 '날'(잡화점 하루 = 3분, 접속 중에만 흐름) — 넘기면 손님이 괜찮다며 거두고 호감만 살짝 준다. 벌칙 없음 */
export const ORD_STAR_MULT = [0, 0, 2.2, 3, 3.8, 4.6];   // 시세 × (별 수에 따라). 보통 손님 판매는 시세 × 1.3~1.6 → 별 5개 ≈ 보통 판매의 3배(계획서 P3 합격선)
export const ordMax = () => S.stage >= 3 ? 3 : S.stage >= 2 ? 2 : 1;
export const ordDay = () => S.shop?.day || 1;
export const ordLeft = o => Math.max(0, o.due - ordDay());
export const ordName = o => `${MT[o.metal].name} ${BP[o.bp].name}`;
export const ordTalk = id => ORDER_TALK[id] || ORDER_TALK.r_bram;
export const engraves = () => [...ENGRAVE, ...(S.engrX || [])];
const ORD_GAP = [240000, 390000];   // 다음 주문서까지(ms, 배속 반영 전) — 단골이 들러야 남기므로 실제 간격은 5~8분 남짓
function ordLine(tpl, name) {
  return tpl.replace(/\{it(을|이에요|이)?\}/g, (_, t) => t ? jo(name, t) : name);
}
function makeOrder(R) {
  const T = ordTalk(R.id);
  let kind = R.kind;
  const own = b => S.bps[b.id] && bpOpen(b.id);
  if (kind === 'any' || !BLUEPRINTS.some(b => b.kind === kind && own(b))) kind = null;
  const bps = BLUEPRINTS.filter(b => own(b) && (!kind || b.kind === kind));
  if (!bps.length) return null;
  const bp = pick(bps.slice(-3));   // 갖고 있는 것 중 윗급 도안 쪽
  const mts = METALS.filter(m => metalOpen(m.id) && m.id !== 'scrap');
  if (!mts.length) return null;
  const metal = (Math.random() < 0.7 ? mts[mts.length - 1] : mts[Math.max(0, mts.length - 2)]).id;
  // 채점 조건 두 개: 단골 취향(likes) 우선, 뜨임 색은 도제(선반)가 있을 때만 — 직접 단조엔 뜨임 공정이 없다
  const pool = [...T.likes, 'form', 'temper', 'q'].filter((k, i, a) => a.indexOf(k) === i && (k !== 'temper' || S.up.appr > 0));
  const conds = pool.slice(0, 2);
  const o = { id: S.uid++, reg: R.id, bp: bp.id, metal, born: now(), due: ordDay() + (S.stage >= 3 ? 5 : 4) };
  if (conds.includes('form')) o.form = T.form || pick(['light', 'heavy']);
  if (conds.includes('q')) o.minQ = R.trait === 'picky' || R.trait === 'stingy' ? 0.8 : 0.7;
  if (conds.includes('temper')) {   // 그 종류의 알맞은 색 또는 바로 옆 색(날붙이는 청색 제외)
    const i0 = TEMPER.marks.findIndex(m => m[1] === temperName(temperTarget(bp.id)));
    const ok = TEMPER.marks.map((m, i) => i).filter(i => Math.abs(i - i0) <= 1 && !(temperIsEdge(bp.id) && TEMPER.marks[i][0] >= TEMPER.blue));
    const i = Math.random() < 0.5 ? i0 : pick(ok);
    o.tx = TEMPER.marks[i][0]; o.tName = TEMPER.marks[i][1];
  }
  // 덤(채점 안 함): 이름 / 각인
  if (Math.random() < 0.6) o.wantName = true;
  if (Math.random() < 0.5) o.engr = pick(ENGRAVE);
  o.story = ordLine(pick(T.ask), ordName(o));
  return o;
}
/** 단골이 들렀을 때 주문서를 남길지 */
function maybeOrder(R, c) {
  const t = now(), st = regOf(R.id);
  S.orders ||= [];
  if (!S.ordNext) S.ordNext = t + 120000 / SPEED;   // 접속 뒤 첫 주문서는 2분쯤 지나서
  if (S.stage < 1 || st.heart < 1 || t < S.ordNext || S.orders.length >= ordMax() || S.orders.some(o => o.reg === R.id)) return null;
  const o = makeOrder(R); if (!o) return null;
  S.orders.push(o); S.ordNext = t + rnd(...ORD_GAP) / SPEED;
  c.order = o.id;
  // 손님이 맡긴 재료로 도제가 주문용 반제품을 선반에 올려 둔다(선반 칸과 별개 · 자동 도매 대상 아님)
  if (S.up.appr > 0) {
    const b = { id: S.uid++, kind: 'blank', bp: o.bp, metal: o.metal, gem: 'none', form: o.form, g0: S.stage >= 3 ? 2 : 1, rough: +rnd(0.5, 0.6).toFixed(2), made: t, ord: o.id };
    S.rack.push(b); o.blank = b.id;
  }
  chron(`📜 ${jo(R.name, '이')} 주문서를 남겼다 — ${ordName(o)}. "${o.story}"`);
  emitEv('orderIn', { o, R, c });
  return o;
}
/** 이 물건이 주문서의 필수 조건(종류·금속)에 맞나 */
export const orderFits = (o, it) => !!(o && it && it.bp === o.bp && MT[it.metal].tier >= MT[o.metal].tier);
export const orderFor = it => (S.orders || []).find(o => orderFits(o, it));
export const orderOfReg = id => (S.orders || []).find(o => o.reg === id);
/** 반제품 마무리 때 맞춰 줄 주문서(주문용 반제품이면 그 주문, 아니면 종류·금속이 맞는 주문) */
export const orderForBlank = b => b && ((S.orders || []).find(o => o.id === b.ord) || (S.orders || []).find(o => o.bp === b.bp && MT[b.metal].tier >= MT[o.metal].tier && !o.blank));
/** 채점: 별 2(종류·금속) + 조건 하나당 +1 + 아주 잘 만들면(+품질 85%↑ 또는 영웅↑) +1 → 2~5. 덤(이름·각인)은 별 대신 골드·호감 */
export function orderScore(o, it) {
  const met = {};
  if (o.form) met.form = (it.form || 'std') === o.form;
  if (o.minQ) met.q = (it.q || 0) >= o.minQ;
  if (o.tName) met.temper = it.temper === o.tName && it.flaw !== 'soft';
  const n = Object.values(met).filter(Boolean).length;
  const fine = (it.q || 0) >= 0.85 || it.g >= 3;
  const stars = Math.min(5, 2 + n + (fine ? 1 : 0));
  const bonus = { name: !!(o.wantName && it.named), engr: !!(o.engr && it.engr === o.engr) };
  const nb = (bonus.name ? 1 : 0) + (bonus.engr ? 1 : 0);
  const gold = Math.round(marketValue(it) * ORD_STAR_MULT[stars] * (1 + 0.08 * nb));
  return { met, stars, fine, bonus, nb, gold, heart: 1 + stars * 0.3 + nb * 0.4 };
}
/** 단골에게 주문품 건네기 */
export function fulfillOrder(cid, itemId) {
  const c = S.customers.find(x => x.id === cid), it = S.inv.find(x => x.id === itemId) || S.show.find(x => x.id === itemId);
  const o = c && orderOfReg(c.reg);
  if (!o || !it || !orderFits(o, it)) return null;
  const R = REG[o.reg], T = ordTalk(o.reg), sc = orderScore(o, it);
  removeItem(it.id); S.customers = S.customers.filter(x => x !== c);
  S.orders = S.orders.filter(x => x !== o);
  if (o.blank) S.rack = S.rack.map(b => b.id === o.blank ? { ...b, ord: undefined } : b);   // 안 쓴 주문용 반제품은 보통 반제품으로
  S.rep += repGain(it) * (1 + sc.stars * 0.2);
  gotMoney(sc.gold, it, 'customer');
  const lid = addLedger(it, c, sc.gold);
  scheduleReview(it, c, null, lid);
  // 선물: 별 4↑이면 반쯤 보석·재료, 별 5는 가끔 유니크 소재 + 처음이면 그 단골의 각인 무늬
  const gift = {};
  if (sc.stars >= 4 && Math.random() < 0.5) {
    const g = R.gift || {};
    if (g.gems) { const k = pick(Object.keys(g.gems)); S.gems[k] = (S.gems[k] || 0) + 1; gift.gem = k; }
    else if (g.mats) { const k = Object.keys(g.mats)[0], n = Math.max(1, Math.round(g.mats[k] / 2)); S.mats[k] += n; gift.mat = [k, n]; }
  }
  if (sc.stars >= 5) {
    S.engrX ||= [];
    if (T.mark && !S.engrX.includes(T.mark)) { S.engrX.push(T.mark); gift.mark = T.mark; chron(`${jo(R.name, '이')} 자기만의 각인 무늬 「${T.mark}」를 쓰게 해 주었다.`); }
    else if (Math.random() < 0.2) { const u = pick(UNIQUES.filter(u => u.stage <= S.stage)); if (u) { giveUniq(u.id, `${R.name}의 주문 사례`); gift.uniq = u.id; } }
  }
  S.ordStat ||= { n: 0, late: 0, stars: 0 };
  S.ordStat.n++; S.ordStat.stars += sc.stars;
  const line = T.done[sc.stars >= 4 ? 0 : 1];
  chron(`📜 <b>주문 완료</b> — ${R.name}에게 ${jo(it.name, '을')} 건넸다. ${'★'.repeat(sc.stars)} "${line}"`);
  qProg('sale', sc.gold, it);
  const res = { o, it, c, R, sc, gift, line };
  emitEv('orderDone', res);
  heartGain(o.reg, sc.heart);   // 호감 카드는 주문 완료 카드 뒤에
  return res;
}
/** 기한·단골 부르기 — 주문품이 준비됐는데 그 단골이 안 와 있으면 곧 찾아온다 */
function tickOrders() {
  if (!S.orders?.length) return;
  const t = now(), day = ordDay();
  for (const o of [...S.orders]) {
    if (day > o.due) {   // 기한 지남: 다그치지 않는다
      S.orders = S.orders.filter(x => x !== o);
      if (o.blank) S.rack = S.rack.map(b => b.id === o.blank ? { ...b, ord: undefined } : b);
      const st = regOf(o.reg); st.xp = Math.max(0, st.xp - 0.5);
      S.ordStat ||= { n: 0, late: 0, stars: 0 }; S.ordStat.late++;
      const R = REG[o.reg];
      chron(`📜 ${R.name}의 주문(${ordName(o)}) 기한이 지났다. "${ordTalk(o.reg).late}"`);
      emitEv('orderLate', { o, R });
      continue;
    }
    const ready = S.inv.some(it => orderFits(o, it)) || S.show.some(it => orderFits(o, it));
    if (!ready) { o.callAt = 0; continue; }
    if (S.customers.some(c => c.reg === o.reg)) continue;
    if (!o.callAt) { o.callAt = t + 20000 / SPEED; continue; }
    if (t >= o.callAt && !HOLD && S.customers.filter(c => !c.quest).length < 4) { o.callAt = t + 90000 / SPEED; spawnRegular(REG[o.reg]); }
  }
}

/* ---------- 경매 ---------- */
export function startAuction(itemId) {
  if (S.auction || S.stage < 2) return false;
  const it = S.inv.find(x => x.id === itemId); if (!it || it.g < 2) return false;
  removeItem(it.id);
  const dur = 30000 / SPEED;
  S.auction = { it, price: Math.round(marketValue(it) * 0.9), end: now() + dur, dur, bids: [], next: now() + 1500 / SPEED };
  emitEv('auction', S.auction);
  return true;
}
function tickAuction() {
  const A = S.auction; if (!A) return;
  const t = now();
  if (t >= A.next && t < A.end) {
    const p = 0.6 + 0.07 * A.it.g - 0.035 * A.bids.length;
    if (Math.random() < p) {
      A.price = Math.round(A.price * rnd(1.06, 1.2));
      A.bids.push({ who: pick(BIDDERS), price: A.price });
      emitEv('bid', A);
    }
    A.next = t + rnd(1200, 3200) / SPEED;
  }
  if (t >= A.end) {
    const price = Math.round(A.price * 0.95);
    S.rep += repGain(A.it) * 3;
    gotMoney(price, A.it, 'auction');
    chron(`경매 낙찰 — ${A.it.name}, ${A.bids.length ? A.bids[A.bids.length - 1].who : '상인 길드'}에게 ${fmt(price)}골드`);
    emitEv('auctionEnd', { A, price });
    S.auction = null;
  }
}

/* ---------- 진열장 ---------- */
export function toShowcase(id) {
  if (S.show.length >= showCap()) return false;
  const it = S.inv.find(x => x.id === id); if (!it) return false;
  S.inv = S.inv.filter(x => x.id !== id); S.show.push(it);
  if (!S.firsts.show) { S.firsts.show = 1; chron(`처음으로 진열장에 작품을 걸었다 — ${it.name}`); }
  emitEv('showcase'); return true;
}
export function fromShowcase(id) {
  if (S.inv.length >= invCap()) return false;
  const it = S.show.find(x => x.id === id); if (!it) return false;
  S.show = S.show.filter(x => x.id !== id); S.inv.push(it); emitEv('showcase'); return true;
}

/* ---------- 구매·성장 ---------- */
export function buyMat(id, n) { const c = matPrice(id) * n; if (S.gold < c || !metalOpen(id)) return false; S.gold -= c; S.mats[id] += n; return true; }
export function buyGem(id, n) { const c = GM[id].price * n; if (S.gold < c || !gemOpen(id)) return false; S.gold -= c; S.gems[id] += n; return true; }
export function buyBp(id) { const b = BP[id]; if (S.bps[id] || !bpOpen(id) || S.gold < b.cost) return false; S.gold -= b.cost; S.bps[id] = true; chron(`새 도안 「${b.name}」을 손에 넣었다.`); emitEv('bp', b); return true; }
export const UPALL = Object.fromEntries([...UPGRADES, ...BIZUP].map(u => [u.k, u]));
export function buyUp(k) {
  const u = UPALL[k], l = S.up[k];
  if (l >= u.max || u.stage > S.stage || S.gold < u.cost(l)) return false;
  S.gold -= u.cost(l); S.up[k]++;
  if (k === 'appr' && S.up.appr === 1) chron('첫 도제를 들였다. 굶주린 눈빛이 예전의 나와 닮았다.');
  emitEv('upgrade', k); return true;
}
export const branchCost = () => dCost(120000 * Math.pow(1.5, S.branches.length), 3);
export function openBranch(kind) {
  if (S.stage < 3 || S.branches.length >= BRANCH_TOWNS.length || S.gold < branchCost()) return false;
  S.gold -= branchCost(); addBranch(kind); return true;
}
function addBranch(kind = 'weapon') {
  const town = BRANCH_TOWNS[S.branches.length];
  S.branches.push({ town, kind });
  chron(`${town}에 ${S.branches.length}호 지점(${KINDS[kind]} 전문)을 열었다.`);
  emitEv('banner', `🏪 ${town} 지점 개점!`);
}
export function stageReady() {
  const nx = STAGES[S.stage].next; if (!nx) return false;
  return S.rep >= nx.rep && S.gold >= nx.gold && (!nx.branches || S.branches.length >= nx.branches);
}
export function advance() {
  if (!stageReady()) return false;
  S.gold -= STAGES[S.stage].next.gold; S.stage++;
  const st = STAGES[S.stage];
  chron(`<b>[${st.name}]</b> ${st.desc}`);
  if (S.stage === 1) { S.mats.iron += 12; }
  if (S.stage === 3) addBranch('weapon');
  emitEv('stage', S.stage);
  return true;
}

/* ---------- 고물 뒤지기 (미니게임) ---------- */
export const scavCDLeft = () => Math.max(0, (S.scavCD || 0) - now());
export const scavReady = () => scavCDLeft() <= 0;
/** 반짝이 하나를 잡았을 때 얻는 것 */
export function scavRoll(kind) {
  const st = S.stage;
  if (kind === 'scrap') return { scrap: Math.round(rnd(0.8, 1.8)) };
  if (kind === 'gold') return st === 0 ? (Math.random() < 0.5 ? { scrap: Math.round(rnd(3, 5)) } : { gold: Math.round(rnd(3, 8)) }) : { iron: Math.round(rnd(1, 2.4)) };
  if (kind === 'gem') return st === 0 ? { gold: Math.round(rnd(12, 25)) } : { [pick(['ruby', 'sapphire'])]: 1 };
  return {};
}
export function applyScav(loot) {
  bountyProg('scav', 1); gainXp(1 + loot.length * 0.5);   // 고물 뒤지기도 경험치
  const got = {};
  for (const l of loot) for (const [k, n] of Object.entries(l)) got[k] = (got[k] || 0) + n;
  for (const [k, n] of Object.entries(got)) {
    if (k === 'gold') { S.gold += n; S.stats.earned += n; }
    else if (k in S.mats) S.mats[k] += n;
    else if (k in S.gems) S.gems[k] += n;
  }
  if (Math.random() < 0.45) { S.loot.linen = (S.loot.linen || 0) + 1; got.linen = 1; }   // 재봉 재료 (js/equip)
  S.scavCD = now() + 20000 / SPEED;
  S.stats.scav = (S.stats.scav || 0) + 1;
  if (S.stats.scav === 1) chron('고물 더미를 뒤져 쓸 만한 쇠붙이를 찾았다. 아직 손은 녹슬지 않았다.');
  return got;
}

/* ---------- 직접 사냥 ---------- */
export const huntOpen = h => h.stage <= S.stage;
export const huntCDLeft = () => Math.max(0, (S.huntCD || 0) - now());
const itemById = id => id == null ? null : S.inv.find(x => x.id === id) || S.show.find(x => x.id === id);
/** 옛 저장: equip.a(방어구 한 칸) → 그 부위 칸으로. 칸 키 보장 */
function migrateEquip(S) {
  const e = S.equip ||= {};
  if (e.a != null) { const it = itemById(e.a); const sl = it && SLOT_OF[it.bp]; if (sl && e[sl] == null) e[sl] = e.a; delete e.a; }
  else delete e.a;
  for (const k of EQ_SLOTS) if (!(k in e)) e[k] = null;
}
const gearVal = (it, sl) => sl === 'w' ? it.atk : it.def + it.atk;
/** 장착 장비. 칸별 아이템 + a = 던전·사냥 호환용 '대표 방어구' 보기(방어 = 모든 방어구 합) */
export function equipOf() {
  const out = {}; let def = 0, xatk = 0, prim = null;
  for (const k of EQ_SLOTS) {
    let it = itemById(S.equip[k]); if (it && slotOfBp(it.bp) !== k) it = null;
    if (k === 'w' && it && !it.atk) it = null;
    out[k] = it || null; if (!it || k === 'w') continue;
    def += it.def || 0; xatk += it.atk || 0;
    if (!prim || (k === 'off' && prim.bp !== 'shield') || (prim.bp !== 'shield' && k === 'chest')) prim = it;
  }
  out.a = prim ? { ...prim, def } : null;     // 읽기 전용 사본 (수정하지 말 것)
  out.xatk = xatk; out.def = def;
  return out;
}
/** 칸마다 가장 센 것 */
export function bestGear() {
  const r = {};
  for (const k of EQ_SLOTS) { const b = S.inv.filter(x => slotOfBp(x.bp) === k && gearVal(x, k) > 0 && canWear(x)).sort((a, b) => gearVal(b, k) - gearVal(a, k))[0]; r[k] = b?.id ?? null; }
  return r;
}
/** 리네의 전투 능력치 */
export function huntStats() {
  const E = equipOf(), { w, a } = E;
  const atk = (w ? w.atk : 4) * (1 + S.lv * 0.03) + 3 + E.xatk;     // 맨손이면 망치 · 장갑·장신구 공격 더함
  const def = E.def;
  const hp = Math.round(60 + S.lv * 6 + def * 4);
  return { atk, def, hp, w, a };
}
/** 적이 주는 피해 (막기 배율 반영 전) */
export const foeHit = (foe, def) => Math.max(1, Math.round(foe.atk * 60 / (60 + def) * rnd(0.85, 1.15)));
export function rollDrops(foe) {
  const got = {};
  for (const d of foe.drops) if (Math.random() < d.p) { const n = Math.round(rnd(d.n[0], d.n[1])); if (n > 0) got[d.k] = (got[d.k] || 0) + n; }
  return got;
}
export const lootName = k => k === 'gold' ? '골드' : LOOT[k]?.name || MT[k]?.name || GM[k]?.name || k;
export const lootIcon = k => k === 'gold' ? '💰' : LOOT[k]?.icon || (GM[k] ? '💎' : '⛏️');
export function applyHunt(h, res) {
  qProg('hunt', 1, h);
  const got = res.loot;
  for (const [k, n] of Object.entries(got)) {
    if (k === 'gold') { S.gold += n; S.stats.earned += n; }
    else if (k in S.mats) S.mats[k] += n;
    else if (k in S.gems) S.gems[k] += n;
    else S.loot[k] = (S.loot[k] || 0) + n;
  }
  const { w } = equipOf();
  if (w && res.kills) w.hk = (w.hk || 0) + res.kills;
  const H = S.hunts[h.id] ||= { runs: 0, kills: 0, boss: 0 };
  H.runs++; H.kills += res.kills; if (res.boss) H.boss++;
  gainXp(res.kills * (2 + h.stage * 3));
  S.huntCD = now() + (res.won ? 45000 : 90000) / SPEED;
  if (res.boss) { S.tix = (S.tix || 0) + 1; bountyProg('boss', 1); const bu = BOSS_UNIQ[h.id]; if (bu && Math.random() < bu[1]) { giveUniq(bu[0], res.bossName); res.uniq = bu[0]; } }
  if (!res.equipRolled) emitEv('equipHunt', { h, res });   // 의상·망치·천 드롭 (js/equip/state.js)
  if (res.boss && H.boss === 1) { chron(`${h.name}의 ${jo(res.bossName, '을')} 쓰러뜨렸다${w ? ` — 손에 든 건 직접 벼린 ${w.name}` : ''}.`); emitEv('banner', `🏹 ${h.name} 정복! ${res.bossName} 격파`); }
  if (!S.firsts.hunt) { S.firsts.hunt = 1; chron(`처음으로 사냥에 나섰다. ${h.name}에서 ${res.kills}마리를 잡았다.`); }
}
export function sellLoot(k, n) {
  const have = Math.floor(S.loot[k] || 0); n = Math.min(n, have); if (n <= 0) return 0;
  const p = LOOT[k].price * n; S.loot[k] -= n; S.gold += p; S.stats.earned += p;
  emitEv('money', { price: p, how: 'wholesale' }); return p;
}

/* ---------- 얻은 것 넣기 (공통) ---------- */
export function addGot(got) {
  for (const [k, n] of Object.entries(got)) {
    if (k === 'gold') { S.gold += n; S.stats.earned += n; }
    else if (k in S.mats) S.mats[k] += n;
    else if (k in S.gems) S.gems[k] += n;
    else S.loot[k] = (S.loot[k] || 0) + n;
  }
}
/** 행상에게 산 '다음 단계' 재료는 가진 만큼은 단계와 상관없이 쓸 수 있다 */
export const metalUse = m => metalOpen(m) || S.mats[m] >= 1;
export const gemUse = g => gemOpen(g) || S.gems[g] >= 1;

/* ---------- 광산 (채굴 미니게임) ---------- */
export const mineOpen = v => v.stage <= S.stage;
export const mineCDLeft = () => Math.max(0, (S.mineCD || 0) - now());
export const rockHp = depth => 4 + Math.floor(depth / 3);
/** 깊이(depth)에 따라 좋은 광석 확률이 오른다 */
export function rollOre(v, depth) {
  const ws = v.ores.map(o => o.w + (o.deep || 0) * Math.min(depth, 30));
  let r = Math.random() * ws.reduce((a, b) => a + b, 0), i = 0;
  while (r > ws[i] && i < ws.length - 1) r -= ws[i++];
  const o = v.ores[i];
  return { k: o.k, n: Math.round(rnd(o.n[0], o.n[1])) + (o.gem ? 0 : Math.floor(depth / 10)), c: o.c, gem: !!o.gem };
}
export function applyMine(v, res) {
  qProg('mine', 1, v);
  addGot(res.got);
  S.mineCD = now() + 45000 / SPEED;
  const M = S.mines[v.id] ||= { runs: 0, best: 0, rocks: 0 };
  const newBest = res.depth > M.best;
  bountyProg('rocks', res.rocks);
  M.runs++; M.rocks += res.rocks; M.best = Math.max(M.best, res.depth);
  gainXp(res.rocks * (1 + v.stage));
  if (!S.firsts.mine) { S.firsts.mine = 1; chron(`처음으로 곡괭이를 들었다. ${v.name}에서 바위 ${res.rocks}개를 깼다.`); }
  else if (newBest && res.depth >= 10 && res.depth % 5 === 0) chron(`${v.name} 깊이 ${res.depth}까지 파 내려갔다.`);
  if (newBest) S.tix = (S.tix || 0) + 1;
  return newBest;
}

/* ---------- 잡화점 (매일 바뀌는 특가 + 떠돌이 행상) ---------- */
const DAY = 180000;
function shopPool() {
  const list = [];
  for (const m of METALS) if (metalOpen(m.id)) list.push({ k: m.id, base: m.price, metal: true });
  for (const g of GEMS) if (g.id !== 'none' && gemOpen(g.id)) list.push({ k: g.id, base: g.price });
  return list;
}
export function rollShop() {
  const t = now(), day = (S.shop?.day || 0) + 1;
  const deals = shopPool().filter(x => S.stage === 0 || x.k !== 'scrap').sort(() => Math.random() - 0.5).slice(0, 4).map(x => {
    const off = rnd(0.3, 0.6);
    return { k: x.k, base: x.base, off: Math.round(off * 100), price: Math.max(1, Math.round(x.base * (1 - off))), stock: x.metal ? Math.round(rnd(15, 45)) : Math.round(rnd(1, 3)) };
  });
  let ped = null;
  // 행상: 다음 단계 재료를 먼저 맛보게 해 준다 (첫날은 꼭 온다)
  if (day === 1 || Math.random() < 0.4) {
    const nm = METALS.find(m => m.stage === S.stage + 1), ng = GEMS.find(g => g.stage === S.stage + 1 && g.id !== 'none');
    const items = [];
    if (nm) items.push({ k: nm.id, base: nm.price, price: Math.round(nm.price * rnd(1.4, 1.9)), stock: Math.round(rnd(4, 12)) });
    if (ng) items.push({ k: ng.id, base: ng.price, price: Math.round(ng.price * rnd(1.4, 1.9)), stock: 1 });
    if (!items.length) { const g = GM.dragon; items.push({ k: 'dragon', base: g.price, price: Math.round(g.price * rnd(0.6, 0.8)), stock: Math.round(rnd(1, 3)) }); }
    ped = { until: t + DAY * 0.5 / SPEED, items, line: pick(['먼 길 왔수. 이건 이 동네에선 못 구할 물건이지.', '쉿, 아직 시장엔 안 풀린 물건이야.', '아가씨 손이 좋아 보이길래 특별히 보여 주는 거요.', '산 넘어 오다 주운… 아니, 구한 물건이오.']) };
  }
  S.shop = { day, until: t + DAY / SPEED, deals, ped };
  emitEv('shopNew', S.shop);
  if (ped) emitEv('peddler', ped);
}
function buyFrom(list, i, n) {
  const d = list?.[i]; if (!d) return 0;
  n = Math.min(n, d.stock); const cost = d.price * n;
  if (n <= 0 || S.gold < cost) return 0;
  S.gold -= cost; addGot({ [d.k]: n }); d.stock -= n;
  return n;
}
export const buyDeal = (i, n) => buyFrom(S.shop?.deals, i, n);
export function buyPed(i, n) {
  const got = buyFrom(S.shop?.ped?.items, i, n);
  if (got && !S.firsts.ped) { S.firsts.ped = 1; chron(`떠돌이 행상에게서 ${josa(lootName(S.shop.ped.items[i].k), '을', '를')} 샀다. 아직 내 단계엔 과분한 물건이다.`); }
  return got;
}
function tickShop() {
  const t = now();
  if (!S.shop || t >= S.shop.until) return rollShop();
  if (S.shop.ped && t >= S.shop.ped.until) { S.shop.ped = null; emitEv('pedLeave'); }
}

/* ---------- 재료 경매 (NPC와 입찰 경쟁) ---------- */
export const lotOpen = () => S.stage >= 1;
function newLot() {
  const pool = shopPool().filter(x => x.k !== 'scrap'); if (!pool.length) return;
  const it = pick(pool);
  const target = [60, 500, 5000, 50000, 400000][S.stage] / priceIdx(S.stage) * rnd(0.6, 1.5);
  const n = Math.max(1, Math.round(target / it.base)), value = n * it.base, dur = 40000 / SPEED;
  S.lot = { k: it.k, n, value, price: Math.max(1, Math.round(value * rnd(0.3, 0.42))), step: Math.max(1, Math.round(value * 0.06)),
    cap: value * rnd(0.7, 1.15), top: null, who: null, mine: 0, end: now() + dur, dur, next: now() + rnd(2500, 4500) / SPEED, bids: [] };
  emitEv('lotNew', S.lot);
}
export const lotNextPrice = () => { const L = S.lot; return !L ? 0 : L.top ? L.price + L.step : L.price; };
export function bidLot() {
  const L = S.lot, t = now(); if (!L || t >= L.end || L.top === 'me') return false;
  const p = lotNextPrice(); if (S.gold < p) return false;
  S.gold -= p; L.price = p; L.mine = p; L.top = 'me'; L.who = '리네'; L.bids.push({ who: '리네', price: p });
  if (L.end - t < 5000 / SPEED) L.end = t + 5000 / SPEED;    // 막판 입찰은 5초 연장
  L.next = t + rnd(1200, 3000) / SPEED;
  emitEv('lotBid', L); return true;
}
function tickLot() {
  const t = now();
  if (!S.lot) { if (lotOpen() && t >= (S.lotNext || 0)) newLot(); return; }
  const L = S.lot;
  if (t < L.end && t >= L.next) {
    const np = lotNextPrice();
    const chance = L.top === 'me' ? 0.8 : L.top ? (np < L.cap * 0.8 ? 0.3 : 0) : 0.55;
    if (np <= L.cap && Math.random() < chance) {
      const wasMe = L.top === 'me';
      if (wasMe) S.gold += L.mine;   // 밀리면 걸었던 돈은 돌려받는다
      L.mine = 0; L.price = np; L.top = 'npc'; L.who = pick(BIDDERS); L.bids.push({ who: L.who, price: np });
      if (wasMe) emitEv('lotOutbid', L);
      if (L.end - t < 4000 / SPEED) L.end = t + 4000 / SPEED;
      emitEv('lotBid', L);
    }
    L.next = t + rnd(1500, 3500) / SPEED;
  }
  if (t >= L.end) {
    if (L.top === 'me') {
      addGot({ [L.k]: L.n });
      const save = L.value - L.price;
      chron(`재료 경매 낙찰 — ${lootName(L.k)} ${fmt(L.n)}개를 ${fmt(L.price)}골드에${save > 0 ? ` (시세보다 ${fmt(save)} 싸게)` : ''}.`);
      emitEv('lotWon', { L, save });
    } else emitEv('lotEnd', L);
    S.lot = null; S.lotNext = t + 15000 / SPEED;
  }
}

/* ---------- 초당 수입 ---------- */
function refValue() {
  let best = 0;
  for (const b of BLUEPRINTS) if (S.bps[b.id]) for (const m of METALS) if (metalOpen(m.id)) best = Math.max(best, baseValue({ bp: b.id, metal: m.id, gem: 'none' }, 0, 0.5));
  return best;
}
export function perSec() {
  const rv = refValue();
  let branch = 0;
  for (const b of S.branches) branch += rv * 0.02 * S.demand[b.kind];
  branch *= Math.pow(1.25, S.up.manager) * Math.pow(1.12, S.up.route);   // 지점은 '곁들이' 수입 — 직접 단조가 주 수입(2026-12-18 재조정)
  return {
    branch,
    rep: S.show.reduce((a, it) => a + GRADES[it.g].rep * 0.03, 0) + S.branches.length * 0.5,
    star: S.up.mineStar * 0.15, abyss: S.up.mineAbyss * 0.03,
  };
}
/* 도제 속도: 사람이 늘수록 체감(√에 가깝게) — 예전 14/명수·0.88^화로는 14명·화로9에서 0.3초마다 1점이 나와 방치 수입이 직접 판매의 6배를 넘었음 */
export const workInterval = () => 54 / Math.pow(Math.max(1, S.up.appr), 0.45) * Math.pow(0.96, S.up.furnace);
export const OFFLINE_EFF = 0.6, OFFLINE_MAX_H = 8;   // 자리를 비운 동안은 6할만, 최대 8시간
let firstBuyerAt = 0;
/* 도제 작업 (2026-12-19 개편): 일반 등급은 도제가 끝까지 만들고, 고급 이상은 반제품으로 선반에 올린다(마무리는 리네 몫).
   창고가 차면 일반품은 도매로, 선반이 차면 가장 거친 반제품부터 도매로 — 도제는 멈추지 않는다 */
function apprenticeCraft(quiet) {
  const sel = S.work;
  if (!S.bps[sel.bp] || !canCraft(sel)) return null;
  payCraft(sel);
  const g = rollGrade(0.3, sel.gem, false);
  gainXp(Math.ceil(Math.sqrt(baseValue(sel, g, 0.3))) * 0.25);
  if (g >= 1) {
    const rough = Math.min(0.6, rnd(0.2, 0.45) + 0.008 * S.up.furnace + 0.004 * S.up.appr);
    const b = { id: S.uid++, kind: 'blank', bp: sel.bp, metal: sel.metal, gem: sel.gem, form: sel.form, g0: g, rough: +rough.toFixed(2), made: now() };
    S.rack.push(b);
    let sold = 0;
    const free = S.rack.filter(x => !x.ord);   // 주문용 반제품은 선반 칸에 안 세고 도매하지도 않는다
    if (free.length > rackCap()) { const w = free.reduce((a, x) => x.rough < a.rough ? x : a); sold = sellBlank(w.id); }
    if (!quiet) emitEv('apprBlank', { b, sold });
    return b;
  }
  const it = makeItem(sel, 0, 0.3);
  it.isNew = recordItem(it, false);
  if (sel.dest === 'sell' || S.inv.length >= invCap()) { const p = wholesale(it); if (!quiet) emitEv('apprSold', { it, p }); }
  else { S.inv.push(it); if (!quiet) emitEv('apprMade', it); }
  return it;
}

/* ---------- 시세 ---------- */
function tickTrends(dt) {
  S.trendT += dt;
  if (S.trendT >= 8) {
    S.trendT = 0;
    for (const k in S.demand) S.demand[k] = Math.min(1.8, Math.max(0.6, S.demand[k] + rnd(-0.06, 0.06) + (1 - S.demand[k]) * 0.08));
    for (const k in S.matMod) S.matMod[k] = Math.min(1.35, Math.max(0.7, S.matMod[k] + rnd(-0.05, 0.05) + (1 - S.matMod[k]) * 0.1));
  }
  const t = now();
  if (!S.nextNewsAt) S.nextNewsAt = t + 90000 / SPEED;
  if (S.news && t >= S.news.end) S.news = null;
  if (!S.news && t >= S.nextNewsAt && S.stage >= 1) {
    const n = pick(NEWS.filter(n => n.kind !== 'acc' || S.stage >= 2));
    S.news = { ...n, end: t + 120000 / SPEED };
    S.demand[n.kind] = n.up ? rnd(1.5, 1.8) : rnd(0.6, 0.72);
    S.nextNewsAt = t + rnd(150000, 240000) / SPEED;
    emitEv('news', S.news);
  }
}

/* ---------- 한 틱 ---------- */
export function step(dt) {
  const p = perSec();
  S.gold += p.branch * dt; S.stats.earned += p.branch * dt;
  S.rep += p.rep * dt; S.mats.star += p.star * dt; S.mats.abyss += p.abyss * dt;
  tickTrends(dt);
  const t = now();
  // 손님
  // 노숙 단계: 지나가는 사람이 가끔 한 명씩. 가게가 커질수록 손님 줄이 길어짐
  const base = [32000, 28000, 24000, 21000, 20000][S.stage] * 1.4;   // 릴렉스 박자(사용자 요청 2026-12-17)
  const interval = base * Math.pow(0.85, S.up.sign) / (1 + S.show.length * 0.08) / SPEED;
  const maxQ = [2, 2, 3, 3, 3][S.stage];
  if (!S.nextCustAt) S.nextCustAt = t + 3000;
  if (t >= S.nextCustAt) {
    const ready = S.stage > 0 || S.stats.crafted > 0;   // 첫 물건을 만들기 전엔 아무도 안 옴
    if (ready && S.customers.filter(c => !c.quest).length < maxQ) spawnCustomer();   // 의뢰 손님은 줄 자리를 차지하지 않음
    S.nextCustAt = t + rnd(0.7, 1.3) * interval * (ready ? 1 : 0.15);
  }
  // 첫 판매 길잡이: 아직 한 번도 못 팔았는데 창고 물건을 원하는 손님이 없으면, 그걸 찾는 손님을 곧 부른다
  // (플레이테스트: 첫 물건을 만든 뒤 단검·무기 손님만 와서 첫 판매까지 4분 넘게 걸림)
  if (!S.stats.sold && S.inv.length && !S.customers.some(c => !c.quest && S.inv.some(it => custMatches(c, it)))) {
    // 바로 부른다 → 공개 진열장에 「🤝 ○○에게 팔러 가기」가 첫 버튼으로 뜬다. 같은 손님이 그냥 떠나면 30초 뒤 다시
    if (t >= firstBuyerAt) { firstBuyerAt = t + 30000 / SPEED; spawnCustomer(BP[S.inv[0].bp].kind); }
  }
  for (const c of [...S.customers]) {
    if (HOLD) c.born += dt * 1000 / SPEED;
    c.patience = Math.max(0, 100 - (t - c.born) / (c.life / SPEED) * 100);
    if (c.patience <= 0) { S.customers = S.customers.filter(x => x !== c); if (c.quest) S.nextQuestAt = t + 120000 / SPEED; emitEv('custLeave', { c, angry: true }); }
  }
  // 도제
  if (S.up.appr > 0 && S.work.on) {
    S.workT += dt;
    const iv = workInterval();
    if (S.workT >= iv) { S.workT -= iv; apprenticeCraft(false); }
  } else S.workT = 0;
  tickAuction(); tickReviews(); tickQuests(); tickShop(); tickBounty(); tickLot(); tickOrders();
}
export function offline() {
  const away = Math.min((now() - (S.last || now())) / 1000, OFFLINE_MAX_H * 3600);
  if (away < 30) return null;
  const el = away * OFFLINE_EFF;   // 비운 시간의 6할만큼 일한 것으로
  const before = { gold: S.gold, rep: S.rep, crafted: S.stats.crafted };
  const p = perSec();
  S.gold += p.branch * el; S.stats.earned += p.branch * el; S.rep += p.rep * el;
  S.mats.star += p.star * el; S.mats.abyss += p.abyss * el;
  let made = [], n = 0, blanks = 0;
  if (S.up.appr > 0 && S.work.on) {
    const count = Math.min(Math.floor(el / workInterval()), 2000);
    for (let i = 0; i < count; i++) { const it = apprenticeCraft(true); if (!it) break; n++; if (it.kind === 'blank') blanks++; else if (it.g >= 2) made.push(it); }
  }
  // 비운 동안 번 골드는 다음 승급액 1번치까지만 (2026-12-18 비평: 중반 세이브가 8시간 비우고 +285만 = 승급 두 번치)
  const capG = STAGES[S.stage]?.next?.gold || STAGES[3].next.gold * 3, over = S.gold - before.gold - capG;
  if (over > 0) { S.gold -= over; S.stats.earned -= over; }
  if (S.auction) tickAuction();
  const revs = []; for (const p of [...S.pendingRev]) { S.pendingRev = S.pendingRev.filter(x => x !== p); revs.push(genReview(p)); }
  return { revs, el: away, gold: S.gold - before.gold, rep: S.rep - before.rep, n, blanks, best: made.sort((a, b) => b.g - a.g).slice(0, 3) };
}
export function chron(html) { S.chron.push({ t: now(), html }); if (S.chron.length > 200) S.chron.shift(); emitEv('chron'); }
export function teaser() {
  const nb = BLUEPRINTS.find(b => !bpOpen(b.id));
  if (nb) return `떠도는 소문 — "${STAGES[nb.stage].name}만 손댈 수 있다는 「${nb.name}」 도안이 있다더군."`;
  return '떠도는 소문 — "심연석 왕관을 전설 등급으로 벼린 자는 아직 없다."';
}
export { VEINS, HUNTS, LOOT, REGULARS, TRAITS, LEGEND, QUESTS, GRADES, METALS, GEMS, BLUEPRINTS, STAGES, KINDS, BP, MT, GM, UPGRADES, BIZUP, AWAKEN, ROLES };
/* 테스트용 */
export const _debugSpawnReg = id => spawnRegular(REG[id]);

/* ---------- 특별 공정: 접쇠 단련 (머지 퍼즐) ---------- */
/** 최고 겹 수 → 품질 보너스 */
export const foldBonus = best => best >= 1024 ? 0.6 : best >= 512 ? 0.45 : best >= 256 ? 0.34 : best >= 128 ? 0.25 : best >= 64 ? 0.17 : best >= 32 ? 0.1 : best >= 16 ? 0.05 : 0;
export function recordFold(ok, stars) {
  const F = S.fold; F.runs++; if (ok) F.wins = (F.wins || 0) + 1;
  if (ok) bountyProg('fold', 1);
  const rec = ok && stars > F.best; if (rec) F.best = stars;
  if (ok && stars >= 3 && !S.firsts.rune3) { S.firsts.rune3 = 1; chron('마력석 세 개를 모두 이어 룬을 새겼다. 쇠가 낮게 울었다.'); }
  return rec;
}

/* ---------- 모루 룰렛 (가챠) ---------- */
const ROUL_T = [20, 250, 2500, 25000, 250000].map((x, i) => dStage(x, i));
export const ROUL_COST = () => ROUL_T[S.stage] || ROUL_T[4];
export const roulFree = () => (S.shop?.day || 1) !== S.roul.free;
const curMetal = () => [...METALS].reverse().find(m => metalOpen(m.id)) || METALS[0];
const curGem = () => [...GEMS].reverse().find(g => g.id !== 'none' && gemOpen(g.id));
/** 칸 구성 (무게 = 확률). 10번째 안에 대박이 꼭 나온다(천장) */
export function roulSlots() {
  const c = ROUL_COST(), m = curMetal(), g = curGem();
  return [
    { id: 'g1', name: `${fmt(Math.round(c * 0.6))} 골드`, icon: '💰', w: 26, col: '#ffe08a', give: { gold: Math.round(c * 0.6) } },
    { id: 'mat', name: `${m.name} ×${Math.max(3, Math.round(c * 1.5 / m.price))}`, icon: '⛏️', w: 22, col: '#cfe0f0', give: { [m.id]: Math.max(3, Math.round(c * 1.5 / m.price)) } },
    { id: 'guard', name: '보호 주문서', icon: '📜', w: 16, col: '#d8c8b0', guard: 1 },
    { id: 'tix', name: '티켓 ×2', icon: '🎟️', w: 10, col: '#ffc8e0', tix: 2 },
    { id: 'g2', name: `${fmt(c * 3)} 골드`, icon: '💰', w: 11, col: '#ffcf5a', give: { gold: c * 3 } },
    g ? { id: 'gem', name: `${g.name} ×1`, icon: '💎', w: 8, col: '#c8b8ff', give: { [g.id]: 1 } } : { id: 'gem', name: `강철 ×2`, icon: '⛏️', w: 8, col: '#c8b8ff', give: { steel: 2 } },
    { id: 'ham', name: '황금 망치', icon: '🔨', w: 5, col: '#ffb020', ham: 1, big: true },
    { id: 'jack', name: `대박 ${fmt(c * 20)}`, icon: '👑', w: 2, col: '#ff6b8a', give: { gold: c * 20 }, big: true },
  ];
}
export function canSpin(how) { return how === 'free' ? roulFree() : how === 'tix' ? (S.tix || 0) > 0 : S.gold >= ROUL_COST(); }
export function spin(how) {
  if (!canSpin(how)) return null;
  if (how === 'free') S.roul.free = S.shop?.day || 1; else if (how === 'tix') S.tix--; else S.gold -= ROUL_COST();
  const slots = roulSlots(); let i;
  S.roul.n++; S.roul.pity++; bountyProg('spin', 1);
  if (S.roul.pity >= 10) i = Math.random() < 0.25 ? 7 : 6;
  else { let r = Math.random() * slots.reduce((a, x) => a + x.w, 0); for (i = 0; i < slots.length - 1; i++) { if (r < slots[i].w) break; r -= slots[i].w; } }
  const sl = slots[i];
  if (sl.big) S.roul.pity = 0;
  if (sl.give) addGot(sl.give);
  if (sl.tix) S.tix += sl.tix;
  if (sl.guard) S.guard = (S.guard || 0) + sl.guard;
  if (sl.ham) S.goldHam = (S.goldHam || 0) + sl.ham;
  if (sl.id === 'jack') chron(`모루 룰렛 대박! ${sl.name} 골드가 쏟아졌다.`);
  return { i, slot: sl, n: slots.length };
}

/* ---------- 유니크 소재 ---------- */
export { UNIQUES, UQ };
export function giveUniq(id, from) {
  const u = UQ[id]; if (!u) return;
  const first = !S.uniq[id] && !(S.firsts['u_' + id]);
  S.uniq[id] = (S.uniq[id] || 0) + 1; S.firsts['u_' + id] = 1;
  chron(`${u.icon} <b>유니크 소재 「${u.name}」</b>${jo(u.name, '을').slice(u.name.length)} 얻었다${from ? ` — ${from}` : ''}.`);
  emitEv('uniq', { u, first });
}

/* ---------- 현상 의뢰 (일일) ---------- */
const bDay = () => S.shop?.day || 1;
export function newBounty() {
  const pool = BOUNTY_T.filter(b => (b.st ?? 0) <= S.stage && (b.max ?? 9) >= S.stage).sort(() => Math.random() - 0.5).slice(0, 3);
  const g = [1, 1, 2, 2, 3][S.stage];
  S.bounty = { day: bDay(), chest: false, list: pool.map(b => {
    let n = Math.round(rnd(b.n[0], b.n[1]));
    if (b.pow2) n = Math.pow(2, Math.round(Math.log2(n)));
    const name = b.name.replace('{n}', n).replace('{g}', GRADES[g].name);
    return { t: b.t, icon: b.icon, name, n, g, prog: 0, done: false, got: false, gold: niceGold(dStage([30, 300, 3000, 30000, 300000][S.stage], S.stage) * rnd(0.8, 1.3)) };
  }) };
}
export function tickBounty() { if (!S.bounty || S.bounty.day !== bDay() || S.bounty.list.some(b => b.t === 'fold' && b.n > 5)) newBounty(); }
/* 퀘스트 진행 훅: story.js가 등록 */
export const qHooks = [];
export function qProg(t, v, x) { for (const h of qHooks) try { h(t, v, x); } catch (e) { console.error(e); } }
export function bountyProg(t, v) {
  qProg(t, v);
  if (!S.bounty) return;
  for (const b of S.bounty.list) {
    if (b.t !== t || b.done) continue;
    if (t === 'craft') { if (v >= b.g) b.prog++; }
    else b.prog += v;
    if (!b.done && b.prog >= b.n) b.done = true;
    if (b.done) { b.prog = b.n; emitEv('toast', `📜 현상 의뢰 완료! ${b.icon} ${b.name} — 보상을 받으세요`); emitEv('bounty'); }
  }
}
export function claimBounty(i) {
  const b = S.bounty?.list[i]; if (!b || !b.done || b.got) return null;
  b.got = true; S.gold += b.gold; S.stats.earned += b.gold; S.tix = (S.tix || 0) + 1;
  return b;
}
export const chestReady = () => S.bounty && !S.bounty.chest && S.bounty.list.every(b => b.got);
/** 보물상자: 유니크 소재 1개 확정 + 덤 */
export function openChest() {
  if (!chestReady()) return null;
  S.bounty.chest = true;
  const pool = UNIQUES.filter(u => u.stage <= S.stage);
  const u = pool[Math.floor(Math.random() * pool.length)];
  giveUniq(u.id, '현상 의뢰 보물상자');
  const extra = { tix: 2, gold: dStage([60, 600, 6000, 60000, 600000][S.stage], S.stage) };
  S.tix += extra.tix; S.gold += extra.gold; S.guard = (S.guard || 0) + 1;
  return { u, extra };
}

/* ---------- 강화 (+1 ~ +15) ---------- */
export const ENH_MAX = 15;
export const ENH_RATE = [0.95, 0.9, 0.85, 0.78, 0.7, 0.6, 0.5, 0.42, 0.35, 0.28, 0.2, 0.14, 0.09, 0.06, 0.04];
export const enhMult = en => 1 + 0.25 * en + (en >= 7 ? 0.5 * Math.pow(en - 6, 2) : 0);   // +10 ≈ ×11, +15 ≈ ×45
/** 실패가 이어질수록 확률이 조금씩 오른다 (실패 1번당 +2%p, 최대 +20%p) */
export const enhRate = it => Math.min(0.99, ENH_RATE[it.en || 0] + Math.min(0.2, (S.enhFail || 0) * 0.02));
export const enhRisk = en => en < 5 ? 'keep' : en < 10 ? 'down' : 'break';
export function enhCost(it) {
  const en = it.en || 0;
  return { gold: Math.max(5, Math.round(it.base * 0.08 * Math.pow(en + 1, 1.4))), mat: it.metal, n: BP[it.bp].qty * (1 + Math.floor(en / 3)) };
}
const findItem = id => S.inv.find(x => x.id === id) || S.show.find(x => x.id === id);
export const canEnh = it => { if (!it || (it.en || 0) >= ENH_MAX) return false; const c = enhCost(it); return S.gold >= c.gold && S.mats[c.mat] >= c.n; };
const nameEn = it => { it.name = it.name.replace(/^\+\d+ /, ''); if (it.en) it.name = `+${it.en} ${it.name}`; };
export function enhance(id, useGuard) {
  const it = findItem(id); if (!canEnh(it)) return null;
  const c = enhCost(it), en = it.en || 0, rate = enhRate(it);
  S.gold -= c.gold; S.mats[c.mat] -= c.n;
  let res;
  if (Math.random() < rate) {
    it.en = en + 1; S.enhFail = 0; res = 'up';
    if (it.atk) it.atk = Math.round(it.atk * 1.08) + 1; if (it.def) it.def = Math.round(it.def * 1.08) + 1;
    bountyProg('enh', 1); qProg('enhLv', it.en, it);
    if (it.en === 7 || it.en === 10 || it.en >= 12) chron(`<b>+${it.en} 강화 성공</b> — ${it.name.replace(/^\+\d+ /, '')}. 쇠가 버텨 주었다.`);
    if (it.en >= 10) emitEv('banner', `⚒️ +${it.en} 강화 성공!`);
  } else {
    S.enhFail = (S.enhFail || 0) + 1;
    const risk = enhRisk(en);
    if (risk === 'keep') res = 'keep';
    else if (risk === 'down' || (useGuard && S.guard > 0) || Math.random() > 0.4) {
      if (risk === 'break' && useGuard && S.guard > 0) { S.guard--; res = 'guarded'; } else res = 'down';
      it.en = Math.max(0, en - 1);
    } else {
      res = 'broke'; removeItem(it.id);
      chron(`+${en} ${jo(it.name.replace(/^\+\d+ /, ''), '이')} 강화 중에 산산이 부서졌다…`);
    }
  }
  if (res !== 'broke') nameEn(it);
  return { res, it, en: it.en || 0, from: en, rate };
}
