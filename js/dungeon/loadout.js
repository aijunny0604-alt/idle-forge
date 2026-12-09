/* =========================================================
   장비 → 전투력 (순수 로직, 화면과 무관)
   - 무기 도안(bp)  : 기본 공격 모양 + 무기 기술(Q)
   - 금속(metal)    : 기본 능력치 + 속성 (공속·치명·흡혈 …)
   - 보석(gem)      : 주문(W) — 없으면 주문 칸이 잠김
   - 방어구 도안     : 방어 기술(E)
   - 등급·강화·옵션  : 디아블로식 접사, 전설 이상은 '위상(aspect)'
   능력은 데이터다: { windup, active, recovery, cd, mana, shape, dmg, vfx, anim, ... }
   보석·금속·접사는 이 데이터를 고칠 뿐, 코드는 하나(js/dungeon/index.js)가 해석한다.
   ========================================================= */
import { BP, MT, GM, GRADES } from '../data.js';
import { S, enhMult } from '../game.js';
import { applySetBonus } from '../equip/sets.js';   // 장비 세트 효과 (L.setFlags · L.burst3 · L.spell.chain · L.stunEvery · L.reflect)

const deg = d => d * Math.PI / 180;

/* ---------- 무기 계열 ---------- */
// basic: 기본 공격 한 번(클릭 1회 = 1타, 이어 누르면 3단 연계) / skill: Q
export const WEAPONS = {
  hammer: {
    name: '낡은 망치', icon: '🔨', cls: '둔기',
    basic: { name: '망치질', shape: { t: 'cone', r: 1.7, a: deg(100) }, dmg: 1.0, rate: 1.1, hits: 1, kb: 2.2, anim: 'swing', vfx: 'smash', windup: 0.22 },
    skill: { id: 'q', name: '모루 내려찍기', icon: '🔨', desc: '앞을 크게 내려찍어 기절시킨다', cd: 6, mana: 0, shape: { t: 'circle', r: 2.4, off: 1.2 }, dmg: 2.2, kb: 4, stun: 0.8, anim: 'slam', vfx: 'quake', windup: 0.35 },
  },
  dagger: {
    name: '단검', icon: '🗡️', cls: '연속 찌르기',
    basic: { name: '빠른 찌르기 연계', shape: { t: 'cone', r: 1.6, a: deg(60) }, dmg: 0.62, rate: 2.0, hits: 1, kb: 0.5, crit: 0.1, anim: 'stab', vfx: 'stab', windup: 0.1 },
    skill: { id: 'q', name: '칼날 난무', icon: '🗡️', desc: '주변을 여덟 번 난도질한다', cd: 6, mana: 0, shape: { t: 'circle', r: 2.4 }, dmg: 0.55, hits: 8, hitGap: 0.08, kb: 0.6, anim: 'flurry', vfx: 'flurry', windup: 0.08 },
  },
  sword: {
    name: '장검', icon: '⚔️', cls: '베기',
    basic: { name: '가르기', shape: { t: 'cone', r: 2.2, a: deg(130) }, dmg: 1.0, rate: 1.15, hits: 1, kb: 1.6, anim: 'slash', vfx: 'cleave', windup: 0.16 },
    skill: { id: 'q', name: '회전 베기', icon: '🌀', desc: '한 바퀴 돌며 주위를 모두 벤다', cd: 5, mana: 0, shape: { t: 'circle', r: 2.8 }, dmg: 2.3, kb: 3.2, anim: 'spin', vfx: 'whirl', windup: 0.18 },
  },
  axe: {
    name: '전투 도끼', icon: '🪓', cls: '베기',
    basic: { name: '내려 쪼개기', shape: { t: 'cone', r: 2.3, a: deg(150) }, dmg: 1.25, rate: 0.9, hits: 1, kb: 2.2, bleed: 0.3, anim: 'chop', vfx: 'cleave', windup: 0.22 },
    skill: { id: 'q', name: '분쇄 강타', icon: '💥', desc: '앞을 쪼개 크게 밀쳐 내고 기절시킨다', cd: 7, mana: 0, shape: { t: 'cone', r: 3.4, a: deg(80) }, dmg: 3.6, kb: 6, stun: 1.2, anim: 'chop', vfx: 'quake', windup: 0.32 },
  },
  spear: {
    name: '창', icon: '🔱', cls: '찌르기',
    basic: { name: '꿰뚫기', shape: { t: 'line', len: 3.2, w: 0.9 }, dmg: 1.05, rate: 1.0, hits: 1, kb: 1.4, pierce: true, anim: 'stab', vfx: 'thrust', windup: 0.16 },
    skill: { id: 'q', name: '돌진 찌르기', icon: '➶', desc: '6m를 꿰뚫으며 돌진한다', cd: 6, mana: 0, shape: { t: 'line', len: 6.5, w: 1.3 }, dmg: 2.7, kb: 3, dash: 6, anim: 'dash', vfx: 'dash', windup: 0.12 },
  },
  great: {
    name: '대검', icon: '🗡️', cls: '내려찍기',
    basic: { name: '대지 가르기', shape: { t: 'cone', r: 2.9, a: deg(200) }, dmg: 1.8, rate: 0.7, hits: 1, kb: 4.2, anim: 'heavy', vfx: 'slam', windup: 0.3 },
    skill: { id: 'q', name: '대지 분쇄', icon: '☄️', desc: '뛰어올라 내려찍어 충격파를 일으킨다', cd: 8, mana: 0, shape: { t: 'circle', r: 3.6 }, dmg: 3.4, kb: 6, stun: 1, leap: 6, anim: 'leap', vfx: 'quake', windup: 0.45 },
  },
  rapier: {
    name: '세검', icon: '🤺', cls: '급소',
    basic: { name: '급소 찌르기', shape: { t: 'line', len: 2.6, w: 0.6 }, dmg: 1.0, rate: 1.45, hits: 1, kb: 0.6, crit: 0.25, critDmg: 0.5, single: true, anim: 'stab', vfx: 'pierce', windup: 0.1 },
    skill: { id: 'q', name: '번개 찌르기', icon: '⚡', desc: '앞으로 파고들어 반드시 치명타 (처치하면 재사용 대기 초기화)', cd: 5, mana: 0, shape: { t: 'line', len: 4.5, w: 1.0 }, dmg: 2.5, kb: 2, dash: 4, forceCrit: true, resetOnKill: true, anim: 'dash', vfx: 'pierce', windup: 0.08 },
  },
  crown: {
    name: '왕관', icon: '👑', cls: '권능',
    basic: { name: '왕의 위엄', shape: { t: 'circle', r: 2.0 }, dmg: 0.9, rate: 1.0, hits: 1, kb: 2, anim: 'cast', vfx: 'smash', windup: 0.2 },
    skill: { id: 'q', name: '왕명', icon: '👑', desc: '황금 충격파', cd: 6, mana: 0, shape: { t: 'circle', r: 3.4 }, dmg: 2.6, kb: 4, stun: 0.8, anim: 'cast', vfx: 'quake', windup: 0.25 },
  },
};
export const weaponKey = w => !w ? 'hammer' : WEAPONS[w.bp] ? w.bp : 'sword';

