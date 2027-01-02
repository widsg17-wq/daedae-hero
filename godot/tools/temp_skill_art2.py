#!/usr/bin/env python3
"""2027-01-03에 늘어난 스킬 57개의 임시 아이콘. 정식 그림이 있으면 건너뛴다(--force로 다시)."""
import math, os, sys
from PIL import Image, ImageDraw
from temp_class_art import A, load, hx, put, D, star, ball, arc, bolt, flake, glow, hero
INK = hx('1a1626'); I = lambda n: load('items', n); C = lambda n: load('icons', n); PJ = lambda n: load('proj', n)
def H(i, n, s, x, y, a=1.0, t=None, rot=0, flip=False):
    im = Image.open(A + 'characters/hero_knight_m.png').convert('RGBA') if n == 'knight' else hero(n, False); put(i, im, s, x, y, rot, t, a, flip)
def EN(i, n, s, x, y, t=None, a=1.0): put(i, Image.open(A + f'enemies/enemy_{n}.png').convert('RGBA'), s, x, y, 0, t, a)
def poly(i, p, c, o=True): D(i).polygon(p, fill=hx(c), outline=INK if o else None)
def ln(i, p, c, w=3):
    D(i).line(p, fill=INK, width=w + 3); D(i).line(p, fill=hx(c), width=w)
def slash(i, cx, cy, r, a, c, w=6):
    for k in range(w): arc(i, cx + k * .5, cy, r - k, a + k * 3, a + 120 - k * 3, c if k < w - 2 else 'ffffff', 2)
def rings(i, cx, cy, rs, c, sq=.5):
    for k, r in enumerate(rs): D(i).ellipse([cx - r, cy - r * sq, cx + r, cy + r * sq], outline=hx(c if k % 2 == 0 else 'ffffff'), width=3)
def chainl(i, pts, c='b8c4d8'):
    for k, (x, y) in enumerate(pts):
        w, h = (5, 3) if k % 2 else (3, 5); D(i).ellipse([x - w, y - h, x + w, y + h], outline=INK, width=4); D(i).ellipse([x - w, y - h, x + w, y + h], outline=hx(c), width=2)
def spike(i, x, y, h, c, w=5): poly(i, [(x - w, y), (x, y - h), (x + w, y)], c); D(i).line([x - 1, y - 2, x, y - h + 3], fill=(255, 255, 255, 180), width=1)
def num(i, n, x, y, c='ffe14a'):
    for k in range(n): ball(i, x + k * 8, y, 3, c)
def wings(i, c='ffffff'): [poly(i, [(24 + s * 6, 26), (24 + s * 21, 12), (24 + s * 18, 22), (24 + s * 22, 24), (24 + s * 16, 30)], c) for s in (-1, 1)]
def speed(i, c): [D(i).line([2, y, 2 + w, y], fill=hx(c), width=2) for y, w in ((12, 12), (19, 8), (26, 13), (33, 9), (40, 12))]
def crow(i, x, y, s=1.0): poly(i, [(x - 11 * s, y - 6 * s), (x - 3 * s, y - 1 * s), (x, y - 4 * s), (x + 3 * s, y - 1 * s), (x + 11 * s, y - 6 * s), (x + 4 * s, y + 4 * s), (x - 4 * s, y + 4 * s)], '3a3450'); ball(i, x + 1, y - 2 * s, 1.5, 'ffe14a')

