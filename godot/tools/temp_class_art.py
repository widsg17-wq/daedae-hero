#!/usr/bin/env python3
"""도적·마법사의 임시 용사 그림과 스킬 아이콘. 정식 그림이 assets에 들어오면 그 파일은 건너뛴다(--force로 다시 그림)."""
import colorsys, math, os, sys
from PIL import Image, ImageDraw, ImageFilter
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/')
G = os.path.join(A, '../../public/assets/custom/gen/')
R = {'items': G + 'items/item_%s@3x.png', 'icons': G + 'icons/icon_%s@3x.png', 'proj': G + 'projectile/proj_%s@3x.png'}


def load(kind, n):
    return Image.open(R[kind] % n).convert('RGBA')


def hx(c, a=255):
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def hue(im, to, sat=1.0, val=1.0, only_red=False):
    im = im.copy(); p = im.load(); h0 = colorsys.rgb_to_hsv(*[v / 255 for v in hx(to)[:3]])[0]
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a < 10: continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if only_red and not ((h < .04 or h > .86) and s > .42): continue
            p[x, y] = tuple(int(q * 255) for q in colorsys.hsv_to_rgb(h0, min(1, s * sat), min(1, v * val))) + (a,)
    return im


# ---------- 용사 ----------
def hero(cls, fem):
    base = Image.open(A + 'characters/hero_child.png').convert('RGBA')
    im = Image.new('RGBA', (54, 72), (0, 0, 0, 0))
    ox, oy = 6, 18
    body = hue(base, '2e6b4f', .85, .62, True) if cls == 'rogue' else hue(base, '4a5ad8', .95, .95, True)
    im.paste(body, (ox, oy), body)
    d = ImageDraw.Draw(im); ink = hx('1a1626')
    if cls == 'rogue':
        # 두건과 눈가리개
        d.polygon([(14, 26), (17, 20), (27, 16), (37, 20), (40, 26), (38, 29), (16, 29)], fill=hx('234f3c'), outline=ink)
        d.line([(18, 23), (27, 19), (35, 22)], fill=hx('3f8a68'))
        d.rectangle([15, 29, 39, 31], fill=hx('16352a'))
        d.polygon([(39, 28), (47, 25), (46, 30), (40, 31)], fill=hx('234f3c'), outline=ink)
        w = load('items', 'dagger').resize((26, 26), 0); im.alpha_composite(w, (32, 40)) if False else im.paste(w, (30, 38), w)
        w2 = w.transpose(Image.FLIP_LEFT_RIGHT); im.paste(w2, (-2, 40), w2)
    else:
        hat = hue(load('items', 'wizard_hat'), '4a5ad8', 1, 1.05).crop(load('items', 'wizard_hat').getbbox()).resize((40, 36), 0)
        im.paste(hat, (7, 0), hat)
        w = load('items', 'starlight_wand').resize((28, 28), 0); im.paste(w, (29, 32), w)
    if fem:
        # 분홍 리본
        cx, cy = 14, 28
        d.polygon([(cx, cy), (cx - 7, cy - 4), (cx - 7, cy + 4)], fill=hx('ff7ab0'), outline=ink)
        d.polygon([(cx, cy), (cx + 7, cy - 4), (cx + 7, cy + 4)], fill=hx('ff7ab0'), outline=ink)
        d.rectangle([cx - 1, cy - 1, cx + 1, cy + 1], fill=hx('ffd0e4'))
    return im


# ---------- 스킬 아이콘 ----------
def glow(col):
    im = Image.new('RGBA', (48, 48), hx('17131f')); p = im.load(); c = hx(col)
    for y in range(48):
        for x in range(48):
            k = max(0, 1 - math.hypot(x - 23.5, y - 23.5) / 33); k = int(k * 6) / 6 * .62
            p[x, y] = tuple(int(q * (1 - k) + w * k) for q, w in zip(hx('17131f')[:3], c[:3])) + (255,)
    return im


