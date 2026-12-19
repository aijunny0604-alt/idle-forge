/* 이펙트 엔진 — three.quarks(MIT) 파티클 시스템 기반
   - 텍스처: three.quarks 예제 툰 플립북 아틀라스(MIT) + Kenney Particle Pack(CC0) 아틀라스 → assets/fx/CREDITS.md
   - 효과 종류마다 quarks ParticleSystem 하나(worldSpace)를 만들어 두고, 호출 위치에서 spawn 한다 → 배치 렌더(드로우콜 최소)
   - 메인 장면(FX.*), 행군 미니게임 장면(createFx), 화면 UI 위 오버레이(FXUI.*) 모두 같은 프리셋을 공유
   - 공개 API(FX.sparks/ember/smoke/steam/splash/hearts/coins/sparkleAround/burst/dust/zzz, emit, initFx, updateFx)는 그대로 */
import * as THREE from 'three';
import {
  BatchedRenderer, ParticleSystem, RenderMode, ConstantValue, IntervalValue, ConstantColor, Gradient, PiecewiseBezier, Bezier,
  ColorOverLife, SizeOverLife, ApplyForce, SpeedOverLife, Noise, FrameOverLife, RotationOverLife, Rotation3DOverLife,
  ConeEmitter, SphereEmitter, PointEmitter, CircleEmitter, AxisAngleGenerator, RandomQuatGenerator,
} from '../vendor/three.quarks/three.quarks.module.js';
import { SPR } from './toon.js';
import { QUALITY, screenFlash } from './post.js';

const R = (a, b) => a + Math.random() * (b - a);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

/* ---------- 텍스처 ---------- */
const loader = new THREE.TextureLoader();
const TEXSRC = { q1: 'assets/fx/quarks_toon1.webp', q2: 'assets/fx/quarks_toon2.webp', k: 'assets/fx/kenney_fx.webp' };
const TILES = { q1: 10, q2: 10, k: 4 };
/* Kenney 아틀라스(4×4) 칸 번호 — tools/build_fx_atlas.py 와 같은 순서 */
const K = { spark: 0, star: 1, flare: 2, light: 3, trace: 4, flame: 5, flame2: 6, fire: 7, smoke: 8, smoke2: 9, magic: 10, ring: 11, twirl: 12, dirt: 13, slash: 14, muzzle: 15 };
function texFor(key, linear) {
  const t = loader.load(TEXSRC[key]);
  t.colorSpace = linear ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2;
  return t;
}

/* ---------- 곡선·색 도우미 ---------- */
const bz = (a, b, c, d) => new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]);
const lin = (a, b) => bz(a, a + (b - a) / 3, a + (b - a) * 2 / 3, b);
const frames = (a, b) => new FrameOverLife(lin(a, b + 0.99));
const iv = (x, k = 1) => Array.isArray(x) ? new IntervalValue(x[0] * k, x[1] * k) : new ConstantValue(x * k);

/* ---------- 효과 프리셋 (k = 크기 배율: 메인 1, UI 오버레이는 px 환산) ----------
   tex: 아틀라스 · tile/anim: 칸 · blend: 'add'|'normal' · mode: billboard|stretch|flat|vertical|mesh */
