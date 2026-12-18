/* 캐릭터 등장 연출 (애니/미연시풍 "첫 등장 컷인")
   이름 있는 인물이 처음 나오면: 클로즈업 3D(VRM 포즈+표정) + 이름 카드 슬램 + 사선·집중선 + 짧은 음성.
   약 3초, 탭/클릭/키로 건너뛰기. 한 번 본 인물은 S.introSeen에 저장, 도감에서 다시 보기.
   훅: story.js talk()(대사 화자 첫 등장) · main.js custIn(단골·특별 손님 첫 방문) */
import * as THREE from 'three';
import * as G from './game.js';
import { CH, buildCharPerson, charPending, whenChar, hasChar } from './chars.js';
import { SFX, AUDIO } from './audio.js';

/* key: 이름표 키(CAST·단골·의뢰 손님). model = assets/chars VRM 이름, clip = UAL 클립, at = 클립 정지 지점(0~1, null이면 계속 재생)
   mood = VRM 표정, side = 캐릭터 위치 'R'|'L', pt = 초상 있음(assets/portraits/{key}.webp) */
export const PROFILES = {
  rine:  { name: '리네',   en: 'RINE',  title: '떠돌이 대장장이',   tag: '망치 하나로 여기까지',  col: '#ff7a45', model: 'rine',  clip: null, base: 'idle', mood: null, pt: 1,
    hammer: true, arm: { R: [[-0.85, -0.35, 0.4], [-0.65, 0.72, 0.1]] }, cam: [1.22, 0.1], ex: { happy: 0.4, aa: 0.35 } },   // 장착 망치를 어깨에 걸치고 씩 웃기
  dork:  { name: '도르크', en: 'DORK',  title: '고물상 아저씨',     tag: '녹슨 것에도 쓸모가 있다', col: '#9a7b62', model: 'dork',  clip: 'Idle_Talking_Loop', at: null, base: 'wait', mood: 'relaxed', pt: 1 },
  sera:  { name: '세라',   en: 'SERA',  title: '골목 경비대장',     tag: '전장엔 "아마도"가 없다', col: '#3f6ab0', model: 'sera',  clip: 'Sword_Attack', at: 0.5, base: 'idle', mood: 'angry', pt: 1 },
  kael:  { name: '카엘',   en: 'KAEL',  title: '왕립 공방 장인',     tag: '자존심 높은 라이벌',     col: '#7a4ac0', model: 'kael',  clip: 'Idle_FoldArms_Loop', at: null, base: 'wait', mood: 'angry', pt: 1 },
  oswin: { name: '오스윈', en: 'OSWIN', title: '상인 길드장',       tag: '길드는 숫자를 본다',     col: '#c08a20', model: 'oswin', clip: 'Idle_FoldArms_Loop', at: null, base: 'wait', mood: 'relaxed', pt: 1 },
  bram:  { name: '브람',   en: 'BRAM',  title: '호탕한 용병',       tag: '마음에 들면 후하게',     col: '#8a5a3a', model: 'bram',  clip: 'Melee_Hook', at: 0.45, base: 'idle', mood: 'happy', pt: 1 },
  mia:   { name: '미아',   en: 'MIA',   title: '완벽주의 경비병',   tag: '이음새부터 본다',        col: '#3f5a80', model: 'mia',   clip: 'Idle_FoldArms_Loop', at: null, base: 'wait', mood: 'relaxed', pt: 1 },
  luka:  { name: '루카',   en: 'LUKA',  title: '자칭 전설의 모험가', tag: '허세 반, 용기 반',        col: '#5a8a3a', model: 'luka',  clip: 'Sword_Regular_A', at: 0.55, base: 'idle', mood: 'happy', pt: 1 },
  dan:   { name: '단',     en: 'DAN',   title: '수줍은 신병',       tag: '언젠가 기사가 될 소년',  col: '#6a7a4a', model: 'dan',   clip: 'Yes', at: 0.5, base: 'idle', mood: 'surprised', pt: 1 },
  gwen:  { name: '그웬',   en: 'GWEN',  title: '흥정꾼 사냥꾼',     tag: '값은 깎는 맛이지',       col: '#b05a7a', model: 'gwen',  clip: 'Spell_Simple_Shoot', at: 0.5, base: 'idle', mood: 'happy', pt: 1 },
  hilda: { name: '힐다',   en: 'HILDA', title: '정직한 기사',       tag: '세금 한 푼도 허투루 않는다', col: '#4a6aa0', model: 'hilda', clip: 'Sword_Attack', at: 0.5, base: 'idle', mood: 'relaxed', pt: 1 },
  teo:   { name: '테오',   en: 'TEO',   title: '견습 기사',         tag: '내일은 첫 수련',         col: '#e0913a', model: 'wanderer', clip: 'Yes', at: 0.5, base: 'idle', mood: 'happy' },
  dora:  { name: '도라',   en: 'DORA',  title: '국경 경비대장',     tag: '국경의 방패',            col: '#4f7f9a', model: 'guard', clip: 'Sword_Regular_A', at: 0.55, base: 'idle', mood: 'angry' },
  barg:  { name: '바르그', en: 'BARG',  title: '늙은 농부',         tag: '마지막 경주를 위해',     col: '#8a9a3a', model: 'farmer', clip: 'Idle_Talking_Loop', at: null, base: 'idle', mood: 'relaxed' },
  serin: { name: '세린',   en: 'SERIN', title: '은빛 기사단장',     tag: '기사단의 명예',          col: '#7a9ac8', model: 'knight', clip: 'Sword_Attack', at: 0.5, base: 'idle', mood: 'relaxed' },
  elba:  { name: '엘바',   en: 'ELBA',  title: '왕실 집사',         tag: '왕자님의 그림자',        col: '#6a2f8a', model: 'noble', clip: 'Idle_FoldArms_Loop', at: null, base: 'wait', mood: 'relaxed' },
  kas:   { name: '카스',   en: 'KAS',   title: '방랑 용사',         tag: '네 번째 도전',           col: '#3a7a8a', model: 'adventurer', clip: 'Melee_Hook', at: 0.45, base: 'idle', mood: 'angry' },
  orin:  { name: '오린',   en: 'ORIN',  title: '왕자',              tag: '대륙이 기억할 왕관',     col: '#c0304a', model: 'prince', clip: 'Idle_Talking_Loop', at: null, base: 'idle', mood: 'relaxed' },
};
// 단골·특별 손님 id → 이름표 키
const CUST_KEY = { r_bram: 'bram', r_mia: 'mia', r_luka: 'luka', r_dan: 'dan', r_gwen: 'gwen', r_hilda: 'hilda',
  q_teo: 'teo', q_dora: 'dora', q_barg: 'barg', q_serin: 'serin', q_elba: 'elba', q_kas: 'kas', q_orin: 'orin' };
