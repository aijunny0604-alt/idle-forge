/* =========================================================
   장비 아트 — 오리지널 절차 모델 (라이선스: 이 프로젝트 자체 코드)
   레이어 구조: 칼날(풀러·룬) · 가드 · 손잡이(가죽 감기) · 폼멜 · 장식판 · 보석 소켓
   등급 단계 orn 0~5 : 조잡 → 평범 → 정련 → 화려 → 영웅 → 전설
   금속이 모양까지 바꾼다: 고철=녹·이 빠짐 / 철=수수 / 강철=맑은 광택 / 은=세공 / 별철=무지개빛 / 심연=맥동하는 핏줄
   규약: 원점 = 쥐는 곳, 날/머리 +Y, 칼날 면은 ±Z, 망치 머리 축 = X
   ========================================================= */
import * as THREE from 'three';
import { MT, GM, GRADES } from '../data.js';
import { SPR } from '../toon.js';

/* ---------- 공용 시간 (반짝임·맥동) ---------- */
export const FA_TIME = { value: 0 };
(function tick(t) { FA_TIME.value = t / 1000; requestAnimationFrame(tick); })(0);

const GRAD = (() => { const d = new Uint8Array([70, 140, 200, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const METAL_TIER = { scrap: 0, iron: 1, steel: 2, silver: 3, star: 4, abyss: 5 };
export const ornOf = item => Math.max(0, Math.min(5, Math.round((METAL_TIER[item.metal] ?? 1) * 0.6 + (item.g || 0) * 0.6)));

/* ---------- 캔버스 텍스처 (색 + 높이 → 법선) ---------- */
const texCache = new Map();
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasPair(key, size, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const h = document.createElement('canvas'); h.width = h.height = size; const hg = h.getContext('2d');
  draw(g, hg, size);
  // 높이 → 법선 (소벨)
  const hd = hg.getImageData(0, 0, size, size).data, n = document.createElement('canvas'); n.width = n.height = size;
  const ng = n.getContext('2d'), nd = ng.createImageData(size, size);
  const H = (x, y) => hd[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nd.data[i] = (-dx / l * 0.5 + 0.5) * 255; nd.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nd.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const r = { map: mk(c, true), normal: mk(n, false) };
  texCache.set(key, r); return r;
}
/** 금속 표면: 0 녹 피팅 / 1 헤어라인 / 3+ 세공(덩굴무늬) */
function metalTex(kind) {
  return canvasPair('metal' + kind, 256, (g, hg, S) => {
    const R = rng(kind * 77 + 5);
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
    if (kind === 0) { // 녹·패임
      for (let i = 0; i < 110; i++) { const x = R() * S, y = R() * S, r = 1 + R() * 5;
        g.fillStyle = `rgba(${120 + R() * 60 | 0},${60 + R() * 30 | 0},${30},${0.1 + R() * 0.25})`; g.beginPath(); g.arc(x, y, r * 1.5, 0, 7); g.fill();
        hg.fillStyle = `rgba(0,0,0,${0.3 + R() * 0.4})`; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill(); }
    } else { // 헤어라인 (세로 결)
      for (let i = 0; i < 180; i++) { const x = R() * S, a = 0.03 + R() * 0.06; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(x, 0, 1, S); hg.fillStyle = `rgba(255,255,255,${a * 2})`; hg.fillRect(x, 0, 1, S); }
    }
    if (kind >= 3) { // 세공: 덩굴 소용돌이 음각
      g.strokeStyle = 'rgba(40,30,20,.45)'; hg.strokeStyle = '#202020'; g.lineWidth = hg.lineWidth = 2.2;
      for (let k = 0; k < 6; k++) { const cx = S / 2 + (k % 2 ? 1 : -1) * S * 0.18, cy = (k + 0.5) * S / 6;
        for (const c2 of [g, hg]) { c2.beginPath(); for (let a = 0; a < 9; a += 0.15) { const r = 3 + a * 3.2; c2.lineTo(cx + Math.cos(a + k) * r * (k % 2 ? -1 : 1), cy + Math.sin(a + k) * r * 0.8); } c2.stroke(); } }
    }
  });
}
/** 룬 줄: 검은 바탕 + 빛나는 글리프 (emissiveMap) — 오리지널 기호 */
function runeTex() {
  return canvasPair('rune', 256, (g, hg, S) => {
    const R = rng(91); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
    g.strokeStyle = '#fff'; hg.strokeStyle = '#303030'; g.lineWidth = hg.lineWidth = 5; g.lineCap = hg.lineCap = 'round';
    for (let k = 0; k < 7; k++) { const cy = (k + 0.5) * S / 7, cx = S / 2, s = S * 0.2;
      for (const c of [g, hg]) { c.beginPath(); c.moveTo(cx, cy - s * 0.6); c.lineTo(cx, cy + s * 0.6);
        const n = 2 + (R() * 3 | 0); for (let j = 0; j < n; j++) { const yy = cy - s * 0.5 + R() * s, d = R() < 0.5 ? -1 : 1; c.moveTo(cx, yy); c.lineTo(cx + d * s * (0.4 + R() * 0.4), yy + (R() - 0.5) * s * 0.8); }
        c.stroke(); } }
  });
}
function leatherTex(col) {
  return canvasPair('leather', 128, (g, hg, S) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    for (let i = -4; i < 12; i++) { // 사선 감기 띠
      const y = i * S / 8; const grd = g.createLinearGradient(0, y, 0, y + S / 8);
      grd.addColorStop(0, '#9a9a9a'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, '#6a6a6a');
      for (const [c, f] of [[g, grd], [hg, null]]) { c.save(); c.transform(1, 0.35, 0, 1, 0, 0); if (f) c.fillStyle = f; else { const h2 = c.createLinearGradient(0, y, 0, y + S / 8); h2.addColorStop(0, '#202020'); h2.addColorStop(0.5, '#ffffff'); h2.addColorStop(1, '#202020'); c.fillStyle = h2; } c.fillRect(-S, y, S * 3, S / 8 - 1); c.restore(); }
    }
  });
}
function woodTex() {
  return canvasPair('wood', 128, (g, hg, S) => {
    const R = rng(13); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) { const x = R() * S, w = 1 + R() * 2; g.fillStyle = `rgba(60,30,10,${0.08 + R() * 0.15})`; g.fillRect(x, 0, w, S); hg.fillStyle = `rgba(0,0,0,${0.2 + R() * 0.3})`; hg.fillRect(x, 0, w, S); }
  });
}

/* ---------- 재질 ---------- */
const matCache = new Map();
/** 툰 금속: 림(프레넬) + 애니풍 띠 하이라이트 + 무지개빛 + 반짝임 스윕 + 룬 발광 */
export function faMat(o) {
  const key = JSON.stringify(o); if (matCache.has(key)) return matCache.get(key);
  const t = o.tex != null ? metalTex(o.tex) : o.leather ? leatherTex() : o.wood ? woodTex() : null;
  const m = new THREE.MeshToonMaterial({ color: o.color, gradientMap: GRAD, map: t?.map || null, normalMap: t?.normal || null, flatShading: !!o.flat });
  if (t) m.normalScale.set(o.ns ?? 0.8, o.ns ?? 0.8);
  if (o.rune) { m.emissiveMap = runeTex().map; m.emissive.set(o.rune); m.emissiveIntensity = o.runeI ?? 1; }
  else if (o.emi) { m.emissive.set(o.emi); m.emissiveIntensity = o.emiI ?? 0.5; }
  const uni = { uRim: { value: new THREE.Color(o.rim || '#000000') }, uBand: { value: new THREE.Color(o.band || '#000000') }, uIrid: { value: o.irid || 0 }, uShim: { value: o.shim || 0 }, uPulse: { value: o.pulse || 0 }, uTime: FA_TIME };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = 'uniform vec3 uRim, uBand; uniform float uIrid, uShim, uPulse, uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= 1.0 + uPulse * (0.5 + 0.5 * sin(uTime * 3.0));
      vec3 Vd = normalize(vViewPosition); float ndv = clamp(abs(dot(Vd, normal)), 0.0, 1.0); float fr = pow(1.0 - ndv, 2.4);
      vec3 rc = uRim; if (uIrid > 0.0) rc = mix(rc, 0.55 + 0.45 * cos(6.2831 * (fr * 1.3 + uTime * 0.12 + vec3(0.0, 0.33, 0.67))), uIrid);
      totalEmissiveRadiance += rc * fr;
      float bd = dot(normal, normalize(vec3(-0.35, 0.8, 0.5)));
      totalEmissiveRadiance += uBand * smoothstep(0.82, 0.9, bd);
      if (uShim > 0.0) { float s = fract((vViewPosition.x + vViewPosition.y) * 1.2 - uTime * 0.45); totalEmissiveRadiance += vec3(1.0, 0.96, 0.85) * uShim * smoothstep(0.06, 0.0, abs(s - 0.5)); }`);
  };
  m.customProgramCacheKey = () => 'fa' + (t ? 't' : '') + (o.rune ? 'r' : '');
  matCache.set(key, m); return m;
}
/** 아이템 → 재질 팔레트 */
export function paletteOf(item, overrideC) {
  const mt = METAL_TIER[item.metal] ?? 1, M = MT[item.metal] || MT.iron, c = overrideC || M.c, g = item.g || 0, en = item.en || 0, orn = ornOf(item);
  const gemC = item.gem && item.gem !== 'none' ? GM[item.gem]?.c : null;
  const glow = M.glow || null, gradeC = GRADES[g]?.color;
  const runeCol = gemC?.[1] || glow || (g >= 3 ? gradeC : '#ffd27a');
  const runeI = en >= 1 || g >= 4 || mt >= 4 ? Math.min(2.2, 0.15 + en * 0.22 + (g >= 4 ? 0.5 : 0) + (mt >= 4 ? 0.4 : 0)) : 0;
  const metal = faMat({ color: mt === 0 && !overrideC ? '#9a9188' : c[1], tex: mt === 0 ? 0 : orn >= 3 ? 3 : 1, ns: mt === 0 ? 1.4 : 0.5,
    rim: mt === 0 ? '#3a2a20' : mt >= 4 ? c[0] : '#cfe2ff', band: mt === 0 ? '#000000' : mt >= 2 ? '#ffffff' : '#7a7a7a',
    irid: item.metal === 'star' ? 0.75 : item.metal === 'abyss' ? 0.35 : 0, shim: g >= 4 ? 0.6 : 0, emi: glow, emiI: glow ? 0.12 : 0 });
  const edge = faMat({ color: c[0], rim: '#ffffff', band: '#ffffff', irid: item.metal === 'star' ? 0.5 : 0, emi: glow, emiI: glow ? 0.35 : 0, shim: g >= 4 ? 0.8 : 0 });
  const dark = faMat({ color: c[2], tex: mt === 0 ? 0 : 1, rim: '#000000', rune: runeI ? runeCol : null, runeI, pulse: runeI > 1 ? 0.6 : 0 });
  const trimGold = mt === 5 ? '#b8862e' : '#f2c14e';
  const trim = orn >= 3 ? faMat({ color: trimGold, rim: '#fff1b0', band: '#fffbe0', shim: g >= 4 ? 0.7 : 0, tex: 3, ns: 0.5 }) : faMat({ color: c[2], tex: 1, rim: '#000000' });
  const leatherCol = orn >= 4 ? (mt === 5 ? '#3a1a4a' : '#7a1f2a') : orn >= 2 ? '#5a3424' : '#7a5a3a';
  const grip = faMat({ color: leatherCol, leather: true, ns: 1.2 });
  const wood = faMat({ color: mt === 5 ? '#2a1830' : '#8a5a34', wood: true, ns: 0.9 });
  return { mt, orn, g, en, c, metal, edge, dark, trim, grip, wood, gemC, runeCol, runeI, glow, gradeC };
}

/* ---------- 기하 헬퍼 ---------- */
const OL_CACHE = new Map();
function olMat(t) { const k = t.toFixed(4); if (!OL_CACHE.has(k)) { const m = new THREE.MeshBasicMaterial({ color: '#21160f', side: THREE.BackSide }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${k};`); }; m.customProgramCacheKey = () => 'faOl' + k; OL_CACHE.set(k, m); } return OL_CACHE.get(k); }
/** 퇴화 삼각형(큰 베벨이 날 끝에서 겹침)이 만든 길이 0 법선 → 면 방향(±Z)으로. 0 법선은 셰이더에서 NaN 색 → 블룸이 화면 전체를 검게 번지게 함 */
function fixNormals(geo) {
  const n = geo.attributes.normal, p = geo.attributes.position; if (!n) return geo;
  for (let i = 0; i < n.count; i++) { const x = n.getX(i), y = n.getY(i), z = n.getZ(i); if (!(x * x + y * y + z * z > 1e-10)) n.setXYZ(i, 0, 0, p.getZ(i) < 0 ? -1 : 1); }
  return geo;
}
function planarUV(geo, sx = 1, sy = 1) {
  fixNormals(geo);
  geo.computeBoundingBox(); const b = geo.boundingBox, p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  const w = Math.max(b.max.x - b.min.x, 1e-4), h = Math.max(b.max.y - b.min.y, 1e-4);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - b.min.x) / w * sx; uv[i * 2 + 1] = (p.getY(i) - b.min.y) / h * sy; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function add(parent, geo, mat, { pos, rot, scl, ol = 0.004, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
  m.castShadow = shadow; parent.add(m);
  if (ol) { const o = new THREE.Mesh(geo, olMat(ol)); o.userData.isOutline = true; o.raycast = () => {}; m.add(o); }
  return m;
}
/** 칼날: 다이아몬드 단면(큰 베벨), 선택: 이 빠짐(chips), 물결(wave), 미늘(flare) */
function bladeGeo({ len, w0, w1 = w0 * 0.8, tip = w0 * 1.4, th = 0.012, chips = 0, flare = 0, curve = 0, seed = 1 }) {
  const R = rng(seed), bs = Math.min(w0, w1) * 0.28, s = new THREE.Shape(), N = 12;
  const half = (t) => { const w = (w0 + (w1 - w0) * t) / 2 - bs; return Math.max(0.002, w); };
  const body = len - tip;
  const L = [], Rr = [];
  for (let i = 0; i <= N; i++) { const t = i / N, y = t * body; let wl = half(t), wr = half(t);
    if (flare && t < 0.18) { const f = flare * (1 - t / 0.18); wl += f; wr += f; }
    if (chips && i > 0 && i < N && R() < chips) (R() < 0.5 ? (wl *= 0.55) : (wr *= 0.55));
    const cx = curve * Math.sin(t * Math.PI * 0.5) * body * 0.12;
    L.push([cx - wl, y]); Rr.push([cx + wr, y]); }
  const cxTip = curve * body * 0.12 + curve * tip * 0.15;
  s.moveTo(...L[0]); for (const p of L.slice(1)) s.lineTo(...p);
  s.lineTo(cxTip, len - bs * 0.6); for (const p of Rr.reverse()) s.lineTo(...p); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: th * 0.15, bevelEnabled: true, bevelThickness: th, bevelSize: bs, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -th * 0.075); return planarUV(g, 1, Math.max(1, len / 0.25));
}
function extShape(pts, depth, bevel = 0.004) {
  const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2); return planarUV(g);
}
const mirrorX = pts => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];