def put(im, spr, size, x, y, rot=0, tint=None, alpha=1.0, flip=False):
    s = spr.crop(spr.getbbox())
    if tint: s = hue(s, tint, 1.2, 1.0)
    if flip: s = s.transpose(Image.FLIP_LEFT_RIGHT)
    k = size / max(s.size); s = s.resize((max(1, int(s.width * k)), max(1, int(s.height * k))), 0)
    if rot: s = s.rotate(rot, 0, expand=True)
    if alpha < 1: s.putalpha(s.getchannel('A').point(lambda v: int(v * alpha)))
    im.alpha_composite(s, (max(0, int(x - s.width / 2)), max(0, int(y - s.height / 2))))


D = lambda im: ImageDraw.Draw(im, 'RGBA')
def star(im, cx, cy, r, col, n=5, k=.42, a0=-90):
    D(im).polygon([(cx + math.cos(math.radians(a0 + i * 180 / n)) * (r if i % 2 == 0 else r * k), cy + math.sin(math.radians(a0 + i * 180 / n)) * (r if i % 2 == 0 else r * k)) for i in range(n * 2)], fill=hx(col), outline=hx('1a1626'))
def ball(im, x, y, r, col):
    d = D(im); d.ellipse([x - r, y - r, x + r, y + r], fill=hx(col), outline=hx('1a1626')); d.ellipse([x - r * .55, y - r * .6, x - r * .05, y - r * .1], fill=(255, 255, 255, 230))
def arc(im, x, y, r, a, b, col, w=3):
    D(im).arc([x - r, y - r, x + r, y + r], a, b, fill=hx(col), width=w)
def bolt(im, pts, col, w=4):
    d = D(im); d.line(pts, fill=hx('1a1626'), width=w + 3); d.line(pts, fill=hx(col), width=w); d.line(pts, fill=(255, 255, 255, 220), width=1)
def flake(im, x, y, r, col='d8f6ff'):
    d = D(im)
    for i in range(3):
        a = math.pi * i / 3 + math.pi / 6; dx, dy = math.cos(a) * r, math.sin(a) * r
        d.line([x - dx, y - dy, x + dx, y + dy], fill=hx(col), width=3)
        for s in (-1, 1):
            for q in (.6,):
                bx, by = x + dx * q * s, y + dy * q * s
                for t in (.6, -.6): d.line([bx, by, bx + math.cos(a + t) * r * .36 * s, by + math.sin(a + t) * r * .36 * s], fill=hx(col), width=2)

dag = lambda: load('items', 'dagger')
def skull(im): put(im, load('proj', 'bone'), 26, 24, 24)

def r_stab(i): put(i, dag(), 38, 24, 24); star(i, 36, 11, 8, 'ffe14a', 4, .3)
def r_fan(i):
    for a, x in ((60, 11), (30, 17), (0, 24), (-30, 31), (-60, 37)): put(i, dag(), 26, x, 26 - abs(24 - x) * -.35, 45 + a)
def r_star(i): star(i, 25, 23, 18, 'cfe6ff', 4, .34, -70); ball(i, 25, 23, 4, '4a5a78'); arc(i, 25, 23, 21, 120, 220, 'cfe6ff', 2)
def r_reflex(i):
    f = load('icons', 'stat_evade')
    put(i, f, 32, 14, 28, 0, '5fd47a', .35); put(i, f, 32, 22, 25, 0, '5fd47a', .6); put(i, f, 34, 31, 23)
def r_smoke(i):
    for x, y, r in ((14, 30, 10), (33, 30, 11), (24, 21, 12), (13, 19, 7), (36, 18, 7), (24, 34, 10)): D(i).ellipse([x - r, y - r, x + r, y + r], fill=(190, 194, 210, 235))
    for x, y, r in ((18, 27, 6), (31, 24, 6), (25, 33, 5)): D(i).arc([x - r, y - r, x + r, y + r], 20, 220, fill=hx('6a6e84'), width=2)
