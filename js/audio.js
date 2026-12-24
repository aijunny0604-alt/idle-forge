/* 오디오 — 실제 녹음/작곡 파일 위주 (전투용 휘파람·번개 크랙·차임·틱·펑 일부만 WebAudio 합성)
 * assets/audio/bgm/<key>.(ogg|m4a)  : 끊김 없는 루프 BGM (-16 LUFS)
 * assets/audio/sfx/<name>_<n>.(ogg|m4a) : 효과음 변형들
 * 출처: assets/audio/CREDITS.md (CC0 / ACE-Step 1.5 MIT)
 *
 * 공개 API (기존 호출부 호환):
 *   AUDIO, unlockAudio, setBgm, setSfx, SFX.*
 * 추가:
 *   setScene(base)          기본 장면 'shop' | 'alley' (대장간/노숙 골목)
 *   pushScene(name)         덮어쓰는 장면 'battle' | 'mine' | 'market' | 'story' …
 *   popScene(name)          해당 장면을 빼고 이전 곡으로 복귀
 *   playBgm(key)            곡 직접 재생(크로스페이드). null이면 장면 곡으로 복귀
 *   setBgmVolume(v) / setSfxVolume(v)  0..1, 저장됨
 */
const BASE = 'assets/audio/';
const BGM_KEYS = ['shop', 'alley', 'battle', 'mine', 'market', 'story', 'town', 'field'];
// 전용 곡이 없는 장면은 기존 곡을 같이 쓴다 (마을 = 공방 테마 'cozy medieval fantasy town'). 같은 파일이면 끊김 없이 이어 재생
const BGM_FILE = {};   // 마을(town)·필드(field) 전용 곡 있음 (2026-12-05)
const fileOf = k => BGM_FILE[k] || k;
/* 장면별 순환 곡 (2026-12-18 비평: 대장간 100초 곡을 몇 시간 반복 → 피로)
   한 곡을 한 바퀴(짧게 남았으면 두 바퀴) 듣고 천천히 페이드아웃 → 10~22초 쉼(화로·마을 환경음만) → 다음 곡.
   추가 곡은 같은 ACE-Step 생성 세션의 루프 처리된 후보곡 (assets/audio/CREDITS.md). 전투·광산 등은 순환 없이 기존대로 */
const ROTATE = { shop: ['shop', 'shop_2', 'shop_3'], alley: ['alley', 'alley_2', 'alley_3'], town: ['town', 'town_2'] };
const GAP = [10, 22], ROT_FADE = 4;
const sceneOf = trk => String(trk).replace(/_\d+$/, '');
const rotIdx = {};
let rotTimer = 0;
const trackFor = key => { const L = ROTATE[key]; return L ? L[(rotIdx[key] || 0) % L.length] : key; };
const SFX_N = {
  clank: 6, perfect: 3, good: 3, miss: 4, hiss: 3, whoosh: 4, fire: 2, coin: 4, coin_pile: 3, pop: 3, click: 4, bell: 3, reveal: 3, fanfare: 4, sad: 3,
  // 전투 효과음 (2026-12-09) — 출처 CREDITS.md
  swing: 3, slash: 2, hitflesh: 4, hitheavy: 4, hitarmor: 3, hitslime: 4, hitstone: 4, shing: 2, boom: 2, explode: 3, debris: 2,
  cast: 2, castfire: 2, breath: 2, roar: 2, ice: 4, gem: 1, bubble: 1, arcane: 2, death: 1,
};
// 연타 방지: 최소 간격(ms), 동시 재생 수, 기본 볼륨
const LIMIT = {
  click: [45, 2, 0.55], clank: [35, 4, 0.9], perfect: [60, 2, 0.8], good: [60, 2, 0.7], miss: [60, 2, 0.7],
  hiss: [250, 2, 0.75], whoosh: [90, 2, 0.7], fire: [200, 2, 0.7], coin: [45, 4, 0.75], coin_pile: [120, 2, 0.8],
  pop: [45, 3, 0.7], bell: [90, 2, 0.6], reveal: [150, 3, 0.85], fanfare: [600, 1, 0.8], sad: [400, 1, 0.75],
  swing: [45, 3, 0.55], slash: [35, 3, 0.4], hitflesh: [30, 5, 0.8], hitheavy: [30, 4, 0.85], hitarmor: [30, 4, 0.75],
  hitslime: [30, 4, 0.7], hitstone: [30, 4, 0.75], shing: [60, 2, 0.7], boom: [80, 3, 0.8], explode: [60, 3, 0.85],
  debris: [80, 2, 0.45], cast: [80, 2, 0.6], castfire: [80, 2, 0.6], breath: [300, 1, 0.8], roar: [200, 2, 0.6],
  ice: [40, 4, 0.8], gem: [80, 2, 0.55], bubble: [120, 2, 0.6], arcane: [100, 2, 0.6], death: [120, 2, 0.6],
  // 합성음 (파일 없음)
  s_whistle: [300, 2, 1.1], s_crack: [60, 3, 0.8], s_chime: [80, 3, 0.4], s_tick: [30, 3, 0.22], s_poof: [30, 5, 0.85],
  s_thump: [30, 4, 0.7], s_zap: [80, 3, 0.55], s_bubbles: [150, 2, 0.35], s_shimmer: [80, 3, 0.3], s_rumble: [200, 2, 0.6],
};
const JIT2 = new Set(['swing', 'slash', 'hitflesh', 'hitheavy', 'hitarmor', 'hitslime', 'hitstone', 'shing', 'ice', 'clank']);   // ±6% 피치
const MAX_TOTAL = 28;       // 전체 동시 효과음 상한 (한 프레임 20타격 폭주 방지)
const XFADE = 1.8;          // BGM 크로스페이드(초)
const BGM_VOL = 0.55;       // BGM 기본 볼륨 (×AUDIO.bgmVol)
const AMB_VOL = 0.16;       // 화로 앰비언스
const AMB_SCENES = new Set(['shop', 'alley']);
const MAX_BGM_CACHE = 3;    // 디코딩된 BGM 버퍼 보관 수 (곡당 ~35MB)
const STORE = 'idleforge.audio';

