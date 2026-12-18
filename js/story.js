/* 이야기·퀘스트: 메인(장 단위, 단계 성장과 함께) + 서브(NPC 부탁, 골라 받기) + 미연시풍 대화창.
   기본은 자유 플레이. 퀘스트는 길잡이와 보상일 뿐 막지 않는다. 등장인물·대사는 모두 오리지널. */
import * as G from './game.js';
import { S, fmt, BP, GRADES, KINDS, STAGES, MT } from './game.js';
import { dStage } from './data.js';
import { SFX, pushScene, popScene } from './audio.js';
import { emoSrc } from './emoji.js';
import { needsIntro, playIntro } from './intro.js';

/* ---------- 등장인물 ---------- */
export const CAST = {
  rine:  { name: '리네', icon: '👩‍🔧', col: '#ff7a45', title: '떠돌이 대장장이' },
  dork:  { name: '도르크', icon: '🧔', col: '#9a7b62', title: '고물상 아저씨' },
  sera:  { name: '세라', icon: '💂‍♀️', col: '#3f6ab0', title: '골목 경비대장' },
  kael:  { name: '카엘', icon: '🤵', col: '#7a4ac0', title: '왕립 공방 장인' },
  oswin: { name: '오스윈', icon: '🧐', col: '#c08a20', title: '상인 길드장' },
  bram:  { name: '브람', icon: '🪓', col: '#8a5a3a', title: '용병' },
  mia:   { name: '미아', icon: '🛡️', col: '#3f5a80', title: '경비병' },
  luka:  { name: '루카', icon: '🎒', col: '#5a8a3a', title: '모험가' },
  dan:   { name: '단', icon: '🪖', col: '#6a7a4a', title: '신병' },
  gwen:  { name: '그웬', icon: '🏹', col: '#b05a7a', title: '흥정꾼' },
  hilda: { name: '힐다', icon: '⚜️', col: '#4a6aa0', title: '기사' },
};

/* ---------- 목표 종류 ----------
   make: 제작(kind/bp/minG/metal/uniq 조건) · sale: 판매(kind/minPrice) · hunt/mine/scav/boss/fold/spin/enh: 횟수
   rocks: 캔 바위 수 · enhLv: 강화 단계 최고치 · stage: 단계 도달(상태) · bp: 도안 보유(상태) */
