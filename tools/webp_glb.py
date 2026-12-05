"""GLB/VRM 안의 PNG/JPEG 텍스처를 WebP로 재압축해 용량을 줄인다 (형상·VRM 확장은 그대로).
사용: python tools/webp_glb.py in.vrm out.vrm [--max 1024]
노멀맵(_nml/normal)은 고품질, 나머지 색상맵은 q=86. 4KB 미만 이미지는 그대로 둔다."""
import io, json, struct, sys
from PIL import Image

def main(src, dst, maxsz=1024):
    b = open(src, 'rb').read()
    magic, ver, total = struct.unpack_from('<III', b, 0)
    assert magic == 0x46546C67
    jl, jt = struct.unpack_from('<II', b, 12); j = json.loads(b[20:20 + jl])
    if len(j.get('buffers', [])) != 1 or 'EXT_meshopt_compression' in j.get('extensionsUsed', []):
        print(f'{src}: skip (multi-buffer/meshopt)'); return
    off = 20 + jl; bl, bt = struct.unpack_from('<II', b, off); binc = b[off + 8: off + 8 + bl]
    views = j['bufferViews']; data = [binc[v.get('byteOffset', 0): v.get('byteOffset', 0) + v['byteLength']] for v in views]
    normal_imgs = set()
    for m in j.get('materials', []):
        nt = m.get('normalTexture')
        if nt: normal_imgs.add(j['textures'][nt['index']].get('source'))
    saved = 0
    for i, im in enumerate(j.get('images', [])):
        if 'bufferView' not in im: continue
        raw = data[im['bufferView']]
        if len(raw) < 4096 or im.get('mimeType') == 'image/webp': continue
        img = Image.open(io.BytesIO(raw)); img.load()
        if max(img.size) > maxsz:
            s = maxsz / max(img.size); img = img.resize((max(1, round(img.size[0] * s)), max(1, round(img.size[1] * s))), Image.LANCZOS)
        name = (im.get('name') or '').lower()
        is_n = i in normal_imgs or 'nml' in name or 'normal' in name
        mode = 'RGBA' if ('A' in img.getbands() or img.mode == 'P') else 'RGB'
        img = img.convert(mode)
        if mode == 'RGBA' and img.getchannel('A').getextrema()[0] == 255: img = img.convert('RGB')
        out = io.BytesIO(); img.save(out, 'WEBP', quality=95 if is_n else 86, method=6)
        nb = out.getvalue()
        if len(nb) < len(raw) * 0.92:
            saved += len(raw) - len(nb); data[im['bufferView']] = nb; im['mimeType'] = 'image/webp'
    # 재패킹 (4바이트 정렬)
    nbin = bytearray()
    for v, d in zip(views, data):
        while len(nbin) % 4: nbin.append(0)
        v['byteOffset'] = len(nbin); v['byteLength'] = len(d); nbin += d
    while len(nbin) % 4: nbin.append(0)
    j['buffers'][0]['byteLength'] = len(nbin)
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    while len(js) % 4: js += b' '
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(nbin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(nbin), 0x004E4942) + bytes(nbin)
    open(dst, 'wb').write(out)
    print(f'{src}: {len(b)/1e6:.2f} -> {len(out)/1e6:.2f} MB')

if __name__ == '__main__':
    a = sys.argv[1:]; m = 1024
    if '--max' in a: k = a.index('--max'); m = int(a[k + 1]); del a[k:k + 2]
    main(a[0], a[1], m)
