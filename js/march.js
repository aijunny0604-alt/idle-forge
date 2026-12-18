/* 토벌 행군: 리네가 의용병을 이끌고 길을 달린다.
   좌우로 끌어 관문(인원 +/×, 숫돌, 방패)을 고르고, 적 무리와 부딪혀 싸우고, 상자를 줍고, 끝에서 두목과 붙는다. */
import * as THREE from 'three';
import * as G from './game.js';
import { SFX, pushScene, popScene } from './audio.js';
import { toon, mk, rbox } from './toon.js';
import { W } from './world.js';
import { createFx } from './fx.js';
import { emoSrc } from './emoji.js';
import { priceIdx } from './data.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = (a, b) => a + Math.random() * (b - a);
const ROAD = 5;            // 길 반폭
const SPEED = 13;          // 전진 속도 (유닛/초)
const MAXV = 160;          // 화면에 그릴 최대 병사 수

/* ---------- 텍스처 헬퍼 ---------- */
const texCache = new Map();
function emojiTex(ch) {
  if (texCache.has(ch)) return texCache.get(ch);
  { const s = emoSrc(ch); if (s) { const t = new THREE.TextureLoader().load(s.replace('.webp', '@2x.webp')); t.colorSpace = THREE.SRGBColorSpace; texCache.set(ch, t); return t; } }
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.font = '100px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, 64, 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(ch, t); return t;
}
function labelTex(text, bg, fg = '#fff', w = 256, h = 128, size = 64) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 26); g.fill(); g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); }
  g.font = `bold ${size}px GmarketSans, Pretendard, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeText(text, w / 2, h / 2 + 4);
  g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sprite(tex, sx, sy = sx) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(sx, sy, 1); return s;
}
function roadTex(c1, c2) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
  g.fillStyle = c2; for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 * 32; x < 256; x += 64) g.fillRect(x + 2, y + 2, 60, 28);
  g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- 관문 종류 ---------- */
const GOOD = [
  () => { const n = Math.round(rnd(5, 10)); return { t: `+${n}`, k: 'add', v: n, good: true }; },
  () => { const n = Math.round(rnd(10, 18)); return { t: `+${n}`, k: 'add', v: n, good: true }; },
  () => ({ t: '×2', k: 'mul', v: 2, good: true }),
  () => ({ t: '🗡️ 숫돌', k: 'atk', v: 1.3, good: true, sub: '공격 +30%' }),
  () => ({ t: '🛡️ 방패', k: 'def', v: 0.75, good: true, sub: '피해 -25%' }),
];
const BAD = [
  () => { const n = Math.round(rnd(3, 9)); return { t: `-${n}`, k: 'add', v: -n, good: false }; },
  () => ({ t: '÷2', k: 'mul', v: 0.5, good: false }),
];
function gatePair(i) {
  // 첫 관문은 둘 다 좋게, 이후엔 한쪽이 나쁠 수 있음
  if (i === 0) return [GOOD[0](), GOOD[1]()].sort(() => Math.random() - 0.5);   // 첫 관문은 무조건 인원 추가
  const a = GOOD[Math.floor(Math.random() * GOOD.length)]();
  let b;
  if (i === 0 || Math.random() < 0.45) { do b = GOOD[Math.floor(Math.random() * GOOD.length)](); while (b.t === a.t); }
  else b = BAD[Math.floor(Math.random() * BAD.length)]();
  if (i === 2 && !(a.k === 'mul' || b.k === 'mul')) b = { t: '×2', k: 'mul', v: 2, good: true };
  return Math.random() < 0.5 ? [a, b] : [b, a];
}

/* ---------- 본편 ---------- */
export function marchGame(h) {
  return new Promise(resolve => {
    pushScene('battle');
    const st = G.huntStats();
    const foes = h.foes.filter(f => !f.boss), bossF = h.foes.find(f => f.boss);
    const rec = bossF.hp / 6;                                   // 패널의 '권장 공격'과 같은 기준
    let pow = Math.max(0.5, Math.min(3, 0.4 + 0.6 * st.atk / rec));   // 맨손이어도 병사는 기본 힘이 있다          // 병사 1명의 힘 (적 1마리 = 1)
    let dmgK = 60 / (60 + st.def);                               // 받는 피해 배율
    let N = 6, kills = 0, slain = 0, packs = 0, ended = false, phase = 'run';
    const loot = {};
    const L = 250;                                               // 길 길이

    /* --- DOM --- */
    const box = document.createElement('div'); box.className = 'marchMg';
    box.innerHTML = `<canvas></canvas>
      <div class="mTop"><b>${h.icon} ${esc(h.name)}</b><div class="prog"><i></i><span>${bossF.icon}</span></div><span class="pw">⚔️ <em class="pa"></em> · 🛡️ <em class="pd"></em></span></div>
      <div class="mCount"><span>0</span></div>
      <div class="mLoot"></div>
      <div class="mBoss"><b>${esc(bossF.n)}</b><div class="bb"><i></i></div><small>화면을 마구 눌러 망치를 던져요!</small></div>
      <div class="hHint">🖱️ 마우스를 좌우로 · 📱 끌어서 이동 &nbsp;·&nbsp; <kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></div>
      <div class="hChoice"></div>`;
    document.body.appendChild(box);
    const cv = box.querySelector('canvas'), cntEl = box.querySelector('.mCount'), cntN = cntEl.querySelector('span'), progI = box.querySelector('.prog i');
    const bossEl = box.querySelector('.mBoss'), bossBar = bossEl.querySelector('.bb i');
    const setPow = () => { box.querySelector('.pa').textContent = pow.toFixed(1); box.querySelector('.pd').textContent = Math.round((1 - dmgK) * 100) + '%'; };
    setPow();
    const showLoot = () => { box.querySelector('.mLoot').innerHTML = Object.entries(loot).filter(([, n]) => n > 0).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} ${G.fmt(n)}</span>`).join(''); };
    const addLoot = (got, x, y) => { for (const [k, n] of Object.entries(got)) { loot[k] = (loot[k] || 0) + n; pop(`+${G.fmt(n)} ${G.lootName(k)}`, 'gain', x + rnd(-40, 40), y + rnd(-30, 10)); } showLoot(); };
    function pop(text, cls, x, y) {
      const e = document.createElement('div'); e.className = 'hpop ' + cls; e.textContent = text;
      e.style.left = x + 'px'; e.style.top = y + 'px'; box.appendChild(e); setTimeout(() => e.remove(), 1100);
    }

    /* --- 3D 장면 --- */
    W.mg = true;
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const sky = new THREE.Color(h.bg[0]).lerp(new THREE.Color('#ffffff'), 0.35);
    scene.background = sky;   // (안개는 공유 재질과 충돌해 화면이 하얗게 덮여 쓰지 않음)
    const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight('#fff6e8', h.bg[1], 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(-6, 14, 6); scene.add(sun);
    const resize = () => { const w = innerWidth, hh = innerHeight; renderer.setSize(w, hh, false); cam.aspect = w / hh; cam.fov = w < hh ? 68 : 55; cam.updateProjectionMatrix(); };
    resize(); addEventListener('resize', resize);

    // 바닥·길·담
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, L + 120), toon(h.bg[1])); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -L / 2); scene.add(ground);
    const rt = roadTex('#e8dcc8', '#ddd0b8'); rt.repeat.set(2, (L + 60) / 10);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2, L + 60), new THREE.MeshToonMaterial({ map: rt })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -L / 2 + 10); scene.add(road);
    const treeC = '#' + new THREE.Color(h.bg[1]).lerp(new THREE.Color('#4a8a4a'), 0.5).getHexString();
    for (const sx of [-1, 1]) {
      for (let z = 10; z > -L - 40; z -= 6) {
        const b = mk(rbox(0.7, 0.9, 5.4, 0.12), '#a8a09a', { ot: 0.02 }); b.position.set(sx * (ROAD + 0.35), 0.45, z); scene.add(b);
        if (Math.random() < 0.35) { const tr = mk(new THREE.ConeGeometry(0.9, 2.4, 7), treeC, { ot: 0.03 }); tr.position.set(sx * rnd(ROAD + 2, ROAD + 9), 1.2, z + rnd(-2, 2)); scene.add(tr); }
      }
    }

    // 의용병 (인스턴스)
    const bodyG = new THREE.CapsuleGeometry(0.22, 0.4, 3, 8), headG = new THREE.SphereGeometry(0.2, 10, 8), helmG = new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const bodies = new THREE.InstancedMesh(bodyG, toon('#4a8fe0'), MAXV), heads = new THREE.InstancedMesh(headG, toon('#ffe2cc'), MAXV), helms = new THREE.InstancedMesh(helmG, toon('#b8c0cc'), MAXV);
    for (const m of [bodies, heads, helms]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); }
    // 리네 (선두, 빨간 머리·앞치마)
    const rine = new THREE.Group();
    rine.add(mk(new THREE.CapsuleGeometry(0.27, 0.5, 3, 10), '#8a5232', { ot: 0.025, pos: [0, 0.55, 0] }));
    rine.add(mk(new THREE.SphereGeometry(0.26, 14, 10), '#ffe2cc', { ot: 0.025, pos: [0, 1.15, 0] }));
    const hair = mk(new THREE.SphereGeometry(0.29, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), '#e8553a', { ot: 0.025 }); hair.position.y = 1.18; rine.add(hair);
    const tail = mk(new THREE.CapsuleGeometry(0.09, 0.3, 3, 6), '#e8553a', { ot: 0.02 }); tail.position.set(0, 1.12, 0.28); tail.rotation.x = 0.7; rine.add(tail);
    const ham = new THREE.Group(); ham.add(mk(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), '#7a5030')); const hh2 = mk(rbox(0.26, 0.16, 0.16, 0.03), '#6a6a72', { ot: 0.02 }); hh2.position.y = 0.3; ham.add(hh2);
    ham.position.set(0.36, 0.7, 0); ham.rotation.z = -0.5; rine.add(ham);
    scene.add(rine);

    /* --- 코스 배치 --- */
    const ev = [];                                         // {z, type, ...}
    const gateZ = [-28, -72, -122, -172, -212], packZ = [-50, -98, -148, -194];
    gateZ.forEach((z, i) => {
      const pair = gatePair(i), objs = [];
      pair.forEach((g, side) => {
        const x = side ? ROAD / 2 : -ROAD / 2;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(ROAD - 0.3, 2.6, 0.15), new THREE.MeshBasicMaterial({ color: g.good ? '#3aa0ff' : '#ff4a4a', transparent: true, opacity: 0.45, depthWrite: false }));
        panel.position.set(x, 1.3, z); scene.add(panel);
        const frame = mk(rbox(0.22, 2.9, 0.22, 0.05), g.good ? '#2a70c8' : '#c83030', { ot: 0.02 }); frame.position.set(x + (side ? 1 : -1) * (ROAD / 2 - 0.1), 1.45, z); scene.add(frame);
        const lab = sprite(labelTex(g.t, null, '#fff', 320, 128, g.t.length > 3 ? 54 : 78), 3.6, 1.45); lab.position.set(x, 1.6, z + 0.1); scene.add(lab);
        if (g.sub) { const s2 = sprite(labelTex(g.sub, null, '#fff', 320, 64, 34), 2.6, 0.52); s2.position.set(x, 0.55, z + 0.1); scene.add(s2); }
        objs.push(panel, lab);
      });
      ev.push({ z, type: 'gate', pair, objs });
    });
    packZ.forEach((z, i) => {
      const foe = foes[Math.min(foes.length - 1, Math.floor(i / 2))];
      const n = Math.round([rnd(2, 4), rnd(5, 8), rnd(8, 12), rnd(12, 18)][i]);
      const lane = i === 0 ? 0 : [-1, 0, 1][Math.floor(Math.random() * 3)];   // 한쪽에 몰려 있으면 피해 갈 수도 있다
      const wide = lane === 0;
      const cx = lane * ROAD / 2, hw = wide ? ROAD - 0.8 : ROAD / 2 - 0.4;
      const units = [];
      for (let k = 0; k < n; k++) {
        const s = sprite(emojiTex(foe.icon), 1.25); s.position.set(cx + rnd(-hw, hw) * 0.85, 0.7, z + rnd(-1.8, 1.8)); scene.add(s); units.push(s);
      }
      const tag = sprite(labelTex(String(n), '#d84040', '#fff', 160, 110, 66), 1.3, 0.9); tag.position.set(cx, 2.4, z); scene.add(tag);
      ev.push({ z, type: 'pack', foe, n, cx, hw, units, tag });
    });
    for (let i = 0; i < 6; i++) {
      const z = -18 - i * 36 - rnd(0, 8), x = rnd(-ROAD + 1, ROAD - 1);
      const foe = foes[Math.floor(Math.random() * foes.length)];
      const c = mk(rbox(0.8, 0.7, 0.8, 0.08), '#c08a4a', { ot: 0.025 }); c.position.set(x, 0.35, z); scene.add(c);
      const band = mk(rbox(0.84, 0.14, 0.84, 0.03), '#7a5030'); band.position.set(x, 0.42, z); scene.add(band);
      const ic = sprite(emojiTex('🎁'), 0.7); ic.position.set(x, 1.15, z); scene.add(ic);
      ev.push({ z, type: 'crate', x, foe, objs: [c, band, ic] });
    }
    ev.sort((a, b) => b.z - a.z);
    // 두목
    const bossS = sprite(emojiTex(bossF.icon), 5.5); bossS.position.set(0, 2.9, -L - 4); scene.add(bossS);
    const arena = new THREE.Mesh(new THREE.CircleGeometry(ROAD + 1, 32), toon('#c8b090')); arena.rotation.x = -Math.PI / 2; arena.position.set(0, 0.01, -L - 4); scene.add(arena);
    const bossHpMax = Math.round(60 + 12 * h.stage); let bossHp = bossHpMax;

    // 파편
    // 이펙트: three.quarks 월드 (이 장면 전용, 멀리서 보는 카메라라 2.2배 크기)
    const fx = createFx(scene, { k: 2.2 });
    const bits = [];
    function burst(p, color, n = 10) { fx.hit(p, color, n); }
    let dustT = 0;
    // 던지는 망치
    const throws = [];

    /* --- 입력 --- */
    let x = 0, tx = 0, z = 0, drag = null;
    const keys = {};
    const kd = e => { if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { keys[e.code] = true; e.preventDefault(); } if (phase === 'boss' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); throwHammer(); } };
    const ku = e => { keys[e.code] = false; };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, tx }; cv.setPointerCapture(e.pointerId); if (phase === 'boss') throwHammer(); });
    // PC: 마우스는 누르지 않고 좌우로 움직이기만 해도 따라간다
    cv.addEventListener('pointermove', e => { if (!drag && e.pointerType === 'mouse' && phase === 'run') tx = Math.max(-ROAD + 0.9, Math.min(ROAD - 0.9, (e.clientX / innerWidth * 2 - 1) * ROAD * 1.25)); });
    cv.addEventListener('pointermove', e => { if (drag && phase === 'run') tx = Math.max(-ROAD + 0.9, Math.min(ROAD - 0.9, drag.tx + (e.clientX - drag.x) / innerWidth * ROAD * 3.2)); });
    cv.addEventListener('pointerup', () => { drag = null; });

    /* --- 병사 배치 (해바라기 대형) --- */
    const tmp = new THREE.Object3D(), proj = new THREE.Vector3();
    let shown = 0;
    const slot = i => { const a = i * 2.39996, r = 0.55 * Math.sqrt(i + 1); return [Math.cos(a) * r, Math.sin(a) * r * 0.8 + 0.9]; };
    function layout(t) {
      shown += (Math.min(N, MAXV) - shown) * 0.25;
      const cnt = Math.round(shown);
      for (let i = 0; i < MAXV; i++) {
        if (i >= cnt) { tmp.scale.setScalar(0); tmp.position.set(0, -10, 0); tmp.updateMatrix(); bodies.setMatrixAt(i, tmp.matrix); heads.setMatrixAt(i, tmp.matrix); helms.setMatrixAt(i, tmp.matrix); continue; }
        const [ox, oz] = slot(i), bob = Math.abs(Math.sin(t * 11 + i * 1.7)) * 0.12;
        const px = Math.max(-ROAD + 0.3, Math.min(ROAD - 0.3, x + ox)), pz = z + oz;
        tmp.rotation.set(0, 0, Math.sin(t * 11 + i) * 0.08); tmp.scale.setScalar(1);
        tmp.position.set(px, 0.45 + bob, pz); tmp.updateMatrix(); bodies.setMatrixAt(i, tmp.matrix);
        tmp.position.set(px, 0.98 + bob, pz); tmp.updateMatrix(); heads.setMatrixAt(i, tmp.matrix);
        tmp.position.set(px, 1.02 + bob, pz); tmp.updateMatrix(); helms.setMatrixAt(i, tmp.matrix);
      }
      for (const m of [bodies, heads, helms]) m.instanceMatrix.needsUpdate = true;
      rine.position.set(x, Math.abs(Math.sin(t * 11)) * 0.15, z - 0.6);
      ham.rotation.x = Math.sin(t * 11) * 0.4;
    }
    const toScr = p => { proj.copy(p).project(cam); return [(proj.x + 1) / 2 * innerWidth, (1 - proj.y) / 2 * innerHeight]; };
    const setN = n => { const d = n - N; N = Math.max(0, Math.round(n)); cntN.textContent = N; cntEl.classList.remove('bump'); void cntEl.offsetWidth; cntEl.classList.add('bump'); cntEl.classList.toggle('neg', d < 0); };
    setN(N);

    /* --- 이벤트 처리 --- */
    async function fight(e) {
      phase = 'fight';
      const enemyPow = e.n, ourPow = N * pow;
      const [sx, sy] = toScr(new THREE.Vector3(x, 1.5, z));
      SFX.clank(1); SFX.whoosh();
      // 짧게 부딪히는 연출: 적이 하나씩 사라지고 병사도 줄어든다
      const lose = ourPow >= enemyPow ? Math.ceil(enemyPow / pow * dmgK * rnd(0.35, 0.55)) : N;
      const steps = Math.max(e.units.length, 1);
      for (let i = 0; i < steps; i++) {
        const u = e.units[i]; if (u) { fx.hit(u.position, '#ff8a6a', 8); if (i % 3 === 0) fx.slash(u.position, '#ffffff', 1.4); u.visible = false; }
        if (i % 2 === 0) SFX.clank(0.6 + Math.random() * 0.4);
        if (ourPow < enemyPow && i >= Math.floor(steps * ourPow / enemyPow)) break;
        await new Promise(r => setTimeout(r, 45));
      }
      e.tag.visible = false;
      if (lose >= N) { setN(0); return false; }
      setN(N - lose);
      pop(`-${lose}`, 'hurt', sx - 40, sy);
      kills++; slain += e.n; packs++;
      const got = G.rollDrops(e.foe);
      const extra = Math.floor(e.n / 8); for (let i = 0; i < extra; i++) for (const [k, n] of Object.entries(G.rollDrops(e.foe))) got[k] = (got[k] || 0) + n;
      addLoot(got, sx, sy - 60);
      pop(`${e.foe.n} ${e.n}마리 격파!`, 'crit', sx, sy - 110);
      SFX.good();
      return true;
    }
    function gate(e) {
      const g = e.pair[x > 0 ? 1 : 0];
      const [sx, sy] = toScr(new THREE.Vector3(x, 2, z));
      e.objs.forEach(o => { o.material.opacity = 0.15; });
      if (g.k === 'add') setN(N + g.v);
      else if (g.k === 'mul') setN(g.v > 1 ? N * g.v : Math.ceil(N * g.v));
      else if (g.k === 'atk') { pow *= g.v; setPow(); }
      else if (g.k === 'def') { dmgK *= g.v; setPow(); }
      pop(g.sub || g.t, g.good ? 'crit' : 'hurt', sx, sy - 40);
      if (g.good) { SFX.pop(); fx.burst(new THREE.Vector3(x, 1.2, z), '#7ac8ff', 30); } else { SFX.sad(); fx.fizzle(new THREE.Vector3(x, 1.2, z)); }
    }
    function crate(e) {
      if (Math.abs(x - e.x) > 1.6) return;
      e.objs.forEach(o => o.visible = false); { const cp = new THREE.Vector3(e.x, 0.6, e.z); fx.rockBreak(cp, '#c08a4a'); fx.coins(cp, 10); }
      const got = G.rollDrops(e.foe); for (const k in got) got[k] = Math.max(1, Math.round(got[k] * 0.6));
      if (!Object.keys(got).length) got.gold = Math.max(1, Math.round(rnd(3, 8) * (1 + h.stage * h.stage * 6) / priceIdx(h.stage)));
      const [sx, sy] = toScr(new THREE.Vector3(e.x, 1, e.z));
      addLoot(got, sx, sy - 40); SFX.coin(3);
    }
    function throwHammer() {
      if (phase !== 'boss' || N <= 0) return;
      const m = ham.clone(); m.position.set(x + rnd(-1, 1), 1.4, z - 1); scene.add(m);
      throws.push({ m, t: 0 }); SFX.whoosh();
    }

    /* --- 루프 --- */
    let last = performance.now(), t = 0, ei = 0, raf, bossT = 0, lost = false;
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (phase === 'run') {
        const dir = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
        if (dir) tx = Math.max(-ROAD + 0.9, Math.min(ROAD - 0.9, tx + dir * 9 * dt));
        z -= SPEED * dt;
        while (ei < ev.length && ev[ei].z >= z - 0.6) {
          const e = ev[ei++];
          if (e.type === 'gate') gate(e);
          else if (e.type === 'crate') crate(e);
          else if (e.type === 'pack') {
            const hit = Math.abs(x - e.cx) < e.hw + 0.9;
            if (hit) { phase = 'fight'; fight(e).then(ok => { if (!ok) { lost = true; finish(); } else phase = 'run'; }); break; }
            else { const [sx, sy] = toScr(new THREE.Vector3(x, 2, z)); pop('피했다!', 'block', sx, sy - 40); }
          }
        }
        if (N <= 0 && phase === 'run') { lost = true; return finish(); }
        if (phase === 'run' && z <= -L + 2) { phase = 'boss'; bossEl.classList.add('on'); SFX.fanfare(); }
      } else if (phase === 'boss') {
        bossT += dt;
        // 병사들이 계속 들이받는다 + 두목이 병사를 쓸어낸다
        bossHp -= N * pow * 0.2 * dt;
        if (bossT > 0.45) {
          bossT = 0;
          const k = Math.max(1, Math.round((1 + h.stage * 0.15) * dmgK * rnd(0.8, 1.6)));
          setN(N - k); fx.hit(new THREE.Vector3(x + rnd(-1.5, 1.5), 0.8, z + rnd(-1, 1)), '#4a8fe0', 6);
          bossS.position.z = -L - 3.4; setTimeout(() => bossS.position.z = -L - 4, 120);
          if (Math.random() < 0.4) SFX.clank(0.5);
        }
        bossBar.style.width = Math.max(0, bossHp / bossHpMax * 100) + '%';
        if (bossHp <= 0) return finish();
        if (N <= 0) { lost = true; return finish(); }
      }
      x += (tx - x) * Math.min(1, dt * 10);
      // 망치
      for (let i = throws.length - 1; i >= 0; i--) {
        const th = throws[i]; th.t += dt * 2.6;
        th.m.position.lerpVectors(new THREE.Vector3(th.m.position.x, 1.4, z - 1), new THREE.Vector3(0, 2.8, -L - 4), Math.min(1, th.t));
        th.m.position.y += Math.sin(Math.min(1, th.t) * Math.PI) * 2.5; th.m.rotation.x += dt * 20;
        if (th.t >= 1) {
          scene.remove(th.m); throws.splice(i, 1);
          const dmg = pow * 1.6; bossHp -= dmg;
          fx.impact(bossS.position.clone().add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), 1.5)), 1.2, '#ffd166'); fx.slash(bossS.position.clone().add(new THREE.Vector3(0, 0, 1.5)), '#fff2c0', 2.4); SFX.clank(1.1);
          const [sx, sy] = toScr(bossS.position); pop('쾅!', 'crit', sx + rnd(-60, 60), sy + rnd(-40, 20));
          bossS.scale.set(5.9, 5.1, 1); setTimeout(() => bossS.scale.set(5.5, 5.5, 1), 80);
        }
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt; b.v.y -= 18 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 8;
        if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); }
      }
      // 적 무리 살짝 흔들기
      for (const e of ev) if (e.type === 'pack' && e.z > z - 60) e.units.forEach((u, k) => { u.position.y = 0.7 + Math.abs(Math.sin(t * 6 + k)) * 0.15; });
      layout(t);
      // 카메라: 뒤에서 내려다보기
      const camZ = phase === 'run' || phase === 'fight' ? z + 10 : -L + 9;
      cam.position.set(x * 0.4, 9.5, camZ); cam.lookAt(x * 0.25, 0, camZ - 15);
      progI.style.width = Math.min(100, -z / L * 100) + '%';
      const [cx, cy] = toScr(new THREE.Vector3(x, 2.4, z)); cntEl.style.transform = `translate(${cx}px,${cy}px)`;
      // 행군 흙먼지 + 이펙트 갱신
      if (phase === 'run' && (dustT -= dt) <= 0) { dustT = 0.12; fx.spawn('dustPuff', new THREE.Vector3(x + rnd(-1, 1), 0.1, z + 1.2), 2, { color: '#e8dcc8', size: 1.2 }); }
      fx.update(dt);
      renderer.render(scene, cam);
      if (!ended) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    window.__march = {    // 테스트용
      st: () => ({ phase, N, z, x, bossHp, pow, dmgK }),
      steer: v => { if (Number.isFinite(v)) tx = Math.max(-ROAD + 0.9, Math.min(ROAD - 0.9, v)); },
      scene, cam, renderer,
      dbg: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, cam: cam.position.toArray(), n: scene.children.length, err: renderer.getContext().getError(), st: window.__march.st(), lost: renderer.getContext().isContextLost(), pm: cam.projectionMatrix.elements.slice(0,6) }),
      next: () => { const g = ev.slice(ei).find(e => e.type === 'gate'); return g ? g.pair.map(p => p.good + ':' + p.t) : null; },
    };

    async function finish() {
      if (ended) return; ended = true; cancelAnimationFrame(raf);
      const won = !lost;
      if (won) { kills++; slain++; const got = G.rollDrops(bossF); const [sx, sy] = toScr(bossS.position); addLoot(got, sx, sy); bossS.visible = false; fx.burst(bossS.position, '#ffd166', 80); fx.rockBreak(bossS.position, '#d8cbb4'); SFX.fanfare(); SFX.perfect(); }
      else { for (const k in loot) loot[k] = Math.floor(loot[k] / 2); SFX.sad(); }
      renderer.render(scene, cam);
      { let lt = performance.now(); const fxLoop = now => { if (!box.isConnected || renderer.getContext().isContextLost()) return; fx.update(Math.min(0.05, (now - lt) / 1000)); lt = now; renderer.render(scene, cam); requestAnimationFrame(fxLoop); }; requestAnimationFrame(fxLoop); }   // 끝난 뒤에도 폭발 이펙트는 마저 재생
      bossEl.classList.remove('on');
      await new Promise(r => setTimeout(r, 700));
      box.classList.add('done');
      const c = box.querySelector('.hChoice');
      c.innerHTML = `<div class="hCard"><h3>${won ? `🏆 ${esc(bossF.n)} 격파!` : '😵 의용대가 무너졌다…'}</h3>
        <p>쓰러뜨린 적 ${slain}마리 · 남은 의용병 ${N}명${st.w ? `<br><small>${esc(st.w.name)} 실전 기록 +${kills}</small>` : ''}${won ? '' : '<br><small>전리품을 절반만 챙겨 도망쳤다</small>'}</p>
        <div class="lootList">${Object.entries(loot).filter(([, n]) => n > 0).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} <b>${G.fmt(n)}</b></span>`).join('') || '<small>건진 게 없다</small>'}</div>
        <div class="btns"><button class="btn primary" data-c="ok">대장간으로</button></div></div>`;
      c.classList.add('on');
      await new Promise(res => { c.onclick = e => { if (e.target.closest('[data-c]')) { SFX.click(); res(); } }; });
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('resize', resize);
      box.classList.add('end');
      setTimeout(() => { box.remove(); fx.dispose(); renderer.dispose(); renderer.forceContextLoss(); W.mg = false; }, 400);
      for (const k in loot) if (!loot[k]) delete loot[k];
      popScene('battle'); resolve({ won, kills, loot, boss: won, bossName: bossF.n, slain });
    }
  });
}
