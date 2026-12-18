import { dCost, dUnit } from '../data.js';   // 경제 디플레이션 환산 (data.js도 import 없는 순수 데이터라 순환 없음)
/* =========================================================
   장비 비주얼 · 대장장이 망치 · 옷장 데이터 (순수 데이터 — game.js가 써도 순환 없음)
   의상은 전부 오리지널 디자인(이름·배색·구성). 3D 부품은 assets/equip/equip_kit.glb(CC0) + 코드로 만든 소품.
   ========================================================= */

/* ---------- 대장장이 망치 (도구) ----------
   win  : 단조 타이밍 판정 구간 배율(넓을수록 쉬움)   q : 최종 품질 +   luck : 등급 굴림 보너스
   model: equip_kit 부품 / c: [밝은, 중간, 어두운] 머리 색 / glow: 발광 / sheen: 테두리 광택
   src  : 얻는 곳 안내 (UI 힌트) */
export const HAMMERS = [
  { id: 'rusty',   name: '녹슨 망치',     icon: '🔨', model: 'h_claw',   c: ['#c4a689', '#8a6450', '#3f3128'], win: 1.0,  q: 0,    luck: 0,    tier: 0, src: '처음부터', desc: '쓰레기 더미에서 주운 망치. 녹슬었지만 손에 착 감긴다.' },
  { id: 'wood',    name: '도토리 나무망치', icon: '🔨', model: 'h_mallet', c: ['#e8c48a', '#b07a48', '#5a3a20'], wood: true, win: 1.05, q: 0.01, luck: 0, tier: 0, src: '🛒 시장 · 옷가게', desc: '말랑한 소리가 나는 나무망치. 실수해도 쇠가 덜 상한다.' },
  { id: 'iron',    name: '무쇠 망치',     icon: '🔨', model: 'h_claw',   c: ['#e3e6ea', '#8e959e', '#454a52'], win: 1.07, q: 0.02, luck: 0.01, tier: 1, src: '🧵 재봉·대장 작업대에서 제작', desc: '처음으로 내 손으로 벼린 망치. 무게 중심이 정직하다.' },
  { id: 'steel',   name: '강철 단조 망치', icon: '🔨', model: 'h_small',  c: ['#f2f7fc', '#9fb6cc', '#435870'], win: 1.11, q: 0.04, luck: 0.02, tier: 2, src: '📖 메인 퀘스트 2장 보상 · 제작', desc: '경비대 공방에서 쓰던 망치. 내려칠 때 맑게 운다.' },
  { id: 'silver',  name: '은빛 망치',     icon: '🔨', model: 'h_sledge', c: ['#ffffff', '#dce4ec', '#8693a5'], sheen: '#ffffff', win: 1.14, q: 0.06, luck: 0.04, tier: 3, src: '🌫️ 안개 늪 두목', desc: '늪의 마녀가 숨겨 두던 망치. 은은한 광택이 돈다.' },
  { id: 'mithril', name: '미스릴 망치',   icon: '🔨', model: 'h_sledge', c: ['#f0fbff', '#9ee6f2', '#3a7f9a'], sheen: '#bff6ff', glow: '#7fe6ff', win: 1.18, q: 0.08, luck: 0.06, tier: 4, src: '⭐ 세린의 특별 의뢰 · 🏔️ 서리 협곡 두목', desc: '깃털처럼 가볍고 별빛처럼 차갑다. 두드릴 때 푸른 잔광이 남는다.' },
  { id: 'star',    name: '별똥 망치',     icon: '🔨', model: 'h_double', c: ['#eaf2ff', '#7fa8ff', '#24409e'], glow: '#7fb0ff', win: 1.22, q: 0.1, luck: 0.08, tier: 5, src: '🏔️ 서리 협곡 두목 · 제작', desc: '하늘에서 떨어진 쇠로 만든 양날 망치.' },
  { id: 'sun',     name: '햇살 망치',     icon: '🔨', model: 'h_double_gold', c: ['#fff3b0', '#ffc93c', '#9a6a10'], sheen: '#fff6d0', glow: '#ffcc55', win: 1.25, q: 0.12, luck: 0.1, tier: 6, src: '📖 메인 퀘스트 4장 보상', desc: '대륙 상단의 문장을 새긴 황금빛 망치. 화로가 더 밝게 탄다.' },
  { id: 'abyss',   name: '심연 망치',     icon: '🔨', model: 'h_double', c: ['#e2c6ff', '#7a3fd0', '#230c45'], glow: '#b06bff', win: 1.28, q: 0.14, luck: 0.12, tier: 7, src: '🌀 심연의 문 두목', desc: '세상의 바닥에서 건져 올린 망치. 쇠가 먼저 고개를 숙인다.' },
];
export const HAM = Object.fromEntries(HAMMERS.map(h => [h.id, h]));