function PRESETS(C) {
  const G = C.grad, k = C.k, up = (m) => new ApplyForce(v3(0, -1, 0), new ConstantValue(m * k));
  return {
    // 망치 불똥: 속도 방향으로 늘어나는 선, 백열 → 주황 → 붉게 식음
    spark: { tex: 'k', tile: K.light, blend: 'add', mode: 'stretch', stretch: [1.1, 1], life: [0.25, 0.7], speed: [2.0, 5.2], size: [0.035, 0.065],
      shape: () => new ConeEmitter({ radius: 0.04 * k, angle: 1.05 }),
      beh: () => [up(9), new ColorOverLife(G([['#ffffff', 0], ['#fff1a8', 0.15], ['#ffb03a', 0.45], ['#ff5a14', 0.8], ['#a01e00', 1]], [[1, 0], [1, 0.7], [0, 1]])), new SizeOverLife(bz(1, 1, 0.8, 0.2)), new SpeedOverLife(bz(1, 0.8, 0.6, 0.45))] },
    // 떠오르는 불티
    ember: { tex: 'k', tile: K.light, blend: 'add', life: [1.0, 2.2], speed: [0.25, 0.8], size: [0.035, 0.07],
      shape: () => new ConeEmitter({ radius: 0.28 * k, angle: 0.35 }),
      beh: () => [new Noise(new ConstantValue(1.6), new ConstantValue(0.9 * k), new ConstantValue(0.6), new ConstantValue(0)), new ColorOverLife(G([['#fff2b0', 0], ['#ffa040', 0.3], ['#ff4a10', 1]], [[0, 0], [1, 0.12], [1, 0.6], [0, 1]])), new SizeOverLife(bz(1, 0.9, 0.6, 0.2))] },
    // 은은한 섬광(가산)
    glow: { tex: 'k', tile: K.light, blend: 'add', life: [0.16, 0.22], speed: 0, size: 1, order: 2,
      beh: () => [new SizeOverLife(bz(0.55, 1.1, 1.25, 1.3)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [0.6, 0.35], [0, 1]]))] },
    flare: { tex: 'k', tile: K.flare, blend: 'add', life: [0.22, 0.3], speed: 0, size: 1, order: 2, rot: [0, TAU],
      beh: () => [new SizeOverLife(bz(0.4, 1.2, 1.1, 0.9)), new RotationOverLife(new ConstantValue(1.5)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [0.8, 0.4], [0, 1]]))] },
    // 툰 임팩트 별(플립북) · 가시 폭발 · 고리
    star: { tex: 'q2', blend: 'add', life: [0.28, 0.34], speed: 0, size: 1, order: 3, rot: [0, TAU],
      beh: () => [frames(71, 78), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.7], [0, 1]]))] },
    spikes: { tex: 'q1', blend: 'add', life: [0.38, 0.45], speed: 0, size: 1, order: 3, rot: [0, TAU],
      beh: () => [frames(82, 89), new SizeOverLife(bz(0.7, 1, 1.1, 1.2)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.75], [0, 1]]))] },
    ring: { tex: 'q1', blend: 'add', life: [0.42, 0.5], speed: 0, size: 1, order: 2,
      beh: () => [frames(10, 18), new SizeOverLife(bz(0.25, 0.9, 1.15, 1.3)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [0.9, 0.6], [0, 1]]))] },
    ringFlat: { tex: 'q1', blend: 'add', mode: 'flat', life: [0.5, 0.6], speed: 0, size: 1, order: 1,
      beh: () => [frames(10, 18), new SizeOverLife(bz(0.2, 0.9, 1.2, 1.35)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [0.9, 0.6], [0, 1]]))] },
    ringJag: { tex: 'q1', blend: 'add', life: [0.5, 0.55], speed: 0, size: 1, order: 2, rot: [0, TAU],
      beh: () => [frames(73, 81), new SizeOverLife(bz(0.4, 1, 1.15, 1.25)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    // 베기 초승달(플립북)
    slash: { tex: 'q1', blend: 'add', life: [0.26, 0.3], speed: 0, size: 1, order: 3,
      beh: () => [frames(37, 45), new SizeOverLife(bz(0.85, 1.05, 1.1, 1.12)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    // 툰 연기 뭉치(음영 있는 구름 → 흩어짐)
    puff: { tex: 'q1', blend: 'normal', life: [0.8, 1.2], speed: [0.25, 0.7], size: [0.4, 0.62], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.12 * k, angle: 0.5 }),
      beh: () => [frames(28, 36), new SizeOverLife(bz(0.55, 0.95, 1.1, 1.2)), new SpeedOverLife(bz(1, 0.5, 0.3, 0.2)), new RotationOverLife(new IntervalValue(-0.6, 0.6)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0.95, 0], [0.9, 0.7], [0, 1]]))] },
    // 발밑 먼지·돌가루(동그란 툰 공 → 깎여 사라짐)
    dustPuff: { tex: 'q1', blend: 'normal', life: [0.45, 0.65], speed: [0.3, 0.9], size: [0.14, 0.24], rot: [0, TAU],
      shape: () => new CircleEmitter({ radius: 0.12 * k, thickness: 1 }),
      beh: () => [frames(19, 27), new SizeOverLife(bz(0.6, 1, 1.1, 1.1)), new SpeedOverLife(bz(1, 0.3, 0.1, 0)), up(-0.6), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0.95, 0], [0.9, 0.6], [0, 1]]))] },
    // 꽃구름 펑(파괴·변신)
    poof: { tex: 'q1', blend: 'normal', life: [0.6, 0.8], speed: [0.6, 1.4], size: [0.45, 0.7], rot: [0, TAU], order: 1,
      shape: () => new SphereEmitter({ radius: 0.15 * k }),
      beh: () => [frames(46, 54), new SizeOverLife(bz(0.5, 1, 1.15, 1.2)), new SpeedOverLife(bz(1, 0.3, 0.1, 0)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    // 김(하얀 구름 뭉치 + 부드러운 연무)
    steamPuff: { tex: 'q1', blend: 'normal', life: [0.8, 1.3], speed: [1.0, 2.2], size: [0.3, 0.5], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.22 * k, angle: 0.45 }),
      beh: () => [frames(46, 54), new SizeOverLife(bz(0.5, 1, 1.25, 1.4)), new SpeedOverLife(bz(1, 0.35, 0.2, 0.15)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0.95, 0], [0.85, 0.65], [0, 1]]))] },
    mist: { tex: 'k', tile: K.smoke, blend: 'normal', life: [1.4, 2.4], speed: [0.3, 0.8], size: [0.5, 0.9], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.2 * k, angle: 0.4 }),
      beh: () => [new SizeOverLife(bz(0.4, 1, 1.4, 1.8)), new RotationOverLife(new IntervalValue(-0.4, 0.4)), new SpeedOverLife(bz(1, 0.6, 0.4, 0.3)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0, 0], [0.5, 0.15], [0.3, 0.6], [0, 1]]))] },
    // 화덕 연기: 부드럽게 번지며 커지고 서서히 옅어짐 (툰 구름 도장 대신)
    smokeSoft: { tex: 'k', tile: K.smoke, blend: 'normal', life: [2.4, 3.6], speed: [0.22, 0.42], size: [0.35, 0.55], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.12 * k, angle: 0.22 }),
      beh: () => [new SizeOverLife(bz(0.45, 1.1, 1.9, 2.6)), new RotationOverLife(new IntervalValue(-0.35, 0.35)), new SpeedOverLife(bz(1, 0.8, 0.6, 0.5)),
        new Noise(new ConstantValue(0.35), new ConstantValue(0.12 * k), new ConstantValue(0.2), new ConstantValue(0)),
        new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0, 0], [0.32, 0.18], [0.2, 0.55], [0, 1]]))] },
    // 물방울
    drop: { tex: 'q2', blend: 'normal', life: [0.45, 0.75], speed: [1.6, 3.2], size: [0.09, 0.15], tileRange: [36, 45],
      shape: () => new ConeEmitter({ radius: 0.15 * k, angle: 0.7 }),
      beh: () => [up(9), new SizeOverLife(bz(1, 1, 0.8, 0.4))] },
    // 반짝이(별 모양 십자 빛)
    twinkle: { tex: 'k', tile: K.star, blend: 'add', life: [0.5, 1.0], speed: [0.02, 0.2], size: [0.1, 0.2], rot: [0, TAU],
      shape: () => new SphereEmitter({ radius: 0.4 * k }),
      beh: () => [new SizeOverLife(bz(0, 1.25, 1.1, 0)), new RotationOverLife(new IntervalValue(-2, 2)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 1]]))] },
    glint: { tex: 'k', tile: K.spark, blend: 'add', life: [0.35, 0.55], speed: 0, size: [0.2, 0.32], rot: [0, 0.4], order: 3,
      beh: () => [new SizeOverLife(bz(0, 1.3, 1, 0)), new RotationOverLife(new ConstantValue(1.2))] },
    // 축하 폭발용 별 불꽃(늘어나는 빛줄기)
    streak: { tex: 'k', tile: K.light, blend: 'add', mode: 'stretch', stretch: [0.8, 1.5], life: [0.6, 1.1], speed: [2.5, 5.5], size: [0.05, 0.08],
      shape: () => new SphereEmitter({ radius: 0.05 * k }),
      beh: () => [up(2.5), new SpeedOverLife(bz(1, 0.45, 0.2, 0.1)), new SizeOverLife(bz(1, 1, 0.7, 0)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.6], [0, 1]]))] },
    // 마법 기운(룬·강화)
    magic: { tex: 'k', tile: K.magic, blend: 'add', life: [0.6, 1.0], speed: [0.3, 0.9], size: [0.3, 0.5], rot: [0, TAU],
      shape: () => new SphereEmitter({ radius: 0.25 * k }),
      beh: () => [new SizeOverLife(bz(0.3, 1, 1, 0.6)), new RotationOverLife(new IntervalValue(-3, 3)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0, 0], [1, 0.2], [0, 1]]))] },
    zap: { tex: 'q1', blend: 'add', life: [0.22, 0.3], speed: 0, size: [0.5, 0.7], rot: [0, TAU], order: 3,
      beh: () => [frames(64, 72), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 1]]))] },
    // 오라: 위로 피어오르는 불꽃 결(세로 빌보드)
    auraFlame: { tex: 'k', tile: K.flame, blend: 'add', mode: 'vertical', life: [0.7, 1.1], speed: [0.5, 1.1], size: [0.35, 0.6],
      shape: () => new ConeEmitter({ radius: 0.42 * k, thickness: 0.35, angle: 0.12 }),
      beh: () => [new SizeOverLife(bz(0.4, 1, 0.9, 0.3)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0, 0], [0.75, 0.2], [0.4, 0.6], [0, 1]]))] },
    // 화덕 불길(가산 플레임, 화덕 메쉬 위에 얹음)
    fire: { tex: 'k', tile: K.fire, blend: 'add', life: [0.35, 0.6], speed: [0.6, 1.2], size: [0.35, 0.55], rot: [-0.3, 0.3],
      shape: () => new ConeEmitter({ radius: 0.22 * k, angle: 0.25 }),
      beh: () => [new SizeOverLife(bz(0.6, 1, 0.8, 0.2)), new ColorOverLife(G([['#fff0b0', 0], ['#ffb040', 0.3], ['#ff5010', 0.7], ['#801000', 1]], [[0, 0], [0.55, 0.15], [0.35, 0.6], [0, 1]]))] },
    // 떠다니는 먼지 티끌(빛줄기 속)
    mote: { tex: 'k', tile: K.light, blend: 'add', life: [4, 7], speed: [0.01, 0.05], size: [0.02, 0.04],
      shape: () => new SphereEmitter({ radius: 0.05 * k }),
      beh: () => [new Noise(new ConstantValue(0.4), new ConstantValue(0.15 * k), new ConstantValue(0.3), new ConstantValue(0)), new ColorOverLife(G([['#fff2d0', 0], ['#fff2d0', 1]], [[0, 0], [0.7, 0.2], [0.7, 0.8], [0, 1]]))] },
    // 바위 파편(회색 덩어리 플립북 → 깎임)
    debris: { tex: 'q2', blend: 'normal', life: [0.45, 0.75], speed: [2, 4.2], size: [0.08, 0.16], rot: [0, TAU],
      shape: () => new ConeEmitter({ radius: 0.1 * k, angle: 1.1 }),
      beh: () => [frames(79, 87), up(11), new RotationOverLife(new IntervalValue(-8, 8))] },
    // 캔버스 텍스처 그대로 쓰는 것들
    heart: { tex: 'heart', blend: 'normal', life: [1.0, 1.6], speed: [0.5, 1.0], size: [0.17, 0.23], rot: [-0.3, 0.3],
      shape: () => new ConeEmitter({ radius: 0.2 * k, angle: 0.45 }),
      beh: () => [new SizeOverLife(bz(0, 1.5, 1.1, 1)), new SpeedOverLife(bz(1, 0.6, 0.4, 0.3)), new Noise(new ConstantValue(1.2), new ConstantValue(0.3 * k), new ConstantValue(0.4), new ConstantValue(0.6)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[1, 0], [1, 0.75], [0, 1]]))] },
    zzz: { tex: 'z', blend: 'normal', life: 2.2, speed: [0.22, 0.3], size: 0.12, rot: [-0.2, 0.2],
      shape: () => new ConeEmitter({ radius: 0.01, angle: 0.2 }),
      beh: () => [new SizeOverLife(bz(0.3, 0.8, 1.1, 1.2)), new Noise(new ConstantValue(0.8), new ConstantValue(0.15 * k), new ConstantValue(0.5), new ConstantValue(0.4)), new ColorOverLife(G([['#ffffff', 0], ['#ffffff', 1]], [[0, 0], [1, 0.15], [1, 0.7], [0, 1]]))] },
    // 3D로 회전하며 튀는 금화(메쉬 파티클)
    coin: { tex: 'coin', blend: 'normal', mode: 'mesh', life: [0.8, 1.2], speed: [2.2, 3.8], size: [0.17, 0.21],
      shape: () => new ConeEmitter({ radius: 0.1 * k, angle: 0.55 }),
      beh: () => [up(9), new Rotation3DOverLife(new AxisAngleGenerator(v3(0.6, 1, 0.2).normalize(), new IntervalValue(8, 16)))] },
  };
}