// 음성 대사(자막). 파일: assets/voice/{key}.mp3 (CREDITS.md)
const LINES = {
  rine: '화로에 불 지펴요! 리네, 갑니다!', dork: '허허, 쓸 만한 고물이로구나.', sera: '경비대장 세라. 실력을 보여 줘.',
  kael: '흥. 왕립 공방의 카엘이다.', oswin: '길드는, 숫자를 보지요.', bram: '하하! 솜씨 좀 볼까?', mia: '이음새부터, 볼게요.',
  luka: '전설의 모험가, 루카님이시다!', dan: '저, 저기! 잘 부탁드려요!', gwen: '값은 깎는 맛이지, 안 그래?', hilda: '기사 힐다. 정직하게 갑시다.',
  teo: '저 첫 수련 나가요! 테오예요!', dora: '국경은, 제가 지킵니다.', barg: '한 번쯤은, 이기게 해 주고 싶소.', serin: '은빛 기사단의 명예를 걸고!',
  elba: '왕자님을, 부탁드립니다.', kas: '이번엔, 부러지지 않아.', orin: '대륙이 기억할 왕관을.',
};

const seen = () => (G.S.introSeen ||= {});
export const keyOfCustomer = c => c && (CUST_KEY[c.reg] || CUST_KEY[c.quest]) || null;
export const needsIntro = key => !!PROFILES[key] && !seen()[key];
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/* ---------- 3D 클로즈업 (전용 투명 캔버스) ---------- */
let R3 = null;
function stage3d() {
  if (R3) return R3;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a6a5a, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1.2, 2.2, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 2.4); rim.position.set(1.8, 1.6, -1.6); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  return (R3 = { renderer, scene, cam, rim });
}
async function makeActor(p) {
  if (!p.model || !CH.vrmNames?.has(p.model)) return null;
  if (charPending(p.model)) await whenChar(p.model, 3500);
  if (!hasChar(p.model)) return null;
  try { return buildCharPerson(p.model, { height: CH.meta[p.model]?.height || 1.65 }); } catch (e) { return null; }
}

