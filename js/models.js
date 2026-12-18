import * as THREE from 'three';
import { toon, mk, rbox, outline, TEX, canvasTex } from './toon.js';
import { MT, GM, GRADES } from './data.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const G = () => new THREE.Group();

/* =========================================================
   아이템 (도안 × 금속 × 보석 × 등급)
   기준: 길이 약 1, +Y 방향, 원점 = 손잡이 근처
   ========================================================= */
function metalMat(metalId, grade, hot) {
  const m = MT[metalId];
  if (hot) return toon('#ffb36b', { emissive: '#ff6a1a', ei: 1.1, unique: true });
  if (m.glow) return toon(m.c[1], { emissive: m.glow, ei: 0.35 });
  // 고철: 팔레트 c[1]은 녹슨 갈색이라 나무처럼 보임 → 거친 쇳빛 회색(forgeart 고철 #9a9188보다 한 톤 어둡게: 툰 단색이라 밝으면 도자기처럼 보임)
  const col = metalId === 'scrap' ? '#7e7870' : m.c[1];
  return toon(col, grade >= 4 ? { emissive: GRADES[grade].color, ei: 0.12 } : {});
}
function gemMesh(gemId, r = 0.05) {
  const g = GM[gemId];
  if (!g || g.id === 'none') return null;
  const mesh = mk(new THREE.OctahedronGeometry(r, 0), g.c[1], { emissive: g.c[1], ei: 0.35, ot: 0.012 });
  mesh.scale.set(1, 1.25, 0.7);
  return mesh;
}
function bladeShape(wBot, len, tip, wTop = wBot) {
  const s = new THREE.Shape();
  s.moveTo(-wBot / 2, 0); s.lineTo(wBot / 2, 0); s.lineTo(wTop / 2, len); s.lineTo(0, len + tip); s.lineTo(-wTop / 2, len); s.closePath();
  return s;
}
function extrude(shape, depth, bevel = 0.012) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2); geo.computeVertexNormals();
  return geo;
}
const LEATHER = '#6b4226', WOOD = '#a0703f', TRIM = '#e8b64a';

export function buildItem({ bp, metal, gem = 'none', g = 0 }, hot = false) {
  const root = G(), M = metalMat(metal, g, hot);
  const add = (mesh) => { root.add(mesh); return mesh; };
  const metalMesh = (geo, o = {}) => mk(geo, null, { mat: M, ...o });
  const pommel = (y, r = 0.045) => { const gm = gemMesh(gem, r * 1.1); if (gm) { gm.position.y = y; add(gm); } else add(mk(new THREE.SphereGeometry(r, 14, 10), TRIM, { pos: [0, y, 0] })); };
  const trimColor = g >= 3 ? TRIM : MT[metal].c[2];

  switch (bp) {
    case 'horseshoe': {
      const t = metalMesh(new THREE.TorusGeometry(0.24, 0.055, 10, 28, Math.PI * 1.35), { rot: [0, 0, -Math.PI * 0.175 + Math.PI / 2 - Math.PI * 0.5] });
      t.rotation.z = Math.PI * 0.825 - Math.PI; t.position.y = 0.3; add(t);
      const gm = gemMesh(gem, 0.045); if (gm) { gm.position.set(0, 0.06, 0.04); add(gm); }
      break;
    }
    case 'dagger': {
      add(metalMesh(extrude(bladeShape(0.11, 0.32, 0.12, 0.08), 0.025), { pos: [0, 0.2, 0] }));
      add(mk(rbox(0.26, 0.05, 0.07, 0.02), trimColor, { pos: [0, 0.18, 0] }));
      add(mk(new THREE.CylinderGeometry(0.032, 0.035, 0.16, 10), LEATHER, { pos: [0, 0.08, 0] }));
      pommel(-0.02, 0.04);
      break;
    }
    case 'sword': {
      add(metalMesh(extrude(bladeShape(0.11, 0.62, 0.13, 0.095), 0.028), { pos: [0, 0.27, 0] }));
      add(mk(rbox(0.36, 0.055, 0.08, 0.025), trimColor, { pos: [0, 0.25, 0] }));
      add(mk(new THREE.CylinderGeometry(0.03, 0.034, 0.2, 10), LEATHER, { pos: [0, 0.13, 0] }));
      pommel(0.01);
      break;
    }
    case 'great': {
      add(metalMesh(extrude(bladeShape(0.19, 0.8, 0.18, 0.16), 0.035), { pos: [0, 0.34, 0] }));
      const gd = mk(rbox(0.56, 0.07, 0.1, 0.03), trimColor, { pos: [0, 0.31, 0] }); add(gd);
      add(mk(new THREE.SphereGeometry(0.05, 12, 8), trimColor, { pos: [-0.28, 0.31, 0] }));
      add(mk(new THREE.SphereGeometry(0.05, 12, 8), trimColor, { pos: [0.28, 0.31, 0] }));
      add(mk(new THREE.CylinderGeometry(0.035, 0.04, 0.3, 10), LEATHER, { pos: [0, 0.14, 0] }));
      pommel(-0.03, 0.055);
      const gm = gemMesh(gem, 0.045); if (gm) { gm.position.set(0, 0.31, 0.055); root.add(gm); }
      break;
    }
    case 'rapier': {
      add(metalMesh(extrude(bladeShape(0.045, 0.72, 0.08, 0.03), 0.02, 0.006), { pos: [0, 0.27, 0] }));
      add(mk(new THREE.TorusGeometry(0.09, 0.014, 8, 20, Math.PI * 1.4), trimColor, { pos: [0, 0.18, 0], rot: [0, Math.PI / 2, 0] }));
      add(mk(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), trimColor, { pos: [0, 0.26, 0] }));
      add(mk(new THREE.CylinderGeometry(0.026, 0.03, 0.18, 10), LEATHER, { pos: [0, 0.16, 0] }));
      pommel(0.05, 0.038);
      break;
    }
    case 'axe': {
      add(mk(new THREE.CylinderGeometry(0.03, 0.036, 0.95, 10), WOOD, { pos: [0, 0.42, 0] }));
      const s = new THREE.Shape();
      s.moveTo(0, 0.08); s.lineTo(0.12, 0.12); s.quadraticCurveTo(0.34, 0.24, 0.3, -0.02); s.quadraticCurveTo(0.34, -0.26, 0.12, -0.14); s.lineTo(0, -0.1); s.closePath();
      add(metalMesh(extrude(s, 0.04), { pos: [0.02, 0.78, 0] }));
      const b = new THREE.Shape(); b.moveTo(0, 0.06); b.lineTo(-0.14, 0); b.lineTo(0, -0.06); b.closePath();
      add(metalMesh(extrude(b, 0.035), { pos: [-0.02, 0.78, 0] }));
      const gm = gemMesh(gem, 0.04); if (gm) { gm.position.set(0.02, 0.78, 0.04); add(gm); }
      add(mk(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10), trimColor, { pos: [0, 0.02, 0] }));
      break;
    }
    case 'spear': {
      add(mk(new THREE.CylinderGeometry(0.025, 0.03, 1.15, 10), WOOD, { pos: [0, 0.45, 0] }));
      const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.1, 0.12, 0, 0.32); s.quadraticCurveTo(-0.1, 0.12, 0, 0);
      add(metalMesh(extrude(s, 0.03), { pos: [0, 1.02, 0] }));
      add(mk(new THREE.CylinderGeometry(0.04, 0.03, 0.07, 10), trimColor, { pos: [0, 1.02, 0] }));
      const gm = gemMesh(gem, 0.035); if (gm) { gm.position.set(0, 1.1, 0.03); add(gm); }
      break;
    }
    case 'shield': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.42); s.bezierCurveTo(0.12, 0.38, 0.26, 0.4, 0.32, 0.36); s.bezierCurveTo(0.34, 0.05, 0.22, -0.18, 0, -0.32);
      s.bezierCurveTo(-0.22, -0.18, -0.34, 0.05, -0.32, 0.36); s.bezierCurveTo(-0.26, 0.4, -0.12, 0.38, 0, 0.42);
      const rim = mk(extrude(s, 0.05), MT[metal].c[2], { pos: [0, 0.42, -0.01] }); add(rim);
      const face = metalMesh(extrude(s, 0.05), { pos: [0, 0.43, 0.012], scale: [0.86, 0.86, 1] }); add(face);
      add(mk(rbox(0.06, 0.6, 0.02, 0.01), trimColor, { pos: [0, 0.45, 0.05] }));
      add(mk(rbox(0.5, 0.06, 0.02, 0.01), trimColor, { pos: [0, 0.6, 0.05] }));
      const gm = gemMesh(gem, 0.06); if (gm) { gm.position.set(0, 0.6, 0.07); add(gm); } else add(mk(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), trimColor, { pos: [0, 0.6, 0.05], rot: [Math.PI / 2, 0, 0] }));
      break;
    }
    case 'helm': {
      const dome = metalMesh(new THREE.SphereGeometry(0.24, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), { pos: [0, 0.34, 0] }); add(dome);
      add(metalMesh(new THREE.CylinderGeometry(0.235, 0.25, 0.22, 24, 1, true), { pos: [0, 0.22, 0] }));
      add(mk(rbox(0.3, 0.035, 0.05, 0.01), '#1d1410', { pos: [0, 0.26, 0.23], outline: false }));
      add(mk(rbox(0.04, 0.2, 0.03, 0.01), trimColor, { pos: [0, 0.27, 0.25] }));
      const plume = G(); plume.position.set(0, 0.58, -0.02);
      const pc = g >= 1 ? GRADES[g].color : '#d0453a';
      for (let i = 0; i < 6; i++) plume.add(mk(new THREE.SphereGeometry(0.06 - i * 0.005, 10, 8), pc, { pos: [0, Math.sin(i * 0.5) * 0.06, -i * 0.06], ot: 0.012 }));
      add(plume);
      const gm = gemMesh(gem, 0.045); if (gm) { gm.position.set(0, 0.42, 0.21); add(gm); }
      break;
    }
    case 'armor': {
      const torso = metalMesh(new THREE.SphereGeometry(0.3, 24, 16, -Math.PI / 2, Math.PI, 0, Math.PI), { pos: [0, 0.45, 0], scale: [1, 1.25, 0.6] }); add(torso);
      add(metalMesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), { pos: [-0.3, 0.72, 0], rot: [0, 0, 0.5] }));
      add(metalMesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), { pos: [0.3, 0.72, 0], rot: [0, 0, -0.5] }));
      add(mk(new THREE.TorusGeometry(0.25, 0.025, 8, 24, Math.PI), LEATHER, { pos: [0, 0.27, 0], rot: [-Math.PI / 2, 0, 0], scale: [1, 0.6, 1] }));
      add(mk(rbox(0.03, 0.5, 0.03, 0.01), trimColor, { pos: [0, 0.48, 0.18] }));
      const gm = gemMesh(gem, 0.06); if (gm) { gm.position.set(0, 0.6, 0.2); add(gm); }
      break;
    }
    case 'crown': {
      add(metalMesh(new THREE.CylinderGeometry(0.22, 0.2, 0.12, 28, 1, true), { pos: [0, 0.18, 0], mat: M }));
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const p = metalMesh(new THREE.ConeGeometry(0.05, 0.16, 8), { pos: [Math.sin(a) * 0.2, 0.31, Math.cos(a) * 0.2] }); add(p);
        add(mk(new THREE.SphereGeometry(0.025, 10, 8), '#fff6e0', { pos: [Math.sin(a) * 0.2, 0.4, Math.cos(a) * 0.2], ot: 0.008 }));
      }
      const gm = gemMesh(gem === 'none' ? 'ruby' : gem, 0.05); gm.position.set(0, 0.18, 0.22); add(gm);
      break;
    }
  }
  // 중심 맞추기
  const box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
  root.children.forEach(ch => ch.position.sub(c));
  const wrap = G(); wrap.add(root);
  wrap.userData.size = box.getSize(new THREE.Vector3());
  return wrap;
}