export const AUDIO = { sfx: true, bgm: true, bgmVol: 1, sfxVol: 1 };
try { Object.assign(AUDIO, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) {}
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(AUDIO)); } catch (e) {} };

let ctx = null, master, sfxGain, sfxBus, bgmGain, ambGain, ext = 'ogg', unlocked = false, total = 0;
const sfxBuf = {};                 // name -> [AudioBuffer|undefined]
const bgmBuf = new Map();          // key -> Promise<AudioBuffer>  (LRU 순서)
const lastVar = {}, lastAt = {}, voices = {};
const offsets = {};                // key -> 마지막 재생 위치 (복귀 시 이어서)
let cur = null;                    // { key, src, gain, startAt, offset, dur }
let base = 'shop', stack = [], override = null, amb = null;
const dbg = { log: [], get state() { return ctx ? ctx.state : 'none'; }, get track() { return cur && cur.key; }, get scene() { return sceneKey(); }, get loaded() { return { sfx: Object.keys(sfxBuf).filter(k => sfxBuf[k].some(Boolean)), bgm: [...bgmBuf.keys()] }; } };
if (typeof window !== 'undefined') window.__audio = dbg;
const log = (...a) => { dbg.log.push(a.join(' ')); if (dbg.log.length > 60) dbg.log.shift(); };

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  const a = document.createElement('audio');
  ext = a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = AUDIO.sfx ? AUDIO.sfxVol : 0; sfxGain.connect(master);
  // 효과음 버스 리미터: 여러 타격이 겹쳐도 클리핑 없이 눌러 줌
  try {
    sfxBus = ctx.createDynamicsCompressor();
    sfxBus.threshold.value = -12; sfxBus.knee.value = 6; sfxBus.ratio.value = 10; sfxBus.attack.value = 0.002; sfxBus.release.value = 0.18;
    sfxBus.connect(sfxGain);
  } catch (e) { sfxBus = sfxGain; }
  bgmGain = ctx.createGain(); bgmGain.gain.value = AUDIO.bgm ? BGM_VOL * AUDIO.bgmVol : 0; bgmGain.connect(master);
  ambGain = ctx.createGain(); ambGain.gain.value = 0; ambGain.connect(sfxGain);
  return ctx;
}
async function decode(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const ab = await r.arrayBuffer();
  return await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
}
function loadSfx() {
  for (const [name, n] of Object.entries(SFX_N).concat([['fire_loop', 0]])) {
    const arr = sfxBuf[name] = [];
    const files = n ? Array.from({ length: n }, (_, i) => `${name}_${i + 1}`) : [name];
    files.forEach((f, i) => decode(`${BASE}sfx/${f}.${ext}`).then(b => { arr[i] = b; if (name === 'fire_loop') updateAmb(); }).catch(e => log('sfx load fail', f, e.message)));
  }
}
function getBgm(key) {
  let p = bgmBuf.get(key);
  if (p) { bgmBuf.delete(key); bgmBuf.set(key, p); return p; }   // LRU 갱신
  p = decode(`${BASE}bgm/${fileOf(key)}.${ext}`).catch(e => { log('bgm load fail', key, e.message); bgmBuf.delete(key); return null; });
  bgmBuf.set(key, p);
  while (bgmBuf.size > MAX_BGM_CACHE) { const old = bgmBuf.keys().next().value; if (old === (cur && cur.key)) { const v = bgmBuf.get(old); bgmBuf.delete(old); bgmBuf.set(old, v); continue; } bgmBuf.delete(old); }
  return p;
}

