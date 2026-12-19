/* ============ 게임 데이터 (이름·설정 모두 오리지널) ============ */
export const GRADES = [
  { name: '일반', color: '#cfc7ba', mult: 1,   rep: 1,   w: 70 },
  { name: '고급', color: '#5fd37f', mult: 1.6, rep: 2,   w: 22 },
  { name: '희귀', color: '#4aa8ff', mult: 3,   rep: 5,   w: 6 },
  { name: '영웅', color: '#b77cff', mult: 7,   rep: 15,  w: 1.6 },
  { name: '전설', color: '#ffb020', mult: 20,  rep: 50,  w: 0.38 },
  { name: '신화', color: '#ff4d6d', mult: 80,  rep: 200, w: 0.02 },
];

export const METALS = [
  { id: 'scrap',  name: '고철',   price: 1,    stage: 0, c: ['#c4a689', '#7d6450', '#3f3128'] },
  { id: 'iron',   name: '철',     price: 6,    stage: 1, c: ['#e3e6ea', '#8e959e', '#454a52'] },
  { id: 'steel',  name: '강철',   price: 24,   stage: 1, c: ['#f2f7fc', '#9fb6cc', '#435870'] },
  { id: 'silver', name: '은',     price: 90,   stage: 2, c: ['#ffffff', '#dce4ec', '#8693a5'] },
  { id: 'star',   name: '별철',   price: 400,  stage: 3, c: ['#eaf2ff', '#7fa8ff', '#24409e'], glow: '#7fb0ff' },
  { id: 'abyss',  name: '심연석', price: 1800, stage: 4, c: ['#e2c6ff', '#7a3fd0', '#230c45'], glow: '#b06bff' },
];

export const GEMS = [
  { id: 'none',     name: '없음',     price: 0,    stage: 0, mult: 1,    b: 0,    opt: null },
  { id: 'ruby',     name: '루비',     price: 40,   stage: 1, mult: 1.35, b: 0,    opt: '화염 피해', c: ['#ffb3bd', '#e0304a', '#6e0c1c'] },
  { id: 'sapphire', name: '사파이어', price: 40,   stage: 1, mult: 1.35, b: 0,    opt: '냉기 피해', c: ['#b8d8ff', '#2f6fe0', '#0d2668'] },
  { id: 'emerald',  name: '에메랄드', price: 120,  stage: 2, mult: 1.6,  b: 0,    opt: '행운',     c: ['#b5ffd8', '#1fb36b', '#0a4a2c'] },
  { id: 'amethyst', name: '자수정',   price: 150,  stage: 2, mult: 1.3,  b: 0.35, opt: '신비',     c: ['#ecd2ff', '#9b4de0', '#3a1266'] },
  { id: 'dragon',   name: '용의 눈',  price: 2500, stage: 3, mult: 2.2,  b: 0.8,  opt: '용의 위엄', c: ['#fff3b0', '#ffb020', '#7a4000'] },
];

export const KINDS = { tool: '생활', weapon: '무기', armor: '방어구', acc: '장신구' };

/* diff: 타이밍 판정 구간 너비 배율(작을수록 어려움) */
export const BLUEPRINTS = [
  { id: 'horseshoe', name: '말편자',   kind: 'tool',   qty: 2,  mult: 2.0, stage: 0, cost: 0,       diff: 1.25, atk: 0,  def: 0 },
  { id: 'dagger',    name: '단검',     kind: 'weapon', qty: 3,  mult: 2.1, stage: 0, cost: 0,       diff: 1.15, atk: 6,  def: 0 },
  { id: 'sword',     name: '장검',     kind: 'weapon', qty: 6,  mult: 2.3, stage: 1, cost: 150,     diff: 1.0,  atk: 14, def: 0 },
  { id: 'axe',       name: '전투 도끼', kind: 'weapon', qty: 7,  mult: 2.3, stage: 1, cost: 300,     diff: 1.0,  atk: 17, def: 0 },
  { id: 'shield',    name: '방패',     kind: 'armor',  qty: 8,  mult: 2.4, stage: 1, cost: 500,     diff: 1.0,  atk: 0,  def: 15 },
  { id: 'helm',      name: '투구',     kind: 'armor',  qty: 8,  mult: 2.5, stage: 2, cost: 3000,    diff: 0.92, atk: 0,  def: 12 },
  { id: 'spear',     name: '창',       kind: 'weapon', qty: 9,  mult: 2.6, stage: 2, cost: 6000,    diff: 0.9,  atk: 20, def: 0 },
  { id: 'rapier',    name: '세검',     kind: 'weapon', qty: 8,  mult: 2.9, stage: 2, cost: 12000,   diff: 0.82, atk: 19, def: 0 },
  { id: 'armor',     name: '흉갑',     kind: 'armor',  qty: 14, mult: 2.8, stage: 3, cost: 80000,   diff: 0.85, atk: 0,  def: 30 },
  { id: 'great',     name: '대검',     kind: 'weapon', qty: 16, mult: 3.0, stage: 3, cost: 150000,  diff: 0.78, atk: 34, def: 0 },
  { id: 'crown',     name: '왕관',     kind: 'acc',    qty: 10, mult: 4.0, stage: 4, cost: 1500000, diff: 0.7,  atk: 10, def: 10 },
  // 확장 부위 (끝에 붙여서 기존 tier 번호 유지) — 슬롯은 SLOT_OF
  { id: 'gloves',    name: '건틀릿',   kind: 'armor',  qty: 5,  mult: 2.3, stage: 1, cost: 400,     diff: 1.0,  atk: 2,  def: 6 },
  { id: 'boots',     name: '철갑 장화', kind: 'armor',  qty: 6,  mult: 2.3, stage: 1, cost: 450,     diff: 1.0,  atk: 0,  def: 8 },
  { id: 'ring',      name: '반지',     kind: 'acc',    qty: 2,  mult: 3.2, stage: 1, cost: 800,     diff: 0.85, atk: 4,  def: 2 },
  { id: 'cloak',     name: '망토',     kind: 'armor',  qty: 6,  mult: 2.6, stage: 2, cost: 4000,    diff: 0.92, atk: 0,  def: 9 },
  { id: 'neck',      name: '목걸이',   kind: 'acc',    qty: 3,  mult: 3.4, stage: 2, cost: 5000,    diff: 0.8,  atk: 3,  def: 6 },
  { id: 'earring',   name: '귀걸이',   kind: 'acc',    qty: 2,  mult: 3.6, stage: 2, cost: 9000,    diff: 0.78, atk: 6,  def: 2 },
];
/* 장비 칸: w 무기 · off 방패 · head 투구/왕관 · chest 흉갑 · hands 장갑 · feet 장화 · back 망토 · ring · neck · ear */
export const EQ_SLOTS = ['w', 'off', 'head', 'chest', 'hands', 'feet', 'back', 'ring', 'neck', 'ear'];
export const SLOT_NAME = { w: '무기', off: '방패', head: '머리', chest: '몸통', hands: '손', feet: '발', back: '등', ring: '반지', neck: '목', ear: '귀' };
export const SLOT_ICON = { w: '⚔️', off: '🛡️', head: '⛑️', chest: '🥋', hands: '🧤', feet: '🥾', back: '🧣', ring: '💍', neck: '📿', ear: '✨' };
export const SLOT_OF = { shield: 'off', helm: 'head', crown: 'head', armor: 'chest', gloves: 'hands', boots: 'feet', cloak: 'back', ring: 'ring', neck: 'neck', earring: 'ear' };
export const slotOfBp = bp => SLOT_OF[bp] || (BP[bp]?.kind === 'weapon' ? 'w' : null);