/* =========================================================
   사람 (애니풍 등신, 관절 피벗)
   ========================================================= */
function eyeTexture(iris) {
  return canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fffdf8'; g.beginPath(); g.ellipse(64, 70, 40, 48, 0, 0, 7); g.fill();
    const r = g.createLinearGradient(0, 30, 0, 118); r.addColorStop(0, '#1b1020'); r.addColorStop(.45, iris); r.addColorStop(1, '#fff2c0');
    g.fillStyle = r; g.beginPath(); g.ellipse(64, 74, 30, 40, 0, 0, 7); g.fill();
    g.fillStyle = '#140a14'; g.beginPath(); g.ellipse(64, 76, 13, 19, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(50, 56, 11, 13, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(78, 96, 5, 0, 7); g.fill();
    g.strokeStyle = '#1b1018'; g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.ellipse(64, 70, 42, 50, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(104, 50); g.lineTo(120, 38); g.stroke();
  });
}
const eyeCache = {};
function limb(len, r0, r1, color, o = {}) {
  const geo = new THREE.CapsuleGeometry((r0 + r1) / 2, len, 4, 10);
  geo.translate(0, -len / 2 - (r0 + r1) / 2 + r0 * 0.4, 0);
  return mk(geo, color, { ot: o.ot ?? 0.012, ...o });
}
function torsoGeo(profile) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(1, 1, 0.72);
  return geo;
}

/**
 * opts: { female, height, skin, hair, hairStyle, eye, top, bottom, apron, boots, hat, hatColor, gloves }
 * 반환 객체: { root, parts, mood(), blink() }
 */
