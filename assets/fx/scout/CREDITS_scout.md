# assets/fx/scout — 스카우트 이펙트 텍스처 출처·라이선스 (2026-12-09)

전부 **CC0 1.0** (상업 판매 가능, 표기 의무 없음). AI 생성물 없음. 원본은 `C:\ai\asset_scout\<폴더>\` 에 보관.
공통 가공: 원본 RGBA/RGB → 밝기(Rec.709 luma) × 원본 알파 = 새 알파, RGB는 흰색(색은 코드에서 곱함). 상위 0.3% 밝기로 정규화 후 webp(q88). 마법진만 검은 선 → 반전 밝기 = 알파.
플립북 칸 순서: 왼→오, 위→아래. "열×행".

| 파일 | 칸 배치 | 원본 | 제작자 | 라이선스 | 가공 |
|---|---|---|---|---|---|
| `slash_arcs_6x5.webp` (960×800) | 6×5, 160px 칸 — 행=이펙트 5종, 열=6프레임 | Weapon Slash Effect, `Classic.zip` — https://opengameart.org/content/weapon-slash-effect | Cethiel | CC0 | 30프레임 그대로(126×150) 160칸 가운데 배치, 감마 0.9 |
| `light_burst_5x5.webp` (800×800) | 5×5, 160px — 행=이펙트 5종, 열=5프레임 | Light Magic Effect, `LightEffects.zip` — https://opengameart.org/content/light-magic-effect | Cethiel | CC0 | LightEffect_01~25 (150px) |
| `cosmic_circle_5x5.webp` (800×800) | 5×5, 160px | Cosmic Time - Magic Effect — https://opengameart.org/content/cosmic-time-magic-effect | Cethiel | CC0 | Cosmic_01~25 |
| `firewrath_5x5.webp` (1000×1000) | 5×5, 200px | Fire Wrath - Magic Effect (SD) — https://opengameart.org/content/fire-wrath-magic-effect | Cethiel | CC0 | Fire-Wrath__01~25 |
| `earth_impact_5x5.webp` (800×800) | 5×5, 160px | Earth Impact - Magic Effect — https://opengameart.org/content/earth-impact-magic-effect | Cethiel | CC0 | Earth-Impact_01~25 |
| `lightning_4x3.webp` (2048×768) | 4×3, 512×256 칸, 11프레임(마지막 칸 빔) | Lightning animation, `lightning_1.zip` — https://opengameart.org/content/lightning-animation | Calinou (Hugo Locurcio) | CC0 | 1024×512 검정 배경 → 512×256 축소, 밝기=알파. 가로 번개(회전해서 세로 낙뢰로 사용) |
| `magic_circles_2x2.webp` (1024×1024) | 2×2, 512px — 정지 텍스처 4종 | 4 summoning circles (circle4~7.png) — https://opengameart.org/content/4-summoning-circles | Luke.RUSTLTD | CC0 | 1000px → 512 축소, 흰 바탕 검은 선 → 반전 밝기 = 알파 |
| `flares_4x3.webp` (1024×768) | 4×3, 256px — 정지 텍스처 12종: effect_1~4(방사선·소용돌이), spotlight_1~8(플레어·십자광) | Godot particle and VFX textures (textures/256) — https://github.com/RPicster/Godot-particle-and-vfx-textures | Raffaele Picca (RPicster) | CC0 (저장소 LICENSE) | 흑백 그대로 밝기=알파 |
| `rpg_impact_divine_8x2.webp` (2048×512) | 8×2, 256px, 16프레임 | RPG VFX pack `16_frames/vfx_sequence_x16_impact_divine_2.png` — https://opengameart.org/content/rpg-vfx-pack | System G6 (Qoma) | CC0 | 밝기=알파 |
| `rpg_shockwave_air_8x2.webp` (2048×512) | 8×2, 256px, 16프레임 | 같은 팩 `vfx_sequence_x16_impact_air_1.png` | System G6 | CC0 | 밝기=알파 |
| `rpg_divine_ring_8x4.webp` (1024×512) | 8×4, 128px, 32프레임(루프) | 같은 팩 `32_frames/vfx_sequence_x32_divine.png` | System G6 | CC0 | 밝기=알파 |

참고: RPG VFX pack 은 제작자가 Effekseer로 직접 만든 렌더 + Unity Labs Paris CC0 플립북을 썼다고 README에 명시(전체 CC0 선언).
다시 만들기: `python -I C:\ai\asset_scout\_tools\build.py`
