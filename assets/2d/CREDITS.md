# assets/2d 출처

- forge_bg.webp: Stable Diffusion XL base 1.0(CreativeML Open RAIL++-M)로 구도 생성 → Animagine XL 4.0(CreativeML Open RAIL++-M)으로 덧칠. AI 생성 그림
- rine2/*: Animagine XL 4.0(CreativeML Open RAIL++-M)으로 그린 원화(전신·표정 4종·장갑·머리채)를 부위로 나눈 것. 배경 제거는 rembg isnet-anime(Apache-2.0). hammer·tongs도 Animagine XL 4.0 그림. AI 생성 그림
- 라인의 뼈대·동작·머리카락 흔들림: js25/rig.js 자체 코드
- props/anvil: 자체 모델링 렌더 + Animagine XL 4.0 덧칠
- knight2, merc2, wanderer2, trader2: Animagine XL 4.0으로 그린 원화(전신·감은 눈)를 몸통·다리·뒷자락·무기 쥔 팔로 나눈 것. 배경 제거는 rembg isnet-anime(Apache-2.0). 동작은 js25/folk.js 자체 코드. AI 생성 그림
- props/st0~st1: 자체 모델(js/equip/forgeitem.js)
- props/st2~st3: assets/equip의 무기 모델 렌더(출처는 assets/equip의 CREDITS)
- props/dagger, sword, rapier, great: Animagine XL 4.0으로 새로 그린 완성 무기. AI 생성 그림

- 두드리는 쇠·모루 모양·방 입체화·불꽃·연기: js25의 자체 코드

스팀 등록 시 "사전 생성 AI 사용" 공개 대상.
- rine2/chain: forge_bg의 사슬을 Animagine XL 4.0으로 크게 다시 그린 풀무 손잡이. AI 생성 그림
- out/town, wood, den: 마을 광장·숲·달빛 공터 배경. Animagine XL 4.0으로 그리고 크게 덧칠한 그림(숲은 뿌리 얼룩을 직접 메움). AI 생성 그림
- out/font, post: 분수·이정표. Animagine XL 4.0, 배경 제거는 rembg isnet-anime(Apache-2.0). AI 생성 그림
- out/fern: 앞쪽 고사리 그림자. 자체 코드로 그림
- wolf, boar, alpha: 회색 늑대·멧돼지·흰갈기 원화. Animagine XL 4.0, 배경 제거는 rembg isnet-anime(Apache-2.0). 동작은 js25/beast.js 자체 코드. AI 생성 그림

## 섞은 판(mix.html) 숲 질감
- `out/g_leaf.webp`, `out/g_path.webp`, `out/g_stone.webp` — AI 생성(Animagine XL 4.0, CreativeML Open RAIL++-M), 이어 붙는 바닥·돌담 그림. 직접 프롬프트로 제작
- `out/bark.webp` — 위 `out/wood.webp`(AI 생성)에서 나무껍질만 잘라 밝기 조정
