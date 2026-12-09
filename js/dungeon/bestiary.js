/* =========================================================
   도감(bestiary) — 귀여운 CC0 몬스터 변종
   - 모델: assets/monsters/c_*.glb (Quaternius CC0: Cute Animated Monsters 2020 · Animated Monster Pack · Easy Enemy Pack)
   - 각 모델은 자기 리그·자기 클립을 쓴다 → 엔진이 부르는 공용 클립 이름(Idle/Running_A/Hit_A/Death_A…)을 모델 클립으로 바꿔 준다
   - 절차 애니메이션(tick): 슬라임 말랑 찌그러짐, 버섯 깡총, 날짐승 떠다니기, 피격 움찔
   - pickVariant(kind, D): 레벨/들판이 고른 일반 종류(minion·rogue·mage·warrior·boss)를
     사냥터·구역 테마에 맞는 변종으로 바꾼다 (레벨 배치표는 건드리지 않음)
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { GRAD, outlineMat } from './assets.js';

const loader = new GLTFLoader();
const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));

/* 공용 클립 묶음 (Cute Animated Monsters 2020 — 같은 이름 10개) */
const CUTE = { idle: 'Idle', run: 'Walk', walk: 'Walk', atk: ['Bite_Front', 'Bite_InPlace'], hit: 'HitRecieve', death: 'Death', awaken: 'Jump', taunt: 'Yes', cheer: 'Dance' };
const CUTE_FLY = { idle: 'Flying', run: 'Flying', walk: 'Flying', atk: ['Bite_Front'], hit: null, death: 'Death', awaken: null, taunt: null, cheer: null };
/* h: 게임 속 키(m, scale 1) · stride: 클립 속도 1일 때 이동 속도(m/s) · hover: 떠 있는 높이 · tintRe: 색을 바꿀 재질 */
const SPEC = {
  slime: { file: 'c_slime', h: 0.8, ry: -Math.PI / 2, stride: 1.6, squash: 1, tintRe: /Body/, clips: { idle: 'Slime_Idle', run: 'Slime_Walk', walk: 'Slime_Walk', atk: ['Slime_Attack'], hit: null, death: 'Slime_Death', awaken: null } },
  mushroom: { file: 'c_mushroom', h: 0.9, stride: 1.8, hop: 1, clips: { idle: 'Idle', run: null, walk: null, atk: [], hit: null, death: null, awaken: null } },
  rat: { file: 'c_rat', h: 0.6, stride: 3.2, clips: { idle: 'Rat_Idle', run: 'Rat_Run', walk: 'Rat_Walk', atk: ['Rat_Attack'], hit: null, death: 'Rat_Death', awaken: 'Rat_Jump' } },
  frog: { file: 'c_frog', h: 0.42, stride: 2.4, squash: 0.5, clips: { idle: 'Frog_Idle', run: 'Frog_Jump', walk: 'Frog_Jump', atk: ['Frog_Attack'], hit: null, death: 'Frog_Death', awaken: 'Frog_Jump' } },
  spider: { file: 'c_spider', h: 0.5, stride: 2.8, clips: { idle: 'Spider_Idle', run: 'Spider_Walk', walk: 'Spider_Walk', atk: ['Spider_Attack'], hit: null, death: 'Spider_Death', awaken: 'Spider_Jump' } },
  snake: { file: 'c_snake', h: 0.95, stride: 2.2, clips: { idle: 'Snake_Idle', run: 'Snake_Walk', walk: 'Snake_Walk', atk: ['Snake_Attack'], hit: null, death: null, awaken: 'Snake_Jump' } },
  bat: { file: 'c_bat', h: 0.75, stride: 3, hover: 0.75, clips: CUTE_FLY },
  bee: { file: 'c_bee', h: 0.8, stride: 3, hover: 0.6, clips: CUTE_FLY },
  ghost: { file: 'c_ghost', h: 1.05, stride: 2, hover: 0.25, clips: CUTE },
  demon: { file: 'c_demon', h: 1.05, stride: 2, clips: CUTE },
  cactus: { file: 'c_cactus', h: 1.25, stride: 1.6, clips: CUTE },
  crab: { file: 'c_crab', h: 0.95, stride: 1.8, clips: CUTE },
  cyclops: { file: 'c_cyclops', h: 1.25, stride: 1.8, clips: CUTE },
  tree: { file: 'c_tree', h: 1.6, stride: 1.6, clips: CUTE },
  yeti: { file: 'c_yeti', h: 1.3, stride: 1.8, clips: CUTE },
  dragon: { file: 'c_dragon', h: 1.7, stride: 3, hover: 0.5, tintRe: /Main/, clips: { idle: 'Dragon_Flying', run: 'Dragon_Flying', walk: 'Dragon_Flying', atk: ['Dragon_Attack', 'Dragon_Attack2'], hit: 'Dragon_Hit', death: 'Dragon_Death', awaken: null } },
};
export const BEAST = { ready: false, src: {} };   // model → { scene, clips{name→clip} }

