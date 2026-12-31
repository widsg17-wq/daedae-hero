#!/usr/bin/env python3
"""새 보스 8종·쓰러진 용사의 그림자 3종의 임시 그림. 정식 그림이 있으면 건너뛴다(--force로 다시)."""
import os, sys
from PIL import Image, ImageDraw
from temp_class_art import A, load, hue, hx, put, ball, star, flake, arc
E_ = lambda n: Image.open(A + f'enemies/enemy_{n}.png').convert('RGBA')
B_ = lambda n: Image.open(A + f'bosses/boss_{n}.png').convert('RGBA')
INK = hx('1a1626')


def base(im, size=176, tint=None, sat=.9, val=1.0):
    c = Image.new('RGBA', (192, 192), (0, 0, 0, 0)); s = im.crop(im.getbbox())
    if tint: s = hue(s, tint, sat, val)
    k = size / s.height; s = s.resize((int(s.width * k), size), 0)
    c.alpha_composite(s, (max(0, 96 - s.width // 2), 190 - size)); return c


def gray(im, k=1.0, t=(1, 1, 1)):
    im = im.copy(); p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]; v = (r * .35 + g * .45 + b * .2) * k; p[x, y] = tuple(min(255, int(v * q)) for q in t) + (a,)
    return im


def chain(im, pts, r=6):
    d = ImageDraw.Draw(im)
    for i, (x, y) in enumerate(pts):
        w = (r, r * .6) if i % 2 else (r * .6, r)
        d.ellipse([x - w[0], y - w[1], x + w[0], y + w[1]], outline=INK, width=6); d.ellipse([x - w[0], y - w[1], x + w[0], y + w[1]], outline=hx('b8c4d8'), width=3)


def warden():
    im = base(gray(E_('ogre'), 1.0, (.8, .95, 1.15)), 172); d = ImageDraw.Draw(im)
    chain(im, [(52 + i * 11, 78 + abs(i - 4) * -2 + 12) for i in range(9)], 8); chain(im, [(168, 108 + i * 9) for i in range(6)], 7)
    ball(im, 166, 164, 20, '5a6478'); [star(im, 166 + dx, 164 + dy, 5, 'cfd8e8', 4, .4) for dx, dy in ((-20, 0), (20, 0), (0, -20))]
    d.rectangle([72, 22, 124, 34], fill=hx('3a4458'), outline=INK, width=2); d.rectangle([82, 8, 114, 24], fill=hx('4a566e'), outline=INK, width=2); return im
def golem():
    im = base(gray(E_('muddy'), 1.55, (1.0, .93, .82)), 180); d = ImageDraw.Draw(im)
    for q in ([(70, 60), (84, 74), (78, 92)], [(118, 90), (106, 108), (116, 126)], [(60, 120), (74, 130), (70, 150)]): d.line(q, fill=INK, width=3); d.line([(x + 1, y + 1) for x, y in q], fill=hx('ffd27a'), width=1)
    d.polygon([(96, 96), (112, 108), (108, 130), (84, 130), (80, 108)], fill=hx('8a7a62'), outline=INK); star(im, 96, 114, 11, 'ffd27a', 5); put(im, load('icons', 'stat_dex'), 30, 60, 20, 30, '5fa04a'); return im
def warlord():
    im = base(E_('orc_warrior'), 182); put(im, load('items', 'executioner_axe'), 96, 152, 92, 8); put(im, load('items', 'berserker_helm'), 62, 98, 26)
    d = ImageDraw.Draw(im); d.polygon([(38, 60), (62, 66), (58, 170), (26, 160)], fill=hx('8a2a3a'), outline=INK); return im
def gardener():
    im = base(hue(E_('doc'), '5a7a3a', 2.6, 1.7), 180); d = ImageDraw.Draw(im)
    for x, y, c in ((66, 24, 'ff7ab0'), (100, 12, 'ffd24a'), (128, 30, 'b99aff'), (60, 100, 'ff7ab0'), (134, 118, 'ffd24a')): star(im, x, y, 13, c, 6, .55); ball(im, x, y, 4, 'fff0b0')
    for q in ([(60, 186), (44, 150), (56, 120), (40, 92)], [(134, 186), (152, 156), (142, 128), (160, 96)]): d.line(q, fill=INK, width=8); d.line(q, fill=hx('5fa04a'), width=5)
    return im
def forge():
    im = base(hue(E_('wogol'), 'd8562a', 1.1, .82), 176) if False else base(hue(E_('big_zombie'), 'd8502a', 1.25, .95), 178); put(im, load('items', 'warhammer'), 104, 154, 82, 0, 'ff8a3a'); d = ImageDraw.Draw(im)
    d.polygon([(66, 104), (124, 104), (130, 160), (60, 160)], fill=hx('4a3a34'), outline=INK); d.polygon([(78, 122), (112, 122), (114, 146), (76, 146)], fill=hx('ff8a2a'), outline=INK); d.polygon([(86, 128), (104, 128), (104, 144), (86, 144)], fill=hx('ffe27a'))
    for x in (76, 96, 116): d.polygon([(x - 9, 26), (x, 2), (x + 9, 26)], fill=hx('ff9a3a'), outline=INK)
    return im
def scale():
    im = Image.new('RGBA', (192, 192), (0, 0, 0, 0)); d = ImageDraw.Draw(im); g = hx('e8b84a'); g2 = hx('9a6a2a')
    d.ellipse([56, 172, 136, 190], fill=g2, outline=INK, width=3); d.polygon([(88, 50), (104, 50), (110, 178), (82, 178)], fill=g, outline=INK); d.line([(92, 54), (88, 172)], fill=hx('fff0b0'), width=3)
    for a, w, c in ((None, 15, INK), (None, 10, g)): d.line([(26, 65), (164, 43)], fill=c, width=w)
    for x, y, it in ((30, 65, 0), (160, 43, 1)):
        for dx in (-22, 22): d.line([(x, y), (x + dx, y + 52)], fill=INK, width=5); d.line([(x, y), (x + dx, y + 52)], fill=hx('fff0b0'), width=2)
        if it: [d.ellipse([x + q - 8, y + 38 - r, x + q + 8, y + 50 - r], fill=hx('ffe27a'), outline=INK, width=2) for q, r in ((-12, 0), (10, 0), (0, 9))]
        else: put(im, load('items', 'leather_boots'), 32, x, y + 40)
        d.chord([x - 28, y + 34, x + 28, y + 72], 0, 180, fill=g, outline=INK, width=3)
    d.ellipse([68, 14, 124, 70], fill=hx('2a1a3a'), outline=INK, width=4); d.ellipse([72, 18, 120, 66], outline=g, width=5); put(im, load('icons', 'trait_far_sight'), 40, 96, 42); return im
def king(cls):
    im = base(B_('demon_king'), 184)
    im = hue(im, '6a4ad8', .9, .8) if cls == 'rogue' else hue(im, '3a7ad8', 1.0, 1.05)
    if cls == 'rogue': put(im, load('items', 'shadow_fang'), 80, 160, 120, 180); put(im, load('items', 'shadow_fang'), 80, 32, 120, 180, None, 1, True); put(im, load('items', 'shadow_mask'), 46, 96, 40)
    else: put(im, load('items', 'archsage_rod'), 120, 158, 96, 20); put(im, load('items', 'stargazer_hat'), 78, 96, 22); star(im, 40, 60, 12, 'ffe27a'); star(im, 28, 104, 8, 'bfe0ff'); star(im, 56, 24, 7, 'bfe0ff')
    return im
def shade(n):
    s = Image.open(A + f'characters/{n}_m.png').convert('RGBA'); s = gray(s, .42, (.8, .72, 1.5)); p = s.load(); W, H = s.size
    s = s.resize((W * 2, H * 2), 0); d = ImageDraw.Draw(s); p = s.load()
    for y in range(s.height):
        for x in range(s.width):
            if p[x, y][3] and y > s.height * .62: q = p[x, y]; p[x, y] = q[:3] + (int(255 * max(.25, 1 - (y / s.height - .62) * 1.7)),)
    return s
if __name__ == '__main__':
    F = {'boss_warden': warden, 'boss_golem': golem, 'boss_warlord': warlord, 'boss_gardener': gardener, 'boss_forge': forge, 'boss_scale': scale, 'boss_king_rogue': lambda: king('rogue'), 'boss_king_mage': lambda: king('mage'),
         'shade_warrior': lambda: shade('hero_knight'), 'shade_rogue': lambda: shade('hero_rogue'), 'shade_mage': lambda: shade('hero_mage')}
    for k, f in F.items():
        if '--force' in sys.argv or not os.path.exists(A + f'bosses/{k}.png'): f().save(A + f'bosses/{k}.png'); print(k)
