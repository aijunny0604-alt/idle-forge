# assets/env — 환경 에셋 출처 / 라이선스

`env_kit.glb` (≈2.3 MB, meshopt + WebP) 는 아래 **CC0 1.0 (퍼블릭 도메인)** 팩의 모델·텍스처를
Blender 5.2 로 정리(조인·변환 적용·원점 정리·일부 데시메이트·텍스처 축소·재질 통합)한 키트입니다.
배치/병합은 `js/env.js` 에서 런타임으로 합니다. 재생성 방법은 맨 아래 참고.

| 팩 | 제작 | 라이선스 | 받은 곳 | 사용한 것 |
|---|---|---|---|---|
| Medieval Village MegaKit (Standard) | Quaternius | CC0 1.0 | https://quaternius.com/packs/medievalvillagemegakit.html (다운로드: https://opengameart.org/content/medieval-village-megakit) | 회반죽/돌 벽·창문 벽, 아치 창틀, 덧문, 나무·벽돌 바닥, 기둥, 굴뚝, 까치발, 나무 상자, 손수레, 담쟁이 덩굴, 나무 울타리, 벽돌 조각 |
| Fantasy Props MegaKit (Standard) | Quaternius | CC0 1.0 | https://quaternius.com/packs/fantasypropsmegakit.html (다운로드: https://opengameart.org/content/fantasy-props-megakit) | 모루·통나무 모루, 작업대, 무기 거치대, 못걸이, 통, 양동이 2종, 수납장, 선반 2종, 샹들리에, 상자 2종, 자루, 깃발, 가마솥, 금화 더미, 항아리·화분, 방패·검·도끼·곡괭이, 사슬, 밧줄, 책, 촛대, 머그, 깨진 항아리, 주머니, 병 |
| Stylized Nature MegaKit (Standard) | Quaternius | CC0 1.0 | https://quaternius.com/packs/stylizednaturemegakit.html (다운로드: https://opengameart.org/content/stylized-nature-megakit) | 꽃 덤불, 꽃 무리, 고사리, 식물 2종, 풀 2종, 바위 2종, 버섯, 클로버, 조약돌(숯 덩어리 모양) |
| KayKit Furniture Bits 1.0 | Kay Lousberg | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 (https://kaylousberg.itch.io) | 줄무늬 러그(파랑) |
| KayKit Halloween Bits 1.0 | Kay Lousberg | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 | 매달린 랜턴, 가로등 |
| KayKit Dungeon Remastered 1.0 | Kay Lousberg | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 | 바닥 침구(골목 잠자리) |

직접 만든 것 (이 프로젝트용, 동일하게 자유 사용):
- **화로(Forge_Hearth)**: Blender에서 모델링(불리언 아치 화구, 돌 상판, 경사 후드). 텍스처는 Village 팩의 벽돌/돌 트림 텍스처 재사용. 위에 Village 굴뚝을 얹음.
- **숯 바닥(Coal_Bed)**: Nature 팩 조약돌 26개를 흩뿌려 합친 메쉬, 발광 재질(`M_Coal`).
- **러그(Rug_Woven)**: `tools/env/prep_sources.py` 가 PIL로 그린 러그 텍스처 + 평면.
- **판자(Board)**: Village 나무 트림 텍스처의 판자 영역을 UV로 쓴 박스 (계산대 상판·간판·노점 판).
- 불꽃(가산 혼합 빌보드), 창밖 하늘, 햇살 판, 물 표면, 벽보/팻말 글씨는 `js/env.js` 에서 캔버스로 생성.

크레딧 표기는 CC0 라 의무는 아니지만 감사의 뜻으로 남깁니다 — Quaternius (quaternius.com), Kay Lousberg (kaylousberg.com).

## 재생성
```
# 1) 소스 받기 (위 표의 링크; KayKit 은 git clone, Quaternius 는 OpenGameArt zip)
python -I tools/env/prep_sources.py <dl_dir>
D:\blender.exe -b --factory-startup --python tools/env/build_kit.py -- <dl_dir> <out>/env_kit_raw.glb
npx @gltf-transform/cli@4 meshopt <out>/env_kit_raw.glb assets/env/env_kit.glb --level medium
```