const T = (o) => o;
export const CHAPTERS = [
  { stage: 0, title: '1장 · 녹슨 망치',
    intro: [['rine', '…쓰레기 더미에서 이런 게 나올 줄이야. 녹슬었는데도 손에 착 감겨.'], ['dork', '어이, 꼬마. 그 망치 버린 거 아니다. …뭐, 쓸 줄 안다면 가져가든가.'], ['rine', '쓸 줄 알아요. 우리 아버지가 대장장이였거든요.'], ['dork', '그럼 증명해 봐. 거기 쇠붙이로 하나 두드려서 팔아 와.']],
    steps: [T({ t: 'scav', n: 1, skip: true, auto: true, text: '🧺 고물 더미에서 쇠붙이 줍기' }), T({ t: 'make', n: 1, text: '🔨 아무 물건이나 하나 만들기' }), T({ t: 'sale', n: 1, text: '💰 오른쪽 손님 카드를 눌러 처음으로 팔기' }), T({ t: 'stage', n: 1, text: '🏠 골목 대장간 임대하기' })],
    outro: [['dork', '허, 진짜 대장간을 얻었구나. 비 새는 지붕이지만 네 화로다.'], ['rine', '고마워요, 도르크 아저씨! 이제 진짜 불을 지필 수 있어요!']],
    reward: { gold: 60, tix: 1 } },
  { stage: 1, title: '2장 · 골목의 불씨',
    intro: [['sera', '여기가 새로 연 대장간인가? 경비대 칼이 모자라서 말이야.'], ['rine', '칼이라면 자신 있어요! …아마도요.'], ['sera', '"아마도"는 전장에서 안 통해. 쓸 만한 걸 보여 주면 단골이 되지.']],
    steps: [T({ t: 'bp', bp: 'sword', n: 1, text: '📜 시장에서 장검 도안 사기' }), T({ t: 'make', n: 3, kind: 'weapon', minG: 1, text: '⚔️ 고급 이상 무기 3자루 만들기' }), T({ t: 'hunt', n: 1, text: '🏹 토벌 행군 다녀오기' }), T({ t: 'mine', n: 1, text: '⛏️ 광산 한 번 캐기' }),
      // 중반 길잡이(명장 시험까지 빈 시간 메우기) — 옛 세이브 단계 번호가 안 밀리게 시험 바로 앞에 붙인다
      T({ t: 'make', n: 1, kind: 'armor', text: '🛡️ 방어구 하나 만들어 보기 (방패·건틀릿·장화)' }), T({ t: 'make', n: 3, metal: 2, text: '🔩 강철로 물건 3점 만들기' }),
      T({ t: 'stage', n: 2, text: '👑 왕국 명장 시험 통과' })],
    outro: [['kael', '골목 출신이 명장 시험을 통과했다고? …운이 좋았겠지.'], ['rine', '운으로 세 번 연속 완벽하게 두드릴 수 있을까요?'], ['kael', '흥. 왕립 공방에서 다시 보자, 리네.']],
    reward: { gold: 2000, guard: 1 } },
  { stage: 2, title: '3장 · 왕실의 문장',
    intro: [['sera', '명장 간판 달았다며? 축하해. 그런데 왕립 공방 카엘이 네 얘길 하고 다니더라.'], ['rine', '무슨 얘기를요?'], ['sera', '"골목 망치는 오래 못 간다"고. 보여 줘, 오래 가는 망치.']],
    steps: [T({ t: 'make', n: 5, minG: 2, text: '💎 희귀 이상 5점 만들기' }), T({ t: 'fold', n: 1, text: '✦ 특별 공정(룬 각인) 성공하기' }), T({ t: 'enhLv', n: 5, text: '⚒️ 아무 장비나 +5 강화' }), T({ t: 'boss', n: 2, text: '👹 두목 2번 쓰러뜨리기' }), T({ t: 'stage', n: 3, text: '🏪 첫 지점 개점 허가' })],
    outro: [['kael', '+5 강화에 룬 각인까지… 인정하지. 넌 진짜다.'], ['rine', '언젠가 같이 두드릴 날도 오겠죠?'], ['kael', '…그 전에 네 지점이 몇 개나 될지 보자고.']],
    reward: { gold: 30000, tix: 3 } },
  { stage: 3, title: '4장 · 내 이름의 간판',
    intro: [['oswin', '리네 공방. 지점을 냈다고 들었소. 길드는 숫자를 보지.'], ['rine', '숫자라면 쇠가 말해 줄 거예요.'], ['oswin', '좋소. 지점 다섯, 그리고 영웅급 물건. 그럼 대륙 상단 자리를 내주겠소.']],
    steps: [T({ t: 'make', n: 3, minG: 3, text: '🟣 영웅 이상 3점 만들기' }), T({ t: 'make', n: 1, uniq: true, text: '✦ 유니크 소재 넣어 제작하기' }), T({ t: 'stage', n: 4, text: '🌍 대륙 상단 설립' })],
    outro: [['oswin', '이제 대륙의 쇠가 그대 손을 거치게 되었소.'], ['dork', '녹슨 망치 줍던 꼬마가… 허허, 오래 살고 볼 일이다.'], ['rine', '아직 끝 아니에요. 전설의 왕관이 남았거든요!']],
    reward: { gold: 1000000, tix: 5 } },
  { stage: 4, title: '5장 · 심연의 왕관',
    intro: [['rine', '심연석으로 왕관을… 아버지도 못 해 본 일이야.'], ['kael', '도와주러 온 건 아니다. 구경하러 왔지.'], ['rine', '그럼 옆에서 풀무나 밟아 줘요!']],
    steps: [T({ t: 'make', n: 1, bp: 'crown', metal: 5, minG: 4, text: '👑 심연석 왕관을 전설 이상으로' })],
    outro: [['kael', '…졌다. 깨끗하게.'], ['sera', '경비대 전원이 줄 서서 구경하러 왔어. 대단해, 리네.'], ['rine', '망치 하나로 여기까지 왔네. …그래도 화로는 안 꺼요. 내일도 두드릴 거니까!']],
    reward: { tix: 10 } },
];

