"""Playwright 캡처 JSON(dataURL 배열) → 프레임 jpg + 가로 콘택트 시트. 사용: python cap_decode.py in.json outdir name"""
import sys, json, base64, io, os
from PIL import Image
src, out, name = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
txt = open(src, encoding='utf-8').read()
i = txt.find('['); data = json.loads(txt[i:txt.rfind(']') + 1])
ims = []
for k, d in enumerate(data):
    im = Image.open(io.BytesIO(base64.b64decode(d.split(',', 1)[1]))).convert('RGB')
    im.save(os.path.join(out, f'{name}_{k:02d}.jpg'), quality=88); ims.append(im)
cols = min(3, len(ims)); rows = (len(ims) + cols - 1) // cols
w, h = ims[0].size
sheet = Image.new('RGB', (w * cols, h * rows))
for k, im in enumerate(ims): sheet.paste(im, ((k % cols) * w, (k // cols) * h))
sheet.save(os.path.join(out, f'{name}_sheet.jpg'), quality=85)
print(len(ims), 'frames ->', os.path.join(out, f'{name}_sheet.jpg'))