/* ---------- 방어구 기술 (E) ---------- */
export const GUARDS = {
  shield: { id: 'e', name: '방패 막기', icon: '🛡️', desc: '1.5초 동안 피해 85% 감소, 막은 공격은 반격(기절 + 무기 피해 150%)', cd: 7, mana: 0, self: 'block', dur: 1.5, red: 0.85, counter: 1.5, anim: 'block' },
  helm: { id: 'e', name: '전투의 함성', icon: '📯', desc: '6초 동안 공격력·공격 속도 +40%, 생명력 15% 회복', cd: 14, mana: 10, self: 'cry', dur: 6, buff: 0.4, heal: 0.15, anim: 'cry' },
  armor: { id: 'e', name: '강철 피부', icon: '🪨', desc: '3초 동안 피해 60% 감소, 끝나면 주변에 반격 폭발', cd: 12, mana: 0, self: 'iron', dur: 3, red: 0.6, burst: { r: 3.2, dmg: 2.4 }, anim: 'block' },
  crown: { id: 'e', name: '왕의 가호', icon: '✨', desc: '최대 생명력 30%만큼 보호막', cd: 12, mana: 15, self: 'ward', ward: 0.3, dur: 5, anim: 'cry' },
};

/* ---------- 보석 주문 (W) ---------- */
export const SPELLS = {
  ruby: { id: 'w', name: '운석 낙하', icon: '☄️', elem: 'fire', color: '#ff6a2a', desc: '지정한 곳에 운석을 떨어뜨려 폭발 + 화상', cd: 6, mana: 30, cast: 'target', range: 10, delay: 0.75, shape: { t: 'circle', r: 2.8 }, dmg: 3.2, kb: 4, burn: { dps: 0.35, dur: 3 }, vfx: 'meteor', anim: 'cast' },
  sapphire: { id: 'w', name: '서리 폭발', icon: '❄️', elem: 'frost', color: '#7ac8ff', desc: '주위를 얼려 2초 빙결, 얼음 지대가 4초 동안 둔화', cd: 8, mana: 30, cast: 'self', shape: { t: 'circle', r: 4.2 }, dmg: 1.8, kb: 1, freeze: 2, field: { r: 4.2, dur: 4, slow: 0.5, dps: 0.2 }, vfx: 'nova', anim: 'cast' },
  emerald: { id: 'w', name: '독안개', icon: '☠️', elem: 'poison', color: '#5fe07a', desc: '독구름이 5초 동안 피해를 주고 받는 피해 +20%', cd: 7, mana: 25, cast: 'target', range: 10, shape: { t: 'circle', r: 3.2 }, dmg: 0.4, cloud: { r: 3.2, dur: 5, dps: 0.75, vuln: 0.2 }, vfx: 'poison', anim: 'cast' },
  amethyst: { id: 'w', name: '연쇄 번개', icon: '⚡', elem: 'shock', color: '#c48bff', desc: '번개가 적 5명을 타고 튄다', cd: 3, mana: 20, cast: 'target', range: 10, shape: { t: 'chain', jumps: 5, r: 5 }, dmg: 1.6, falloff: 0.88, stun: 0.25, vfx: 'chain', anim: 'cast' },
  dragon: { id: 'w', name: '용의 숨결', icon: '🐉', elem: 'fire', color: '#ffb020', desc: '앞으로 불길을 뿜어 연속 피해 + 화상', cd: 9, mana: 40, cast: 'aim', shape: { t: 'cone', r: 6.5, a: deg(60) }, dmg: 0.8, hits: 6, hitGap: 0.14, burn: { dps: 0.5, dur: 3 }, vfx: 'breath', anim: 'cast' },
  // 보석이 없을 때 기본 주문: 마법진 → 하늘에서 빛기둥 낙뢰가 연달아 꽂힌다
  starfall: { id: 'w', name: '별빛 낙뢰', icon: '🌟', elem: 'holy', color: '#ffe08a', desc: '마법진을 펼치고 하늘에서 낙뢰 5줄기를 연달아 내리꽂는다', cd: 4, mana: 25, cast: 'target', range: 10, delay: 0.4, strikes: 5, shape: { t: 'circle', r: 3 }, dmg: 1.5, kb: 2.5, stun: 0.3, vfx: 'smite', anim: 'cast' },
};
/* ---------- 궁극기 (R): 대장장이의 망치 ---------- */
export const ULT = { id: 'r', name: '불꽃 망치 강림', icon: '🔥', desc: '하늘에서 거대한 불꽃 망치를 내려친다', cd: 25, mana: 50, cast: 'target', range: 9, delay: 0.9, shape: { t: 'circle', r: 4.2 }, dmg: 6, kb: 7, stun: 1.2, burn: { dps: 0.3, dur: 3 }, vfx: 'ult', anim: 'slam' };

