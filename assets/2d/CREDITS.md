# assets/2d 출처

- forge_bg.webp: Stable Diffusion XL base 1.0(CreativeML Open RAIL++-M)로 구도 생성 → Animagine XL 4.0(CreativeML Open RAIL++-M)으로 덧칠. AI 생성 그림
- rine/*: 저장소의 rine.vrm(출처는 assets/chars/CREDITS.md)을 tools2d/bake.html로 프레임 렌더. 옷·몸 표면은 Animagine XL 4.0으로 그린 6방향 그림을 되돌려 바름. 망치질·달구기·담금질·완성·대기 동작은 자체 제작(tools2d/motion.js), 걷기는 assets/chars의 클립 사용
- props/anvil: 자체 모델링 렌더 + Animagine XL 4.0 덧칠
- knight, merc, wanderer, trader: 저장소의 knight·merc·wanderer·cust_merchant 캐릭터(출처는 assets/chars/CREDITS.md)를 같은 방식으로 렌더 + Animagine XL 4.0으로 그린 옷 표면. 서 있기·걷기 자세는 tools2d/motion.js
- props/st0~st1: 자체 모델(js/equip/forgeitem.js)
- props/st2~st3, dagger, sword, rapier, great: assets/equip의 무기 모델 렌더(출처는 assets/equip의 CREDITS), 완성품 4종은 Animagine XL 4.0 덧칠

- 두드리는 쇠·모루 모양·방 입체화·불꽃·연기: js25의 자체 코드

스팀 등록 시 "사전 생성 AI 사용" 공개 대상.