export const SUBS = [
  { id: 's_bram', who: 'bram', stage: 0, title: '연습용 단검', ask: [['bram', '애송이들 가르칠 연습용 단검이 필요해. 두 자루면 된다.'], ['rine', '맡겨 주세요!']], step: T({ t: 'make', n: 2, bp: 'dagger', text: '🗡️ 단검 2자루 만들기' }), done: [['bram', '손에 잘 붙는군. 이건 고마움의 표시다.']], reward: { gold: 120, gems: { ruby: 1 } } },
  { id: 's_dork', who: 'dork', stage: 0, title: '고물 정리', ask: [['dork', '고물이 너무 쌓였어. 쓸 만한 거 골라 가져가라, 대신 좀 치워 주고.']], step: T({ t: 'scav', n: 3, text: '🧺 고물 뒤지기 3번' }), done: [['dork', '오, 바닥이 보이네! 이거 받아라, 룰렛 티켓이다.']], reward: { tix: 1, gold: 40 } },
  { id: 's_mia', who: 'mia', stage: 1, title: '순찰용 방패', ask: [['mia', '야간 순찰에 쓸 방패가 필요해요. 조금 좋은 걸로요.']], step: T({ t: 'make', n: 1, bp: 'shield', minG: 1, text: '🛡️ 고급 이상 방패 만들기' }), done: [['mia', '가볍고 단단해요! 다음 순찰이 기다려질 정도예요.']], reward: { gold: 600, guard: 1 } },
  { id: 's_luka', who: 'luka', stage: 1, title: '모험 준비', ask: [['luka', '같이 토벌 한 번 가 줄래? 길 좀 알려 주면 좋겠어.']], step: T({ t: 'hunt', n: 2, text: '🏹 토벌 행군 2번' }), done: [['luka', '덕분에 살았어! 다음엔 내가 앞장설게.']], reward: { tix: 2 } },
  { id: 's_dan', who: 'dan', stage: 1, title: '신병들의 첫 칼', ask: [['dan', '저희 분대 신병들이 칼을 사러 올 거예요. 잘 부탁드려요!']], step: T({ t: 'sale', n: 3, kind: 'weapon', text: '⚔️ 무기 3자루 팔기' }), done: [['dan', '다들 자랑하고 다녀요. 리네 대장간 칼이라고!']], reward: { gold: 800 } },
  { id: 's_gwen', who: 'gwen', stage: 1, title: '흥정 수업', ask: [['gwen', '물건은 좋은데 값을 너무 싸게 불러. 한 번 크게 받아 봐.']], step: T({ t: 'sale', n: 1, minPrice: 500, text: '💰 한 번에 500골드 이상 받기' }), done: [['gwen', '그렇지! 좋은 물건엔 좋은 값이 붙는 거야.']], reward: { gold: 500, tix: 1 } },
  // 2장 중반 부탁: 명성(minRep)이 쌓일 때마다 하나씩 들어온다 — 제작 관련 보상(각인 무늬·강철)과 명성 조금
  { id: 's_dork2', who: 'dork', stage: 1, minRep: 50, title: '아버지의 표식',
    ask: [['dork', '네 망치 손잡이 끝에 새겨진 거, 그거 아냐? 옛날 이 골목에 있던 대장장이 표식이다.'], ['rine', '…아버지 거예요. 저도 그 표식을 새길 만큼 잘 두드리고 싶어요.'], ['dork', '그럼 철로 제대로 된 거 하나 두드려 와 봐. 고급 이상으로.']],
    step: T({ t: 'make', n: 1, metal: 1, minG: 1, text: '🔨 철 이상으로 고급 물건 하나 만들기' }),
    done: [['dork', '…그래, 그 손놀림이다. 네 아버지도 꼭 그렇게 내려쳤지.'], ['rine', '이제 저도 이 표식을 새겨도 될까요?'], ['dork', '네 물건이니까. 새겨라.']], reward: { engr: '⚒', rep: 15 } },
  { id: 's_bram2', who: 'bram', stage: 1, minRep: 100, title: '훈련장 건틀릿',
    ask: [['bram', '훈련장 애송이들이 맨손으로 방패를 치다가 손등이 다 까졌어. 건틀릿 두 켤레 부탁한다.']],
    step: T({ t: 'make', n: 2, bp: 'gloves', text: '🧤 건틀릿 2개 만들기' }),
    done: [['bram', '손등이 멀쩡하다고 다들 난리다. 남는 강철 좀 가져가라.']], reward: { gold: 1000, mats: { steel: 6 }, rep: 15 } },
  { id: 's_mia2', who: 'mia', stage: 1, minRep: 150, title: '야간 순찰 장화',
    ask: [['mia', '밤 순찰을 돌면 자갈길에 발목이 남아나질 않아요. 튼튼한 장화 하나 부탁해요!']],
    step: T({ t: 'make', n: 1, bp: 'boots', minG: 1, text: '👢 고급 이상 철갑 장화 만들기' }),
    done: [['mia', '발소리부터 달라요! 순찰이 산책 같아졌어요.']], reward: { gold: 900, gems: { sapphire: 1 }, rep: 15 } },
  { id: 's_gwen2', who: 'gwen', stage: 1, minRep: 200, title: '장터의 큰손',
    ask: [['gwen', '장터에 외지 상인이 왔어. 보는 눈이 있으니 좋은 물건엔 크게 쓸 거야.'], ['rine', '좋은 물건이라면 자신 있어요.'], ['gwen', '그럼 값도 자신 있게 불러 봐.']],
    step: T({ t: 'sale', n: 1, minPrice: 800, text: '💰 한 번에 800골드 이상 받기' }),
    done: [['gwen', '봤지? 물건이 말을 하면 값은 따라와. 이 무늬, 장터 상인들이 좋아하더라.']], reward: { engr: '❖', gold: 600, rep: 20 } },
  { id: 's_sera2', who: 'sera', stage: 1, minRep: 240, title: '경비대 정기 납품',
    ask: [['sera', '경비대 무기고가 비었어. 다음 교대 전까지 무기 다섯 자루만 팔아 줘.']],
    step: T({ t: 'sale', n: 5, kind: 'weapon', text: '⚔️ 무기 5자루 팔기' }),
    done: [['sera', '무기고가 꽉 찼어. 명장 시험 볼 때 내 이름으로 추천서 써 줄게.']], reward: { gold: 1500, guard: 1, rep: 20 } },
  { id: 's_luka2', who: 'luka', stage: 1, minRep: 270, title: '첫 원정 준비',
    ask: [['luka', '다음 달에 처음으로 북쪽 원정에 가. 믿을 만한 도끼 한 자루만 만들어 줄래?']],
    step: T({ t: 'make', n: 1, bp: 'axe', minG: 1, text: '🪓 고급 이상 전투 도끼 만들기' }),
    done: [['luka', '이거면 눈보라도 쪼갤 수 있겠어! 다녀와서 이야기 들려줄게.'], ['rine', '도끼 날에 해 무늬 새겨 뒀어요. 길 잃지 말라고요.']], reward: { engr: '☀', tix: 1, rep: 25 } },
  { id: 's_hilda', who: 'hilda', stage: 2, title: '기사단 투구', ask: [['hilda', '기사단 신입 둘의 투구를 맡기고 싶소. 희귀 이상이어야 하오.']], step: T({ t: 'make', n: 2, bp: 'helm', minG: 2, text: '⛑️ 희귀 이상 투구 2개' }), done: [['hilda', '훌륭하오. 기사단 이름으로 감사드리오.']], reward: { gold: 15000, guard: 2 } },
  { id: 's_sera', who: 'sera', stage: 2, title: '광맥 조사', ask: [['sera', '광산 쪽에 수상한 소리가 난대. 캐면서 좀 살펴봐 줄래?']], step: T({ t: 'rocks', n: 40, text: '⛏️ 광산에서 바위 40개 깨기' }), done: [['sera', '별일 없었다니 다행이야. 이건 보고서 값.']], reward: { gems: { emerald: 2 }, gold: 3000 } },
  { id: 's_kael', who: 'kael', stage: 2, title: '카엘의 도전장', ask: [['kael', '+7 강화. 왕립 공방에서도 아무나 못 하지. 해 보겠나?'], ['rine', '받아들일게요!']], step: T({ t: 'enhLv', n: 7, text: '⚒️ 아무 장비나 +7 강화' }), done: [['kael', '…해냈군. 약속대로 공방 비축분을 나눠 주지.']], reward: { gold: 20000, tix: 3 } },
  { id: 's_oswin', who: 'oswin', stage: 3, title: '길드 견본품', ask: [['oswin', '길드 박람회에 걸 견본품 두 점. 영웅급이어야 하오.']], step: T({ t: 'make', n: 2, minG: 3, text: '🟣 영웅 이상 2점 만들기' }), done: [['oswin', '박람회 손님들이 줄을 섰소. 수익을 나누겠소.']], reward: { gold: 200000 } },
];
// 경제 디플레이션(data.js): 장·서브 보상과 '얼마 이상 받기' 조건을 그 단계 물가로 환산
for (const c of [...CHAPTERS, ...SUBS]) {
  if (c.reward?.gold) c.reward.gold = dStage(c.reward.gold, c.stage);
  for (const st of c.step ? [c.step] : c.steps || []) if (st.minPrice) { const np = dStage(st.minPrice, c.stage); st.text = st.text.replace(fmtPlain(st.minPrice), fmtPlain(np)); st.minPrice = np; }
}
function fmtPlain(n) { return String(n); }
export const SUB = Object.fromEntries(SUBS.map(s => [s.id, s]));
const SUB_MAX = 3;