/* ---------- 재봉 재료 (data.js LOOT 에도 등록: 사냥·고물에서 나옴) ---------- */
export const CLOTH = {
  linen: { name: '삼베 천', icon: '🧵', price: 8 },
  wool: { name: '양털 뭉치', icon: '🧶', price: 30 },
  silk: { name: '비단 실', icon: '🪡', price: 220 },
  lace: { name: '레이스 리본', icon: '🎀', price: 900 },
  starsilk: { name: '별빛 실', icon: '💫', price: 5000 },
};

/* ---------- 머리 장식 (모자·핀) ----------
   model: equip_kit 부품 이름 또는 'proc:<종류>' (코드로 만든 오리지널 소품) */
export const HATS = [
  { id: 'ribbon',   name: '빨간 리본',     icon: '🎀', model: 'proc:ribbon', col: '#e8455a' },
  { id: 'flower',   name: '들꽃 머리핀',   icon: '🌼', model: 'acc_flower', col: '#f7d35a', side: true },
  { id: 'straw',    name: '밀짚모자',      icon: '👒', model: 'proc:straw', col: '#e8c76a' },
  { id: 'beret',    name: '화가의 베레모', icon: '🎨', model: 'proc:beret', col: '#c0453a' },
  { id: 'beanie',   name: '방울 털모자',   icon: '🧶', model: 'proc:beanie', col: '#e86a6a' },
  { id: 'headband', name: '프릴 머리띠',   icon: '🎀', model: 'proc:headband', col: '#ffffff' },
  { id: 'wreath',   name: '벚꽃 화관',     icon: '🌸', model: 'proc:wreath', col: '#ffb7c8' },
  { id: 'hood',     name: '골목 후드',     icon: '🧥', model: 'proc:hood', col: '#7a7e8a' },
  { id: 'knight',   name: '견습 기사 투구', icon: '⛑️', model: 'hat_knight' },
  { id: 'witch',    name: '별 고깔모자',   icon: '🧙', model: 'hat_witch' },
  { id: 'bear',     name: '곰돌이 모자',   icon: '🐻', model: 'hat_bear' },
  { id: 'miner',    name: '광부 헬멧',     icon: '⛏️', model: 'hat_miner' },
  { id: 'tiara',    name: '무도회 티아라', icon: '👑', model: 'c_tiara' },
];
export const HAT = Object.fromEntries(HATS.map(h => [h.id, h]));

/* ---------- 염료 (옷의 주색을 바꿈) ---------- */
export const DYES = [
  { id: 'sakura', name: '벚꽃 분홍', col: '#ff9eb8', price: 300 },
  { id: 'sky', name: '하늘 파랑', col: '#8cc8ff', price: 300 },
  { id: 'mint', name: '박하 초록', col: '#8ee0b8', price: 300 },
  { id: 'lemon', name: '레몬 노랑', col: '#ffe27a', price: 300 },
  { id: 'lavender', name: '라벤더', col: '#c4a8ff', price: 1200 },
  { id: 'cocoa', name: '코코아', col: '#9a6a4a', price: 1200 },
  { id: 'ink', name: '먹물 검정', col: '#3a3848', price: 5000 },
  { id: 'snow', name: '눈송이 흰색', col: '#fbf8f2', price: 5000 },
];
export const DYE = Object.fromEntries(DYES.map(d => [d.id, d]));

/* ---------- 의상 ----------
   pal  : 절차 모델/GLB 폴백 재색 (top 상의 · sleeve 소매 · bottom 하의 · legs 스타킹 · boots 신발 · apron 앞치마(null=없음) · trim 장식)
   hat  : 같이 들어 있는 머리 장식 (입으면 자동, 따로 벗을 수 있음)
   acc  : 몸에 붙는 소품 [{ model, at:'back'|'chest'|'waist', col }]  (equip_kit 부품 또는 proc:)
   src  : { type:'default'|'craft'|'quest'|'drop'|'shop', ... } — 잠긴 실루엣의 얻는 법 힌트
   look : VRM/GLB 저작 규약용 메모 (js/equip/README.md) */