/* ---------- 이펙트 월드 (장면 하나당 하나) ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
const _upQ = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), -Math.PI / 2);   // quarks 원뿔은 +Z → +Y로 세운다
const _zAxis = v3(0, 0, 1);
class FxWorld {
  /** @param {THREE.Scene} scene @param {{linear?:boolean,k?:number,flat?:boolean}} o */
  constructor(scene, o = {}) {
    this.scene = scene; this.linear = o.linear !== false; this.k = o.k ?? 1; this.flat = o.flat !== false;
    this.batch = new BatchedRenderer(); this.batch.renderOrder = 10; scene.add(this.batch);
    this.sys = {}; this.tex = {}; this.mats = new Map(); this.meshes = []; this.lights = [];
    this.defs = PRESETS(this);
  }
  col(c) { const x = new THREE.Color(); x.setStyle(c, this.linear ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace); return x; }
  v4(c, a = 1) { const x = this.col(c); return new THREE.Vector4(x.r, x.g, x.b, a); }
  grad = (stops, alpha) => new Gradient(stops.map(([c, t]) => { const x = this.col(c); return [v3(x.r, x.g, x.b), t]; }), alpha);
  texture(key) {
    if (this.tex[key]) return this.tex[key];
    let t;
    if (key === 'heart' || key === 'z' || key === 'coin') { t = SPR[key].clone(); t.colorSpace = this.linear ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; }
    else t = texFor(key, this.linear);
    return (this.tex[key] = t);
  }
  material(tex, blend) {
    const key = tex + blend;
    if (!this.mats.has(key)) this.mats.set(key, new THREE.MeshBasicMaterial({ map: this.texture(tex), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    return this.mats.get(key);
  }
  get(name) {
    if (this.sys[name]) return this.sys[name];
    const d = this.defs[name], k = this.k;
    const mode = { stretch: RenderMode.StretchedBillBoard, flat: this.flat ? RenderMode.HorizontalBillBoard : RenderMode.BillBoard, vertical: this.flat ? RenderMode.VerticalBillBoard : RenderMode.BillBoard, mesh: RenderMode.Mesh }[d.mode] ?? RenderMode.BillBoard;
    const tiles = TILES[d.tex] || 1;
    const ps = new ParticleSystem({
      looping: true, duration: 1, worldSpace: true, autoDestroy: false,
      shape: d.shape ? d.shape() : new PointEmitter(),
      startLife: iv(d.life), startSpeed: iv(d.speed, k), startSize: iv(d.size, k),
      startRotation: mode === RenderMode.Mesh ? new RandomQuatGenerator() : iv(d.rot ?? 0),
      startColor: new ConstantColor(new THREE.Vector4(1, 1, 1, 1)),
      emissionOverTime: new ConstantValue(0),
      material: this.material(d.tex, d.blend), renderMode: mode, renderOrder: d.order ?? 0,
      uTileCount: tiles, vTileCount: tiles,
      startTileIndex: d.tileRange ? new IntervalValue(d.tileRange[0], d.tileRange[1] + 0.99) : new ConstantValue(d.tile ?? 0),
      rendererEmitterSettings: d.mode === 'stretch' ? { speedFactor: d.stretch[0], lengthFactor: d.stretch[1] } : undefined,
      instancingGeometry: d.mode === 'mesh' ? COIN_GEO() : undefined,
      behaviors: d.beh(),
    });
    ps.emitter.name = 'fx:' + name;
    this.scene.add(ps.emitter); this.batch.addSystem(ps);
    ps._base = { speed: ps.startSpeed, size: ps.startSize, life: ps.startLife, rot: ps.startRotation };
    return (this.sys[name] = ps);
  }
  /** 효과 하나를 pos에 n개 뿜는다.
   *  o: { color, alpha, speed(배율), size(배율), life(배율), radius, dir(Vector3: 원뿔 방향), rot(고정 회전) } */
  spawn(name, pos, n = 1, o = {}) {
    if (!this.defs[name]) return;
    n = o.exact ? n : Math.round(n * (this.ui ? 1 : QUALITY.particles));
    if (n <= 0) return;
    const ps = this.get(name), b = ps._base;
    ps.startColor = new ConstantColor(o.color ? this.v4(o.color, o.alpha ?? 1) : new THREE.Vector4(1, 1, 1, o.alpha ?? 1));
    ps.startSpeed = o.speed != null ? scaleGen(b.speed, o.speed) : b.speed;
    ps.startSize = o.size != null ? scaleGen(b.size, o.size) : b.size;
    ps.startLife = o.life != null ? scaleGen(b.life, o.life) : b.life;
    ps.startRotation = o.rot != null ? new ConstantValue(o.rot) : b.rot;
    const sh = ps.emitterShape, r0 = sh.radius;
    if (o.radius != null && r0 != null) sh.radius = o.radius * this.k;
    if (o.dir) _q.setFromUnitVectors(_zAxis, _p.copy(o.dir).normalize()); else _q.copy(_upQ);
    _m.compose(pos, _q, _s);
    ps.normalMatrix.getNormalMatrix(_m);
    ps.spawn(n, ps.emissionState, _m);
    if (r0 != null) sh.radius = r0;
  }
  /* --- 지속형(오라 등): 독립 시스템을 만들어 붙였다가 stop()으로 끈다 --- */
  loop(name, pos, rate, o = {}) {
    const base = this.get(name);
    const ps = base.clone();
    ps.looping = true; ps.autoDestroy = true;
    ps.emissionOverTime = new ConstantValue(rate * (this.ui ? 1 : QUALITY.particles));
    if (o.color) ps.startColor = new ConstantColor(this.v4(o.color, o.alpha ?? 1));
    if (o.size != null) ps.startSize = scaleGen(base._base.size, o.size);
    if (o.radius != null && ps.emitterShape.radius != null) ps.emitterShape.radius = o.radius * this.k;
    ps.emitter.position.copy(pos); ps.emitter.quaternion.copy(o.dir ? new THREE.Quaternion().setFromUnitVectors(_zAxis, o.dir.clone().normalize()) : _upQ);
    this.scene.add(ps.emitter); this.batch.addSystem(ps);
    return {
      ps, move: p => ps.emitter.position.copy(p),
      rate: r => { ps.emissionOverTime = new ConstantValue(r * (this.ui ? 1 : QUALITY.particles)); },
      stop: () => { ps.emissionOverTime = new ConstantValue(0); ps.endEmit(); },
    };
  }
  /* --- 메쉬 이펙트(빛기둥 등) --- */
  addMesh(mesh, dur, tick) { this.scene.add(mesh); this.meshes.push({ mesh, t: 0, dur, tick }); }
  /* --- 순간 점광원(풀, 개수 고정 → 셰이더 재컴파일 없음) --- */
  initLights(n) {
    for (let i = 0; i < n; i++) { const l = new THREE.PointLight('#ffb050', 0, 5, 2); l.position.set(0, -50, 0); l.userData = { t: 1, dur: 1, i0: 0 }; this.scene.add(l); this.lights.push(l); }
  }
  light(pos, color = '#ffb050', intensity = 8, dur = 0.25, dist = 5) {
    if (!this.lights.length) return;
    const l = this.lights.reduce((a, b) => (b.userData.t / b.userData.dur) > (a.userData.t / a.userData.dur) ? b : a);
    l.position.copy(pos); l.color.set(color); l.distance = dist; l.userData = { t: 0, dur, i0: intensity }; l.intensity = intensity;
  }
  update(dt) {
    this.batch.update(dt);
    for (let i = this.meshes.length - 1; i >= 0; i--) {
      const m = this.meshes[i]; m.t += dt; const k = Math.min(1, m.t / m.dur);
      m.tick(k, dt);
      if (k >= 1) { this.scene.remove(m.mesh); m.mesh.geometry?.dispose(); m.mesh.material?.dispose?.(); this.meshes.splice(i, 1); }
    }
    for (const l of this.lights) {
      const u = l.userData; if (u.t >= u.dur) continue;
      u.t += dt; const k = Math.min(1, u.t / u.dur);
      l.intensity = u.i0 * (1 - k) * (1 - k);
      if (k >= 1) { l.intensity = 0; l.position.y = -50; }
    }
  }
  alive() {
    let n = this.meshes.length;
    for (const ps of this.batch.systemToBatchIndex.keys()) n += ps.particleNum;
    return n;
  }
  dispose() {
    for (const ps of [...this.batch.systemToBatchIndex.keys()]) ps.dispose();
    this.scene.remove(this.batch);
    for (const l of this.lights) this.scene.remove(l);
    for (const m of this.mats.values()) m.dispose();
    for (const t of Object.values(this.tex)) t.dispose();
  }
}
function scaleGen(g, s) {
  if (g instanceof IntervalValue) return new IntervalValue(g.a * s, g.b * s);
  if (g instanceof ConstantValue) return new ConstantValue(g.value * s);
  return g;
}
let coinGeo, pTex;
/** 빛기둥 마스크(가로: 가운데 진하고 가장자리 0 / 세로: 아래 진하고 위로 사라짐) */
function pillarTex() {
  if (pTex) return pTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), im = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const u = Math.abs(x / 63 - 0.5) * 2, v = y / 255;            // v=0 위쪽
    const a = Math.pow(Math.cos(u * Math.PI / 2), 2.2) * Math.pow(v, 1.6) * (0.85 + 0.15 * Math.sin(y * 0.15));
    const i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(im, 0, 0);
  pTex = new THREE.CanvasTexture(c); pTex.colorSpace = THREE.SRGBColorSpace; return pTex;
}
function COIN_GEO() {
  if (!coinGeo) { coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.14, 20); coinGeo.rotateX(Math.PI / 2); }
  return coinGeo;
}