let _p = null;
export function preloadBestiary() {
  if (_p) return _p;
  _p = (async () => {
    await Promise.all(Object.entries(SPEC).map(async ([k, s]) => {
      const g = await load(`assets/monsters/${s.file}.glb`).catch(e => { console.warn('[bestiary]', s.file, e); return null; });
      if (!g) return;
      // 뿌리 뼈 이동(루트 모션) 제거: 제자리 동작만 (높이 y는 둔다)
      const rootNames = new Set(); g.scene.traverse(o => { if (o.isBone && !o.parent?.isBone) rootNames.add(o.name); });
      const clips = {};
      for (const c of g.animations) {
        for (const t of c.tracks) {
          const [node, prop] = t.name.split('.');
          if (prop !== 'position' || !rootNames.has(node)) continue;
          const v = t.values, x0 = v[0], z0 = v[2];
          for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
        }
        clips[c.name] = c;
      }
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material, t = new THREE.MeshToonMaterial({ color: m.color, map: m.map || null, gradientMap: GRAD });
        if (t.map) t.map.colorSpace = THREE.SRGBColorSpace;
        t.name = m.name; o.material = t; o.castShadow = true; o.frustumCulled = false;
      });
      BEAST.src[k] = { scene: g.scene, clips };
    }));
    BEAST.ready = true;
  })();
  return _p;
}

/* 엔진의 공용 클립 이름 → 모델 클립 */
function clipMapper(model) {
  const S = SPEC[model], C = S.clips, src = BEAST.src[model].clips, poses = {};
  const get = n => (n && src[n]) || null;
  const pose = (name, at) => {   // 클립의 한 프레임을 멈춘 자세로 (죽은 자세)
    if (poses[name] !== undefined) return poses[name];
    const c = get(name); if (!c) return (poses[name] = null);
    const t = at * c.duration * 0.999;
    const tracks = c.tracks.map(tr => new tr.constructor(tr.name, [0], Array.from(tr.createInterpolant().evaluate(t))));
    return (poses[name] = new THREE.AnimationClip(name + '_pose', 0.1, tracks));
  };
  return n => {
    if (src[n]) return src[n];   // 모델 자기 클립 이름이면 그대로
    switch (n) {
      case 'Idle': case '2H_Melee_Idle': case 'Skeletons_Inactive_Floor_Pose': return get(C.idle);
      case 'Running_A': return get(C.run) || get(C.idle);
      case 'Walking_A': return get(C.walk) || get(C.idle);
      case 'Hit_A': case 'Hit_B': return get(C.hit);
      case 'Death_A': case 'Death_B': return get(C.death);
      case 'Death_A_Pose': case 'Death_B_Pose': return pose(C.death, 1);
      case 'Skeletons_Awaken_Standing': case 'Skeletons_Awaken_Floor': return get(C.awaken);
      case 'Taunt': return get(C.taunt) || get(C.awaken);
      case 'Cheer': return get(C.cheer) || get(C.idle);
    }
    if (/Attack|Spellcast|Melee/.test(n)) { const a = C.atk || []; return get(a[/Spin|Slice|Summon|2/.test(n) ? a.length - 1 : 0]); }
    return null;
  };
}