export const OUTFITS = [
  { id: 'apron', name: '대장간 앞치마 원피스', icon: '👕', stage: 0,
    pal: { top: '#f6f0e6', sleeve: '#ffe2cc', bottom: '#3d4b6e', legs: '#3d4b6e', boots: '#6a4028', apron: '#8a5232', trim: '#ffd166' },
    src: { type: 'default', hint: '리네의 첫 옷' }, desc: '불티 자국이 훈장처럼 남은 작업용 원피스. 주머니가 일곱 개다.' },
  { id: 'meadow', name: '들꽃 농장 멜빵치마', icon: '👒', stage: 0, hat: 'straw',
    pal: { top: '#fff7e0', sleeve: '#fff7e0', bottom: '#7a9a4a', legs: '#f6efe0', boots: '#8a5a32', apron: null, trim: '#e06a8a' },
    acc: [{ model: 'proc:suspenders', at: 'chest', col: '#7a9a4a' }],
    src: { type: 'quest', quest: 'q_barg', hint: '⭐ 늙은 농부 바르그의 의뢰' }, desc: '바르그 할아버지네 손녀가 입던 옷. 주머니에서 들꽃 냄새가 난다.' },
  { id: 'alley', name: '골목 탐험 후드', icon: '🧥', stage: 0, hat: 'hood',
    pal: { top: '#8a8e9a', sleeve: '#8a8e9a', bottom: '#4a4e5a', legs: '#3a3e4a', boots: '#4a3a30', apron: null, trim: '#ffcf5a' },
    acc: [{ model: 'proc:scarf', at: 'chest', col: '#ffcf5a' }],
    src: { type: 'drop', hunt: 'sewer', hint: '🕳️ 골목 하수구 두목' }, desc: '쥐 대장이 모아 둔 보물 더미 속에 곱게 개켜져 있었다.' },
  { id: 'maid', name: '가게 메이드 유니폼', icon: '👗', stage: 1, hat: 'headband',
    pal: { top: '#3a3448', sleeve: '#3a3448', bottom: '#3a3448', legs: '#fbf8f2', boots: '#2a2028', apron: '#fbf8f2', trim: '#ffffff' },
    acc: [{ model: 'proc:bow', at: 'back', col: '#fbf8f2' }],
    src: { type: 'craft', hint: '🧵 재봉: 삼베 천 + 레이스' }, desc: '손님 맞이용 제복. 등 뒤 커다란 리본이 걸을 때마다 통통 튄다.' },
  { id: 'ranger', name: '숲길 모험가 세트', icon: '🎒', stage: 1, hat: 'ribbon',
    pal: { top: '#5a8a5a', sleeve: '#e8dcc0', bottom: '#6a4a30', legs: '#4a3a2a', boots: '#5a3a22', apron: null, trim: '#e8c46a' },
    acc: [{ model: 'cape_ranger', at: 'back', col: '#4a7a4a' }, { model: 'proc:belt', at: 'waist', col: '#6a4226' }],
    src: { type: 'drop', hunt: 'forest', hint: '🌲 뒷산 숲 두목 (늑대 우두머리)' }, desc: '바람막이 망토와 가죽 허리띠. 숲길에서 길을 잃지 않는다는 소문.' },
  { id: 'miner', name: '광부 작업복', icon: '⛏️', stage: 1, hat: 'miner',
    pal: { top: '#d8a040', sleeve: '#d8a040', bottom: '#4a5a6a', legs: '#4a5a6a', boots: '#5a4030', apron: null, trim: '#3a3a3a' },
    acc: [{ model: 'proc:belt', at: 'waist', col: '#3a2a20' }],
    src: { type: 'craft', hint: '🧵 재봉: 짐승 가죽 + 삼베 천 + 철' }, desc: '튼튼한 겉옷과 불 켜지는 헬멧. 갱도가 덜 무섭다.' },
  { id: 'knight', name: '견습 기사 제복', icon: '🛡️', stage: 1, hat: 'knight',
    pal: { top: '#3f5a9a', sleeve: '#c8d2de', bottom: '#2f3f6a', legs: '#c8d2de', boots: '#3a3a4a', apron: null, trim: '#ffd166' },
    acc: [{ model: 'cape_knight', at: 'back', col: '#3f5a9a' }],
    src: { type: 'quest', quest: 'q_dora', hint: '⭐ 국경 경비대장 도라의 의뢰' }, desc: '경비대 견습생 제복을 리네 몸에 맞춰 줄였다. 망토가 제법 근사하다.' },
  { id: 'festival', name: '불꽃놀이 축제 드레스', icon: '👘', stage: 1, hat: 'flower',
    pal: { top: '#2f4a8a', sleeve: '#2f4a8a', bottom: '#2f4a8a', legs: '#f6efe0', boots: '#a05030', apron: null, trim: '#ff9eb8' },
    acc: [{ model: 'proc:obi', at: 'waist', col: '#ff9eb8' }, { model: 'proc:bow', at: 'back', col: '#ff9eb8' }],
    src: { type: 'shop', price: 2400, hint: '🛒 시장 · 옷가게' }, desc: '여름밤 불꽃놀이에 입는 넓은 소매 드레스. 허리띠 매듭은 리네가 직접 묶었다.' },
  { id: 'bear', name: '곰돌이 잠옷', icon: '🐻', stage: 0, hat: 'bear',
    pal: { top: '#b0805a', sleeve: '#b0805a', bottom: '#b0805a', legs: '#b0805a', boots: '#f0e0c8', apron: null, trim: '#f0e0c8' },
    src: { type: 'shop', price: 900, hint: '🛒 시장 · 옷가게' }, desc: '화로 앞에서 졸 때 입는 폭신한 잠옷. 고양이가 제일 좋아한다.' },
  { id: 'spring', name: '벚꽃 봄나들이 원피스', icon: '🌸', stage: 1, hat: 'wreath',
    pal: { top: '#ffd6e0', sleeve: '#ffffff', bottom: '#ffb7c8', legs: '#ffffff', boots: '#c87a8a', apron: null, trim: '#ffffff' },
    acc: [{ model: 'proc:bow', at: 'chest', col: '#ff8aa8' }],
    src: { type: 'craft', hint: '🧵 재봉: 비단 실 + 레이스' }, desc: '꽃잎 색 치마가 바람에 살랑인다. 만들다 손가락을 세 번 찔렸다.' },
  { id: 'winter', name: '눈꽃 겨울 코트', icon: '🧥', stage: 2, hat: 'beanie',
    pal: { top: '#fbf3e4', sleeve: '#fbf3e4', bottom: '#c84a4a', legs: '#6a4a4a', boots: '#8a5a3a', apron: null, trim: '#c84a4a' },
    acc: [{ model: 'proc:scarf', at: 'chest', col: '#d84a4a' }],
    src: { type: 'drop', hunt: 'frost', hint: '🏔️ 서리 협곡 두목 (와이번)' }, desc: '서리 협곡에서도 끄떡없는 털안감 코트. 단추가 눈송이 모양이다.' },
  { id: 'artist', name: '공방 화가 작업복', icon: '🎨', stage: 2, hat: 'beret',
    pal: { top: '#fbf8f2', sleeve: '#fbf8f2', bottom: '#4a5a8a', legs: '#4a5a8a', boots: '#5a4030', apron: '#c8a070', trim: '#c0453a' },
    src: { type: 'shop', price: 18000, hint: '🛒 시장 · 옷가게' }, desc: '도안을 그릴 때 입는 옷. 물감 얼룩이 조금씩 늘어 간다.' },
  { id: 'witch', name: '별빛 마법학도 로브', icon: '🧙', stage: 2, hat: 'witch',
    pal: { top: '#2a2a5a', sleeve: '#2a2a5a', bottom: '#3a2a6a', legs: '#2a2a3a', boots: '#3a2a3a', apron: null, trim: '#ffd166' },
    acc: [{ model: 'cape_mage', at: 'back', col: '#2a2a5a' }],
    src: { type: 'drop', hunt: 'swamp', hint: '🌫️ 안개 늪 두목 (늪의 마녀)' }, desc: '늪의 마녀가 젊을 적 입던 로브. 별 자수가 밤에 희미하게 빛난다.' },
  { id: 'master', name: '명장의 가죽 작업복', icon: '⚒️', stage: 2,
    pal: { top: '#e8dcc0', sleeve: '#e8dcc0', bottom: '#3a2a20', legs: '#3a2a20', boots: '#2a1a12', apron: '#4a2a18', trim: '#e8b64a' },
    acc: [{ model: 'proc:belt', at: 'waist', col: '#2a1a12' }],
    src: { type: 'craft', hint: '🧵 재봉: 짐승 가죽 + 송곳니 + 은' }, desc: '왕국 명장 시험에 합격한 대장장이만 걸칠 수 있는 두꺼운 가죽 앞치마.' },
  { id: 'royal', name: '왕실 무도회 드레스', icon: '👑', stage: 4, hat: 'tiara',
    pal: { top: '#6a3aa8', sleeve: '#fbf3e4', bottom: '#7a4ab8', legs: '#fbf3e4', boots: '#ffd166', apron: null, trim: '#ffd166' },
    acc: [{ model: 'cape_mage', at: 'back', col: '#8a5ad8' }, { model: 'proc:bow', at: 'chest', col: '#ffd166' }],
    src: { type: 'quest', quest: 'q_orin', hint: '⭐ 왕자 오린의 의뢰 (대관식)' }, desc: '대관식 무도회에 초대받은 대장장이. 망치 대신 부채를 들어 볼까?' },
  { id: 'abyss', name: '심연의 밤 드레스', icon: '🌑', stage: 4,
    pal: { top: '#1e1430', sleeve: '#1e1430', bottom: '#2a1a48', legs: '#1e1430', boots: '#120a1e', apron: null, trim: '#b06bff', glow: '#b06bff' },
    acc: [{ model: 'cape_knight', at: 'back', col: '#2a1a48' }],
    src: { type: 'drop', hunt: 'abyss', hint: '🌀 심연의 문 두목 (고대 비룡)' }, desc: '밤하늘 조각을 잘라 만든 드레스. 옷자락 끝에서 보랏빛 불티가 인다.' },
];
export const OUTFIT = Object.fromEntries(OUTFITS.map(o => [o.id, o]));