/* ---------- 금속 속성 ---------- */
export const METAL_ATTR = {
  scrap:  { tag: '녹슨 쇠', desc: '공격 속도 -10%', aspd: -0.1 },
  iron:   { tag: '단단한 철', desc: '최대 생명력 +12%', hp: 0.12 },
  steel:  { tag: '예리한 강철', desc: '치명타 확률 +8%', crit: 0.08 },
  silver: { tag: '은빛 축복', desc: '언데드에게 피해 +35% · 마나 회복 +40%', undead: 0.35, mregen: 0.4 },
  star:   { tag: '별철의 가벼움', desc: '공격 속도 +20% · 이동 속도 +10%', aspd: 0.2, move: 0.1 },
  abyss:  { tag: '심연의 갈증', desc: '생명력 흡수 6% · 치명타 피해 +50%', leech: 0.06, critDmg: 0.5 },
};

/* ---------- 전설 위상 ---------- */
export const ASPECTS = [
  { id: 'explode', name: '시체 폭발의 위상', desc: '처치한 적이 폭발해 주변에 공격력 120% 화염 피해' },
  { id: 'echo', name: '메아리의 위상', desc: '주문이 0.6초 뒤 한 번 더 시전된다 (60% 위력)' },
  { id: 'chain', name: '뇌운의 위상', desc: '기본 공격이 주변 적 2명에게 번개로 튄다 (45%)' },
  { id: 'vamp', name: '흡혈 군주의 위상', desc: '치명타마다 최대 생명력 3% 회복' },
  { id: 'storm', name: '폭풍 걸음의 위상', desc: '회피한 자리에 번개가 떨어진다 (공격력 150%)' },
];
const aspectsOf = it => {
  if (!it || it.g < 4) return [];
  const n = ASPECTS.length, i = (it.id * 7 + (it.bp || '').length * 3) % n;
  return it.g >= 5 ? [ASPECTS[i], ASPECTS[(i + 2) % n]] : [ASPECTS[i]];
};