export const STAGES = [
  { name: '떠돌이',      desc: '가진 건 쓰레기 더미에서 주운 망치 한 자루.',   next: { label: '골목 대장간 임대',   rep: 5,     gold: 150 } },
  { name: '골목 대장간', desc: '비 새는 지붕. 그래도 내 화로다.',               next: { label: '왕국 명장 시험',     rep: 300,   gold: 8000 } },
  { name: '왕국의 명장', desc: '왕실 문장을 단 간판. 귀족들이 줄을 선다.',      next: { label: '첫 지점 개점 허가',  rep: 3000,  gold: 250000 } },
  { name: '체인점',      desc: '내 이름을 단 가게가 여러 도시에 있다.',         next: { label: '대륙 상단 설립',     rep: 30000, gold: 20000000, branches: 5 } },
  { name: '대륙 상단',   desc: '광산과 무역로. 대륙의 쇠가 내 손을 거친다.',    next: null },
];

/* 손님 */
export const ROLES = [
  { id: 'farmer',    name: '농부',       wants: ['tool'],                  budget: [1.0, 1.3], stage: 0, minGrade: 0, minMetal: 0, cloth: '#7a8a3a', hat: 'straw' },
  { id: 'wanderer',  name: '떠돌이 검사', wants: ['weapon'],                budget: [0.95, 1.35], stage: 0, minGrade: 0, minMetal: 0, cloth: '#5a4a3a', hat: 'hood' },
  { id: 'guard',     name: '경비병',     wants: ['weapon', 'armor'],       budget: [1.05, 1.45], stage: 1, minGrade: 0, minMetal: 1, cloth: '#3f5a80', hat: 'helm' },
  { id: 'soldier',   name: '병사',       wants: ['weapon', 'armor'],       budget: [1.0, 1.4], stage: 1, minGrade: 0, minMetal: 1, cloth: '#5a6a3a', hat: 'helm' },
  { id: 'adventurer',name: '모험가',     wants: ['weapon', 'armor'],       budget: [1.1, 1.55], stage: 1, minGrade: 0, minMetal: 1, cloth: '#3a6a6a', hat: 'hood' },
  { id: 'merc',      name: '용병',       wants: ['weapon'],                budget: [1.1, 1.6], stage: 1, minGrade: 1, minMetal: 1, cloth: '#6a2f2f', hat: 'band' },
  { id: 'knight',    name: '기사',       wants: ['armor', 'weapon'],       budget: [1.25, 1.9], stage: 2, minGrade: 1, minMetal: 2, cloth: '#2f4f8a', hat: 'plume' },
  { id: 'noble',     name: '귀족',       wants: ['acc', 'weapon', 'armor'], budget: [1.5, 2.5], stage: 2, minGrade: 2, minMetal: 2, cloth: '#6a2f8a', hat: 'feather' },
  { id: 'collector', name: '수집가',     wants: ['any'],                   budget: [2.0, 3.4], stage: 3, minGrade: 3, minMetal: 3, cloth: '#2a2a2a', hat: 'tophat' },
  { id: 'prince',    name: '왕자',       wants: ['acc', 'weapon', 'armor'], budget: [3.0, 5.0], stage: 4, minGrade: 4, minMetal: 4, cloth: '#8a1f2f', hat: 'crown' },
];
export const GIVEN = ['로엔', '마라', '브릭', '세린', '투반', '엘바', '하윈', '미르', '도라', '펠', '카스', '이브', '노아', '레나', '오린', '시아', '바르그', '유노', '테오', '리샤'];
export const BIDDERS = ['북부 백작가', '항구 상인 연합', '은빛 기사단', '사막 대상단', '왕립 박물관', '익명의 수집가', '용병왕 길드', '마탑 장로회', '동방 무역회', '서부 공작 부인'];
export const BRANCH_TOWNS = ['미르포트', '로웬 교차로', '사르디아', '케일번', '엘도라 항구', '그레이몰', '벨루나', '하젤린 북문', '토르바 협곡', '세렌 호숫가', '아샤르 사막길', '노스윈드'];

export const PREFIX = [[''], ['잘 벼린', '단단한', '균형 잡힌'], ['푸른 결의', '서리 맺힌', '바람결'], ['폭풍을 부르는', '핏빛 맹세의', '달빛 각인'], ['왕들이 탐낸', '불사조 깃든', '천둥 군주의'], ['새벽을 가르는', '별이 내려앉은', '세계를 벼린']];
export const EPITHET = ['잿빛 늑대', '마지막 노래', '검은 서약', '은빛 강', '붉은 새벽', '침묵의 탑', '첫눈', '유랑자의 별', '무너진 성문', '여름 폭풍', '고요한 칼날', '녹슬지 않는 약속'];
export const OPTS = ['치명타 확률', '공격 속도', '내구도', '기절 확률', '생명력 흡수', '이동 속도', '방어 관통', '막기 확률'];
export const FLAVOR = [
  ['평범하다. 그래도 누군가에겐 첫 장비가 된다.', '망치 자국이 조금 남아 있다.', '쓸 만은 하다.'],
  ['날이 고르게 섰다. 손님이 고개를 끄덕였다.', '무게 중심이 손에 착 붙는다.'],
  ['쇠의 결이 물결처럼 흐른다. 대장간 앞에 사람이 모이기 시작했다.', '두드릴 때 맑은 종소리가 났다.'],
  ['완성되는 순간 화로의 불이 한 번 크게 일렁였다.', '용병들 사이에 이 물건의 소문이 돌기 시작했다.'],
  ['이것을 본 늙은 대장장이가 말없이 모자를 벗었다.', '왕궁 시종이 밤새 말을 달려 값을 물으러 왔다.'],
  ['쇠가 아니라 별을 두드린 것 같았다. 대장간 전체가 한동안 조용했다.', '세상에 하나뿐인 것. 다시 만들 수 있을지 장담할 수 없다.'],
];
export const NEWS = [
  { kind: 'weapon', up: true,  text: '북쪽 국경에 전운 — 무기 값이 뛴다' },
  { kind: 'weapon', up: false, text: '평화 조약 체결 — 무기 수요가 줄었다' },
  { kind: 'armor',  up: true,  text: '왕국 기사단 대규모 모집 — 방어구가 귀하다' },
  { kind: 'armor',  up: false, text: '갑옷 공방 연합이 덤핑 중 — 방어구 값 하락' },
  { kind: 'tool',   up: true,  text: '풍년 축제 — 농기구와 말편자가 잘 팔린다' },
  { kind: 'acc',    up: true,  text: '왕녀의 혼례 소식 — 귀족들이 장신구를 찾는다' },
  { kind: 'acc',    up: false, text: '사치 금지령 소문 — 장신구 거래가 얼어붙었다' },
];
export const AWAKEN = [
  { lv: 8,  name: '불꽃 읽기',   desc: '가열 판정 구간이 넓어집니다.' },
  { lv: 16, name: '쇠의 목소리', desc: '망치질 완벽 판정이 쉬워지고, 5% 확률로 등급이 한 단계 오릅니다.' },
  { lv: 25, name: '새벽 단조',   desc: '직접 단조할 때 10% 확률로 한 번에 두 점을 만듭니다.' },
];
export const FEEL = [
  { v: 5000000, n: '성', u: '채' },
  { v: 50000,   n: '저택', u: '채' },
  { v: 500,     n: '군마', u: '마리' },
  { v: 2,       n: '빵', u: '덩이' },
];

