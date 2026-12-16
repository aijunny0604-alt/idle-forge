/* =========================================================
   전투 모션 보조 레이어 (VRM 리네 전용) — 리타깃된 클립 위에 얹는 절차 동작
   - 상체 비틀기: 무기 손의 좌우 속도를 따라 허리·가슴이 스윙 쪽으로 감기고(스프링 → 살짝 넘쳤다 돌아옴 = 팔로스루)
   - 예비 동작: 마무리 타 직전 몸을 뒤로 젖히고 살짝 웅크림 → 맞는 순간 앞으로 쏟아짐
   - 타격 순간 앞으로 숙이는 짧은 펄스 (마무리는 더 크게)
   - 스프링본(머리카락·치마): 골반 가속도의 반대쪽으로 중력 방향을 잠깐 틀어 관성 반응을 키운다
   - 손가락: 무기 쥔 주먹(chars.js R.grip), 내린 팔 간격(R.armOut)
   chars.js 의 rig.post 훅(리타깃 직후·VRM 갱신 직전)에서 돈다.
   ========================================================= */
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 감쇠 스프링 한 걸음 (s.x 위치, s.v 속도) */
function spring(s, target, k, zeta, dt) {
  const c = 2 * Math.sqrt(k) * zeta;
  s.v += (k * (target - s.x) - c * s.v) * dt; s.x += s.v * dt;
}