/* ---------- 진행 판정 ---------- */
function match(st, t, v, x) {
  if (st.t !== t) return false;
  if (t === 'make') {
    if (!x) return false;
    if (st.kind && BP[x.bp].kind !== st.kind) return false;
    if (st.bp && x.bp !== st.bp) return false;
    if (st.minG != null && x.g < st.minG) return false;
    if (st.metal != null && MT[x.metal].tier < st.metal) return false;
    if (st.uniq && !x.uniq) return false;
  }
  if (t === 'sale') {
    if (st.kind && (!x || BP[x.bp].kind !== st.kind)) return false;
    if (st.minPrice && v < st.minPrice) return false;
  }
  return true;
}
const add = (st, cur, t, v) => t === 'enhLv' ? Math.max(cur, v) : t === 'rocks' ? cur + v : cur + 1;
function stateProg(st) {
  if (st.t === 'stage') return S.stage >= st.n ? st.n : 0;
  if (st.t === 'bp') return S.bps[st.bp] ? 1 : 0;
  return null;
}
export function progOf(st, prog) { const sp = stateProg(st); return Math.min(st.n, sp != null ? sp : prog || 0); }
export const mainCh = () => CHAPTERS[S.mq.ch];
export const mainStep = () => { const c = mainCh(); return c && c.steps[S.mq.step]; };

