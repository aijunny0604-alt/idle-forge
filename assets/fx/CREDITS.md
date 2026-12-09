# 이펙트 에셋 출처·라이선스

| 파일 | 원본 | 라이선스 | 가공 |
|---|---|---|---|
| `kenney_fx.webp` (4×4, 256px 칸) | **Kenney Particle Pack** — Kenney Vleugels (kenney.nl), OpenGameArt 배포본 `kenney_particlePack.zip` (https://opengameart.org/content/particle-pack-80-sprites) | **CC0 1.0** (퍼블릭 도메인) | 사용 칸: star_07, star_06, magic_05, circle_05, trace_01_rotated, muzzle_02, muzzle_04, fire_01, smoke_05, smoke_08, magic_02, light_01, twirl_02, dirt_02, scratch_01, scorch_02. 흑백 PNG → 흰색 RGB + 밝기=알파(연기류는 명암 유지), 256px로 축소 후 아틀라스로 합침 |
| `quarks_toon1.webp` (10×10 플립북) | three.quarks 예제 텍스처 `packages/quarks.examples/public/textures/texture1.png` (https://github.com/Alchemist0823/three.quarks) | **MIT** © 2019 Forrest Sun (Alchemist0823) | 회색 톤만 감마 0.6으로 밝힘(색 곱했을 때 탁해지지 않게), webp 변환 |
| `quarks_toon2.webp` (10×10 플립북) | 같은 저장소 `texture2.png` | **MIT** © 2019 Forrest Sun | 위와 같음 |

엔진: `vendor/three.quarks/three.quarks.module.js` + `vendor/three.quarks/quarks.core.module.js` — **three.quarks v0.18.0 / quarks.core v0.18.0** (MIT, 라이선스 전문 `vendor/three.quarks/LICENSE`). npm 배포본 `dist/*.esm.js` 그대로(수정 없음), `quarks.core`는 index.html 임포트 맵으로 연결.

후처리: three.js r187 공식 패스(UnrealBloomPass, ShaderPass + VignetteShader / ColorCorrectionShader / FXAAShader, OutputPass) — MIT (`vendor/three/LICENSE`). 블룸 세기는 r160 기준값을 js/post.js 의 Bloom160 에서 환산, FXAA는 D3D 컴파일 경고만 피하게 셰이더 문자열을 런타임에 손봄(원본 파일 수정 없음).

다시 만들기: `python tools/build_fx_atlas.py <Kenney PNG 폴더> <three.quarks textures 폴더>`
(three.quarks 예제의 `cfxr *.png` 텍스처는 Unity 에셋스토어 Cartoon FX 출처라 라이선스가 불분명해 **쓰지 않았다**.)

코드로 그린 텍스처: 하트·동전·z(toon.js의 캔버스 스프라이트 재사용), 빛기둥 마스크(fx.js `pillarTex`) — 프로젝트 자체 제작.

## 상업 판매(Steam) 확인
- AI 생성 텍스처·플립북은 **하나도 쓰지 않았다** (Juggernaut XL 등 상업 제한 모델 미사용). 위 에셋은 전부 CC0 / MIT 라서 상업 판매 가능.
- 나중에 생성 에셋을 추가한다면: 이미지 = stabilityai/stable-diffusion-xl-base-1.0 (CreativeML Open RAIL++-M) 또는 Animagine XL 4.0, 영상 = 상업 허용 라이선스(예: Wan 2.x Apache-2.0)만 쓰고 이 표에 모델·라이선스·프롬프트를 적는다.
- kenney_splat07.webp: Kenney Splat Pack (splat07), CC0 — https://kenney.nl/assets/splat-pack — used as the ground scorch decal in dungeon skill impacts.

## 추가 이펙트 (2026-12-09) — `assets/fx/scout/`
CC0 플립북 11장(OpenGameArt Cethiel·Calinou·Luke.RUSTLTD·System G6, GitHub RPicster). 파일별 원본 URL·제작자·라이선스·가공은 `assets/fx/scout/CREDITS_scout.md`.
게임에서 쓰는 곳: `js/dungeon/vfx.js` 의 `flip()` / `magicCircle()` (치명타 별빛·신성 타격·마법진·충격파).
코드로 그린 것: 3D 검기 초승달 셰이더, 빛기둥 셰이더, 8갈래 별빛 캔버스 텍스처 — 프로젝트 자체 제작.