export const UPGRADES = [
  { k: 'storage',  name: '창고 확장',   stage: 0, max: 15, cost: l => 60 * Math.pow(2, l),      desc: '창고 칸 +4' },
  { k: 'sign',     name: '간판 달기',   stage: 0, max: 10, cost: l => 120 * Math.pow(2.4, l),   desc: '손님이 더 자주 찾아옵니다' },
  { k: 'furnace',  name: '화로 개량',   stage: 1, max: 20, cost: l => 150 * Math.pow(2.2, l),   desc: '도제 작업 속도 +4%, 가열 구간 확대' },
  { k: 'anvil',    name: '명품 모루',   stage: 1, max: 20, cost: l => 300 * Math.pow(2.5, l),   desc: '높은 등급이 더 잘 나옵니다' },
  { k: 'showcase', name: '진열장',      stage: 1, max: 8,  cost: l => 500 * Math.pow(3, l),     desc: '진열 칸 +1 (진열품은 명성을 만들고 부자 손님을 부릅니다)' },
  { k: 'appr',     name: '도제 고용',   stage: 1, max: 20, cost: l => 250 * Math.pow(1.75, l),  desc: '도제가 지시한 물건을 알아서 만듭니다' },
  { k: 'rack',     name: '작업대 선반', stage: 1, max: 3,  cost: l => 600 * Math.pow(3, l),     desc: '반제품 선반 +2칸 (도제가 올려 둔 고급 이상 반제품)' },
];
export const BIZUP = [
  { k: 'manager',   name: '지점장 교육', stage: 3, max: 10, cost: l => 300000 * Math.pow(3, l),    desc: '모든 지점 수입 ×1.25' },
  { k: 'route',     name: '무역로 개척', stage: 4, max: 10, cost: l => 5000000 * Math.pow(2.3, l), desc: '모든 판매가·지점 수입 ×1.12' },
  { k: 'mineStar',  name: '별철 광산',   stage: 4, max: 30, cost: l => 3000000 * Math.pow(1.8, l), desc: '별철 +0.15/초' },
  { k: 'mineAbyss', name: '심연 채굴장', stage: 4, max: 30, cost: l => 8000000 * Math.pow(1.9, l), desc: '심연석 +0.03/초' },
];

export const BP = Object.fromEntries(BLUEPRINTS.map((b, i) => [b.id, Object.assign(b, { tier: i })]));
export const MT = Object.fromEntries(METALS.map((m, i) => [m.id, Object.assign(m, { tier: i })]));
export const GM = Object.fromEntries(GEMS.map(g => [g.id, g]));

/* ---------- 특별 손님 의뢰 (순서대로 등장) ---------- */
export const QUESTS = [
  { id: 'q_teo', stage: 0, who: '견습 기사 테오', role: 'wanderer', icon: '🧒', bp: 'dagger', minMetal: 0, minGrade: 0,
    story: '"내일 처음으로 기사단 수련에 나가요! 형들이 쓰는 것처럼 날이 잘 선 단검이 있으면… 무섭지 않을 것 같아요."',
    reward: { uniq: 'u_ember', gold: 120, rep: 25, gems: { ruby: 1 } }, after: '테오가 수련장에서 허수아비를 단번에 베어 교관에게 칭찬받았다고 한다.' },
  { id: 'q_dora', stage: 1, who: '국경 경비대장 도라', role: 'guard', icon: '💂‍♀️', bp: 'sword', minMetal: 1, minGrade: 1,
    story: '"고블린 무리가 밤마다 국경 마을을 넘봅니다. 병사들 검이 다 이가 나갔어요. 믿을 만한 장검 한 자루가 급합니다."',
    reward: { uniq: 'u_wolf', gold: 900, rep: 80, bp: 'shield' }, after: '도라가 고블린 두목의 투구를 장검 한 번에 쪼갰다는 소문이 국경에 퍼졌다.' },
  { id: 'q_barg', stage: 1, who: '늙은 농부 바르그', role: 'farmer', icon: '👴', bp: 'horseshoe', minMetal: 1, minGrade: 2,
    story: '"우리 집 늙은 말이 마지막으로 마을 경주에 나간다오. 평생 밭만 갈던 녀석이라… 한 번쯤은 이기게 해 주고 싶소."',
    reward: { uniq: 'u_dew', gold: 600, rep: 60, gems: { sapphire: 2 } }, after: '바르그의 늙은 말이 경주에서 2등을 했다. 마을 사람들이 울면서 박수를 쳤다.' },
  { id: 'q_serin', stage: 2, who: '은빛 기사단장 세린', role: 'knight', icon: '🛡️', bp: 'rapier', minMetal: 3, minGrade: 3,
    story: '"왕도 결투 대회에서 제국 검사와 겨룹니다. 가볍고, 빠르고, 부러지지 않는 세검이 필요해요. 기사단의 명예가 걸려 있습니다."',
    reward: { uniq: 'u_moon', gold: 60000, rep: 600, gems: { emerald: 3, amethyst: 2 } }, after: '세린이 결투 대회 결승에서 제국 검사의 검을 두 동강 냈다. 관중석이 뒤집어졌다.' },
  { id: 'q_elba', stage: 2, who: '왕실 집사 엘바', role: 'noble', icon: '🎩', bp: 'helm', minMetal: 2, minGrade: 2,
    story: '"어린 왕자님의 첫 사냥 대회입니다. 다치시면 제 목이 날아가요. 가장 튼튼한 투구를 부탁드립니다. 값은 아끼지 않겠습니다."',
    reward: { uniq: 'u_oath', gold: 25000, rep: 300, bp: 'spear' }, after: '멧돼지가 왕자를 들이받았지만 투구 덕분에 혹 하나로 끝났다. 왕궁에서 감사 편지가 왔다.' },
  { id: 'q_kas', stage: 3, who: '방랑 용사 카스', role: 'adventurer', icon: '🗡️', bp: 'great', minMetal: 4, minGrade: 3,
    story: '"서리 협곡의 와이번을 잡으러 갑니다. 세 번 실패했어요. 검이 먼저 부러졌죠. 이번엔… 부러지지 않는 대검으로 가겠습니다."',
    reward: { uniq: 'u_frost', gold: 900000, rep: 3000, gems: { dragon: 3 } }, after: '카스가 와이번의 목을 베고 돌아왔다. 대검에는 이가 하나도 나가지 않았다.' },
  { id: 'q_orin', stage: 4, who: '왕자 오린', role: 'prince', icon: '👑', bp: 'crown', minMetal: 5, minGrade: 4,
    story: '"대관식이 한 달 남았습니다. 선왕의 왕관은 전쟁 때 녹아 버렸어요. 대륙이 기억할 왕관을… 당신이 만들어 주세요."',
    reward: { uniq: 'u_crown', gold: 80000000, rep: 50000 }, after: '대관식 날, 왕관이 햇빛을 받자 광장에 모인 십만 명이 동시에 숨을 멈췄다.' },
];

