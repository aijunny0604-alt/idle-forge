/* =========================================================
   마을·들판 (디아블로식 핵앤슬래시) — 진입·맵 이동 관리
   - 전투·조작·카메라·HUD 는 던전과 같은 엔진: js/dungeon/index.js runDungeon(h, { map })
   - 맵 정의: js/town/maps.js (town · meadow · mine), 재료·드롭·재생성: js/town/gather.js
   - 대장간 문 → 공방 장면, 광산 굴 → 대장간의 🏹 모험 패널(던전)
   ========================================================= */
import * as G from '../game.js';
import { W, camTo, render } from '../world.js';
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
  restoreForge();
  try { setScene(G.S.stage === 0 ? 'alley' : 'shop'); } catch (e) { console.warn('[town] scene', e); }
  dispatchEvent(new Event('resize'));
  if (next === 'dungeon') setTimeout(() => { U.openPanel('hunt'); U.toast('🕳️ 바위골 굴 — 사냥터를 골라 던전으로 들어가요'); }, 300);
}
/** 공방 장면을 확실히 되살린다 — 던전 엔진은 마지막 프레임을 '리네를 뺀 마을'로 그리고 끝나므로,
 *  메인 장면이 바로 다시 그려지지 않으면 그 장면이 화면에 남는다 (피드백 mxbo36ru: 복귀했는데 캐릭터만 사라짐) */
function restoreForge() {
  try {
    document.getElementById('dg')?.remove(); document.body.classList.remove('dg');
    const s = W.smith;
    if (s?.root) {
      if (s.root.parent !== W.scene) W.scene.add(s.root);
      s.root.visible = true;
    }
    if (!UI.busy) camTo('home');
    W.cam.pos.copy(W.cam.tPos); W.cam.look.copy(W.cam.tLook); W.cam.vel.set(0, 0, 0); W.cam.lvel.set(0, 0, 0);   // 카메라도 바로 공방 자리로
    W.camera.position.copy(W.cam.pos); W.camera.lookAt(W.cam.look);
    render();                             // 남아 있던 마을 프레임을 즉시 공방 장면으로 덮는다
  } catch (e) { console.warn('[town] restore forge', e); }
}
export function exitTown() { window.__dg?.finish?.('retreat'); }
window.__town = { enterTown, exitTown, get active() { return active; } };
