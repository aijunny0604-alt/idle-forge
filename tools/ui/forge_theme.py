"""단조(Forge) 테마 생성기 — css/*.css 의 밝은 크림·파스텔 UI를 '어두운 흑단 + 황동' 톤으로 바꾸는 덮어쓰기 층을 만든다.

사용: python -I tools/ui/forge_theme.py   (저장소 루트에서)
출력: css/forge.gen.css  (index.html 에서 cozy.css 등 뒤, css/forge.css 앞에 로드)

원리
- 각 규칙에서 '밝은 색 리터럴(#fff 등)·둥근 반경(알약/큰 반경)·장난감 입술 그림자(0 4px 0 색)'가 든 선언만 골라
  같은 선택자로 변환된 값을 다시 선언한다. 변수(--cz-*)는 css/forge.css 에서 직접 재정의하므로 여기선 건드리지 않는다.
- 원본 파일은 수정하지 않는다. 원본을 고치면 이 스크립트를 다시 돌리면 된다.
"""
import re, os, colorsys, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = ['style.css', 'scav.css', 'hunt.css', 'mine.css', 'emoji.css', 'fx.css', 'cozy.css', 'equip.css', 'dungeon.css', 'town.css', 'intro.css']
OUT = os.path.join(ROOT, 'css', 'forge.gen.css')

NAMED = {'white': (255, 255, 255, 1.0), '#fff': (255, 255, 255, 1.0)}
COL_RE = re.compile(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\([^)]*\)|\bwhite\b')