/* ---------- 조합 이펙트 (월드 무관: 메인·행군·UI 공통) ---------- */
const GOLD = '#ffd166';
const C = {
  /** 망치 타격: 섬광 + 불똥 + 툰 별 + 바닥 고리 + 점광원 (power 0~1.5) */
  impact(w, pos, power = 1, color = '#ffb347') {
    w.spawn('glow', pos, 1, { exact: true, size: 0.3 + power * 0.35, color: '#ffe6a8', alpha: 0.8 });
    w.spawn('star', pos, 1, { exact: true, size: 0.35 + power * 0.3, color: '#fff6d0' });
    w.spawn('spark', pos, Math.round(10 + power * 26), { speed: 0.8 + power * 0.4 });
    if (power >= 0.6) w.spawn(w.flat ? 'ringFlat' : 'ring', pos, 1, { exact: true, size: 0.8 + power * 0.7, color, alpha: 0.85 });
    if (power >= 1.2) { w.spawn('spikes', pos, 1, { exact: true, size: 0.6 + power * 0.3, color: '#ffd070', alpha: 0.85 }); w.spawn('ember', pos, 8, { speed: 2.5 }); }
    w.light?.(pos, '#ffa040', 2 + power * 4, 0.2 + power * 0.08, 3);
  },
  /** 등급색 폭발(아이템 공개·등급업·레벨업) */
  burst(w, pos, color = GOLD, n = 40) {
    const p = Math.min(2, n / 40);
    w.spawn('glow', pos, 1, { exact: true, size: 0.5 + p * 0.3, color, alpha: 0.7 });
    w.spawn('flare', pos, 1, { exact: true, size: 0.6 + p * 0.35, color: '#ffffff', alpha: 0.75 });
    w.spawn('streak', pos, Math.round(n * 0.6), { color, speed: 0.8 + p * 0.2 });
    w.spawn('twinkle', pos, Math.round(n * 0.4), { color, radius: 0.5 + p * 0.3, speed: 6 });
    w.spawn('ringJag', pos, 1, { exact: true, size: 0.8 + p * 0.45, color });
    if (n >= 30) w.spawn('spikes', pos, 1, { exact: true, size: 0.6 + p * 0.3, color, alpha: 0.7 });
    w.light?.(pos, color, 2 + p * 2, 0.4, 3.5);
  },
  sparkle(w, pos, color, n = 1, r = 0.4) { w.spawn('twinkle', pos, n, { exact: n <= 2, color, radius: r }); },
  slash(w, pos, color = '#ffffff', size = 1.6, rot = R(-0.6, 0.6)) {
    w.spawn('slash', pos, 1, { exact: true, size, color, rot });
    w.spawn('spark', pos, 10, { color, speed: 0.8, dir: v3(Math.cos(rot), Math.sin(rot), 0.3) });
  },
  hit(w, pos, color = '#ff8a6a', n = 10) {
    w.spawn('star', pos, 1, { exact: true, size: 0.9, color: '#fff2d8' });
    w.spawn('spark', pos, n, { color, speed: 0.8 });
    w.spawn('dustPuff', pos, 2, { exact: true, color: '#e8dcc8', size: 1.8 });
  },
  rockBreak(w, pos, color = '#b9b2a6', gem = false) {
    w.spawn('debris', pos, 10, { color });
    w.spawn('dustPuff', pos, 6, { color: '#d8cbb4', size: 1.6, speed: 2 });
    w.spawn('star', pos, 1, { exact: true, size: 1.0, color: '#fff2d8' });
    if (gem) { w.spawn('twinkle', pos, 12, { color: '#bff4ff', radius: 0.5, speed: 6 }); w.spawn('ringJag', pos, 1, { exact: true, size: 1.4, color: '#9fe8ff' }); }
  },
  shatter(w, pos, color = '#9aa0aa') {
    w.spawn('flare', pos, 1, { exact: true, size: 2.2, color: '#ff6a4a' });
    w.spawn('debris', pos, 22, { color, speed: 1.4, size: 1.3 });
    w.spawn('poof', pos, 6, { color: '#6a5a5a', speed: 1.2 });
    w.spawn('spark', pos, 30, { color: '#ff8a4a', speed: 1.3 });
    w.spawn('zap', pos, 2, { exact: true, color: '#ff5a3a' });
  },
  fizzle(w, pos) { w.spawn('poof', pos, 3, { exact: true, color: '#cfc6bd', size: 0.8, speed: 0.6 }); w.spawn('spark', pos, 6, { speed: 0.4 }); },
  magicUp(w, pos, color = '#9ad8ff') {
    w.spawn('magic', pos, 10, { color }); w.spawn('zap', pos, 2, { exact: true, color }); w.spawn('twinkle', pos, 8, { color, radius: 0.6 });
  },
  shield(w, pos, color = '#7ac8ff') { w.spawn('ring', pos, 1, { exact: true, size: 1.6, color }); w.spawn('twinkle', pos, 6, { color, radius: 0.5 }); },
  coins(w, pos, n = 10) {
    w.spawn('coin', pos, Math.max(3, Math.round(n * 0.7)), { speed: 1 });
    w.spawn('glint', pos, Math.max(1, Math.round(n / 8)), { color: '#ffe9a0' });
    w.spawn('twinkle', pos, Math.round(n * 0.4), { color: GOLD, radius: 0.3 });
  },
  hearts(w, pos, n = 5) { w.spawn('heart', pos, n, { exact: true }); w.spawn('twinkle', pos, Math.ceil(n / 2), { color: '#ff9fc0', radius: 0.35, exact: true }); },
};