/* ---------- 재봉 · 대장 작업대 제작법 ----------
   cost: 재료 키 → 개수 (금속은 S.mats, 사냥 전리품·천은 S.loot, gold는 골드) */
export const TAILOR = [
  { type: 'hat', id: 'ribbon', stage: 0, cost: { linen: 3, gold: 30 } },
  { type: 'outfit', id: 'maid', stage: 1, cost: { linen: 12, lace: 2, gold: 600 } },
  { type: 'outfit', id: 'miner', stage: 1, cost: { hide: 6, linen: 8, iron: 10, gold: 400 } },
  { type: 'hat', id: 'beret', stage: 1, cost: { wool: 4, gold: 300 } },
  { type: 'outfit', id: 'spring', stage: 1, cost: { silk: 4, lace: 2, linen: 6, gold: 1500 } },
  { type: 'hat', id: 'wreath', stage: 1, cost: { silk: 2, linen: 4, gold: 500 } },
  { type: 'outfit', id: 'master', stage: 2, cost: { hide: 20, fang: 8, silver: 6, gold: 12000 } },
  { type: 'hammer', id: 'iron', stage: 1, cost: { iron: 18, hide: 2, gold: 200 } },
  { type: 'hammer', id: 'steel', stage: 1, cost: { steel: 24, hide: 4, gold: 1500 } },
  { type: 'hammer', id: 'star', stage: 3, cost: { star: 30, scale: 2, gold: 400000 } },
];

