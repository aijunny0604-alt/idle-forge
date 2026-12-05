/* 장비 외형 어댑터 — 공용 모듈 js/equip/ (README.md 의 API) 을 쓴다.
   visual.js / state.js 가 아직 없거나 실패하면, 상점과 같은 절차 무기(models.js buildItem)를 손에 쥐여 주는 최소 대체만 한다.
   (던전 쪽에 무기 메쉬 시스템을 따로 두지 않기 위한 얇은 층)
     visual.js : equipPerson(person, {mode:'dungeon'}) → { mainHand:{tip,fx,len}, ... }, detachEquip, itemFxColors
     state.js  : rollBossDrops(huntId, {boss, luck}) → 저장에 바로 지급하고 [{type,id,n,name,icon,isNew}] 반환
     game.js   : G.on('equipChanged', …) — 던전 안에서 장비가 바뀌면 다시 입힌다 */
import * as THREE from 'three';
import { buildItem } from '../models.js';
import { partMesh } from './assets.js';

let VIS = null, ST = null;
export const equipReady = (async () => {
  try { VIS = await import('../equip/visual.js'); await VIS.equipReady; } catch { VIS = null; }
  try { ST = await import('../equip/state.js'); } catch { ST = null; }
})();
export const hasEquipModule = () => !!VIS;

const WLEN = { dagger: 0.5, sword: 0.95, axe: 0.85, spear: 1.7, great: 1.35, rapier: 1.0, crown: 0.35 };

/** 저장된 장비(무기·방어구·망치·의상)를 인물에 입힌다 → { tip, fx, module } */
export function dressPerson(person, w) {
  if (VIS?.equipPerson) {
    try {
      const H = VIS.equipPerson(person, { mode: 'dungeon', drawn: true });
      return { tip: H?.mainHand?.tip || null, fx: H?.mainHand?.fx || (w && VIS.itemFxColors?.(w)) || null, module: true, H };
    } catch (e) { console.warn('[dungeon] js/equip equipPerson 실패 — 대체 무기 사용', e); }
  }
  // ---- 대체: 상점과 같은 절차 무기 (등급·금속·보석이 그대로 보인다) ----
  const hand = person.P?.arms?.[0]?.hand; if (!hand) return { tip: null, fx: null, module: false };
  const s = person.handScale || 1, rotX = person.kind === 'kk' ? 0 : Math.PI / 2;
  const holder = new THREE.Group(); holder.rotation.x = rotX; holder.name = 'dgWeapon';
  let tip = null;
  if (w) {
    const wpn = buildItem({ bp: w.bp, metal: w.metal, gem: w.gem, g: w.g });
    const wLen = WLEN[w.bp] || 0.9, sz = wpn.userData.size;
    wpn.scale.setScalar(wLen / Math.max(sz.y, 0.01) * s); wpn.position.y = wLen * 0.32 * s; holder.add(wpn);
    tip = new THREE.Object3D(); tip.position.y = wLen * 0.45 / wpn.scale.y * s; wpn.add(tip);
  } else { const ham = partMesh('Skeleton_Axe', 0.35); ham.scale.multiplyScalar(s); holder.add(ham); }
  holder.traverse(o => { if (o.isMesh) o.castShadow = true; });
  hand.add(holder);
  return { tip, fx: null, module: false, holder };
}
export function undress(person, dressed) {
  if (dressed?.module && VIS?.detachEquip) { for (const s of ['mainHand', 'offHand', 'head', 'back', 'body']) try { VIS.detachEquip(person, s); } catch {} return; }
  dressed?.holder?.parent?.remove(dressed.holder);
}
/** 보스 처치 장비 드롭(의상·망치·모자·천) — state.js 가 저장에 바로 지급한다 */
export function bossEquipDrops(huntId, luck = 0) {
  try { return ST?.rollBossDrops?.(huntId, { boss: true, luck }) || []; } catch (e) { console.warn('[dungeon] equip drop', e); return []; }
}
