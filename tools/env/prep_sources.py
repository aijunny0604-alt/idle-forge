"""환경 키트 소스 준비 (Blender 빌드 전 1회).

  python -I prep_sources.py <dl_dir>

<dl_dir> 아래에 다음이 풀려 있어야 함 (모두 CC0, assets/env/CREDITS.md 참고):
  quat_props/    Quaternius Fantasy Props MegaKit (Standard)  - opengameart.org/content/fantasy-props-megakit
  quat_village/  Quaternius Medieval Village MegaKit (Standard) - opengameart.org/content/medieval-village-megakit
  quat_nature/   Quaternius Stylized Nature MegaKit (Standard) - opengameart.org/content/stylized-nature-megakit
  kk_Furniture-Bits/, kk_Halloween-Bits/, kk_Dungeon-Remastered/  (git clone github.com/KayKit-Game-Assets/KayKit-<name>-1.0)

하는 일:
  1) Quaternius 텍스처를 glTF 옆으로 복사 (Village 노멀은 OpenGL용 'Normals Godot-Unity' 사용)
  2) 텍스처 축소: 베이스컬러 1024, 노멀 512, 노이즈 256 (웹용 용량)
  3) 러그 텍스처 그리기 -> custom/T_Rug.png
"""
import sys, os, glob, shutil, random
from PIL import Image, ImageDraw

DL = sys.argv[1]
j = lambda *p: os.path.join(DL, *p)

for f in glob.glob(j('quat_props', 'Textures', '*.png')): shutil.copy(f, j('quat_props', 'Exports', 'glTF'))
for f in glob.glob(j('quat_village', 'Textures', '*.png')): shutil.copy(f, j('quat_village', 'glTF'))
for f in glob.glob(j('quat_village', 'Textures', 'Normals Godot-Unity', '*.png')): shutil.copy(f, j('quat_village', 'glTF'))

dirs = [j('quat_props', 'Exports', 'glTF'), j('quat_village', 'glTF'), j('quat_nature', 'glTF')]
for d in dirs:
    for f in glob.glob(os.path.join(d, '*.png')):
        im = Image.open(f); w, h = im.size
        t = 512 if 'Normal' in os.path.basename(f) else 1024
        if 'Noise' in f or 'Page' in f: t = 256
        if max(w, h) > t: im.resize((t, int(t * h / w)), Image.LANCZOS).save(f)

# --- 러그 텍스처 (테두리·마름모 문양·술 장식, 알파 = 술 사이 틈)
os.makedirs(j('custom'), exist_ok=True)
random.seed(3)
W, H, F = 1024, 640, 48
im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
x0, x1 = F, W - F
rr = lambda b, c, r=18: d.rounded_rectangle(b, radius=r, fill=c)
rr((x0, 0, x1, H - 1), (92, 28, 22, 255), 22)
rr((x0 + 18, 18, x1 - 18, H - 19), (222, 170, 82, 255), 16)
rr((x0 + 30, 30, x1 - 30, H - 31), (120, 36, 28, 255), 14)
dia = lambda x, y, r, c: d.polygon([(x, y - r), (x + r, y), (x, y + r), (x - r, y)], fill=c)
for x in range(x0 + 50, x1 - 40, 34):
    for y in (48, H - 49): dia(x, y, 9, (232, 190, 110, 255))
for y in range(80, H - 70, 34):
    for x in (x0 + 48, x1 - 48): dia(x, y, 9, (232, 190, 110, 255))
rr((x0 + 66, 66, x1 - 66, H - 67), (226, 178, 92, 255), 10)
rr((x0 + 74, 74, x1 - 74, H - 75), (170, 52, 38, 255), 8)
for i, x in enumerate(range(x0 + 110, x1 - 90, 56)):
    for k, y in enumerate(range(110, H - 100, 56)):
        dia(x, y, 14, (196, 80, 56, 255) if (i + k) % 2 else (148, 42, 32, 255))
cx, cy = W // 2, H // 2
for r, c in ((150, (92, 28, 22, 255)), (138, (226, 178, 92, 255)), (124, (52, 96, 102, 255)), (96, (226, 178, 92, 255)),
             (84, (150, 44, 34, 255)), (40, (232, 196, 120, 255)), (22, (52, 96, 102, 255))):
    d.polygon([(cx, cy - r * 0.78), (cx + r * 1.25, cy), (cx, cy + r * 0.78), (cx - r * 1.25, cy)], fill=c)
for y in range(6, H - 6, 7):
    L = F - 4 + random.randint(-6, 0); d.line([(x0 - L, y), (x0, y)], fill=(236, 222, 190, 255), width=3)
    L = F - 4 + random.randint(-6, 0); d.line([(x1, y), (x1 + L, y)], fill=(236, 222, 190, 255), width=3)
px = im.load()
for y in range(H):
    for x in range(W):
        r, g, b, a = px[x, y]
        if a == 0: continue
        n = (1 if (x // 3 + y // 3) % 2 else -1) * 5 + random.randint(-7, 7)
        px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)), a)
im.save(j('custom', 'T_Rug.png'))
print('prepared', DL)