/* ---------- 옷가게 (시장 탭) ---------- */
export const OUTFIT_SHOP = [
  { type: 'outfit', id: 'bear', price: 900, stage: 0 },
  { type: 'hammer', id: 'wood', price: 150, stage: 0 },
  { type: 'hat', id: 'flower', price: 200, stage: 0 },
  { type: 'outfit', id: 'festival', price: 2400, stage: 1 },
  { type: 'hat', id: 'beanie', price: 800, stage: 1 },
  { type: 'outfit', id: 'artist', price: 18000, stage: 2 },
];

/* ---------- 퀘스트 보상 (특별 의뢰 QUESTS id · 메인 장 번호 'ch<n>' · 서브 SUBS id) ---------- */
export const QUEST_REWARDS = {
  q_barg: [{ type: 'outfit', id: 'meadow' }],
  q_dora: [{ type: 'outfit', id: 'knight' }],
  q_serin: [{ type: 'hammer', id: 'mithril' }],
  q_orin: [{ type: 'outfit', id: 'royal' }],
  ch1: [{ type: 'hammer', id: 'steel' }],
  ch3: [{ type: 'hammer', id: 'sun' }],
  s_dork: [{ type: 'hat', id: 'ribbon' }],
  s_luka: [{ type: 'cloth', id: 'linen', n: 6 }],
  s_hilda: [{ type: 'hat', id: 'knight' }],
};

