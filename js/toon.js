import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/jsm/geometries/RoundedBoxGeometry.js';

/* ---------- 툰 셰이딩 공통 ---------- */
const grad = (() => {
  const d = new Uint8Array([80, 150, 215, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function toon(color, o = {}) {
  const key = [color, o.emissive, o.ei, o.map ? o.map.uuid : '', o.opacity, o.side].join('|');
  if (!o.unique && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({
    color, gradientMap: grad, map: o.map || null,
    emissive: o.emissive || 0x000000, emissiveIntensity: o.ei ?? 1,
    transparent: o.opacity != null && o.opacity < 1, opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  if (!o.unique) matCache.set(key, m);
  return m;
}

const outlineCache = new Map();
function outlineMat(t, color) {
  const key = t + '|' + color;
  if (outlineCache.has(key)) return outlineCache.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { thickness: { value: t }, color: { value: new THREE.Color(color) } },
    vertexShader: `uniform float thickness;
      void main(){ vec3 p = position + normal * thickness; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
    fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color,1.0); }`,
    side: THREE.BackSide,
  });
  outlineCache.set(key, m);
  return m;
}
export function outline(mesh, t = 0.025, color = '#2b1d16') {
  const o = new THREE.Mesh(mesh.geometry, outlineMat(t, color));
  o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false; o.userData.isOutline = true;
  mesh.add(o);
  return mesh;
}

/* 메쉬 한 줄 생성: 툰 재질 + 그림자 + 외곽선 */
export function mk(geo, color, o = {}) {
  const mesh = new THREE.Mesh(geo, o.mat || toon(color, o));
  mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true;
  if (o.outline !== false) outline(mesh, o.ot ?? 0.02, o.oc);
  if (o.pos) mesh.position.set(...o.pos);
  if (o.rot) mesh.rotation.set(...o.rot);
  if (o.scale) Array.isArray(o.scale) ? mesh.scale.set(...o.scale) : mesh.scale.setScalar(o.scale);
  return mesh;
}
export const rbox = (w, h, d, r = 0.06, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));

/* ---------- 캔버스 텍스처 ---------- */
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 4;
  return t;
}
export const TEX = {};
export function buildTextures() {
  TEX.planks = canvasTex(256, 256, (g, w, h) => {
    const cols = ['#c98f5c', '#bf8552', '#d19866', '#c48a57'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cols[i % 4]; g.fillRect(0, i * 32, w, 32);
      g.fillStyle = '#8a5a35'; g.fillRect(0, i * 32, w, 2);
      const off = (i * 97) % w; g.fillRect(off, i * 32, 2, 32);
      g.globalAlpha = .18; g.fillStyle = '#7a4a2a';
      for (let k = 0; k < 5; k++) g.fillRect((off + k * 53) % w, i * 32 + 8 + (k % 3) * 6, 30, 1.5);
      g.globalAlpha = 1;
    }
  }, [5, 4]);
  TEX.wall = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f0d9b5'; g.fillRect(0, 0, w, h);
    g.globalAlpha = .12;
    for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#c9a77a' : '#fff4e0'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 16, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, [3, 1.5]);
  TEX.brick = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a6a5a'; g.fillRect(0, 0, w, h);
    const bc = ['#b57a5e', '#a86d52', '#c08468', '#9f664c'];
    for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
      g.fillStyle = bc[(r * 3 + c + 8) % 4];
      const x = c * 64 + (r % 2) * 32 + 3, y = r * 32 + 3;
      g.beginPath(); g.roundRect(x, y, 58, 26, 5); g.fill();
    }
  }, [1, 1]);
  TEX.stone = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d7a78'; g.fillRect(0, 0, w, h);
    const sc = ['#a7a29c', '#9b958f', '#b3ada6', '#8f8a85'];
    for (let r = 0; r < 6; r++) for (let c = -1; c < 5; c++) {
      g.fillStyle = sc[(r + c * 2 + 8) % 4];
      const x = c * 60 + (r % 2) * 30 + 3, y = r * 43 + 3;
      g.beginPath(); g.roundRect(x, y, 54, 38, 10); g.fill();
    }
  }, [1, 1]);
  TEX.cobble = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8c8f86'; g.fillRect(0, 0, w, h);
    const sc = ['#b9bcb0', '#a9ad9f', '#c4c6ba'];
    for (let i = 0; i < 70; i++) { g.fillStyle = sc[i % 3]; g.beginPath(); g.ellipse((i * 37) % w + 10, Math.floor(i / 7) * 26 + 12, 15, 10, 0, 0, 7); g.fill(); }
  }, [3, 3]);
  TEX.rug = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8484a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2c86b'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#6a2a36'; g.lineWidth = 6; g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = '#f2c86b';
    for (let i = 0; i < 5; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate(i * Math.PI / 2.5); g.fillRect(-6, -60, 12, 40); g.restore(); }
  });
}

/* 스프라이트용 텍스처 */
export const SPR = {};
export function buildSprites() {
  const mkS = (draw, s = 64) => { const t = canvasTex(s, s, draw); t.colorSpace = THREE.SRGBColorSpace; return t; };
  SPR.soft = mkS((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  SPR.spark = mkS((g, w) => {
    g.translate(w / 2, w / 2); g.fillStyle = '#fff';
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 6 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  });
  SPR.heart = mkS((g, w) => {
    g.fillStyle = '#ff6f91'; g.strokeStyle = '#7a2440'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 8, 8, 32, 20); g.bezierCurveTo(56, 8, 60, 34, 32, 54); g.fill(); g.stroke();
    g.fillStyle = '#ffd0dc'; g.beginPath(); g.ellipse(22, 24, 6, 4, -.6, 0, 7); g.fill();
  });
  SPR.coin = mkS((g, w) => {
    g.fillStyle = '#7a4a00'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
    g.fillStyle = '#ffc93c'; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fill();
    g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(32, 32, 16, 0, 7); g.fill();
    g.fillStyle = '#e0a020'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('G', 32, 34);
  });
  SPR.smoke = mkS((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.6, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  SPR.z = mkS((g) => { g.fillStyle = '#fff'; g.strokeStyle = '#5a4a6a'; g.lineWidth = 6; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('z', 32, 32); g.fillText('z', 32, 32); });
  SPR.ray = canvasTex(64, 256, (g, w, h) => { const r = g.createLinearGradient(0, h, 0, 0); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(w / 2 - 4, h); g.lineTo(0, 0); g.lineTo(w, 0); g.lineTo(w / 2 + 4, h); g.fill(); });
  SPR.beam = canvasTex(64, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,240,200,.55)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
}