F = {
# 전사
'w_combo': ('8a4a1a', lambda i: (slash(i, 20, 30, 20, 200, 'ffb070'), slash(i, 24, 26, 20, 230, 'ffd9a0'), slash(i, 28, 20, 19, 260, 'ffe14a'), num(i, 3, 15, 43))),
'w_parry': ('9a7a2a', lambda i: (put(i, C('effect_barrier'), 36, 22, 26, 0, 'e8c05a'), star(i, 36, 12, 12, 'ffffff', 4, .3))),
'w_grab': ('4a566e', lambda i: (chainl(i, [(6 + k * 6, 40 - k * 5) for k in range(6)]), arc(i, 37, 11, 8, 150, 420, 'cfd8e8', 5), EN(i, 'goblin', 20, 36, 34))),
'w_stomp': ('7a5a3a', lambda i: (rings(i, 24, 37, (21, 14), 'ffd9a0', .38), put(i, I('iron_boots'), 32, 24, 20))),
'w_banner': ('8a2a1a', lambda i: (ln(i, [13, 46, 13, 4], '8a6a4a', 3), poly(i, [(15, 5), (42, 9), (35, 17), (42, 26), (15, 29)], 'e0503a'), star(i, 25, 17, 8, 'ffe14a', 5))),
'w_heart': ('8a1a2a', lambda i: (put(i, C('stat_hp'), 40, 24, 24), ln(i, [5, 26, 16, 26, 20, 17, 26, 34, 30, 26, 43, 26], 'ffffff', 2))),
'w_flurry': ('b04a1a', lambda i: [put(i, I('gauntlets'), 22, x, y) for x, y in ((12, 13), (33, 11), (14, 33), (35, 32), (24, 23))]),
'w_saw': ('6a5a4a', lambda i: (speed(i, 'd8c4a8'), ball(i, 28, 26, 16, 'a89078'), [D(i).ellipse(q, fill=hx('6a5644')) for q in ((18, 28, 24, 34), (30, 18, 36, 23), (30, 32, 37, 38))])),
'w_pillar': ('5a6078', lambda i: [spike(i, x, 44, h, 'cfd3e6') for x, h in ((8, 14), (17, 22), (27, 31), (39, 40))]),
'w_wall': ('5a4a3a', lambda i: [(ln(i, [x, 45, x, 15], '8a6a4a', 2), poly(i, [(x - 5, 16), (x, 3), (x + 5, 16)], 'cfd3e6')) for x in (8, 19, 30, 41)]),
'w_cleave': ('a0501a', lambda i: (ln(i, [4, 40, 16, 12, 28, 36, 43, 8], 'ffb070', 4), H(i, 'knight', 26, 35, 17))),
'w_spirit': ('1a5a8a', lambda i: (H(i, 'knight', 42, 24, 24, .8, '8ad0ff'), arc(i, 24, 24, 21, 200, 340, 'bfe8ff', 2))),
'w_spear': ('9a6a1a', lambda i: (ln(i, [4, 44, 36, 12], '8a6a4a', 4), poly(i, [(30, 10), (46, 2), (38, 18)], 'e8ecff'), [ball(i, *q, 3, 'ff5a4a') for q in ((14, 34), (24, 24))])),
'w_quake': ('8a4a1a', lambda i: (rings(i, 24, 30, (22, 15, 8), 'e8a050', .6), bolt(i, [(24, 4), (19, 15), (28, 20), (22, 31)], 'ffb050', 4))),
'w_boulder': ('7a5a4a', lambda i: (poly(i, [(9, 14), (38, 8), (42, 30), (14, 36)], 'b0a08c'), [D(i).line(q, fill=hx('6a5a4a'), width=2) for q in ((10, 21, 40, 15), (12, 29, 41, 23), (22, 12, 23, 19), (31, 18, 33, 24), (20, 27, 21, 34))], rings(i, 24, 42, (20,), 'ffd9a0', .2))),
'w_axes': ('8a4a2a', lambda i: (arc(i, 24, 24, 19, 0, 360, 'ffb070', 2), put(i, I('hatchet'), 25, 12, 14), put(i, I('hatchet'), 25, 36, 34, 180))),
'w_hand': ('7a3a2a', lambda i: (put(i, I('gauntlets'), 40, 24, 24), star(i, 37, 11, 9, 'ffe14a', 4, .3))),
'w_vault': ('6a7a3a', lambda i: (arc(i, 24, 32, 19, 190, 350, 'd8f0a0', 3), H(i, 'knight', 30, 25, 18), rings(i, 41, 41, (8,), 'ffd9a0', .4), poly(i, [(38, 30), (46, 30), (42, 39)], 'd8f0a0'))),
'w_run': ('a0301a', lambda i: (speed(i, 'ff9a5a'), H(i, 'knight', 36, 30, 24), put(i, PJ('fire'), 16, 14, 40))),
'w_chain': ('4a566e', lambda i: (chainl(i, [(44 - k * 6, 5 + k * 5) for k in range(5)]), H(i, 'knight', 30, 15, 31))),
# 도적
'r_combo': ('2f7a4a', lambda i: (slash(i, 22, 28, 20, 200, '8fe0b0'), slash(i, 28, 22, 20, 250, 'ffe14a'), put(i, I('dagger'), 22, 15, 33), num(i, 3, 16, 43))),
'r_snipe': ('2f6a5a', lambda i: (put(i, I('longbow'), 38, 18, 24), ln(i, [12, 34, 38, 9], 'd8f5e0', 2), poly(i, [(34, 8), (44, 3), (41, 14)], 'ffffff'))),
'r_parry': ('2a6a8a', lambda i: (put(i, I('dagger'), 34, 18, 26), put(i, I('dagger'), 34, 30, 26, 0, 'bfe8ff', 1, True), star(i, 24, 17, 12, 'ffffff', 4, .28))),
'r_spin': ('2f7a4a', lambda i: ([arc(i, 24, 25, r, a, a + 250, c, 4) for r, a, c in ((20, 0, 'd8f5e0'), (13, 120, '5fd47a'))], H(i, 'rogue', 24, 24, 24))),
'r_crow': ('5a5078', lambda i: (crow(i, 15, 16, 1.1), crow(i, 34, 24, 1.3), crow(i, 15, 37, 1.0))),
'r_luck': ('8a6a1a', lambda i: (poly(i, [(8, 16), (22, 10), (34, 18), (20, 25)], 'ffffff'), poly(i, [(8, 16), (20, 25), (20, 42), (8, 33)], 'd8d0e8'), poly(i, [(34, 18), (34, 34), (20, 42), (20, 25)], 'b0a8c8'), [ball(i, *q, 2.4, 'e0384a') for q in ((21, 17), (14, 29), (27, 26), (27, 33), (11, 23), (16, 35))], ball(i, 39, 11, 7, 'ffd24a'))),
'r_saw': ('5a6078', lambda i: (star(i, 25, 25, 21, 'cfd3e6', 12, .76), ball(i, 25, 25, 6, '4a4460'))),
'r_venom': ('3a7a1a', lambda i: (put(i, PJ('bone'), 26, 24, 20, 0, '9ae05a'), [ball(i, *q, 'b0f07a') for q in ((10, 38, 5), (37, 36, 6), (24, 41, 4), (38, 10, 3))])),
'r_bomb': ('8a3a1a', lambda i: (ball(i, 21, 29, 14, '3a3450'), ln(i, [30, 17, 36, 11], 'cbb8a0', 2), star(i, 39, 9, 8, 'ffb04a', 6, .45), put(i, I('dagger'), 16, 20, 30))),
'r_jump': ('5a3aa8', lambda i: (ln(i, [5, 40, 17, 12, 29, 36, 43, 9], 'b99aff', 3), [_ for _ in [H(i, 'rogue', 20, 12, 31, .6, '8a6aff'), H(i, 'rogue', 26, 34, 20)]])),
'r_wire': ('3a6a7a', lambda i: ([ln(i, [2, y, 46, y + 4], 'bfe8ff', 1) for y in (13, 23, 33)], [(D(i).line([x - 4, y - 4, x + 4, y + 4], fill=hx('ffffff'), width=2), D(i).line([x - 4, y + 4, x + 4, y - 4], fill=hx('ffffff'), width=2)) for x, y in ((11, 14), (26, 15), (40, 17), (18, 25), (34, 26), (11, 34), (27, 36), (41, 37))])),
'r_turret': ('6a5a2a', lambda i: ([ln(i, [24, 24, x, 44], '8a6a4a', 2) for x in (12, 24, 36)], arc(i, 24, 20, 15, 180, 360, 'c8965a', 4), ln(i, [24, 30, 24, 7], 'cfd3e6', 3), poly(i, [(19, 10), (24, 1), (29, 10)], 'ffffff'))),
'r_wolf': ('4a5a8a', lambda i: (ball(i, 36, 12, 8, 'ffe9a0'), EN(i, 'wogol', 36, 21, 28, 'a8b4d8'))),
'r_disc': ('4a5a9a', lambda i: (arc(i, 24, 24, 21, 120, 250, 'bfd0ff', 2), ball(i, 26, 23, 15, 'e8ecff'), [D(i).ellipse(q, fill=hx('b8c0e0')) for q in ((20, 24, 26, 30), (30, 16, 34, 20), (30, 27, 34, 31))])),
'r_moon': ('5a3aa8', lambda i: (poly(i, [(8, 42), (30, 38), (42, 22), (38, 5), (34, 21), (24, 31)], 'cbb4ff'), D(i).line([12, 40, 30, 33, 37, 20], fill=(255, 255, 255, 230), width=2), put(i, I('dagger'), 20, 14, 18))),
'r_step': ('4a2a8a', lambda i: (H(i, 'rogue', 32, 12, 26, .45, '8a6aff'), H(i, 'rogue', 36, 33, 23), D(i).line([8, 43, 40, 43], fill=hx('b99aff'), width=2))),
'r_wind': ('2a7a8a', lambda i: (speed(i, 'bfe8ff'), H(i, 'rogue', 36, 30, 24), arc(i, 32, 25, 20, 300, 420, 'bfe8ff', 2))),
'r_vault': ('2f7a4a', lambda i: (poly(i, [(2, 46), (2, 38), (12, 30), (22, 38), (22, 46)], '8a4a3a'), poly(i, [(28, 46), (28, 40), (37, 32), (46, 40), (46, 46)], '8a4a3a'), arc(i, 24, 30, 17, 200, 340, 'd8f5e0', 2), H(i, 'rogue', 26, 24, 16))),
# 마법사
'm_spark': ('a84a1a', lambda i: (ln(i, [8, 36, 22, 14, 38, 30], 'ff9a4a', 3), put(i, PJ('fire'), 18, 9, 36), put(i, PJ('fire'), 20, 22, 13), put(i, PJ('fire'), 22, 38, 31))),
'm_icicle': ('2a7ab8', lambda i: [(poly(i, [(x, y - 16), (x + 5, y), (x, y + 12), (x - 5, y)], 'bff0ff'), D(i).line([x - 1, y - 9, x - 1, y + 5], fill=(255, 255, 255, 230), width=2)) for x, y in ((11, 28), (24, 20), (37, 28))]),
'm_mirror': ('6a4ab8', lambda i: (D(i).ellipse([10, 3, 38, 37], fill=hx('e8b84a'), outline=INK, width=2), D(i).ellipse([14, 7, 34, 33], fill=hx('bfe0ff')), D(i).line([18, 26, 29, 12], fill=(255, 255, 255, 230), width=3), ln(i, [24, 38, 24, 45], 'e8b84a', 3))),
'm_ring': ('b03a1a', lambda i: ([put(i, PJ('fire'), 15, 24 + math.cos(a) * 16, 24 + math.sin(a) * 16) for a in [k * math.pi / 4 for k in range(8)]], arc(i, 24, 24, 10, 0, 360, 'ffe14a', 2))),
'm_cloud': ('5a5a8a', lambda i: ([ball(i, x, y, r, '8a8ca8') for x, y, r in ((14, 17, 9), (34, 17, 9), (24, 13, 11))], D(i).rectangle([9, 17, 39, 24], fill=hx('8a8ca8')), bolt(i, [(20, 24), (15, 33), (22, 35), (17, 45)], 'ffe14a', 3), bolt(i, [(33, 24), (29, 31), (35, 33), (31, 41)], 'ffe14a', 3))),
'm_know': ('2a4ab8', lambda i: (poly(i, [(4, 14), (23, 18), (23, 42), (4, 37)], 'f0e8d0'), poly(i, [(44, 14), (25, 18), (25, 42), (44, 37)], 'f0e8d0'), [D(i).line(q, fill=hx('8a7a9a'), width=1) for q in ((7, 21, 20, 24), (7, 26, 20, 29), (7, 31, 20, 34), (41, 21, 28, 24), (41, 26, 28, 29), (41, 31, 28, 34))], star(i, 24, 10, 9, 'ffe14a', 4, .3))),
'm_chain': ('9a7a1a', lambda i: (bolt(i, [(3, 24), (12, 12), (18, 30), (28, 10), (34, 32), (45, 18)], 'ffe14a', 4), [ball(i, *q, 3, 'ffffff') for q in ((12, 12), (28, 10), (34, 32))])),
'm_arcana': ('5a3a9a', lambda i: (poly(i, [(24, 3), (44, 40), (4, 40)], '3a2a6a'), put(i, PJ('fire'), 15, 24, 14), flake(i, 14, 33, 6), bolt(i, [(36, 25), (32, 31), (37, 32), (33, 39)], 'ffe14a', 2))),
'm_comet': ('4a3ab8', lambda i: [(ln(i, [x - 13, y - 13, x, y], '8a7aff', 3), star(i, x, y, r, 'ffe9a0', 5)) for x, y, r in ((20, 19, 7), (38, 24, 8), (24, 39, 8))]),
'm_spike': ('2a7ab8', lambda i: [spike(i, x, 45, h, 'bff0ff', 6) for x, h in ((9, 18), (20, 29), (33, 41), (42, 22))]),
'm_wall': ('b8401a', lambda i: (D(i).rectangle([2, 40, 46, 46], fill=hx('8a2a1a')), [put(i, PJ('fire'), 27, x, 28) for x in (9, 24, 39)])),
'm_tornado': ('3a7a8a', lambda i: [arc(i, 24 + s, y, r, -20, 200, c, 4) for s, y, r, c in ((0, 8, 20, 'ffffff'), (2, 16, 16, 'bfe8ff'), (-2, 24, 12, 'ffffff'), (1, 31, 8, 'bfe8ff'), (0, 38, 5, 'ffffff'))]),
'm_crystal': ('5a3ab8', lambda i: (poly(i, [(24, 2), (35, 20), (24, 40), (13, 20)], 'c79aff'), poly(i, [(24, 2), (29, 20), (24, 40), (22, 20)], 'f0e0ff', False), D(i).ellipse([12, 39, 36, 46], fill=hx('6a6480'), outline=INK), star(i, 39, 10, 6, 'ffffff', 4, .3))),
'm_bomb': ('5a3ab8', lambda i: (ball(i, 24, 25, 15, '8a5aff'), arc(i, 24, 25, 20, 270, 510, 'ffe14a', 3), D(i).line([24, 25, 24, 15], fill=(255, 255, 255, 255), width=2), D(i).line([24, 25, 31, 28], fill=(255, 255, 255, 255), width=2))),
'm_nova': ('1a6ab8', lambda i: (arc(i, 24, 24, 21, 0, 360, '9fe6ff', 2), arc(i, 24, 24, 17, 0, 360, 'ffffff', 1), flake(i, 24, 24, 15, 'ffffff'))),
'm_golem': ('2a6aa8', lambda i: (EN(i, 'ice_zombie', 42, 23, 25, '9fe6ff'), flake(i, 39, 11, 6))),
'm_blink': ('5a3ab8', lambda i: (H(i, 'mage', 30, 12, 29, .35, 'b99aff'), H(i, 'mage', 36, 34, 21), [star(i, x, y, 4, 'ffffff', 4, .3) for x, y in ((8, 9), (20, 15), (22, 40))])),
'm_wind': ('3a8a9a', lambda i: (arc(i, 24, 34, 18, 190, 350, 'ffffff', 2), H(i, 'mage', 32, 24, 18), [arc(i, 24, 41, r, 10, 170, 'bfe8ff', 2) for r in (8, 14, 20)])),
'm_haste': ('6a4ab8', lambda i: (put(i, C('stat_cdr'), 26, 14, 16, 0, 'ffe14a'), H(i, 'mage', 32, 31, 28), speed(i, 'cbb4ff'))),
}
if __name__ == '__main__':
    n = 0
    for k, (c, f) in F.items():
        p = A + f'icons/icon_skill_{k}.png'
        if os.path.exists(p) and '--force' not in sys.argv: continue
        im = glow(c); f(im); m = Image.new('L', (48, 48), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, 47, 47], 6, fill=255); im.putalpha(m); im.save(p); n += 1
    print(n, '개 그림')