/* ---------- 부품 ---------- */
/** 보석 + 소켓(받침 고리 + 발톱) + 은은한 빛 */
export function gemSocket(parent, P, { r = 0.02, pos = [0, 0, 0], rot = [0, 0, 0], prongs = 4, face = true } = {}) {
  if (!P.gemC) return null;
  const G = new THREE.Group(); G.position.set(...pos); G.rotation.set(...rot); parent.add(G);
  add(G, new THREE.TorusGeometry(r * 1.12, r * 0.22, 6, 16), P.trim.color ? P.trim : P.metal, { ol: 0.002, rot: face ? [0, 0, 0] : [Math.PI / 2, 0, 0] });
  for (let i = 0; i < prongs; i++) { const a = i / prongs * Math.PI * 2 + Math.PI / 4; add(G, new THREE.ConeGeometry(r * 0.22, r * 0.6, 4), P.trim, { pos: face ? [Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, r * 0.35] : [Math.cos(a) * r * 1.1, r * 0.35, Math.sin(a) * r * 1.1], rot: face ? [Math.PI / 2, 0, 0] : [0, 0, 0], ol: 0 }); }
  // 브릴리언트 컷 (선반 회전체, 면 셰이딩)
  const prof = [[0, -r * 0.95], [r, -r * 0.05], [r * 0.95, r * 0.12], [r * 0.6, r * 0.42], [0, r * 0.42]].map(([x, y]) => new THREE.Vector2(x, y));
  const gm = faMat({ color: P.gemC[1], emi: P.gemC[1], emiI: 0.55, rim: '#ffffff', band: '#ffffff', flat: true, irid: 0.25, pulse: 0.3 });
  add(G, new THREE.LatheGeometry(prof, 8), gm, { rot: face ? [Math.PI / 2, 0, 0] : [0, 0, 0], pos: face ? [0, 0, r * 0.15] : [0, r * 0.15, 0], ol: 0.0015 });
  if (SPR.soft) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPR.soft, color: P.gemC[1], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(r * 5); sp.position.z = face ? r * 0.4 : 0; sp.raycast = () => {}; G.add(sp); }
  return G;
}
/** 손잡이: 가죽 감기 + 양끝 고리 */
function grip(parent, P, { y0, y1, r = 0.017, rings = true }) {
  const L = y1 - y0, g = new THREE.CylinderGeometry(r, r * 1.08, L, 12, 1); planarUV(g, 2, Math.max(1, L / 0.04));
  add(parent, g, P.grip, { pos: [0, (y0 + y1) / 2, 0], ol: 0.003 });
  if (rings) for (const y of [y0, y1]) add(parent, new THREE.TorusGeometry(r * 1.12, r * 0.28, 6, 14), P.orn >= 3 ? P.trim : P.metal, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], ol: 0.002 });
}
/** 폼멜 (orn 단계별) */
function pommel(parent, P, y, s = 1) {
  const o = P.orn;
  if (o === 0) { add(parent, new THREE.BoxGeometry(0.034 * s, 0.03 * s, 0.03 * s), P.metal, { pos: [0, y - 0.012 * s, 0] }); return; }
  if (o <= 2) { const prof = [[0, -0.03], [0.022, -0.024], [0.028, -0.008], [0.02, 0.006], [0.012, 0.01], [0, 0.01]].map(([a, b]) => new THREE.Vector2(a * s, b * s)); add(parent, new THREE.LatheGeometry(prof, o === 1 ? 8 : 12), o === 2 ? P.edge : P.metal, { pos: [0, y, 0] }); return; }
  // 화려 이상: 왕관형 폼멜 + 보석
  const prof = [[0, -0.05], [0.012, -0.046], [0.03, -0.03], [0.034, -0.012], [0.022, 0.0], [0.014, 0.01], [0, 0.01]].map(([a, b]) => new THREE.Vector2(a * s, b * s));
  add(parent, new THREE.LatheGeometry(prof, 12), P.trim, { pos: [0, y, 0] });
  if (o >= 4) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(parent, new THREE.ConeGeometry(0.008 * s, 0.03 * s, 5), P.trim, { pos: [Math.cos(a) * 0.026 * s, y - 0.026 * s, Math.sin(a) * 0.026 * s], rot: [Math.sin(a) * 2.2, 0, -Math.cos(a) * 2.2], ol: 0.0015 }); }
  if (P.gemC) gemSocket(parent, P, { r: 0.014 * s, pos: [0, y - 0.05 * s, 0], rot: [Math.PI, 0, 0], face: false, prongs: 3 });
}
/** 가드 (orn 단계별) — 날 밑동 y */
function guard(parent, P, y, w, s = 1) {
  const o = P.orn, gw = w * 1.9 * s + 0.04;
  if (o === 0) { add(parent, new THREE.BoxGeometry(gw * 0.8, 0.022 * s, 0.03 * s), P.metal, { pos: [0, y, 0], rot: [0, 0, 0.06] }); return; }
  if (o === 1) { add(parent, new THREE.BoxGeometry(gw, 0.022 * s, 0.032 * s), P.metal, { pos: [0, y, 0] }); for (const x of [-1, 1]) add(parent, new THREE.SphereGeometry(0.016 * s, 10, 8), P.metal, { pos: [x * gw / 2, y, 0] }); return; }
  if (o === 2) { // 칼날 쪽으로 휜 막대
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-gw / 2, y + 0.03 * s, 0), new THREE.Vector3(0, y - 0.03 * s, 0), new THREE.Vector3(gw / 2, y + 0.03 * s, 0));
    add(parent, new THREE.TubeGeometry(c, 16, 0.012 * s, 8), P.edge, {});
    for (const x of [-1, 1]) add(parent, new THREE.SphereGeometry(0.017 * s, 10, 8), P.metal, { pos: [x * gw / 2, y + 0.03 * s, 0] });
    add(parent, extShape(mirrorX([[0, y - 0.02 * s], [w * 0.55 * s, y], [0, y + 0.04 * s]]).slice(0, 4), 0.034 * s), P.metal, {});
    return;
  }
  // 화려 이상: 날개형 가드 + 금테 + 중앙 장식판 + 보석
  const wing = o >= 5 ? 1.5 : o >= 4 ? 1.25 : 1;
  const pts = [[0, y - 0.03 * s], [gw * 0.25, y - 0.025 * s], [gw * 0.48 * wing, y + 0.01 * s], [gw * 0.56 * wing, y + 0.07 * s * wing], [gw * 0.42 * wing, y + 0.035 * s], [gw * 0.2, y + 0.03 * s], [0, y + 0.06 * s]];
  add(parent, extShape(mirrorX(pts), 0.028 * s), P.metal, {});
  add(parent, extShape(mirrorX(pts.map(([x, yy]) => [x * 0.86, y + (yy - y) * 0.8])), 0.036 * s, 0.002), P.trim, { ol: 0 });
  if (o >= 4) { // 아래로 늘어진 두 번째 날개
    const p2 = [[0, y - 0.02 * s], [gw * 0.3, y - 0.05 * s], [gw * 0.42 * wing, y - 0.1 * s * wing], [gw * 0.22, y - 0.04 * s]];
    add(parent, extShape(mirrorX(p2), 0.022 * s), P.trim, {});
  }
  if (o >= 5) for (const x of [-1, 1]) add(parent, new THREE.ConeGeometry(0.01 * s, 0.07 * s, 6), P.edge, { pos: [x * gw * 0.6 * wing, y + 0.1 * s, 0], rot: [0, 0, -x * 0.5] });
  // 중앙 마름모 판 + 보석
  add(parent, extShape([[0, y - 0.035 * s], [0.03 * s, y + 0.01 * s], [0, y + 0.055 * s], [-0.03 * s, y + 0.01 * s]], 0.042 * s), P.trim, {});
  gemSocket(parent, P, { r: 0.016 * s, pos: [0, y + 0.01 * s, 0.024 * s] });
  gemSocket(parent, P, { r: 0.016 * s, pos: [0, y + 0.01 * s, -0.024 * s], rot: [0, Math.PI, 0] });
}
/** 칼날 + 풀러(룬) + 가장자리 */
function blade(parent, P, { y, len, w, tip, th = 0.012, curve = 0, fuller = 0.65, flare = 0 }) {
  const chips = P.mt === 0 ? 0.35 : 0;
  add(parent, bladeGeo({ len, w0: w, w1: w * (P.orn >= 4 ? 0.95 : 0.78), tip, th, chips, curve, flare: flare + (P.orn >= 5 ? w * 0.25 : 0), seed: len * 1000 | 0 }), P.metal, { pos: [0, y, 0], ol: 0.0035 });
  if (fuller > 0 && P.orn >= 1) { // 풀러: 어두운 홈 + 룬 발광
    const fw = w * (P.orn >= 3 ? 0.26 : 0.18), fl = len * fuller, g = new THREE.PlaneGeometry(fw, fl); planarUV(g, 1, Math.max(1, fl / 0.12));
    for (const z of [1, -1]) add(parent, g, P.dark, { pos: [curve * 0.01, y + fl / 2 + 0.01, z * (th + 0.0012)], rot: [0, z < 0 ? Math.PI : 0, 0], ol: 0, shadow: false });
  }
  if (P.orn >= 3) { // 밑동 장식판(리카소 커버)
    const rp = [[0, y], [w * 0.62, y], [w * 0.5, y + w * 0.9], [0, y + w * 1.3]];
    for (const z of [1, -1]) add(parent, extShape(mirrorX(rp), 0.004, 0.0015), P.trim, { pos: [0, 0, z * (th + 0.002)], ol: 0.0015 });
  }
}

