/* 메인 장면 상시 이펙트: 발걸음 먼지 · 화덕 불길 레이어 · 공개 오라 · 자동 품질 조절
   (world.js 캐릭터 코드를 건드리지 않고 매 프레임 상태만 읽는다) */
import * as THREE from 'three';
import { FX, fxBind } from './fx.js';
import { postTick, QUALITY } from './post.js';
import { W } from './world.js';
import { GRADES } from './data.js';

const steps = new WeakMap();
let fireAcc = 0, aura = null;
const _p = new THREE.Vector3();

export function initFxWorld() { fxBind({ cam: W.cam, camera: W.camera }); }

export function fxTick(dt) {
  postTick(dt);
  if (W.mg) return;     // 미니게임 화면에선 메인 장면을 그리지 않는다
  // 발걸음 먼지: 걷는 동안 0.55유닛마다 발밑에 툰 먼지 뭉치
  const people = [W.smith, ...(W.customers ? W.customers.values() : []), ...(W.apprentices || [])];
  for (const p of people) {
    if (!p?.root || !p.anim) continue;
    const pos = p.root.position; let s = steps.get(p);
    if (!s) { s = { x: pos.x, z: pos.z, d: 0 }; steps.set(p, s); }
    const d = Math.hypot(pos.x - s.x, pos.z - s.z); s.x = pos.x; s.z = pos.z;
    if (p.anim.mode === 'walk' && d < 0.5) {
      s.d += d;
      if (s.d > 0.55) { s.d = 0; FX.footstep(_p.set(pos.x, 0.06, pos.z), W.street ? '#d6c2a2' : '#e9d8bf'); }
    }
  }
  // 화덕 불길: 툰 불꽃 메쉬 위에 가산 불길 결을 얹어 일렁이게 (풀무질할수록 세게)
  if (W.firePos) {
    const boost = W.fireBoost || 1;
    fireAcc += dt * 9 * boost * QUALITY.particles;
    while (fireAcc > 1) { fireAcc--; FX.fire(_p.set(W.firePos.x + (Math.random() - 0.5) * 0.3, W.firePos.y - 0.15, W.firePos.z + 0.1), 1, boost); }
  }
}

/** 아이템 공개 순간: 등급색 폭발·고리·(3+)빛기둥 + 공개 동안 오라 */
export function revealFx(it) {
  const pos = W.revealG.position.clone(), col = GRADES[it.g].color;
  aura?.stop();
  FX.reveal(pos, col, it.g);
  aura = it.g >= 1 ? FX.aura(pos, col, it.g) : null;
}
export function hideRevealFx() { aura?.stop(); aura = null; }