export function unlockAudio() {
  if (!ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (unlocked) return;
  unlocked = true; log('unlock', ext);
  loadSfx(); updateBgm();
}
export function setBgm(on) {
  AUDIO.bgm = on; persist(); log('bgm', on);
  if (!ctx) return;
  bgmGain.gain.cancelScheduledValues(ctx.currentTime);
  bgmGain.gain.setTargetAtTime(on ? BGM_VOL * AUDIO.bgmVol : 0, ctx.currentTime, 0.25);
  if (on) updateBgm(); else setTimeout(() => { if (!AUDIO.bgm) { clearTimeout(rotTimer); stopCur(0.05); want = null; } }, 1200);
}
export function setSfx(on) {
  AUDIO.sfx = on; persist(); log('sfx', on);
  if (ctx) sfxGain.gain.setTargetAtTime(on ? AUDIO.sfxVol : 0, ctx.currentTime, 0.05);
  updateAmb();
}
export function setBgmVolume(v) { AUDIO.bgmVol = Math.max(0, Math.min(1, +v || 0)); persist(); if (ctx && AUDIO.bgm) bgmGain.gain.setTargetAtTime(BGM_VOL * AUDIO.bgmVol, ctx.currentTime, 0.1); }
export function setSfxVolume(v) { AUDIO.sfxVol = Math.max(0, Math.min(1, +v || 0)); persist(); if (ctx && AUDIO.sfx) sfxGain.gain.setTargetAtTime(AUDIO.sfxVol, ctx.currentTime, 0.05); }

/* ---------- 장면 / BGM ---------- */
function sceneKey() { return stack.length ? stack[stack.length - 1] : base; }
export function setScene(name) {
  if (!name) return;
  if (name === 'shop' || name === 'alley' || name === 'town') { if (base === name) return; base = name; log('scene base', name); }
  else return pushScene(name);
  updateBgm(); updateAmb();
}
export function pushScene(name) {
  if (stack[stack.length - 1] === name) return;
  stack = stack.filter(s => s !== name); stack.push(name); log('scene push', name);
  updateBgm(); updateAmb();
}
export function popScene(name) {
  if (!stack.includes(name)) return;
  stack = stack.filter(s => s !== name); log('scene pop', name, '->', sceneKey());
  updateBgm(); updateAmb();
}
export function playBgm(key) { override = key && BGM_KEYS.includes(key) ? key : null; log('playBgm', key); updateBgm(); }

let want = null;
function updateBgm() {
  const key = override || sceneKey();
  if (!ctx || !unlocked || !AUDIO.bgm) return;
  if (want === key) return;
  want = key; clearTimeout(rotTimer);
  if (cur && (cur.key === key || (!override && sceneOf(cur.key) === key))) { armRotate(); return; }   // 같은 장면의 순환 곡이 흐르는 중이면 그대로
  const trk = override ? key : trackFor(key);
  if (cur && fileOf(cur.key) === fileOf(trk)) { cur.key = trk; return; }
  startTrack(trk, key);
}
function startTrack(trk, key) {
  getBgm(trk).then(buf => {
    if (!buf) { if (want === key) want = null; return; }
    if (want !== key || !AUDIO.bgm) return;
    if (cur && cur.key === trk) return;
    stopCur(XFADE);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); src.connect(g); g.connect(bgmGain);
    const t = ctx.currentTime, off = (offsets[trk] || 0) % buf.duration;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + XFADE);
    src.start(t, off);
    cur = { key: trk, src, gain: g, startAt: t, offset: off, dur: buf.duration };
    log('bgm play', trk, off.toFixed(1));
    armRotate();
  });
}
/** 순환 장면이면: 이번 바퀴가 끝날 즈음 페이드아웃 → 쉼 → 다음 곡 */
function armRotate() {
  clearTimeout(rotTimer);
  if (!cur || override || !ROTATE[sceneOf(cur.key)]) return;
  const c = cur, scene = sceneOf(c.key);
  const left = c.dur - ((c.offset + (ctx.currentTime - c.startAt)) % c.dur);
  const wait = left < 25 ? left + c.dur : left;   // 막 들어왔는데 곧 끝나면 한 바퀴 더
  rotTimer = setTimeout(() => {
    if (cur !== c || want !== scene || override) return;
    stopCur(ROT_FADE); offsets[c.key] = 0;
    const L = ROTATE[scene]; rotIdx[scene] = ((rotIdx[scene] || 0) + 1 + (L.length > 2 && Math.random() < 0.3 ? 1 : 0)) % L.length;
    if (L[rotIdx[scene]] === c.key) rotIdx[scene] = (rotIdx[scene] + 1) % L.length;
    const gap = GAP[0] + Math.random() * (GAP[1] - GAP[0]);
    log('bgm rest', scene, gap.toFixed(0) + 's');
    rotTimer = setTimeout(() => { if (want === scene && !cur && !override && AUDIO.bgm) startTrack(trackFor(scene), scene); }, gap * 1000);
  }, Math.max(1, wait - ROT_FADE) * 1000);
}
function stopCur(fade) {
  if (!cur) return;
  const c = cur; cur = null;
  const t = ctx.currentTime;
  offsets[c.key] = (c.offset + (t - c.startAt)) % c.dur;
  // 전투·광산 등 일회성 장면은 다음에 처음부터
  if (!['shop', 'alley', 'town', 'field'].includes(sceneOf(c.key))) offsets[c.key] = 0;
  c.gain.gain.cancelScheduledValues(t); c.gain.gain.setValueAtTime(Math.max(0.0001, c.gain.gain.value), t);
  c.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
  try { c.src.stop(t + fade + 0.05); } catch (e) {}
  setTimeout(() => { try { c.src.disconnect(); c.gain.disconnect(); } catch (e) {} }, (fade + 0.3) * 1000);
}
function updateAmb() {
  if (!ctx || !unlocked) return;
  const on = AUDIO.sfx && AMB_SCENES.has(sceneKey());
  if (on && !amb) {
    const buf = sfxBuf.fire_loop && sfxBuf.fire_loop[0]; if (!buf) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(ambGain); s.start(0, Math.random() * buf.duration); amb = s;
  }
  ambGain.gain.cancelScheduledValues(ctx.currentTime);
  ambGain.gain.setTargetAtTime(on ? AMB_VOL : 0, ctx.currentTime, on ? 0.6 : 0.3);
}