/* 유니크 소재: 특별 의뢰·현상 의뢰 보물상자·두목에게서만 나온다.
   제작 때 하나 넣으면 등급 하한 보장 + 고유 이름·옵션 + 값/능력치 상승 */
export const UNIQUES = [
  { id: 'u_ember', name: '꺼지지 않는 불씨', icon: '🔥', col: '#ff7a3c', stage: 0, minG: 1, mult: 1.6, pre: '불씨 깃든', opt: '꺼지지 않는 열기', desc: '골목 화로에서 처음 피어난 불. 쇠가 식지 않는다.' },
  { id: 'u_wolf', name: '우두머리의 송곳니', icon: '🦷', col: '#e8e0d0', stage: 1, minG: 2, mult: 1.8, pre: '이리 이빨', opt: '무리 사냥 +15%', desc: '숲의 왕이 남긴 송곳니. 날 끝에 박으면 물러서지 않는다.' },
  { id: 'u_dew', name: '새벽 들판의 이슬', icon: '💧', col: '#7ad0ff', stage: 1, minG: 2, mult: 1.8, pre: '이슬 맺힌', opt: '지치지 않는 기운', desc: '늙은 말이 달린 들판에서 받은 이슬. 쇠가 가벼워진다.' },
  { id: 'u_heart', name: '고블린 왕의 심장석', icon: '💠', col: '#5fe0b0', stage: 1, minG: 2, mult: 2, pre: '심장석 박힌', opt: '광맥 감지', desc: '고블린 두목이 품던 돌. 아직 뛰고 있다.' },
  { id: 'u_oath', name: '왕실의 맹세 봉랍', icon: '📜', col: '#e0304a', stage: 2, minG: 3, mult: 2.2, pre: '맹세의', opt: '왕실 가호', desc: '왕실 집사가 찍어 준 봉랍. 이것이 박힌 물건은 왕궁이 보증한다.' },
  { id: 'u_moon', name: '결투장의 달빛', icon: '🌙', col: '#c8d8ff', stage: 2, minG: 3, mult: 2.4, pre: '달빛 서린', opt: '결투 선공 +20%', desc: '결승전 밤에 칼날에 맺힌 달빛을 떠 왔다.' },
  { id: 'u_tear', name: '늪 마녀의 눈물', icon: '🫧', col: '#9a7aff', stage: 2, minG: 3, mult: 2.4, pre: '마녀의', opt: '저주 반사', desc: '마녀가 쓰러지며 흘린 단 한 방울.' },
  { id: 'u_frost', name: '와이번의 서리심장', icon: '❄️', col: '#9ae0ff', stage: 3, minG: 3, mult: 3, pre: '서리심장', opt: '얼어붙는 일격 +25%', desc: '와이번의 가슴에서 꺼낸 얼음. 녹지 않는다.' },
  { id: 'u_void', name: '심연의 속삭임', icon: '🌀', col: '#b06bff', stage: 4, minG: 4, mult: 3.5, pre: '속삭이는', opt: '심연 관통', desc: '균열 밑바닥에서 누군가 건넨 무언가.' },
  { id: 'u_crown', name: '선왕의 금박', icon: '👑', col: '#ffd24a', stage: 4, minG: 4, mult: 4, pre: '선왕의', opt: '대륙의 경외', desc: '녹아 버린 옛 왕관에서 긁어낸 마지막 금박.' },
];
export const UQ = Object.fromEntries(UNIQUES.map(u => [u.id, u]));
/** 두목 → 유니크 드롭 (확률) */
export const BOSS_UNIQ = { forest: ['u_wolf', 0.25], mine: ['u_heart', 0.25], swamp: ['u_tear', 0.2], frost: ['u_frost', 0.2] };

/* 현상 의뢰 (매일 3개 · 다 끝내면 보물상자) */
export const BOUNTY_T = [
  { t: 'sell', name: '물건 {n}점 팔기', icon: '💰', n: [5, 12] },
  { t: 'craft', name: '{g} 이상 {n}점 만들기', icon: '🔨', n: [1, 3], g: true },
  { t: 'boss', name: '토벌 행군 두목 {n}번 쓰러뜨리기', icon: '🏹', n: [1, 2], st: 0 },
  { t: 'rocks', name: '광산에서 바위 {n}개 깨기', icon: '⛏️', n: [10, 25], st: 1 },
  { t: 'fold', name: '특별 공정 룬 각인 {n}번 성공', icon: '✨', n: [1, 2], st: 1 },
  { t: 'spin', name: '모루 룰렛 {n}번 돌리기', icon: '🎡', n: [1, 3] },
  { t: 'enh', name: '강화 {n}번 성공', icon: '⚒️', n: [2, 5] },
  { t: 'scav', name: '고물 더미 {n}번 뒤지기', icon: '🥫', n: [2, 4], max: 0 },
];