/* ---------- 무기별 조립 ---------- */
const SPEC = {
  dagger: { blade: 0.3, w: 0.066, tip: 0.07, grip: 0.1, gs: 0.75 },
  sword: { blade: 0.74, w: 0.092, tip: 0.1, grip: 0.17, gs: 1 },
  great: { blade: 1.08, w: 0.165, tip: 0.2, grip: 0.32, gs: 1.5, th: 0.016 },
  rapier: { blade: 0.88, w: 0.03, tip: 0.05, grip: 0.15, gs: 0.8, th: 0.007 },
};
function buildBladed(item, P) {
  const s = SPEC[item.bp], g = new THREE.Group(), gl = s.grip;
  grip(g, P, { y0: -gl / 2, y1: gl / 2, r: item.bp === 'great' ? 0.02 : 0.017 });
  pommel(g, P, -gl / 2 - 0.006, s.gs);
  if (item.bp === 'rapier') { rapierHilt(g, P, gl / 2); blade(g, P, { y: gl / 2 + 0.01, len: s.blade, w: s.w, tip: s.tip, th: s.th, fuller: 0.4 }); }
  else { guard(g, P, gl / 2 + 0.01, s.w, s.gs); blade(g, P, { y: gl / 2 + 0.025 * s.gs, len: s.blade, w: s.w, tip: s.tip, th: s.th || 0.011, flare: item.bp === 'great' ? s.w * 0.12 : 0 }); }
  const top = gl / 2 + s.blade + 0.03;
  g.userData = { len: top + gl / 2 + 0.05, tipY: top, size: new THREE.Vector3(s.w * 3, top + gl / 2, 0.06) };
  return g;
}
function rapierHilt(g, P, y) {
  // 컵 가드 + 휘감는 손잡이 고리 (스웹트 힐트)
  add(g, new THREE.SphereGeometry(0.05, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), P.orn >= 3 ? P.trim : P.edge, { pos: [0, y + 0.03, 0], rot: [Math.PI, 0, 0], ol: 0.002 });
  const rings = 1 + Math.min(3, P.orn);
  for (let i = 0; i < rings; i++) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, y + 0.01, 0), new THREE.Vector3(0.045 + i * 0.006, y - 0.03 - i * 0.012, (i - rings / 2) * 0.014), new THREE.Vector3(0.025, y - 0.11, 0), new THREE.Vector3(0, y - 0.15, 0)]);
    add(g, new THREE.TubeGeometry(c, 20, 0.0045, 6), P.orn >= 3 ? P.trim : P.metal, { ol: 0.0015 });
  }
  add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), P.metal, { pos: [0, y + 0.01, 0], rot: [0, 0, Math.PI / 2] });
  for (const x of [-1, 1]) add(g, new THREE.SphereGeometry(0.01, 8, 6), P.trim, { pos: [x * 0.06, y + 0.01, 0] });
  gemSocket(g, P, { r: 0.013, pos: [0, y + 0.02, 0.05] });
}
function haft(g, P, y0, y1, r = 0.018) {
  const L = y1 - y0, geo = new THREE.CylinderGeometry(r * 0.9, r, L, 10); planarUV(geo, 1, Math.max(1, L / 0.3));
  add(g, geo, P.wood, { pos: [0, (y0 + y1) / 2, 0], ol: 0.003 });
  grip(g, P, { y0: -0.07, y1: 0.09, r: r * 1.12 });
  add(g, new THREE.SphereGeometry(r * 1.4, 10, 8), P.orn >= 3 ? P.trim : P.metal, { pos: [0, y0, 0] });
  // 금속 띠
  const bands = 1 + Math.min(3, P.orn); for (let i = 0; i < bands; i++) add(g, new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.014, 10), P.orn >= 3 ? P.trim : P.metal, { pos: [0, y1 - 0.02 - i * 0.05, 0], ol: 0.0015 });
}
function buildAxe(item, P) {
  const g = new THREE.Group(), top = 0.72; haft(g, P, -0.12, top);
  const o = P.orn, hy = top - 0.13;
  // 초승달 도끼날 (금속) + 날 끝 밝은 날
  const bit = (dir, sc) => {
    const pts = [[0.02, hy - 0.04], [0.1, hy - 0.07 * sc], [0.17 * sc, hy - 0.14 * sc], [0.2 * sc, hy - 0.02], [0.2 * sc, hy + 0.06], [0.17 * sc, hy + 0.16 * sc], [0.1, hy + 0.1 * sc], [0.02, hy + 0.06]].map(([x, y]) => [x * dir, y]);
    add(g, extShape(pts, 0.016, 0.006), P.metal, { ol: 0.0035 });
    const ed = [[0.17 * sc, hy - 0.14 * sc], [0.2 * sc, hy - 0.02], [0.2 * sc, hy + 0.06], [0.17 * sc, hy + 0.16 * sc], [0.15 * sc, hy + 0.12 * sc], [0.175 * sc, hy + 0.05], [0.175 * sc, hy - 0.01], [0.15 * sc, hy - 0.1 * sc]].map(([x, y]) => [x * dir, y]);
    add(g, extShape(ed, 0.02, 0.004), P.edge, { ol: 0 });
    if (o >= 3) for (const z of [1, -1]) add(g, extShape([[0.04, hy - 0.03], [0.11, hy - 0.05], [0.12, hy + 0.07], [0.04, hy + 0.05]].map(([x, y]) => [x * dir, y]), 0.003, 0.001), P.dark, { pos: [0, 0, z * 0.014], ol: 0 });
  };
  bit(1, 1 + o * 0.06);
  if (o >= 2) bit(-1, o >= 4 ? 1 + o * 0.06 : 0.6); // 양날 / 뒤 망치
  add(g, new THREE.BoxGeometry(0.05, 0.13, 0.045), P.orn >= 3 ? P.trim : P.metal, { pos: [0, hy + 0.01, 0] });
  if (o >= 4) add(g, new THREE.ConeGeometry(0.018, 0.12, 6), P.edge, { pos: [0, top + 0.06, 0] });
  gemSocket(g, P, { r: 0.016, pos: [0, hy + 0.01, 0.026] });
  g.userData = { len: top + 0.2, tipY: top, size: new THREE.Vector3(0.42, top + 0.12, 0.06) };
  return g;
}
function buildSpear(item, P) {
  const g = new THREE.Group(), top = 1.45; haft(g, P, -0.3, top, 0.016);
  const o = P.orn;
  add(g, new THREE.CylinderGeometry(0.016, 0.022, 0.09, 10), o >= 3 ? P.trim : P.metal, { pos: [0, top + 0.03, 0] }); // 소켓
  blade(g, P, { y: top + 0.07, len: 0.36 + o * 0.03, w: 0.09 + o * 0.006, tip: 0.14, th: 0.01, fuller: 0.55 });
  if (o >= 2) for (const x of [-1, 1]) add(g, extShape([[0, 0], [0.07 + o * 0.01, -0.02], [0.03, 0.03]].map(([a, b]) => [a * x, top + 0.08 + b]), 0.01, 0.003), o >= 3 ? P.trim : P.metal, {}); // 날개
  if (o >= 1) { // 술(리본)
    const col = P.gemC?.[1] || (o >= 4 ? P.gradeC : '#c8402a');
    for (let i = 0; i < 5; i++) add(g, new THREE.ConeGeometry(0.012, 0.12, 5), faMat({ color: col, rim: '#ffffff' }), { pos: [Math.cos(i * 1.26) * 0.012, top - 0.05, Math.sin(i * 1.26) * 0.012], rot: [Math.cos(i * 1.26) * 0.2, 0, Math.sin(i * 1.26) * 0.2], ol: 0.0015 });
  }
  gemSocket(g, P, { r: 0.013, pos: [0, top + 0.03, 0.022] });
  const tip = top + 0.07 + 0.36 + o * 0.03;
  g.userData = { len: tip + 0.3, tipY: tip, size: new THREE.Vector3(0.18, tip + 0.3, 0.05) };
  return g;
}