/* ---------- 메인 장면 ---------- */
let MAIN = null, scene = null, shakeFn = null, shakeTarget = null;
export function initFx(s) {
  scene = s;
  MAIN = new FxWorld(s, { linear: true });
  MAIN.initLights(QUALITY.lights);
  MAIN.light = MAIN.light.bind(MAIN);
}
/** 장면마다 별도 이펙트 월드(행군 미니게임 등, 컴포저 없이 바로 그리는 렌더러용) */
export function createFx(s, o = {}) {
  const w = new FxWorld(s, { linear: false, ...o });
  if (o.lights) { w.initLights(o.lights); w.light = w.light.bind(w); } else w.light = null;
  const api = { world: w, update: dt => w.update(dt), dispose: () => w.dispose(), spawn: (...a) => w.spawn(...a) };
  for (const [k, f] of Object.entries(C)) api[k] = (...a) => f(w, ...a);
  return api;
}
/** 카메라 흔들림 대상 연결 (world.js의 W.cam) */
export function fxBind({ cam, shake, camera } = {}) { shakeTarget = cam || null; shakeFn = shake || null; if (MAIN && camera) MAIN.camRef = camera; }
export function updateFx(dt) {
  if (!MAIN) return;
  MAIN.update(dt);
  // 모션 줄이기: 기존 흔들림까지 약하게
  if (QUALITY.reduceMotion && shakeTarget && shakeTarget.shake > 0.02) shakeTarget.shake = 0.02;
}

