# assets/portraits — 등장인물 초상 (출처와 라이선스)

| 파일 | 모델 | 라이선스 | 가공 |
|---|---|---|---|
| `rine` `bram` `dan` `dork` `gwen` `hilda` `kael` `luka` `mia` `oswin` `sera` `.webp` (616×900, 투명 배경) | **cagliostrolab/animagine-xl-4.0** + VAE `madebyollin/sdxl-vae-fp16-fix` | CreativeML Open RAIL++-M (상업 이용 가능, 사용 제한 조항 준수) · VAE 는 MIT | 2026-12-18 재제작: 게임 속 3D VRM(assets/chars/*.vrm)을 등장 컷인 구도로 렌더 → 그 렌더를 img2img(강도 0.6)로 애니 일러스트화 → 1.5배 업스케일 후 2차 img2img(0.38)로 디테일 → rembg isnet-anime 배경 제거 → 616×900 webp. 3D 모델과 같은 머리·의상·색이 되도록 VRM 을 원본으로 씀 |

- 이전 초상(2026-12-04, 텍스트만으로 생성)은 3D 모델과 디자인이 달라(예: 리네 민소매·단발, 힐다 판금 갑옷) 교체했다.
- 생성 스크립트·참조 렌더는 저장소 밖(로컬 작업 폴더)에 보관.
- 2026-12-18 후처리(`gwen` `bram` `oswin`): 배경 제거 때 남은 밝은 테두리(흰·연보라·황갈색 띠)를 벗기고, 그웬 머리 뒤 연한 장식 조각을 지우고, 오스윈 셔츠 아래 작은 구멍을 메우고(OpenCV inpaint), 실루엣에 1px 진갈색 잉크선을 둘렀다. 새로 생성하지 않고 로컬 Pillow·NumPy·OpenCV 후처리만 했다.