/* ---------- 옵션 문자열 → 접사 ---------- */
const OPT_MAP = [
  [/치명타 확률/, 'crit'], [/공격 속도/, 'aspd'], [/내구도/, 'hp'], [/기절 확률/, 'stunC'], [/생명력 흡수/, 'leech'],
  [/이동 속도/, 'move'], [/방어 관통/, 'pen'], [/막기 확률/, 'blockC'], [/화염 피해|냉기 피해/, 'spell'], [/행운/, 'luck'], [/신비/, 'cdr'], [/용의 위엄/, 'all'], [/무리 사냥/, 'all'],
];
function parseOpts(it) {
  const out = {};
  for (const o of it?.opts || []) {
    const m = /\+(\d+)%/.exec(o); if (!m) continue;
    const v = +m[1] / 100;
    for (const [re, k] of OPT_MAP) if (re.test(o)) { out[k] = (out[k] || 0) + v; break; }
  }
  return out;
}
const add = (a, b, k = 1) => { for (const [x, v] of Object.entries(b)) if (typeof v === 'number') a[x] = (a[x] || 0) + v * k; return a; };

/**
 * 장착 아이템 → 전투 능력 묶음
 * @param {object|null} w 무기 아이템  @param {object|null} a 방어구 아이템  @param {number} lv 대장장이 레벨
 */