/* ---------- 재생 (직렬 큐) ---------- */
let chain = Promise.resolve(), active = false;
export const isPlaying = () => active;
/** 처음이면 연출 후 resolve, 이미 봤으면 바로 resolve. force = 다시 보기 */
export function playIntro(key, { force = false } = {}) {
  if (!PROFILES[key] || (!force && seen()[key])) return Promise.resolve(false);
  if (!force) { seen()[key] = 1; G.save(); }
  return (chain = chain.then(() => run(key, force)).catch(e => console.warn('[intro]', e)));
}
export function introForCustomer(c, delay = 1400) {
  const k = keyOfCustomer(c);
  if (k && needsIntro(k)) setTimeout(() => playIntro(k), delay);
}

const DUR = 3.2;
// 제작 창·쇼케이스(모달)·미니게임·단조 집중 중엔 컷인을 미룬다 (ui.js focusOpen과 같은 조건, 강제 재생=도감 다시 보기는 예외)
// 스토리 대화(.vn)가 이미 떠 있으면 그 대화가 부른 첫 등장 컷인 → 기다리지 않음(대화 자체가 canTalk로 이미 보류됨)
const busyForge = () => { const b = document.body, m = document.getElementById('modal'); if (document.querySelector('.vn')) return false; return b.dataset.panel === 'craft' || b.classList.contains('mgOn') || b.classList.contains('forgeFocus') || b.classList.contains('dg') || (m && !m.classList.contains('hidden')); };
const whenFree = () => new Promise(r => { const t = () => busyForge() ? setTimeout(t, 500) : r(); t(); });
async function run(key, force) {
  const p = PROFILES[key];
  if (!force) { await whenFree(); await new Promise(r => setTimeout(r, 600)); if (busyForge()) await whenFree(); }
  active = true;
  const el = document.createElement('div');
  el.className = 'itro side' + (p.side || 'R');
  el.style.setProperty('--ac', p.col);
  el.innerHTML = `
    <div class="itroBg"><i class="itroLines"></i><i class="itroBand"></i><i class="itroBand b2"></i></div>
    ${p.pt ? `<div class="itroArt"><img src="assets/portraits/${key}.webp" alt="" onerror="this.parentNode.remove()"></div>` : ''}
    <div class="itroChar"></div>
    <div class="itroBars"><i></i><i></i></div>
    <div class="itroCard">
      <div class="itroEn">${esc(p.en)}</div>
      <div class="itroTitle">${esc(p.title)}</div>
      <div class="itroName">${esc(p.name)}</div>
      <i class="itroSlash"></i>
      <div class="itroTag">${esc(p.tag || '')}</div>
    </div>
    <div class="itroLine">「${esc(LINES[key] || '')}」</div>
    <div class="itroFlash"></div>
    <button class="itroSkip">건너뛰기 ▶▶</button>`;
  document.body.appendChild(el);
  const slow = window.__intro?.slow || 1; // 검증용 슬로모션(캡처)
  if (slow !== 1) el.getAnimations({ subtree: true }).forEach(a => a.playbackRate = 1 / slow);
  // 3D
  const S3 = stage3d(), actor = await makeActor(p);
  const host = el.querySelector('.itroChar');
  let raf = 0, t0 = performance.now(), last = t0, done = false, voice = null;
  const prevLook = CH.lookTarget;
  if (actor) {
    host.appendChild(S3.renderer.domElement);
    S3.rim.color.set(p.col);
    S3.scene.add(actor.root);
    actor.root.position.set(0, 0, 0); actor.root.rotation.y = (p.side === 'L' ? 0.32 : -0.32);
    const rg = actor.rig;
    if (rg) { rg.setBase(p.base || 'idle', 0); if (rg.has(p.clip)) rg.play(p.clip, { fade: 0.08, loop: p.at == null }); }
    actor.setMood(p.mood);
    if (p.hammer) {   // 장착 망치 (js/equip/visual.js)
      try { const V = await import('./equip/visual.js'); await V.equipReady; V.attachEquip(actor, 'mainHand', { ham: G.S.wardrobe?.ham || 'rusty' }); } catch (e) { console.warn('[intro] hammer', e); }
    }
    CH.lookTarget = S3.cam;
    rg && rg.update(0);
    actor.root.updateMatrixWorld(true);
  }
  // 머리 위치로 카메라 맞추기
  const head = new THREE.Vector3(0, 1.45, 0);
  const hb = actor?.vrm?.humanoid?.getNormalizedBoneNode('head');
  const size = () => {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    S3.renderer.setSize(w, h, false); S3.cam.aspect = w / h; S3.cam.updateProjectionMatrix();
  };
  if (actor) { size(); try { S3.renderer.compile(S3.scene, S3.cam); } catch (e) {} }
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000) / slow; last = now;
    const t = (now - t0) / 1000 / slow;
    if (actor) {
      const rg = actor.rig;
      if (rg) {
        rg.update(dt);
        if (p.arm) { for (const sd in p.arm) rg.armPose(sd, p.arm[sd][0], p.arm[sd][1], Math.min(1, t / 0.25)); actor.vrm?.humanoid?.update(); }   // 정규화 본 → 실제 본 반영
        const em = p.ex && actor.vrm?.expressionManager;
        if (em) { for (const k in p.ex) em.setValue(k, p.ex[k] * Math.min(1, t / 0.2)); em.setValue('blink', 0); em.update(); }
        if (p.at != null && rg.oneShot && rg.oneShot.timeScale && rg.oneShot.time >= rg.oneShot.getClip().duration * p.at) rg.oneShot.timeScale = 0.04; // 결정 포즈에서 거의 정지
      }
      if (p.mood && t > 1.6 && actor.mood === p.mood && !actor._m2) { actor._m2 = 1; actor.setMood(p.mood); }
      if (hb) { actor.root.updateMatrixWorld(true); hb.getWorldPosition(head); }
      // 컷: 가슴 위 클로즈업 → 천천히 밀고 들어감
      const k = 1 - Math.pow(1 - Math.min(1, t / DUR), 2);
      const dist = (2.25 - 0.45 * k) * (p.cam?.[0] || 1);
      const look = head.clone().add(new THREE.Vector3(0, -0.1 + (p.cam?.[1] || 0), 0));
      S3.cam.position.set(look.x + (p.side === 'L' ? -0.1 : 0.1), look.y + 0.04, look.z + dist);
      S3.cam.lookAt(look);
      S3.renderer.render(S3.scene, S3.cam);
    }
    if (t >= DUR) return finish();
    raf = requestAnimationFrame(frame);
  };
  addEventListener('resize', size);
  // 효과음 + 음성
  SFX.whoosh();
  setTimeout(() => { if (!done) SFX.clank(1.2); }, 260);
  const vol = AUDIO.sfx ? AUDIO.sfxVol : 0;
  if (vol > 0) {
    voice = new Audio(`assets/voice/${key}.mp3`); voice.volume = Math.min(1, vol);
    setTimeout(() => { if (!done) voice.play().catch(() => {}); }, 380);
  }
  let resolve; const out = new Promise(r => resolve = r);
  const finish = () => {
    if (done) return; done = true;
    cancelAnimationFrame(raf); removeEventListener('resize', size);
    removeEventListener('keydown', key2, true); removeEventListener('keyup', swallow, true);
    if (voice && !voice.paused) { const v = voice; let f = v.volume; const id = setInterval(() => { f -= 0.15; if (f <= 0) { v.pause(); clearInterval(id); } else v.volume = f; }, 30); }
    el.classList.add('out');
    setTimeout(() => {
      if (actor) { S3.scene.remove(actor.root); CH.lookTarget = prevLook; }
      el.remove(); active = false; resolve(true);
    }, 280);
  };
  const swallow = e => { e.stopImmediatePropagation(); };
  const key2 = e => { e.preventDefault(); e.stopImmediatePropagation(); if (performance.now() - t0 > 250) finish(); };
  addEventListener('keydown', key2, true); addEventListener('keyup', swallow, true);
  el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (performance.now() - t0 > 250) finish(); });
  el.addEventListener('click', e => e.stopPropagation());
  raf = requestAnimationFrame(frame);
  return out;
}

/* ---------- 도감: 등장인물 (다시 보기) ---------- */
export function castHTML() {
  const s = seen(), keys = Object.keys(PROFILES), got = keys.filter(k => s[k]);
  return `<div class="sec">등장인물 <small>${got.length}/${keys.length} · 눌러서 등장 장면 다시 보기</small></div><div class="itroCast">${keys.map(k => {
    const p = PROFILES[k];
    return s[k] ? `<button class="itroCastC" data-intro="${k}" style="--ac:${p.col}">${p.pt ? `<img src="assets/portraits/${k}.webp" alt="">` : `<span>${esc(p.name[0])}</span>`}<b>${esc(p.name)}</b><small>${esc(p.title)}</small></button>`
      : `<div class="itroCastC lock"><span>?</span><b>???</b><small>&nbsp;</small></div>`;
  }).join('')}</div>`;
}
document.addEventListener('click', e => { const b = e.target.closest?.('[data-intro]'); if (b) { e.preventDefault(); playIntro(b.dataset.intro, { force: true }); } });
// 디버그/검증용
window.__intro = { play: (k) => { playIntro(k, { force: true }); }, PROFILES, slow: 1 };
