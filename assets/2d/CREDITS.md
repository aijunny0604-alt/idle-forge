# assets/2d 출처

- forge_bg.webp: Stable Diffusion XL base 1.0(CreativeML Open RAIL++-M)로 구도 생성 → Animagine XL 4.0(CreativeML Open RAIL++-M)으로 덧칠. AI 생성 그림
- rine2/*: Animagine XL 4.0(CreativeML Open RAIL++-M)으로 그린 원화(전신·표정 4종·장갑·머리채)를 부위로 나눈 것. 배경 제거는 rembg isnet-anime(Apache-2.0). hammer·tongs도 Animagine XL 4.0 그림. AI 생성 그림
- 라인의 뼈대·동작·머리카락 흔들림: js25/rig.js 자체 코드
- props/anvil: 자체 모델링 렌더 + Animagine XL 4.0 덧칠
- knight, merc, wanderer, trader: 저장소의 knight·merc·wanderer·cust_merchant 캐릭터(출처는 assets/chars/CREDITS.md)를 같은 방식으로 렌더 + Animagine XL 4.0으로 그린 옷 표면. 서 있기·걷기 자세는 tools2d/motion.js
- props/st0~st1: 자체 모델(js/equip/forgeitem.js)
- props/st2~st3, dagger, sword, rapier, great: assets/equip의 무기 모델 렌더(출처는 assets/equip의 CREDITS), 완성품 4종은 Animagine XL 4.0 덧칠

- 두드리는 쇠·모루 모양·방 입체화·불꽃·연기: js25의 자체 코드

스팀 등록 시 "사전 생성 AI 사용" 공개 대상.