/* 구버전 호환: 단일 파티클 직접 뿜기 { tex, pos, vel, grav, life, size, size2, color, blend, spin, drag, fadeIn, alpha } */
const LEGACY = {
  type: 'LegacyMotion',
  initialize() {}, frameUpdate() {}, reset() {}, clone() { return LEGACY; }, toJSON() { return { type: 'LegacyMotion' }; },
  update(p, dt) {
    const L = p._lg; if (!L) return;
    p.velocity.y -= L.grav * dt;
    if (L.drag) p.velocity.multiplyScalar(Math.max(0, 1 - L.drag * dt));
    const k = p.age / p.life;
    p.size = L.s0 + (L.s1 - L.s0) * k;
    p.rotation += L.spin * dt;
    const fi = L.fadeIn ? Math.min(1, k / L.fadeIn) : 1;
    p.color.w = L.alpha * fi * Math.min(1, (1 - k) / 0.4);
  },
};
const legacySys = new Map();
export function emit(o) {
  if (!MAIN) return;
  const tex = o.tex || SPR.soft, blend = o.blend ?? THREE.AdditiveBlending, key = tex.uuid + blend;
  let ps = legacySys.get(key);
  if (!ps) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: blend });
    ps = new ParticleSystem({ looping: true, duration: 1, worldSpace: true, shape: new PointEmitter(), startLife: new ConstantValue(1), startSpeed: new ConstantValue(0), startSize: new ConstantValue(0.1), startColor: new ConstantColor(new THREE.Vector4(1, 1, 1, 1)), emissionOverTime: new ConstantValue(0), material: mat, renderMode: RenderMode.BillBoard, behaviors: [LEGACY] });
    scene.add(ps.emitter); MAIN.batch.addSystem(ps); legacySys.set(key, ps);
  }
  _m.identity(); ps.spawn(1, ps.emissionState, _m);
  const p = ps.particles[ps.particleNum - 1], c = MAIN.col(o.color || '#ffffff');
  p.position.copy(o.pos); p.velocity.copy(o.vel || _p.set(0, 0, 0));
  p.life = o.life ?? 1; p.age = 0; p.rotation = o.rot ?? 0;
  p.startColor.set(c.r, c.g, c.b, o.alpha ?? 1); p.color.copy(p.startColor);
  p._lg = { grav: o.grav ?? 0, drag: o.drag ?? 0, s0: o.size ?? 0.1, s1: o.size2 ?? o.size ?? 0.1, fadeIn: o.fadeIn ?? 0, alpha: o.alpha ?? 1, spin: o.spin ?? 0 };
  p.size = p.startSize = p._lg.s0;
  return p;
}