/* ---------- 전투 후기 재료 ---------- */
export const FOES = [
  { n: '고블린 무리', lv: 0 }, { n: '산적 두목', lv: 0 }, { n: '굶주린 늑대 떼', lv: 0 },
  { n: '오크 약탈대', lv: 1 }, { n: '늪지 트롤', lv: 1 }, { n: '해골 병사', lv: 1 },
  { n: '서리 늑대왕', lv: 2 }, { n: '동굴 거미 여왕', lv: 2 }, { n: '타락한 기사', lv: 2 },
  { n: '와이번', lv: 3 }, { n: '석상 골렘', lv: 3 }, { n: '심연의 기사', lv: 4 }, { n: '고대 비룡', lv: 4 },
];
export const PLACES = ['북부 국경', '안개 늪', '버려진 광산', '왕도 성벽 아래', '서리 협곡', '불탄 수도원', '검은 숲', '해적 항구'];
export const GEM_FX = {
  ruby: '칼날에서 불꽃이 튀어 상처가 그대로 타 버렸다',
  sapphire: '베인 자리가 하얗게 얼어붙어 놈이 움직이질 못했다',
  emerald: '운이 따랐다. 날아온 화살이 전부 빗나갔다',
  amethyst: '어둠 속에서 날이 보랏빛으로 빛나 길을 밝혀 줬다',
  dragon: '박힌 용의 눈이 번뜩이자 놈이 겁을 먹고 뒷걸음질 쳤다',
};

/* ---------- 단골 손님 (성격별 흥정 규칙 + 호감도 이야기) ---------- */
export const TRAITS = {
  generous: { name: '호탕', icon: '😆', desc: '마음에 들면 값을 후하게 쳐 줍니다' },
  stingy:   { name: '깐깐', icon: '🧐', desc: '값을 잘 안 올려 주지만, 팔면 호감이 크게 오릅니다' },
  showoff:  { name: '허세', icon: '😎', desc: '영웅 등급 이상이면 배짱 값도 냅니다' },
  shy:      { name: '수줍음', icon: '😳', desc: '흥정에 세 번까지 참아 줍니다' },
  picky:    { name: '완벽주의', icon: '🔍', desc: '품질 85% 이상이면 더 냅니다. 대충 만든 건 싫어해요' },
  haggler:  { name: '흥정꾼', icon: '🤝', desc: '거절하면 중간값을 되불러 옵니다' },
};
export const REGULARS = [
  { id: 'r_bram', name: '용병 브람', role: 'merc', icon: '🪓', trait: 'generous', stage: 0, kind: 'weapon',
    look: { female: false, hair: '#3a2a1a', hairStyle: 'short', eye: '#8a5a3a', skin: 2 },
    lines: ['"새로 생긴 대장간이라고? 어디 솜씨 좀 볼까."', '"지난번 거 괜찮더라. 또 왔어."', '"동료들한테 여기 얘기 했다. 질투하더군, 하하!"', '"이거 받아. 광산 털다 나온 건데 너한테 더 쓸모 있을 거다."', '"너 아니었으면 지난 겨울에 죽었을 거야. 진심이다."', '"평생 네 검만 쓸 거다. 약속하지."'],
    gift: { gems: { ruby: 2 } } },
  { id: 'r_mia', name: '경비병 미아', role: 'guard', icon: '💂‍♀️', trait: 'picky', stage: 1, kind: 'armor',
    look: { female: true, hair: '#2a3a5a', hairStyle: 'ponytail', eye: '#5a8fd8', skin: 0 },
    lines: ['"…이음새부터 볼게요."', '"저번 방패, 이음새가 꼼꼼했어요. 인정."', '"대장님이 제 장비만 녹이 안 슨다고 놀라셨어요."', '"이건… 고마워서요. 경비대 창고에서 남는 거 챙겨 왔어요."', '"솔직히 말하면, 여기 오는 날이 제일 좋아요."', '"리네 씨 물건이면 눈 감고도 믿어요."'],
    gift: { mats: { iron: 20 } } },
  { id: 'r_luka', name: '모험가 루카', role: 'adventurer', icon: '🎒', trait: 'showoff', stage: 1, kind: 'weapon',
    look: { female: false, hair: '#d8b040', hairStyle: 'short', eye: '#4a9a5a', skin: 1 },
    lines: ['"내가 누군지 알아? 곧 전설이 될 모험가 루카님이시다!"', '"지난번 검 덕분에 길드 랭킹이 세 칸 올랐어. 뭐, 내 실력이지만."', '"다들 내 검만 쳐다보더라. 기분 최고!"', '"던전 보물상자에서 나온 건데… 너 가져. 반짝이는 건 너한테 어울려."', '"사실 무서울 때 많아. 그래도 네 검 쥐면 괜찮아져."', '"내가 전설이 되면, 그 전설의 절반은 네 거야."'],
    gift: { gems: { sapphire: 2, emerald: 1 } } },
  { id: 'r_dan', name: '신병 단', role: 'soldier', icon: '🪖', trait: 'shy', stage: 1, kind: 'weapon',
    look: { female: false, hair: '#5a3a2a', hairStyle: 'short', eye: '#8a5a3a', skin: 0 },
    lines: ['"저, 저기… 제일 싼 검 있을까요…?"', '"지난번 검으로 첫 훈련을 통과했어요…!"', '"부대에서 처음으로 칭찬받았어요. 검이 좋대요."', '"월급 받아서… 이거 사 왔어요. 화로 앞에서 드세요."', '"이제 후배가 생겼어요. 여기 소개해 줬어요."', '"언젠가 기사가 되면, 제 첫 갑옷은 꼭 여기서 맞출게요."'],
    gift: { mats: { steel: 6 } } },
  { id: 'r_gwen', name: '흥정꾼 그웬', role: 'adventurer', icon: '🏹', trait: 'haggler', stage: 1, kind: 'any',
    look: { female: true, hair: '#8a2a2a', hairStyle: 'long', eye: '#7a5ad8', skin: 1 },
    lines: ['"값은 깎는 맛이지. 안 그래?"', '"지난번엔 내가 졌어. 이번엔 안 질 거야."', '"솔직히 네 물건은 깎기 아깝더라."', '"사냥 나갔다가 주운 거야. 흥정 없이 그냥 줄게."', '"너랑 흥정하는 게 세상에서 제일 재밌어."', '"오늘은 부르는 대로 줄게. …농담이야. 반만."'],
    gift: { gems: { amethyst: 1, ruby: 1 } } },
  { id: 'r_hilda', name: '기사 힐다', role: 'knight', icon: '🛡️', trait: 'stingy', stage: 2, kind: 'armor',
    look: { female: true, hair: '#e8e0c8', hairStyle: 'long', eye: '#5a8fd8', skin: 0 },
    lines: ['"기사단 예산은 백성의 세금입니다. 정직한 값만 내겠습니다."', '"지난 갑옷, 값어치를 했습니다. 인정하죠."', '"전우 셋이 그 갑옷 덕에 살았습니다."', '"기사단장님이 보내신 겁니다. 감사의 표시라고."', '"당신의 망치질은 기사의 검술만큼 정직하군요."', '"기사단의 이름으로, 이 대장간을 왕실 지정 공방으로 추천했습니다."'],
    gift: { mats: { silver: 10 } } },
];
export const REG_CHANCE = 0.38;   // 손님이 올 때 단골일 확률
/* ---------- 단골 맞춤 주문서 (docs/plans/apprentice-finishing.md P3) ----------
   ask: 주문 사연({it} = '강철 단검' 같은 물건 이름, {it을}·{it이}·{it이에요} = 조사 붙인 꼴)
   done: [별 4~5개, 별 2~3개] 받을 때 한마디 · late: 기한이 지났을 때(다그치지 않음)
   mark: 별 다섯 개 주문을 처음 받으면 열어 주는 그 단골만의 각인 무늬
   likes: 주문서에 자주 붙이는 조건 — form(모양) / temper(뜨임 색) / q(품질) */