def r_mark(i): arc(i, 24, 24, 16, 0, 360, 'ff5a8a', 4); [D(i).line(q, fill=hx('ff5a8a'), width=3) for q in ((24, 2, 24, 14), (24, 34, 24, 46), (2, 24, 14, 24), (34, 24, 46, 24))]; ball(i, 24, 24, 4, 'ffd0e0')
def r_flurry(i):
    for k, c in enumerate(('ff8ab0', 'ffd0e0', 'ffffff')): D(i).line([6 + k * 11, 42, 20 + k * 11, 6], fill=hx(c), width=4)
    D(i).line([6, 14, 42, 36], fill=hx('ffffff'), width=3); put(i, dag(), 22, 35, 36)
def r_rain(i):
    for x, y in ((10, 14), (22, 27), (34, 12), (14, 38), (38, 34)): put(i, dag(), 20, x, y, 200)
def r_assas(i): put(i, load('icons', 'skill_shadowBlade'), 44, 24, 24, 0, None, .7); put(i, load('items', 'shadow_fang'), 34, 26, 24, 180)
def r_flask(i): D(i).polygon([(20, 6), (28, 6), (28, 17), (38, 34), (34, 42), (14, 42), (10, 34), (20, 17)], fill=hx('cfe6dc'), outline=hx('1a1626')); D(i).polygon([(16, 28), (32, 28), (36, 35), (33, 40), (15, 40), (12, 35)], fill=hx('7ad03a')); [ball(i, *q, 'c8ff8a') for q in ((20, 34, 3), (28, 32, 2), (26, 37, 2))]; D(i).rectangle([18, 4, 30, 8], fill=hx('8a5a3a'), outline=hx('1a1626'))
def _rog(i, s, x, y, a=1.0, t=None): put(i, hero('rogue', False), s, x, y, 0, t, a)
def r_clone(i): _rog(i, 32, 12, 24, .5, '6a5ad8'); _rog(i, 32, 36, 24, .5, '6a5ad8'); _rog(i, 40, 24, 25)
def r_pierce(i): D(i).polygon([(3, 45), (30, 14), (45, 3), (34, 18)], fill=hx('ffe9a0'), outline=hx('1a1626')); put(i, load('icons', 'trait_frail'), 24, 20, 27, 0, 'ff4a6a'); D(i).line([4, 44, 44, 4], fill=hx('ffffff'), width=2)
def r_trap(i):
    D(i).ellipse([5, 24, 43, 44], fill=hx('3a3450'), outline=hx('1a1626'))
    for k in range(5): x = 8 + k * 7; D(i).polygon([(x, 33), (x + 3, 10 if k % 2 else 16), (x + 6, 33)], fill=hx('cfd3e6'), outline=hx('1a1626'))
    arc(i, 24, 33, 18, 10, 170, 'ff8a5a', 3)
def r_eye(i): put(i, load('icons', 'trait_far_sight'), 42, 24, 24); star(i, 38, 11, 7, 'ffe14a', 4, .3)
def r_barrage(i):
    for k in range(8): a = k * 45; put(i, dag(), 19, 24 + math.cos(math.radians(a)) * 15, 24 + math.sin(math.radians(a)) * 15, -a + 45 - 90 + 90)
    arc(i, 24, 24, 7, 0, 300, '5fd47a', 3)
