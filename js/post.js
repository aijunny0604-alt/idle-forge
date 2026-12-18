/* 후처리(메인 장면 전용) — three.js 공식 패스만 사용
   RenderPass → UnrealBloomPass(밝은 발광부만) → ColorCorrection(따뜻한 공방 톤) → Vignette → OutputPass → (저사양) FXAA
   품질 단계: 기기 감지로 시작 → 실제 FPS가 낮으면 자동으로 한 단계씩 낮춘다(해상도 → 블룸 → 파티클 수). */
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/three/jsm/postprocessing/ShaderPass.js';
import { VignetteShader } from '../vendor/three/jsm/shaders/VignetteShader.js';
import { ColorCorrectionShader } from '../vendor/three/jsm/shaders/ColorCorrectionShader.js';
import { FXAAShader } from '../vendor/three/jsm/shaders/FXAAShader.js';

const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
const weak = (navigator.hardwareConcurrency || 8) <= 4;
/* 단계: 0 저사양 · 1 보통 · 2 고사양 */
const TIERS = [
  { prCap: 1, msaa: 0, bloom: false, fxaa: true, particles: 0.45, lights: 1 },
  { prCap: 1.5, msaa: 2, bloom: true, fxaa: false, particles: 0.75, lights: 2 },
  { prCap: 2, msaa: 4, bloom: true, fxaa: false, particles: 1, lights: 2 },
];
const forced = new URLSearchParams(location.search).get('q');
/* 그래픽 품질 설정(기기별, 오디오 설정처럼 localStorage): auto(기기 감지 + FPS 낮으면 자동 하향) · high · mid · low
   - tier: 해상도 상한·MSAA·블룸·파티클 수 / shadows: 그림자 맵 / bgHalf: 배경 인물(도제·뒷줄 손님) 두 프레임에 한 번 갱신
   설정 창은 setGfxPreset(이름)만 부르면 즉시 적용·저장된다 */
const GKEY = 'hammer-hearth-gfx';
const PRESET_TIER = { high: 2, mid: 1, low: 0 };
export const GFX = {
  preset: 'auto',
  get bgHalf() { return this.preset !== 'high'; },
  get shadows() { return this.preset !== 'low'; },
};
try { const g = JSON.parse(localStorage.getItem(GKEY)); if (g && (g.preset in PRESET_TIER || g.preset === 'auto')) GFX.preset = g.preset; } catch (e) {}
export const GFX_PRESETS = [['auto', '자동'], ['high', '높음'], ['mid', '보통'], ['low', '낮음']];
export const QUALITY = {
  tier: forced != null ? Math.max(0, Math.min(2, +forced)) : GFX.preset in PRESET_TIER ? PRESET_TIER[GFX.preset] : mobile ? 0 : weak ? 1 : 2,
  reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  get particles() { return TIERS[this.tier].particles; },
  get lights() { return TIERS[this.tier].lights; },
};
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', e => { QUALITY.reduceMotion = e.matches; });

/* r187 FXAAShader를 결과는 그대로 두고 D3D(ANGLE) 셰이더 컴파일 경고만 없앤다
   - X3595: 반복문 안의 texture() → 밉맵 없는 RT라 결과가 같은 textureLod(…, 0.0)
   - X4000: ApplyFXAA의 조기 return → return 하나로 */
function fxaaFrag(src) {
  let s = src.replace('return texture( tex2D, uv );', 'return textureLod( tex2D, uv, 0.0 );');
  const a = s.indexOf('vec4 ApplyFXAA('), b = s.indexOf('void main()');
  if (a < 0 || b < a) return s;
  return s.slice(0, a) + `vec4 ApplyFXAA( sampler2D tex2D, vec2 texSize, vec2 uv ) {
			LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );
			if ( !ShouldSkipPixel( luminance ) ) {
				float pixelBlend = DeterminePixelBlendFactor( luminance );
				EdgeData edge = DetermineEdge( texSize, luminance );
				float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
				float finalBlend = max( pixelBlend, edgeBlend );
				if ( edge.isHorizontal ) uv.y += edge.pixelStep * finalBlend; else uv.x += edge.pixelStep * finalBlend;
			}
			return Sample( tex2D, uv );
		}
		` + s.slice(b);
}

/* r160 기준 블룸 세기 그대로 쓰기
   r16x까지: 합성 결과 = rgb·s, 알파 = min(1, s·Σ계수(=3)) 를 SRC_ALPHA 가산 → 실제 세기 s·min(1, 3s)
   r18x(PR #31528 등): 합성 = 3·s·rgb 를 프리멀티 가산(ONE, ONE) → 실제 세기 3s
   → 게임 코드가 쓰는 예전 값(0.32, 0.9 …)을 받아 같은 밝기가 되도록 바꿔 넣는다 (측정: 0.32 → 0.1024에서 에너지 차 1% 이내) */
export class Bloom160 extends UnrealBloomPass {
  set strength(v) { this._legacy = v; this._s = v * Math.min(1, 3 * v) / 3; }
  get strength() { return this._s; }
  get legacyStrength() { return this._legacy; }
}