export const ORDER_TALK = {
  r_bram: { mark: '✠', likes: ['form', 'temper'], form: 'heavy',
    ask: ['다음 일감이 북쪽 고개야. {it을} 하나 맡길게. 값은 넉넉히 쳐 줄 테니 서두르진 마.', '동생 녀석이 용병단에 들어왔어. 첫 무기만큼은 네 손으로 만든 걸 쥐여 주고 싶다. {it} 하나 부탁하지.'],
    done: ['이거지! 손에 착 감긴다. 동료들 또 질투하겠군, 하하!', '좋아, 쓸 만하다. 고맙다, 리네.'], late: '바빴구나. 괜찮아, 다음에 또 부탁하지.' },
  r_mia: { mark: '❖', likes: ['q', 'temper'],
    ask: ['야간 순찰 때 쓸 {it이에요}. 이음새 꼼꼼히 부탁해요.', '새로 온 경비병 장비를 맞추려고요. 대충 만든 건 안 받아요. …리네 씨는 그럴 일 없겠지만요.'],
    done: ['…흠잡을 데가 없네요. 대장님께 자랑할래요.', '괜찮아요. 다음엔 조금 더 꼼꼼히 봐 주세요.'], late: '바쁘셨죠? 괜찮아요. 급한 건 아니었어요.' },
  r_luka: { mark: '✵', likes: ['form', 'temper'], form: 'heavy',
    ask: ['길드 축제 때 들고 다닐 {it이} 필요해! 다들 쳐다보게 만들어 줘.', '다음 던전은 진짜 무서운 데래. …아니, 무서운 건 아니고! 아무튼 {it} 부탁해.'],
    done: ['봐, 이게 바로 전설의 시작이라고! 고마워!', '음, 나쁘지 않아. 내가 들면 더 멋있어 보이겠지.'], late: '어, 아직이야? 괜찮아, 전설은 원래 기다리는 거니까.' },
  r_dan: { mark: '✿', likes: ['form', 'q'], form: 'light',
    ask: ['저, 첫 월급으로… {it을} 맞추고 싶어요. 천천히 해 주셔도 돼요…!', '후배한테 선물하려고요. {it}… 부탁드려도 될까요?'],
    done: ['이, 이렇게 좋은 걸… 평생 아낄게요!', '고맙습니다…! 소중히 쓸게요.'], late: '괜찮아요…! 제가 너무 급하게 부탁드렸죠.' },
  r_gwen: { mark: '➶', likes: ['temper', 'q'],
    ask: ['이번 건 흥정 없이 낼게. 대신 {it}, 제대로 부탁해.', '사냥 대회가 곧이야. {it} 하나 맞춰 줘. 깎는 건 그다음에 생각하지.'],
    done: ['…이건 깎을 데가 없네. 졌다, 졌어.', '흠, 이 정도면 봐줄게. 이번만이야.'], late: '기한 넘겼네? 됐어, 이번 건 없던 걸로 하자. 다음엔 안 봐준다?' },
  r_hilda: { mark: '♜', likes: ['q', 'temper'],
    ask: ['기사단 정식 발주입니다. {it}, 규격대로 부탁드립니다.', '신참 기사 서임식에 쓸 {it}입니다. 정직하게 만들어 주십시오.'],
    done: ['훌륭합니다. 기사단의 이름으로 감사드립니다.', '규격은 맞았습니다. 수고하셨습니다.'], late: '사정이 있었겠지요. 이번 발주는 거두겠습니다. 다음에 다시 청하지요.' },
};
export const LEGEND = [            // 무기의 여정 단계 (공적 수)
  { n: 0, name: '갓 태어난' }, { n: 2, name: '이름이 알려진' }, { n: 4, name: '노래가 된' }, { n: 7, name: '전설의' },
];