/* ---------- 효과음 ---------- */
const db = d => Math.pow(10, d / 20);
function pick(name) {
  const arr = sfxBuf[name]; if (!arr) return null;
  const ok = arr.map((b, i) => b ? i : -1).filter(i => i >= 0); if (!ok.length) return null;
  let i = ok[Math.floor(Math.random() * ok.length)];
  if (ok.length > 1 && i === lastVar[name]) i = ok[(ok.indexOf(i) + 1 + Math.floor(Math.random() * (ok.length - 1))) % ok.length];
  lastVar[name] = i; return arr[i];
}
/* 연타·폭주 방지 게이트: 키별 최소 간격 + 키별 동시 수 + 전체 동시 수 */
function gate(name, o) {
  if (!ctx || !AUDIO.sfx || ctx.state !== 'running') return false;
  const [cd, maxV] = LIMIT[name] || [40, 3, 0.7];
  const now = performance.now();
  if (!o.force && now - (lastAt[name] || 0) < cd) return false;
  if ((voices[name] || 0) >= maxV || total >= MAX_TOTAL) return false;
  return true;
}
/** play(name, {vol, rate, when, force}) — 변형 무작위 + ±4%(전투음 ±6%) 피치 + ±1.5dB */
function play(name, o = {}) {
  if (!gate(name, o)) return false;
  const baseV = (LIMIT[name] || [0, 0, 0.7])[2];
  const buf = pick(name); if (!buf) return false;
  lastAt[name] = performance.now();
  const s = ctx.createBufferSource(); s.buffer = buf;
  const j = JIT2.has(name) ? 0.06 : 0.04;
  s.playbackRate.value = Math.max(0.25, (o.rate || 1) * (1 + (Math.random() * 2 - 1) * j));
  const g = ctx.createGain(); g.gain.value = baseV * (o.vol ?? 1) * db((Math.random() * 2 - 1) * 1.5);
  s.connect(g); g.connect(sfxBus || sfxGain);
  voices[name] = (voices[name] || 0) + 1; total++;
  s.onended = () => { voices[name]--; total--; try { g.disconnect(); } catch (e) {} };
  s.start(ctx.currentTime + (o.when || 0));
  return true;
}

