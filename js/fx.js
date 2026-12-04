import * as THREE from 'three';
import { SPR } from './toon.js';

/* 스프라이트 파티클 풀 */
const pool = [];
let scene;
export function initFx(s) { scene = s; }
function get(tex, blending) {
  let p = pool.find(p => !p.alive && p.tex === tex && p.blend === blending);
  if (!p) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending });
    const sp = new THREE.Sprite(mat); scene.add(sp);
    p = { sp, tex, blend: blending, alive: false }; pool.push(p);
  }
  p.alive = true; p.sp.visible = true;
  return p;
}
/**
 * o: { tex, pos, vel, grav, life, size, size2, color, blend, spin, drag }
 */
export function emit(o) {
  const p = get(o.tex || SPR.soft, o.blend ?? THREE.AdditiveBlending);
  p.sp.position.copy(o.pos);
  p.vel = (o.vel || new THREE.Vector3()).clone();
  p.grav = o.grav ?? 0; p.life = p.max = o.life ?? 1; p.s0 = o.size ?? 0.1; p.s1 = o.size2 ?? p.s0;
  p.drag = o.drag ?? 0; p.fadeIn = o.fadeIn ?? 0;
  p.sp.material.color.set(o.color || '#ffffff');
  p.sp.material.rotation = o.rot ?? 0; p.spin = o.spin ?? 0;
  p.alpha = o.alpha ?? 1;
  p.sp.scale.setScalar(p.s0);
  return p;
}
export function updateFx(dt) {
  for (const p of pool) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; p.sp.visible = false; continue; }
    p.vel.y -= p.grav * dt;
    if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
    p.sp.position.addScaledVector(p.vel, dt);
    const k = 1 - p.life / p.max;
    p.sp.scale.setScalar(p.s0 + (p.s1 - p.s0) * k);
    p.sp.material.rotation += p.spin * dt;
    const fi = p.fadeIn ? Math.min(1, k / p.fadeIn) : 1;
    p.sp.material.opacity = p.alpha * fi * Math.min(1, p.life / (p.max * 0.4));
  }
}
const R = (a, b) => a + Math.random() * (b - a);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const FX = {
  sparks(pos, n = 18, power = 1) {
    for (let i = 0; i < n; i++) emit({ tex: SPR.spark, pos, vel: v3(R(-2, 2) * power, R(1, 3.5) * power, R(-1, 1.5) * power), grav: 7, life: R(0.3, 0.7), size: R(0.05, 0.1), size2: 0.01, color: ['#fff3b0', '#ffc94a', '#ff8a2a'][i % 3], spin: R(-10, 10) });
  },
  ember(pos) { emit({ tex: SPR.soft, pos: pos.clone().add(v3(R(-0.3, 0.3), 0, R(-0.1, 0.1))), vel: v3(R(-0.1, 0.1), R(0.5, 1.1), R(0, 0.15)), life: R(1, 2), size: R(0.03, 0.06), size2: 0.01, color: '#ff9a3a' }); },
  smoke(pos, n = 1, color = '#d8d0c8') { for (let i = 0; i < n; i++) emit({ tex: SPR.smoke, pos: pos.clone().add(v3(R(-0.1, 0.1), 0, R(-0.1, 0.1))), vel: v3(R(-0.15, 0.15), R(0.4, 0.8), R(-0.05, 0.1)), life: R(1.5, 2.5), size: 0.2, size2: R(0.7, 1.1), color, blend: THREE.NormalBlending, alpha: 0.35, spin: R(-0.5, 0.5) }); },
  steam(pos) { for (let i = 0; i < 26; i++) emit({ tex: SPR.smoke, pos: pos.clone().add(v3(R(-0.25, 0.25), 0, R(-0.25, 0.25))), vel: v3(R(-0.4, 0.4), R(1, 2.2), R(-0.3, 0.3)), drag: 1.2, life: R(1, 1.8), size: 0.2, size2: R(0.6, 1), color: '#ffffff', blend: THREE.NormalBlending, alpha: 0.6, fadeIn: 0.1 }); },
  splash(pos) { for (let i = 0; i < 14; i++) emit({ tex: SPR.soft, pos, vel: v3(R(-1, 1), R(1.5, 2.8), R(-1, 1)), grav: 9, life: R(0.4, 0.7), size: 0.06, size2: 0.03, color: '#bfeaff', blend: THREE.NormalBlending }); },
  hearts(pos, n = 5) { for (let i = 0; i < n; i++) emit({ tex: SPR.heart, pos: pos.clone().add(v3(R(-0.2, 0.2), 0, 0)), vel: v3(R(-0.3, 0.3), R(0.6, 1.1), 0), life: R(1, 1.6), size: 0.12, size2: 0.2, blend: THREE.NormalBlending, fadeIn: 0.15 }); },
  coins(pos, n = 10) { for (let i = 0; i < n; i++) emit({ tex: SPR.coin, pos, vel: v3(R(-1.2, 1.2), R(2, 3.5), R(-0.6, 0.8)), grav: 8, life: R(0.6, 1), size: 0.13, size2: 0.11, blend: THREE.NormalBlending, spin: R(-6, 6) }); },
  sparkleAround(pos, color, n = 1, r = 0.4) { for (let i = 0; i < n; i++) emit({ tex: SPR.spark, pos: pos.clone().add(v3(R(-r, r), R(-r, r), R(-r * 0.5, r * 0.5))), vel: v3(0, R(0.05, 0.25), 0), life: R(0.6, 1.2), size: 0.01, size2: R(0.08, 0.16), color, spin: R(-3, 3), fadeIn: 0.3 }); },
  burst(pos, color, n = 40) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = R(-0.6, 1); emit({ tex: SPR.spark, pos, vel: v3(Math.cos(a) * 3, e * 3, Math.sin(a) * 2), drag: 2.5, life: R(0.7, 1.3), size: R(0.08, 0.16), size2: 0.02, color, spin: R(-8, 8) }); } },
  dust(pos) { emit({ tex: SPR.soft, pos, vel: v3(R(-0.03, 0.03), R(-0.02, 0.04), R(-0.03, 0.03)), life: R(4, 7), size: R(0.015, 0.03), color: '#fff2d0', alpha: 0.7, fadeIn: 0.3 }); },
  zzz(pos) { emit({ tex: SPR.z, pos, vel: v3(0.08, 0.25, 0), life: 2.2, size: 0.05, size2: 0.14, blend: THREE.NormalBlending, fadeIn: 0.2 }); },
};
