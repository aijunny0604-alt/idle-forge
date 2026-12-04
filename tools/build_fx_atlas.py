"""이펙트 텍스처 빌드: 오픈 라이선스 원본 → assets/fx/*.webp
사용: python tools/build_fx_atlas.py <kenney PNG 폴더> <three.quarks textures 폴더>
 - Kenney Particle Pack (CC0): 흑백 PNG → 흰색 RGB + 밝기=알파 로 바꿔 4x4(256px) 아틀라스
 - three.quarks 예제 텍스처 texture1/2.png (MIT): 10x10 툰 플립북 아틀라스 그대로 webp 변환
칸 순서는 js/fx.js 의 K 표와 같아야 한다."""
import sys, os
from PIL import Image, ImageOps
kdir, qdir = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'fx')
os.makedirs(out, exist_ok=True)
K = ['star_07', 'star_06', 'magic_05', 'circle_05', 'Rotated/trace_01_rotated', 'muzzle_02', 'muzzle_04', 'fire_01',
     'smoke_05', 'smoke_08', 'magic_02', 'light_01', 'twirl_02', 'dirt_02', 'scratch_01', 'scorch_02']
S = 256
atlas = Image.new('RGBA', (S * 4, S * 4), (255, 255, 255, 0))
for i, n in enumerate(K):
    g = Image.open(os.path.join(kdir, n + '.png')).convert('L').resize((S, S), Image.LANCZOS)
    smoky = n.startswith('smoke') or n.startswith('fire') or n.startswith('dirt')
    if smoky:   # 연기류: 명암을 살리되(밝은 회색~흰색) 밝기를 알파로
        rgb = ImageOps.autocontrast(g).point(lambda v: 150 + v * 105 // 255)
        a = g.point(lambda v: min(255, int(v * 1.15)))
        tile = Image.merge('RGBA', (rgb, rgb, rgb, a))
    else:       # 빛류: 흰색 + 밝기=알파 (가산·일반 혼합 둘 다 깨끗)
        w = Image.new('L', (S, S), 255)
        tile = Image.merge('RGBA', (w, w, w, g))
    atlas.paste(tile, ((i % 4) * S, (i // 4) * S))
atlas.save(os.path.join(out, 'kenney_fx.webp'), 'WEBP', quality=88, method=6)
for src, dst in (('texture1.png', 'quarks_toon1.webp'), ('texture2.png', 'quarks_toon2.webp')):
    im = Image.open(os.path.join(qdir, src)).convert('RGBA')
    # 툰 연기·먼지 공의 회색 몸통을 밝게 들어 올림(감마 0.6) → 색을 곱해도 탁해지지 않게. 알파는 그대로
    r, g, b, al = im.split()
    lift = lambda ch: ch.point(lambda v: int(255 * (v / 255) ** 0.6))
    im = Image.merge('RGBA', (lift(r), lift(g), lift(b), al))
    im.save(os.path.join(out, dst), 'WEBP', quality=88, method=6, exact=False)
for f in sorted(os.listdir(out)):
    print(f, os.path.getsize(os.path.join(out, f)))