let P = null;
export function initPost(renderer, scene, camera) {
  const T = TIERS[QUALITY.tier];
  let pr = Math.min(devicePixelRatio, T.prCap);
  renderer.setPixelRatio(pr);
  const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { samples: T.msaa, type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.addPass(new RenderPass(scene, camera));
  // 블룸: 임계값을 높게 잡아 불꽃·발광 재질·가산 파티클만 번지게 (벽·옷은 번지지 않음)
  const bloom = new Bloom160(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.5, 0.86);
  bloom.enabled = T.bloom;
  composer.addPass(bloom);
  // 색보정: 아주 살짝 따뜻하게(주황빛 공방), 어두운 쪽은 붉은 갈색으로
  const grade = new ShaderPass(ColorCorrectionShader);
  grade.uniforms.powRGB.value.set(1.02, 1.0, 1.04);
  grade.uniforms.mulRGB.value.set(1.02, 1.0, 0.97);
  grade.uniforms.addRGB.value.set(0.004, 0.0, -0.004);
  composer.addPass(grade);
  // 비네트: 가장자리만 은은하게
  const vig = new ShaderPass(VignetteShader);
  vig.uniforms.offset.value = 0.62; vig.uniforms.darkness.value = 0.95;   // 모서리 약 17% 어둡게
  composer.addPass(vig);
  composer.addPass(new OutputPass());
  const fxaa = new ShaderPass({ ...FXAAShader, fragmentShader: fxaaFrag(FXAAShader.fragmentShader) });
  fxaa.enabled = T.fxaa;
  composer.addPass(fxaa);
  const setSize = (w, h) => {
    renderer.setPixelRatio(pr); renderer.setSize(w, h);
    composer.setPixelRatio(pr); composer.setSize(w, h);
    fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
  };
  setSize(innerWidth, innerHeight);
  P = { composer, bloom, grade, vig, fxaa, setSize, renderer, scene, get pr() { return pr; }, set pr(v) { pr = v; } };
  if (!GFX.shadows) renderer.shadowMap.enabled = false;
  // 화면 번쩍임(3D 화면 위, UI 아래)
  const fl = document.createElement('div'); fl.id = 'fxFlash';
  renderer.domElement.parentElement?.appendChild(fl);
  P.flashEl = fl;
  return P;
}

/** 화면 번쩍임: 3D 화면만 살짝 밝힌다 (모션 줄이기 설정이면 약하게) */
export function screenFlash(color = '#fff6d8', strength = 0.6, dur = 0.35) {
  if (!P?.flashEl) return;
  if (QUALITY.reduceMotion) strength *= 0.35;
  const el = P.flashEl;
  el.style.background = `radial-gradient(ellipse at 50% 50%, ${color} 0%, ${color} 35%, transparent 100%)`;
  el.animate([{ opacity: strength }, { opacity: 0 }], { duration: dur * 1000, easing: 'cubic-bezier(.2,.7,.3,1)' });
}

/* 자동 품질 조절: 3초 평균 FPS가 42 아래면 한 단계 내린다 (최대 4번) */
let acc = 0, frames = 0, drops = 0, grace = 4;
/** 그래픽 품질 바꾸기(설정 창용): 'auto' | 'high' | 'mid' | 'low' — 저장 + 메인 장면에 바로 반영(던전은 다음 입장부터) */
export function setGfxPreset(name) {
  if (!(name in PRESET_TIER) && name !== 'auto') return GFX.preset;
  GFX.preset = name;
  try { localStorage.setItem(GKEY, JSON.stringify({ preset: name })); } catch (e) {}
  QUALITY.tier = name in PRESET_TIER ? PRESET_TIER[name] : mobile ? 0 : weak ? 1 : 2;
  drops = 0; grace = 2;
  if (P) {
    const T = TIERS[QUALITY.tier];
    P.pr = Math.min(devicePixelRatio, T.prCap); P.setSize(innerWidth, innerHeight);
    P.bloom.enabled = T.bloom; P.fxaa.enabled = T.fxaa;
    if (P.renderer.shadowMap.enabled !== GFX.shadows) {
      P.renderer.shadowMap.enabled = GFX.shadows;
      P.scene?.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
    }
  }
  return name;
}
export function postTick(dt) {
  if (!P || document.hidden) return;
  if (GFX.preset !== 'auto') return;   // 사용자가 고른 품질은 자동으로 낮추지 않는다
  if (grace > 0) { grace -= dt; return; }       // 로딩 직후 스파이크 무시
  acc += dt; frames++;
  if (acc < 3) return;
  const fps = frames / acc; acc = 0; frames = 0;
  if (fps >= 42 || drops >= 4) return;
  drops++;
  if (P.pr > 1.01) { P.pr = Math.max(1, P.pr - 0.25); P.setSize(innerWidth, innerHeight); }
  else if (P.bloom.enabled) { P.bloom.enabled = false; }
  else if (QUALITY.tier > 0) { QUALITY.tier--; }
  grace = 1.5;
  console.info(`[post] fps ${fps.toFixed(0)} → 품질 낮춤 (pr ${P.pr}, bloom ${P.bloom.enabled}, tier ${QUALITY.tier})`);
}
export const POST = () => P;
window.__gfx = { GFX, setGfxPreset, presets: GFX_PRESETS };   // 설정 창·테스트용 연결 고리