/* 장식: 왕관 · 얼음 조각 (절차 형태, 툰 재질) */
function crown() {
  const g = new THREE.Group(), m = new THREE.MeshToonMaterial({ color: '#ffd24a', gradientMap: GRAD });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.09, 10, 1, true), m); band.material.side = THREE.DoubleSide; g.add(band);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 5), m); c.position.set(Math.cos(a) * 0.16, 0.09, Math.sin(a) * 0.16); g.add(c); }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), new THREE.MeshBasicMaterial({ color: '#ff5a8a' })); gem.position.set(0, 0.02, 0.18); g.add(gem);
  return g;
}
function shards(col) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), m); c.scale.y = 2.2; const a = i * 1.7; c.position.set(Math.cos(a) * 0.12 * (i ? 1 : 0), 0.05 + (i ? 0 : 0.06), Math.sin(a) * 0.12 * (i ? 1 : 0)); c.rotation.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); g.add(c); }
  return g;
}
function leaf() {
  const g = new THREE.Group(), m = new THREE.MeshToonMaterial({ color: '#6ad04a', gradientMap: GRAD, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), m); l.scale.set(1.6, 0.25, 0.8); l.position.set(s * 0.09, 0.06, 0); l.rotation.z = s * 0.5; g.add(l); }
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.08, 5), m); st.position.y = 0.02; g.add(st);
  return g;
}
const ACC = { crown, ice: () => shards('#bff0ff'), lava: () => shards('#ffb050'), leaf };

const OUTL = () => (OUTL._m ||= outlineMat(0.012));
/** 몬스터 인스턴스: 스키닝 복제 + 개별 재질 + 외곽선 + 믹서 + 클립 대응 + 절차 애니 */
export function makeCreature(d, o = {}) {
  const model = d.creature, S = SPEC[model], src = BEAST.src[model];
  const scale = (d.scale || 1) * (o.sizeMul || 1);
  const tint = d.tints ? d.tints[Math.floor(Math.random() * d.tints.length)] : d.tint;
  const root = new THREE.Group(), body = skClone(src.scene); root.add(body);
  if (S.ry) body.rotation.y = S.ry;   // 모델 정면 → +Z
  body.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(body), hh = Math.max(0.05, b.max.y - b.min.y);
  const s0 = S.h * scale / hh; body.scale.setScalar(s0);
  const y0 = -b.min.y * s0; body.position.y = y0;   // 발바닥 = 바닥
  const mats = [];
  body.traverse(x => {
    if (!(x.isSkinnedMesh || x.isMesh)) return;
    x.material = x.material.clone();
    if (tint && (!S.tintRe || S.tintRe.test(x.material.name))) x.material.color.set(tint);
    if (d.opacity) { x.material.transparent = true; x.material.opacity = d.opacity; }
    x.material.emissive = new THREE.Color(0, 0, 0); mats.push(x.material);
    if (x.isSkinnedMesh) { const ol = new THREE.SkinnedMesh(x.geometry, OUTL()); ol.bind(x.skeleton, x.bindMatrix); ol.frustumCulled = false; ol.raycast = () => {}; x.parent.add(ol); }
  });
  let acc = null; const topY = S.h * scale;
  const ak = Array.isArray(d.acc) ? d.acc[Math.floor(Math.random() * d.acc.length)] : d.acc;
  if (ak && ACC[ak]) {
    acc = ACC[ak](); acc.scale.setScalar(scale * S.h / 0.8 * 0.9);
    acc.position.y = topY * 0.92; root.add(acc);
    acc.traverse(x => { if (x.isMesh && x.material.isMeshToonMaterial) { x.material = x.material.clone(); x.material.emissive = new THREE.Color(0, 0, 0); mats.push(x.material); } });
  }
  const mixer = new THREE.AnimationMixer(body);
  const ph = Math.random() * 10; let t = 0, sq = 0;
  /* 절차 애니: 말랑 찌그러짐 · 깡총 · 떠다니기 · 피격 움찔 */
  const tick = (dt, e) => {
    t += dt;
    const moving = e.an.baseName === 'Running_A' || e.an.baseName === 'Walking_A';
    let sy = 1, y = y0;
    if (S.hover) y += S.hover * scale * (e.dead ? Math.max(0, 1 - (e._dt = (e._dt || 0) + dt) * 2) : 1) + Math.sin(t * 3 + ph) * 0.08 * scale;
    if (S.squash) {
      const k = e.state === 'windup' ? -0.16 : moving ? Math.sin(t * 9 + ph) * 0.1 * S.squash : Math.sin(t * 2.5 + ph) * 0.04;
      sq += (k - sq) * Math.min(1, dt * 14); sy = 1 + sq;
    }
    if (S.hop && !e.dead) {
      if (moving) y += Math.abs(Math.sin(t * 8 + ph)) * 0.22 * scale;
      const k = e.state === 'windup' ? -0.2 : moving ? -Math.abs(Math.cos(t * 8 + ph)) * 0.08 : Math.sin(t * 2.4 + ph) * 0.035;
      sq += (k - sq) * Math.min(1, dt * 14); sy = 1 + sq;
      body.rotation.x = e.state === 'recover' && e.t > 0.3 ? 0.45 : 0.22;   // 갓 아래 얼굴이 보이게 살짝 숙임 · 박치기 끄덕   // 박치기 끄덕
    }
    if (e.hitAnim > 0 && !S.clips.hit) { sy *= 0.85; }
    body.scale.set(s0 / Math.sqrt(sy), s0 * sy, s0 / Math.sqrt(sy));
    body.position.y = y;
    if (acc) acc.position.y = y - y0 + topY * 0.92 * sy;
  };
  return { root, body, mats, mixer, ual: false, clipOf: clipMapper(model), stride: { run: S.stride, walk: S.stride * 0.6 }, tick, creature: model };
}

