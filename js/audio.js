/* 합성 효과음 + 잔잔한 오르골 배경음 (외부 파일 없음) */
let ctx, master, sfxGain, bgmGain, started = false;
export const AUDIO = { sfx: true, bgm: true };
function ensure() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(master);
  bgmGain = ctx.createGain(); bgmGain.gain.value = 0.22; bgmGain.connect(master);
  return ctx;
}
export function unlockAudio() { ensure(); if (ctx.state === 'suspended') ctx.resume(); if (!started) { started = true; startBgm(); } }
export function setBgm(on) { AUDIO.bgm = on; if (bgmGain) bgmGain.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.3); }
export function setSfx(on) { AUDIO.sfx = on; if (sfxGain) sfxGain.gain.value = on ? 0.7 : 0; }

function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, dest) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.02);
  return o;
}
function noise(dur, vol, filterFreq, type = 'bandpass', when = 0) {
  const t = ctx.currentTime + when;
  const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 1.2;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t);
}
export const SFX = {
  clank(q = 1) { if (!ctx) return; const b = 520 + Math.random() * 60; [1, 2.76, 5.4, 8.9].forEach((m, i) => tone(b * m, 0.5 / (i + 1) + 0.1, 'triangle', 0.22 / (i + 1) * q)); noise(0.06, 0.4 * q, 3000); },
  perfect() { if (!ctx) return; [0, 0.06, 0.12].forEach((w, i) => tone([1046, 1318, 1568][i], 0.25, 'sine', 0.18, w)); },
  good() { if (!ctx) return; tone(880, 0.18, 'sine', 0.15); },
  miss() { if (!ctx) return; tone(220, 0.25, 'square', 0.06); },
  hiss() { if (!ctx) return; noise(1.4, 0.35, 5000, 'highpass'); },
  whoosh() { if (!ctx) return; noise(0.5, 0.25, 900); },
  fire() { if (!ctx) return; noise(0.8, 0.18, 400, 'lowpass'); },
  coin(n = 5) { if (!ctx) return; for (let i = 0; i < n; i++) { tone(1600 + Math.random() * 400, 0.12, 'square', 0.04, i * 0.05); tone(2400, 0.08, 'sine', 0.06, i * 0.05 + 0.02); } },
  pop() { if (!ctx) return; tone(660, 0.08, 'sine', 0.15); tone(990, 0.08, 'sine', 0.1, 0.04); },
  click() { if (!ctx) return; tone(1200, 0.04, 'sine', 0.08); },
  bell() { if (!ctx) return; tone(1760, 0.8, 'sine', 0.12); tone(2637, 0.6, 'sine', 0.06); },
  reveal(g) { if (!ctx) return; const base = [523, 587, 659, 784, 880, 1046]; for (let i = 0; i <= g + 2; i++) tone(base[i % 6] * (i >= 6 ? 2 : 1), 0.4, 'triangle', 0.12, i * 0.09); if (g >= 4) tone(1046, 1.6, 'sine', 0.12, (g + 2) * 0.09); },
  fanfare() { if (!ctx) return; [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.12)); },
  sad() { if (!ctx) return; tone(392, 0.25, 'triangle', 0.1); tone(330, 0.35, 'triangle', 0.1, 0.15); },
};

/* 오르골풍 펜타토닉 루프 */
function startBgm() {
  const scale = [0, 2, 4, 7, 9, 12, 14, 16];
  const chords = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
  const root = 60, bpm = 76, beat = 60 / bpm;
  let bar = 0, next = ctx.currentTime + 0.2;
  const midi = m => 440 * Math.pow(2, (m - 69) / 12);
  function schedule() {
    while (next < ctx.currentTime + 1.5) {
      const ch = chords[bar % 4];
      ch.forEach(n => tone(midi(root - 12 + n), beat * 3.8, 'sine', 0.05, next - ctx.currentTime, bgmGain));
      for (let s = 0; s < 8; s++) {
        if (Math.random() < (s % 2 ? 0.35 : 0.7)) {
          const n = scale[Math.floor(Math.random() * scale.length)] + ch[0] % 12;
          tone(midi(root + 12 + n), beat * 1.2, 'triangle', 0.045, next - ctx.currentTime + s * beat / 2, bgmGain);
        }
      }
      next += beat * 4; bar++;
    }
    setTimeout(schedule, 400);
  }
  schedule();
}