function onHook(t, v, x) {
  const ms = mainStep();
  if (ms && S.mq.started && match(ms, t, v, x)) S.mq.prog = add(ms, S.mq.prog || 0, t, v);
  // 순서를 앞질러 한 일(예: 고물을 안 뒤지고 바로 제작)도 뒤 단계 몫으로 기억해 둔다
  const c = mainCh();
  if (c && S.mq.started) for (let i = S.mq.step + 1; i < c.steps.length; i++) if (match(c.steps[i], t, v, x)) { const A = S.mq.ahead ||= {}; A[i] = add(c.steps[i], A[i] || 0, t, v); }
  for (const [id, a] of Object.entries(S.sq.act)) { const sb = SUB[id]; if (sb && match(sb.step, t, v, x)) a.prog = add(sb.step, a.prog || 0, t, v); }
  check();
}

/* ---------- 보상 ---------- */
function give(r) {
  const out = [];
  if (r.gold) { S.gold += r.gold; out.push(`💰 ${fmt(r.gold)}`); }
  if (r.tix) { S.tix = (S.tix || 0) + r.tix; out.push(`🎟️ 티켓 ${r.tix}`); }
  if (r.guard) { S.guard = (S.guard || 0) + r.guard; out.push(`📜 보호 주문서 ${r.guard}`); }
  if (r.gems) for (const [k, n] of Object.entries(r.gems)) { S.gems[k] = (S.gems[k] || 0) + n; out.push(`💎 ${G.GM[k].name} ×${n}`); }
  if (r.mats) for (const [k, n] of Object.entries(r.mats)) { S.mats[k] = (S.mats[k] || 0) + n; out.push(`⛓️ ${MT[k].name} ×${n}`); }
  if (r.engr) { unlockEngr(r.engr); out.push(`✒️ 새 각인 무늬 ${r.engr}`); }
  if (r.rep) { S.rep += r.rep; out.push(`⭐ 명성 ${r.rep}`); }
  G.save();
  return out.join(' · ');
}
export const rewardText = r => [r.gold ? `💰 ${fmt(r.gold)}` : '', r.tix ? `🎟️ ×${r.tix}` : '', r.guard ? `📜 ×${r.guard}` : '', ...(r.gems ? Object.entries(r.gems).map(([k, n]) => `💎 ${G.GM[k].name} ×${n}`) : []), ...(r.mats ? Object.entries(r.mats).map(([k, n]) => `⛓️ ${MT[k].name} ×${n}`) : []), r.engr ? `✒️ 각인 ${r.engr}` : '', r.rep ? `⭐ ${r.rep}` : ''].filter(Boolean).join(' ');
// 퀘스트로 얻는 각인 무늬: G.ENGRAVE 배열에 붙여 쇼케이스 각인 줄에 그대로 나온다(세이브 S.engrU)
function unlockEngr(sym) { const U = S.engrU ||= []; if (!U.includes(sym)) U.push(sym); if (!G.ENGRAVE.includes(sym)) G.ENGRAVE.push(sym); }

