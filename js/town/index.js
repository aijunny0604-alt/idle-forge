/* =========================================================
   마을·들판 (디아블로식 핵앤슬래시) — 진입·맵 이동 관리
   - 전투·조작·카메라·HUD 는 던전과 같은 엔진: js/dungeon/index.js runDungeon(h, { map })
   - 맵 정의: js/town/maps.js (town · meadow · mine), 재료·드롭·재생성: js/town/gather.js
   - 대장간 문 → 공방 장면, 광산 굴 → 대장간의 🏹 모험 패널(던전)
   ========================================================= */
import * as G from '../game.js';
import { W } from '../world.js';
import * as U from '../ui.js';
import { UI } from '../ui.js';
import { setScene } from '../audio.js';
import { whenChar } from '../chars.js';
import { MAPS } from './maps.js';
import { townState, ZONES, zoneDefs } from './gather.js';

let active = false;
export const inTown = () => active;

export async function enterTown({ map = 'town' } = {}) {
  if (active || UI.busy) return;
  active = true; W.town = true;
  U.closePanel?.(); U.closeModal?.();
  document.body.classList.add('town');
  const st = townState(); st.at = 'town'; G.save();
  try { await Promise.race([whenChar('rine', 8000), new Promise(r => setTimeout(r, 8000))]); } catch (e) {}
  let next = map, from = null;
  const total = {};
  try {
    const { runDungeon } = await import('../dungeon/index.js');
    while (MAPS[next] && active) {
      const M = MAPS[next](from);
      const z = ZONES[next];
      const h = { ...(z ? zoneDefs(z).h : G.HUNTS[0]), ...M.hud };
      st.map = next; G.save();
      const res = await runDungeon(h, { map: M });
      // 남은 전리품(마지막 1초 등)을 창고로
      const got = Object.fromEntries(Object.entries(res.loot || {}).filter(([, n]) => n > 0));
      if (Object.keys(got).length) G.addGot(got);
      for (const [k, n] of Object.entries(got)) total[k] = (total[k] || 0) + n;
      G.save();
      from = next; next = res.next;
    }
  } catch (e) { console.error('[town] failed', e); U.toast('마을을 불러오지 못했어요'); next = 'forge'; }
  leave(next);
}
function leave(next) {
  active = false; W.town = false; W.mg = false;
  const st = townState(); st.at = 'forge'; st.map = null; G.save();
  document.body.classList.remove('town');
  setScene(G.S.stage === 0 ? 'alley' : 'shop');
  dispatchEvent(new Event('resize'));
  if (next === 'dungeon') setTimeout(() => { U.openPanel('hunt'); U.toast('🕳️ 바위골 굴 — 사냥터를 골라 던전으로 들어가요'); }, 300);
}
export function exitTown() { window.__dg?.finish?.('retreat'); }
window.__town = { enterTown, exitTown, get active() { return active; } };