/* ---------- 망치 9종 (등급마다 다른 설계) ---------- */
const HAM_DESIGN = {   // head: smith(평면+크로스핀) · claw(장도리) · mallet(나무) · octa(팔각) · double(양면) · spiked
  rusty: { head: 'smith', len: 0.36, hw: 0.13, worn: true, wrap: 1 },
  wood: { head: 'mallet', len: 0.36, hw: 0.15 },
  iron: { head: 'smith', bands: 1, len: 0.38, hw: 0.14, wrap: 1 },
  steel: { head: 'octa', bands: 2, len: 0.4, hw: 0.15, wrap: 2 },
  silver: { head: 'octa', bands: 2, trim: true, engr: true, len: 0.42, hw: 0.16, wrap: 2 },
  mithril: { head: 'octa', crystal: '#7fe6ff', trim: true, len: 0.42, hw: 0.16, wrap: 2 },
  star: { head: 'double', emblem: 'star', trim: true, len: 0.44, hw: 0.17, wrap: 2 },
  sun: { head: 'double', emblem: 'sun', trim: true, len: 0.44, hw: 0.18, wrap: 2 },
  abyss: { head: 'spiked', crystal: '#b06bff', trim: true, len: 0.46, hw: 0.18, wrap: 2 },
};
const HAM_METAL = { rusty: 'scrap', wood: 'scrap', iron: 'iron', steel: 'steel', silver: 'silver', mithril: 'star', star: 'star', sun: 'silver', abyss: 'abyss' };
/* 단면(모따기 사각 = 팔각)을 x축으로 이어 붙인 망치 머리. sec: [x, 반높이 y, 반두께 z, 모따기 비율] */
function loftHead(sec, cap = true) {
  const pos = [], idx = [], N = 8;
  const ring = ([x, h, d, c]) => { const ch = Math.min(h, d) * c; return [[d, h - ch], [d - ch, h], [-d + ch, h], [-d, h - ch], [-d, -h + ch], [-d + ch, -h], [d - ch, -h], [d, -h + ch]].map(([z, y]) => [x, y, z]); };
  // 각 링 꼭짓점을 두 번(하드 엣지 느낌은 툰이 처리) — 부드러운 법선 + 평평한 마구리
  sec.forEach(s => ring(s).forEach(v => pos.push(...v)));
  for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < N; k++) {
    const a = i * N + k, b = i * N + (k + 1) % N, c = a + N, d = b + N; idx.push(a, b, c, b, d, c);
  }
  if (cap) for (const [i, dir] of [[0, -1], [sec.length - 1, 1]]) {
    const base = pos.length / 3; ring(sec[i]).forEach(v => pos.push(...v)); const cx = pos.length / 3; pos.push(sec[i][0], 0, 0);
    for (let k = 0; k < N; k++) dir > 0 ? idx.push(base + (k + 1) % N, base + k, cx) : idx.push(base + k, base + (k + 1) % N, cx);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return planarUV(g, 2, 1);
}
/** 대장간 망치: 모따기한 쇠머리 + 부푼 나무 자루 + 가죽 감개 + 쇠 띠 */
export function buildHammerArt(h) {
  const D = HAM_DESIGN[h.id] || HAM_DESIGN.iron, tier = h.tier ?? 1;
  const P = paletteOf({ metal: HAM_METAL[h.id] || 'iron', g: Math.min(5, tier), gem: 'none', en: tier >= 6 ? 3 : 0 }, h.c);
  if (D.crystal) P.gemC = [D.crystal, D.crystal, D.crystal];
  if (h.id === 'sun') P.trim = faMat({ color: '#ffd34d', rim: '#fff6c0', band: '#ffffff', shim: 0.8, emi: '#ffb020', emiI: 0.25, tex: 3, ns: 0.5 });
  const hm = D.worn ? faMat({ color: '#6f6a66', tex: 0, ns: 1.2, rim: '#3a2c24', band: '#5a5652' }) : P.metal;      // 낡은 무쇠
  const face = D.worn ? faMat({ color: '#a7a29c', tex: 1, ns: 0.6, rim: '#5a4a40', band: '#ffffff' }) : P.edge;      // 닳아서 반짝이는 타격면
  const band = D.trim ? P.trim : D.worn ? faMat({ color: '#4a4440', tex: 0, ns: 1.0, rim: '#000000' }) : P.dark;
  const g = new THREE.Group(), L = D.len, hw = D.hw * 0.92, hy = L - 0.02, H = 0.032;   // H: 머리 반높이
  // 자루: 가운데가 살짝 부푼 나무 (선반 단면)
  const prof = [[0.0, -0.13], [0.019, -0.13], [0.022, -0.11], [0.02, -0.02], [0.017, 0.12], [0.016, hy - 0.04], [0.018, hy]].map(([r, y]) => new THREE.Vector2(r, y));
  const haftGeo = new THREE.LatheGeometry(prof, 12); planarUV(haftGeo, 1, 3);
  add(g, haftGeo, D.worn ? faMat({ color: '#8a6440', wood: true, ns: 1.2 }) : P.wood, { ol: 0.003 });
  // 가죽 감개: 나선 끈 + 위아래 매듭 띠
  const w0 = -0.115, w1 = D.wrap > 1 ? 0.07 : 0.03, turns = D.wrap > 1 ? 11 : 8;
  const hel = new THREE.Curve(); hel.getPoint = (t, o = new THREE.Vector3()) => { const a = t * turns * Math.PI * 2, y = w0 + (w1 - w0) * t, r = 0.0215 - 0.002 * t; return o.set(Math.cos(a) * r, y, Math.sin(a) * r); };
  const wrapMat = faMat({ color: tier >= 3 ? '#5a2a30' : '#6a4228', leather: true, ns: 1.2 });
  add(g, new THREE.TubeGeometry(hel, turns * 14, 0.0055, 5), wrapMat, { ol: 0.0015 });
  for (const y of [w0, w1]) add(g, new THREE.TorusGeometry(0.022, 0.004, 6, 16), wrapMat, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], ol: 0.0012 });
  // 자루 끝 쇠 마개 + 머리 아래 쇠 띠(쐐기 고리)
  add(g, new THREE.CylinderGeometry(0.02, 0.021, 0.014, 12), band, { pos: [0, -0.133, 0], ol: 0.0015 });
  add(g, new THREE.CylinderGeometry(0.02, 0.0185, 0.026, 12), band, { pos: [0, hy - H - 0.012, 0], ol: 0.0015 });
  // 머리
  const x0 = -hw / 2, x1 = hw / 2;
  if (D.head === 'mallet') { add(g, new THREE.CylinderGeometry(0.05, 0.05, hw, 16), P.wood, { pos: [0, hy, 0], rot: [0, 0, Math.PI / 2] }); for (const x of [-1, 1]) add(g, new THREE.TorusGeometry(0.051, 0.006, 6, 18), P.metal, { pos: [x * hw * 0.4, hy, 0], rot: [0, Math.PI / 2, 0], ol: 0.0015 }); }
  else {
    const peen = D.head === 'smith';
    const sec = peen
      ? [[x1, H * 0.92, H * 0.92, 0.35], [x1 - 0.008, H, H, 0.3], [x1 - 0.03, H * 0.93, H * 0.93, 0.3], [0, H * 0.9, H * 0.95, 0.3], [x0 + 0.035, H * 0.8, H * 0.9, 0.25], [x0 + 0.008, H * 0.3, H * 0.92, 0.3], [x0, H * 0.14, H * 0.85, 0.3]]   // 평면 ← → 크로스핀 쐐기
      : [[x1, H * 1.02, H * 1.02, 0.42], [x1 - 0.01, H * 1.08, H * 1.08, 0.42], [x1 - 0.035, H * 0.95, H * 0.95, 0.42], [0, H * 0.88, H * 0.88, 0.42], [x0 + 0.035, H * 0.95, H * 0.95, 0.42], [x0 + 0.01, H * 1.08, H * 1.08, 0.42], [x0, H * 1.02, H * 1.02, 0.42]];
    if (D.head === 'double') { sec[1][1] = sec[1][2] = sec[5][1] = sec[5][2] = H * 1.22; }
    const head = new THREE.Group(); head.position.set(0, hy, 0); g.add(head);
    add(head, loftHead(sec), hm, { ol: 0.004 });
    // 닳은 타격면(밝은 원판) — 평면 쪽, 양면이면 양쪽
    for (const sx of peen ? [1] : [1, -1]) add(head, new THREE.CylinderGeometry(H * 0.7, H * 0.7, 0.003, 16), face, { pos: [sx * (x1 + 0.0012), 0, 0], rot: [0, 0, Math.PI / 2], ol: 0 });
    if (D.bands) for (let i = 0; i < D.bands; i++) add(head, loftHead([[-0.007, H * 0.96, H * 0.96, 0.3], [0.007, H * 0.96, H * 0.96, 0.3]]), band, { pos: [(i - (D.bands - 1) / 2) * 0.05 + (peen ? 0.015 : 0), 0, 0], ol: 0.0015 });
    if (D.trim) for (const sx of [1, -1]) add(head, loftHead([[-0.004, H * 1.1, H * 1.1, 0.42], [0.004, H * 1.1, H * 1.1, 0.42]]), P.trim, { pos: [sx * (x1 - 0.022), 0, 0], ol: 0.0015 });
    if (D.head === 'spiked') for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(head, new THREE.ConeGeometry(0.013, 0.055, 5), P.edge, { pos: [0, Math.cos(a) * 0.055, Math.sin(a) * 0.055], rot: [a, 0, 0] }); }
  }
  if (D.engr || tier >= 6) for (const z of [1, -1]) add(g, new THREE.PlaneGeometry(hw * 0.38, 0.03), P.dark, { pos: [0, hy, z * (H * 0.96 + 0.0015)], rot: [0, z < 0 ? Math.PI : 0, 0], ol: 0, shadow: false });
  if (D.crystal) for (const z of [1, -1]) gemSocket(g, P, { r: 0.018, pos: [0, hy, z * (H + 0.006)], rot: [0, z < 0 ? Math.PI : 0, 0] });
  if (D.emblem === 'star') for (const z of [1, -1]) { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.013 : 0.03; pts.push([Math.cos(a) * r, hy + Math.sin(a) * r]); } add(g, extShape(pts, 0.005, 0.0015), faMat({ color: '#ffe680', emi: '#ffd34d', emiI: 0.7, rim: '#ffffff', shim: 0.8 }), { pos: [0, 0, z * (H + 0.004)] }); }
  if (D.emblem === 'sun') { const ring = new THREE.Group(); ring.position.set(0, hy, 0); g.add(ring); add(ring, new THREE.TorusGeometry(0.075, 0.007, 8, 28), P.trim, { ol: 0.0015 }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(ring, new THREE.ConeGeometry(0.009, 0.036, 4), P.trim, { pos: [Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0], rot: [0, 0, a - Math.PI / 2], ol: 0.0012 }); } }
  g.userData = { len: L + 0.17, tipY: hy, size: new THREE.Vector3(hw + 0.04, L + 0.15, 0.1) };
  return g;
}