/* ---------- 상태 점검(주기) ---------- */
const queue = [];
let toast = () => {}, onChange = () => {};
function check() {
  // 메인: 해당 단계에 도달하면 장 시작
  const c = mainCh();
  if (c && !S.mq.started && S.stage >= c.stage) { S.mq.started = true; S.mq.step = 0; S.mq.prog = 0; S.mq.ahead = {}; queue.push({ lines: c.intro, head: c.title, sub: '메인 퀘스트 시작' }); onChange(); }
  if (c && S.mq.started) {
    let st = mainStep(), moved = false;
    // skip 단계(재료 줍기 같은 길잡이)는 뒤 단계를 이미 해냈으면 건너뛴 것으로 친다
    const laterDone = () => Object.entries(S.mq.ahead || {}).some(([i, p]) => +i > S.mq.step && p > 0) || (S.mq.ch === 0 && S.stats.crafted > 0);
    // auto 단계(1장 고물 줍기): 시작 재료로 바로 만들 수 있으니 첫 제작 앞을 막지 않게 조용히 넘긴다(고물 뒤지기는 도르크 서브 퀘스트로)
    while (st && (st.auto || progOf(st, S.mq.prog) >= st.n || (st.skip && laterDone()))) {
      if (!st.auto) { toast(`📖 메인 퀘스트 — ✔ ${st.text}`); SFX.good(); }
      S.mq.step++; moved = true; st = mainStep();
      const A = S.mq.ahead || {}; S.mq.prog = A[S.mq.step] || 0; delete A[S.mq.step];
    }
    if (!st) {
      const got = give(c.reward);
      queue.push({ lines: c.outro, head: c.title, sub: '완료!', reward: got });
      G.emitEv('equipQuest', { id: 'ch' + S.mq.ch, who: c.title });
      S.mq.ch++; S.mq.step = 0; S.mq.prog = 0; S.mq.ahead = {}; S.mq.started = false; moved = true;
      G.chron(`<b>[${c.title}]</b> 이야기를 마쳤다.`);
    }
    if (moved) onChange();
  }
  // 새로 들어온 부탁 알림(명성이 쌓여 열린 것 포함) — 한 번만
  const seen = S.sq.seen ||= {};
  const fresh = subsOpen().filter(sb => !seen[sb.id]);
  for (const sb of fresh) seen[sb.id] = 1;
  // 승급 직후처럼 한꺼번에 여럿 열리면 알림 한 장으로 묶는다
  if (fresh.length === 1) toast(`💌 새 부탁 — ${CAST[fresh[0].who].name}: ${fresh[0].title} <small>(퀘스트 목록에서 받기)</small>`);
  else if (fresh.length > 1) toast(`💌 새 부탁 ${fresh.length}건 — ${[...new Set(fresh.map(sb => CAST[sb.who].name))].join('·')} <small>(퀘스트 목록에서 받기)</small>`);
  // 서브
  for (const [id, a] of Object.entries(S.sq.act)) {
    const sb = SUB[id]; if (!sb) { delete S.sq.act[id]; continue; }
    if (progOf(sb.step, a.prog) >= sb.step.n) {
      delete S.sq.act[id]; S.sq.done[id] = 1;
      G.emitEv('equipQuest', { id, who: sb.title });
      const got = give(sb.reward);
      toast(`📗 서브 퀘스트 완료 — ${sb.title}`); SFX.coin(5);
      queue.push({ lines: sb.done, head: sb.title, sub: '서브 퀘스트 완료', reward: got }); onChange();
    }
  }
}
const subReady = s => S.stage > s.stage || (S.stage === s.stage && (s.minRep == null || S.rep >= s.minRep));
export function subsOpen() { return SUBS.filter(s => !S.sq.done[s.id] && !S.sq.act[s.id] && subReady(s)); }
export function acceptSub(id) {
  const sb = SUB[id]; if (!sb || S.sq.act[id] || S.sq.done[id]) return false;
  if (Object.keys(S.sq.act).length >= SUB_MAX) { toast(`서브 퀘스트는 동시에 ${SUB_MAX}개까지예요`); return false; }
  S.sq.act[id] = { prog: 0 }; G.save();
  queue.push({ lines: sb.ask, head: sb.title, sub: '서브 퀘스트 수락' });
  onChange(); check();
  return true;
}
export function dropSub(id) { delete S.sq.act[id]; G.save(); onChange(); }