def parse(c):
    c = c.strip()
    if c.lower() == 'white': return (255, 255, 255, 1.0)
    if c.startswith('#'):
        h = c[1:]
        if len(h) in (3, 4): h = ''.join(x * 2 for x in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (r, g, b, a)
    m = re.match(r'rgba?\(([^)]*)\)', c)
    if m:
        p = [x.strip() for x in re.split(r'[ ,/]+', m.group(1)) if x.strip()]
        try:
            r, g, b = [float(x) for x in p[:3]]
            a = float(p[3]) if len(p) > 3 else 1.0
            return (r, g, b, a)
        except ValueError:
            return None
    return None


def fmt(r, g, b, a):
    r, g, b = [max(0, min(255, round(x))) for x in (r, g, b)]
    if a >= 0.999: return '#%02x%02x%02x' % (r, g, b)
    return 'rgba(%d,%d,%d,%.2f)' % (r, g, b, a)


def hls(rgb):
    return colorsys.rgb_to_hls(*(x / 255 for x in rgb[:3]))


def from_hls(h, l, s, a):
    r, g, b = colorsys.hls_to_rgb(h, max(0, min(1, l)), max(0, min(1, s)))
    return fmt(r * 255, g * 255, b * 255, a)


def surface(c):
    """배경·테두리용: 밝은 면 → 어두운 흑단(색조 약간 유지), 중간 강조색 → 깊게."""
    h, l, s = hls(c); a = c[3]
    if l >= 0.80:
        return from_hls(h if s > .08 else 0.07, 0.085 + (1 - l) * 0.45, min(s, .9) * 0.32 + 0.12, a)
    if l >= 0.55:
        return from_hls(h, l * 0.48, s * 0.62, a)
    return from_hls(h, l * 0.62, s * 0.8, a)


def ink(c):
    """글자색: 어두운 글자 → 양피지색, 밝은 강조 → 살짝 낮춤."""
    h, l, s = hls(c); a = c[3]
    if l < 0.5:
        return from_hls(h, 0.90 - l * 0.38, s * 0.28, a)
    if l > 0.9:
        return fmt(240, 230, 212, a)
    return from_hls(h, max(l, 0.70), s * 0.72, a)


def is_light(c):
    return c is not None and hls(c)[1] >= 0.55 and c[3] > 0.05


def map_colors(val, fn, only_light=True):
    def rep(m):
        c = parse(m.group(0))
        if c is None: return m.group(0)
        if only_light and not is_light(c): return m.group(0)
        return fn(c)
    return COL_RE.sub(rep, val)


def split_top(val, sep=','):
    out, depth, cur = [], 0, ''
    for ch in val:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == sep and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return out


LEN = r'(-?[\d.]+)(px)?'


def shadow(val, text=False):
    parts = []
    for p in split_top(val):
        q = p.strip()
        if not q or q == 'none': parts.append(q); continue
        if 'var(' in q and not COL_RE.search(q):
            # 토큰 그림자(var(--cz-rim) 등)는 forge.css 에서 재정의됨
            parts.append(q); continue
        inset = q.startswith('inset')
        body = q[5:].strip() if inset else q
        cm = COL_RE.search(body)
        col = parse(cm.group(0)) if cm else None
        nums = re.findall(r'-?[\d.]+(?:px)?', COL_RE.sub('', body).replace('var(', ' var('))
        nums = [float(n.replace('px', '')) for n in nums[:4]] + [0, 0, 0, 0]
        x, y, blur, spread = nums[:4]
        if text:
            if col is not None and is_light(col): continue  # 흰 엠보스 → 제거
            parts.append(q); continue
        light = col is not None and is_light(col)
        # 장난감 '입술'(번짐 없는 아래 오프셋) → 제거
        if blur == 0 and spread == 0 and (abs(y) > 0 or abs(x) > 0):
            continue
        # 링(0 0 0 Npx) → 1px 황동/색 테두리
        if x == 0 and y == 0 and blur == 0 and spread > 0:
            if light and hls(col)[1] > 0.9:
                c2 = 'rgba(201,162,92,.30)' if inset else 'rgba(201,162,92,.42)'
            elif col is not None:
                c2 = surface(col) if light else fmt(*col)
                h, l, s = hls(parse(c2) or col)
                c2 = from_hls(h, max(l, .45), s, .85)
            else:
                c2 = 'rgba(201,162,92,.4)'
            parts.append(('inset ' if inset else '') + '0 0 0 %dpx %s' % (min(spread, 1.5) if spread < 6 else 2, c2)); continue
        # 번짐 그림자: 밝은 색 → 어두운 그림자, 색 글로우 → 절반
        if col is None:
            parts.append(q); continue
        h, l, s = hls(col)
        if light and s < 0.35:
            c2 = 'rgba(0,0,0,%.2f)' % min(.45, col[3] * 1.6 + .1)
        elif s >= 0.35 and l > 0.35:
            c2 = fmt(*col[:3], col[3] * 0.45)
        else:
            c2 = 'rgba(0,0,0,%.2f)' % min(.5, col[3] * 1.4 + .08)
        blur2 = min(blur, 28)
        parts.append('%s%gpx %gpx %gpx %gpx %s' % ('inset ' if inset else '', x, min(y, 10), blur2, spread, c2))
    parts = [p for p in parts if p]
    return ','.join(parts) if parts else 'none'


def radius(val):
    def rep(m):
        n = float(m.group(1))
        if n >= 999: return '3px'
        if n >= 24: return '6px'
        if n >= 12: return '4px'
        if n >= 7: return '3px'
        return m.group(0)
    return re.sub(r'(?<![\w-])([\d.]+)px', rep, val)


BG_PROPS = ('background', 'background-color', 'background-image', 'border', 'border-color', 'border-top', 'border-bottom', 'border-left', 'border-right',
            'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'outline', 'outline-color', 'fill', 'stroke', 'scrollbar-color', 'caret-color', 'accent-color', '-webkit-text-stroke')


def convert_decl(prop, val):
    p = prop.strip().lower(); v = val.strip()
    imp = ''
    if v.endswith('!important'): imp = '!important'; v = v[:-10].strip()
    nv = None
    if p in BG_PROPS:
        if COL_RE.search(v):
            t = map_colors(v, surface)
            if t != v: nv = t
    elif p == 'color' or p == '-webkit-text-fill-color':
        if COL_RE.search(v):
            t = map_colors(v, ink, only_light=False)
            if t != v: nv = t
    elif p == 'box-shadow':
        if COL_RE.search(v):
            t = shadow(v)
            if t.replace(' ', '') != v.replace(' ', ''): nv = t
    elif p == 'text-shadow':
        if COL_RE.search(v):
            t = shadow(v, text=True)
            if t.replace(' ', '') != v.replace(' ', ''): nv = t
    elif p == 'filter' and 'drop-shadow' in v:
        t = re.sub(r'drop-shadow\(0 0 0 (#fff|white)\)', 'drop-shadow(0 0 0 transparent)', v)
        if t != v: nv = t
    elif p.startswith('border') and 'radius' in p:
        t = radius(v)
        if t != v: nv = t
    if nv is None: return None
    return '%s:%s%s' % (prop.strip(), nv, imp)


def strip_comments(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S)


def blocks(s):
    """최상위 {선택자, 본문} 을 순서대로. 중첩 @media/@supports 는 재귀."""
    i, n = 0, len(s)
    while i < n:
        j = s.find('{', i)
        if j < 0: break
        sel = s[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if s[k] == '{': depth += 1
            elif s[k] == '}': depth -= 1
            k += 1
        body = s[j + 1:k - 1]
        yield sel, body
        i = k


def convert_rules(text, indent=''):
    out = []
    for sel, body in blocks(text):
        if sel.startswith('@media') or sel.startswith('@supports'):
            inner = convert_rules(body, indent + '  ')
            if inner: out.append('%s%s{\n%s\n%s}' % (indent, sel, inner, indent))
            continue
        if sel.startswith('@keyframes'):
            inner = convert_rules(body, indent + '  ')
            # 키프레임은 통째로 다시 선언해야 같은 이름을 덮는다
            frames = []
            for fsel, fbody in blocks(body):
                decls = []
                for d in split_top(fbody, ';'):
                    if ':' not in d: continue
                    pr, va = d.split(':', 1)
                    c = convert_decl(pr, va)
                    decls.append(c if c else '%s:%s' % (pr.strip(), va.strip()))
                frames.append('%s%s{%s}' % (indent + '  ', fsel, ';'.join(decls)))
            if inner: out.append('%s%s{\n%s\n%s}' % (indent, sel, '\n'.join(frames), indent))
            continue
        if sel.startswith('@') or sel.startswith(':root'): continue
        decls = []
        for d in split_top(body, ';'):
            if ':' not in d or d.strip().startswith('--'): continue
            pr, va = d.split(':', 1)
            if va.strip().startswith('//'): continue
            c = convert_decl(pr, va)
            if c: decls.append(c)
        if decls:
            out.append('%s%s{%s}' % (indent, sel, ';'.join(decls)))
    return '\n'.join(out)


def main():
    res = ['/* 자동 생성 — tools/ui/forge_theme.py (손으로 고치지 말 것). 밝은 리터럴 색·큰 반경·입술 그림자를 흑단+황동 톤으로 덮음 */']
    for f in SRC:
        p = os.path.join(ROOT, 'css', f)
        if not os.path.exists(p): continue
        body = convert_rules(strip_comments(open(p, encoding='utf-8').read()))
        if body: res.append('/* ---- %s ---- */\n%s' % (f, body))
    open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(res) + '\n')
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
