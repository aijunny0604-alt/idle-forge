/* 모루 룰렛: 돌림판이 돌아가며 칸마다 딸깍, 천천히 멈춘다 */
import * as G from './game.js';
import { SFX } from './audio.js';
import { FXUI } from './fx.js';

export function roulWheelHtml() {
  const sl = G.roulSlots(), n = sl.length, a = 360 / n;
  const grad = sl.map((s, i) => `${s.col} ${i * a}deg ${(i + 1) * a}deg`).join(',');
  return `<div class="wheelWrap"><div class="wPin"></div>
    <div class="wheel" style="background:conic-gradient(${grad});transform:rotate(${lastAng}deg)">${sl.map((s, i) => `<div class="wSlot ${s.big ? 'big' : ''}" style="transform:rotate(${i * a + a / 2}deg)"><span>${s.icon}</span></div>`).join('')}</div>
    <div class="wHub">🔨</div></div>
    <div class="wLegend">${sl.map(s => `<span class="${s.big ? 'big' : ''}" style="--c:${s.col}"><i></i>${s.icon} ${s.name} <em>${(s.w / sl.reduce((t, x) => t + x.w, 0) * 100).toFixed(0)}%</em></span>`).join('')}</div>`;
}

let spinning = false, lastAng = 0;
/** 결과를 미리 뽑고, 그 칸에 멈추도록 돌린다 */
export async function spinWheel(how, onDone) {
  if (spinning) return;
  const r = G.spin(how); if (!r) return;
  spinning = true;
  const wheel = document.querySelector('#panel .wheel'); if (!wheel) { spinning = false; onDone(r); return; }
  const a = 360 / r.n;
  const target = 360 * 6 + (360 - (r.i * a + a / 2)) + (Math.random() - 0.5) * a * 0.6;
  const dur = 3600, t0 = performance.now(), start = lastAng;
  let lastSlot = -1;
  await new Promise(res => {
    const step = t => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      const ang = start + (target - start) * e;
      wheel.style.transform = `rotate(${ang}deg)`; lastAng = ang % 360;
      const slot = Math.floor(((360 - (ang % 360)) % 360) / a);
      if (slot !== lastSlot) { lastSlot = slot; SFX.click(); }
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  if (r.slot.big) { SFX.fanfare(); SFX.perfect(); } else SFX.coin(4);
  { const b = (document.querySelector('#panel .wPin') || wheel).getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height + 30;   // 당첨 칸 위 이펙트
    if (r.slot.big) { FXUI.burst(x, y, r.slot.col || '#ffd166', 60); FXUI.flash('#fff2c0', 0.3, 0.4); } else FXUI.sparkle(x, y, r.slot.col || '#ffd166', 10, 0.3); }
  spinning = false;
  onDone(r);
}
export const isSpinning = () => spinning;