/* ---------- 직접 사냥 ---------- */
export const LOOT = {
  hide:  { name: '짐승 가죽', icon: '🟫', price: 6 },
  fang:  { name: '송곳니',    icon: '🦷', price: 14 },
  slime: { name: '늪 점액',   icon: '🟢', price: 60 },
  core:  { name: '마석',      icon: '🔮', price: 260 },
  scale: { name: '비룡 비늘', icon: '🐉', price: 1500 },
  shard: { name: '심연 파편', icon: '🌑', price: 6000 },
  // 재봉 재료 (js/equip/data.js CLOTH)
  linen: { name: '삼베 천', icon: '🧵', price: 8 },
  wool: { name: '양털 뭉치', icon: '🧶', price: 30 },
  silk: { name: '비단 실', icon: '🪡', price: 220 },
  lace: { name: '레이스 리본', icon: '🎀', price: 900 },
  starsilk: { name: '별빛 실', icon: '💫', price: 5000 },
};
// foe: hp·atk·wind(공격 준비 초)·drops [{k(재료/보석/금속/gold), n:[a,b], p:확률}]
export const HUNTS = [
  { id: 'sewer', name: '골목 하수구', icon: '🕳️', stage: 0, bg: ['#5a5a4a', '#2e2a24'], desc: '쥐와 들개가 사는 곳. 맨손으로도 해볼 만하다.',
    foes: [
      { n: '시궁쥐', icon: '🐀', hp: 18, atk: 4, wind: 1.3, drops: [{ k: 'scrap', n: [1, 3], p: 1 }, { k: 'gold', n: [2, 6], p: 0.5 }] },
      { n: '떠돌이 들개', icon: '🐕', hp: 32, atk: 7, wind: 1.15, drops: [{ k: 'hide', n: [1, 1], p: 0.8 }, { k: 'scrap', n: [2, 4], p: 1 }] },
      { n: '쥐 대장', icon: '🐭', hp: 55, atk: 9, wind: 1.0, boss: true, drops: [{ k: 'gold', n: [15, 30], p: 1 }, { k: 'fang', n: [1, 1], p: 0.6 }] },
    ] },
  { id: 'forest', name: '뒷산 숲', icon: '🌲', stage: 1, bg: ['#5f9a5a', '#2a4a2e'], desc: '늑대와 멧돼지. 가죽과 송곳니가 나온다.',
    foes: [
      { n: '회색 늑대', icon: '🐺', hp: 70, atk: 12, wind: 1.05, drops: [{ k: 'hide', n: [1, 2], p: 1 }, { k: 'fang', n: [1, 1], p: 0.5 }] },
      { n: '성난 멧돼지', icon: '🐗', hp: 110, atk: 16, wind: 1.2, drops: [{ k: 'hide', n: [2, 3], p: 1 }, { k: 'iron', n: [1, 3], p: 0.4 }] },
      { n: '늑대 우두머리', icon: '🐺', hp: 170, atk: 20, wind: 0.9, boss: true, drops: [{ k: 'fang', n: [2, 3], p: 1 }, { k: 'ruby', n: [1, 1], p: 0.35 }, { k: 'gold', n: [60, 120], p: 1 }] },
    ] },
  { id: 'mine', name: '버려진 광산', icon: '⛏️', stage: 1, bg: ['#7a6a5a', '#2a2420'], desc: '고블린이 판 굴. 철과 강철 덩이가 굴러다닌다.',
    foes: [
      { n: '동굴 박쥐', icon: '🦇', hp: 60, atk: 11, wind: 0.85, drops: [{ k: 'iron', n: [1, 3], p: 1 }] },
      { n: '고블린 광부', icon: '👺', hp: 120, atk: 17, wind: 1.1, drops: [{ k: 'iron', n: [2, 4], p: 1 }, { k: 'steel', n: [1, 2], p: 0.5 }] },
      { n: '고블린 두목', icon: '👹', hp: 220, atk: 24, wind: 0.95, boss: true, drops: [{ k: 'steel', n: [3, 6], p: 1 }, { k: 'sapphire', n: [1, 1], p: 0.4 }, { k: 'gold', n: [120, 250], p: 1 }] },
    ] },
  { id: 'swamp', name: '안개 늪', icon: '🌫️', stage: 2, bg: ['#5a7a7a', '#1e3232'], desc: '트롤과 점액 괴물. 은과 마석이 잠겨 있다.',
    foes: [
      { n: '늪 점액괴물', icon: '🟢', hp: 300, atk: 30, wind: 1.2, drops: [{ k: 'slime', n: [1, 3], p: 1 }, { k: 'silver', n: [1, 2], p: 0.4 }] },
      { n: '늪지 트롤', icon: '🧌', hp: 520, atk: 46, wind: 1.05, drops: [{ k: 'silver', n: [2, 4], p: 1 }, { k: 'core', n: [1, 1], p: 0.4 }] },
      { n: '늪의 마녀', icon: '🧙', hp: 800, atk: 58, wind: 0.85, boss: true, drops: [{ k: 'core', n: [1, 3], p: 1 }, { k: 'emerald', n: [1, 2], p: 0.6 }, { k: 'gold', n: [2500, 5000], p: 1 }] },
    ] },
  { id: 'frost', name: '서리 협곡', icon: '🏔️', stage: 3, bg: ['#9ac0e0', '#2a3a5a'], desc: '와이번의 둥지. 별철이 얼음 속에 박혀 있다.',
    foes: [
      { n: '서리 늑대', icon: '🐺', hp: 1100, atk: 120, wind: 0.95, drops: [{ k: 'star', n: [1, 2], p: 1 }, { k: 'fang', n: [3, 6], p: 1 }] },
      { n: '얼음 골렘', icon: '🗿', hp: 1900, atk: 150, wind: 1.3, drops: [{ k: 'star', n: [2, 4], p: 1 }, { k: 'core', n: [1, 2], p: 0.6 }] },
      { n: '와이번', icon: '🐉', hp: 3200, atk: 210, wind: 0.85, boss: true, drops: [{ k: 'scale', n: [1, 2], p: 1 }, { k: 'dragon', n: [1, 1], p: 0.4 }, { k: 'gold', n: [60000, 120000], p: 1 }] },
    ] },
  { id: 'abyss', name: '심연의 문', icon: '🌀', stage: 4, bg: ['#5a3a8a', '#120820'], desc: '세상의 바닥. 심연석과 그 파편.',
    foes: [
      { n: '그림자 사냥개', icon: '🐕‍🦺', hp: 6000, atk: 600, wind: 0.85, drops: [{ k: 'abyss', n: [1, 2], p: 1 }] },
      { n: '심연의 기사', icon: '🗡️', hp: 11000, atk: 800, wind: 0.95, drops: [{ k: 'abyss', n: [2, 4], p: 1 }, { k: 'shard', n: [1, 1], p: 0.5 }] },
      { n: '고대 비룡', icon: '🐲', hp: 20000, atk: 1100, wind: 0.8, boss: true, drops: [{ k: 'shard', n: [1, 3], p: 1 }, { k: 'dragon', n: [1, 2], p: 1 }, { k: 'gold', n: [3e6, 6e6], p: 1 }] },
    ] },
];

/* ---------- 광산 (채굴 미니게임) ---------- */
// ores: k(금속·보석·전리품) w(가중치) n:[a,b] deep(깊어질수록 가중치 증가량)
export const VEINS = [
  { id: 'shallow', name: '얕은 갱도', icon: '⛏️', stage: 1, bg: ['#9a8670', '#2e261e'], rock: ['#a8957e', '#6b5a48'], desc: '철이 흔하고, 깊이 파면 강철 덩이.',
    ores: [{ k: 'iron', w: 70, n: [2, 4], c: '#c9ced6' }, { k: 'steel', w: 18, n: [1, 2], deep: 4, c: '#9fc3e6' }, { k: 'ruby', w: 2, n: [1, 1], deep: 0.2, c: '#ff4a64', gem: 1 }, { k: 'sapphire', w: 2, n: [1, 1], deep: 0.2, c: '#4a86ff', gem: 1 }] },
  { id: 'deep', name: '깊은 갱도', icon: '🕯️', stage: 2, bg: ['#6e6a80', '#1e1a28'], rock: ['#8a8496', '#4e485c'], desc: '은맥이 흐르는 곳. 에메랄드가 숨어 있다.',
    ores: [{ k: 'steel', w: 60, n: [2, 4], c: '#9fc3e6' }, { k: 'silver', w: 22, n: [1, 2], deep: 4, c: '#f4f8ff' }, { k: 'emerald', w: 2, n: [1, 1], deep: 0.2, c: '#2fd47f', gem: 1 }, { k: 'amethyst', w: 2, n: [1, 1], deep: 0.2, c: '#b36bff', gem: 1 }] },
  { id: 'starfall', name: '별이 떨어진 굴', icon: '🌠', stage: 3, bg: ['#4a5a9a', '#0e1430'], rock: ['#6a74a8', '#2e345e'], desc: '하늘에서 떨어진 별철. 아주 가끔 용의 눈.',
    ores: [{ k: 'silver', w: 55, n: [2, 4], c: '#f4f8ff' }, { k: 'star', w: 20, n: [1, 2], deep: 4, c: '#7fb0ff' }, { k: 'dragon', w: 0.6, n: [1, 1], deep: 0.08, c: '#ffc23c', gem: 1 }] },
  { id: 'rift', name: '심연 광맥', icon: '🌀', stage: 4, bg: ['#5a3a8a', '#120820'], rock: ['#5e4a7e', '#271a3e'], desc: '세상의 바닥에서 빛나는 심연석.',
    ores: [{ k: 'star', w: 55, n: [2, 4], c: '#7fb0ff' }, { k: 'abyss', w: 18, n: [1, 2], deep: 4, c: '#c27bff' }, { k: 'shard', w: 1, n: [1, 1], deep: 0.12, c: '#8a4dff', gem: 1 }] },
];

