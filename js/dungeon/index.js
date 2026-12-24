/* =========================================================
   실시간 던전 (디아블로·롤식 액션 RPG)
   - 좌클릭/길게 누르기: 이동(내비메시 경로, 가감속, 부드러운 회전) · 적 클릭: 사거리까지 가서 1타
     (누르고 있거나 다시 누르면 이어서 3단 연계, 0.6초 쉬면 연계 초기화) · 이동 입력은 공격 후딜을 끊는다
   - Shift+클릭: 제자리 공격 · Q/W/E/R: 커서 방향 기술 · Space: 커서 방향 구르기(무적) · 1: 물약 · T: 귀환
   - 모든 타격은 애니메이션 클립의 '맞는 프레임'(손 속도 최고점, 로드 때 측정)에 들어간다
   - 자체 장면 + 자체 루프, 렌더러만 메인(W.renderer)과 공유. 게임 상태는 결과(전리품)로만 game.js와 주고받는다.
   - 고정 60Hz 시뮬레이션: 입력 → AI → 이동 → 능력 → 타격 → 상태이상 → 처치/전리품
   ========================================================= */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as G from '../game.js';
import { GRADES } from '../data.js';
import { W } from '../world.js';
import * as WORLD from '../world.js';
import { buildPerson } from '../models.js';
import { hasChar, buildCharPerson, CH, addRetargetClips } from '../chars.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { SFX, pushScene, popScene } from '../audio.js';
import { QUALITY } from '../post.js';
import { preloadDungeon, makeMonster, makeHero, partMesh, A as ASSETS } from './assets.js';
import { buildLevel, ROOMS } from './level.js';
import { themeFor, prepareTheme, CRYPT_ENV } from './themes.js';
import { buildNav } from './nav.js';
import { createDungeonFx } from './vfx.js';
import { MoodGradeShader, setGrade, DUNGEON_GRADE, createAmbient } from '../mood.js';
import { createHud } from './hud.js';
import { preloadBestiary, makeCreature, bestiaryDefs, pickVariant } from './bestiary.js';
import { buildLoadout, SPELLS } from './loadout.js';
import { equipReady, dressPerson, undress, bossEquipDrops } from './equip_adapter.js';
import { createCombatMotion } from './combatMotion.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const fwdOf = a => v3(Math.sin(a), 0, Math.cos(a));
const angDiff = (a, b) => { let d = (b - a + Math.PI) % (Math.PI * 2); if (d < 0) d += Math.PI * 2; return d - Math.PI; };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DT = 1 / 60;

/* r160 밝기 기준 블룸 (post.js Bloom160과 같은 보정: r18x는 같은 strength에서 약 3배 밝다) */
class Bloom160 extends UnrealBloomPass {
  set strength(v) { this._s = v * Math.min(1, 3 * v) / 3; }
  get strength() { return this._s; }
}

/* ---------- 몬스터 표 (사냥터 수치를 기준으로) ---------- */
function monsterDefs(h) {
  const F0 = h.foes[0], F1 = h.foes.find(f => !f.boss && f !== F0) || F0, FB = h.foes.find(f => f.boss) || h.foes[h.foes.length - 1];
  return {
    minion: { name: '퍼글린 졸개', foe: F0, hp: F0.hp * 1.6, atk: F0.atk, spd: 2.7, r: 0.5, model: 'puglin', weapons: [['Skeleton_Blade', 'handslot.r']],
      atkShape: { t: 'cone', r: 1.7, a: 1.7 }, range: 1.5, windup: 0.7, cd: 1.5, clips: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal'] },
    rogue: { name: '임프 암살자', foe: F0, hp: F0.hp * 1.3, atk: F0.atk * 0.9, spd: 3.9, r: 0.42, model: 'imp', weapons: [['Skeleton_Blade', 'handslot.r'], ['Skeleton_Blade', 'handslot.l']],
      atkShape: { t: 'line', len: 3.6, w: 0.9 }, range: 3.2, windup: 0.55, cd: 2.2, lunge: 3.2, clips: ['1H_Melee_Attack_Stab', 'KK_Melee_Dualwield_Attack_Stab'] },
    warrior: { name: '오크 전사', foe: F1, hp: F1.hp * 1.8, atk: F1.atk * 1.3, spd: 2.15, r: 0.6, model: 'orc', weapons: [['Skeleton_Axe', 'handslot.r'], ['Skeleton_Shield_Large_A', 'handslot.l']], elite: true,
      atkShape: { t: 'circle', r: 2.2, off: 1.1 }, range: 2.0, windup: 1.0, cd: 2.6, clips: ['2H_Melee_Attack_Chop', '1H_Melee_Attack_Jump_Chop'], kbRes: 0.5 },
    mage: { name: '임프 주술사', foe: F1, hp: F1.hp * 1.0, atk: F1.atk * 1.1, spd: 2.3, r: 0.45, model: 'imp', tint: '#c9a8ff', weapons: [['Skeleton_Staff', 'handslot.r']], ranged: true,
      atkShape: { t: 'circle', r: 1.9 }, range: 9, windup: 1.2, cd: 3.2, clips: ['Spellcast_Shoot', 'KK_Ranged_Magic_Shoot'] },
    boss: { name: '오크 군주', foe: FB, hp: FB.hp * 7, atk: FB.atk * 1.25, spd: 2.5, r: 1.0, model: 'orc', scale: 1.45, tint: '#ffc8b8', weapons: [['Skeleton_Axe', 'handslot.r'], ['Skeleton_Shield_Large_A', 'handslot.l']], boss: true,
      atkShape: { t: 'cone', r: 3.4, a: 2.6 }, range: 3.0, windup: 0.85, cd: 1.3, clips: ['2H_Melee_Attack_Slice'], kbRes: 0.9 },
  };
}

/* ---------- 플레이어 동작표 ----------
   kk  : KayKit Character Animations 1.1 (대체 영웅, Rig_Medium) — 무기 계열마다 다른 3단 연계
   ual : Quaternius UAL (리네 GLB — js/chars.js) */
const COMBO = {
  kk: {
    hammer: ['KK_Melee_1H_Attack_Chop', 'KK_Melee_1H_Attack_Slice_Horizontal', 'KK_Melee_1H_Attack_Jump_Chop'],
    dagger: ['KK_Melee_1H_Attack_Stab', 'KK_Melee_1H_Attack_Slice_Diagonal', 'KK_Melee_Dualwield_Attack_Stab'],
    sword: ['KK_Melee_1H_Attack_Slice_Diagonal', 'KK_Melee_1H_Attack_Slice_Horizontal', 'KK_Melee_1H_Attack_Chop'],
    axe: ['KK_Melee_1H_Attack_Chop', 'KK_Melee_1H_Attack_Slice_Horizontal', 'KK_Melee_1H_Attack_Jump_Chop'],
    spear: ['KK_Melee_2H_Attack_Stab', 'KK_Melee_2H_Attack_Slice', 'KK_Melee_2H_Attack_Stab'],
    great: ['KK_Melee_2H_Attack_Slice', 'KK_Melee_2H_Attack_Chop', 'KK_Melee_2H_Attack_Spinning'],
    rapier: ['KK_Melee_1H_Attack_Stab', 'KK_Melee_1H_Attack_Slice_Diagonal', 'KK_Melee_1H_Attack_Stab'],
    crown: ['KK_Melee_Unarmed_Attack_Punch_A', 'KK_Melee_Unarmed_Attack_Punch_A', 'KK_Melee_Unarmed_Attack_Kick'],
  },
  // 리네(VRM): UAL1/UAL2 + KayKit 1.1 클립을 휴머노이드 본 이름으로 리타깃(KKV_) — 무기마다 다른 4단 연계, 4타째 = 마무리
  ual: {
    hammer: ['Hammer_Strike', 'KKV_Melee_1H_Attack_Slice_Horizontal', 'KKV_Melee_1H_Attack_Chop', 'KKV_Melee_1H_Attack_Jump_Chop'],
    dagger: ['KKV_Melee_1H_Attack_Stab', 'KKV_Melee_Dualwield_Attack_Slice', 'KKV_Melee_1H_Attack_Slice_Diagonal', 'KKV_Melee_Dualwield_Attack_Stab'],
    sword: ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'KKV_Melee_1H_Attack_Jump_Chop'],
    axe: ['KKV_Melee_1H_Attack_Chop', 'KKV_Melee_1H_Attack_Slice_Horizontal', 'KKV_Melee_1H_Attack_Slice_Diagonal', 'KKV_Melee_2H_Attack_Chop'],
    spear: ['KKV_Melee_2H_Attack_Stab', 'KKV_Melee_2H_Attack_Slice', 'KKV_Melee_2H_Attack_Stab', 'KKV_Melee_2H_Attack_Spin'],
    great: ['KKV_Melee_2H_Attack_Slice', 'KKV_Melee_2H_Attack_Chop', 'Sword_Regular_C', 'KKV_Melee_2H_Attack_Spinning'],
    rapier: ['KKV_Melee_1H_Attack_Stab', 'Sword_Regular_A', 'KKV_Melee_1H_Attack_Stab', 'Sword_Attack'],
    crown: ['Punch_Jab', 'Punch_Cross', 'Melee_Hook', 'KKV_Melee_Unarmed_Attack_Kick'],
    _: ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'KKV_Melee_1H_Attack_Jump_Chop'],
  },
};
const STEP_MUL = [0.9, 0.95, 1.05, 1.15, 1.6];        // 마지막 타가 가장 세다 (평균으로 나눠 DPS 유지)
const MOVE = {
  kk: { idle: 'KK_Idle_A', idle2h: 'KK_Melee_2H_Idle', run: 'KK_Running_A', dodge: 'KK_Dodge_Forward', hurt: ['KK_Hit_A', 'KK_Hit_B'], death: 'KK_Death_A', cast: 'KK_Ranged_Magic_Shoot', raise: 'KK_Ranged_Magic_Raise',
    block: 'KK_Melee_Block', cry: 'KK_Melee_Block_Attack', spin: 'KK_Melee_2H_Attack_Spin', flurry: 'KK_Melee_Dualwield_Attack_Slice', dash: 'KK_Melee_2H_Attack_Stab', leap: 'KK_Melee_1H_Attack_Jump_Chop', slam: 'KK_Melee_2H_Attack_Chop', chop: 'KK_Melee_1H_Attack_Jump_Chop', swing: 'KK_Melee_1H_Attack_Chop', stab: 'KK_Melee_1H_Attack_Stab', heavy: 'KK_Melee_2H_Attack_Chop', slash: 'KK_Melee_1H_Attack_Slice_Horizontal', recall: 'KK_Interact' },
  ual: { idle: 'idle', idle2h: 'KKV_Melee_2H_Idle', run: 'Jog_Fwd_Loop', walk: 'Walk_Loop', sprint: 'Sprint_Loop', dodge: 'Roll', hurt: ['Hit_Chest', 'Hit_Head'], death: 'Death01', knock: 'Hit_Knockback', getup: 'LayToIdle',
    cast: 'Spell_Simple_Shoot', castIn: 'Spell_Simple_Enter', raise: 'Spell_Simple_Enter', block: 'KKV_Melee_Block', cry: 'Melee_Hook', spin: 'Sword_Regular_Combo', flurry: 'Sword_Regular_Combo', dash: 'Sword_Dash_RM', leap: 'NinjaJump_Start', slam: 'Hammer_Strike', chop: 'Sword_Regular_C', swing: 'Hammer_Strike', stab: 'Punch_Cross', heavy: 'Sword_Attack', slash: 'Sword_Regular_A', recall: 'Spell_Simple_Shoot' },
};

/* ---------- 클립 측정: 맞는 순간(손 속도 최고점) · 달리기 보폭 속도 ----------
   임시 믹서로 클립을 샘플링한다. 손(무기 슬롯)이 가장 빨리 움직이는 순간 = 무기가 닿는 프레임.
   디딘 발(가장 낮은 발)이 뒤로 미끄러지는 속도 = 클립이 가정하는 이동 속도(발 미끄러짐 방지용). */
function measureClips(root, clips, handObj, footRe) {
  const out = {};
  const mixer = new THREE.AnimationMixer(root);
  const feet = []; root.traverse(o => { if (!o.isMesh && footRe.test(o.name)) feet.push(o); });
  const rootInv = new THREE.Matrix4(), p = v3(), prev = v3();
  for (const [name, clip] of Object.entries(clips)) {
    if (!clip) continue;
    const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(1);
    const N = 40, D = clip.duration; let best = 0, bestT = 0.4, have = false, runV = 0, runN = 0;
    const fp = feet.map(() => v3()), fprev = feet.map(() => v3()), spd = [];
    for (let i = 0; i <= N; i++) {
      a.time = D * i / N; mixer.update(0); root.updateMatrixWorld(true);
      rootInv.copy(root.matrixWorld).invert();
      if (handObj) {
        handObj.getWorldPosition(p).applyMatrix4(rootInv);
        if (have) spd[i] = p.distanceTo(prev);
        if (have && i / N > 0.12 && i / N < 0.9) { const s = p.distanceTo(prev); if (s > best) { best = s; bestT = (i - 0.5) / N; } }
        prev.copy(p); have = true;
      }
      feet.forEach((f, k) => { fprev[k].copy(fp[k]); f.getWorldPosition(fp[k]).applyMatrix4(rootInv); });
      if (i > 0 && feet.length >= 2) {
        let lo = 0; for (let k = 1; k < feet.length; k++) if (fp[k].y < fp[lo].y) lo = k;
        const vz = -(fp[lo].z - fprev[lo].z) / (D / N); if (vz > 0) { runV += vz; runN++; }
      }
    }
    a.stop(); mixer.uncacheAction(clip);
    const impact = clamp(bestT, 0.18, 0.8);
    // 긴 연속기 클립(맞는 순간이 0.9초 넘게 뒤): 그 휘두름의 준비가 시작되는 '손이 가장 느린 순간'부터 재생 — 앞쪽 다른 휘두름은 건너뛴다
    let calm = 0;
    if (impact * D > 0.9) { let lo = Infinity; for (let i = 1; i <= N; i++) { const t = D * (i - 0.5) / N; if (t > impact * D - 0.8 && t < impact * D - 0.22 && spd[i] < lo) { lo = spd[i]; calm = t; } } }
    out[name] = { dur: D, impact, stride: runN ? runV / runN : 0, calm };
  }
  mixer.stopAllAction(); mixer.uncacheRoot(root);
  return out;
}

/* ---------- 클립 혼합기 (영웅·몬스터 공용): 기본 루프 + 1회 동작, 가중치 크로스페이드 ---------- */
function makeAnimator(mixer, clipOf) {
  const acts = new Map(), wts = new Map();   // action → {w, target, rate}
  let base = null, baseName = '', shot = null, shotEnd = 0, shotFadeOut = 0.15, onDone = null;
  const act = name => { if (acts.has(name)) return acts.get(name); const c = clipOf(name); const a = c ? mixer.clipAction(c) : null; acts.set(name, a); return a; };
  const fadeTo = (a, target, fade) => { if (!a) return; const s = wts.get(a) || { w: 0 }; s.target = target; s.rate = 1 / Math.max(0.01, fade); wts.set(a, s); };
  return {
    has: name => !!act(name),
    dur: name => clipOf(name)?.duration || 1,
    get baseName() { return baseName; }, get busy() { return !!shot; },
    setBase(name, speed = 1, fade = 0.2) {
      const a = act(name); if (!a) return;
      if (a !== base) {
        if (!wts.get(a)?.w) a.reset();
        a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.enabled = true; a.play();
        if (base) fadeTo(base, 0, fade);
        fadeTo(a, 1, fade); base = a; baseName = name;
      }
      a.timeScale = speed;
    },
    play(name, { speed = 1, fade = 0.12, fadeOut = 0.15, hold = false, done = null } = {}) {
      const a = act(name); if (!a) return null;
      if (shot && shot !== a) fadeTo(shot, 0, fade);
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = speed; a.enabled = true; a.play();
      if (!wts.has(a)) wts.set(a, { w: 0 });
      fadeTo(a, 1, fade);
      shot = a; shotEnd = hold ? Infinity : a.getClip().duration; shotFadeOut = fadeOut; onDone = done;
      return a;
    },
    stopShot(fade = 0.12) { if (shot) { fadeTo(shot, 0, fade); shot = null; } },
    update(dt) {
      if (shot && shot.time >= shotEnd - shotFadeOut * Math.max(0.3, shot.timeScale)) { fadeTo(shot, 0, shotFadeOut); shot = null; const f = onDone; onDone = null; f?.(); }
      let shotW = 0;
      for (const [a, s] of wts) {
        s.w += Math.sign(s.target - s.w) * Math.min(Math.abs(s.target - s.w), s.rate * dt);
        if (a.loop === THREE.LoopOnce) shotW = Math.min(1, shotW + s.w);
      }
      for (const [a, s] of wts) {
        a.setEffectiveWeight(a.loop === THREE.LoopOnce ? s.w : s.w * (1 - shotW));
        if (s.w <= 0 && s.target === 0 && a !== base && a !== shot) { a.stop(); wts.delete(a); }
      }
      mixer.update(dt);
    },
  };
}

/**
 * @param h 사냥터 (HUNTS 항목)
 * @param opt.map  (선택) 같은 전투 엔진 위에 다른 맵을 올린다 — 마을·들판 (js/town/maps.js).
 *   map = { defs, music, env(scene,camera), build(scene,api)→level, update(dt,api), roomInfo(), recallTo, magnet }
 *   level 추가 필드: portals[{pos,label,next,color}], interact[{pos,r,tag,h,use(api)}], noRooms
 *   결과: { next, loot, kills, ... } — next 로 다음 맵(또는 'forge')을 알려 준다
 */