export function buildPerson(o) {
  const H = o.height || 1.6, s = H / 1.6;
  const root = G(), body = G(); root.add(body); body.scale.setScalar(s);
  const P = {};
  // 골반/몸통
  const hips = G(); hips.position.y = 0.82; body.add(hips); P.hips = hips;
  const f = o.female;
  const torsoProfile = f
    ? [[0.001, 0], [0.13, 0.0], [0.155, 0.07], [0.15, 0.14], [0.112, 0.27], [0.118, 0.33], [0.14, 0.4], [0.135, 0.46], [0.15, 0.53], [0.08, 0.58], [0.045, 0.6], [0.001, 0.6]]
    : [[0.001, 0], [0.14, 0.0], [0.15, 0.08], [0.14, 0.2], [0.135, 0.3], [0.15, 0.42], [0.175, 0.52], [0.09, 0.58], [0.05, 0.6], [0.001, 0.6]];
  const torso = mk(torsoGeo(torsoProfile), o.top, { ot: 0.012 }); hips.add(torso); P.torso = torso;
  // 바지/치마 영역 (골반 아래쪽 덮개)
  const pelvis = mk(torsoGeo([[0.001, 0.02], [0.13, 0.02], [0.158, 0.06], [0.16, 0.13], [0.15, 0.17], [0.001, 0.17]]), o.bottom, { ot: 0.012, pos: [0, -0.04, 0] }); hips.add(pelvis);
  if (f) { // 가슴 볼륨 (상의와 같은 색)
    for (const x of [-0.055, 0.055]) hips.add(mk(new THREE.SphereGeometry(0.07, 14, 10), o.top, { pos: [x, 0.42, 0.055], scale: [1, 0.9, 0.85], ot: 0.01 }));
  }
  if (o.apron) {
    const ap = new THREE.Shape(); ap.moveTo(-0.13, 0.48); ap.lineTo(0.13, 0.48); ap.lineTo(0.17, -0.05); ap.quadraticCurveTo(0.18, -0.38, 0.15, -0.42); ap.lineTo(-0.15, -0.42); ap.quadraticCurveTo(-0.18, -0.38, -0.17, -0.05); ap.closePath();
    const apron = mk(new THREE.ExtrudeGeometry(ap, { depth: 0.02, bevelEnabled: false }), o.apron, { pos: [0, 0, f ? 0.125 : 0.115], ot: 0.008 });
    apron.scale.set(1, 1, 1); hips.add(apron); P.apron = apron;
    hips.add(mk(new THREE.TorusGeometry(0.145, 0.012, 6, 24), o.apron, { pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.72, 1], ot: 0.006 }));
    hips.add(mk(rbox(0.06, 0.05, 0.03, 0.01), '#c9a36a', { pos: [0, 0.18, 0.15] }));
  }
  // 목·머리
  const neck = G(); neck.position.y = 0.6; hips.add(neck); P.neck = neck;
  neck.add(mk(new THREE.CylinderGeometry(0.035, 0.04, 0.08, 10), o.skin, { pos: [0, 0.03, 0], ot: 0.008 }));
  const head = G(); head.position.y = 0.07; head.scale.setScalar(o.headScale || 1.15); neck.add(head); P.head = head;
  const skull = mk(new THREE.SphereGeometry(0.115, 24, 18), o.skin, { pos: [0, 0.11, 0], scale: [1, 1.06, 1], ot: 0.012 }); head.add(skull);
  head.add(mk(new THREE.SphereGeometry(0.075, 16, 10), o.skin, { pos: [0, 0.055, 0.035], scale: [1, 0.9, 1], outline: false })); // 턱선
  // 눈
  const ek = o.eye || '#5a8fd8';
  if (!eyeCache[ek]) eyeCache[ek] = new THREE.MeshBasicMaterial({ map: eyeTexture(ek), transparent: true, depthWrite: false });
  P.eyes = [];
  for (const x of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), eyeCache[ek]);
    e.position.set(x * 0.044, 0.102, 0.106); e.rotation.y = x * 0.34; e.scale.setScalar(1.18); if (x > 0) e.scale.x = -1.18;
    head.add(e); P.eyes.push(e);
  }
  // 볼터치·입
  const blush = new THREE.MeshBasicMaterial({ color: '#ff8fa0', transparent: true, opacity: 0.45, depthWrite: false });
  for (const x of [-1, 1]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.016, 12), blush); b.position.set(x * 0.062, 0.07, 0.1); b.rotation.y = x * 0.5; b.scale.y = 0.6; head.add(b); }
  const mouthMat = new THREE.MeshBasicMaterial({ color: '#6a2a2a' });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 6, 12, Math.PI), mouthMat);
  mouth.position.set(0, 0.052, 0.112); mouth.rotation.z = Math.PI; head.add(mouth); P.mouth = mouth;
  // 머리카락
  const hairM = o.hair;
  const cap = mk(new THREE.SphereGeometry(0.125, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.43), hairM, { pos: [0, 0.122, -0.006], scale: [1.05, 1.08, 1.06], ot: 0.012 }); head.add(cap);
  head.add(mk(new THREE.SphereGeometry(0.124, 20, 14, Math.PI * 0.82, Math.PI * 1.36, Math.PI * 0.2, Math.PI * 0.55), hairM, { pos: [0, 0.11, -0.012], scale: [1.05, 1.1, 1.06], ot: 0.01 }));
  for (let i = -2; i <= 2; i++) { // 앞머리
    const b = mk(new THREE.ConeGeometry(0.03, 0.06, 6), hairM, { pos: [i * 0.036, 0.158 - Math.abs(i) * 0.006, 0.106 - Math.abs(i) * 0.012], rot: [0.25, 0, i * 0.16 + 3.14], ot: 0.008 });
    head.add(b);
  }
  if (o.hairStyle === 'ponytail') {
    const tail = G(); tail.position.set(0, 0.17, -0.11); head.add(tail); P.tail = tail;
    tail.add(mk(new THREE.TorusGeometry(0.025, 0.01, 6, 12), o.hairTie || '#ffd166', { rot: [0.4, 0, 0], ot: 0.005 }));
    let y = 0, z = -0.02;
    for (let i = 0; i < 6; i++) { const r = 0.05 - i * 0.006; y -= 0.055; z -= 0.012 - i * 0.004; tail.add(mk(new THREE.SphereGeometry(r, 12, 10), hairM, { pos: [0, y, z], scale: [1, 1.4, 1], ot: 0.008 })); }
    for (const x of [-1, 1]) head.add(mk(new THREE.CapsuleGeometry(0.022, 0.1, 4, 8), hairM, { pos: [x * 0.11, 0.06, 0.04], rot: [0, 0, x * 0.1], ot: 0.008 })); // 옆머리
  } else if (o.hairStyle === 'long') {
    head.add(mk(new THREE.CapsuleGeometry(0.11, 0.22, 4, 12), hairM, { pos: [0, -0.02, -0.06], scale: [1, 1, 0.55], ot: 0.01 }));
  }
  if (o.goggles) {
    head.add(mk(new THREE.TorusGeometry(0.118, 0.011, 6, 28), '#4a3424', { pos: [0, 0.19, -0.012], rot: [Math.PI / 2 + 0.45, 0, 0], ot: 0.005 }));
    for (const x of [-1, 1]) { head.add(mk(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 14), '#b88a4a', { pos: [x * 0.045, 0.232, 0.07], rot: [0.75, 0, 0], ot: 0.006 })); head.add(mk(new THREE.CircleGeometry(0.022, 14), '#9fe0ff', { pos: [x * 0.045, 0.242, 0.08], rot: [-0.82, 0, 0], outline: false, emissive: '#4fb8ff', ei: 0.4 })); }
  }
  if (o.hat) addHat(head, o.hat, o.hatColor || o.top);
  // 팔
  P.arms = [];
  for (const x of [-1, 1]) {
    const sh = G(); sh.position.set(x * (f ? 0.15 : 0.18), 0.53, 0); hips.add(sh);
    sh.add(mk(new THREE.SphereGeometry(0.045, 12, 10), o.sleeve || o.top, { ot: 0.01 }));
    const up = limb(0.2, 0.04, 0.035, o.skin); sh.add(up);
    const el = G(); el.position.y = -0.27; sh.add(el);
    const lo = limb(0.19, 0.034, 0.03, o.gloves || o.skin); el.add(lo);
    const hand = G(); hand.position.y = -0.27; el.add(hand);
    hand.add(mk(new THREE.SphereGeometry(0.038, 12, 10), o.gloves || o.skin, { scale: [0.9, 1.1, 0.8], ot: 0.01 }));
    sh.rotation.z = x * 0.12;
    P.arms.push({ sh, el, hand });
  }
  // 다리
  P.legs = [];
  for (const x of [-1, 1]) {
    const hp = G(); hp.position.set(x * 0.075, 0.0, 0); hips.add(hp);
    hp.add(limb(0.3, 0.07, 0.05, o.bottom));
    const kn = G(); kn.position.y = -0.4; hp.add(kn);
    kn.add(limb(0.28, 0.048, 0.035, o.legs || o.bottom));
    const ft = mk(rbox(0.085, 0.07, 0.16, 0.03), o.boots || '#5a3a26', { pos: [0, -0.37, 0.03], ot: 0.01 }); kn.add(ft);
    if (o.boots) kn.add(mk(new THREE.CylinderGeometry(0.05, 0.045, 0.16, 12), o.boots, { pos: [0, -0.28, 0], ot: 0.01 }));
    P.legs.push({ hp, kn });
  }
  const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshBasicMaterial({ color: '#2a1608', transparent: true, opacity: 0.22, depthWrite: false }));
  shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.012; root.add(shadowBlob);

  const person = {
    root, P, s,
    setMood(m) { // 'smile' | 'neutral' | 'sad' | 'wow'
      const mo = P.mouth;
      if (m === 'smile') { mo.rotation.z = Math.PI; mo.scale.set(1, 1, 1); }
      else if (m === 'sad') { mo.rotation.z = 0; mo.scale.set(1, 1, 1); mo.position.y = 0.045; return; }
      else if (m === 'wow') { mo.rotation.z = Math.PI; mo.scale.set(0.8, 1.6, 1); }
      else { mo.rotation.z = Math.PI; mo.scale.set(1.2, 0.3, 1); }
      mo.position.y = 0.052;
    },
  };
  person.setMood('smile');
  return person;
}
function addHat(head, type, color) {
  const a = (m) => head.add(m);
  if (type === 'straw') { a(mk(new THREE.CylinderGeometry(0.22, 0.24, 0.02, 24), '#e8c76a', { pos: [0, 0.2, 0] })); a(mk(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 18), '#e8c76a', { pos: [0, 0.25, 0] })); a(mk(new THREE.CylinderGeometry(0.121, 0.121, 0.025, 18, 1, true), '#c0453a', { pos: [0, 0.215, 0], outline: false })); }
  if (type === 'hood') a(mk(new THREE.SphereGeometry(0.14, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), color, { pos: [0, 0.1, -0.02], scale: [1.05, 1.15, 1.1] }));
  if (type === 'helm') { a(mk(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), '#aab4c0', { pos: [0, 0.14, 0] })); a(mk(rbox(0.03, 0.06, 0.03, 0.008), '#aab4c0', { pos: [0, 0.16, 0.13] })); }
  if (type === 'band') a(mk(new THREE.TorusGeometry(0.12, 0.018, 6, 24), '#c03a3a', { pos: [0, 0.16, 0], rot: [Math.PI / 2 - 0.15, 0, 0] }));
  if (type === 'plume') { a(mk(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), '#c8d2de', { pos: [0, 0.13, 0] })); for (let i = 0; i < 4; i++) a(mk(new THREE.SphereGeometry(0.04, 8, 8), '#e04848', { pos: [0, 0.28 + Math.sin(i * .6) * .03, -i * 0.05], ot: 0.008 })); }
  if (type === 'feather') { a(mk(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20), color, { pos: [0, 0.2, 0], scale: [1, 1, 0.8] })); a(mk(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, { pos: [0, 0.2, 0] })); a(mk(new THREE.ConeGeometry(0.03, 0.26, 6), '#fff4c8', { pos: [0.1, 0.3, -0.05], rot: [-0.6, 0, -0.5], ot: 0.008 })); }
  if (type === 'tophat') { a(mk(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 20), '#222', { pos: [0, 0.2, 0] })); a(mk(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 18), '#222', { pos: [0, 0.29, 0] })); a(mk(new THREE.CylinderGeometry(0.101, 0.101, 0.03, 18, 1, true), '#a03030', { pos: [0, 0.22, 0], outline: false })); }
  if (type === 'crown') { a(mk(new THREE.CylinderGeometry(0.1, 0.09, 0.07, 16, 1, true), '#ffc93c', { pos: [0, 0.23, 0], side: THREE.DoubleSide })); for (let i = 0; i < 5; i++) { const ang = i / 5 * Math.PI * 2; a(mk(new THREE.ConeGeometry(0.025, 0.06, 6), '#ffc93c', { pos: [Math.sin(ang) * 0.095, 0.29, Math.cos(ang) * 0.095], ot: 0.006 })); } }
}