/* ---------- 공개 API (기존 이름·인자 그대로 + 새 도우미) ---------- */
const M = (f) => (...a) => { if (MAIN) return f(MAIN, ...a); };
export const FX = {
  sparks: M((w, pos, n = 18, power = 1) => {
    const p = Math.min(1.6, (n / 30) * power);
    C.impact(w, pos, p);
  }),
  ember: M((w, pos) => w.spawn('ember', pos, 1, { exact: true })),
  smoke: M((w, pos, n = 1, color = '#d8d0c8') => { w.spawn('smokeSoft', pos, n, { exact: true, color }); }),
  steam: M((w, pos) => {
    w.spawn('steamPuff', pos, 9, { color: '#ffffff' });
    w.spawn('mist', pos, 10, { color: '#ffffff', speed: 2.2, size: 1.2 });
    w.spawn(w.flat ? 'ringFlat' : 'ring', pos, 1, { exact: true, size: 1.6, color: '#e8f8ff', alpha: 0.6 });
  }),
  splash: M((w, pos) => {   // 담금질 물 튐: 작게(김과 함께 화면을 덮지 않게)
    w.spawn('drop', pos, 7, { color: '#cdeeff', size: 0.7, speed: 0.6 });
    w.spawn('ringFlat', pos, 1, { exact: true, size: 0.55, color: '#bfeaff', alpha: 0.55 });
  }),
  /** 담금질 김: 쇠가 들어간 자리에서 한 번 '칙' 하고 오르는 작은 구름 + 남는 가는 김 (화면을 덮지 않게) */
  quenchSteam: M((w, pos) => {
    w.spawn('steamPuff', pos, 6, { color: '#ffffff', size: 0.5, speed: 0.5, alpha: 0.85 });
    w.spawn('mist', pos, 3, { color: '#ffffff', speed: 0.5, size: 0.45, alpha: 0.45 });
  }),
  hearts: M((w, pos, n = 5) => C.hearts(w, pos, n)),
  coins: M((w, pos, n = 10) => C.coins(w, pos, n)),
  sparkleAround: M((w, pos, color, n = 1, r = 0.4) => C.sparkle(w, pos, color, n, r)),
  burst: M((w, pos, color, n = 40) => C.burst(w, pos, color, n)),
  dust: M((w, pos) => w.spawn('mote', pos, 1, { exact: true })),
  zzz: M((w, pos) => w.spawn('zzz', pos, 1, { exact: true })),
  /* --- 새 도우미 --- */
  impact: M((w, pos, power = 1, color) => C.impact(w, pos, power, color)),
  slash: M((w, pos, color, size, rot) => C.slash(w, pos, color, size, rot)),
  hit: M((w, pos, color, n) => C.hit(w, pos, color, n)),
  rockBreak: M((w, pos, color, gem) => C.rockBreak(w, pos, color, gem)),
  shatter: M((w, pos, color) => C.shatter(w, pos, color)),
  /** 불똥만(섬광·글로우·점광 없음) — 단조 망치질용, 눈부심 없이 */
  sparksOnly: M((w, pos, n = 16, speed = 1, color) => w.spawn('spark', pos, n, color ? { speed, color } : { speed })),
  shockwave: M((w, pos, color = '#ffd27a', size = 1.5) => w.spawn('ringFlat', pos, 1, { exact: true, size, color })),
  footstep: M((w, pos, color = '#e6d3b8') => w.spawn('dustPuff', pos, 3, { exact: true, color, size: 1.25, speed: 0.7, alpha: 0.9 })),
  fire: M((w, pos, n = 1, boost = 1) => w.spawn('fire', pos, n, { exact: true, size: 0.8 + boost * 0.25, speed: boost })),
  light: M((w, pos, color, intensity, dur, dist) => w.light(pos, color, intensity, dur, dist)),
  flash: (color, strength, dur) => screenFlash(color, strength, dur),
  shake: (a = 0.08) => { if (!shakeTarget) return; const s = QUALITY.reduceMotion ? Math.min(a, 0.02) : a; shakeTarget.shake = Math.max(shakeTarget.shake, s); },
  /** 등급 오라(아이템 공개 동안 지속) — handle.stop() 으로 끈다 */
  aura: (pos, color, grade = 2) => {
    if (!MAIN) return { stop() {}, move() {} };
    const w = MAIN, hs = [];
    hs.push(w.loop('auraFlame', pos.clone().add(v3(0, -0.45, 0)), 6 + grade * 5, { color, radius: 0.35 + grade * 0.05 }));
    hs.push(w.loop('twinkle', pos, 3 + grade * 3, { color, radius: 0.6 + grade * 0.08 }));
    if (grade >= 4) hs.push(w.loop('magic', pos, 6, { color, radius: 0.5 }));
    return { stop: () => hs.forEach(h => h.stop()), move: p => hs.forEach((h, i) => h.move(i === 0 ? p.clone().add(v3(0, -0.45, 0)) : p)) };
  },
  /** 빛기둥(등급 높은 공개·레벨업) — 가산 원통 + 바닥 고리 */
  pillar: M((w, pos, color = GOLD, h = 4, dur = 1.4) => {
    // 카메라를 향해 Y축으로만 도는 세로 판 + 부드러운 빛기둥 마스크(가로 가장자리·위쪽으로 흐려짐)
    const mat = new THREE.MeshBasicMaterial({ map: pillarTex(), color: w.col(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0 });
    const g = new THREE.PlaneGeometry(1.1, h); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mat); m.position.copy(pos); m.renderOrder = 5;
    const core = new THREE.Mesh(g.clone(), mat.clone()); core.scale.x = 0.35; core.material.color.set('#ffffff'); m.add(core);
    w.addMesh(m, dur, (k) => {
      const a = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      mat.opacity = 0.95 * a; core.material.opacity = 0.6 * a * a;
      m.scale.x = 0.5 + Math.min(1, k * 5) * 0.6 - k * 0.5; m.scale.y = 0.4 + Math.min(1, k * 6) * 0.6;
      if (w.camRef) m.rotation.y = Math.atan2(w.camRef.position.x - m.position.x, w.camRef.position.z - m.position.z);
    });
    w.spawn('ringFlat', pos.clone().add(v3(0, 0.03, 0)), 1, { exact: true, size: 2.2, color });
    w.spawn('streak', pos.clone().add(v3(0, 0.3, 0)), 24, { color, dir: v3(0, 1, 0), speed: 1.2 });
    w.light(pos.clone().add(v3(0, 1, 0)), color, 6, dur * 0.7, 5);
  }),
  /** 공개 연출 한 번에: 섬광·고리·폭발·(등급 3+)빛기둥·화면 번쩍 */
  reveal: (pos, color, grade) => {
    if (!MAIN) return;
    C.burst(MAIN, pos, color, 20 + grade * 14);
    MAIN.spawn('ring', pos, 1, { exact: true, size: 1 + grade * 0.15, color, alpha: 0.8 });
    if (grade >= 3) FX.pillar(pos.clone().add(v3(0, -1.55, 0)), color, 3.5 + grade * 0.5, 1.6);
    if (grade >= 4) screenFlash(color, 0.3, 0.45);
  },
  levelUp: (pos, color = GOLD) => { FX.pillar(pos, color, 5, 1.8); C.burst(MAIN, pos.clone().add(v3(0, 1.8, 0)), color, 60); screenFlash('#fff2c0', 0.35, 0.45); },
  alive: () => MAIN ? MAIN.alive() : 0,
};