/* ---------- 말편자: 실물 단면(앞 넓고 뒤꿈치 좁은 U) + 홈(풀러) + 못 구멍 8개 + 뒤꿈치 굽 ----------
   물건 공간: 발굽 앞(토) = +Y 위, 뒤꿈치 = 아래(y≈0), 두께 = Z */
function buildHorseshoe(item, P) {
  const g = new THREE.Group(), cy = 0.15, Ro = 0.128, Ry = 0.15, a0 = -0.2 * Math.PI, a1 = Math.PI - a0, N = 40;
  const web = t => 0.036 - 0.01 * Math.abs(t - 0.5) * 2;   // 토(가운데) 0.036 → 뒤꿈치 0.026
  const pt = (a, r, ry) => [Math.cos(a) * r, cy + Math.sin(a) * ry];
  const outer = [], inner = [];
  for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + (a1 - a0) * t, w = web(t); outer.push(pt(a, Ro, Ry)); inner.push(pt(a, Ro - w, Ry - w)); }
  const s = new THREE.Shape(); s.moveTo(...outer[0]); for (const p of outer.slice(1)) s.lineTo(...p);
  // 뒤꿈치 끝: 둥글게 마감
  for (const p of inner.slice().reverse()) s.lineTo(...p); s.closePath();
  // 못 구멍: 토 양옆 4개씩, 홈 선 위에 호 방향으로 긴 사각
  const holeA = [0.13, 0.2, 0.27, 0.34];
  for (const side of [0, 1]) for (const k of holeA) {
    const t = side ? 1 - k : k, a = a0 + (a1 - a0) * t, w = web(t), r = Ro - w * 0.5, ry = Ry - w * 0.5;
    const c = pt(a, r, ry), tx = -Math.sin(a), ty = Math.cos(a), hl = 0.0078, hw = 0.0044;
    const h = new THREE.Path(); const q = (u, v) => [c[0] + tx * u + Math.cos(a) * v, c[1] + ty * u + Math.sin(a) * v];
    h.moveTo(...q(-hl, -hw)); h.lineTo(...q(hl, -hw)); h.lineTo(...q(hl, hw)); h.lineTo(...q(-hl, hw)); h.closePath(); s.holes.push(h);
  }
  const th = 0.012;
  const geo = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.002, bevelSegments: 2, curveSegments: 4 });   // 베벨이 못 구멍을 메우지 않게 작게
  geo.translate(0, 0, -th / 2); planarUV(geo, 5, 5);
  add(g, geo, P.metal, { ol: 0.0035 });
  // 홈(풀러): 못 구멍이 지나는 어두운 띠 — 앞뒤 양면
  const fs = new THREE.Shape(), fo = [], fi = [], f0 = 0.08, f1 = 0.92;
  for (let i = 0; i <= 28; i++) { const t = f0 + (f1 - f0) * i / 28, a = a0 + (a1 - a0) * t, w = web(t); fo.push(pt(a, Ro - w * 0.24, Ry - w * 0.24)); fi.push(pt(a, Ro - w * 0.76, Ry - w * 0.76)); }
  fs.moveTo(...fo[0]); for (const p of fo.slice(1)) fs.lineTo(...p); for (const p of fi.slice().reverse()) fs.lineTo(...p); fs.closePath(); fs.holes = s.holes;   // 못 구멍이 홈 띠에도 뚫리게
  const fg = new THREE.ShapeGeometry(fs); planarUV(fg, 2, 2);
  for (const z of [1, -1]) add(g, fg, P.dark, { pos: [0, 0, z * (th / 2 + 0.0042)], rot: [0, z < 0 ? Math.PI : 0, 0], ol: 0, shadow: false });
  // 뒤꿈치 굽(캘킨): 살짝 두꺼운 끝
  for (const t of [0, 1]) { const a = a0 + (a1 - a0) * t, w = web(t), c = pt(a, Ro - w / 2, Ry - w / 2); add(g, new THREE.BoxGeometry(w * 1.05, 0.016, th + 0.012), P.metal, { pos: [c[0], c[1], 0], rot: [0, 0, a], ol: 0.0025 }); }
  // 토 클립(앞 발톱) — 단계 2 이상
  if (P.orn >= 2) add(g, extShape([[-0.022, cy + Ry - 0.004], [0.022, cy + Ry - 0.004], [0.0, cy + Ry + 0.022]], 0.004, 0.0015), P.orn >= 3 ? P.trim : P.metal, { pos: [0, 0, th / 2 - 0.001], ol: 0.0015 });
  gemSocket(g, P, { r: 0.012, pos: [0, cy + Ry - 0.018, th / 2 + 0.004] });
  const top = cy + Ry + 0.01;
  g.userData = { len: top, tipY: top, size: new THREE.Vector3(Ro * 2 + 0.01, top, th + 0.012) };
  return g;
}

/** 무기 bp → 절차 아트 (없으면 null → 키트/기존 모델) */
export function buildWeaponArt(item) {
  const P = paletteOf(item);
  if (SPEC[item.bp]) return buildBladed(item, P);
  if (item.bp === 'axe') return buildAxe(item, P);
  if (item.bp === 'spear') return buildSpear(item, P);
  if (item.bp === 'horseshoe') return buildHorseshoe(item, P);
  return null;
}
export const ART_BPS = ['dagger', 'sword', 'great', 'rapier', 'axe', 'spear', 'horseshoe'];