/* ---------- 시작 ---------- */
export function initStory(opts) {
  toast = opts.toast; onChange = opts.onChange;
  // 예전 저장: 이미 지난 장은 건너뛴다(장은 단계를 넘어설 때 끝난다)
  while (CHAPTERS[S.mq.ch] && S.stage > CHAPTERS[S.mq.ch].stage) { S.mq.ch++; S.mq.step = 0; S.mq.prog = 0; S.mq.started = false; }
  for (const sym of S.engrU || []) if (!G.ENGRAVE.includes(sym)) G.ENGRAVE.push(sym);
  // 처음 켤 때 이미 열려 있던 부탁은 알림 없이 본 것으로(옛 세이브 알림 폭주 방지)
  const seen = S.sq.seen ||= {}; for (const sb of subsOpen()) seen[sb.id] = 1;
  G.qHooks.push(onHook);
  setInterval(() => { check(); pump(opts.canTalk); }, 400);
}
let talking = false;
async function pump(canTalk) {
  if (talking || !queue.length || !canTalk()) return;
  talking = true;
  const s = queue.shift();
  G.setHold(true);
  await talk(s.lines, s);
  G.setHold(false);
  talking = false;
}
export const isTalking = () => talking;

/* ---------- 미연시풍 대화창 ---------- */
/* 초상: assets/portraits/{id}.webp (애니 일러스트, 투명 배경). 파일이 없으면 이모지로 대신 */
const pCache = {};
function emojiPortrait(who) {
  { const s = emoSrc(CAST[who] ? CAST[who].icon : '🙂'); if (s) return s.replace('.webp', '@2x.webp'); }
  const c = CAST[who], cv = document.createElement('canvas'); cv.width = 320; cv.height = 360;
  const g = cv.getContext('2d');
  g.font = '230px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(c ? c.icon : '🙂', 160, 200);
  return cv.toDataURL();
}
export function portrait(who) { return CAST[who] ? 'assets/portraits/' + who + '.webp' : (pCache[who] ||= emojiPortrait(who)); }
export const portraitFallback = (img, who) => { img.onerror = null; img.src = pCache[who] ||= emojiPortrait(who); };
// 미리 불러 두기(대화 시작 때 깜빡임 방지)
export function preloadPortraits() { for (const k in CAST) { const i = new Image(); i.src = portrait(k); } }
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
/** lines: [[who, text], ...] → 클릭/Space로 넘김. 오른쪽 위 '건너뛰기' */
window.__pfb = portraitFallback;
export function talk(lines, meta = {}) {
  return new Promise(res => {
    pushScene('story');
    const box = document.createElement('div'); box.className = 'vn';
    const others = [...new Set(lines.map(l => l[0]).filter(w => w !== 'rine'))];
    const right = others[0] || null;
    box.innerHTML = `${meta.head ? `<div class="vnHead"><small>${esc(meta.sub || '')}</small><b>${esc(meta.head)}</b></div>` : ''}
      <div class="vnStage">
        <div class="vnP L" data-w="rine"><img src="${portrait('rine')}" onerror="__pfb(this,'rine')"></div>
        ${right ? `<div class="vnP R" data-w="${right}"><img src="${portrait(right)}" onerror="__pfb(this,'${right}')"></div>` : ''}
      </div>
      <div class="vnBox"><div class="vnName"></div><div class="vnText"></div><div class="vnRew"></div><i class="vnNext">▼</i></div>
      <button class="vnSkip">건너뛰기 ▶▶</button>`;
    document.body.appendChild(box);
    const nameEl = box.querySelector('.vnName'), textEl = box.querySelector('.vnText');
    let i = -1, typing = null, full = '';
    const show = () => {
      i++;
      if (i >= lines.length) {
        if (meta.reward && !box.dataset.rew) { box.dataset.rew = 1; i--; box.querySelector('.vnRew').innerHTML = `🎁 보상: ${esc(meta.reward)}`; box.querySelector('.vnRew').classList.add('on'); SFX.fanfare(); return; }
        return end();
      }
      const [who, text] = lines[i], c = CAST[who];
      if (needsIntro(who)) { i--; playIntro(who).then(show); return; } // 첫 등장 컷인 (js/intro.js)
      // 오른쪽 인물 교체
      if (who !== 'rine') { const r = box.querySelector('.vnP.R'); if (r && r.dataset.w !== who) { r.dataset.w = who; const im = r.querySelector('img'); im.onerror = () => portraitFallback(im, who); im.src = portrait(who); r.classList.remove('in'); void r.offsetWidth; r.classList.add('in'); } }
      box.querySelectorAll('.vnP').forEach(p => p.classList.toggle('on', p.dataset.w === who));
      nameEl.innerHTML = `<b>${esc(c.name)}</b><small>${esc(c.title)}</small>`; nameEl.style.setProperty('--c', c.col);
      full = text; let k = 0; textEl.textContent = '';
      clearInterval(typing);
      typing = setInterval(() => { k += 2; textEl.textContent = full.slice(0, k); if (k % 6 === 0) SFX.click(); if (k >= full.length) { clearInterval(typing); typing = null; } }, 28);
    };
    const next = () => { if (typing) { clearInterval(typing); typing = null; textEl.textContent = full; return; } show(); };
    const end = () => { clearInterval(typing); removeEventListener('keydown', key); popScene('story'); box.classList.add('out'); setTimeout(() => box.remove(), 250); res(); };
    const key = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); } else if (e.code === 'Escape') { e.preventDefault(); skip(); } };
    const skip = () => { if (meta.reward && !box.dataset.rew) { i = lines.length - 1; clearInterval(typing); typing = null; show(); } else end(); };
    box.addEventListener('click', e => { if (e.target.closest('.vnSkip')) { skip(); return; } next(); });
    addEventListener('keydown', key);
    show();
  });
}