/* ---------- 화면 UI 위 오버레이 (DOM 미니게임: 강화·광산·사냥·룬, 판매 연출) ----------
   투명 WebGL 캔버스 하나 + 직교 카메라. 파티클이 살아 있을 때만 그린다. */
const PX = 200;   // 1 유닛 = 200px (근접 카메라에서 보이는 크기와 비슷)
let UIW = null;
function ensureUI() {
  if (UIW) return UIW;
  const cv = document.createElement('canvas'); cv.id = 'fxUI';
  document.body.appendChild(cv);
  const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, premultipliedAlpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, QUALITY.tier >= 2 ? 2 : 1.25));
  r.setClearColor(0x000000, 0);
  const s = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
  const fit = () => { r.setSize(innerWidth, innerHeight, false); cam.right = innerWidth / PX; cam.bottom = -innerHeight / PX; cam.updateProjectionMatrix(); };
  fit(); addEventListener('resize', fit);
  const w = new FxWorld(s, { linear: false, flat: false }); w.ui = true; w.light = null;
  let raf = 0, last = 0, idle = 0;
  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    w.update(dt); r.render(s, cam);
    if (w.alive() === 0) { idle += dt; if (idle > 0.3) { raf = 0; r.clear(); cv.style.visibility = 'hidden'; return; } } else idle = 0;
    raf = requestAnimationFrame(tick);
  };
  UIW = { w, r, cv, kick() { cv.style.visibility = 'visible'; if (!raf) { last = performance.now(); idle = 0; raf = requestAnimationFrame(tick); } } };
  return UIW;
}
const at = (x, y) => v3(x / PX, -y / PX, 0);
const U = (f) => (x, y, ...a) => { const u = ensureUI(); f(u.w, at(x, y), ...a); u.kick(); };
export const FXUI = {
  impact: U((w, p, power = 1, color) => C.impact(w, p, power, color)),
  burst: U((w, p, color = GOLD, n = 40) => C.burst(w, p, color, n)),
  sparkle: U((w, p, color = GOLD, n = 6, r = 0.25) => C.sparkle(w, p, color, n, r)),
  slash: U((w, p, color = '#ffffff', size = 1.6, rot) => C.slash(w, p, color, size, rot)),
  hit: U((w, p, color, n) => C.hit(w, p, color, n)),
  rockBreak: U((w, p, color, gem) => C.rockBreak(w, p, color, gem)),
  shatter: U((w, p, color) => C.shatter(w, p, color)),
  fizzle: U((w, p) => C.fizzle(w, p)),
  magic: U((w, p, color) => C.magicUp(w, p, color)),
  shield: U((w, p, color) => C.shield(w, p, color)),
  coins: U((w, p, n = 12) => C.coins(w, p, n)),
  hearts: U((w, p, n = 5) => C.hearts(w, p, n)),
  ring: U((w, p, color = '#ffffff', size = 1.2) => w.spawn('ring', p, 1, { exact: true, color, size })),
  /** 화면 전체 번쩍(UI 포함) */
  flash(color = '#ffffff', strength = 0.5, dur = 0.35) {
    const el = document.createElement('div'); el.className = 'fxUIFlash'; el.style.background = color;
    document.body.appendChild(el);
    el.animate([{ opacity: QUALITY.reduceMotion ? strength * 0.35 : strength }, { opacity: 0 }], { duration: dur * 1000, easing: 'ease-out' }).onfinish = () => el.remove();
  },
  /** 데미지·판정 숫자 (DOM, 크게 튀었다가 떠오름) — kind: dmg|crit|heal|miss|gold */
  num(x, y, text, kind = 'dmg', parent = document.body) {
    const e = document.createElement('div'); e.className = 'fxNum ' + kind; e.textContent = text;
    e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(0) + 'px');
    parent.appendChild(e); setTimeout(() => e.remove(), 1100);
  },
};
window.__fx = { FX, FXUI, QUALITY, alive: () => FX.alive() };
