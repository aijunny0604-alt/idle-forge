# assets/ui — 출처와 라이선스

Steam 상용 배포 기준. 외부 자료는 CC0 이거나 상업 이용이 허용된 라이선스의 모델로 만든 것만 쓴다.

## 생성형 AI 산출물 (상용 가능 모델만 사용)

| 파일 | 모델 | 라이선스 | 가공 |
|---|---|---|---|
| `i_adv.webp` `i_biz.webp` `i_book.webp` `i_chron.webp` `i_coin.webp` `i_craft.webp` `i_fire.webp` `i_grow.webp` `i_inv.webp` `i_market.webp` `i_rep.webp` `i_review.webp` (HUD·독 아이콘 12종) | **stabilityai/stable-diffusion-xl-base-1.0** + VAE `madebyollin/sdxl-vae-fp16-fix` | CreativeML Open RAIL++-M (상업 이용 가능, 사용 제한 조항 준수) · VAE 는 MIT | 후보 4장 중 선별 → rembg(isnet-general-use)로 배경 제거 → 160px webp |
| `keyart.webp` (타이틀 키아트, 여주인공 리네) | **cagliostrolab/animagine-xl-4.0** | CreativeML Open RAIL++-M (모델 카드: SDXL 원본 라이선스 그대로, 추가 제한 없음 — 상업 이용 가능) | 2026-12-18 재제작: 이전 키아트를 원본으로 img2img(강도 0.72) + IP-Adapter(h94/IP-Adapter plus, Apache-2.0)로 새 리네 초상 참조 → 3D 모델과 같은 디자인(포니테일·크림 블라우스·가죽 앞치마)으로. 후보 6장 중 선별, webp 변환 |
| ~~`kit2/*`~~ (아래 3행) | 2026-12 코지 개편으로 **미사용** — 어떤 CSS/JS 도 참조하지 않음, 정리 후보 | | |
| `kit2/fr_panel.webp` `kit2/cf0~cf5.webp` | SDXL base 1.0 로 생성한 황동 액자 → 모서리/변을 잘라 9-slice 로 재구성 (cf0~5 는 등급별 색 매핑) | 위와 동일 | 배경 제거, 좌우·상하 미러, 대칭 조립 |
| `kit2/rb.webp` (리본) `kit2/dv.webp` (장식 구분선) `kit2/gem_r/g/b/d.webp` (보석 소켓 4색) `kit2/dk.webp` (조각 나무 레일) `kit2/iv_tl/tr/bl/br.webp` (담쟁이 양피지 모서리) | SDXL base 1.0 | 위와 동일 | 검정 배경 키잉/배경 제거, 색상 변형(gem), 크롭 |

> 이전 버전에서 쓰던 Juggernaut XL(RunDiffusion) 산출물은 상용 제한 때문에 전부 폐기·교체했다.
> 출하물 중 Juggernaut 로 만든 파일은 없다. 이후 생성이 필요하면 위 두 모델만 사용할 것.

## CC0 외부 자료 (assets/ui/kit) — 2026-12 코지 개편 이후 미사용 (참조 없음, 정리 후보)

| 파일 | 출처 | 라이선스 | 가공 |
|---|---|---|---|
| `kit/b*_brass.png` `kit/b*_cream.png` | Kenney "Fantasy UI Borders" (https://opengameart.org/content/fantasy-ui-borders) | CC0 1.0 | 황동/크림 재채색 |
| `kit/div_a.png` `kit/div_b.png` | 동 팩 divider-000/005 | CC0 1.0 | 황동 재채색 |
| `kit/btn_*.png` | Kenney "UI Pack: RPG Extension" (https://opengameart.org/content/ui-pack-rpg-extension) `buttonLong_beige` | CC0 1.0 | 색상 변환 5색 |
| `kit/tex_parchment.webp` | "Paper-Textures (seamless)" by leschge (https://opengameart.org/node/24778) | CC0 1.0 | 크롭·타일링 |
| `kit/tex_walnut.webp` `kit/tex_leather.webp` `kit/tex_brass.webp` | 직접 제작(절차적 노이즈) | 프로젝트 소유 | — |

## 애니메이션 라이브러리
외부 JS 라이브러리 미사용 — 모든 전환·마이크로 애니메이션은 CSS 로 구현.

## 코지(힐링게임) UI — css/cozy.css (2026-12)
- 패널·카드·버튼·탭·독·토스트·대화창·슬라이더·스크롤바의 모양은 **전부 CSS(그라디언트·테두리·그림자·점선)** 로 그렸다. 새 비트맵 에셋 없음.
- 물방울 무늬·바느질 점선·헤더 물결(스캘럽)·마스킹테이프도 CSS 그라디언트로 생성 → 외부 라이선스 없음(프로젝트 소유).
- 일러스트 아이콘(`i_*.webp`, assets/emo)·키아트는 그대로 쓰고 파스텔 원형 받침만 새로 씌웠다.

## 폰트
| 파일 | 출처 | 라이선스 |
|---|---|---|
| `vendor/fonts/Jua-Regular.woff2` (제목·숫자용 둥근 한글 글꼴) | Jua — The Jua Project Authors, Google Fonts 저장소 (https://github.com/google/fonts/tree/main/ofl/jua) · TTF → woff2 변환만 함 | SIL Open Font License 1.1 (전문: `vendor/fonts/OFL-Jua.txt`) — 상업 게임에 번들 가능, 글꼴 단독 판매 금지 |
| `vendor/fonts/PretendardVariable.woff2` (본문) | Pretendard | SIL OFL 1.1 |
| `vendor/fonts/GmarketSansBold.woff` (Jua 대체 글꼴) | Gmarket Sans | 지마켓 무료 폰트 라이선스 |
| `vendor/fonts/NotoSerifKR-SemiBold-sub.woff2` (제목용 세리프) | Noto Serif KR — Adobe/Google (Windows 동봉 NotoSerifKR-VF.ttf) · wght 600 고정 + 게임 글자·KS X 1001 2350자 서브셋, woff2 변환 | SIL Open Font License 1.1 (전문: `vendor/fonts/OFL-NotoSerifKR.txt`) |