/* ---------- 변종 정의: 사냥터/구역 수치(D의 기본 종류)를 바탕으로 ---------- */
const SLIME = { green: '#6ad04a', pink: '#ff8ac8', blue: '#5ab8ff', ice: '#a8dcff', lava: '#ff8a3a', toxic: '#a8e03a', dark: '#9a6ae0', gold: '#ffd060' };
const SLIME_TINTS = {
  sewer: [SLIME.green, SLIME.toxic, SLIME.pink], forest: [SLIME.green, SLIME.pink, SLIME.gold], mine: [SLIME.blue, SLIME.lava, SLIME.gold], swamp: [SLIME.toxic, SLIME.green, SLIME.dark],
  frost: [SLIME.ice, SLIME.blue], abyss: [SLIME.dark, SLIME.pink], 'field:meadow': [SLIME.green, SLIME.pink, SLIME.gold, SLIME.blue], 'field:mine': [SLIME.blue, SLIME.green, SLIME.ice],
};
/** D(기본 종류 표) → 변종 종류들 (같은 형식) */
export function bestiaryDefs(D, ctx) {
  const B = (base, hm, am, o) => { const b = D[base]; if (!b) return null; return { ...b, weapons: [], tint: null, ...o, hp: b.hp * hm, atk: b.atk * am, base }; };
  const frost = ctx === 'frost', lava = ctx === 'mine' || ctx === 'abyss', swamp = ctx === 'swamp';
  const sl = SLIME_TINTS[ctx] || SLIME_TINTS.forest;
  const out = {
    /* 떼 (minion 자리) */
    b_slime: B('minion', 0.85, 0.85, { name: '말랑 슬라임', creature: 'slime', tints: sl, spd: 2.4, r: 0.42, scale: 0.95, barH: 1.15, pickY: 0.45,
      atkShape: { t: 'cone', r: 1.5, a: 1.8 }, range: 1.2, windup: 0.6, cd: 1.5, lunge: 1.0, clips: ['Slime_Attack'], acc: frost ? 'ice' : lava ? ['lava', null] : [null, null, 'leaf'] }),
    b_slime_s: B('minion', 0.5, 0.6, { name: '꼬마 슬라임', creature: 'slime', tints: sl, spd: 3.0, r: 0.32, scale: 0.7, barH: 1.2, pickY: 0.3,
      atkShape: { t: 'cone', r: 1.2, a: 1.8 }, range: 1.0, windup: 0.5, cd: 1.2, lunge: 0.8, clips: ['Slime_Attack'] }),
    b_mush: B('minion', 1.0, 0.9, { name: swamp ? '독버섯 꼬마' : '버섯 꼬마', creature: 'mushroom', tint: swamp ? '#d8b0ff' : null, spd: 2.1, r: 0.42, scale: 1, barH: 1.3, pickY: 0.5, acc: [null, 'leaf'],
      atkShape: { t: 'circle', r: 1.6 }, range: 1.1, windup: 0.75, cd: 1.7, clips: [] }),
    b_rat: B('minion', 0.6, 0.8, { name: '시궁쥐', creature: 'rat', tint: null, spd: 3.4, r: 0.38, scale: 1, barH: 1.0, pickY: 0.35,
      atkShape: { t: 'line', len: 2.0, w: 0.8 }, range: 1.6, windup: 0.5, cd: 1.3, lunge: 1.4, clips: ['Rat_Attack'] }),
    b_frog: B('minion', 0.9, 0.9, { name: '늪 개구리', creature: 'frog', tint: null, spd: 2.6, r: 0.42, scale: 1, barH: 1.1, pickY: 0.4,
      atkShape: { t: 'line', len: 3.0, w: 0.7 }, range: 2.6, windup: 0.65, cd: 1.8, clips: ['Frog_Attack'] }),
    b_crab_s: B('minion', 0.9, 0.8, { name: '꼬마 집게게', creature: 'crab', tint: '#ffd0b8', spd: 2.3, r: 0.45, scale: 0.7, barH: 1.5, pickY: 0.45,
      atkShape: { t: 'cone', r: 1.5, a: 1.4 }, range: 1.3, windup: 0.65, cd: 1.6, clips: ['Bite_Front'] }),
    /* 날쌘 (rogue 자리) */
    b_bat: B('rogue', 0.75, 0.9, { name: frost ? '서리 박쥐' : '동굴 박쥐', creature: 'bat', tint: frost ? '#bfe0ff' : lava ? '#ffc0a0' : null, spd: 4.2, r: 0.4, scale: 1, barH: 2.0, pickY: 1.1,
      atkShape: { t: 'line', len: 3.0, w: 0.8 }, range: 2.8, windup: 0.5, cd: 1.9, lunge: 2.6, clips: ['Bite_Front'] }),
    b_bee: B('rogue', 0.7, 0.9, { name: '꿀벌 병정', creature: 'bee', tint: null, spd: 4.0, r: 0.4, scale: 1, barH: 1.9, pickY: 1.0,
      atkShape: { t: 'line', len: 3.2, w: 0.7 }, range: 3.0, windup: 0.55, cd: 2.0, lunge: 3.0, clips: ['Bite_Front'] }),
    b_spider: B('rogue', 0.9, 0.95, { name: '털북숭이 거미', creature: 'spider', tint: frost ? '#d8e8ff' : null, spd: 3.8, r: 0.5, scale: 1, barH: 1.1, pickY: 0.4,
      atkShape: { t: 'line', len: 3.0, w: 1.0 }, range: 2.6, windup: 0.55, cd: 2.0, lunge: 2.6, clips: ['Spider_Attack'] }),
    b_snake: B('rogue', 0.85, 1.0, { name: '독니 뱀', creature: 'snake', tint: null, spd: 3.2, r: 0.4, scale: 1, barH: 1.3, pickY: 0.5,
      atkShape: { t: 'line', len: 2.8, w: 0.8 }, range: 2.4, windup: 0.5, cd: 1.8, lunge: 1.8, clips: ['Snake_Attack'] }),
    /* 주술 (mage 자리, 원거리) */
    b_ghost: B('mage', 0.85, 1.0, { name: frost ? '눈송이 유령' : '꼬마 유령', creature: 'ghost', tint: frost ? '#d8f0ff' : swamp ? '#d8ffe8' : null, opacity: 0.88, spd: 2.4, r: 0.42, scale: 1, barH: 1.75, pickY: 0.9, ranged: true,
      atkShape: { t: 'circle', r: 1.8 }, range: 8.5, windup: 1.2, cd: 3.2, clips: ['Bite_InPlace'], aura: ['twinkle', 5, { color: frost ? '#bfe8ff' : '#e0d0ff', radius: 0.5 }] }),
    b_demon: B('mage', 1.0, 1.1, { name: '불씨 꼬마악마', creature: 'demon', tint: null, spd: 2.3, r: 0.45, scale: 1, barH: 1.6, pickY: 0.7, ranged: true,
      atkShape: { t: 'circle', r: 1.9 }, range: 8.5, windup: 1.15, cd: 3.0, clips: ['Bite_InPlace'], aura: ['emberUp', 8, { color: '#ffa050', radius: 0.4 }] }),
    /* 탱커·정예 (warrior 자리) */
    b_crab: B('warrior', 1.2, 0.9, { name: '바위 집게게', creature: 'crab', tint: frost ? '#d0e8ff' : null, spd: 1.9, r: 0.65, scale: 1.35, barH: 1.45, pickY: 0.6, elite: true, kbRes: 0.6,
      atkShape: { t: 'cone', r: 2.2, a: 1.6 }, range: 1.8, windup: 0.9, cd: 2.4, clips: ['Bite_Front', 'Bite_InPlace'] }),
    b_cactus: B('warrior', 1.3, 0.9, { name: '가시 선인장', creature: 'cactus', tint: null, spd: 1.6, r: 0.55, scale: 1.2, barH: 1.45, pickY: 0.7, elite: true, kbRes: 0.7,
      atkShape: { t: 'circle', r: 2.3 }, range: 1.6, windup: 1.0, cd: 2.6, clips: ['Bite_InPlace'] }),
    b_slime_king: B('warrior', 1.6, 1.0, { name: '왕슬라임', creature: 'slime', tints: sl, spd: 1.8, r: 0.8, scale: 2.0, barH: 1.15, pickY: 0.8, elite: true, kbRes: 0.7, acc: 'crown',
      atkShape: { t: 'circle', r: 2.6 }, range: 1.8, windup: 1.0, cd: 2.6, clips: ['Slime_Attack'] }),
    b_cyclops: B('warrior', 1.3, 1.15, { name: lava ? '용암 외눈거인' : '외눈 거인', creature: 'cyclops', tint: lava ? '#ffc8a8' : null, spd: 2.0, r: 0.7, scale: 1.6, barH: 1.45, pickY: 0.9, elite: true, kbRes: 0.6,
      atkShape: { t: 'circle', r: 2.3, off: 1.1 }, range: 2.0, windup: 1.0, cd: 2.6, clips: ['Bite_Front', 'Bite_InPlace'], aura: lava ? ['emberUp', 6, { color: '#ff9040', radius: 0.7 }] : null }),
    b_treant: B('warrior', 1.4, 1.1, { name: swamp ? '늪지 고목' : '고목 정령', creature: 'tree', tint: swamp ? '#b0d0a0' : null, spd: 1.8, r: 0.75, scale: 1.4, barH: 1.5, pickY: 1.0, elite: true, kbRes: 0.7,
      atkShape: { t: 'circle', r: 2.4, off: 1.1 }, range: 2.0, windup: 1.1, cd: 2.8, clips: ['Bite_Front', 'Bite_InPlace'] }),
    b_yeti: B('warrior', 1.3, 1.15, { name: '설인', creature: 'yeti', tint: null, spd: 2.2, r: 0.7, scale: 1.55, barH: 1.45, pickY: 0.9, elite: true, kbRes: 0.6,
      atkShape: { t: 'circle', r: 2.3, off: 1.1 }, range: 2.0, windup: 1.0, cd: 2.5, clips: ['Bite_Front', 'Bite_InPlace'], aura: ['snow', 6, { radius: 0.8 }] }),
    /* 두목 (boss 자리) */
    b_boss_slime: B('boss', 1.0, 1.0, { name: '거대 왕슬라임', creature: 'slime', tints: sl, scale: 3.2, r: 0.42, barH: 1.2, pickY: 1.2, acc: 'crown', spd: 2.3, clips: ['Slime_Attack'] }),
    b_boss_treant: B('boss', 1.0, 1.0, { name: swamp ? '늪의 고목왕' : '고목의 왕', creature: 'tree', tint: swamp ? '#b0d0a0' : '#f0ffe0', scale: 2.0, r: 0.48, barH: 1.5, pickY: 1.4, spd: 2.2, clips: ['Bite_Front', 'Bite_InPlace'] }),
    b_boss_yeti: B('boss', 1.0, 1.0, { name: '설인 대왕', creature: 'yeti', tint: '#e8f4ff', scale: 2.4, r: 0.45, barH: 1.45, pickY: 1.3, spd: 2.4, clips: ['Bite_Front', 'Bite_InPlace'] }),
    b_boss_dragon: B('boss', 1.0, 1.0, { name: lava ? '불꽃 새끼용' : '그림자 새끼용', creature: 'dragon', tint: lava ? '#ff6a3a' : '#9a6ae0', scale: 1.7, r: 0.6, barH: 2.4, pickY: 1.6, spd: 2.6, clips: ['Dragon_Attack', 'Dragon_Attack2'] }),
  };
  for (const k in out) if (!out[k] || !BEAST.src[out[k].creature]) delete out[k];
  Object.defineProperty(out, '_ctx', { value: ctx, enumerable: false });
  return out;
}

