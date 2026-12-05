/* 오디오 — 실제 녹음/작곡 파일만 사용 (합성음 없음)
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
const SFX_N = { clank: 6, perfect: 3, good: 3, miss: 4, hiss: 3, whoosh: 4, fire: 2, coin: 4, coin_pile: 3, pop: 3, click: 4, bell: 3, reveal: 3, fanfare: 4, sad: 3 };
// 연타 방지: 최소 간격(ms), 동시 재생 수, 기본 볼륨
const LIMIT = {
  click: [45, 2, 0.55], clank: [35, 4, 0.9], perfect: [60, 2, 0.8], good: [60, 2, 0.7], miss: [60, 2, 0.7],
  hiss: [250, 2, 0.75], whoosh: [90, 2, 0.7], fire: [200, 2, 0.7], coin: [45, 4, 0.75], coin_pile: [120, 2, 0.8],
  pop: [45, 3, 0.7], bell: [90, 2, 0.6], reveal: [150, 3, 0.85], fanfare: [600, 1, 0.8], sad: [400, 1, 0.75],
};
const XFADE = 1.8;          // BGM 크로스페이드(초)
const BGM_VOL = 0.55;       // BGM 기본 볼륨 (×AUDIO.bgmVol)
const AMB_VOL = 0.16;       // 화로 앰비언스
const AMB_SCENES = new Set(['shop', 'alley']);
const MAX_BGM_CACHE = 3;    // 디코딩된 BGM 버퍼 보관 수 (곡당 ~35MB)
const STORE = 'idleforge.audio';

export const AUDIO = { sfx: true, bgm: true, bgmVol: 1, sfxVol: 1 };
try { Object.assign(AUDIO, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) {}
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(AUDIO)); } catch (e) {} };

let ctx = null, master, sfxGain, bgmGain, ambGain, ext = 'ogg', unlocked = false;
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
  if (on) updateBgm(); else setTimeout(() => { if (!AUDIO.bgm) { stopCur(0.05); want = null; } }, 1200);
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
  want = key;
  if (cur && cur.key === key) return;
  if (cur && fileOf(cur.key) === fileOf(key)) { cur.key = key; return; }
  getBgm(key).then(buf => {
    if (!buf) { if (want === key) want = null; return; }
    if (want !== key || !AUDIO.bgm) return;
    if (cur && cur.key === key) return;
    stopCur(XFADE);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); src.connect(g); g.connect(bgmGain);
    const t = ctx.currentTime, off = (offsets[key] || 0) % buf.duration;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + XFADE);
    src.start(t, off);
    cur = { key, src, gain: g, startAt: t, offset: off, dur: buf.duration };
    log('bgm play', key, off.toFixed(1));
  });
}
function stopCur(fade) {
  if (!cur) return;
  const c = cur; cur = null;
  const t = ctx.currentTime;
  offsets[c.key] = (c.offset + (t - c.startAt)) % c.dur;
  // 전투·광산 등 일회성 장면은 다음에 처음부터
  if (!(c.key === 'shop' || c.key === 'alley' || c.key === 'town' || c.key === 'field')) offsets[c.key] = 0;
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
/** play(name, {vol, rate, when, force}) — 변형 무작위 + ±4% 피치 + ±1.5dB */
function play(name, o = {}) {
  if (!ctx || !AUDIO.sfx || ctx.state !== 'running') return false;
  const [cd, maxV, baseV] = LIMIT[name] || [40, 3, 0.7];
  const now = performance.now();
  if (!o.force && now - (lastAt[name] || 0) < cd) return false;
  if ((voices[name] || 0) >= maxV) return false;
  const buf = pick(name); if (!buf) return false;
  lastAt[name] = now;
  const s = ctx.createBufferSource(); s.buffer = buf;
  s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * 0.04);
  const g = ctx.createGain(); g.gain.value = baseV * (o.vol ?? 1) * db((Math.random() * 2 - 1) * 1.5);
  s.connect(g); g.connect(sfxGain);
  voices[name] = (voices[name] || 0) + 1;
  s.onended = () => { voices[name]--; try { g.disconnect(); } catch (e) {} };
  s.start(ctx.currentTime + (o.when || 0));
  return true;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SFX = {
  clank(q = 1) { play('clank', { vol: clamp(0.35 + 0.55 * q, 0.3, 1.1), rate: 0.96 + 0.06 * clamp(q, 0, 1.5) }); },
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
};