export async function runDungeon(h, opt = {}) {
  const MAP = opt.map || null;
  const EQ = G.equipOf();
  const L = buildLoadout(EQ.w, EQ.a);
  const D = MAP?.defs || monsterDefs(h);
  const MUSIC = MAP?.music || 'battle';
  pushScene(MUSIC);
  let result = null, resolveRun;
  const done = new Promise(r => resolveRun = r);

  /* ---------- HUD + 로딩 ---------- */
  const cds = { q: { left: 0, max: L.skill.cd }, w: { left: 0, max: L.spell?.cd || 0, mana: L.spell?.mana }, e: { left: 0, max: L.guard?.cd || 0, mana: L.guard?.mana }, r: { left: 0, max: L.ult.cd, mana: L.ult.mana }, dodge: { left: 0, max: 1.1 }, pot: { left: 0, max: 1 } };
  const hud = createHud(L, h, { onSkill: k => castSkill(k), onDodge: () => dodge(), onPotion: () => potion(), onExit: () => recall() });
  document.body.classList.add('dg');
  W.mg = true;
  const TH = MAP ? null : themeFor(h);   // 사냥터별 던전 테마 (js/dungeon/themes.js), null = 기본 지하 묘지
  const TE = TH?.env || CRYPT_ENV;
  await Promise.all([preloadDungeon(), preloadBestiary(), equipReady, prepareTheme(TH)]);
  const VCTX = MAP ? 'field:' + MAP.id : h.id;   // 도감 변종 테마 (js/dungeon/bestiary.js)
  Object.assign(D, bestiaryDefs(D, VCTX));

  /* ---------- 장면 ---------- */
  const renderer = W.renderer;
  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;   // 장면 루트는 안 움직인다 — 켜 두면 매 프레임 모든 물체의 행렬을 강제로 다시 곱한다
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 120);
  const env = MAP ? MAP.env(scene, camera) : null;   // 맵: 하늘·안개·해 (마을·들판)
  if (!env) {
    scene.background = new THREE.Color(TE.bg);
    scene.fog = new THREE.Fog(TE.bg, TE.fog[0], TE.fog[1]);
    scene.add(new THREE.HemisphereLight(TE.hemi[0], TE.hemi[1], TE.hemi[2]));
  }
  const moon = env?.sun || new THREE.DirectionalLight(TE.moon[0], TE.moon[1]);
  if (!env) {
    moon.castShadow = true; moon.shadow.mapSize.setScalar(QUALITY.tier >= 2 ? 2048 : 1024);
    Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
    scene.add(moon, moon.target);
  }
  const sunOff = env?.sunOff || v3(-6, 18, 8);
  const pLight = new THREE.PointLight(env ? '#ffb878' : TE.pLight[0], env ? (env.pLight ?? 0) : TE.pLight[1], 10, 1.6); scene.add(pLight);
  const torchLights = Array.from({ length: env ? (env.torchLights ?? 0) : QUALITY.tier >= 1 ? 4 : 2 }, () => { const l = new THREE.PointLight(env ? '#ff9a48' : TE.torch, 0, 8, 1.8); scene.add(l); return l; });

  const MAPAPI = {};   // 맵 훅에 넘기는 엔진 손잡이 (아래에서 채움)
  const level = MAP ? await MAP.build(scene, MAPAPI) : buildLevel(scene, TH);
  const RM = level.ROOMS || ROOMS;
  const nav = await buildNav(level);
  const fx = createDungeonFx(scene); scene.userData.cam = camera;
  for (const t of level.torches) level.flame ? level.flame(fx, t) : fx.torch(t);

  // 후처리: 상점과 같은 공식 패스(블룸·색보정·비네트)
  const T0 = { pr: Math.min(devicePixelRatio, QUALITY.tier >= 2 ? 1.75 : QUALITY.tier === 1 ? 1.25 : 1) };
  const rt = new THREE.WebGLRenderTarget(innerWidth * T0.pr, innerHeight * T0.pr, { samples: QUALITY.tier >= 1 ? 4 : 0, type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(T0.pr);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new Bloom160(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.55, 0.82); bloom.enabled = QUALITY.tier >= 1; composer.addPass(bloom);
  // 무드 색보정(js/mood.js): 마을·들판은 시간대×계절×날씨로, 던전은 청록 그림자+횃불빛
  const PG = env?.post || { bloom: TE.bloom };
  // 눈부심 지적(2026-12-17): 세기 상한 0.3(r160 기준) · 임계값 0.88 이상 → 진짜 하이라이트(코어·불씨)만 번진다.
  // bloomN = r160 기준 세기(공칭값). Bloom160 의 getter 는 환산값을 돌려주므로 거기에 += 하면 매 프레임 두 번 환산돼 0으로 꺼져 버렸다.
  const BLOOM_MAX = 0.3;
  let bloomN = Math.min(BLOOM_MAX, PG.bloom?.[0] ?? BLOOM_MAX);
  if (PG.bloom) { bloom.radius = Math.min(0.5, PG.bloom[1]); bloom.threshold = Math.max(0.88, PG.bloom[2]); }
  bloom.strength = bloomN;
  const grade = new ShaderPass(MoodGradeShader); composer.addPass(grade);
  const moodNow = () => env?.mood ? env.mood() : (TE.grade || DUNGEON_GRADE);
  setGrade(grade, moodNow());
  const dusts = env ? [] : TE.ambient.map(a => createAmbient(a.kind, { box: 26, tier: QUALITY.tier, over: a.over })).filter(Boolean);   // 공기 입자 (테마별: 물방울·불씨·눈·반딧불)
  for (const d of dusts) scene.add(d);
  composer.addPass(new OutputPass());
  const resize = () => {
    grade.uniforms.uAspect.value = innerWidth / innerHeight;
    camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 52 : 38; camera.updateProjectionMatrix();
    renderer.setPixelRatio(T0.pr); renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(T0.pr); composer.setSize(innerWidth, innerHeight);
  };
  resize(); addEventListener('resize', resize);

  /* ---------- 플레이어 모델: 리네 GLB(UAL, js/chars.js) > KayKit 영웅 > 절차 모델 ---------- */
  let rigKind, person, anim, hero = null;
  if (CH.src && !CH.clips.KKV_Melee_2H_Attack_Chop) {   // 한 번만: 추가 동작을 UAL2 소스 스켈레톤으로 변환(이후 VRM 휴머노이드로)
    try {
      if (ASSETS.ual1) addRetargetClips(ASSETS.ual1.scene, ASSETS.ual1.animations, 'ual1');
      if (ASSETS.ual2x) addRetargetClips(null, ASSETS.ual2x.animations, 'ual2');
      if (ASSETS.kkScene) addRetargetClips(ASSETS.kkScene, Object.values(ASSETS.clips).filter(c => /^KK_(Melee|Dodge|Ranged_Magic|Hit|Death)/.test(c.name)), 'kk');
    } catch (e) { console.warn('[dungeon] retarget', e); }
  }
  if (hasChar('rine')) {
    rigKind = 'ual'; person = buildCharPerson('rine', { height: 1.62 }); person.kind = 'ual';
    const R = person.rig;
    anim = {
      has: n => R.has(n), dur: n => (CH.clips[n] || CH.clips[{ idle: 'Idle_Loop' }[n]])?.duration || 1, get busy() { return !!R.oneShot; },
      setBase: (n, speed = 1, fade = 0.2) => { R.setBase(n, fade); if (R.base) R.base.timeScale = speed; },
      play: (n, { speed = 1, fade = 0.1, done = null, from = 0 } = {}) => R.play(n, { speed, fade, onDone: done, from }),
      stopShot: (f) => R.stopOneShot?.(f ?? 0.2), update: dt => R.update(dt), rootFwd: (n, t) => R.rootFwd?.(n, t) ?? null,
    };
  } else if ((hero = makeHero(1.62))) {
    rigKind = 'kk';
    person = { root: hero.root, P: { arms: [{ hand: hero.hand }, { hand: hero.handL }] }, kind: 'kk', handScale: 1 / hero.scale, body: hero.body };
    anim = makeAnimator(hero.mixer, n => ASSETS.clips[n]);
  } else {
    rigKind = 'proc';
    person = buildPerson({ female: true, height: 1.62, skin: '#ffe2cc', hair: '#e8553a', hairStyle: 'ponytail', hairTie: '#ffd166', eye: '#d98a2a', top: '#f6f0e6', sleeve: '#ffe2cc', bottom: '#3d4b6e', legs: '#3d4b6e', boots: '#6a4028', apron: '#8a5232', gloves: '#a86e3e', goggles: true });
    person.kind = 'proc';
    person.anim = { mode: 'idle', t: 0, speed: 0, target: null, resolve: null, swing: -1, swingRes: null, cheer: 0, blinkAt: 2, look: 0, carry: null, work: false };
    anim = { has: () => false, dur: () => 0.5, busy: false, setBase() {}, play: () => { person.anim.swing = 0; }, stopShot() {}, update: dt => WORLD.animatePerson?.(person, dt) };
  }
  scene.add(person.root);
  person.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const hand = person.P?.arms?.[0]?.hand;
  const MV = MOVE[rigKind === 'ual' ? 'ual' : 'kk'];
  const comboClips = (rigKind === 'ual' ? (COMBO.ual[L.wk] || COMBO.ual._) : (COMBO.kk[L.wk] || COMBO.kk.sword)).map(c => anim.has(c) ? c : (rigKind === 'ual' ? 'Sword_Regular_A' : 'KK_Melee_1H_Attack_Chop'));
  { const spin = rigKind === 'ual' ? MV.spin : 'KK_Melee_2H_Attack_Spin'; if (spin && anim.has(spin) && !comboClips.includes(spin)) comboClips.splice(comboClips.length - 1, 0, spin); }   // 마무리 직전 회전베기 (5단 연계)
  const stepMul = (() => { const m = comboClips.map((_, i) => i === comboClips.length - 1 ? STEP_MUL[4] : STEP_MUL[Math.min(i, 3)]); const n = m.reduce((a, b) => a + b, 0) / m.length; return m.map(x => x / n); })();
  const twoHand = ['great', 'spear'].includes(L.wk);
  const IDLE = twoHand && anim.has(MV.idle2h) ? MV.idle2h : MV.idle;

  // 장비 외형: 공용 js/equip (있으면) 또는 상점과 같은 절차 무기 — 장착한 그 아이템이 손에 보인다
  const S = G.S;
  let dressed = dressPerson(person, EQ.w);
  let wTip = dressed.tip;
  function refreshEquip() { undress(person, dressed); dressed = dressPerson(person, G.equipOf().w); wTip = dressed.tip; }
  const offEquip = G.on?.('equipChanged', () => { if (!result) refreshEquip(); });

  // 클립 측정 (맞는 프레임·보폭)
  const CLIPM = (() => {
    if (rigKind === 'proc') return {};
    const names = [...new Set([...comboClips, MV.run, MV.walk, MV.leap, MV.slam, MV.spin, MV.flurry, MV.dash, MV.cast, MV.raise, MV.chop, MV.swing, MV.stab, MV.heavy, MV.slash])];
    const src = n => rigKind === 'ual' ? CH.clips[n] : ASSETS.clips[n];
    if (rigKind === 'kk') return measureClips(hero.body, Object.fromEntries(names.map(n => [n, src(n)])), hand, /^foot[._]?[lr]$/i);
    // 리네(UAL): chars.js는 원본 UAL 뼈대에서 돌린 클립을 모델로 옮겨 담으므로, 원본 뼈대 복제본에서 잰다
    const sk = skClone(CH.src); sk.updateMatrixWorld(true);
    let h = null, head = null; sk.traverse(o => { if (!o.isMesh) { if (!h && /^hand[._]?r$/i.test(o.name)) h = o; if (!head && /^head$/i.test(o.name)) head = o; } });
    const m = measureClips(sk, Object.fromEntries(names.map(n => [n, src(n)])), h, /^foot[._]?[lr]$/i);
    const hy = head ? head.getWorldPosition(v3()).y : 1.5, k = 1.62 * 0.9 / Math.max(0.1, hy);
    for (const v of Object.values(m)) v.stride *= k;
    return m;
  })();
  const impactOf = n => CLIPM[n]?.impact ?? 0.4;
  const walkStride = (MV.walk && CLIPM[MV.walk]?.stride > 0.3 ? CLIPM[MV.walk].stride : 0) || 1.5;
  const _tp = v3(), _hp = v3();
  function residue(pos, col, r) {   // 잔상: 바닥 그을림 고리 + 잠깐 남는 불씨
    const p = pos.clone().setY(0.06);
    fx.spawnFx('ringFlat', p, 1, { exact: true, size: r * 1.15, color: col });
    const h = fx.loop('emberUp', p.clone().setY(0.2), 10, { color: col, radius: r * 0.45 }); setTimeout(() => h?.stop(), 1400);
  }
  const runStride = (CLIPM[MV.run]?.stride > 0.5 ? CLIPM[MV.run].stride * (rigKind === 'kk' ? hero.scale : 1) : 0) || 4;

  const gradeCol = L.w ? GRADES[L.w.g].color : '#ffffff';
  const gemCol = L.spell?.color || null;
  const trailCol = dressed.fx?.trail || gemCol || gradeCol;   // 휘두름 궤적: js/equip itemFxColors(금속·보석) > 보석 색 > 등급 색
  const aura = L.grade >= 2 && wTip ? fx.loop('twinkle', v3(), 2 + L.grade * 3, { color: gradeCol, radius: 0.25 }) : null;
  const gemAura = gemCol && wTip ? fx.loop(L.spell.elem === 'fire' ? 'emberUp' : L.spell.elem === 'frost' ? 'snow' : 'magic', v3(), L.grade >= 3 ? 10 : 5, { color: gemCol, radius: 0.15, size: 0.5 }) : null;
  const legAura = L.grade >= 4 ? fx.loop('auraFlame', v3(), 8 + L.grade * 3, { color: gradeCol, radius: 0.45 }) : null;

  const P = {
    pos: level.start.clone(), vel: v3(), face: Math.PI, r: 0.38, hp: L.hp, max: L.hp, mp: L.mana, pots: 3,
    path: [], target: null, act: null, iframe: 0, dodgeT: 0, dodgeDir: null, buffs: {}, ward: 0, dead: false, hitT: 0,
    combo: 0, comboIdle: 9, atkQueued: false, recall: 0, portalCD: 2, lean: 0,
  };
  person.root.position.copy(P.pos);
  anim.setBase(IDLE, 1, 0.01);
  const cmo = rigKind === 'ual' ? createCombatMotion(person, { getAct: () => P.act, comboLen: () => comboClips.length, twoHand }) : null;   // 상체 비틀기·예비동작·스프링본 반응 (js/dungeon/combatMotion.js)

  /* ---------- 적 ---------- */
  const enemies = [];
  let monStride = null; const monStrides = {};
  /* UAL2 리그 몬스터(임프·퍼글린·오크): KayKit 해골 클립 이름 → 리네와 같은 리타깃 클립 */
  const MON_MAP = { Idle: 'Idle_Loop', '2H_Melee_Idle': 'KKV_Melee_2H_Idle', Walking_A: 'Walk_Loop', Running_A: 'Jog_Fwd_Loop', Hit_A: 'Hit_Chest', Hit_B: 'Hit_Head',
    Death_A: 'Death01', Death_B: 'KKV_Death_B', Taunt: 'KKV_Melee_Block_Attack', Cheer: 'Yes', Skeletons_Awaken_Standing: 'Spell_Simple_Enter', Skeletons_Awaken_Floor: 'LayToIdle', Spellcast_Shoot: 'KKV_Ranged_Magic_Shoot' };
  const POSE = { Death_A_Pose: ['Death01', 1], Death_B_Pose: ['KKV_Death_B', 1], Skeletons_Inactive_Floor_Pose: ['LayToIdle', 0] };
  const poseCache = {};
  function monClip(n) {
    if (POSE[n]) {
      if (poseCache[n]) return poseCache[n];
      const [src, at] = POSE[n], c = CH.clips[src]; if (!c) return null;
      const t = at * c.duration * 0.999;
      const tracks = c.tracks.map(tr => { const it = tr.createInterpolant(); const v = Array.from(it.evaluate(t)); return new tr.constructor(tr.name, [0], v); });
      return (poseCache[n] = new THREE.AnimationClip(n, 0.1, tracks));
    }
    let k = MON_MAP[n] || n;
    const m = /^(1H|2H|Dualwield|Unarmed)_Melee_Attack_(.+)$/.exec(k); if (m) k = `KKV_Melee_${m[1]}_Attack_${m[2]}`;
    k = k.replace(/^KK_/, 'KKV_');
    return CH.clips[k] || CH.clips[MON_MAP[n]] || null;
  }
  function spawnEnemy(kind, pos, room, o = {}) {
    let d = D[kind];
    if (!d.make && !o.noVariant) {   // 일반 종류 → 사냥터/구역 테마 변종 (e.kind 는 일반 종류 그대로: 재생성·보상 규칙 유지)
      const vk = pickVariant(kind, D, VCTX);
      if (vk !== kind && D[vk]) { if (o.name) o = { ...o, name: o.name.replace(d.name, D[vk].name) }; d = D[vk]; }
    }
    const m = d.make ? d.make(o) : d.creature ? makeCreature(d, o) : makeMonster(d.model, { scale: d.scale || 1, tint: d.tint, weapons: d.weapons });
    m.root.position.copy(pos); m.root.rotation.y = d.make ? (o.ry ?? rnd(0, 6.28)) : rnd(-0.6, 0.6) + Math.PI;
    scene.add(m.root);
    if (d.make) {   // 부술 수 있는 자원 덩이(광맥·결정·약초·통나무): AI·동작 없음, 일반 공격·기술로 부순다
      const e = { kind, name: d.name, def: d, foe: d.foe, pos: pos.clone(), vel: v3(), r: d.r, face: m.root.rotation.y, hp: o.hp || d.hp, max: o.hp || d.hp, atk: 0, spd: 0, room: room ?? 0, state: 'static',
        t: 0, cd: 0, m, an: { has: () => false, dur: () => 1, busy: false, setBase() {}, play() {}, stopShot() {}, update() {} }, flash: 0, st: { burn: null, freeze: 0, slow: 0, stun: 0, vuln: 0, bleed: null },
        elite: false, boss: false, path: [], pathT: 0, headPos: v3(), dead: false, phase: 1, scale: 1, home: pos.clone(), breakable: true, drop: o.drop, id: o.id, shake: 0 };
      e.play = () => {}; enemies.push(e); return e;
    }
    const mk = d.creature ? 'c:' + d.creature : d.model;
    if (m.stride) monStrides[mk] ||= m.stride;
    else if (!monStrides[mk]) {
      const get = m.ual ? monClip : n => ASSETS.clips[n];
      const r = measureClips(m.body, { Running_A: get('Running_A'), Walking_A: get('Walking_A') }, null, m.ual ? /^foot_[lr]$/ : /^foot\.[lr]$/);
      const sc = m.body.scale.x;
      monStrides[mk] = { run: (r.Running_A?.stride || 6 / sc) * sc, walk: (r.Walking_A?.stride || 2.5 / sc) * sc };
    }
    monStride = monStrides[mk];
    const e = {
      kind, name: d.name, def: d, foe: d.foe, pos: pos.clone(), vel: v3(), r: d.r * (d.scale || 1) * 0.9, face: m.root.rotation.y,
      hp: d.hp, max: d.hp, atk: d.atk, spd: d.spd * rnd(0.92, 1.08), room, state: o.state || 'dormant', t: o.state === 'wake' ? 0.9 : 0, cd: rnd(0.3, 1.2),
      m, an: makeAnimator(m.mixer, m.clipOf || (m.ual ? monClip : n => ASSETS.clips[n])), stride: monStride, flash: 0, st: { burn: null, freeze: 0, slow: 0, stun: 0, vuln: 0, bleed: null }, elite: !!d.elite, boss: !!d.boss,
      path: [], pathT: 0, headPos: v3(), dead: false, phase: 1, pattern: 0, tele: null, scale: d.scale || 1, home: pos.clone(), wander: null, wanderT: rnd(0, 3), idleT: 0,
      drop: o.drop, id: o.id, lv: o.lv,
    };
    if (o.hpMul) { e.hp = e.max = e.hp * o.hpMul; } if (o.atkMul) e.atk *= o.atkMul;
    if (o.name) e.name = o.name; if (o.elite) e.elite = true;
    e.play = (clip, o2 = {}) => e.an.play(clip, o2);
    if (e.state === 'dormant') e.an.setBase('Skeletons_Inactive_Floor_Pose', 1, 0.01);
    else if (e.state === 'patrol') e.an.setBase('Idle', 1, 0.01);
    else { e.an.setBase('2H_Melee_Idle', 1, 0.01); e.play('Skeletons_Awaken_Standing', { speed: 1.2 }); }
    if (d.aura && !d.boss) e.aura = fx.loop(d.aura[0], pos.clone(), d.aura[1], d.aura[2]);
    enemies.push(e);
    return e;
  }
  // 절반쯤은 방 안을 순찰(가까이 오면 달려든다), 나머지는 바닥에 누워 있다가 매복
  level.spawns.forEach((s, i) => spawnEnemy(s.kind, s.pos, s.room, { state: s.state || (s.kind === 'boss' || s.room === 0 ? 'dormant' : (i % 2 ? 'patrol' : 'dormant')), ...s.o }));
  const totalFoes = enemies.length;
  let kills = 0, bossKilled = false;
  const bossE = enemies.find(e => e.boss);
  const roomCleared = new Set();
  const gotItems = [];   // 장비 드롭(의상·망치 등, js/equip 드롭표)

  /* ---------- 출구 포탈 ---------- */
  const portals = [];
  function addPortal(pos, label, o = {}) {
    const p = { pos: pos.clone(), label, next: o.next, act: o.act, loops: [fx.loop('magic', pos.clone().setY(0.2), 14, { color: '#7ad8ff', radius: 0.7 }), fx.loop('twinkle', pos.clone().setY(1.0), 8, { color: '#bff0ff', radius: 0.6 })], t: 0 };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: '#8ae6ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(pos).setY(1.05); scene.add(ring); p.ring = ring;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 32), new THREE.MeshBasicMaterial({ color: '#3a8aff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.copy(ring.position); scene.add(disc); p.disc = disc;
    portals.push(p); return p;
  }
  if (!MAP) addPortal(level.start.clone().add(v3(-2.2, 0, 1.2)), '대장간으로');
  for (const pt of level.portals || []) addPortal(pt.pos, pt.label, pt);

  /* ---------- 전리품: 튀어나와 떨어지고, 가까이 가면 줍는다 ---------- */
  const loot = {}, loots = [];
  const LOOT_COL = k => k === 'gold' ? '#ffd166' : ['ruby', 'sapphire', 'emerald', 'amethyst', 'dragon'].includes(k) ? '#d08bff' : ['star', 'abyss', 'shard', 'scale', 'core'].includes(k) ? '#7fb0ff' : '#f0e6d6';
  function dropLoot(e, mult = 1) {
    const got = e.drop ? e.drop(e) : G.rollDrops(e.foe);
    const luck = 1 + L.luck;
    for (const [k, n0] of Object.entries(got)) {
      const n = Math.max(1, Math.round(n0 * mult * (k === 'gold' ? luck : 1)));
      const ang = rnd(0, Math.PI * 2), dd = rnd(0.7, 1.6);
      let to = e.pos.clone().add(v3(Math.cos(ang) * dd, 0, Math.sin(ang) * dd)); if (!level.walkable(to.x, to.z, 0.2)) to = e.pos.clone();
      const col = LOOT_COL(k);
      const mesh = k === 'gold' ? partMesh('coin_stack_medium', 0.45) : partMesh('box_small', 0.32);
      mesh.position.copy(e.pos); scene.add(mesh);
      loots.push({ k, n, pos: to, from: e.pos.clone(), fly: 0, mesh, beam: null, col, rare: col !== '#f0e6d6' && k !== 'gold', label: null, labelPos: to.clone().setY(0.9), t: 0, magnet: false });
    }
  }
  function landLoot(l) {
    l.beam = fx.lootBeam(l.pos, l.col);
    l.label = hud.lootLabel(`${G.lootIcon(l.k)} ${G.lootName(l.k)}${l.n > 1 ? ' ×' + G.fmt(l.n) : ''}`, l.rare ? 'rare' : l.k === 'gold' ? 'gold' : '');
    fx.spawnFx('dustPuff', l.pos.clone().setY(0.05), 2, { exact: true, color: '#8a7a6a', size: 0.8 });
    if (l.rare) { fx.spawnFx('twinkle', l.pos.clone().setY(0.6), 10, { color: l.col, radius: 0.5 }); SFX.reveal(2); } else SFX.pop();
  }
  function pickLoot(l) {
    loot[l.k] = (loot[l.k] || 0) + l.n;
    scene.remove(l.mesh); l.beam?.stop(); l.label?.remove(); l.label = null; l.picked = true;
    if (l.k === 'gold') { SFX.coin(Math.min(12, 3 + Math.log10(l.n + 1) * 3)); fx.coins(l.pos.clone().setY(0.6), 8); }
    else { SFX.pop(); fx.spawnFx('twinkle', l.pos.clone().setY(0.6), 6, { color: l.col, radius: 0.3 }); }
    hud.feed(`${G.lootIcon(l.k)} <b>${G.lootName(l.k)}</b> +${G.fmt(l.n)}`);
  }

  /* ---------- 입력 ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(v3(0, 1, 0), 0);
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, world: v3(), hover: null, onEnemy: null, shift: false };
  const touch = matchMedia('(pointer: coarse)').matches;
  function screenToWorld(x, y) {
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const p = v3(); ray.ray.intersectPlane(ground, p); return p;
  }
  function pickEnemy(x, y) {
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    let best = null, bd = 1e9;
    for (const e of enemies) {
      if (e.dead || e.state === 'dormant') continue;
      const c = e.pos.clone().setY((e.def.pickY ?? 0.9) * e.scale), d = ray.ray.distanceSqToPoint(c), rr = (e.r + (touch ? 0.55 : 0.3)) ** 2 * 1.6;
      if (d < rr && d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function pickInteract(x, y) {
    if (!level.interact) return null;
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    let best = null, bd = 1e9;
    for (const it of level.interact) { if (it.off) continue; const d = ray.ray.distanceSqToPoint(it.pos.clone().setY((it.h || 1.6) * 0.6)); const rr = (it.pick || 0.9) ** 2 * (touch ? 2 : 1); if (d < rr && d < bd) { bd = d; best = it; } }
    return best;
  }
  const view = hud.view;
  view.addEventListener('pointerdown', e => {
    if (result || hud.modal) return;
    e.preventDefault(); view.setPointerCapture?.(e.pointerId);
    mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; mouse.world = screenToWorld(e.clientX, e.clientY); mouse.shift = e.shiftKey;
    if (e.shiftKey) { mouse.onEnemy = null; P.target = null; P.path = []; P.atkQueued = 'here'; return; }   // 제자리 공격
    const en = pickEnemy(e.clientX, e.clientY);
    P.use = null;
    if (en) { mouse.onEnemy = en; P.target = en; P.atkQueued = true; markTarget(en); }
    else {
      mouse.onEnemy = null; P.target = null; P.atkQueued = false; cancelRecovery();
      const it = pickInteract(e.clientX, e.clientY);
      if (it) { P.use = it; mouse.down = false; moveTo(it.pos); clickMark(it.pos.clone(), true); return; }
      moveTo(mouse.world); clickMark(mouse.world, true);
    }
  });
  view.addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.world = screenToWorld(e.clientX, e.clientY);
    const en = touch ? null : pickEnemy(e.clientX, e.clientY);
    const it = !en && !touch && level.interact ? pickInteract(e.clientX, e.clientY) : null;
    if (en !== mouse.hover || it !== mouse.hoverIt) { mouse.hover = en; mouse.hoverIt = it; view.style.cursor = en ? 'var(--cur-atk)' : it ? 'var(--cur-talk)' : 'var(--cur-def)'; }
  });
  const up = () => { mouse.down = false; mouse.onEnemy = null; if (P.atkQueued === 'here') P.atkQueued = false; };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('contextmenu', e => e.preventDefault());
  // 개발용 단축키: 숫자 2~7 = 마법 6종 바로 시전 (?nodev·출시판에서는 꺼짐, 안내 문구에도 안 나옴)
  const TEST_SPELLS = /[?&]nodev\b/.test(location.search) ? {} : { Digit2: 'starfall', Digit3: 'ruby', Digit4: 'sapphire', Digit5: 'emerald', Digit6: 'amethyst', Digit7: 'dragon' };
  function testSpell(id) {
    const base = SPELLS[id]; if (!base) return;
    if (L.spell?.name !== base.name) { L.spell = { ...base, gem: id, pow: L.spell?.pow || L.atk }; cds.w.left = 0; cds.w.max = base.cd; cds.w.mana = base.mana; hud.feed(`${base.icon} <b>${base.name}</b> 준비`); const ic = document.querySelector('#dg [data-sk="w"] em'); if (ic) ic.textContent = base.icon; }
    castSkill('w');
  }
  const onKey = e => {
    if (result || hud.modal) return;
    const k = e.code;
    if (k === 'KeyQ') castSkill('q'); else if (k === 'KeyW') castSkill('w'); else if (k === 'KeyE') castSkill('e'); else if (k === 'KeyR') castSkill('r');
    else if (TEST_SPELLS[k]) testSpell(TEST_SPELLS[k]);
    else if (k === 'Space') dodge(); else if (k === 'Digit1') potion(); else if (k === 'KeyT') recall(); else if (k === 'Escape') askLeave(); else return;
    e.preventDefault();
  };
  addEventListener('keydown', onKey);

  let lastMark = 0;
  function clickMark(p, force) { const t = performance.now(); if (!force && t - lastMark < 220) return; lastMark = t; fx.spawnFx('ringFlat', p.clone().setY(0.05), 1, { exact: true, size: 0.7, color: '#ffe0a0' }); }
  function markTarget(en) { fx.spawnFx('ring', en.pos.clone().setY(0.1), 1, { exact: true, size: 1.2 * en.scale, color: '#ff6a4a' }); }
  function moveTo(p) {
    const to = nav.clamp(p);
    P.path = nav.path(P.pos, to);
    if (!P.path.length && level.walkable(to.x, to.z)) P.path = [to];
  }
  /** 기본 공격 후딜(맞은 뒤)은 이동 입력으로 끊을 수 있다 (애니메이션 캔슬) */
  function cancelRecovery() { const a = P.act; if (a && a.kind === 'basic' && a.hitsDone >= 1) { P.act = null; anim.stopShot(0.1); } }

  function aimPoint(range) {
    let p;
    if (!touch) p = mouse.world.clone();
    else { const t = (P.target && !P.target.dead) ? P.target : nearestEnemy(P.pos, range + 2); p = t ? t.pos.clone() : P.pos.clone().addScaledVector(fwdOf(P.face), 4); }
    const d = p.clone().sub(P.pos); d.y = 0; if (d.length() > range) p = P.pos.clone().addScaledVector(d.normalize(), range);
    return p;
  }
  function nearestEnemy(pos, r, except = null) {
    let b = null, bd = r;
    for (const e of enemies) { if (e.dead || e.state === 'dormant' || e.state === 'patrol' && dist2(pos, e.pos) > r || e === except || (except && except.has?.(e))) continue; const d = dist2(pos, e.pos); if (d < bd) { bd = d; b = e; } }
    return b;
  }

  /* ---------- 공간 해시 (2D 타격 판정) ---------- */
  const HS = 3, hash = new Map();
  function rebuildHash() { hash.clear(); for (const e of enemies) { if (e.dead || e.state === 'dormant') continue; const k = Math.floor(e.pos.x / HS) + ',' + Math.floor(e.pos.z / HS); (hash.get(k) || hash.set(k, []).get(k)).push(e); } }
  function query(cx, cz, r) {
    const out = [], x0 = Math.floor((cx - r) / HS), x1 = Math.floor((cx + r) / HS), z0 = Math.floor((cz - r) / HS), z1 = Math.floor((cz + r) / HS);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const l = hash.get(x + ',' + z); if (l) out.push(...l); }
    return out;
  }
  function inShape(shape, origin, dir, list) {
    const f = fwdOf(dir), out = [];
    const c = shape.t === 'circle' && shape.off ? origin.clone().addScaledVector(f, shape.off) : origin;
    const reach = shape.t === 'line' ? shape.len : shape.r || 3;
    for (const e of list || query(c.x, c.z, reach + 2)) {
      if (e.dead) continue;
      const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz);
      if (shape.t === 'circle') { if (d <= shape.r + e.r) out.push(e); }
      else if (shape.t === 'cone') { if (d <= shape.r + e.r && (d < e.r + 0.4 || Math.abs(angDiff(dir, Math.atan2(dx, dz))) <= shape.a / 2 + Math.atan2(e.r, Math.max(d, 0.01)))) out.push(e); }
      else if (shape.t === 'line') { const along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x); if (along >= -e.r && along <= shape.len + e.r && side <= shape.w / 2 + e.r) out.push(e); }
    }
    return out;
  }
  function playerInShape(shape, origin, dir) {
    const f = fwdOf(dir), c = shape.t === 'circle' && shape.off ? origin.clone().addScaledVector(f, shape.off) : origin;
    const dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz);
    if (shape.t === 'circle') return d <= shape.r + P.r * 0.5;
    if (shape.t === 'cone') return d <= shape.r + P.r * 0.5 && Math.abs(angDiff(dir, Math.atan2(dx, dz))) <= shape.a / 2;
    if (shape.t === 'line') { const along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x); return along >= -P.r && along <= shape.len && side <= shape.w / 2 + P.r * 0.5; }
    return false;
  }

  /* ---------- 타격 감각: 히트스톱 · 흔들림 · 슬로모션 ---------- */
  let hitStop = 0, shakeA = 0, slowmo = 0, camZoom = 1;
  const combo = { n: 0, t: 0 }; let camPunch = 1, lastCritFlash = 0, lastCritPunch = 0;   // 연타 카운터 (2.2초 안에 다음 타격이 없으면 끊김)
  const camKick = v3(), camKickV = v3();
  let userZoom = 1;   // 마우스 휠 줌 (0.7 ~ 1.6)
  const onWheel = ev => { userZoom = clamp(userZoom * (ev.deltaY > 0 ? 1.08 : 1 / 1.08), 0.7, 1.6); };
  addEventListener('wheel', onWheel, { passive: true });
  // 휠 버튼(가운데) 드래그 = 카메라 회전(좌우)·기울기(위아래). 끌지 않고 짧게 누르면 기본 시점으로 복귀. 다음 판에도 유지
  const camSaved = (() => { try { return JSON.parse(localStorage.getItem('hh_cam') || '{}'); } catch (e) { return {}; } })();
  let camYaw = +camSaved.yaw || 0, camTilt = +camSaved.tilt || 0, camDrag = null;
  const saveCam = () => { try { localStorage.setItem('hh_cam', JSON.stringify({ yaw: camYaw, tilt: camTilt })); } catch (e) {} };
  hud.view.addEventListener('pointerdown', e => {
    if (e.button !== 1) return;
    e.preventDefault(); e.stopImmediatePropagation(); hud.view.setPointerCapture?.(e.pointerId);
    camDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  }, true);
  hud.view.addEventListener('pointermove', e => {
    if (!camDrag || e.pointerId !== camDrag.id) return;
    e.stopImmediatePropagation();
    const dx = e.clientX - camDrag.x, dy = e.clientY - camDrag.y; camDrag.x = e.clientX; camDrag.y = e.clientY; camDrag.moved += Math.abs(dx) + Math.abs(dy);
    camYaw -= dx * 0.006; camTilt = clamp(camTilt + dy * 0.004, -0.45, 0.5);
  }, true);
  const camUp = e => {
    if (!camDrag || e.pointerId !== camDrag.id) return;
    e.stopImmediatePropagation();
    if (camDrag.moved < 4) { camYaw = 0; camTilt = 0; }
    camDrag = null; saveCam();
  };
  hud.view.addEventListener('pointerup', camUp, true); hud.view.addEventListener('pointercancel', camUp, true);
  hud.view.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
  const kick = (dir, a) => { if (QUALITY.reduceMotion) return; camKickV.addScaledVector(dir, a * 9); };   // 타격 방향 카메라 임펄스(스프링 복귀)
  const shake = a => { shakeA = Math.max(shakeA, QUALITY.reduceMotion ? Math.min(a, 0.03) : a); };
  const stop = s => { hitStop = Math.max(hitStop, s * (window.__dgAct?.stopK ?? 1)); };
  const heavyW = ['great', 'axe', 'hammer'].includes(L.wk);
  const hitLog = [];   // 검증용: [{t, ev:'start'|'hit', step, clip, hitAt}]

  /** 적에게 피해 — 숫자·번쩍임·밀침·흡혈·경직을 한곳에서 */
  function hurtEnemy(e, base, o = {}) {
    if (e.dead || e.state === 'dormant' || e.inv) return 0;
    if (window.__dgAct) base *= window.__dgAct.mul(e, o);
    const crit = o.forceCrit || (!o.noCrit && Math.random() < L.crit + (o.critBonus || 0));
    let dmg = base * rnd(0.9, 1.1) * (crit ? L.critDmg : 1) * (1 + L.undead) * (1 + (e.st.vuln > 0 ? 0.2 : 0)) * (P.buffs.cry > 0 ? 1 + L.guard.buff : 1);
    dmg = Math.max(1, Math.round(dmg));
    e.hp -= dmg; e.flash = 1; e._lag = e._lag ?? 1;
    if (e.state === 'patrol') aggro(e);
    const big = clamp(dmg / e.max, 0, 1);
    hud.num(e.pos.clone().setY(1.6 * e.scale), G.fmt(dmg) + (crit ? '!' : ''), crit ? 'crit' : o.elem || 'dmg', clamp(0.9 + big * 1.4 + (crit ? 0.35 : 0) + (o.finisher ? 0.2 : 0), 0.85, 2.4), { critHit: crit && !o.quiet });
    if (!(o.quiet && o.noCrit)) { combo.n++; combo.t = 2.2; hud.combo(combo.n); }
    if (crit && !o.quiet) {   // 화면 번쩍임은 '큰' 치명타에만, 1.2초에 한 번 (치명타 확률 높은 후반에 깜빡임 방지)
      const nowT = performance.now();
      if (o.bossKill && nowT - lastCritFlash > 1200) { lastCritFlash = nowT; hud.critFlash(0.35 + big + (o.finisher ? 0.2 : 0)); }
      if (!QUALITY.reduceMotion && nowT - lastCritPunch > 350) { lastCritPunch = nowT; camPunch = Math.min(camPunch, 0.95 - big * 0.05); }
    }
    if (e.breakable) { e.shake = 1; e.def.onHit?.(e, fx); }
    if (o.kb && !e.boss && !e.breakable) { const k = o.kb * (1 - (e.def.kbRes || 0)); const dir = o.from ? e.pos.clone().sub(o.from).setY(0).normalize() : fwdOf(o.dir ?? P.face); e.vel.addScaledVector(dir, k * 2.4); }
    if (o.stun) e.st.stun = Math.max(e.st.stun, o.stun * (e.boss ? 0.3 : 1));
    if (!o.quiet) { const d = o.from ? e.pos.clone().sub(o.from).setY(0).normalize() : fwdOf(P.face); kick(d, (crit ? 0.05 : 0.025) + big * 0.08 + (o.finisher ? 0.04 : 0)); }
    if (crit && !o.quiet) fx.light?.(e.pos.clone().setY(1.2), '#fff2c0', 5, 0.08, 4);   // 치명타 섬광
    if (o.launch && !e.boss && !e.breakable && e.hp > 0) { e.air = { t: 0, v: o.launch }; e.st.stun = Math.max(e.st.stun, 0.5 + o.launch * 0.12); e.play('Hit_B', { fade: 0.04, speed: 1 }); e.hitAnim = 0.6; }   // 띄우기
    if (e.boss && e.hp > 0 && !o.quiet) {   // 보스 강인도: 마무리·강타가 쌓이면 경직
      e.poise = (e.poise ?? 100) - ((o.finisher ? 26 : crit ? 12 : 6) + big * 40) * (window.__dgAct?.poiseK ?? 1);
      if (e.poise <= 0) { e.poise = 100; e.st.stun = Math.max(e.st.stun, 1.6); e.tele?.cancel(); e.tele = null; if (e.state === 'windup') e.state = 'chase'; e.play('Hit_A', { fade: 0.04, speed: 0.8 }); e.hitAnim = 1.2;
        hud.num(e.pos.clone().setY(3.2), '경직!', 'crit', 1.6); fx.groundSlam(e.pos, 2.2, '#fff0c0'); shake(0.35); stop(0.12); hitLog.push({ t: performance.now(), ev: 'bossStagger' }); }
    }
    if (!o.stun && Math.random() < L.stunC) e.st.stun = Math.max(e.st.stun, 0.6);
    if (o.burn) e.st.burn = { dps: L.atk * o.burn.dps, t: o.burn.dur };
    if (o.bleed) e.st.bleed = { dps: base * o.bleed, t: 3 };
    if (o.freeze) e.st.freeze = Math.max(e.st.freeze, o.freeze * (e.boss ? 0.35 : 1));
    if (L.leech) heal(dmg * L.leech, false);
    if (crit && L.has('vamp')) heal(P.max * 0.03, false);
    if (!o.quiet) {
      fx.hitAt(e.pos, o.color || trailCol, 0.7 + big * 2 + (o.finisher ? 0.6 : 0), crit);
      if (SFX.hit) {   // 맞는 대상에 따라 다른 소리 (슬라임=말랑, 해골·갑옷=쇠, 바위·골렘=돌, 그 외=살)
        const md = String(e.def.model || e.def.name || ''), hk = /slime|jelly/i.test(md) ? 'slime' : /skel|armor|knight/i.test(md) ? 'armor' : /crab|cyclops|yeti|golem|rock|stone|ore|crystal|log/i.test(md) || e.breakable ? 'stone' : heavyW ? 'heavy' : 'flesh';
        SFX.hit(hk, 0.6 + big * 1.5 + (o.finisher ? 0.4 : 0)); if (crit) SFX.crit?.(0.8 + big);
      } else { SFX.clank(crit ? 1.3 : 0.75 + big + (heavyW ? 0.2 : 0)); if (crit) SFX.perfect(); }
      stop(0.06 + (heavyW ? 0.02 : 0) + (crit ? 0.06 : 0) + (o.finisher ? 0.03 : 0) + big * 0.04);
      shake(0.06 + big * 0.18 + (crit ? 0.1 : 0) + (heavyW ? 0.05 : 0));
    }
    // 피격 경직(맞는 동작 클립) — 공격 준비 중인 적·보스는 번쩍임만 (예고가 끊기지 않게)
    if (e.st.stun <= 0 && !e.boss && !e.breakable && e.state !== 'windup' && !o.quiet && e.hp > 0) { e.play(Math.random() < 0.5 ? 'Hit_A' : 'Hit_B', { fade: 0.05, speed: 1.3 }); e.hitAnim = 0.32; }
    if (e.state === 'dormant') wake(e);
    window.__dgAct?.hit(e, dmg, crit, o);
    if (e.hp <= 0) { killEnemy(e, o); window.__dgAct?.killed(e, o); }
    return dmg;
  }
  function heal(n, show = true) {
    const before = P.hp; P.hp = Math.min(P.max, P.hp + n);
    if (show && P.hp - before >= 1) hud.num(P.pos.clone().setY(1.8), '+' + Math.round(P.hp - before), 'heal', 1.1);
  }
  function killEnemy(e, o = {}) {
    if (e.dead) return;
    if (e.breakable) {   // 자원 덩이: 깨지며 전리품이 터져 나온다
      e.dead = true; e.hp = 0; hud.dropBar(e); e.def.onBreak?.(e, fx); shake(0.12); stop(0.05); SFX.clank(1.2);
      dropLoot(e, 1); scene.remove(e.m.root); e.gone = true; MAP?.onKill?.(e, MAPAPI); return;
    }
    e.dead = true; e.hp = 0; kills++;
    MAP?.onKill?.(e, MAPAPI);
    e.tele?.cancel(); e.tele = null; e.vel.multiplyScalar(1.6);
    if (!e.boss) { e.air = { t: 0, v: e.air ? 3 : 2.2 }; e.vel.addScaledVector(e.pos.clone().sub(P.pos).setY(0).normalize(), 2.5); e.tilt = 0; }   // 날아가며 쓰러짐
    const dA = Math.random() < 0.5;
    e.an.setBase(dA ? 'Death_A_Pose' : 'Death_B_Pose', 1, 0.9);
    e.play(dA ? 'Death_A' : 'Death_B', { fade: 0.06, speed: 1.1, hold: true });
    fx.death(e.pos, e.boss); if (SFX.kill) SFX.kill(e.boss || e.elite); else SFX.miss();
    stop(e.boss ? 0.35 : 0.09); shake(e.boss ? 0.5 : 0.14);
    hud.dropBar(e);
    setTimeout(() => { if (!result) dropLoot(e, e.boss ? 1.5 : e.elite ? 1.2 : 1); }, 260);
    if (L.has('explode') && !e.boss) {
      setTimeout(() => { if (result) return; fx.explode(e.pos, 2.4); SFX.fire(); rebuildHash(); for (const x of inShape({ t: 'circle', r: 2.6 }, e.pos, 0)) hurtEnemy(x, L.atk * 1.2, { elem: 'fire', from: e.pos, kb: 2, color: '#ff8a3a', quiet: true }); }, 140);
    }
    if (o.resetQ) cds.q.left = 0;
    if (e.boss) onBossDead(e);
    setTimeout(() => { e.sink = true; }, 2600);
    checkRooms(e);
  }
  function wake(e) {
    if (e.state !== 'dormant') return;
    e.state = 'wake'; e.t = e.boss ? 2.2 : 1.1 + rnd(0, 0.5);
    e.an.setBase('2H_Melee_Idle', 1, 0.3);
    e.play(e.boss ? 'Skeletons_Awaken_Standing' : 'Skeletons_Awaken_Floor', { speed: e.boss ? 0.8 : 1.4, fadeOut: 0.25 });
    fx.spawnFx('dustPuff', e.pos.clone().setY(0.1), 4, { exact: true, color: '#8a7f78', size: 2 });
  }
  function aggro(e) {
    if (e.state !== 'patrol') return;
    e.state = 'chase'; e.cd = rnd(0.2, 0.8); e.path = [];
    hud.num(e.pos.clone().setY(2.1), '!', 'crit', 0.9); SFX.hiss();
    for (const o of enemies) if (o !== e && o.state === 'patrol' && o.room === e.room && dist2(o.pos, e.pos) < 10) { o.state = 'chase'; o.cd = rnd(0.4, 1.2); o.path = []; }
  }

  /* ---------- 방 진행 ---------- */
  let curRoom = 0;
  function checkRooms(lastKilled) {
    if (level.noRooms) return;
    for (const r of RM) {
      if (roomCleared.has(r.id)) continue;
      if (enemies.some(e => e.room === r.id && !e.dead)) continue;
      roomCleared.add(r.id);
      if (r.boss) continue;
      if (lastKilled && lastKilled.room === r.id) slowmo = 0.45;   // 방의 마지막 적: 짧은 슬로모션
      hud.feed(`✔️ <b>${r.name}</b> 정리!`); SFX.good();
    }
  }
  function openGate() {
    if (level.gate.open) return;
    level.gate.open = true; SFX.reveal(3); shake(0.15);
    hud.feed(`🔓 <b>${RM.find(r => r.boss)?.name || '망자의 왕좌'}</b>의 철창이 올라간다…`);
    const g = level.gate.mesh; let k = 0;
    const tick = () => { k += 0.02; g.position.y = -k * 2.6; if (k < 1) requestAnimationFrame(tick); else g.visible = false; };
    tick();
    fx.groundSlam(v3((level.gate.x0 + level.gate.x1) / 2, 0, level.gate.z), 2, '#ffd27a');
  }
  function onBossDead(e) {
    bossKilled = true; slowmo = 1.0;
    hud.boss(null);
    SFX.fanfare(); fx.explode(e.pos, 3.5);
    fx.spawnFx('streak', e.pos.clone().setY(1.5), 60, { color: '#ffd166' });
    const chest = partMesh('chest_gold', 1); chest.position.copy(e.pos).setY(0); chest.rotation.y = angTo(e.pos, P.pos); scene.add(chest);
    fx.groundSlam(e.pos, 3, '#ffd166');
    setTimeout(() => {
      if (result) return; dropLoot(e, 1.2); fx.coins(e.pos.clone().setY(1), 40); SFX.coin(12);
      for (const it of bossEquipDrops(h.id, L.luck)) { gotItems.push(it); hud.feed(`${it.icon || '🎁'} <b>${it.name || it.id}</b>${it.n > 1 ? ' ×' + it.n : ''}${it.isNew ? ' (새것!)' : ''}`); SFX.reveal(4); }
    }, 900);
    setTimeout(() => { if (result || MAP) return; addPortal(e.pos.clone().add(v3(0, 0, 3)), '대장간으로'); hud.feed('🌀 귀환 포탈이 열렸다 — 전리품을 줍고 포탈로 돌아가자'); SFX.reveal(3); }, 1800);
  }

  /* ---------- 플레이어 능력 ---------- */
  function canAct() { return !P.dead && !result && P.dodgeT <= 0 && P.recall <= 0 && (!P.act || P.act.t >= P.act.cancelAt); }
  /** 동작 시작: 클립 재생 속도를 정하고, 클립의 '맞는 프레임'에 맞춰 타격 시각(hitAt)을 잡는다 */
  function startAct(ab, kind, dir, extra = {}) {
    P.face = dir; P.path = []; P.vel.multiplyScalar(0.3);
    const clip = extra.clip || MV[ab.anim] || MV.chop;
    const nat = anim.dur(clip), k = impactOf(clip);
    let speed, from = 0, hitAt, len, cancelAt;
    if (kind === 'basic') {
      // 한 타의 박자 T(공격 속도·연계 단계로 정함)는 그대로 두고, 재생 속도는 '준비~맞는 순간' 길이로 맞춘다
      // (예전: 클립 전체 길이를 T에 욱여넣어 2~3초짜리 연속기는 3배속으로 허둥대고 짧은 클립은 0.75배로 늘어졌다)
      const T = 1 / Math.max(0.2, ab.rate * (P.buffs.cry > 0 ? 1 + L.guard.buff : 1) * 0.92 * (1 + Math.min(extra.step || 0, 3) * 0.07));   // 이어질수록 빨라진다
      from = rigKind === 'ual' ? (CLIPM[clip]?.calm || 0) : 0;
      const wind = Math.max(0.05, k * nat - from);
      speed = clamp(wind / (0.42 * T), 0.8, 2.3);
      hitAt = wind / speed; len = (nat - from) / speed;
      cancelAt = Math.min(len, Math.max(hitAt + 0.05, 0.62 * T));
      len = Math.min(len, hitAt + Math.max(0.35, 0.75 * T));   // 긴 회복 동작은 자르고 기본 자세로 섞는다(끝날 때 stopShot)
    } else {
      speed = clamp((k * nat) / Math.max(0.12, (ab.windup || 0.2) + 0.12), 0.8, 2.6);
      hitAt = k * nat / speed; len = nat / speed; cancelAt = len * 0.85;
    }
    P.act = { ab, kind, t: 0, hitAt, len, dir, hitsDone: 0, hits: kind === 'basic' ? 1 : (ab.hits || 1), start: P.pos.clone(), clip, speed, from,
      cancelAt, ...extra };
    anim.play(clip, { speed, fade: kind === 'basic' ? (from > 0 ? 0.14 : 0.1) : 0.1, fadeOut: 0.18, from });
    if (ab.dash || ab.leap) P.iframe = Math.max(P.iframe, hitAt + 0.2);
    if (kind !== 'basic' && wTip) { wTip.getWorldPosition(_v); P.act.charge = fx.loop('magic', _v.clone(), 40, { color: ab.color || trailCol, radius: 0.3 }); fx.light?.(_v.clone(), ab.color || trailCol, 4, Math.max(0.15, hitAt), 3); }   // 예비 동작: 손끝에 기운이 모인다
    if (SFX.swing) SFX.swing(kind === 'basic' && P.act?.step === comboClips.length - 1 ? 'slam' : comboClips.length >= 5 && P.act?.step === comboClips.length - 2 ? 'spin' : ['stab', 'pierce', 'thrust'].includes(ab.vfx) ? 'stab' : 'cleave', heavyW); else SFX.whoosh();   // 휘두르는 소리는 휘두를 때, 맞는 소리(clank)는 맞는 프레임에
  }
  function startBasic(dir, target) {
    if (P.comboIdle > 0.6) P.combo = 0;
    const step = P.combo % comboClips.length;
    const ab = { ...L.basic };
    if (step === comboClips.length - 1 && heavyW) ab.shape = { t: 'circle', r: (L.basic.shape.r || 2.4) * 0.85 };
    startAct(ab, 'basic', dir, { target, step, clip: comboClips[step] });
    P.combo = step + 1; P.comboIdle = 0;
    hitLog.push({ t: performance.now(), ev: 'start', step, clip: comboClips[step], hitAt: +P.act.hitAt.toFixed(3), len: +P.act.len.toFixed(3) });
  }
  function resolveAct(dt) {
    const a = P.act; if (!a) return;
    a.t += dt; if (a.kind === 'combo') window.__dgAct?.act(a, dt);
    const ab = a.ab;
    // 무게 이동: 루트 모션 클립(점프 내려찍기 등)은 클립의 앞 이동 곡선 그대로(발 고정), 아니면 맞기 직전 앞으로 밀고 들어감(이즈 인·아웃, 마무리는 크게)
    if (a.kind === 'basic') {
      const rf = anim.rootFwd?.(a.clip, (a.from || 0) + a.t * a.speed);
      let inc = 0;
      if (rf != null) { a.rmMax ??= 0; inc = Math.max(0, rf - a.rmMax); a.rmMax = Math.max(a.rmMax, rf); }
      else { const fin = a.step === comboClips.length - 1, D = (fin ? 0.75 : 0.3 + Math.min(a.step || 0, 3) * 0.03) * (heavyW ? 1.5 : 1);
        const k = (x => x * x * (3 - 2 * x))(clamp((a.t - a.hitAt * 0.3) / (a.hitAt * 0.72), 0, 1)); inc = D * (k - (a.lk || 0)); a.lk = k; }
      if (inc > 0) { const to = P.pos.clone().addScaledVector(fwdOf(a.dir), inc); if (level.walkable(to.x, to.z, P.r) && !(a.target && dist2(to, a.target.pos) < a.target.r + P.r + 0.1)) P.pos.copy(to); }
    }
    if (ab.dash && a.t <= a.hitAt + 0.12) {
      const k = clamp((a.t - a.hitAt * 0.3) / (a.hitAt * 0.7 + 0.12), 0, 1);
      const to = a.start.clone().addScaledVector(fwdOf(a.dir), ab.dash * (1 - Math.pow(1 - k, 2)));
      if (level.walkable(to.x, to.z, P.r)) P.pos.copy(to);
      if (Math.random() < 0.6) fx.spawnFx('trail', P.pos.clone().setY(1), 1, { exact: true, color: trailCol, size: 1.5 });
    }
    if (ab.leap && a.t <= a.hitAt) {
      const k = clamp(a.t / a.hitAt, 0, 1), to = a.start.clone().lerp(a.land, k);
      if (level.walkable(to.x, to.z, P.r)) P.pos.copy(to);
      P.y = Math.sin(k * Math.PI) * 1.4;
    }
    while (a.hitsDone < a.hits && a.t >= a.hitAt + a.hitsDone * (ab.hitGap || 0)) {
      a.hitsDone++;
      const origin = ab.leap ? a.land : ab.dash ? a.start : P.pos;
      if (a.kind === 'basic' || a.kind === 'q') meleeHit(ab, origin, a.dir, a);
    }
    if (a.charge && (a.t >= a.hitAt || a.t >= a.len)) { a.charge.stop(); a.charge = null; }
    if (a.t >= a.len) { P.act = null; P.y = 0; if (a.kind === 'basic' && anim.busy) anim.stopShot(0.25); }   // 잘린 회복 동작 → 기본 자세로 섞기
  }
  function meleeHit(ab, origin, dir, a) {
    rebuildHash();
    let list = inShape(ab.shape, origin, dir);
    if (ab.single && list.length) { const t = a.target && list.includes(a.target) ? a.target : list.sort((x, y) => dist2(origin, x.pos) - dist2(origin, y.pos))[0]; list = [t]; }
    const fin = a.kind === 'basic' && a.step === comboClips.length - 1;
    const base = a.kind === 'basic' ? L.atk * ab.dmg * (ab.hits || 1) * stepMul[a.step] : L.atk * ab.dmg;
    if (a.hitsDone === 1 || (ab.hits || 1) > 1) {
      const kind = ['stab', 'pierce', 'thrust', 'dash'].includes(ab.vfx) ? 'stab' : ab.vfx === 'slam' || fin ? 'slam' : 'cleave';
      if (!(a.kind === 'basic' && !fin && wTip)) fx.swing(P.pos, dir, trailCol, (ab.shape.r || ab.shape.len || 2) * (fin ? 1.1 : 0.9), kind);
      else if (kind === 'stab') fx.arc(P.pos, dir, (ab.shape.r || ab.shape.len || 2) * 0.95, trailCol, { stab: true });
      if (a.kind === 'basic' && kind !== 'stab') {   // 타마다 다른 검기: 가로 → 반대 가로 → 사선 → 회전 → 내려찍기
        const R = ab.shape.r || ab.shape.len || 2, n = comboClips.length, spinStep = n >= 5 && a.step === n - 2;
        const pr = fin ? { tilt: -1.2, ang: 2.0, y: 1.6, size: R * 1.3 } : spinStep ? { ang: 6.28, size: R * 1.15, dur: 0.32 } : [{ roll: -0.32 }, { flip: true, roll: 0.36 }, { tilt: -0.55, roll: 0.75 }, { flip: true, tilt: 0.35, roll: -0.5 }][a.step % 4];
        const sz = pr.size || R * 0.98, col2 = a.step >= 2 ? '#ffffff' : trailCol;
        fx.arc(P.pos, dir, sz, trailCol, pr); fx.arc(P.pos, dir, sz * 0.8, col2, { ...pr, dur: (pr.dur || 0.24) * 0.7 });
        if (spinStep) { fx.shock(P.pos.clone().setY(1), R * 1.4, trailCol, { flat: true, y: 1.0, dur: 0.3 }); }
        if (fin) { const c = origin.clone().addScaledVector(fwdOf(dir), R * 0.6); fx.flip('earth', c, R * 2.4, '#ffd8a0', { flat: true, from: 5, count: 5, dur: 0.7, hdr: 1.6 }); fx.shock(c, R * 1.8, '#ffe2b0', { dur: 0.35 }); fx.groundSlam(c, R, trailCol); shake(0.3); slowmo = Math.max(slowmo, 0.12); }
      }
      if (list.length) kick(fwdOf(dir), fin ? 0.06 : 0.025);   // 휘두른 방향으로 카메라가 살짝 끌려감(무게감)
      if (a.kind === 'q') { fx.groundCrack(origin, ab.shape.off || ab.shape.t !== 'circle' ? dir : null, (ab.shape.off || 0.6) + (ab.shape.r || ab.shape.len || 1.6) * 0.9, L.spell?.elem || 'holy'); shake(0.2); }   // Q: 앞으로 갈라지는 균열(운석·궁극기와 다른 실루엣)
    }
    if ((ab.vfx === 'quake' && a.hitsDone === 1) || (fin && heavyW)) { const c = ab.shape.off ? origin.clone().addScaledVector(fwdOf(dir), ab.shape.off) : origin; fx.groundSlam(c, ab.shape.r || 2.5, trailCol); shake(0.22); SFX.clank(1.4); }
    if (ab.vfx === 'whirl' && a.hitsDone === 1) { fx.spawnFx('ringFlat', P.pos.clone().setY(0.1), 1, { exact: true, size: ab.shape.r * 1.3, color: trailCol }); fx.spawnFx('slash', P.pos.clone().setY(1), 2, { exact: true, size: ab.shape.r * 1.3, color: trailCol }); }
    let anyKill = false;
    for (const e of list) {
      const wasAlive = !e.dead;
      hurtEnemy(e, base, { kb: (ab.kb || 1) * (fin ? 1.6 : 1), from: origin, stun: ab.stun, bleed: ab.bleed, forceCrit: ab.forceCrit, resetQ: ab.resetOnKill, color: trailCol, finisher: fin, launch: fin ? (heavyW ? 5.5 : 3.5) : 0 });
      if (wasAlive && e.dead) anyKill = true;
    }
    if (a.kind === 'basic') hitLog.push({ t: performance.now(), ev: 'hit', step: a.step, at: +a.t.toFixed(3), targets: list.length });
    if (a.kind === 'basic' && list.length && a.hitsDone === 1) {   // 콤보 단계 표시 + 단계마다 손맛을 키운다
      const n = comboClips.length, lab = fin ? '마무리!' : n >= 5 && a.step === n - 2 ? '회전베기!' : a.step >= 2 ? `${a.step + 1}연격!` : '';
      if (lab) hud.num(P.pos.clone().setY(2.6), lab, 'comboStep', fin ? 1.25 : 1);
      stop(0.015 * a.step); shake(0.03 * a.step); SFX.combo?.(a.step);
    }
    if (a.kind === 'basic' && list.length) setProcs(list, dir);
    if (a.kind === 'basic' && L.has('chain') && list.length) {
      const hit = new Set(list); const pts = [list[0].pos];
      for (let i = 0; i < 2; i++) { const n = nearestEnemy(pts[pts.length - 1], 5, hit); if (!n) break; hit.add(n); pts.push(n.pos); hurtEnemy(n, base * 0.45, { elem: 'shock', color: '#c48bff', quiet: true }); }
      if (pts.length > 1) fx.chain(pts, '#c48bff');
    }
    if (ab.resetOnKill && anyKill) cds.q.left = 0;
  }

  /* --- 기본 공격: 클릭 1회 = 1타. 누르고 있거나 다시 누르면 3단 연계로 이어진다 --- */
  function basicRange() { const s = L.basic.shape; return (s.t === 'line' ? s.len : s.r) * 0.8; }
  function thinkPlayer() {
    if (P.dead || result) return;
    if (window.__dgAct) return window.__dgAct.player(DT);
    const holding = mouse.down && !mouse.shift;
    // 땅을 누른 채: 커서 쪽으로 계속 이동 (디아블로식)
    if (holding && !mouse.onEnemy && !P.target && (!P.act || P.act.hitsDone >= 1)) {
      if ((P._repath = (P._repath || 0) - DT) <= 0) { cancelRecovery(); moveTo(mouse.world); P._repath = 0.1; }
    }
    // 적을 누른 채: 그 적이 죽으면 커서 아래 다음 적
    if (holding && mouse.onEnemy && mouse.onEnemy.dead) { const n = pickEnemy(mouse.x, mouse.y); mouse.onEnemy = n; if (n) { P.target = n; P.atkQueued = true; } }
    if (P.atkQueued === 'here') {          // Shift: 제자리 공격 (누르고 있으면 연속)
      if (canAct()) { startBasic(angTo(P.pos, mouse.world), null); P.atkQueued = mouse.down ? 'here' : false; }
      return;
    }
    const t = P.target;
    if (t && (t.dead || t.state === 'dormant')) { P.target = null; P.atkQueued = false; return; }
    if (!t || P.dodgeT > 0 || P.recall > 0) return;
    const want = P.atkQueued || (holding && mouse.onEnemy === t);
    const d = dist2(P.pos, t.pos) - t.r;
    if (d <= basicRange()) {
      P.path = [];
      if (want && canAct()) { startBasic(angTo(P.pos, t.pos), t); P.atkQueued = false; if (!holding) P.target = null; }
      else if (!P.act) P.face = angTo(P.pos, t.pos);
    } else if (!P.act && (P._chase = (P._chase || 0) - DT) <= 0) { P._chase = 0.15; moveTo(t.pos); }
  }

  /* --- Q/W/E/R: 커서 방향 --- */
  function castSkill(k) {
    if (P.dead || result || P.dodgeT > 0) return;
    if (P.act && !(P.act.kind === 'basic' && P.act.hitsDone >= 1) && P.act.t < P.act.cancelAt) return;
    const cd = cds[k]; if (!cd || cd.left > 0) return;
    const ab = k === 'q' ? L.skill : k === 'w' ? L.spell : k === 'e' ? L.guard : L.ult;
    if (!ab) { hud.feed(k === 'w' ? '💎 무기에 보석을 박으면 주문을 쓸 수 있다' : '🛡️ 방어구를 장착하면 방어 기술이 생긴다'); SFX.miss(); return; }
    if (ab.mana && P.mp < ab.mana) { hud.feed('🔵 마나가 부족하다'); SFX.miss(); return; }
    P.act = null; P.recall = 0;
    P.mp -= ab.mana || 0; cd.left = cd.max = ab.cd * (1 - L.cdr);
    hud.flashSkill(k); P.target = null; P.atkQueued = false;
    { const EC = { fire: '#ff7a2a', frost: '#7ad8ff', poison: '#6add4a', shock: '#b07aff', holy: '#ffe28a' };   // 발밑 마법진 (주문·궁극기·방어)
      if (k === 'w') SFX.spellCast?.(ab.elem); if (k !== 'q') { fx.magicCircle(P.pos, k === 'r' ? 2.2 : 1.4, k === 'w' ? EC[ab.elem] || '#9ad8ff' : k === 'r' ? '#ffb040' : '#c8d8ff', k === 'r' ? 1.3 : 0.8, k === 'w' ? { fire: 3, frost: 1, shock: 0, poison: 2 }[ab.elem] : undefined); fx.flip('divine', P.pos.clone().setY(1.1), k === 'r' ? 4 : 2.6, '#ffe2b0', { from: 0, count: 16, dur: 0.4, hdr: 1.6 }); } }
    if (k === 'q') {
      let dir = P.face;
      const tgt = touch ? nearestEnemy(P.pos, 8) : null;
      if (!touch) dir = angTo(P.pos, mouse.world); else if (tgt) dir = angTo(P.pos, tgt.pos);
      const extra = { clip: MV[ab.anim] };
      if (ab.leap) { const land = aimPoint(ab.leap); extra.land = level.walkable(land.x, land.z, P.r) ? land : P.pos.clone(); dir = angTo(P.pos, extra.land); }
      startAct(ab, 'q', dir, extra);
      if (ab.leap) fx.tele.add(ab.shape, extra.land, null, P.act.hitAt, '#ffd27a');
      return;
    }
    if (k === 'e') return guard(ab);
    const point = aimPoint(ab.range || 8), dir = angTo(P.pos, point);
    startAct({ ...ab, windup: 0.2 }, k, dir, { clip: k === 'r' ? MV.raise : MV.cast });
    P.act.hits = 0;
    castSpell(ab, point, dir, 1);
    if (k === 'w' && ab.chain > 1) {   // 세트: 주문이 근처 적에게 연쇄(조각 효과 2회)
      const hit = new Set(); let from = point.clone();
      for (let i = 1; i <= ab.chain; i++) setTimeout(() => {
        if (result) return; rebuildHash();
        const nx = nearestEnemy(from, 9, hit); const to = nx ? nx.pos.clone() : null; if (!to) return;
        hit.add(nx); fx.chain([from.clone().setY(1.2), to.clone().setY(1.2)], ab.color || '#ffb040');
        castSpell(ab, to, angTo(P.pos, to), 0.7, true); setLog.push({ f: 'chain2', hop: i }); from = to;
      }, 420 * i);
    }
    if (L.has('echo') && k === 'w') setTimeout(() => { if (!result) castSpell(ab, ab.cast === 'self' ? P.pos.clone() : point, dir, 0.6, true); }, 600);
  }
  function castSpell(ab, point, dir, power, echo = false) {
    const pow = (ab.pow || L.atk) * power, col = ab.color || '#ffb040';
    const at = (fn, s) => setTimeout(() => { if (!result) fn(); }, s * 1000);
    if (ab.vfx === 'meteor' || ab.vfx === 'ult') {
      const tp = point.clone(); fx.tele.add(ab.shape, tp, null, ab.delay, ab.vfx === 'ult' ? '#ffb040' : '#ff6a2a');
      ab.vfx === 'ult' ? fx.ult(tp, ab.delay, ab.shape.r) : fx.meteor(tp, ab.delay, ab.shape.r); SFX.meteorFall?.();
      if (ab.vfx === 'meteor') for (let i = 0; i < 4; i++) {   // 뒤따르는 작은 운석 4개 (유성우)
        const q = tp.clone().add(v3(rnd(-1, 1) * ab.shape.r * 1.1, 0, rnd(-1, 1) * ab.shape.r * 1.1)), dl = ab.delay + 0.18 + i * 0.16;
        at(() => fx.meteor(q, 0.45, 1.1), dl - 0.45);
        at(() => { fx.meteorImpact(q, 1.2, 0.6); SFX.explosion?.(0.6); shake(0.18); rebuildHash(); for (const e of inShape({ t: 'circle', r: 1.6 }, q, 0)) hurtEnemy(e, pow * ab.dmg * 0.3, { elem: 'fire', from: q, kb: 2, color: col, quiet: true }); }, dl);
      }
      at(() => {
        if (ab.vfx === 'ult') fx.ultImpact(tp, ab.shape.r); else fx.meteorImpact(tp, ab.shape.r, 1.25); SFX.fire(); (SFX.explosion ? SFX.explosion(ab.vfx === 'ult' ? 1.6 : 1.2) : SFX.clank(1.5)); shake(ab.vfx === 'ult' ? 0.75 : 0.45); stop(0.1); kick(v3(0, -1, 0), 0.12);
        if (ab.vfx === 'ult') fx.field('fire', tp, ab.shape.r * 0.8, 3);
        rebuildHash();
        for (const e of inShape(ab.shape, tp, 0)) hurtEnemy(e, pow * ab.dmg, { elem: 'fire', from: tp, kb: ab.kb, burn: ab.burn, stun: ab.stun, color: col, quiet: true });
        fx.light(tp.clone().setY(2), col, 18, 0.5, ab.shape.r * 4);
      }, ab.delay);
    } else if (ab.vfx === 'smite') {   // 별빛 낙뢰: 마법진 → 낙뢰 연타 (첫 줄기는 중심, 나머지는 주변 무작위)
      const tp = point.clone(), R = ab.shape.r;
      fx.tele.add(ab.shape, tp, null, ab.delay, col); fx.magicCircle(tp, R, col, ab.delay + 0.9);
      for (let i = 0; i < (ab.strikes || 3); i++) at(() => {
        const p = i === 0 ? tp.clone() : tp.clone().add(v3(rnd(-1, 1) * R * 0.65, 0, rnd(-1, 1) * R * 0.65));
        fx.bolt(p.clone().add(v3(rnd(-1.5, 1.5), 11, rnd(-1.5, 1.5))), p.clone().setY(0.2), '#fff0b0', 0.28);
        fx.pillar(p, i === 0 ? 0.9 : 0.55, 11, col, 0.5); fx.skillImpact(p, i === 0 ? R * 0.75 : 1.3, 'holy', i === 0 ? 1.3 : 0.7);
        if (i === 0) SFX.holy?.(); (SFX.thunder ? SFX.thunder(i === 0 ? 1 : 0.5) : SFX.clank(i === 0 ? 1.5 : 1.1)); shake(i === 0 ? 0.42 : 0.24); stop(i === 0 ? 0.08 : 0.04); kick(v3(0, -1, 0), i === 0 ? 0.1 : 0.05);
        rebuildHash();
        for (const e of inShape(i === 0 ? ab.shape : { t: 'circle', r: 1.7 }, p, 0)) hurtEnemy(e, pow * ab.dmg * (i === 0 ? 1 : 0.5), { elem: 'holy', from: p, kb: ab.kb, stun: ab.stun, color: col, quiet: true });
      }, ab.delay + i * 0.17);
    } else if (ab.vfx === 'nova') {
      const c = P.pos.clone(); fx.nova(c, ab.shape.r, col); fx.skillImpact(c, ab.shape.r * 0.8, 'frost', 1); fx.iceSpikes(c, ab.shape.r, 22); (SFX.iceShatter ? SFX.iceShatter() : SFX.hiss()); shake(0.28); stop(0.07);
      rebuildHash();
      for (const e of inShape(ab.shape, c, 0)) hurtEnemy(e, pow * ab.dmg, { elem: 'frost', from: c, kb: ab.kb, freeze: ab.freeze, color: col, quiet: true });
      fx.field('ice', c, ab.field.r, ab.field.dur);
      fields.push({ kind: 'ice', pos: c, r: ab.field.r, t: ab.field.dur, slow: ab.field.slow, dps: pow * ab.field.dps, tick: 0 });
    } else if (ab.vfx === 'poison') {
      const c = point.clone(); fx.field('poison', c, ab.cloud.r, ab.cloud.dur); fx.skillImpact(c, ab.cloud.r * 0.8, 'poison', 0.9); shake(0.15); (SFX.poison ? SFX.poison() : SFX.hiss());
      fx.spawnFx('poof', c.clone().setY(0.5), 8, { color: '#6ad070', speed: 1.4 });
      fields.push({ kind: 'poison', pos: c, r: ab.cloud.r, t: ab.cloud.dur, dps: pow * ab.cloud.dps, vuln: ab.cloud.vuln, tick: 0 });
      rebuildHash(); for (const e of inShape(ab.shape, c, 0)) hurtEnemy(e, pow * ab.dmg, { elem: 'poison', color: col, quiet: true, noCrit: true });
    } else if (ab.vfx === 'chain') {
      rebuildHash();
      let cur = nearestEnemy(point, 3.5) || nearestEnemy(P.pos, ab.range);
      if (!cur) { fx.chain([P.pos, point], col); return; }
      const hit = new Set([cur]), pts = [P.pos.clone().setY(1.2), cur.pos];
      let dmg = pow * ab.dmg; const n = ab.shape.jumps + (L.has('chain') ? 2 : 0);
      hurtEnemy(cur, dmg, { elem: 'shock', stun: ab.stun, color: col, quiet: true });
      for (let i = 1; i < n; i++) { const nx = nearestEnemy(cur.pos, ab.shape.r, hit); if (!nx) break; hit.add(nx); dmg *= ab.falloff; pts.push(nx.pos); hurtEnemy(nx, dmg, { elem: 'shock', stun: ab.stun, color: col, quiet: true }); cur = nx; }
      fx.chain(pts, col); (SFX.thunder ? SFX.thunder(1.2) : SFX.clank(1.2)); shake(0.22); stop(0.05);
      pts.slice(1, 3).forEach((q, i) => at(() => { const g = q.clone(); fx.skillImpact(g, 1.1, 'shock', 0.7); fx.light(g.clone().setY(2), '#c48bff', 14, 0.15, 6); shake(0.12); SFX.thunder?.(0.6); }, i * 0.07));   // 하늘 낙뢰는 처음 2명만 (나머지는 연쇄 줄기만 — 많이 맞으면 보라 벽이 됨)
    } else if (ab.vfx === 'breath') {
      SFX.breath?.();
      for (let i = 0; i < ab.hits; i++) at(() => {
        const d = P.face;
        fx.breath(P.pos, d, ab.shape.r); if (i % 2 === 0) SFX.fire();
        rebuildHash(); for (const e of inShape(ab.shape, P.pos, d)) hurtEnemy(e, pow * ab.dmg, { elem: 'fire', burn: ab.burn, from: P.pos, kb: 0.6, color: col, quiet: i > 0 });
      }, 0.2 + i * ab.hitGap);
    }
    if (!echo) fx.spawnFx('magic', P.pos.clone().setY(1.2), 8, { color: col });
  }
  const fields = [];
  function guard(ab) {
    anim.play(MV[ab.anim] || MV.block, { speed: 1.4, fade: 0.08 });
    if (ab.self === 'block') { P.buffs.block = ab.dur; fx.shield?.(P.pos.clone().setY(1), '#9ad0ff'); SFX.clank(0.9); }
    if (ab.self === 'cry') { P.buffs.cry = ab.dur; heal(P.max * ab.heal); fx.burst(P.pos.clone().setY(1.2), '#ff8a4a', 50); SFX.fanfare(); shake(0.15); }
    if (ab.self === 'iron') { P.buffs.iron = ab.dur; fx.spawnFx('ring', P.pos.clone().setY(1), 1, { exact: true, size: 2, color: '#c8d0e0' }); SFX.clank(1.2); }
    if (ab.self === 'ward') { P.ward = P.max * ab.ward; P.buffs.ward = ab.dur; fx.burst(P.pos.clone().setY(1.2), '#ffd166', 40); SFX.reveal(2); }
  }
  function dodge() {
    if (P.dead || result || cds.dodge.left > 0) return;
    const to = touch ? (P.path[P.path.length - 1] || P.pos.clone().addScaledVector(fwdOf(P.face), 3)) : mouse.world;
    const dir = dist2(to, P.pos) > 0.3 ? angTo(P.pos, to) : P.face;
    if (P.act) hitLog.push({ t: performance.now(), ev: 'dodgeCancel', from: P.act.clip, at: +P.act.t.toFixed(3) });
    if (P.act?.charge) P.act.charge.stop();
    P.act = null; P.target = null; P.path = []; P.atkQueued = false; P.recall = 0;
    window.__dgAct?.dodge(dir); P.dodgeT = 0.3; P.dodgeDir = dir; P.face = dir; P.iframe = 0.4; cds.dodge.left = cds.dodge.max;
    const nat = anim.dur(MV.dodge); anim.play(MV.dodge, { speed: clamp(nat / 0.34, 0.8, 2.5), fade: 0.05, fadeOut: 0.12 }); SFX.whoosh();
    fx.spawnFx('dustPuff', P.pos.clone().setY(0.1), 4, { exact: true, color: '#9a8a7a', size: 1.6 });
    if (L.has('storm')) { const at = P.pos.clone(); setTimeout(() => { if (result) return; fx.chain([at.clone().setY(8), at], '#c48bff'); rebuildHash(); for (const e of inShape({ t: 'circle', r: 2.2 }, at, 0)) hurtEnemy(e, L.atk * 1.5, { elem: 'shock', color: '#c48bff', quiet: true, stun: 0.4 }); }, 150); }
  }
  function potion() {
    if (P.dead || result || P.pots <= 0 || cds.pot.left > 0 || P.hp >= P.max) return;
    P.pots--; cds.pot.left = 1; heal(P.max * 0.4); SFX.good();
    fx.spawnFx('twinkle', P.pos.clone().setY(1), 14, { color: '#ff6a7a', radius: 0.6 }); fx.spawnFx('magic', P.pos.clone().setY(0.8), 8, { color: '#ff8a9a' });
  }
  /** 귀환 주문: 1.6초 집중(맞으면 끊김) → 대장간으로 */
  function recall() {
    if (P.dead || result || P.recall > 0) return;
    P.act = null; P.path = []; P.target = null; P.recall = 1.6; P.vel.set(0, 0, 0);
    anim.play(MV.recall, { speed: 0.9, fade: 0.1 });
    fx.spawnFx('magic', P.pos.clone().setY(0.6), 12, { color: '#7ad8ff' });
    hud.feed('🌀 귀환 중… (맞으면 끊긴다)'); SFX.reveal(1);
  }

  /* ---------- 장비 세트 효과 (js/equip/sets.js → loadout: L.burst3 · L.stunEvery · L.spell.chain · L.reflect) ---------- */
  const BURST = { fire: ['#ff6a2a', 'fire'], frost: ['#8fd8ff', 'frost'], poison: ['#7bdc4a', 'poison'], shock: ['#c48bff', 'shock'], holy: ['#ffe9a0', 'holy'] };
  const setLog = []; let setHits = 0;
  function setProcs(list, dir) {
    setHits++;
    const tgt = list[0];
    if (L.stunEvery && setHits % L.stunEvery === 0) {   // 방패 강타: 기절
      for (const e of list) hurtEnemy(e, L.atk * 0.5, { stun: 1.4, kb: 2.5, from: P.pos, color: '#cfe4ff', quiet: true });
      fx.spawnFx('ringFlat', tgt.pos.clone().setY(0.1), 1, { exact: true, size: 2.2, color: '#cfe4ff' }); fx.spawnFx('spikes', tgt.pos.clone().setY(1), 1, { exact: true, size: 0.9, color: '#ffe2b0' });
      SFX.clank(1.5); shake(0.16); stop(0.07); hud.num(tgt.pos.clone().setY(2.2), '기절!', 'crit', 1.1); setLog.push({ f: 'stun3', n: setHits, stun: +tgt.st.stun.toFixed(2) });
    }
    if (L.burst3 && setHits % L.burst3.every === 0) {   // 3타마다 원소 폭발
      const [col, el] = BURST[L.burst3.elem] || BURST.fire, c = tgt.pos.clone(); rebuildHash();
      const o = { elem: el === 'holy' ? 'crit' : el, color: col, quiet: true, from: c, kb: 1.5 };
      if (el === 'fire') o.burn = { dps: 0.25, dur: 3 }; if (el === 'frost') o.freeze = 1.2; if (el === 'shock') o.stun = 0.5; if (el === 'poison') o.bleed = 0.25;
      let n = 0; for (const e of inShape({ t: 'circle', r: 2.6 }, c, 0)) { hurtEnemy(e, L.burst3.pow, o); n++; }
      fx.skillImpact(c, 1.9, el, 0.75); fx.spawnFx('ringFlat', c.clone().setY(0.12), 1, { exact: true, size: 3.4, color: col });
      SFX.clank(1.3); shake(0.2); setLog.push({ f: 'burst3', elem: L.burst3.elem, n: setHits, targets: n });
    }
  }

  /* ---------- 플레이어 피격 · 사망 ---------- */
  function hurtPlayer(raw, from, o = {}) {
    if (P.dead || result) return;
    if (P.iframe > 0) { if (window.__dgAct?.dodged(from)) return; hud.num(P.pos.clone().setY(1.8), '회피', 'miss', 0.9); return; }
    let dmg = raw * 60 / (60 + L.def) * rnd(0.88, 1.12);
    if (Math.random() < L.blockC) { dmg *= 0.3; hud.num(P.pos.clone().setY(2), '막기', 'miss', 0.9); }
    if (P.buffs.block > 0) {
      dmg *= 1 - L.guard.red; fx.spawnFx('ring', P.pos.clone().setY(1), 1, { exact: true, size: 1.6, color: '#9ad0ff' }); SFX.clank(1.3); stop(0.06);
      if (from?.hp != null) hurtEnemy(from, L.atk * L.guard.counter, { stun: 1.2, from: P.pos, kb: 3, color: '#9ad0ff' });
    }
    if (P.buffs.iron > 0) dmg *= 1 - L.guard.red;
    dmg = Math.max(1, Math.round(dmg));
    if (P.ward > 0) { const a = Math.min(P.ward, dmg); P.ward -= a; dmg -= a; if (!dmg) return; }
    P.hp -= dmg; P.hitT = 0.25; window.__dgAct?.hurt(dmg, from);
    if (L.reflect && from?.hp != null && !from.dead) {   // 세트: 받은 피해 반사
      const r = Math.max(1, Math.round(dmg * L.reflect)); hurtEnemy(from, r, { noCrit: true, quiet: true, color: '#cfe4ff' });
      fx.chain([P.pos.clone().setY(1.1), from.pos.clone().setY(1)], '#cfe4ff'); setLog.push({ f: 'reflect', dmg: r });
    }
    if (P.recall > 0) { P.recall = 0; anim.stopShot(0.1); hud.feed('🌀 귀환이 끊겼다'); }
    hud.num(P.pos.clone().setY(1.9), '-' + dmg, 'hurt', 1 + clamp(dmg / P.max, 0, 0.5) * 2);
    SFX.miss(); shake(0.12 + clamp(dmg / P.max, 0, 0.4)); stop(0.04);
    fx.hit(P.pos.clone().setY(1), '#ff5a4a', 10);
    if (o.kb && from) { const d = P.pos.clone().sub(from.pos || from).setY(0).normalize(); P.kb = d.multiplyScalar(o.kb); }
    if (P.hp <= 0) {
      P.dead = true; P.hp = 0; P.act = null; P.path = []; P.vel.set(0, 0, 0);
      anim.play(MV.death, { speed: 0.9, fade: 0.08, hold: true }); SFX.sad();
      setTimeout(() => askRespawn(), 1700);
    } else if (dmg > P.max * 0.25 && anim.has(MV.knock || '') && P.dodgeT <= 0) {   // 큰 피해: 넘어졌다 일어나기(무적)
      if (P.act?.charge) P.act.charge.stop();
      P.act = { ab: {}, kind: 'knock', t: 0, hitAt: 99, len: 1.45, hits: 0, hitsDone: 0, cancelAt: 1.45, dir: P.face, start: P.pos.clone() }; P.path = []; P.iframe = Math.max(P.iframe, 1.3);
      anim.play(MV.knock, { speed: 1.25, fade: 0.05 }); setTimeout(() => { if (!P.dead && P.act?.kind === 'knock') anim.play(MV.getup, { speed: 1.7, fade: 0.1 }); }, 650);
    } else if (dmg > P.max * 0.12 && !P.act) { const hc = MV.hurt[Math.floor(Math.random() * MV.hurt.length)]; anim.play(hc, { speed: 1.4, fade: 0.05 }); }
  }
  async function askRespawn() {
    if (result) return;
    const c = await hud.confirm(MAP ? `<h3>😵 쓰러졌다…</h3><p>입구에서 다시 일어나거나, 마을로 돌아가 쉽니다. (들판에서는 전리품을 잃지 않아요)</p><div class="btns"><button class="btn" data-c="home">🏘️ 마을로</button><button class="btn primary" data-c="again">⛑️ 입구에서 부활</button></div>`
      : `<h3>😵 쓰러졌다…</h3><p>입구에서 다시 일어나 계속 싸우거나, 주운 전리품의 절반만 챙겨 대장간으로 돌아갑니다.</p><div class="btns"><button class="btn" data-c="home">🏠 대장간으로</button><button class="btn primary" data-c="again">⛑️ 입구에서 부활</button></div>`);
    if (c === 'home') return finish('lost', MAP ? 'town' : undefined);
    P.dead = false; P.hp = P.max; P.mp = L.mana; P.pots = Math.max(P.pots, 1); P.pos.copy(level.start); P.path = []; P.target = null; P.iframe = 2; P.portalCD = 2;
    anim.stopShot(0.2); anim.setBase(IDLE, 1, 0.2);
    // 쫓아오던 적은 제자리로 (체력 일부 회복)
    for (const e of enemies) if (!e.dead && !e.boss && ['chase', 'recover', 'windup', 'wake'].includes(e.state)) { e.tele?.cancel(); e.tele = null; e.state = 'patrol'; e.pos.copy(e.home); e.hp = Math.min(e.max, e.hp + e.max * 0.5); e.path = []; }
    fx.spawnFx('magic', P.pos.clone().setY(0.6), 20, { color: '#ffe08a' }); SFX.reveal(2);
    hud.feed('⛑️ 입구에서 다시 일어났다');
  }

  /* ---------- 적 AI ---------- */
  function enemyAttackStart(e) {
    const d = e.def; e.state = 'windup';
    e.face = angTo(e.pos, P.pos);
    let shape = d.atkShape, at = e.pos.clone(), dir = e.face, windup = d.windup, color = '#ff3a2a', clip = d.clips[Math.floor(Math.random() * d.clips.length)];
    if (e.boss) {
      const pat = e.phase === 1 ? ['cleave', 'cleave', 'slam', 'charge'] : ['cleave', 'spin', 'slam', 'rings', 'charge', 'summon'];
      e.move = pat[e.pattern++ % pat.length];
      if (e.move === 'slam') { shape = { t: 'circle', r: 3.6 }; windup = 1.1; clip = '2H_Melee_Attack_Chop'; }
      else if (e.move === 'charge') { shape = { t: 'line', len: 10, w: 1.8 }; windup = 0.95; clip = '1H_Melee_Attack_Stab'; }
      else if (e.move === 'spin') { shape = { t: 'circle', r: 3.2 }; windup = 0.75; clip = '2H_Melee_Attack_Spinning'; }
      else if (e.move === 'rings') { shape = { t: 'circle', r: 2.2 }; windup = 0.9; clip = 'Spellcast_Summon'; color = '#c06aff'; }
      else if (e.move === 'summon') { shape = null; windup = 1.2; clip = 'Spellcast_Raise'; }
      if (e.phase === 2) windup *= 0.82;
    }
    if (d.ranged) { at = P.pos.clone(); dir = null; color = '#c06aff'; }
    e.atkShape = shape; e.atkAt = at; e.atkDir = dir; e.t = windup;
    if (shape) e.tele = fx.tele.add(shape.off ? { ...shape, off: 0 } : shape, shape.off ? at.clone().addScaledVector(fwdOf(dir), shape.off) : at, dir, windup, color);
    // 적도 클립의 맞는 순간이 예고 끝에 오도록 재생 속도를 맞춘다
    const c = e.m.clipOf ? e.m.clipOf(clip) : ASSETS.clips[clip];
    e.play(clip, { fade: 0.1, speed: c ? clamp(c.duration * 0.45 / windup, 0.4, 2.5) : 1 });
    e.an.setBase('2H_Melee_Idle', 1, 0.2);
    if (e.boss && e.move === 'summon') hud.feed(`💀 ${G.jo(e.name, '이')} 망자를 부른다!`);
  }
  function enemyAttackHit(e) {
    const d = e.def; e.tele = null;
    const shape = e.atkShape;
    if (e.boss && e.move === 'summon') {
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + rnd(0, 1), p = e.pos.clone().add(v3(Math.cos(a) * 3, 0, Math.sin(a) * 3)); if (level.walkable(p.x, p.z, 0.5)) { const m = spawnEnemy('minion', p, 5, { state: 'wake' }); m.t = 1; fx.spawnFx('soul', p.clone().setY(0.4), 4, { color: '#c06aff' }); } }
      e.state = 'recover'; e.t = 0.6; return;
    }
    if (e.boss && e.move === 'rings') {
      [2.2, 4.4, 6.6].forEach((r, i) => setTimeout(() => {
        if (e.dead || result) return;
        const inner = r - 2.2;
        fx.tele.add({ t: 'circle', r }, e.pos, null, 0.5, '#c06aff');
        setTimeout(() => { if (e.dead || result) return; fx.spawnFx('ringFlat', e.pos.clone().setY(0.1), 1, { exact: true, size: r * 1.3, color: '#c06aff' }); shake(0.15); const dd = dist2(P.pos, e.pos); if (dd <= r && dd >= inner) hurtPlayer(e.atk * 0.9, e); }, 500);
      }, i * 450));
      e.state = 'recover'; e.t = 1.6; return;
    }
    if (e.boss && e.move === 'charge') { e.charge = { dir: fwdOf(e.atkDir), left: shape.len, hit: false }; e.an.setBase('Running_A', 1.6, 0.1); }
    else {
      const origin = shape.off ? e.pos.clone().addScaledVector(fwdOf(e.atkDir), shape.off) : e.atkAt;
      if (d.ranged) { fx.explode(origin, 1.6); SFX.fire(); }
      else if (shape.t === 'circle') { fx.groundSlam(origin, shape.r, e.boss ? '#c06aff' : '#ffb080'); shake(e.boss ? 0.3 : 0.1); SFX.clank(e.boss ? 1.4 : 0.9); }
      else { fx.swing(e.pos, e.atkDir, '#ff9a8a', shape.r || shape.len, shape.t === 'line' ? 'stab' : 'cleave'); SFX.whoosh(); }
      if (d.lunge) { const to = e.pos.clone().addScaledVector(fwdOf(e.atkDir), d.lunge); if (level.walkable(to.x, to.z, e.r)) e.lungeTo = to; }
      if (playerInShape(shape, shape.off ? e.pos : e.atkAt, e.atkDir ?? 0)) hurtPlayer(e.atk * (e.boss && e.move === 'slam' ? 1.5 : e.boss && e.move === 'spin' ? 0.7 : 1), e, { kb: e.boss ? 4 : 1.5 });
      if (e.boss && e.move === 'spin') { e.spinHits = 2; e.spinT = 0.35; }
    }
    e.state = 'recover'; e.t = 0.55;
  }
  /** 경로 따라 걷기/달리기 — 클립 재생 속도 = 이동 속도 / 클립 보폭 속도 (발 미끄러짐 방지) */
  function moveEnemy(e, goal, sp, dt, walk = false) {
    e.pathT -= dt;
    if (e.pathT <= 0 || !e.path.length) { e.pathT = 0.35 + rnd(0, 0.2); e.path = nav.path(e.pos, goal); if (!e.path.length) e.path = [goal.clone()]; }
    let wp = e.path[0]; while (wp && dist2(wp, e.pos) < 0.3 && e.path.length > 1) { e.path.shift(); wp = e.path[0]; }
    if (!wp) return;
    const dir = wp.clone().sub(e.pos).setY(0); const l = dir.length();
    if (l < 0.05) return;
    dir.multiplyScalar(Math.min(l, sp * dt) / l); const to = e.pos.clone().add(dir);
    if (level.walkable(to.x, to.z, e.r * 0.6)) e.pos.copy(to);
    e.face = Math.atan2(dir.x, dir.z);
    const ms = e.stride || monStride, nat = (walk ? ms.walk : ms.run) * e.scale;
    e.an.setBase(walk ? 'Walking_A' : 'Running_A', clamp(sp / Math.max(0.5, nat), 0.5, 2.2), 0.2);
  }
  function thinkEnemy(e, dt) {
    if (e.dead || e.breakable) return;
    if (e.reserve) return;   // 숲 속에서 차례를 기다리는 무리
    const d = e.def, st = e.st;
    if (e.state === 'dormant') {
      const pr = level.roomAt(P.pos.x, P.pos.z);
      if (!P.dead && ((pr === e.room && dist2(P.pos, e.pos) < (e.boss ? 13 : 9)) || dist2(P.pos, e.pos) < 4.5)) {
        wake(e); for (const o of enemies) if (o.room === e.room && o.state === 'dormant' && !o.boss && dist2(o.pos, e.pos) < 9) { o.t = rnd(0.2, 0.9); wake(o); }
        if (e.boss) bossIntro(e);
      }
      return;
    }
    if (e.state === 'patrol') {
      if (!P.dead && dist2(P.pos, e.pos) < 7.5 && P.iframe < 1.5) return aggro(e);
      e.wanderT -= dt;
      if (!e.wander || e.wanderT <= 0 || dist2(e.pos, e.wander) < 0.4) {
        e.wanderT = rnd(3, 6);
        const p = e.home.clone().add(v3(rnd(-3, 3), 0, rnd(-3, 3)));
        e.wander = level.walkable(p.x, p.z, 0.6) ? p : e.home.clone(); e.path = [];
        if (Math.random() < 0.4) e.idleT = rnd(1, 2.5);
      }
      if (e.idleT > 0) { e.idleT -= dt; e.an.setBase('Idle', 1, 0.3); return; }
      moveEnemy(e, e.wander, 1.3, dt, true);
      return;
    }
    if (st.burn) { st.burn.t -= dt; e._bt = (e._bt || 0) + dt; if (e._bt >= 0.5) { e._bt = 0; hurtEnemy(e, st.burn.dps * 0.5, { elem: 'fire', quiet: true, noCrit: true }); fx.spawnFx('fireBall', e.pos.clone().setY(0.9), 2, { size: 0.4 }); } if (st.burn && st.burn.t <= 0) st.burn = null; }
    if (st.bleed) { st.bleed.t -= dt; e._bl = (e._bl || 0) + dt; if (e._bl >= 0.6) { e._bl = 0; hurtEnemy(e, st.bleed.dps * 0.6, { elem: 'bleed', quiet: true, noCrit: true }); } if (st.bleed && st.bleed.t <= 0) st.bleed = null; }
    if (e.dead) return;
    st.vuln = Math.max(0, st.vuln - dt); st.slow = Math.max(0, st.slow - dt);
    if (window.__dgAct?.enemy(e, dt)) return;
    if (st.freeze > 0) { st.freeze -= dt; e.frozen = true; e.tele?.cancel(); e.tele = null; if (e.state === 'windup') e.state = 'chase'; return; }
    e.frozen = false;
    if (st.stun > 0) { st.stun -= dt; e.tele?.cancel(); e.tele = null; if (e.state === 'windup') e.state = 'chase'; return; }
    if (e.hitAnim > 0) { e.hitAnim -= dt; if (e.state !== 'windup') return; }
    e.t -= dt; e.cd -= dt;
    if (e.state === 'wake') { if (e.t <= 0) e.state = 'chase'; return; }
    if (e.state === 'intro') { if (e.t <= 0) { e.state = 'chase'; e.inv = false; } return; }
    if (e.state === 'windup') { if (e.t <= 0) enemyAttackHit(e); return; }
    if (e.state === 'recover') {
      if (e.charge) {
        const s = Math.min(e.charge.left, 16 * dt), to = e.pos.clone().addScaledVector(e.charge.dir, s);
        if (level.walkable(to.x, to.z, e.r * 0.7)) { e.pos.copy(to); e.charge.left -= s; } else e.charge.left = 0;
        if (!e.charge.hit && dist2(e.pos, P.pos) < e.r + P.r + 0.4) { e.charge.hit = true; hurtPlayer(e.atk * 1.3, e, { kb: 5 }); }
        if (Math.random() < 0.5) fx.spawnFx('dustPuff', e.pos.clone().setY(0.1), 1, { exact: true, color: '#8a7a6a', size: 2 });
        if (e.charge.left <= 0) { e.charge = null; shake(0.2); fx.groundSlam(e.pos, 1.8, '#c06aff'); e.an.setBase('2H_Melee_Idle', 1, 0.2); }
        e.t = Math.max(e.t, 0.1); return;
      }
      if (e.spinHits > 0) { e.spinT -= dt; const f = fwdOf(angTo(e.pos, P.pos)); const to = e.pos.clone().addScaledVector(f, 2.2 * dt); if (level.walkable(to.x, to.z, e.r)) e.pos.copy(to); if (e.spinT <= 0) { e.spinHits--; e.spinT = 0.35; e.play('2H_Melee_Attack_Spinning', { speed: 1.4 }); fx.swing(e.pos, rnd(0, 6.28), '#c06aff', 3, 'cleave'); if (dist2(e.pos, P.pos) < 3.2) hurtPlayer(e.atk * 0.6, e, { kb: 2 }); } }
      if (e.lungeTo) { e.pos.lerp(e.lungeTo, Math.min(1, dt * 12)); if (dist2(e.pos, e.lungeTo) < 0.1) e.lungeTo = null; }
      if (e.t <= 0) { e.state = 'chase'; e.cd = d.cd * (e.phase === 2 ? 0.7 : 1) * rnd(0.85, 1.15); }
      return;
    }
    const dp = dist2(e.pos, P.pos);
    if (P.dead) { e.an.setBase('Cheer', 1, 0.3); return; }
    if (e.boss && e.phase === 1 && e.hp < e.max * 0.5) return bossPhase2(e);
    const inRange = d.ranged ? dp < d.range : dp < d.range + e.r + (e.boss ? 0.6 : 0);
    if (inRange && e.cd <= 0) return enemyAttackStart(e);
    let goal = P.pos;
    if (d.ranged && dp < 4.5) goal = e.pos.clone().add(e.pos.clone().sub(P.pos).setY(0).normalize().multiplyScalar(3));
    else if (inRange) { e.face = angTo(e.pos, P.pos); e.an.setBase('2H_Melee_Idle', 1, 0.2); return; }
    moveEnemy(e, goal, e.spd * (st.slow > 0 ? 0.5 : 1) * (e.phase === 2 ? 1.25 : 1) * fieldSlow(e.pos), dt);
  }
  function fieldSlow(p) { for (const f of fields) if (f.kind === 'ice' && dist2(p, f.pos) < f.r) return 1 - f.slow; return 1; }
  function bossIntro(e) {
    e.state = 'intro'; e.t = 2.4; e.inv = true;
    hud.feed(`👑 <b>${e.name}</b>${G.jo(e.name, '이').slice(e.name.length)} 깨어났다!`); SFX.bell(); shake(0.3);
    setTimeout(() => { if (result) return; e.play('Taunt', { speed: 1 }); fx.spawnFx('soul', e.pos.clone().setY(1), 14, { color: '#c06aff' }); SFX.fanfare(); }, 900);
    camZoom = 0.82;
  }
  function bossPhase2(e) {
    e.phase = 2; e.state = 'intro'; e.t = 1.8; e.inv = true; e.tele?.cancel();
    e.play('Taunt', { speed: 1.2 });
    hud.feed(`🔥 <b>${e.name}</b>${G.jo(e.name, '이').slice(e.name.length)} 분노했다! (2페이즈)`);
    fx.explode(e.pos, 3); fx.spawnFx('soul', e.pos.clone().setY(1.2), 20, { color: '#c06aff' }); shake(0.5); stop(0.2); SFX.fanfare();
    e.aura = fx.loop('auraFlame', e.pos.clone(), 20, { color: '#b06aff', radius: 0.9 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, p = e.pos.clone().add(v3(Math.cos(a) * 4, 0, Math.sin(a) * 4)); if (level.walkable(p.x, p.z, 0.5)) { const m = spawnEnemy(i % 2 ? 'rogue' : 'minion', p, 5, { state: 'wake' }); m.t = 1.2; } }
  }

  function updateFields(dt) {
    for (let i = fields.length - 1; i >= 0; i--) {
      const f = fields[i]; f.t -= dt; f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.5;
        for (const e of inShape({ t: 'circle', r: f.r }, f.pos, 0)) { if (f.vuln) e.st.vuln = 0.7; if (f.kind === 'ice') e.st.slow = 0.6; hurtEnemy(e, f.dps * 0.5, { elem: f.kind === 'poison' ? 'poison' : 'frost', quiet: true, noCrit: true }); }
      }
      if (f.t <= 0) fields.splice(i, 1);
    }
  }

  /* ---------- 고정 스텝 시뮬레이션 ---------- */
  let leaveAsked = false;
  P.y = 0;
  function step(dt) {
    thinkPlayer();
    rebuildHash();
    for (const e of enemies) thinkEnemy(e, dt);
    // 이동: 구르기 > 넉백 > 공격 중 정지 > 경로 (가속·감속)
    const want = v3();
    if (!P.dead) {
      if (P.dodgeT > 0) {
        P.dodgeT -= dt; const k = clamp(P.dodgeT / 0.3, 0, 1);
        const to = P.pos.clone().addScaledVector(fwdOf(P.dodgeDir), (5 + 13 * k) * dt);   // 빠르게 튀어나가 감속 (이즈아웃)
        if (level.walkable(to.x, to.z, P.r)) P.pos.copy(to);
        P.vel.set(0, 0, 0);
      } else if (P.kb && P.kb.lengthSq() > 0.01) {
        const to = P.pos.clone().addScaledVector(P.kb, dt); if (level.walkable(to.x, to.z, P.r)) P.pos.copy(to); P.kb.multiplyScalar(Math.exp(-10 * dt));
      } else if (!P.act && P.recall <= 0 && P.path.length) {
        let wp = P.path[0];
        while (wp && dist2(wp, P.pos) < 0.15) { P.path.shift(); wp = P.path[0]; }
        if (wp) {
          const d = wp.clone().sub(P.pos).setY(0), l = d.length(), sp = L.move * (P.buffs.cry > 0 ? 1.15 : 1);
          let remain = l; for (let i = 1; i < P.path.length; i++) remain += dist2(P.path[i], P.path[i - 1]);
          want.copy(d).multiplyScalar(Math.min(sp, Math.max(1.5, remain * 5)) / Math.max(l, 1e-4));   // 도착 직전 감속
        }
      }
      if (P.dodgeT <= 0) {
        P.vel.lerp(want, 1 - Math.exp(-16 * dt));       // 가속·감속
        if (P.vel.lengthSq() > 0.0004) {
          const to = P.pos.clone().addScaledVector(P.vel, dt);
          if (level.walkable(to.x, to.z, P.r * 0.8)) P.pos.copy(to); else { P.vel.set(0, 0, 0); P.path = []; }
          if (want.lengthSq() > 0.01) P.face = Math.atan2(want.x, want.z);
        }
        if (!P.path.length && P.vel.lengthSq() < 0.05) P.vel.set(0, 0, 0);
      }
    }
    // 넉백(감쇠 = 이즈아웃) + 몸 겹침 밀어내기
    for (const e of enemies) {
      if (e.state === 'dormant' || e.gone) continue;
      if (e.breakable) { const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz), m = e.r + P.r; if (!e.dead && d < m && d > 1e-4 && P.dodgeT <= 0) { const k = (m - d) / d; P.pos.x += dx * k; P.pos.z += dz * k; } continue; }
      if (e.vel.lengthSq() > 0.001) { const to = e.pos.clone().addScaledVector(e.vel, dt); if (level.walkable(to.x, to.z, e.r * 0.6)) e.pos.copy(to); else e.vel.set(0, 0, 0); e.vel.multiplyScalar(Math.exp(-(e.drag ?? 8) * dt)); }
      if (e.dead || e.hy > 0.2) continue;
      for (const o of query(e.pos.x, e.pos.z, 2)) {
        if (o === e || o.dead) continue;
        if (o.breakable) { const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = e.r + o.r; if (d < m && d > 1e-4) { e.pos.x += dx * (m - d) / d; e.pos.z += dz * (m - d) / d; } continue; }
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = e.r + o.r;
        if (d < m && d > 1e-4) { const k = (m - d) * 0.5 / d; const to = e.pos.clone().add(v3(dx * k, 0, dz * k)); if (level.walkable(to.x, to.z, e.r * 0.5)) e.pos.copy(to); }
      }
      const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz), m = e.r + P.r;
      if (d < m && d > 1e-4 && P.dodgeT <= 0) { const k = (m - d) / d; const to = P.pos.clone().add(v3(dx * k * 0.5, 0, dz * k * 0.5)); if (level.walkable(to.x, to.z, P.r * 0.8)) P.pos.copy(to); }
    }
    resolveAct(dt); window.__dgAct?.step(dt);
    if (!P.act) P.comboIdle += dt;
    updateFields(dt);
    for (const k in P.buffs) {
      const was = P.buffs[k]; P.buffs[k] -= dt;
      if (was > 0 && P.buffs[k] <= 0 && k === 'iron' && L.guard?.burst) { const b = L.guard.burst; fx.groundSlam(P.pos, b.r, '#c8d0e0'); fx.spawnFx('spikes', P.pos.clone().setY(1), 1, { exact: true, size: 2, color: '#e0e8ff' }); shake(0.2); rebuildHash(); for (const e of inShape({ t: 'circle', r: b.r }, P.pos, 0)) hurtEnemy(e, L.atk * b.dmg, { from: P.pos, kb: 3, color: '#c8d0e0', quiet: true }); }
      if (was > 0 && P.buffs[k] <= 0 && k === 'ward') P.ward = 0;
    }
    P.iframe = Math.max(0, P.iframe - dt); P.portalCD = Math.max(0, P.portalCD - dt);
    if (!P.dead) P.mp = Math.min(L.mana, P.mp + L.mregen * dt);
    for (const c of Object.values(cds)) c.left = Math.max(0, c.left - dt);
    if (P.recall > 0) { P.recall -= dt; if (Math.random() < 0.4) fx.spawnFx('twinkle', P.pos.clone().setY(rnd(0.2, 1.6)), 1, { color: '#7ad8ff', radius: 0.5 }); if (P.recall <= 0) finish(bossKilled ? 'won' : 'retreat', MAP?.recallTo); }
    // 왕좌로 가는 철창: 가까이 가면 열린다
    if (level.gate && !level.gate.open && Math.abs(P.pos.z - level.gate.z) < 4 && P.pos.x > level.gate.x0 - 1 && P.pos.x < level.gate.x1 + 1) openGate();
    // 전리품: 튀어나와 떨어진 뒤, 가까이 가면 자동으로 줍는다
    for (const l of loots) {
      if (l.picked) continue;
      if (l.fly < 1) {
        l.fly = Math.min(1, l.fly + dt / 0.5);
        l.mesh.position.lerpVectors(l.from, l.pos, l.fly); l.mesh.position.y = Math.sin(l.fly * Math.PI) * 1.2; l.mesh.rotation.y += dt * 10;
        if (l.fly >= 1) { l.mesh.position.copy(l.pos); landLoot(l); }
        continue;
      }
      l.t += dt;
      if (l.magnet || (dist2(l.pos, P.pos) < (level.magnet || 1.6) && l.t > 0.3 && !P.dead)) { l.pos.lerp(P.pos, Math.min(1, dt * (l.magnet ? 6 : 10))); l.mesh.position.copy(l.pos); l.labelPos.copy(l.pos).setY(0.9); l.beam?.move?.(l.pos.clone().setY(0.1)); if (dist2(l.pos, P.pos) < 0.45) pickLoot(l); }
    }
    for (const p of portals) {
      if (dist2(p.pos, P.pos) < 1.0 && P.portalCD <= 0 && !P.dead && !leaveAsked) {
        leaveAsked = true; P.path = []; P.vel.set(0, 0, 0);
        if (p.next) { SFX.whoosh(); finish('portal', p.next); continue; }
        askLeave().then(() => { leaveAsked = false; P.portalCD = 2.5; });
      }
    }
    const r = level.roomAt(P.pos.x, P.pos.z);
    if (r >= 0 && r !== curRoom) curRoom = r;
    if (P.use && !P.dead) {
      const it = P.use;
      if (dist2(P.pos, it.pos) < (it.r || 1.8)) { P.use = null; P.path = []; P.vel.set(0, 0, 0); P.face = angTo(P.pos, it.pos); useIt(it); }
      else if (!P.path.length && (P._ur = (P._ur || 0) - dt) <= 0) { P._ur = 0.3; moveTo(it.pos); }
    }
  }
  let using = false;
  async function useIt(it) {
    if (using) return; using = true;
    try { await it.use(MAPAPI); } catch (e) { console.warn('[map] use', e); } finally { using = false; }
  }

  /* ---------- 그리기 ---------- */
  const camOff = MAP?.camOff || v3(0, 7.7, 6.5), camPos = P.pos.clone().add(camOff), camLook = P.pos.clone();
  let tAll = 0, modelFace = P.face, turnRate = 0;
  const _v = v3(), _lp = v3();
  const project = p => { _v.copy(p).project(camera); return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, vis: _v.z < 1 && Math.abs(_v.x) < 1.2 && Math.abs(_v.y) < 1.2 }; };
  const _rp = v3(), _ep = v3();
  const lerpPos = (prev, cur, out) => (!prev || window.__dgNoLerp || prev.distanceToSquared(cur) > 4) ? out.copy(cur) : out.copy(prev).lerp(cur, rAlpha);
  function draw(dt, simDt) {
    tAll += dt;
    const RP = lerpPos(P._prev, P.pos, _rp);
    // 플레이어: 부드러운 회전(지수 감쇠), 달리기 클립 속도 = 실제 속도 / 클립 보폭 (발 미끄러짐 없음)
    person.root.position.set(RP.x, P.y || 0, RP.z);
    const da = angDiff(modelFace, P.face), turn = da * (1 - Math.exp(-(P.act || P.dodgeT > 0 ? 26 : 14) * simDt));
    modelFace += turn; turnRate += ((simDt > 0 ? turn / simDt : 0) - turnRate) * 0.2;
    person.root.rotation.y = modelFace;
    const spd = Math.hypot(P.vel.x, P.vel.z);
    const moving = spd > 0.4 && !P.act && P.dodgeT <= 0 && !P.dead;
    const loco = moving && MV.walk && spd < L.move * 0.5 && anim.has(MV.walk) ? MV.walk : MV.run, stride = loco === MV.run ? runStride : walkStride;
    if (!P.dead) anim.setBase(moving ? loco : IDLE, moving ? clamp(spd / stride, 0.55, 1.8) : 1, moving ? 0.18 : 0.22);
    // 무기 궤적: 실제 손끝(무기 끝) 경로를 따라 quarks 'trail' 입자를 깐다 → 휘두름마다 모양이 다르다
    const ac = P.act;
    if (wTip && ac && (ac.kind === 'basic' || ac.kind === 'q')) {
      const w0 = ac.hitAt - Math.min(0.2, ac.hitAt * 0.75), w1 = ac.hitAt + 0.07;
      if (ac.t >= w0 && ac.t <= w1) {
        wTip.getWorldPosition(_tp); if (hand) hand.getWorldPosition(_hp); else _hp.copy(_tp);
        const prev = ac._tp, n = prev ? 3 : 1, big = heavyW ? 1.25 : 0.9;
        for (let i = 0; i < n; i++) {
          const p = prev ? prev.clone().lerp(_tp, (i + 1) / n) : _tp.clone();
          fx.spawnFx('trail', p, 1, { exact: true, color: trailCol, size: big });
          fx.spawnFx('trail', p.lerp(_hp, 0.45), 1, { exact: true, color: trailCol, size: big * 0.7 });
        }
        ac._tp = (ac._tp || v3()).copy(_tp);
      }
    }
    if (P.act?.charge && wTip) { wTip.getWorldPosition(_v); P.act.charge.move(_v.clone()); }
    // 달릴 때 앞으로 기울기 + 방향을 틀 때 안쪽으로 기울기
    P.lean += ((moving ? 0.08 * spd / L.move : 0) - P.lean) * (1 - Math.exp(-8 * simDt));
    person.root.rotation.x = P.lean; person.root.rotation.z = moving ? clamp(-turnRate * 0.02, -0.14, 0.14) : 0;
    anim.update(simDt);
    if (wTip) { wTip.getWorldPosition(_v); aura?.move(_v.clone()); gemAura?.move(_v.clone()); }
    legAura?.move(P.pos.clone().setY(0.1));
    pLight.position.set(P.pos.x, 2.6, P.pos.z + 0.6);
    { const g = moodNow(); setGrade(grade, g, Math.min(1, dt * 1.5)); if (bloom.enabled && g.bloom != null) { bloomN += (Math.min(BLOOM_MAX, g.bloom * 0.6) - bloomN) * Math.min(1, dt * 1.5); bloom.strength = bloomN; }
      if (env && g.night != null) pLight.intensity = g.night * 5.5;   // 밤: 주인공 주변 따뜻한 등불빛
      for (const d of dusts) d.userData.tick(dt, P.pos);
      level.tick?.(dt, P.pos); }
    for (const e of enemies) {
      if (e.gone) continue;
      const m = e.m;
      { const q = lerpPos(e._prev, e.pos, _ep); m.root.position.x = q.x; m.root.position.z = q.z; }
      if (e.air) { e.air.t += simDt; const y = e.air.v * e.air.t - 9 * e.air.t * e.air.t; if (y <= 0 && e.air.t > 0.05) { e.air = null; m.root.position.y = 0; fx.spawnFx('dustPuff', e.pos.clone().setY(0.1), 5, { exact: true, color: '#9a8a7a', size: 1.4 }); if (!e.dead) shake(0.06); } else m.root.position.y = Math.max(0, y); }
      if (e.dead && e.tilt != null && e.tilt < 1) { e.tilt = Math.min(1, e.tilt + simDt * 3); m.root.rotation.x = -Math.sin(e.tilt * Math.PI / 2) * 0.35; }
      if (!e.dead) m.root.rotation.y += angDiff(m.root.rotation.y, e.face) * (1 - Math.exp(-12 * simDt));
      e.flash = Math.max(0, e.flash - dt * 8);
      const fl = e.flash * 0.75, base = e.phase === 2 ? 0.35 : 0;
      for (const mt of m.mats) { if (fl > 0.01) mt.emissive.setRGB(fl, fl * 0.95, fl * 0.85); else if (e.st.freeze > 0) mt.emissive.set('#3a6aa0'); else if (e.st.burn) mt.emissive.set('#40140a'); else if (e.st.vuln > 0) mt.emissive.set('#0a3010'); else mt.emissive.setRGB(base * 0.35, base * 0.1, base * 0.6); }
      if (mouse.hover === e && !e.dead) for (const mt of m.mats) mt.emissive.offsetHSL(0, 0, 0.08);
      if (!e.frozen && e.state !== 'dormant' || e.an.busy) e.an.update(simDt * (e.st.slow > 0 ? 0.6 : 1));
      else if (!e._posed) { e.an.update(0.01); e._posed = true; }
      m.tick?.(simDt, e);   // 도감 몬스터 절차 애니 (말랑·깡총·떠다니기)
      e.headPos.copy(e.pos).setY((e.def.barH || 2.05) * e.scale);
      if (e.breakable && e.shake > 0) { e.shake = Math.max(0, e.shake - dt * 5); m.root.position.x += Math.sin(tAll * 70) * 0.07 * e.shake; m.root.scale.setScalar(1 - e.shake * 0.06); }
      if (e.aura) e.aura.move(e.pos.clone());
      if (e.sink) { m.root.position.y -= dt * 0.4; if (m.root.position.y < -1.2) { scene.remove(m.root); e.sink = false; e.gone = true; e.aura?.stop(); } }
    }
    for (const p of portals) { p.t += dt; p.ring.rotation.set(Math.PI / 2 + Math.sin(p.t) * 0.1, p.t * 1.5, 0); p.disc.rotation.x = -Math.PI / 2; p.disc.material.opacity = 0.35 + Math.sin(p.t * 4) * 0.12; }
    if ((draw._tl = (draw._tl || 0) - dt) <= 0) {
      draw._tl = 0.4;
      const near = [...level.torches, ...(level.glows || [])].sort((a, b) => a.distanceToSquared(P.pos) - b.distanceToSquared(P.pos)).slice(0, torchLights.length);
      torchLights.forEach((l, i) => { if (near[i]) { l.position.copy(near[i]).add(v3(0, 0.2, 0.3)); l.userData.on = true; } });
    }
    torchLights.forEach((l, i) => { l.intensity = l.userData.on ? 6 + Math.sin(tAll * 11 + i * 2) * 0.9 + Math.sin(tAll * 23 + i) * 0.5 : 0; });
    camZoom += (1 - camZoom) * (1 - Math.exp(-0.6 * dt)); camPunch += (1 - camPunch) * (1 - Math.exp(-6 * dt));
    if (combo.t > 0 && (combo.t -= dt) <= 0) { combo.n = 0; hud.combo(0); }
    const k = 1 - Math.exp(-7 * dt), off = camOff.clone().multiplyScalar(camZoom * camPunch * userZoom * (innerWidth < innerHeight ? 1.3 : 1));
    if (camYaw || camTilt) {   // 휠 버튼 드래그 시점: 같은 거리에서 방위각·고각만 바꾼다
      const r = off.length(), el = clamp(Math.atan2(off.y, Math.hypot(off.x, off.z)) + camTilt, 0.32, 1.35), az = Math.atan2(off.x, off.z) + camYaw;
      off.set(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r);
    }
    camLook.lerp(_ep.copy(RP).setY(0.6), k); camPos.copy(camLook).add(off);
    camKickV.addScaledVector(camKick, -180 * dt).multiplyScalar(Math.exp(-14 * dt)); camKick.addScaledVector(camKickV, dt);
    camera.position.copy(camPos).add(camKick);
    // 충격량(트라우마) 흔들림: 제곱으로 세기 → 큰 타격만 확 흔들리고, 부드러운 진동 + 살짝 기울기(롤)
    let roll = 0;
    if (shakeA > 0.001) {
      const tr = Math.min(1, shakeA / 0.42), a = tr * tr * 0.85, q = tAll * 38;
      camera.position.x += a * (Math.sin(q * 1.0) * 0.6 + Math.sin(q * 2.3 + 1.7) * 0.4);
      camera.position.y += a * 0.7 * (Math.sin(q * 1.3 + 0.5) * 0.6 + Math.sin(q * 2.9 + 2.1) * 0.4);
      roll = tr * tr * 0.045 * Math.sin(q * 0.9 + 0.3);
      shakeA *= Math.exp(-7 * dt);
    }
    camera.lookAt(camLook); if (roll) camera.rotateZ(roll);
    window.__dgCam?.(camera, dt);   // 섞은 판(js25/mix.js): 이름표·숫자보다 먼저 카메라를 바꾼다
    moon.position.set(RP.x + sunOff.x, sunOff.y, RP.z + sunOff.z); moon.target.position.set(RP.x, 0, RP.z);
    if (MAP) {
      MAP.update?.(simDt, MAPAPI, dt);
      for (const it of level.interact || []) {   // 이름표 (NPC·가게·문)
        if (!it.tag) continue;
        if (!it.el) it.el = hud.lootLabel(it.tag, 'tag ' + (it.cls || ''));
        const s = project(_lp.copy(it.pos).setY((it.h || 1.9) + 0.35));
        it.el.style.display = s.vis && !it.off ? '' : 'none';
        it.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
        it.el.classList.toggle('hov', mouse.hoverIt === it || P.use === it);
      }
    }
    fx.update(simDt);
    hud.vitals(P, L); hud.cooldowns(cds, P, L);
    hud.frame(dt, project, enemies, loots);
    hud.minimap(level, P, enemies, loots, portals);
    if (MAP?.roomInfo) { if ((draw._ri = (draw._ri || 0) - dt) <= 0) { draw._ri = 0.5; hud.room(...MAP.roomInfo(MAPAPI)); } }
    else { const R = RM[curRoom]; const left = enemies.filter(e => !e.dead && e.room === curRoom).length;
    hud.room(R ? R.name : '', R?.boss ? (bossKilled ? '정복! 포탈로 귀환' : '두목의 방') : left ? `남은 적 ${left}` : '정리 완료'); }
    if (bossE && !bossE.dead && bossE.state !== 'dormant' && bossE.state !== 'patrol') hud.boss(bossE); else if (MAP && bossE) hud.boss(null);
    window.__dgCamHook?.(camera, person, scene);   // 디버그: 애니 검수용 근접 카메라
    composer.render();
  }

  /* ---------- 루프 ---------- */
  let rAlpha = 1, last = performance.now(), acc = 0, raf = 0, fpsA = 0, fpsN = 0;
  const stats = { frames: 0, t0: performance.now(), drawMs: 0 };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    stats.frames++; fpsA += dt; fpsN++;
    let simDt = dt * (window.__dgTS ?? 1);   // __dgTS: 디버그 슬로모션(애니 검수용)
    if (hitStop > 0) { hitStop -= dt; simDt = dt * 0.06; }
    else if (slowmo > 0) { slowmo -= dt; simDt = dt * 0.3; }
    if (hud.modal) simDt = 0;          // 대화창이 떠 있는 동안 멈춤
    acc += simDt;
    let n = 0; while (acc >= DT && n++ < 6) {
      (P._prev ||= v3()).copy(P.pos);
      for (const e of enemies) if (!e.breakable) (e._prev ||= v3()).copy(e.pos);
      step(DT); acc -= DT;
    }
    if (n >= 6) acc = 0;
    rAlpha = simDt > 0 ? Math.min(1, acc / DT) : 1;
    const t0 = performance.now();
    draw(dt, simDt);
    stats.drawMs = stats.drawMs * 0.95 + (performance.now() - t0) * 0.05;
    if (fpsA > 1) { window.__dgFps = fpsN / fpsA; fpsA = 0; fpsN = 0; }
  }

  // 셰이더 미리 준비: 화면 밖이라 숨긴 사람·외곽선·눈비까지 잠깐 보이게 해서 로딩 화면 동안 컴파일
  // (안 하면 처음 화면에 들어오는 순간 0.5~0.9초 멈춘다)
  { const hid = []; scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } });
    try {
      renderer.setRenderTarget(rt);   // 실제로 그리는 곳(후처리 RT, 선형 색공간)과 같은 셰이더 변형으로 컴파일
      await Promise.race([renderer.compileAsync(scene, camera, scene), new Promise(r => setTimeout(r, 6000))]);
      renderer.setRenderTarget(null);
      composer.render(0);   // 그림자 깊이 셰이더 등 나머지는 로딩 화면 뒤에서 한 장 그려서 준비
    }
    catch (e) { console.warn('[dg] shader prewarm', e); }
    finally { for (const o of hid) o.visible = false; } }
  hud.loaded();
  hud.room(RM[0]?.name || '', '');
  Object.assign(MAPAPI, { P, L, enemies, loots, level, scene, camera, fx, hud, person, anim, MV, spawnEnemy, addPortal, portals, killEnemy, hurtEnemy, project, moveTo,
    finish: (k, next) => finish(k, next), get kills() { return kills; }, get loot() { return loot; }, pause: on => { hud.modal = on; } });
  MAP?.ready?.(MAPAPI);
  hud.feed(`⚔️ <b>${L.w ? L.w.name : '낡은 망치'}</b> — 초당 피해 ${G.fmt(Math.round(L.dps))}`);
  raf = requestAnimationFrame(frame);
  window.__dg = { composer, renderer, fx, setLog, person, moveTo, P, L, enemies, loots, level, nav, cds, castSkill, dodge, hurtEnemy, recall, portals, hitLog, rigKind, comboClips, CLIPM, runStride, mouse, refreshEquip, finish: r => finish(r), stats, camera, scene, project,
    kill: () => enemies.forEach(e => !e.dead && killEnemy(e)), tp: (x, z) => { P.pos.set(x, 0, z); P.path = []; P.vel.set(0, 0, 0); }, openGate, aggro, spawn: spawnEnemy, D,
    A: { hurtPlayer, killEnemy, inShape, rebuildHash, canAct, shake, stop, kick, slow: v => { slowmo = Math.max(slowmo, v); }, bossPhase2, moveEnemy, hud, anim } };

  async function askLeave() {
    if (result) return;
    const left = loots.filter(l => !l.picked).length;
    const c = await hud.confirm(`<h3>🌀 대장간으로 돌아갈까요?</h3><p>주운 전리품은 모두 챙겨 갑니다.${left ? `<br><small>바닥에 아직 ${left}개가 남아 있어요</small>` : ''}</p><div class="btns"><button class="btn" data-c="stay">더 둘러본다</button><button class="btn primary" data-c="go">귀환</button></div>`);
    if (c === 'go') finish(bossKilled ? 'won' : 'retreat', MAP ? 'forge' : undefined);
  }
  async function finish(kind, next) {
    if (result) return; result = kind;
    if (MAP) {   // 맵 이동: 결과 화면 없이 바로 (바닥에 떨어진 건 자동으로 챙긴다)
      for (const l of loots) if (!l.picked && l.fly >= 1) pickLoot(l);
      MAP.leave?.(MAPAPI);
      cleanup();
      resolveRun({ next: next || MAP.recallTo || 'forge', kind, kills, loot, items: gotItems, won: kind !== 'lost' });
      return;
    }
    if (kind === 'won') for (const l of loots) if (!l.picked && l.fly >= 1) pickLoot(l);
    if (kind === 'lost') for (const k in loot) loot[k] = Math.floor(loot[k] / 2);
    if (kind === 'won') SFX.fanfare(); else if (kind === 'lost') SFX.sad();
    const items = Object.entries(loot).filter(([, n]) => n > 0);
    await hud.end(`<h3>${kind === 'won' ? '🏆 던전 정복!' : kind === 'retreat' ? '🎒 무사히 돌아왔다' : '😵 간신히 빠져나왔다'}</h3>
      <p>처치 <b>${kills}</b> / ${totalFoes}${bossKilled ? ` · 👑 ${bossE.name} 격파` : ''}</p>
      <div class="lootList">${items.map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} <b>${G.fmt(n)}</b></span>`).join('')}${gotItems.length ? gotItems.map(it => `<span>${it.icon || '🎁'} ${it.name || it.id}</span>`).join('') : ''}${!items.length && !gotItems.length ? '<small>건진 게 없다</small>' : ''}</div>
      ${kind === 'lost' ? '<p><small>쓰러져 돌아오면 전리품의 절반을 잃습니다</small></p>' : ''}
      <div class="btns"><button class="btn primary" data-c="ok">대장간으로</button></div>`);
    cleanup();
    resolveRun({ won: kind !== 'lost', kills, loot, boss: bossKilled, bossName: bossKilled ? bossE.name : '', retreat: kind === 'retreat', items: gotItems });
  }
  function cleanup() {
    cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey); removeEventListener('resize', resize); removeEventListener('wheel', onWheel);
    if (typeof offEquip === 'function') offEquip();
    aura?.stop(); gemAura?.stop(); legAura?.stop();
    for (const p of portals) p.loops.forEach(l => l.stop());
    for (const it of level.interact || []) it.el = null;
    fx.dispose(); nav.dispose(); composer.dispose?.(); rt.dispose(); level.dispose?.();
    scene.traverse(o => { if (o.isMesh && o.geometry && !o.isSkinnedMesh) o.geometry.dispose(); });
    // GPU 정리: 던전 장면의 재질·텍스처·뼈 텍스처도 해제 (왕복마다 텍스처 ~110장씩 쌓이던 누수)
    // 풀로 돌아가는 플레이어 VRM은 제외. 캐시된 텍스처는 dispose 후 다음에 쓰일 때 다시 올라감
    const keep = new Set(); person.root.traverse(o => keep.add(o));
    const seen = new Set();
    scene.traverse(o => {
      if (keep.has(o) || !o.material) return;
      if (o.isSkinnedMesh) { o.skeleton?.boneTexture?.dispose(); o.geometry?.dispose(); }
      for (const m of [].concat(o.material)) {
        if (seen.has(m)) continue; seen.add(m);
        for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u?.value)]) if (v?.isTexture && !v.isRenderTargetTexture && !seen.has(v)) { seen.add(v); v.dispose(); }
        m.dispose();
      }
    });
    hud.dispose();
    scene.remove(person.root);   // VRM 을 풀로 돌려보냄 (다음 맵·던전에서 다시 씀)
    document.body.classList.remove('dg');
    W.mg = false;
    window.dispatchEvent(new Event('resize'));
    popScene(MUSIC);
    delete window.__dg;
  }
  return done;
}
