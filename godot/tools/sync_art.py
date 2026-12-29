#!/usr/bin/env python3
"""오너가 올린 생성 그림(public/assets/custom/gen/*@3x.png)을 godot/assets로 복사한다. 게임이 쓰는 이름만."""
import glob, json, os, shutil
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
it = json.load(open(f'{R}/data/items.json'))
use = {x['id'] for x in it['bases'] + it['named']}
n = 0
for f in glob.glob(f'{R}/../public/assets/custom/gen/*/*@3x.png'):
    sub, b = f.split('/')[-2], os.path.basename(f).replace('@3x', '')
    if b.startswith('ref_') or (b.startswith('item_') and b[5:-4] not in use):
        continue
    d = f'{R}/assets/{sub}/{b}'
    if not os.path.exists(d) or open(d, 'rb').read() != open(f, 'rb').read():
        os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copy(f, d); n += 1; print(sub, b)
print(n, '개 갱신')