def r_tumble(i): _rog(i, 32, 26, 24); arc(i, 24, 24, 20, 150, 420, '5fd47a', 4); D(i).polygon([(34, 40), (44, 42), (42, 32)], fill=hx('5fd47a'))
def r_vanish(i): _rog(i, 42, 24, 25, .85, '6a5ad8'); [D(i).line([4, y, 44, y], fill=(23, 19, 31, 150), width=2) for y in range(6, 46, 6)]
def r_hook(i): bolt(i, [(5, 43), (28, 20)], 'cbb8a0', 3); arc(i, 32, 16, 10, 170, 420, 'cfd3e6', 5); D(i).polygon([(36, 26), (44, 30), (43, 20)], fill=hx('cfd3e6'), outline=hx('1a1626'))
def m_bolt(i): D(i).polygon([(4, 44), (20, 18), (32, 30)], fill=hx('7a5ad8', 170)); ball(i, 28, 20, 12, 'b99aff')
def m_breath(i): D(i).polygon([(5, 24), (42, 6), (46, 24), (42, 42)], fill=hx('9fe6ff', 150)); flake(i, 32, 24, 11); flake(i, 17, 24, 5); ball(i, 6, 24, 3, 'ffffff')
def m_orb(i): ball(i, 24, 24, 11, 'ffe14a'); [bolt(i, q, 'ffe14a', 2) for q in ([(16, 16), (11, 12), (12, 5)], [(33, 17), (38, 14), (43, 6)], [(17, 33), (10, 34), (5, 42)], [(33, 32), (36, 39), (44, 41)])]
def m_med(i): put(i, hero('mage', False), 38, 24, 26); arc(i, 24, 24, 21, 0, 360, '5aa9ff', 2); [ball(i, *q, 3, '8ad0ff') for q in ((5, 14), (43, 14), (24, 3))]
def m_siphon(i): [arc(i, 24, 24, r, a, a + 200, c, 3) for r, a, c in ((20, 0, '7a5ad8'), (14, 120, 'b99aff'), (8, 240, 'e0d0ff'))]; ball(i, 24, 24, 5, '5aa9ff')
def m_ward(i): put(i, load('icons', 'effect_barrier'), 40, 24, 24, 0, '5aa9ff'); star(i, 24, 25, 8, 'ffffff', 4, .3)
def m_fire(i): put(i, load('proj', 'fire'), 40, 24, 24)
def m_light(i): bolt(i, [(14, 3), (20, 18), (12, 22), (22, 44)], 'ffe14a', 4); bolt(i, [(32, 3), (28, 16), (37, 20), (32, 40)], 'ffe14a', 4)
def m_bliz(i): flake(i, 24, 22, 16); flake(i, 9, 38, 6); flake(i, 39, 38, 7); flake(i, 40, 9, 5)
def m_beam(i): d = D(i); d.line([2, 46, 46, 2], fill=hx('7a3ad8'), width=17); d.line([2, 46, 46, 2], fill=hx('c79aff'), width=10); d.line([2, 46, 46, 2], fill=hx('ffffff'), width=4)
def m_orbit(i): arc(i, 24, 24, 17, 0, 360, '7a5ad8', 1); put(i, hero('mage', False), 26, 24, 24); [ball(i, 24 + math.cos(a) * 17, 24 + math.sin(a) * 17, 6, 'c79aff') for a in (-.5, 1.6, 3.7)]
def m_meteor(i): D(i).polygon([(46, 1), (28, 34), (12, 22)], fill=hx('ff8a3a', 200)); D(i).polygon([(44, 3), (24, 32), (16, 24)], fill=hx('ffe14a', 200)); ball(i, 17, 31, 12, '8a4a3a'); [D(i).ellipse(q, fill=hx('5a2a2a')) for q in ((12, 30, 16, 34), (20, 33, 25, 38), (18, 23, 21, 26))]
def m_hole(i): [arc(i, 24, 24, r, a, a + 230, c, 4) for r, a, c in ((21, 20, '5a3ad8'), (16, 140, '8a5aff'), (11, 260, 'c79aff'))]; D(i).ellipse([17, 17, 31, 31], fill=hx('0a0612'), outline=hx('e0d0ff'))
def m_over(i): put(i, load('proj', 'fire'), 24, 24, 13); flake(i, 13, 34, 9); bolt(i, [(38, 22), (32, 32), (39, 33), (33, 45)], 'ffe14a', 3)
def m_fam(i):
    for x, y, c in ((13, 31, 'ff8a3a'), (35, 31, '9fe6ff'), (24, 15, 'ffe14a')): ball(i, x, y, 9, c); [D(i).rectangle([x + s, y, x + s + 1, y + 2], fill=hx('1a1626')) for s in (-3, 2)]