/* 망치 */
export function buildHammer() {
  const h = G();
  h.add(mk(new THREE.CylinderGeometry(0.018, 0.022, 0.38, 8), WOOD, { pos: [0, 0.12, 0], ot: 0.008 }));
  h.add(mk(rbox(0.17, 0.08, 0.08, 0.02), '#5e6672', { pos: [0, 0.32, 0], ot: 0.01 }));
  return h;
}

/* =========================================================
   고양이 (잠자는 마스코트)
   ========================================================= */
export function buildCat() {
  const c = G(), fur = '#f0a35a', dark = '#c97a35';
  const body = mk(new THREE.SphereGeometry(0.2, 18, 14), fur, { scale: [1.3, 0.75, 1], pos: [0, 0.14, 0] }); c.add(body);
  for (let i = 0; i < 3; i++) c.add(mk(new THREE.TorusGeometry(0.12, 0.012, 6, 12, Math.PI), dark, { pos: [-0.06 + i * 0.09, 0.2, 0], rot: [0, Math.PI / 2, 0], outline: false }));
  const head = G(); head.position.set(0.25, 0.15, 0.06); c.add(head);
  head.add(mk(new THREE.SphereGeometry(0.11, 16, 12), fur, { scale: [1, 0.9, 1] }));
  for (const z of [-1, 1]) head.add(mk(new THREE.ConeGeometry(0.04, 0.07, 4), fur, { pos: [0, 0.1, z * 0.055], rot: [z * 0.3, 0, 0], ot: 0.008 }));
  const eyeM = new THREE.MeshBasicMaterial({ color: '#3a2418' });
  for (const z of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 4, 8, Math.PI), eyeM); e.position.set(0.09, 0.01, z * 0.04); e.rotation.set(0, Math.PI / 2, 0); head.add(e); }
  head.add(mk(new THREE.SphereGeometry(0.012, 8, 6), '#ff8fa0', { pos: [0.11, -0.02, 0], outline: false }));
  const curve = new THREE.CatmullRomCurve3([V(-0.24, 0.08, 0), V(-0.3, 0.06, 0.15), V(-0.15, 0.04, 0.26), V(0.08, 0.04, 0.24)]);
  c.add(mk(new THREE.TubeGeometry(curve, 16, 0.035, 8), fur, { ot: 0.01 }));
  c.userData = { body, head };
  return c;
}

