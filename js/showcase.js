/* 완성품 쇼케이스: 공개 카드 왼쪽에서 받침대 위 무기가 천천히 돈다.
   - 아이콘과 같은 3D 메쉬(equip iconModel) + 고른 모양(form) 비율 반영
   - 눈부심 금지: 가산 발광·블룸 없음. 등급색은 받침 테두리와 은은한 뒷배경 정도만
   - 렌더러는 하나만 만들어 재사용(공개 카드마다 WebGL 컨텍스트를 새로 만들지 않음) */
import * as THREE from 'three';
import { iconModel } from './equip/visual.js';
import { GRADES } from './data.js';
import { formScale } from './game.js';

let R = null, scene, cam, ped, ring, holder, back, raf = 0, cur = null;
const ease = k => 1 - Math.pow(1 - k, 3);
const LONG = ['sword', 'dagger', 'great', 'rapier', 'spear', 'axe'];
const BLADE = { sword: 1.15, dagger: 1.2, great: 1.3, rapier: 1.4 };   // 칼날 원본은 sfart.js WIDEN 에서 이미 넓힘 → 여기선 살짝만
const FLAT = ['sword', 'dagger', 'great', 'rapier', 'axe', 'spear', 'shield', 'horseshoe'];

function init() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  R.outputColorSpace = THREE.SRGBColorSpace; R.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6ea', '#5a4636', 1.25));   // 쇠가 도자기처럼 하얗게 뜨지 않게 아래쪽 반사를 어둡게
  const key = new THREE.DirectionalLight('#fff1dc', 1.7); key.position.set(2.2, 3.2, 3.5); scene.add(key);
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.7); fill.position.set(-3, 1.2, 1.5); scene.add(fill);
  const rim = new THREE.DirectionalLight('#e8f0ff', 1.1); rim.position.set(-1.5, 2.0, -3.2); scene.add(rim);   // 뒤쪽 차가운 테두리광: 쇠 윤곽이 금속처럼 반짝 (발광 아님)
  cam = new THREE.PerspectiveCamera(28, 1, 0.1, 40); cam.position.set(0, 1.05, 5.6); cam.lookAt(0, 0.62, 0);
  // 받침대: 나무 받침 + 돌 상판 + 얇은 등급색 테두리 (발광 없음)
  ped = new THREE.Group(); scene.add(ped);
  const wood = new THREE.MeshStandardMaterial({ color: '#3a2417', roughness: 0.6 });   // 흑단 받침 (UI 흑단·황동 톤)
  const stone = new THREE.MeshStandardMaterial({ color: '#57493d', roughness: 0.45 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.22, 40), wood); base.position.y = -0.62; ped.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.12, 40), stone); top.position.y = -0.46; ped.add(top);
  ring = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.018, 8, 64), new THREE.MeshStandardMaterial({ color: '#cfc7ba', roughness: 0.4, metalness: 0.3 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.4; ped.add(ring);
  // 은은한 뒷배경 원판 (일반 블렌딩, 낮은 불투명도)
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  back = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.2, depthWrite: false }));
  back.position.set(0, 0.7, -1.2); scene.add(back);
  holder = new THREE.Group(); scene.add(holder);
}

/** host(div)에 캔버스를 붙이고 돌리기 시작. 반환: stop() */
export function mountShowcase(host, it) {
  if (!host) return () => {};
  try { if (!R) init(); } catch (e) { console.warn('[showcase]', e); return () => {}; }
  stopShowcase();
  host.appendChild(R.domElement); R.domElement.className = 'scCv';
  const col = new THREE.Color(GRADES[it.g].color);
  ring.material.color.copy(col); back.material.color.copy(col); back.material.opacity = 0.14 + it.g * 0.025;
  holder.clear();
  const m = iconModel(it); if (!m) return () => {};
  const sz = m.userData.size, fs = formScale(it) || [1, 1, 1];
  const long = LONG.includes(it.bp);
  // 세로로 세워 보여 줄 높이에 맞춤 (모양 비율은 맞춘 뒤 곱해서 '더 길다/더 굵다'가 보이게)
  const k = (long ? 1.85 : 1.15) / Math.max(sz.y, long ? 0.01 : sz.x, 0.01);   // 받침 위에서 조금 크게
  // 외곽선(뒤집힌 껍데기)은 모델 단위 두께라 작은 물건을 크게 키우면 굵어진다 → 많이 키울 땐 숨김
  // → 셰이더 외곽선은 복제해서 두께를 줄인다(캐시된 원본 재질은 그대로)
  m.traverse(o => {
    if (!o.userData?.isOutline) return;
    const t = o.material?.uniforms?.thickness;
    if (t) { o.material = o.material.clone(); o.material.uniforms.thickness.value = t.value * 0.4; }
    else if (k > 2.2) o.visible = false;
  });
  const wide = BLADE[it.bp] || 1;   // 긴 칼날은 세로로 키우면 바늘처럼 가늘어 보임 → 폭·두께만 보강
  m.scale.set(k * fs[0] * wide, k * fs[1], k * fs[2] * wide);
  const inner = new THREE.Group(); inner.add(m); holder.add(inner);
  const h = sz.y * k * fs[1];
  inner.position.y = -0.4 + h / 2 + 0.06;
  holder.position.y = 0;
  cur = { t: 0, inner, h, g: it.g, flat: FLAT.includes(it.bp) };
  const fit = () => {
    const w = host.clientWidth || 300, hh = host.clientHeight || 300;
    const zoom = Math.max(1, Math.min(2, (host.getBoundingClientRect().width || w) / w));   // UI 배율(zoom)만큼 선명하게
    R.setPixelRatio(Math.min(2.5, (devicePixelRatio || 1) * zoom)); R.setSize(w, hh, false);
    cam.aspect = w / hh;
    // 받침대(아래 -0.75)부터 물건 꼭대기까지 + 받침 너비가 다 들어오게 거리 조절
    const bot = -0.8, top = -0.34 + h + 0.12, cy = (bot + top) / 2;
    const tf = Math.tan(cam.fov * Math.PI / 360);
    const dist = Math.max((top - bot) * 1.18 / 2 / tf, 2.0 / 2 / (tf * cam.aspect)) + 0.9;
    cam.position.set(0, cy + dist * 0.16, dist); cam.lookAt(0, cy - 0.04, 0); cam.updateProjectionMatrix();
    back.position.y = cy + 0.2;
  };
  fit();
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!R.domElement.isConnected) { stopShowcase(); return; }
    if (R.domElement.clientWidth && Math.abs(R.domElement.width - R.domElement.clientWidth * R.getPixelRatio()) > 2) fit();
    const c = cur; c.t += dt;
    const e = ease(Math.min(1, c.t / 0.75));
    c.inner.position.y = -0.4 + c.h / 2 + 0.06 + (1 - e) * -0.5 + Math.sin(c.t * 1.6) * 0.025 * e;
    c.inner.scale.setScalar(0.6 + 0.4 * e);
    // 납작한 물건(칼날·도끼·방패)은 계속 돌리면 반은 옆면(바늘)으로 보임 → 앞면 기준으로 천천히 흔들기만
    c.inner.rotation.y = (c.flat ? Math.sin(c.t * 0.55) * 0.55 : c.t * 0.9) + (1 - e) * -2.2;
    c.inner.rotation.z = Math.sin(c.t * 0.7) * 0.05;
    ped.rotation.y = -c.t * 0.15;
    R.render(scene, cam);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return stopShowcase;
}
export function stopShowcase() {
  cancelAnimationFrame(raf); raf = 0;
  if (R?.domElement.parentNode) R.domElement.remove();
}