/* ---------- 경제 디플레이션 (2026-12-18) ----------
   억 단위 숫자가 아늑한 톤과 안 맞아서, 단계가 오를수록 숫자가 폭발하던 곡선을 눌렀다.
   · 단가(금속·보석·전리품·천): p → p^0.55 (고철 1 · 철 2.7 · 강철 5.7 · 은 12 · 별철 27 · 심연석 62)
   · 단계 물가 지수 priceIdx(t): 그 단계 대표 금속이 줄어든 비율 (1 · 4.2 · 7.6 · 15 · 29)
   · 비용·보상은 그 단계 지수로 나눔 → 같은 단계 안의 "몇 번 팔아야 사나"(=진행 속도)는 그대로.
   · 금액 크기로 단계 추정(costTier): 옛 승급액 150 · 8천 · 25만 · 2천만 기준.
   옛 세이브는 game.js migrateEcon()이 한 번 환산한다(S.econ). */
const PX = 0.55;
export const dUnit = p => p <= 1 ? p : Math.max(1, Math.round(Math.pow(p, PX)));
export const ECON_OLD = { metal: Object.fromEntries(METALS.map(m => [m.id, m.price])) };
const D_T = [0, 1, 2, 3, 4].map(t => Math.max(1, ...METALS.filter(m => m.stage === t).map(m => m.price / dUnit(m.price))));
const COST_ANCHOR = [150, 8000, 250000, 20000000, 1.6e9];
export function costTier(c) {
  if (c <= COST_ANCHOR[0]) return 0;
  for (let i = 1; i < COST_ANCHOR.length; i++) if (c <= COST_ANCHOR[i]) return i - 1 + Math.log(c / COST_ANCHOR[i - 1]) / Math.log(COST_ANCHOR[i] / COST_ANCHOR[i - 1]);
  return 4 + Math.log(c / COST_ANCHOR[4]) / Math.log(80);
}
/** 단계 t(소수 가능)의 물가 지수 */
export function priceIdx(t) {
  if (t <= 0) return 1;
  if (t >= 4) return D_T[4] * Math.pow(2, t - 4);
  const a = Math.floor(t), f = t - a;
  return D_T[a] * Math.pow(D_T[a + 1] / D_T[a], f);
}
/** 손으로 매긴 값처럼: 100 미만은 그대로, 1000 미만은 5 단위, 그 위는 유효숫자 2자리 */
export function niceGold(x) {
  if (x < 100) return Math.max(1, Math.round(x));
  if (x < 1000) return Math.round(x / 5) * 5;
  const p = Math.pow(10, Math.floor(Math.log10(x)) - 1);
  return Math.round(x / p) * p;
}
/** 옛 금액 c(비용·보상) → 새 금액. t: 그 금액이 속한 최소 단계(크기로도 단계를 추정해 더 큰 쪽) */
export const dCost = (c, t = 0) => c ? niceGold(c / priceIdx(Math.max(t, costTier(c)))) : 0;
/** 단계가 확실한 금액(보상 등): 그 단계 지수로만 나눔 */
export const dStage = (c, t) => c ? niceGold(c / priceIdx(t)) : 0;

for (const m of METALS) m.price = dUnit(m.price);
for (const g of GEMS) g.price = dUnit(g.price);
for (const k in LOOT) LOOT[k].price = dUnit(LOOT[k].price);
for (const b of BLUEPRINTS) b.cost = dCost(b.cost, b.stage);
STAGES.forEach((s, i) => { if (s.next) s.next.gold = dCost(s.next.gold, i); });
// 강화 레벨: 앞쪽(초반 진행에 쓰는 구간)은 옛 비율 그대로 환산, 그 뒤는 레벨당 증가율을 눌러
// 억·조 단위로 치솟던 꼬리를 자른다.
const flat = (f, st, L0, g) => l => l <= L0 ? dCost(f(l), st) : niceGold(dCost(f(L0), st) * Math.pow(g, l - L0));
for (const u of UPGRADES) u.cost = flat(u.cost, u.stage, 6, 1.45);
const BIZ_G = { manager: 1.6, route: 1.45, mineStar: 1.12, mineAbyss: 1.12 };
for (const u of BIZUP) u.cost = flat(u.cost, u.stage, 2, BIZ_G[u.k]);
for (const q of QUESTS) if (q.reward?.gold) q.reward.gold = dStage(q.reward.gold, q.stage);
for (const h of HUNTS) for (const f of h.foes) for (const d of f.drops) if (d.k === 'gold') d.n = d.n.map(x => Math.max(1, Math.round(x / priceIdx(h.stage))));
FEEL.splice(0, FEEL.length, { v: 300000, n: '성', u: '채' }, { v: 8000, n: '저택', u: '채' }, { v: 300, n: '군마', u: '마리' }, { v: 2, n: '빵', u: '덩이' });

/* ---------- 뜨임 색 (반제품 마무리 2공정, docs/plans/apprentice-finishing.md P2) ----------
   담금질한 쇠를 살짝 다시 데우면 겉의 산화막 색이 맑은 쇠 → 짚색 → 금빛 → 구릿빛 → 보라 → 청색 → 잿빛으로 흐른다.
   0..1 눈금(게이지 관·쇠 셰이더 js/equip/forgeitem.js 같은 흐름). 날붙이는 단단하게(짚색~금빛), 도구·갑주는 질기게(보라), 장신구는 청색 */
export const TEMPER = {
  marks: [[0.24, '짚색'], [0.38, '금빛'], [0.52, '구릿빛'], [0.67, '보라'], [0.8, '청색']],
  tgt: { dagger: 0.26, sword: 0.33, great: 0.38, rapier: 0.44, spear: 0.5, axe: 0.58, horseshoe: 0.66, shield: 0.66, helm: 0.66, armor: 0.68, gloves: 0.66, boots: 0.66, cloak: 0.66, ring: 0.8, neck: 0.8, earring: 0.8, crown: 0.8 },
  why: { edge: '단단한 날', tough: '질긴 쇠', blue: '푸른 빛깔' },
  edge: new Set(['dagger', 'sword', 'great', 'rapier', 'spear']),   // 청색까지 가면 날이 물러진다
  blue: 0.74,   // 이 너머 = 청색(날붙이엔 지나침)
};
