#!/usr/bin/env python3
"""
Briscola Ternana - icona dell'app: BRISCOLA dietro la testa del Thyrus dell'asso di denari.
Uso (dalla radice):  python3 tools/icona.py     (serve Pillow con FreeType+Brotli per leggere il .woff2)
Scrive icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, favicon-64.png.
"""
import math
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'icons')
N = 1024  # lato di lavoro
GREEN_IN, GREEN_OUT, CREAM, DARK = '#3f9a76', '#1d5540', '#FDFAF3', '#0f3426'


def head():
    """Testa e collo del Thyrus, scontornati dalla carta (coordinate in mezzi pixel del ritaglio)."""
    k = 3
    a = Image.open(os.path.join(ROOT, 'assets/cards/denari_1.png')).convert('RGB').crop((40, 20, 624, 440))
    a = a.resize((a.width * k, a.height * k), Image.LANCZOS)
    f = a.copy()
    for x, y in ((125, 150), (340, 250)):
        ImageDraw.floodfill(f, (x * k, y * k), (255, 0, 255), thresh=150)
    keep = ImageChops.difference(f, Image.new('RGB', f.size, (255, 0, 255))).convert('L').point(lambda v: 255 if v else 0)
    # via le ali, il cerchio e la cornice della carta; l'arco segue la pallina in cima alla corona
    ball = [(532 + 18.5 * math.cos(math.pi * t / 12), 57 - 18.5 * math.sin(math.pi * t / 12)) for t in range(12, -1, -1)]
    poly = [(270, 46), (500, 46), (513, 62)] + ball + [(552, 62), (566, 46), (940, 46), (940, 520), (712, 600), (712, 642), (406, 642), (400, 600), (270, 480)]
    p = Image.new('L', a.size, 0)
    ImageDraw.Draw(p).polygon([(x * k / 2, y * k / 2) for x, y in poly], fill=255)
    a.putalpha(ImageChops.multiply(keep, p).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(2)))
    return a.crop(a.getchannel('A').getbbox())


def word():
    font = ImageFont.truetype(os.path.join(ROOT, 'assets/fonts/anton-latin-400-normal.woff2'), 400)
    t = Image.new('L', (2400, 800), 0)
    d, x = ImageDraw.Draw(t), 40
    for ch in 'BRISCOLA':
        d.text((x, 40), ch, font=font, fill=255)
        x += font.getlength(ch) + 6
    return t.crop(t.getbbox())


def shadow(img, mask, xy, blur, alpha):
    m = Image.new('L', (N, N), 0)
    m.paste(mask.point(lambda v: int(v * alpha)), xy)
    img.paste((0, 0, 0), (0, 0), m.filter(ImageFilter.GaussianBlur(blur)))


def arc(wd, r_out, height, degrees):
    """La scritta piegata ad arco attorno al centro dell'icona (raggi in frazioni del lato)."""
    S = N * 2
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S - .5
    r, a = np.hypot(x, y), np.degrees(np.arctan2(x, -y))
    u, v = (a / degrees + .5) * wd.width, (r_out - r) / height * wd.height
    ok = (u >= 0) & (u < wd.width) & (v >= 0) & (v < wd.height)
    out = np.zeros((S, S), np.uint8)
    out[ok] = np.asarray(wd)[v[ok].astype(int), u[ok].astype(int)]
    return Image.fromarray(out).resize((N, N), Image.LANCZOS)


def icon(hd, wd, head_w, word_w=0, word_y=0, bent=None, dx=6):
    """Misure in frazioni del lato. Senza word_w né bent: solo il drago."""
    g = Image.radial_gradient('L').resize((N * 2, N * 2)).crop((N // 2, N // 4, N // 2 + N, N // 4 + N))
    img = Image.composite(Image.new('RGB', (N, N), GREEN_OUT), Image.new('RGB', (N, N), GREEN_IN), g)
    if bent:
        t, x, y = arc(wd, *bent), 0, 0
    elif word_w:
        w = round(N * word_w)
        t = wd.resize((w, round(wd.height * w / wd.width)), Image.LANCZOS)
        x, y = (N - w) // 2, round(N * word_y)
    if bent or word_w:
        shadow(img, t, (x + 8, y + 16), 10, .5)
        for k in range(9, 0, -1):
            img.paste(DARK, (x, y + k), t)
        img.paste(CREAM, (x, y), t)
    w = round(N * head_w)
    h = hd.resize((w, round(hd.height * w / hd.width)), Image.LANCZOS)
    xy = ((N - w) // 2 + dx, N - h.height + 2)
    shadow(img, h.getchannel('A'), (xy[0] + 14, xy[1] + 14), 16, .45)
    img.paste(h, xy, h)
    return img


if __name__ == '__main__':
    hd, wd = head(), word()
    full = icon(hd, wd, .80, .86, .065)
    # Android ritaglia l'icona (a cerchio si vede circa l'87% del lato): scritta ad arco lungo il bordo
    mask = icon(hd, wd, .72, bent=(.402, .165, 128), dx=2)
    small = icon(hd, wd, .92)  # a 64 px la scritta non si legge
    for im, size, name in ((full, 192, 'icon-192'), (full, 512, 'icon-512'), (mask, 512, 'icon-maskable-512'), (full, 180, 'apple-touch-icon'), (small, 64, 'favicon-64')):
        im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name + '.png'), optimize=True)
