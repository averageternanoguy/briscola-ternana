#!/usr/bin/env python3
"""
Briscola Ternana - asset preparation.

Run from the repo root:  python3 tools/prep_assets.py

Inputs  (kept in the repo, not loaded at runtime):
  assets/art/tavolo_raw.jpg (864x1536 top-down photo, cork coaster bottom-left), assets/art/avv_*_raw.jpg,
  assets/art/1000000488.png (white logo), 1000000489.png (black logo),
  assets/art/1000323114.png (ATG icon), assets/cards/*.png
Outputs (runtime):
  assets/art/tavolo.webp|.jpg      1080x1920 table with ATG icon branded on the cork coaster
  assets/art/tavolo_blur.jpg       small blurred/darkened backdrop for wide screens
  assets/art/avv_<level>.webp|.jpg 512x512 circular avatars
  assets/art/logo_white.webp|.png, logo_black.webp, icon_atg.webp
  assets/cards/webp/<w>/<id>.webp  card faces at 332w and 166w
  icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
The title logo (assets/art/title.svg/.webp/.png) is built by tools/build_title.js.
"""
import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'assets', 'art')
CARDS = os.path.join(ROOT, 'assets', 'cards')
ICONS = os.path.join(ROOT, 'icons')

GREEN = (0x2E, 0x77, 0x59)
CREAM = (0xFD, 0xFA, 0xF3)


def p(*a):
    return os.path.join(*a)


def icon_mask(size):
    """ATG icon (tower + ring) as a float mask 0..1 of the given square size."""
    ic = Image.open(p(ART, '1000323114.png')).convert('RGBA')
    ic = ic.resize((size, size), Image.LANCZOS)
    return np.asarray(ic.split()[3]).astype(np.float32) / 255.0, ic


def tower_only(size):
    """Tower symbol without the coloured ring (pixels inside 62% radius)."""
    m, ic = icon_mask(size)
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.hypot(xx - size / 2, yy - size / 2) / (size / 2)
    return m * (r < 0.80), ic


# ---------------------------------------------------------------- table
def find_coaster(src):
    """Locate the round cork coaster in the bottom-left of the raw photo.

    Cork = orange-brown hue with medium saturation, unlike the red/white gingham.
    Returns the least-squares circle (cx, cy, r) fitted to the cork boundary, ignoring
    the points on the image border (the coaster is cut by the left edge of the photo).
    Measured on the Dec 2026 photo (864x1536): centre ~(58, 1296), r ~192.
    """
    hsv = np.asarray(src.convert('HSV')).astype(np.float32)
    h, s, v = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
    m = (h > 18) & (h < 45) & (s > 0.25) & (v > 0.35) & (v < 0.9)
    Hh, Ww = m.shape
    roi = np.zeros_like(m)
    roi[int(Hh * 0.6):, :int(Ww * 0.55)] = True
    mi = Image.fromarray(((m & roi) * 255).astype(np.uint8))
    # morphological close then open (fills cork grain holes, drops stray pixels)
    mi = mi.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    mi = mi.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))
    c = np.asarray(mi) > 127
    inner = np.asarray(mi.filter(ImageFilter.MinFilter(3))) > 127
    ys, xs = np.nonzero(c & ~inner)
    keep = (xs > 6) & (xs < Ww - 6) & (ys < Hh - 6)
    xs, ys = xs[keep].astype(np.float64), ys[keep].astype(np.float64)
    A = np.c_[2 * xs, 2 * ys, np.ones_like(xs)]
    b = xs ** 2 + ys ** 2
    sel = np.ones(len(xs), bool)
    for _ in range(4):  # fit, drop the worst 20%, refit
        sol = np.linalg.lstsq(A[sel], b[sel], rcond=None)[0]
        cx, cy = sol[0], sol[1]
        r = np.sqrt(sol[2] + cx ** 2 + cy ** 2)
        res = np.abs(np.hypot(xs - cx, ys - cy) - r)
        sel = res <= np.percentile(res, 80)
    return float(cx), float(cy), float(r)