/* ---------- 합성음 (샘플이 없는 소리: 휘파람·번개 크랙·차임·틱·펑) ---------- */
let noiseBuf = null;
function noiseB() {
  if (noiseBuf) return noiseBuf;
  const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
/** synth(name, {vol, when, force}, build(out, t) => 길이초) */
function synth(name, o, build) {
  if (!gate(name, o)) return false;
  lastAt[name] = performance.now();
  const out = ctx.createGain(); out.gain.value = (LIMIT[name] || [0, 0, 0.5])[2] * (o.vol ?? 1); out.connect(sfxBus || sfxGain);
  const t = ctx.currentTime + (o.when || 0);
  let len = 1;
  try { len = build(out, t) || 1; } catch (e) { log('synth fail', name, e.message); }
  voices[name] = (voices[name] || 0) + 1; total++;
  setTimeout(() => { voices[name]--; total--; try { out.disconnect(); } catch (e) {} }, ((o.when || 0) + len + 0.1) * 1000);
  return true;
}
// 필터 노이즈 한 줄: 주파수 f0→f1, 공격 a초, 길이 d초
function nz(out, t, d, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, v = 1, a = 0.005, off = Math.random() } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseB();
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, off); s.stop(t + d + 0.02);
}
// 오실레이터 한 줄 (피치 엔벨로프)
function tn(out, t, d, { type = 'sine', f0 = 440, f1 = f0, v = 1, a = 0.004 } = {}) {
  const s = ctx.createOscillator(); s.type = type;
  s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.02);
}
// 점점 커지는 노이즈/톤 (운석 휘파람용)
function swell(out, t, d, f0, f1, q, v) {
  const s = ctx.createBufferSource(); s.buffer = noiseB();
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.92); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + d + 0.02);
}
const R = (a, b) => a + Math.random() * (b - a);
const S = {
  whistle: (o = {}) => synth('s_whistle', o, (out, t) => {
    const d = 0.72;
    swell(out, t, d, 3200, 420, 3, 0.9);                                   // 공기 가르는 쉬익
    const w = ctx.createOscillator(); w.type = 'sine'; const wg = ctx.createGain();
    w.frequency.setValueAtTime(R(1500, 1800), t); w.frequency.exponentialRampToValueAtTime(R(260, 320), t + d);
    wg.gain.setValueAtTime(0.0001, t); wg.gain.exponentialRampToValueAtTime(0.25, t + d * 0.85); wg.gain.exponentialRampToValueAtTime(0.0001, t + d);
    w.connect(wg); wg.connect(out); w.start(t); w.stop(t + d + 0.02);
    swell(out, t + 0.2, d - 0.2, 260, 90, 0.8, 0.8);                       // 낮은 굉음
    return d;
  }),
  crack: (o = {}) => synth('s_crack', o, (out, t) => {
    nz(out, t, 0.09, { type: 'highpass', f0: 2400, f1: 900, q: 0.7, v: 1, a: 0.001 });
    nz(out, t + 0.025, 0.12, { type: 'highpass', f0: 1800, f1: 600, q: 0.7, v: 0.8, a: 0.001 });
    nz(out, t + 0.06, 0.18, { type: 'bandpass', f0: 1200, f1: 300, q: 0.9, v: 0.6, a: 0.002 });
    tn(out, t, 0.05, { type: 'square', f0: 2600, f1: 700, v: 0.15, a: 0.001 });
    return 0.3;
  }),
  rumble: (o = {}) => synth('s_rumble', o, (out, t) => {
    const d = o.dur || 1.8;
    nz(out, t, d, { type: 'lowpass', f0: 220, f1: 60, q: 0.7, v: 1, a: 0.06 });
    nz(out, t + 0.15, d * 0.7, { type: 'lowpass', f0: 160, f1: 50, q: 1.2, v: 0.7, a: 0.1 });
    return d + 0.2;
  }),
  chime: (o = {}) => synth('s_chime', o, (out, t) => {
    const root = o.root || 1046.5;
    [1, 1.26, 1.5, 2, 2.52].forEach((m, i) => {
      tn(out, t + i * 0.035, 1.3 - i * 0.1, { type: 'sine', f0: root * m * R(0.997, 1.003), v: 0.55 - i * 0.07, a: 0.003 });
      tn(out, t + i * 0.035, 0.6, { type: 'triangle', f0: root * m * 2.01, v: 0.08, a: 0.002 });
    });
    nz(out, t, 0.9, { type: 'highpass', f0: 7000, f1: 9000, q: 0.5, v: 0.12, a: 0.05 });   // 반짝임
    return 1.4;
  }),
  tick: (o = {}) => synth('s_tick', o, (out, t) => {
    const f = o.f || 660;
    tn(out, t, 0.07, { type: 'triangle', f0: f, f1: f * 1.02, v: 1, a: 0.002 });
    tn(out, t, 0.04, { type: 'sine', f0: f * 2, v: 0.35, a: 0.001 });
    return 0.1;
  }),
  poof: (o = {}) => synth('s_poof', o, (out, t) => {
    const k = o.big ? 1.6 : 1;
    tn(out, t, 0.12 * k, { type: 'sine', f0: R(360, 420) / k, f1: 70, v: 0.9, a: 0.002 });
    nz(out, t, 0.28 * k, { type: 'bandpass', f0: 1600 / k, f1: 280, q: 0.8, v: 0.8, a: 0.004 });
    nz(out, t + 0.02, 0.18 * k, { type: 'highpass', f0: 3000, f1: 5000, q: 0.5, v: 0.18, a: 0.01 });
    return 0.35 * k;
  }),
  thump: (o = {}) => synth('s_thump', o, (out, t) => {
    const f = o.f || 110;
    tn(out, t, 0.22, { type: 'sine', f0: f * 1.6, f1: f * 0.45, v: 1, a: 0.002 });
    nz(out, t, 0.06, { type: 'lowpass', f0: 900, f1: 200, q: 0.7, v: 0.5, a: 0.001 });
    return 0.25;
  }),
  zap: (o = {}) => synth('s_zap', o, (out, t) => {
    const d = o.dur || 0.35;
    const s = ctx.createOscillator(); s.type = 'sawtooth'; s.frequency.value = R(90, 130);
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = R(30, 55);
    const lg = ctx.createGain(); lg.gain.value = R(60, 140); lfo.connect(lg); lg.connect(s.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); lfo.start(t); s.stop(t + d + 0.02); lfo.stop(t + d + 0.02);
    for (let i = 0; i < 5; i++) nz(out, t + R(0, d * 0.8), R(0.02, 0.05), { type: 'highpass', f0: 4000, f1: 2500, q: 0.7, v: R(0.4, 0.9), a: 0.001 });
    return d;
  }),
  bubbles: (o = {}) => synth('s_bubbles', o, (out, t) => {
    const n = o.n || 7, d = o.dur || 0.7;
    for (let i = 0; i < n; i++) { const tt = t + R(0, d), f = R(220, 520); tn(out, tt, R(0.05, 0.1), { type: 'sine', f0: f, f1: f * R(1.8, 2.6), v: R(0.4, 0.9), a: 0.004 }); }
    nz(out, t, d + 0.15, { type: 'bandpass', f0: 2500, f1: 1800, q: 1.5, v: 0.12, a: 0.08 });   // 쉬익 가스
    return d + 0.2;
  }),
  shimmer: (o = {}) => synth('s_shimmer', o, (out, t) => {
    for (let i = 0; i < 6; i++) tn(out, t + i * R(0.02, 0.05), R(0.25, 0.5), { type: 'triangle', f0: R(2200, 4200), v: R(0.3, 0.6), a: 0.002 });
    return 0.6;
  }),
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 모든 공개 메서드는 언락 전이든 오류든 절대 throw 하지 않음
const safe = fn => function (...a) { try { return fn.apply(this, a); } catch (e) { log('sfx err', e && e.message); } };
export const SFX = {
  clank(q = 1) { play('clank', { vol: clamp(0.35 + 0.55 * q, 0.3, 1.1), rate: 0.96 + 0.06 * clamp(q, 0, 1.5) }); },
  /** 달군 쇠 치는 소리: q 힘, kind ok|over|weak|cold, prog 얇아진 정도(높아짐), step 연속 완벽 */
  strike({ q = 1, kind = 'ok', prog = 0, step = 0 } = {}) {
    const p = clamp(prog, 0, 1.15), v = clamp(.35 + .6 * q, .3, 1), cold = kind === 'cold', weak = kind === 'weak', over = kind === 'over';
    play('clank', { vol: v * (weak ? .85 : over ? .8 : .72), rate: (cold ? 1.16 : over ? .84 : .92) + p * .10, force: true });
    if (!weak && !cold) play('hitheavy', { vol: v * (over ? .5 : .34), rate: over ? .62 : .72, force: true });
    synth('strike', { force: true, vol: 1 }, (out, t) => {
      nz(out, t, .022, { type: 'highpass', f0: cold ? 5200 : 3400, q: .6, v: v * .5, a: .001 });                                    // 닿는 순간
      if (!weak) { tn(out, t, .17, { f0: over ? 132 : 158, f1: over ? 42 : 52, v: v * (cold ? .3 : .85), a: .002 }); nz(out, t, .09, { type: 'lowpass', f0: 420, f1: 120, q: .8, v: v * .5, a: .002 }); }   // 모루가 받는 무게
      const sc = [0, 2, 4, 7, 9, 12, 14, 16], n = kind === 'ok' ? sc[Math.min(step, sc.length - 1)] : 0, f = (over ? 392 : cold ? 1040 : 587) * Math.pow(2, (n + p * 3) / 12), g = v * (kind === 'ok' ? .34 : over ? .15 : cold ? .18 : .10);   // 쇠 울림
      tn(out, t, over ? .35 : .95, { f0: f, f1: f * .998, v: g, a: .002 }); tn(out, t, .55, { f0: f * 2.76, v: g * .42, a: .001 }); tn(out, t, .26, { f0: f * 5.40, v: g * .20, a: .001 });
      if (kind === 'ok') { tn(out, t + .17, .30, { f0: f * 2, v: g * .34, a: .001 }); nz(out, t + .17, .014, { type: 'highpass', f0: 5200, v: v * .10, a: .001 }); }   // 되튄 망치가 모루를 톡
      if (!cold) for (let i = 0; i < 5 + q * 5; i++) nz(out, t + R(.05, .55), R(.006, .02), { type: 'bandpass', f0: R(2600, 6800), q: 3, v: v * R(.03, .11), a: .001 });   // 불똥 튀는 소리
      return 1.05;
    });
  },
  /** 풀무질 한 번: 사슬 → 바람 → 불길. heat 가 오를수록 낮은 울림이 커진다 */
  bellows({ q = 1, heat = 0 } = {}) {
    play('fire', { vol: .16 + .20 * q, rate: .92 + heat * .16, force: true });
    synth('bellows', { force: true, vol: 1 }, (out, t) => {
      for (let i = 0; i < 3; i++) nz(out, t + i * .035, .02, { type: 'bandpass', f0: R(2400, 3600), q: 6, v: .16, a: .001 });               // 쇠사슬 찰랑
      nz(out, t + .03, .46, { type: 'bandpass', f0: 380, f1: 980 + heat * 420, q: .6, v: 1.25 * q, a: .12 });                                   // 후욱
      nz(out, t + .10, .52, { type: 'lowpass', f0: 170 + heat * 90, f1: 70, q: .7, v: .14 + heat * .20, a: .10 });                             // 불길 울림
      for (let i = 0; i < 4 + heat * 7; i++) nz(out, t + R(.12, .58), R(.004, .014), { type: 'bandpass', f0: R(1600, 5200), q: 2.5, v: R(.05, .17), a: .001 });   // 탁탁
      return .66;
    });
  },
  /** 쇠가 타들어 갈 때 */
  sizzle() { synth('sizzle', { vol: .8 }, (out, t) => { nz(out, t, .16, { type: 'highpass', f0: 4200, q: .7, v: .20, a: .01 }); return .18; }); },
  /** 힘을 모을 때 눈금에 들어온 순간 */
  ready() { synth('ready', { vol: .5 }, (out, t) => { tn(out, t, .10, { type: 'triangle', f0: 1174, v: .16, a: .003 }); return .12; }); },
  perfect() { play('perfect'); },
  good() { play('good'); },
  miss() { play('miss'); },
  hiss() { play('hiss'); },
  whoosh() { play('whoosh'); },
  fire() { play('fire'); },
  coin(n = 5) {
    const k = clamp(n, 1, 12);
    if (k >= 8) { play('coin_pile', { vol: clamp(0.7 + (k - 8) * 0.08, 0.7, 1) }); play('coin', { vol: 0.6, force: true }); }
    else if (k >= 5) { play('coin', { vol: 0.85 }); play('coin_pile', { vol: 0.45 + (k - 5) * 0.08, when: 0.06 }); }
    else play('coin', { vol: 0.6 + k * 0.08 });
  },
  pop() { play('pop'); },
  click() { play('click'); },
  bell() { play('bell'); },
  reveal(g = 0) {
    g = clamp(g | 0, 0, 5);
    play('reveal', { vol: 0.75 + g * 0.05, rate: 1 + g * 0.015, force: true });
    if (g >= 2) play('bell', { vol: 0.35 + g * 0.08, rate: 1.12 + g * 0.04, when: 0.12, force: true });   // 반짝
    if (g >= 4) { play('reveal', { vol: 0.55, rate: 1.19, when: 0.2, force: true }); play('perfect', { vol: 0.6, rate: 1.06, when: 0.35, force: true }); }
    if (g >= 5) play('fanfare', { vol: 0.7, when: 0.55 });
  },
  fanfare() { play('fanfare'); },
  sad() { play('sad'); },

  /* ---------- 전투 (2026-12-09) ---------- */
  /** 무기 휘두름. kind: cleave|stab|slam|spin, heavy=더 낮고 굵게 */
  swing(kind = 'cleave', heavy = false) {
    const r = heavy ? 0.8 : 1, v = heavy ? 1.15 : 1;
    if (kind === 'stab') { play('swing', { rate: 1.25 * r, vol: 0.75 * v }); play('slash', { rate: 1.3, vol: 0.35, force: true }); }
    else if (kind === 'slam') { play('whoosh', { rate: 0.72 * r, vol: 0.9 * v, force: true }); play('swing', { rate: 0.7 * r, vol: 0.6 * v }); }
    else if (kind === 'spin') { play('whoosh', { rate: 0.95 * r, vol: 0.8 * v, force: true }); play('swing', { rate: 0.9 * r, vol: 0.8 * v, when: 0.12, force: true }); }
    else play('swing', { rate: r, vol: v });
    if (heavy) nzLow(0.28);
  },
  /** 적 피격. kind: flesh|heavy|armor|slime|stone, power 0..2 */
  hit(kind = 'flesh', power = 1) {
    const p = clamp(+power || 0, 0, 2), v = 0.55 + 0.3 * p, r = 1.06 - 0.08 * p;
    switch (kind) {
      case 'heavy': play('hitheavy', { vol: v, rate: r }); play('hitflesh', { vol: 0.5 * v, rate: 0.8 * r, force: true }); S.thump({ vol: 0.5 + 0.25 * p, f: 90 }); break;
      case 'armor': play('hitarmor', { vol: v, rate: r }); play('clank', { vol: 0.35 * v, rate: 1.1 * r, force: true }); break;
      case 'slime': play('hitslime', { vol: v, rate: r * 1.05 }); play('hitheavy', { vol: 0.35 * v, rate: 1.3, force: true }); break;
      case 'stone': play('hitstone', { vol: v, rate: r }); if (p >= 1) play('debris', { vol: 0.5 * p, rate: r }); break;
      default: play('hitflesh', { vol: v, rate: r }); play('slash', { vol: 0.4 + 0.15 * p, rate: r * 1.05, force: true });
    }
  },
  /** 치명타: 날카로운 '칭' + 낮은 붐 */
  crit(power = 1) {
    const p = clamp(+power || 0, 0, 2);
    play('shing', { vol: 0.8 + 0.1 * p, rate: 1.05 }); play('hitflesh', { vol: 0.8, rate: 0.85, force: true });
    S.thump({ vol: 0.7 + 0.2 * p, f: 75 }); if (p >= 1.5) play('boom', { vol: 0.45, rate: 1.3 });
  },
  /** 짐승: 덤비기 전 으르렁 · 우두머리 포효 (2.5D 사냥터) */
  growl(r = 1) { play('roar', { vol: 0.32, rate: 1.55 * r, force: true }); play('breath', { vol: 0.18, rate: 0.8 * r, force: true }); },
  breathe() { play('roar', { vol: 0.95, rate: 0.78, force: true }); play('breath', { vol: 0.5, rate: 0.7, force: true }); S.rumble({ vol: 0.8 }); },
  /** 적 사망 펑. big=보스/정예 */
  kill(big = false) {
    S.poof({ big, vol: big ? 1 : 0.8 });
    if (big) { play('death', { vol: 0.8, rate: R(0.85, 0.95) }); play('boom', { vol: 0.7, rate: 0.9 }); play('debris', { vol: 0.5, when: 0.08 }); }
    else { play('pop', { vol: 0.5, rate: R(0.7, 0.85) }); play('hitheavy', { vol: 0.3, rate: 1.4, force: true }); }
  },
  /** 시전/차지 */
  spellCast(elem) {
    switch (elem) {
      case 'fire': play('castfire', { vol: 0.85 }); break;
      case 'frost': play('gem', { vol: 0.8, rate: 1.1 }); S.shimmer({ vol: 0.8 }); play('cast', { vol: 0.45, rate: 1.2, force: true }); break;
      case 'shock': S.zap({ dur: 0.35 }); play('cast', { vol: 0.35, rate: 1.3, force: true }); break;
      case 'poison': play('bubble', { vol: 0.7, rate: 0.9 }); S.bubbles({ n: 4, dur: 0.4, vol: 0.7 }); break;
      case 'holy': S.chime({ vol: 0.7, root: 784 }); play('cast', { vol: 0.4, rate: 1.1, force: true }); break;
      case 'arcane': play('arcane', { vol: 0.85, rate: 1.1 }); play('cast', { vol: 0.45, force: true }); break;
      default: play('cast');
    }
  },
  meteorFall() { S.whistle(); },
  explosion(power = 1) {
    const p = clamp(+power || 0, 0, 2);
    play('explode', { vol: 0.65 + 0.25 * p, rate: 1.05 - 0.1 * p }); play('boom', { vol: 0.55 + 0.25 * p, rate: 1 - 0.08 * p, force: true });
    play('debris', { vol: 0.35 + 0.25 * p, when: 0.12, force: true });
  },
  thunder(power = 1) {
    const p = clamp(+power || 0, 0, 2);
    S.crack({ vol: 0.7 + 0.2 * p }); S.zap({ dur: 0.18, vol: 0.6, force: true });
    play('boom', { vol: 0.4 + 0.25 * p, rate: 0.8, when: 0.05 }); S.rumble({ vol: 0.35 + 0.25 * p, when: 0.08, dur: 1.2 + 0.5 * p });
  },
  iceShatter() {
    play('ice', { vol: 0.9 }); play('ice', { vol: 0.6, rate: 1.25, when: 0.06, force: true }); play('ice', { vol: 0.45, rate: 0.85, when: 0.13, force: true });
    play('gem', { vol: 0.5, rate: 1.3, when: 0.02 }); S.shimmer({ vol: 0.6, when: 0.05 });
  },
  poison() { play('bubble', { vol: 0.65, rate: R(0.8, 1) }); S.bubbles({ vol: 0.8 }); play('hiss', { vol: 0.3, rate: 1.3 }); },
  holy() { S.chime({ vol: 0.9 }); play('reveal', { vol: 0.25, rate: 1.2 }); play('arcane', { vol: 0.35, rate: 1.6 }); },
  breath() { play('breath', { vol: 0.9 }); play('roar', { vol: 0.55, rate: 0.75 }); play('castfire', { vol: 0.4, rate: 0.7, when: 0.1 }); },
  /** 콤보 단계 틱 (단계마다 반음씩 상승, 작게) */
  combo(step) { const s = clamp((+step || 1) - 1, 0, 24); S.tick({ f: 620 * Math.pow(2, s / 12), vol: 0.8 + Math.min(0.4, s * 0.02) }); },
};
// 무거운 휘두름에 깔리는 낮은 공기음
function nzLow(v) { synth('s_thump', { vol: v, force: true }, (out, t) => { nz(out, t, 0.32, { type: 'lowpass', f0: 500, f1: 120, q: 1, v: 1, a: 0.06 }); return 0.35; }); }
for (const k of Object.keys(SFX)) SFX[k] = safe(SFX[k]);
dbg.total = () => total;