export function buildLoadout(w, a, lv = S.lv) {
  const wk = weaponKey(w), W = WEAPONS[wk];
  // 접사 합산: 옵션(무기·방어구) + 금속 속성(무기 금속 전부, 방어구 금속 절반)
  const af = {};
  add(af, parseOpts(w)); add(af, parseOpts(a), 0.7);
  if (w) add(af, METAL_ATTR[w.metal] || {});
  if (a) add(af, METAL_ATTR[a.metal] || {}, 0.5);
  const en = w?.en || 0;
  const baseAtk = ((w ? w.atk : 4) * (1 + lv * 0.03) + 3) * (w ? Math.pow(enhMult(en), 0.5) : 1);
  const def = a ? Math.round(a.def * Math.pow(enhMult(a.en || 0), 0.5)) : 0;
  const atk = baseAtk * (1 + (af.all || 0) + (af.pen || 0) * 0.5);
  const hp = Math.round((60 + lv * 6 + def * 4) * (1 + (af.hp || 0)));
  const basic = { ...W.basic, rate: W.basic.rate * (1 + (af.aspd || 0)) };
  const crit = Math.min(0.75, 0.05 + (W.basic.crit || 0) + (af.crit || 0));
  const critDmg = 1.5 + (W.basic.critDmg || 0) + (af.critDmg || 0);
  const gemId = w && w.gem !== 'none' ? w.gem : a && a.gem !== 'none' ? a.gem : null;
  const gem = gemId ? GM[gemId] : null;
  const spellPow = gem ? atk * (0.8 + gem.mult * 0.5) * (1 + (af.spell || 0)) : 0;
  const spell = gemId && SPELLS[gemId] ? { ...SPELLS[gemId], gem: gemId, pow: spellPow } : { ...SPELLS.starfall, gem: null, pow: atk * 0.9 * (1 + (af.spell || 0)) };   // 보석이 없어도 기본 마법
  const guard = a && GUARDS[a.bp] ? { ...GUARDS[a.bp] } : { ...GUARDS.helm };   // 테스트 기간: 방어구 없어도 방어 기술(전투의 함성)
  const aspects = [...aspectsOf(w), ...aspectsOf(a)];
  const L = {
    w, a, wk, weapon: W, cls: W.cls, atk, def, hp, mana: 100,
    mregen: 7 * (1 + (af.mregen || 0)), move: 5.2 * (1 + Math.min(0.3, af.move || 0)),
    crit, critDmg, leech: af.leech || 0, stunC: Math.min(0.3, af.stunC || 0), blockC: Math.min(0.35, af.blockC || 0),
    undead: af.undead || 0, luck: af.luck || 0, cdr: Math.min(0.35, af.cdr || 0),
    basic, skill: { ...W.skill }, spell, guard, ult: { ...ULT },
    aspects, has: id => aspects.some(x => x.id === id),
    grade: w ? w.g : -1, glow: w ? GRADES[w.g].color : '#cfc7ba',
    metal: w ? w.metal : 'scrap', metalTag: w ? METAL_ATTR[w.metal]?.tag : '', gemName: gem ? gem.name : '',
  };
  applySetBonus(L);
  L.dps = dpsOf(L);
  return L;
}

/** 단일 대상 초당 피해 (기본 공격 기준, 치명타 기대값 포함) */
export function dpsOf(L) {
  const b = L.basic, critK = 1 + L.crit * (L.critDmg - 1);
  return L.atk * b.dmg * b.hits * b.rate * critK * (1 + L.undead * 0.5);
}
/** 기술 한 번의 피해 (표시용) */
export function hitOf(L, ab) { return Math.round((ab.pow || L.atk) * ab.dmg * (ab.hits || 1)); }

/** 장착 후보 비교: 무기/방어구 하나만 바꿨을 때 DPS·체력 변화 */
export function compare(cur, slot, it) {
  const w = slot === 'w' ? it : cur.w, a = slot === 'a' ? it : cur.a;
  const L = buildLoadout(w, a);
  return { L, dDps: L.dps - cur.dps, dHp: L.hp - cur.hp };
}

/** 스킬 칸 설명 (UI) */
export function skillSlots(L) {
  return [
    { key: 'Q', ab: L.skill, lock: null },
    { key: 'W', ab: L.spell, lock: L.spell ? null : '보석 없음' },
    { key: 'E', ab: L.guard, lock: L.guard ? null : '방어구 없음' },
    { key: 'R', ab: L.ult, lock: null },
  ];
}