export function createCombatMotion(person, { getAct, comboLen, twoHand = false } = {}) {
  const R = person?.rig;
  if (!R?.rotBone) return null;
  const vrm = person.vrm;
  R.grip = { r: 1, l: twoHand ? 1 : 0.45 };     // 무기 손은 주먹, 빈손은 반쯤 쥔 손
  R.armOut = 0.12;                               // 내린 팔 ~7° 벌림 (치마·허리 관통 방지)
  const hand = R.bone('hand_R'), hips = R.bone('hips');
  const tw = { x: 0, v: 0 }, lean = { x: 0, v: 0 }, hy = { x: 0, v: 0 }, hz = { x: 0, v: 0 };
  const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _a = new THREE.Vector3(), _g = new THREE.Vector3();
  let prevX = null, vx = 0, w = 0;
  // 스프링본 원래 값
  const joints = vrm?.springBoneManager ? [...(vrm.springBoneManager.joints || [])] : [];
  const base = joints.map(j => ({ p: j.settings.gravityPower || 0, d: j.settings.gravityDir.clone(), drag: j.settings.dragForce ?? 0.4, stiff: j.settings.stiffness ?? 1 }));
  const hp = { prev: null, vel: new THREE.Vector3(), acc: new THREE.Vector3() };
  const imp = new THREE.Vector3();
  let landT = 0, fallV = 0, damp = 0;            // 착지 감쇠: 빠르게 떨어지다 멈추면 잠깐 스프링본 저항·강성을 올려 머리카락이 위로 튀어 오르지 않게
  R.ik = { lock: 0, maxD: 0.45 };                // 발 IK (chars.js footIK): 공격 중 디딘 발 고정 + 바닥 아래로 꺼짐 방지

  function post(dt) {
    if (!(dt > 0)) { apply(); return; }   // 정지(대화창·0배속): 적분 없이 현재 오프셋만 다시 얹는다(포즈 튐 방지)
    const a = getAct?.();
    const on = !!a && (a.kind === 'basic' || a.kind === 'q');
    w += ((on ? 1 : 0) - w) * Math.min(1, dt * (on ? 14 : 6));
    if (R.ik) R.ik.lock = on && !a.ab?.dash && !a.ab?.leap ? 1 : 0;   // 돌진·도약 기술은 몸이 크게 움직이므로 발 고정 안 함
    // 무기 손의 몸 기준(루트 로컬: +Z 앞, +X 왼쪽) 좌우 속도
    if (hand) {
      hand.getWorldPosition(_p); person.root.worldToLocal(_p);
      if (prevX != null && dt > 0.0015) vx += ((_p.x - prevX) / dt - vx) * Math.min(1, dt * 30);
      prevX = _p.x;
    }
    // 목표값
    let twT = 0, leanT = 0, hyT = 0, hzT = 0;
    if (on) {
      const n = comboLen?.() || 1, fin = a.kind === 'basic' && a.step === n - 1, h = Math.max(0.08, a.hitAt), t = a.t;
      twT = clamp(vx * 0.05, -0.28, 0.28);
      // 예비 동작(맞기 전): 뒤로 젖히고 웅크림 — 마무리는 크게, 일반 타는 아주 살짝
      const ant = sstep(0, h * 0.55, t) * (1 - sstep(h * 0.6, h * 0.95, t));
      const A = fin ? 1 : 0.3;
      leanT -= 0.17 * A * ant; hyT -= 0.05 * A * ant; hzT -= 0.06 * A * ant;
      // 맞는 순간: 앞으로 쏟아지는 펄스
      if (t >= h * 0.8) { const p = Math.exp(-Math.max(0, t - h) / (fin ? 0.2 : 0.11)) * sstep(h * 0.8, h, t); leanT += (fin ? 0.26 : 0.14) * p; hyT -= (fin ? 0.06 : 0.02) * p; hzT += (fin ? 0.06 : 0.025) * p; }
    }
    spring(tw, twT * w, 170, 0.5, dt);
    spring(lean, leanT * w, 300, 0.65, dt);
    spring(hy, hyT * w, 300, 0.7, dt);
    spring(hz, hzT * w, 300, 0.7, dt);
    apply();
    springImpulse(dt);
  }
  function apply() {
    // 적용: 비틀기는 척추 3마디에 나눠서, 머리는 반대로 조금 돌려 시선 유지
    if (Math.abs(tw.x) > 1e-4) {
      R.rotBone('N_spine', UP, tw.x * 0.3); R.rotBone('N_chest', UP, tw.x * 0.35); R.rotBone('N_upperChest', UP, tw.x * 0.35);
      R.rotBone('N_neck', UP, -tw.x * 0.45);
    }
    if (Math.abs(lean.x) > 1e-4) { R.rotBone('N_spine', SIDE, lean.x * 0.45); R.rotBone('N_chest', SIDE, lean.x * 0.55); }
    if (Math.abs(hy.x) + Math.abs(hz.x) > 1e-4) R.hipShift(0, hy.x, hz.x);
  }
  function springImpulse(dt) {
    // 스프링본: 골반(월드) 가속도 반대쪽으로 중력 방향을 잠깐 튼다 — 머리카락·치마가 관성으로 뒤로 끌렸다 앞으로 휘감김
    if (joints.length && hips) {
      hips.getWorldPosition(_h);
      if (hp.prev && dt > 0.0015) {
        _a.copy(_h).sub(hp.prev).divideScalar(dt);           // 속도
        const acc = _g.copy(_a).sub(hp.vel).divideScalar(dt); // 가속도
        hp.acc.lerp(acc, Math.min(1, dt * 25)); hp.vel.copy(_a);
        imp.copy(hp.acc).multiplyScalar(-0.028);
        imp.y *= 0.25;                                         // 위아래(점프·착지)는 이미 물리로 크게 반응 → 수평 관성 위주
        if (imp.length() > 1.2) imp.setLength(1.2);
      } else if (hp.prev) imp.multiplyScalar(0.98);
      hp.prev = (hp.prev || new THREE.Vector3()).copy(_h);
      // 착지 감지: 골반이 빠르게(>1.1m/s) 떨어지다 거의 멈춤 → 0.5초 동안 저항·강성 올림(처졌다 튀어 오르는 반동 억제)
      if (dt > 0.0015) {
        const vy = hp.vel.y;
        fallV = vy < 0 ? Math.max(fallV * Math.exp(-dt * 3), -vy) : fallV * Math.exp(-dt * 8);
        if (fallV > 1.1 && vy > -0.35) { landT = 0.5; fallV = 0; }
        landT = Math.max(0, landT - dt);
        const want = landT > 0 ? sstep(0, 0.2, landT) : 0;
        damp += (want - damp) * Math.min(1, dt * (want > damp ? 30 : 6));
        // 빠른 위아래 이동(점프·낙하)은 머리카락 꼬리도 그만큼 같이 옮겨 관성 지연을 줄인다 → 떨어질 때 위로 뻗고, 착지 때 처졌다 튀어 오르는 것 방지
        const kV = clamp((Math.abs(vy) - 0.4) / 1.2, 0, 0.8), dy = vy * dt * kV;
        if (Math.abs(dy) > 1e-5) for (const j of joints) { if (j._currentTail) { j._currentTail.y += dy; j._prevTail.y += dy; } }
      }
      const on2 = imp.lengthSq() > 1e-4;
      for (let i = 0; i < joints.length; i++) {
        const s = joints[i].settings, b = base[i];
        if (damp > 0.01) { s.dragForce = b.drag + (Math.max(b.drag, 0.85) - b.drag) * damp; s.stiffness = b.stiff * (1 + 1.5 * damp); }
        else if (s.dragForce !== b.drag) { s.dragForce = b.drag; s.stiffness = b.stiff; }
        if (!on2) { if (s.gravityPower !== b.p) { s.gravityPower = b.p; s.gravityDir.copy(b.d); } continue; }
        _g.copy(b.d).multiplyScalar(b.p).add(imp);
        const L = _g.length(); s.gravityPower = L; if (L > 1e-5) s.gravityDir.copy(_g).divideScalar(L);
      }
    }
  }
  R.post = post;
  return (R.cmo = { post, state: () => ({ tw: tw.x, lean: lean.x, hy: hy.x, hz: hz.x, imp: imp.length(), w }), dispose() { R.post = null; R.ik = null; joints.forEach((j, i) => { const s = j.settings, b = base[i]; s.gravityPower = b.p; s.gravityDir.copy(b.d); s.dragForce = b.drag; s.stiffness = b.stiff; }); } });
}