def m_time(i): put(i, load('icons', 'stat_cdr'), 40, 24, 24, 0, 'b99aff'); arc(i, 24, 24, 22, 200, 340, 'e0d0ff', 2)
def m_slide(i): D(i).polygon([(2, 38), (46, 30), (46, 42), (2, 46)], fill=hx('9fe6ff'), outline=hx('1a1626')); put(i, hero('mage', False), 34, 29, 20, -12); [D(i).line([3, y, 13, y], fill=hx('d8f6ff'), width=2) for y in (14, 21, 28)]
def m_phase(i): put(i, hero('mage', False), 40, 16, 25, 0, 'b99aff', .4); put(i, hero('mage', False), 40, 31, 25, 0, 'b99aff', .8)
def m_swap(i): ball(i, 12, 24, 8, '5aa9ff'); ball(i, 36, 24, 8, 'ff5a8a'); arc(i, 24, 24, 18, 200, 330, 'ffffff', 3); arc(i, 24, 24, 18, 20, 150, 'ffffff', 3); D(i).polygon([(36, 8), (44, 16), (34, 17)], fill=hx('ffffff')); D(i).polygon([(12, 40), (4, 32), (14, 31)], fill=hx('ffffff'))

def stat(kind):
    i = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    if kind == 'offstat': put(i, load('icons', 'stat_str'), 24, 13, 32); put(i, load('icons', 'stat_dex'), 24, 25, 13); put(i, load('icons', 'stat_int'), 24, 36, 32)
    else:
        put(i, load('icons', 'stat_dmgPct'), 42, 22, 25)
        if kind == 'crit': star(i, 36, 12, 11, 'ffe14a', 4, .3)
        else: star(i, 34, 14, 13, 'ff5a4a', 6, .5); star(i, 34, 14, 6, 'ffe14a', 6, .5)
    return i

COL = {'r_smoke': '8a90a8', 'r_mark': 'ff5a8a', 'r_flurry': 'b0305a', 'r_assas': '6a4ad8', 'r_flask': '4a8a2a', 'r_clone': '6a4ad8', 'r_pierce': 'c8963a', 'r_trap': '8a4a3a', 'r_eye': 'c8963a', 'r_vanish': '4a3a8a', 'r_hook': '8a7a5a',
       'm_breath': '3a8ac8', 'm_orb': '9a7a1a', 'm_light': '9a7a1a', 'm_bliz': '3a8ac8', 'm_fire': 'c84a1a', 'm_meteor': 'c84a1a', 'm_over': '6a4a8a', 'm_med': '2a5ac8', 'm_ward': '2a5ac8', 'm_slide': '3a8ac8'}
if __name__ == '__main__':
    force = '--force' in sys.argv; n = 0
    def save(im, p):
        global n
        if force or not os.path.exists(A + p): im.save(A + p); n += 1
    for c in ('rogue', 'mage'):
        for g in 'mf': save(hero(c, g == 'f'), f'characters/hero_{c}_{g}.png')
    i = Image.new('RGBA', (48, 48), (0, 0, 0, 0)); m_meteor(i); save(i, 'projectile/proj_meteor.png')
    for k in ('crit', 'critDmg', 'offstat'): save(stat(k), f'icons/icon_stat_{k}.png')
    for k, f in list(globals().items()):
        if k[:2] in ('r_', 'm_') and callable(f):
            im = glow(COL.get(k, '2f7a4a' if k[0] == 'r' else '5a3ab8')); f(im)
            m = Image.new('L', (48, 48), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, 47, 47], 6, fill=255); im.putalpha(m)
            save(im, f'icons/icon_skill_{k}.png')
    print(n, '개 그림')