/* ---------- 사냥터·구역별 무리 구성 (가중치: 기본 종류도 일부 남긴다) ---------- */
const POOLS = {
  sewer: { minion: [['minion', 3], ['b_slime', 3], ['b_slime_s', 2], ['b_rat', 4]], rogue: [['rogue', 2], ['b_spider', 2], ['b_rat', 1]], mage: [['mage', 1], ['b_ghost', 2]], warrior: [['warrior', 1], ['b_slime_king', 2], ['b_crab', 1]], boss: [['boss', 1], ['b_boss_slime', 1]] },
  forest: { minion: [['minion', 2], ['b_slime', 3], ['b_mush', 3], ['b_slime_s', 2]], rogue: [['rogue', 2], ['b_bee', 2], ['b_spider', 2]], mage: [['mage', 1], ['b_ghost', 1]], warrior: [['warrior', 1], ['b_treant', 2], ['b_cactus', 1]], boss: [['boss', 1], ['b_boss_treant', 1]] },
  mine: { minion: [['minion', 2], ['b_rat', 2], ['b_slime', 2], ['b_slime_s', 1], ['b_crab_s', 1]], rogue: [['rogue', 1], ['b_bat', 3], ['b_spider', 1]], mage: [['mage', 1], ['b_demon', 2]], warrior: [['warrior', 1], ['b_cyclops', 2], ['b_crab', 1]], boss: [['boss', 1], ['b_boss_dragon', 1]] },
  swamp: { minion: [['minion', 1], ['b_frog', 3], ['b_slime', 2], ['b_mush', 1]], rogue: [['rogue', 1], ['b_snake', 3], ['b_bee', 1]], mage: [['mage', 1], ['b_ghost', 2]], warrior: [['warrior', 1], ['b_treant', 2], ['b_slime_king', 1]], boss: [['boss', 1], ['b_boss_treant', 1]] },
  frost: { minion: [['minion', 1], ['b_slime', 3], ['b_slime_s', 2]], rogue: [['rogue', 1], ['b_bat', 2], ['b_spider', 1]], mage: [['mage', 1], ['b_ghost', 2]], warrior: [['warrior', 1], ['b_yeti', 3]], boss: [['boss', 1], ['b_boss_yeti', 2]] },
  abyss: { minion: [['minion', 1], ['b_slime', 2], ['b_rat', 1]], rogue: [['rogue', 1], ['b_bat', 2], ['b_spider', 1]], mage: [['mage', 1], ['b_demon', 1], ['b_ghost', 1]], warrior: [['warrior', 1], ['b_cyclops', 2]], boss: [['boss', 1], ['b_boss_dragon', 1]] },
  'field:meadow': { minion: [['minion', 2], ['b_slime', 3], ['b_slime_s', 2], ['b_mush', 3]], rogue: [['rogue', 2], ['b_bee', 2], ['b_spider', 1]], mage: [['mage', 2], ['b_ghost', 1]], warrior: [['warrior', 1], ['b_cactus', 1], ['b_treant', 1]] },
  'field:mine': { minion: [['minion', 2], ['b_slime', 2], ['b_crab_s', 2], ['b_rat', 1]], rogue: [['rogue', 2], ['b_bat', 2], ['b_spider', 1]], mage: [['mage', 2], ['b_ghost', 1]], warrior: [['warrior', 1], ['b_crab', 2], ['b_cyclops', 1]] },
};
const pickW = list => { let s = 0; for (const [, w] of list) s += w; let x = Math.random() * s; for (const [k, w] of list) { x -= w; if (x <= 0) return k; } return list[0][0]; };
/** 일반 종류 → 테마 변종 (D에 없는 변종은 건너뜀). ctx: 사냥터 id 또는 'field:<구역 id>' */
export function pickVariant(kind, D, ctx = D?._ctx) {
  const list = POOLS[ctx]?.[kind]; if (!list || !D) return kind;
  const ok = list.filter(([k]) => D[k]); if (!ok.length) return kind;
  return pickW(ok);
}
