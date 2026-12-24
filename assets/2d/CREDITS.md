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
