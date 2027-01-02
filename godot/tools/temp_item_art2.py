#!/usr/bin/env python3
"""2027-01-03에 늘어난 장비의 임시 그림: 비슷한 기존 그림의 색을 바꾼다. 정식 그림이 있으면 건너뛴다(--force로 다시)."""
import colorsys, json, os, sys
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); A = H + '/../assets/items/item_%s.png'; G = H + '/../../public/assets/custom/gen/items/item_%s@3x.png'


def tone(im, c):
    """가장 많은 색 쪽을 새 색으로 돌린다. 무채색에도 옅게 물들인다"""
    h, s, v = colorsys.rgb_to_hsv(*[int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]); p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a < 10: continue
            h0, s0, v0 = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            s1 = min(1, s0 * .55 + s * .6) * (0.5 if v0 > .92 and s0 < .1 else 1)
            p[x, y] = tuple(int(q * 255) for q in colorsys.hsv_to_rgb(h, s1, min(1, v0 * (.72 + .36 * v)))) + (a,)
    return im


n = 0
for k, (art, c) in json.load(open(H + '/item_art2.json')).items():
    if os.path.exists(A % k) and '--force' not in sys.argv: continue
    src = A % art if os.path.exists(A % art) else G % art
    im = Image.open(src).convert('RGBA')
    (tone(im, c) if c else im).save(A % k); n += 1
print(n, '개 그림')