/* =========================================================
   대장간 방 + 소품
   ========================================================= */
export function buildRoom(scene) {
  const room = G(); scene.add(room);
  const R = {};
  // 바닥
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 7.2), toon('#ffffff', { map: TEX.planks }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; room.add(floor);
  // 바깥 길
  const street = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), toon('#ffffff', { map: TEX.cobble }));
  street.rotation.x = -Math.PI / 2; street.position.set(8.9, -0.01, 1); street.receiveShadow = true; room.add(street);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), toon('#9cc46a'));
  grass.rotation.x = -Math.PI / 2; grass.position.set(0, -0.03, 0); grass.receiveShadow = true; room.add(grass);
  // 벽
  const wallMat = toon('#ffffff', { map: TEX.wall });
  const back = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.2, 0.3), wallMat); back.position.set(0, 2.1, -3.75); back.receiveShadow = true; room.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 7.5), wallMat); left.position.set(-5.15, 2.1, 0); left.receiveShadow = true; room.add(left);
  // 벽 하단 판자 + 기둥/들보
  room.add(mk(new THREE.BoxGeometry(10.4, 0.7, 0.06), '#9a6a40', { pos: [0, 0.35, -3.58], ot: 0.01 }));
  room.add(mk(new THREE.BoxGeometry(0.06, 0.7, 7.2), '#9a6a40', { pos: [-4.98, 0.35, 0], ot: 0.01 }));
  for (const x of [-5.0, -1.6, 1.8, 5.0]) room.add(mk(rbox(0.28, 4.2, 0.28, 0.03), '#7a4f2e', { pos: [x, 2.1, -3.55] }));
  room.add(mk(rbox(10.4, 0.26, 0.3, 0.03), '#7a4f2e', { pos: [0, 4.0, -3.55] }));
  for (const z of [-1.5, 1.5]) room.add(mk(rbox(0.3, 4.2, 0.28, 0.03), '#7a4f2e', { pos: [-5.0, 2.1, z] }));
  // 창문 (뒷벽) + 햇살
  const win = G(); win.position.set(0.1, 2.35, -3.58); room.add(win);
  win.add(mk(rbox(1.5, 1.3, 0.12, 0.04), '#7a4f2e'));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), new THREE.MeshBasicMaterial({ color: '#cfeeff' })); glass.position.z = 0.065; win.add(glass);
  win.add(mk(new THREE.BoxGeometry(0.06, 1.1, 0.05), '#7a4f2e', { pos: [0, 0, 0.08], ot: 0.006 }));
  win.add(mk(new THREE.BoxGeometry(1.3, 0.06, 0.05), '#7a4f2e', { pos: [0, 0, 0.08], ot: 0.006 }));
  win.add(mk(rbox(1.7, 0.12, 0.3, 0.03), '#8a5a35', { pos: [0, -0.7, 0.12] }));
  for (let i = 0; i < 3; i++) win.add(buildPlant(0.16, ['#5fb35a', '#7cc96a', '#e06a8a'][i]).translateX(-0.5 + i * 0.5).translateY(-0.62).translateZ(0.12));
  R.beams = [];
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 4.2), new THREE.MeshBasicMaterial({ map: SPRbeam(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35, side: THREE.DoubleSide }));
    bm.position.set(-0.3 + i * 0.4, 1.4, -2.3); bm.rotation.set(-0.75, 0, 0.25); room.add(bm); R.beams.push(bm);
  }
  // 러그
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), toon('#ffffff', { map: TEX.rug })); rug.rotation.x = -Math.PI / 2; rug.position.set(0.6, 0.005, 0.9); rug.scale.set(1.5, 1, 1); rug.receiveShadow = true; room.add(rug);

  // 화로
  const furnace = G(); furnace.position.set(-3.7, 0, -2.75); room.add(furnace); R.furnace = furnace;
  const stone = toon('#ffffff', { map: TEX.stone });
  furnace.add(mk(rbox(2.0, 1.5, 1.3, 0.12), null, { mat: stone, pos: [0, 0.75, 0] }));
  furnace.add(mk(rbox(1.2, 2.6, 0.9, 0.08), null, { mat: stone, pos: [0, 2.6, -0.15] }));
  furnace.add(mk(rbox(2.2, 0.18, 1.45, 0.05), '#8a817a', { pos: [0, 1.55, 0] }));
  const mouthG = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#2a0a04' }));
  mouthG.position.set(0, 0.55, 0.66); furnace.add(mouthG);
  const mouthRect = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.4), new THREE.MeshBasicMaterial({ color: '#2a0a04' }));
  mouthRect.position.set(0, 0.35, 0.66); furnace.add(mouthRect);
  furnace.add(mk(new THREE.TorusGeometry(0.47, 0.07, 8, 24, Math.PI), '#6f6862', { pos: [0, 0.55, 0.66] }));
  R.flames = [];
  const fcols = ['#ff5a1a', '#ff8a2a', '#ffc94a', '#fff1a8'];
  for (let i = 0; i < 7; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.1 + (i % 3) * 0.03, 0.4, 8), new THREE.MeshBasicMaterial({ color: fcols[i % 4], transparent: true, opacity: 0.9 }));
    fl.position.set(-0.3 + i * 0.1, 0.32, 0.55 + (i % 2) * 0.05); furnace.add(fl); R.flames.push({ m: fl, ph: Math.random() * 6, base: fl.position.y });
  }
  const coalM = toon('#3a2a26', { emissive: '#ff4a10', ei: 0.5 });
  for (let i = 0; i < 9; i++) furnace.add(mk(new THREE.IcosahedronGeometry(0.07, 0), null, { mat: coalM, pos: [-0.32 + i * 0.08, 0.2, 0.55 + (i % 3) * 0.04], outline: false }));
  R.furnaceLight = new THREE.PointLight('#ff8a3a', 6, 6, 1.6); R.furnaceLight.position.set(-3.7, 0.9, -1.7); room.add(R.furnaceLight);
  // 풀무
  const bel = G(); bel.position.set(-2.45, 0.35, -2.4); room.add(bel);
  bel.add(mk(new THREE.CylinderGeometry(0.28, 0.32, 0.3, 4), '#8a5232', { rot: [0, Math.PI / 4, Math.PI / 2], scale: [1, 1, 0.6] }));
  bel.add(mk(new THREE.CylinderGeometry(0.03, 0.05, 0.4, 8), '#5e6672', { pos: [0, 0.2, 0], rot: [0, 0, -0.9] }));

  // 모루
  const anvil = G(); anvil.position.set(-1.5, 0, -0.7); room.add(anvil); R.anvil = anvil;
  anvil.add(mk(rbox(0.8, 0.36, 0.6, 0.06), '#7a4f2e', { pos: [0, 0.18, 0] }));
  anvil.add(mk(rbox(0.5, 0.16, 0.36, 0.04), '#4b525d', { pos: [0, 0.44, 0] }));
  anvil.add(mk(rbox(0.28, 0.2, 0.24, 0.03), '#4b525d', { pos: [0, 0.6, 0] }));
  anvil.add(mk(rbox(0.86, 0.16, 0.32, 0.05), '#5e6672', { pos: [0.02, 0.77, 0] }));
  anvil.add(mk(new THREE.ConeGeometry(0.11, 0.38, 12), '#5e6672', { pos: [-0.58, 0.8, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.7] }));
  R.anvilTop = V(-1.5, 0.86, -0.7);
  // 물통
  const barrel = G(); barrel.position.set(-3.75, 0, 0.55); room.add(barrel); R.barrel = barrel;
  barrel.add(mk(new THREE.CylinderGeometry(0.42, 0.38, 0.72, 20), '#a8703f', { pos: [0, 0.36, 0] }));
  for (const y of [0.12, 0.6]) barrel.add(mk(new THREE.TorusGeometry(0.41, 0.025, 6, 24), '#5e6672', { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], outline: false }));
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.37, 24), toon('#6fc4e8', { emissive: '#2a7ab0', ei: 0.25 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.66; barrel.add(water); R.water = water;
  // 작업대 + 공구
  const bench = G(); bench.position.set(-2.2, 0, -3.15); room.add(bench);
  bench.add(mk(rbox(1.3, 0.1, 0.6, 0.03), '#b07a48', { pos: [0, 0.85, 0] }));
  for (const x of [-0.55, 0.55]) bench.add(mk(rbox(0.1, 0.85, 0.5, 0.02), '#8a5a35', { pos: [x, 0.42, 0] }));
  const rack = G(); rack.position.set(-0.9, 2.2, -3.55); room.add(rack);
  rack.add(mk(rbox(1.4, 0.08, 0.08, 0.02), '#7a4f2e'));
  for (let i = 0; i < 4; i++) { const t = buildHammer(); t.scale.setScalar(1.3); t.rotation.z = Math.PI; t.position.set(-0.5 + i * 0.33, -0.02, 0.06); rack.add(t); }
  // 광석 자루·상자
  room.add(mk(rbox(0.7, 0.55, 0.6, 0.05), '#b8864f', { pos: [-4.4, 0.28, -0.8] }));
  room.add(mk(rbox(0.55, 0.45, 0.5, 0.05), '#a87a45', { pos: [-4.45, 0.78, -0.8], rot: [0, 0.3, 0] }));
  for (let i = 0; i < 8; i++) room.add(mk(new THREE.IcosahedronGeometry(0.1 + (i % 3) * 0.03, 0), ['#7a7f88', '#9aa0a8', '#6a5a4a'][i % 3], { pos: [-4.3 + (i % 4) * 0.18, 0.08, 1.6 + Math.floor(i / 4) * 0.2], ot: 0.01 }));

  // 진열장 (뒷벽 오른쪽) — 슬롯 8개
  const shelf = G(); shelf.position.set(3.3, 0, -3.42); room.add(shelf); R.shelf = shelf;
  shelf.add(mk(rbox(2.6, 2.8, 0.4, 0.05), '#8a5a35', { pos: [0, 1.4, -0.05] }));
  shelf.add(mk(rbox(2.4, 2.6, 0.05, 0.02), '#5a3520', { pos: [0, 1.4, 0.13], outline: false }));
  R.slots = [];
  for (let r = 0; r < 2; r++) {
    const y = 0.95 + r * 1.0;
    shelf.add(mk(rbox(2.5, 0.08, 0.42, 0.02), '#b07a48', { pos: [0, y - 0.04, 0.1] }));
    for (let c = 0; c < 4; c++) R.slots.push(V(3.3 - 0.9 + c * 0.6, y + 0.32, -3.2));
  }
  shelf.add(mk(rbox(2.7, 0.18, 0.45, 0.04), '#7a4f2e', { pos: [0, 2.85, 0] }));
  // 계산대
  const counter = G(); counter.position.set(3.0, 0, 1.25); room.add(counter); R.counter = counter;
  counter.add(mk(rbox(2.6, 0.95, 0.7, 0.06), '#b07a48', { pos: [0, 0.48, 0] }));
  counter.add(mk(rbox(2.75, 0.1, 0.85, 0.04), '#d29a62', { pos: [0, 1.0, 0] }));
  counter.add(mk(rbox(0.35, 0.22, 0.25, 0.03), '#7a4f2e', { pos: [0.85, 1.16, 0] }));
  counter.add(mk(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#ffc93c', { pos: [-0.9, 1.05, 0.1] }));
  const coins = G(); coins.position.set(0.85, 1.28, 0); counter.add(coins); R.coinPile = coins;
  // 화분·간판·랜턴
  room.add(buildPlant(0.35, '#e06a8a').translateX(4.6).translateZ(-2.8));
  room.add(buildPlant(0.3, '#ffd166').translateX(-4.6).translateZ(-3.2).translateY(0));
  const lantern = G(); lantern.position.set(1.0, 3.3, 0.2); room.add(lantern); R.lantern = lantern;
  lantern.add(mk(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 4), '#3a2a20', { pos: [0, 0.4, 0], outline: false }));
  lantern.add(mk(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 6), '#3a2a20', { pos: [0, 0, 0] }));
  lantern.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe3a0' })));
  const ll = new THREE.PointLight('#ffd08a', 2.2, 5, 1.8); lantern.add(ll);
  // 바깥 가로등·간판
  const post = G(); post.position.set(6.2, 0, 3.0); room.add(post);
  post.add(mk(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 8), '#3a3a40', { pos: [0, 1.3, 0] }));
  post.add(mk(rbox(0.3, 0.36, 0.3, 0.04), '#3a3a40', { pos: [0, 2.7, 0] }));
  post.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe3a0' })).translateY(2.7));
  const sign = G(); sign.position.set(5.25, 2.9, 0.4); room.add(sign); R.sign = sign;
  sign.add(mk(rbox(0.06, 0.06, 1.0, 0.01), '#3a2a20', { pos: [0, 0.3, 0] }));
  const board = mk(rbox(0.08, 0.6, 0.9, 0.03), '#d29a62', { pos: [0, -0.05, 0] }); sign.add(board); R.signBoard = board;
  // 단계 장식 (단계가 오르면 보임)
  R.deco = [];
  const banner = G(); banner.position.set(-3.6, 3.3, -3.55); room.add(banner);
  banner.add(mk(new THREE.BoxGeometry(0.9, 1.1, 0.03), '#3a5aa8', { pos: [0, -0.4, 0.05], ot: 0.01 }));
  banner.add(mk(new THREE.CircleGeometry(0.2, 5), '#ffc93c', { pos: [0, -0.35, 0.075], outline: false }));
  R.deco.push({ stage: 2, obj: banner });
  const map = G(); map.position.set(-5.0, 2.3, 0.0); map.rotation.y = Math.PI / 2; room.add(map);
  map.add(mk(rbox(1.6, 1.1, 0.05, 0.02), '#e8d2a4'));
  for (let i = 0; i < 6; i++) map.add(mk(new THREE.SphereGeometry(0.04, 8, 6), '#e04848', { pos: [-0.6 + (i * 0.23), Math.sin(i) * 0.3, 0.04], ot: 0.006 }));
  R.deco.push({ stage: 3, obj: map });
  const chand = G(); chand.position.set(-0.8, 3.6, -0.6); room.add(chand);
  chand.add(mk(new THREE.TorusGeometry(0.45, 0.04, 6, 24), '#ffc93c', { rot: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; chand.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff0b0' })).translateX(Math.cos(a) * 0.45).translateZ(Math.sin(a) * 0.45).translateY(0.06)); }
  R.deco.push({ stage: 4, obj: chand });
  const rug2 = G(); rug2.position.set(3, 0.006, 2.6); room.add(rug2);
  const r2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), toon('#c04848')); r2.rotation.x = -Math.PI / 2; rug2.add(r2);
  R.deco.push({ stage: 1, obj: rug2 });
  // 도제 작업대
  const sub = G(); sub.position.set(0.9, 0, -2.2); room.add(sub); R.subAnvil = sub;
  sub.add(mk(rbox(0.5, 0.3, 0.4, 0.04), '#7a4f2e', { pos: [0, 0.15, 0] }));
  sub.add(mk(rbox(0.56, 0.12, 0.24, 0.04), '#5e6672', { pos: [0, 0.38, 0] }));
  R.deco.push({ stage: 1, obj: sub });
  // 실내 소품 목록 (노숙 단계에선 숨김)
  const keep = new Set([grass, street, post, R.furnaceLight, ...R.deco.map(d => d.obj)]);
  R.indoor = room.children.filter(o => !keep.has(o));
  R.alley = buildAlley(R);
  room.add(R.alley);
  return R;
}

/* =========================================================
   0단계: 골목길 노숙 터
   (공방과 같은 좌표에 놓아 단조 동선을 그대로 씀)
   ========================================================= */
function buildAlley(R) {
  const A = G();
  const brick = TEX.brick.clone(); brick.repeat.set(6, 2.6); brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.needsUpdate = true;
  const brickL = brick.clone(); brickL.repeat.set(4.4, 2.6); brickL.needsUpdate = true;
  const cob = TEX.cobble.clone(); cob.repeat.set(4, 3); cob.needsUpdate = true;
  // 바닥: 젖은 돌길
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(10, 7.2), toon('#d9d2c4', { map: cob })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.002; fl.receiveShadow = true; A.add(fl);
  for (const [x, z, s] of [[1.4, 1.7, 1], [-0.4, 2.6, 0.6], [2.6, -1.2, 0.5]]) {
    const pd = new THREE.Mesh(new THREE.CircleGeometry(0.5 * s, 24), toon('#a9c8d6', { emissive: '#4a7a9a', ei: 0.15 })); pd.rotation.x = -Math.PI / 2; pd.position.set(x, 0.006, z); pd.scale.set(1.6, 1, 1); A.add(pd);
  }
  // 벽돌 건물 벽 (뒤·왼쪽)
  const back = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.6, 0.3), toon('#ffffff', { map: brick })); back.position.set(0, 2.3, -3.75); back.receiveShadow = true; A.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 7.5), toon('#ffffff', { map: brickL })); left.position.set(-5.15, 2.3, 0); left.receiveShadow = true; A.add(left);
  // 판자로 막은 창문
  const win = G(); win.position.set(0.1, 2.5, -3.58); A.add(win);
  win.add(mk(rbox(1.4, 1.2, 0.08, 0.03), '#3a2e28'));
  for (let i = 0; i < 3; i++) win.add(mk(rbox(1.6, 0.22, 0.06, 0.02), ['#9a7a5a', '#8a6a4a', '#a8865e'][i], { pos: [0, -0.35 + i * 0.36, 0.08], rot: [0, 0, (i - 1) * 0.12] }));
  // 홈통
  A.add(mk(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 10), '#6a7078', { pos: [-1.0, 2.2, -3.52] }));
  A.add(mk(new THREE.CylinderGeometry(0.1, 0.07, 0.3, 10), '#6a7078', { pos: [-1.0, 0.15, -3.45], rot: [0.6, 0, 0] }));
  // 찢어진 벽보
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), toon('#ffffff', { map: canvasTex(128, 170, g => {
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, 128, 170); g.fillStyle = '#5a3a2a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.fillText('대장간', 64, 46); g.fillText('임대', 64, 76); g.font = '14px sans-serif'; g.fillText('골목 끝 집', 64, 112); g.fillText('150골드', 64, 136);
    g.fillStyle = '#d9cfb8'; g.beginPath(); g.moveTo(96, 170); g.lineTo(128, 130); g.lineTo(128, 170); g.fill();
  }) })); poster.position.set(-2.6, 2.2, -3.59); poster.rotation.z = 0.06; A.add(poster);
  // 깡통 화로 (드럼통)
  const drum = G(); drum.position.set(-3.7, 0, -2.2); A.add(drum);
  drum.add(mk(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 20, 1, true), '#9a4e2c', { pos: [0, 0.45, 0], side: THREE.DoubleSide }));
  for (const y of [0.2, 0.62]) drum.add(mk(new THREE.TorusGeometry(0.43, 0.03, 6, 24), '#6a3420', { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], outline: false }));
  drum.add(mk(new THREE.TorusGeometry(0.42, 0.035, 6, 24), '#5a3020', { pos: [0, 0.9, 0], rot: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 5; i++) { const a = i * 1.26; drum.add(mk(new THREE.CircleGeometry(0.05, 8), '#ff7a2a', { pos: [Math.cos(a) * 0.425, 0.3, Math.sin(a) * 0.425], rot: [0, -a + Math.PI / 2, 0], outline: false, mat: new THREE.MeshBasicMaterial({ color: '#ffb04a', side: THREE.DoubleSide }) })); }
  const coal = toon('#3a2a26', { emissive: '#ff4a10', ei: 0.6 });
  for (let i = 0; i < 8; i++) drum.add(mk(new THREE.IcosahedronGeometry(0.08, 0), null, { mat: coal, pos: [Math.cos(i) * 0.22, 0.86, Math.sin(i * 1.7) * 0.22], outline: false }));
  A.flames = [];
  const fcols = ['#ff5a1a', '#ff8a2a', '#ffc94a', '#fff1a8'];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, r = i % 2 ? 0.16 : 0.05;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.09 + (i % 3) * 0.03, 0.42, 8), new THREE.MeshBasicMaterial({ color: fcols[i % 4], transparent: true, opacity: 0.9 }));
    f.position.set(-3.7 + Math.cos(a) * r, 1.08, -2.2 + Math.sin(a) * r); A.add(f); A.flames.push({ m: f, ph: Math.random() * 6, base: f.position.y });
  }
  // 레일 조각 모루 (돌 위)
  const anv = G(); anv.position.set(-1.5, 0, -0.7); A.add(anv);
  anv.add(mk(new THREE.DodecahedronGeometry(0.42, 0), '#8f8a82', { pos: [0, 0.3, 0], scale: [1.15, 0.85, 0.9] }));
  anv.add(mk(rbox(0.9, 0.08, 0.26, 0.02), '#5e6672', { pos: [0, 0.66, 0] }));
  anv.add(mk(rbox(0.9, 0.1, 0.08, 0.02), '#5e6672', { pos: [0, 0.74, 0] }));
  anv.add(mk(rbox(0.9, 0.08, 0.2, 0.02), '#6e7682', { pos: [0, 0.82, 0] }));
  // 녹슨 양동이
  const bk = G(); bk.position.set(-3.75, 0, 0.55); A.add(bk);
  bk.add(mk(new THREE.CylinderGeometry(0.32, 0.25, 0.5, 16, 1, true), '#7d848c', { pos: [0, 0.25, 0], side: THREE.DoubleSide }));
  bk.add(mk(new THREE.CircleGeometry(0.25, 16), '#5d646c', { pos: [0, 0.01, 0], rot: [-Math.PI / 2, 0, 0], outline: false }));
  bk.add(mk(new THREE.TorusGeometry(0.33, 0.02, 6, 20, Math.PI), '#5d646c', { pos: [0, 0.5, 0], rot: [0, 0, 0], outline: false }));
  const wt = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), toon('#6fc4e8', { emissive: '#2a7ab0', ei: 0.25 })); wt.rotation.x = -Math.PI / 2; wt.position.y = 0.44; bk.add(wt);
  // 상자 노점 (손님 맞는 곳)
  const st = G(); st.position.set(3.7, 0, 0.55); A.add(st);
  for (const [z, h] of [[-0.55, 0.62], [0.55, 0.62]]) {
    st.add(mk(rbox(0.6, h, 0.9, 0.03), '#c08a52', { pos: [0, h / 2, z] }));
    for (const y of [0.18, 0.44]) st.add(mk(new THREE.BoxGeometry(0.62, 0.04, 0.92), '#8a5a35', { pos: [0, y, z], outline: false }));
  }
  st.add(mk(rbox(0.75, 0.04, 2.1, 0.02), '#a84848', { pos: [0, 0.65, 0] }));
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), toon('#ffffff', { map: canvasTex(160, 100, g => {
    g.fillStyle = '#c8a070'; g.fillRect(0, 0, 160, 100); g.strokeStyle = '#8a6a40'; g.lineWidth = 4; g.strokeRect(4, 4, 152, 92);
    g.fillStyle = '#3a2418'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('칼·편자', 80, 44); g.font = '18px sans-serif'; g.fillText('팝니다!', 80, 76);
  }) }));
  card.position.set(0.32, 0.95, 0); card.rotation.set(0, Math.PI / 2, -0.08); st.add(card);
  st.add(mk(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), '#6a4a2a', { pos: [0.3, 0.7, 0], outline: false }));
  // 박스 잠자리
  const bed = G(); bed.position.set(1.4, 0, -2.75); A.add(bed);
  bed.add(mk(rbox(1.9, 0.05, 1.0, 0.02), '#c8a070', { pos: [0, 0.03, 0] }));
  bed.add(mk(rbox(1.2, 0.12, 0.95, 0.06), '#6a7ab8', { pos: [0.3, 0.1, 0.02], rot: [0, 0.05, 0] }));
  bed.add(mk(rbox(0.45, 0.16, 0.6, 0.08), '#e8dcc0', { pos: [-0.65, 0.12, 0] }));
  bed.add(mk(rbox(0.9, 0.7, 0.04, 0.02), '#b8905e', { pos: [0, 0.35, -0.5], rot: [-0.15, 0, 0] }));
  // 고물 더미 (고물 뒤지기 장소)
  const junk = G(); junk.position.set(3.0, 0, -2.15); A.add(junk); A.junk = junk;
  const jc = ['#7a7f88', '#9aa0a8', '#6a5a4a', '#8a6a4a', '#5e6672', '#a07850'];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.15 + (i % 7) * 0.1, y = 0.08 + Math.max(0, 0.55 - r * 0.6) * ((i % 3) / 2 + 0.4);
    const geo = [new THREE.BoxGeometry(0.22, 0.12, 0.3), new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), new THREE.IcosahedronGeometry(0.12, 0), new THREE.TorusGeometry(0.14, 0.035, 6, 14)][i % 4];
    junk.add(mk(geo, jc[i % jc.length], { pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [i * 0.7, i * 1.3, i * 0.4], ot: 0.012 }));
  }
  junk.add(mk(new THREE.TorusGeometry(0.32, 0.06, 8, 20), '#4a3a30', { pos: [0.1, 0.45, -0.2], rot: [0.3, 0.6, 1.2] }));
  // 쓰레기 봉투
  for (let i = 0; i < 3; i++) A.add(mk(new THREE.SphereGeometry(0.28 - i * 0.04, 12, 10), ['#3a4a3a', '#4a5a40', '#2e3a30'][i], { pos: [4.95 - i * 0.42, 0.24, -3.1 + (i % 2) * 0.25], scale: [1, 0.85, 1] }));
  // 빨랫줄
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 6, 4), toon('#e8e0d0')); line.rotation.z = Math.PI / 2; line.position.set(-1.5, 3.7, -2.2); A.add(line);
  for (let i = 0; i < 4; i++) A.add(mk(rbox(0.4, 0.5, 0.02, 0.01), ['#e8a0a0', '#a0c8e8', '#f0e0a0', '#c0e0b0'][i], { pos: [-3.6 + i * 1.3, 3.43, -2.2], rot: [0, 0, (i % 2 - 0.5) * 0.1], ot: 0.008 }));
  A.visible = false;
  return A;
}
let _beam;
function SPRbeam() { if (!_beam) _beam = canvasTex(64, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,236,190,.7)'); r.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }); return _beam; }
export function buildPlant(sz = 0.3, flower = '#e06a8a') {
  const p = G();
  p.add(mk(new THREE.CylinderGeometry(sz * 0.6, sz * 0.45, sz * 0.8, 12), '#c0653a', { pos: [0, sz * 0.4, 0] }));
  for (let i = 0; i < 5; i++) { const a = i * 1.3; p.add(mk(new THREE.SphereGeometry(sz * 0.42, 10, 8), i % 2 ? '#5fb35a' : '#4a9a48', { pos: [Math.cos(a) * sz * 0.3, sz * (1.0 + (i % 2) * 0.25), Math.sin(a) * sz * 0.3], ot: 0.01 })); }
  for (let i = 0; i < 3; i++) p.add(mk(new THREE.SphereGeometry(sz * 0.12, 8, 6), flower, { pos: [Math.cos(i * 2.1) * sz * 0.35, sz * 1.35, Math.sin(i * 2.1) * sz * 0.35], ot: 0.006 }));
  return p;
}