/* ---------- 두목 전리품 (사냥터 id 기준) ----------
   { type:'outfit'|'hammer'|'hat'|'cloth', id, p:확률, boss:true(두목만), n:[a,b](천) } */
export const EQUIP_DROPS = {
  sewer: [{ type: 'outfit', id: 'alley', p: 0.35, boss: true }, { type: 'cloth', id: 'linen', p: 0.7, n: [1, 3] }],
  forest: [{ type: 'outfit', id: 'ranger', p: 0.3, boss: true }, { type: 'hammer', id: 'iron', p: 0.12, boss: true }, { type: 'cloth', id: 'wool', p: 0.5, n: [1, 2] }, { type: 'cloth', id: 'linen', p: 0.5, n: [1, 3] }],
  mine: [{ type: 'hammer', id: 'steel', p: 0.15, boss: true }, { type: 'hat', id: 'miner', p: 0.25, boss: true }, { type: 'cloth', id: 'linen', p: 0.6, n: [2, 4] }],
  swamp: [{ type: 'outfit', id: 'witch', p: 0.3, boss: true }, { type: 'hammer', id: 'silver', p: 0.18, boss: true }, { type: 'cloth', id: 'silk', p: 0.5, n: [1, 2] }, { type: 'cloth', id: 'lace', p: 0.25, n: [1, 1] }],
  frost: [{ type: 'outfit', id: 'winter', p: 0.3, boss: true }, { type: 'hammer', id: 'mithril', p: 0.12, boss: true }, { type: 'hammer', id: 'star', p: 0.1, boss: true }, { type: 'cloth', id: 'wool', p: 0.7, n: [2, 4] }, { type: 'cloth', id: 'lace', p: 0.35, n: [1, 2] }],
  abyss: [{ type: 'outfit', id: 'abyss', p: 0.3, boss: true }, { type: 'hammer', id: 'abyss', p: 0.15, boss: true }, { type: 'cloth', id: 'starsilk', p: 0.5, n: [1, 2] }],
};

/* ---------- 세이브 ---------- */
export function freshWardrobe() {
  return { own: { apron: 1 }, outfit: 'apron', hats: {}, hat: null, dyes: {}, dye: null, hams: { rusty: 1 }, ham: 'rusty', seen: {}, accs: {}, acc: null, setBp: {}, setDone: {}, titles: {}, title: null };
}
/** 예전 세이브(옷장 없음)·부분 세이브를 채워 넣는다 */
export function migrateWardrobe(w) {
  const f = freshWardrobe();
  if (!w || typeof w !== 'object') return f;
  const out = { ...f, ...w, own: { ...f.own, ...w.own }, hats: { ...w.hats }, dyes: { ...w.dyes }, hams: { ...f.hams, ...w.hams }, seen: { ...w.seen }, accs: { ...w.accs }, setBp: { ...w.setBp }, setDone: { ...w.setDone }, titles: { ...w.titles } };
  if (!OUTFIT[out.outfit] || !out.own[out.outfit]) out.outfit = 'apron';
  if (out.hat && !HAT[out.hat]) out.hat = null;
  if (out.dye && !DYE[out.dye]) out.dye = null;
  if (!HAM[out.ham] || !out.hams[out.ham]) out.ham = 'rusty';
  return out;
}
/** 장착한 망치의 단조 보너스 (game.js / main.js 가 씀) */
export function hammerOf(S) { return HAM[S?.wardrobe?.ham] || HAM.rusty; }

/* ---------- 경제 디플레이션 (js/data.js 참고): 골드 값만 그 단계 물가로 환산 ---------- */
for (const k in CLOTH) CLOTH[k].price = dUnit(CLOTH[k].price);
for (const d of DYES) d.price = dCost(d.price, 0);
for (const r of TAILOR) if (r.cost.gold) r.cost.gold = dCost(r.cost.gold, r.stage);
for (const x of OUTFIT_SHOP) x.price = dCost(x.price, x.stage);
for (const o of OUTFITS) if (o.src?.type === 'shop' && o.src.price) o.src.price = OUTFIT_SHOP.find(x => x.id === o.id)?.price ?? dCost(o.src.price, 0);