def build_table():
    src = Image.open(p(ART, 'tavolo_raw.jpg')).convert('RGB')
    W, H = 1080, 1920
    big = src.resize((W, H), Image.LANCZOS)
    big = big.filter(ImageFilter.UnsharpMask(radius=1.6, percent=55, threshold=2))
    base = np.asarray(big).astype(np.float32) / 255.0

    ccx, ccy, cr = find_coaster(src)
    print('coaster (raw px): centre (%.1f, %.1f) r %.1f' % (ccx, ccy, cr))
    s = W / src.width
    # The coaster is cut by the left edge of the photo and, on 19.5:9 / 20:9 phones, the
    # background (cover, centred) crops a further ~5% of the width on each side. So the
    # brand size is limited to the part of the cork that phones actually show.
    vis_l, vis_r = src.width * 0.09, ccx + cr
    d_raw = cr * 1.80  # Federico: logo as big as the whole coaster
    # Federico (17/12): the brand must sit on the coaster's real centre
    icx = ccx
    cx, cy, rad = icx * s, ccy * s, cr * s
    d = int(round(d_raw * s))
    m, _ = icon_mask(d)
    # stamp-like edge: tiny blur so it sits "in" the cork, not on top of it
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.55))
    m = np.asarray(mi).astype(np.float32) / 255.0
    x0, y0 = int(round(cx - d / 2)), int(round(cy - d / 2))
    # the coaster is cut by the photo's left and bottom edges: clip the stamp too
    ax0, ay0 = max(x0, 0), max(y0, 0)
    ax1, ay1 = min(x0 + d, W), min(y0 + d, H)
    m = m[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0]
    region = base[ay0:ay1, ax0:ax1]
    # cork texture: luminance high-pass -> ink sits less in the bright grains
    lum = region.mean(axis=2)
    lum_blur = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(3))).astype(np.float32) / 255.0
    grain = np.clip((lum - lum_blur) * 4.0, -0.5, 0.5)
    rng = np.random.default_rng(7)
    speck = rng.random(lum.shape).astype(np.float32)
    coverage = np.clip(0.88 - grain * 0.45 - (speck > 0.97) * 0.22, 0, 1)
    a = (m * coverage)[..., None]
    ink = np.array([0.30, 0.18, 0.11], np.float32)  # dark brown, multiplied
    region[:] = region * (1 - a) + region * ink * a
    base[ay0:ay1, ax0:ax1] = region

    out = Image.fromarray(np.clip(base * 255, 0, 255).astype(np.uint8))
    out.save(p(ART, 'tavolo.webp'), 'WEBP', quality=82, method=6)
    out.save(p(ART, 'tavolo.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
    # coaster crop for quick visual check
    k = ccx * s
    out.crop((0, int(cy - rad * 1.15), int(k + rad * 1.15), int(cy + rad * 1.15))).save('/tmp/coaster_check.png')

    blur = out.resize((270, 480), Image.LANCZOS).filter(ImageFilter.GaussianBlur(9))
    blur = Image.blend(blur, Image.new('RGB', blur.size, (16, 10, 8)), 0.45)
    blur.save(p(ART, 'tavolo_blur.jpg'), 'JPEG', quality=70, optimize=True)


# ---------------------------------------------------------------- portraits
def build_portraits():
    for lvl in ('facile', 'normale', 'inguastito'):
        im = Image.open(p(ART, 'avv_%s_raw.jpg' % lvl)).convert('RGB')
        # face in the upper half, hands + cards fully inside the circle
        box = (32, 0, 32 + 960, 960)
        sq = im.crop(box).resize((512, 512), Image.LANCZOS)
        sq = sq.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
        sq.save(p(ART, 'avv_%s.jpg' % lvl), 'JPEG', quality=84, optimize=True, progressive=True)
        # circular cut-out (antialiased via 4x supersampled mask)
        mk = Image.new('L', (2048, 2048), 0)
        ImageDraw.Draw(mk).ellipse((0, 0, 2047, 2047), fill=255)
        mk = mk.resize((512, 512), Image.LANCZOS)
        rgba = sq.convert('RGBA')
        rgba.putalpha(mk)
        rgba.save(p(ART, 'avv_%s.webp' % lvl), 'WEBP', quality=84, method=6)


# ---------------------------------------------------------------- logos + icons
def build_logos():
    w = Image.open(p(ART, '1000000488.png')).convert('RGBA')
    b = Image.open(p(ART, '1000000489.png')).convert('RGBA')
    for im, name in ((w, 'logo_white'), (b, 'logo_black')):
        bb = im.getbbox()
        im = im.crop(bb)
        r = im.resize((720, int(im.height * 720 / im.width)), Image.LANCZOS)
        r.save(p(ART, name + '.webp'), 'WEBP', quality=90, method=6)
        r.save(p(ART, name + '.png'), optimize=True)
    ic = Image.open(p(ART, '1000323114.png')).convert('RGBA').resize((256, 256), Image.LANCZOS)
    ic.save(p(ART, 'icon_atg.webp'), 'WEBP', quality=90, method=6)
    ic.save(p(ART, 'icon_atg.png'), optimize=True)

    os.makedirs(ICONS, exist_ok=True)

    def app_icon(size, scale, rounded=False):
        S = size * 4
        bg = Image.new('RGBA', (S, S), GREEN + (255,))
        m, _ = tower_only(int(S * scale))
        tw = Image.new('RGBA', m.shape[::-1], CREAM + (0,))
        tw.putalpha(Image.fromarray((m * 255).astype(np.uint8)))
        # crop the tower's bbox and centre it
        tw = tw.crop(tw.getbbox())
        bg.alpha_composite(tw, ((S - tw.width) // 2, (S - tw.height) // 2))
        return bg.resize((size, size), Image.LANCZOS)

    app_icon(192, 1.25).save(p(ICONS, 'icon-192.png'), optimize=True)
    app_icon(512, 1.25).save(p(ICONS, 'icon-512.png'), optimize=True)
    app_icon(512, 0.85).save(p(ICONS, 'icon-maskable-512.png'), optimize=True)
    app_icon(180, 1.2).convert('RGB').save(p(ICONS, 'apple-touch-icon.png'), optimize=True)
    app_icon(64, 1.35).save(p(ICONS, 'favicon-64.png'), optimize=True)


# ---------------------------------------------------------------- cards
def build_cards():
    for w in (332, 166):
        outdir = p(CARDS, 'webp', str(w))
        os.makedirs(outdir, exist_ok=True)
        for f in sorted(os.listdir(CARDS)):
            if not f.endswith('.png'):
                continue
            im = Image.open(p(CARDS, f)).convert('RGBA')
            h = int(round(im.height * w / im.width))
            r = im.resize((w, h), Image.LANCZOS)
            if w >= 300:
                r = r.filter(ImageFilter.UnsharpMask(radius=0.6, percent=35, threshold=1))
            r.save(p(outdir, f[:-4] + '.webp'), 'WEBP', quality=86, method=6)


if __name__ == '__main__':
    import sys
    only = sys.argv[1:]  # e.g. `python3 tools/prep_assets.py table` (table|portraits|logos|cards)
    if not only or 'table' in only: build_table()
    if not only or 'portraits' in only: build_portraits()
    if not only or 'logos' in only: build_logos()
    if not only or 'cards' in only: build_cards()
    print('ok')
