/* 마을 사람들 — story.js CAST 인물(대사는 모두 오리지널) + 이름 없는 마을 사람들. 배치·움직임은 js/town/maps.js */
import * as THREE from 'three';
import * as G from '../game.js';
import { REGULARS } from '../data.js';
import { height } from './terrain.js';

export const SKINS = ['#ffe2cc', '#f6d0b0', '#e8b890', '#c99a70', '#a8785a'];
export const LOOK = {
  dork: { female: false, hair: '#8a8a88', hairStyle: 'short', eye: '#6a4a30', skin: 2, top: '#8a6a4a', bottom: '#4a3a30', h: 1.68 },
  sera: { female: true, hair: '#3a2a20', hairStyle: 'ponytail', eye: '#3a6ab0', skin: 0, top: '#3f6ab0', bottom: '#2a3a5a', h: 1.66 },
  kael: { female: false, hair: '#2a2a3a', hairStyle: 'short', eye: '#7a4ac0', skin: 0, top: '#5a3a8a', bottom: '#2a2a3a', h: 1.78 },
  oswin: { female: false, hair: '#d0c8b0', hairStyle: 'short', eye: '#8a6a20', skin: 1, top: '#c08a20', bottom: '#5a4020', h: 1.7 },
};
for (const r of REGULARS) { const id = r.id.replace(/^r_/, ''); LOOK[id] = { ...r.look, top: { bram: '#8a5a3a', mia: '#3f5a80', luka: '#5a8a3a', dan: '#6a7a4a', gwen: '#b05a7a', hilda: '#4a6aa0' }[id] || '#8a7a6a', bottom: '#4a3a30', h: r.look.female ? 1.6 : 1.72 }; }

// 자리: [x, z, 거닐 반경, 보는 방향]
export const NPCS = [
  { id: 'dork', at: [6, -24], rad: 2.5, lines: [
    [['dork', '대장간 앞은 내가 지킨다. …고물 냄새 맡으러 오는 거지, 뭐.'], ['rine', '아저씨, 오늘도 쓸 만한 거 있어요?'], ['dork', '바위골 광산 쪽 광맥이 반짝이더라. 밤에 가면 보랏빛 돌이 섞여 나와.']],
    [['dork', '숲 나무는 베어도 다시 자라. 사람 마음도 그렇지.'], ['rine', '…아저씨 가끔 멋있는 말 하네요.']]] },
  { id: 'sera', at: [-40, 4], rad: 2, lines: [
    [['sera', '서문 너머는 개울가랑 광산이야. 슬라임 정도는 망치로 툭 치면 도망가.'], ['rine', '경비대장님은 순찰 안 가요?'], ['sera', '지금이 순찰 중이야. 경치 좋은 데서.']],
    [['sera', '비 오는 날엔 물고기가 잘 문다더라. 경비대 저녁 반찬 좀 부탁해.']]] },
  { id: 'mia', at: [41, -4], rad: 2, lines: [
    [['mia', '동문 밖은 햇살 들판이에요. 약초가 많아요.'], ['rine', '미아 씨도 꽃 좋아해요?'], ['mia', '…방패 닦을 때 옆에 두면 기분이 좋아져서요.']]] },
  { id: 'oswin', at: [-9, 11], rad: 1.5, lines: [
    [['oswin', '게시판에 새 의뢰가 붙었소. 길드는 언제나 일손이 필요하지.'], ['rine', '보수는 두둑하죠?'], ['oswin', '물론. 숫자는 거짓말을 안 하니까.']]] },
  { id: 'gwen', at: [12, -1], rad: 2.5, lines: [
    [['gwen', '여기 사과 좀 봐. 흥정 연습하기 딱 좋지?'], ['rine', '사과로 흥정 연습을요?'], ['gwen', '작은 것부터 깎아야 큰 것도 깎을 수 있어. 인생 교훈이야.']],
    [['gwen', '들판에서 꽃 따 오면 장터에서 꽤 쳐줘. 저녁엔 황금 잉어도 잡히고.']]] },
  { id: 'luka', at: [-24, 24], rad: 3, lines: [
    [['luka', '물소리 들으면서 쉬는 것도 모험가의 일이야.'], ['rine', '그냥 쉬는 거 아니고요?'], ['luka', '…전설은 쉬는 법도 알아야 하거든!']],
    [['luka', '호수 근처에서 게를 봤어. 집게가 꽤 매섭더라.']]] },
  { id: 'dan', at: [-3, 5], rad: 4, lines: [
    [['dan', '광장 나무 그늘이 제일 시원해요…!'], ['rine', '훈련은 끝났어요?'], ['dan', '오, 오늘은 쉬는 날이에요! 진짜로요!']]] },
  { id: 'bram', at: [24, -3], rad: 2, lines: [
    [['bram', '여관 맥주는 미지근하지만 사람은 따뜻하지.'], ['rine', '브람 씨 입에서 그런 말이 나오다니.'], ['bram', '…방금 건 못 들은 걸로 해라.']]] },
  { id: 'hilda', at: [-30, -5], rad: 1.5, lines: [
    [['hilda', '이 다리에서 보는 노을이 왕도보다 낫소.'], ['rine', '기사님도 노을 보세요?'], ['hilda', '기사도 사람이오. 가끔은 갑옷을 벗고 싶지.']]] },
  { id: 'kael', at: [9, -20], rad: 3, lines: [
    [['kael', '…구경하러 온 거다. 네 대장간 굴뚝 연기가 궁금해서.'], ['rine', '들어와서 차라도 마셔요.'], ['kael', '흥. …다음에.']]] },
];

