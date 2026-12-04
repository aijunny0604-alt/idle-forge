"""{name: [dataURL...]} JSON → 이름별 프레임·시트 (cap_decode 사용). 사용: python cap_split.py in.json outdir prefix"""
import sys, json, os, subprocess
src, out, pre = sys.argv[1:4]
t = open(src, encoding='utf-8').read(); d = json.loads(t[t.find('{'):t.rfind('}') + 1])
here = os.path.dirname(os.path.abspath(__file__))
for k, v in d.items():
    tmp = os.path.join(os.path.dirname(src), f'_cap_{k}.json'); open(tmp, 'w').write(json.dumps(v))
    subprocess.run([sys.executable, os.path.join(here, 'cap_decode.py'), tmp, out, f'{pre}_{k}'])
