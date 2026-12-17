#!/usr/bin/env python3
"""
Briscola Ternana - asset preparation.

Run from the repo root:  python3 tools/prep_assets.py

Inputs  (kept in the repo, not loaded at runtime):
  assets/art/tavolo_raw.jpg, assets/art/avv_*_raw.jpg,
  assets/art/1000000488.png (white logo), 1000000489.png (black logo),
  assets/art/1000323114.png (ATG icon), assets/cards/*.png
Outputs (runtime):
  assets/art/tavolo.webp|.jpg      1080x1920 table with ATG icon branded on the cork coaster
  assets/art/tavolo_blur.jpg       small blurred/darkened backdrop for wide screens
  assets/art/avv_<level>.webp|.jpg 512x512 circular avatars
  assets/art/logo_white.webp|.png, logo_black.webp, icon_atg.webp
  assets/cards/webp/<w>/<id>.webp  card faces at 332w and 166w
  icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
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
def build_table():
    src = Image.open(p(ART, 'tavolo_raw.jpg')).convert('RGB')
    W, H = 1080, 1920
    big = src.resize((W, H), Image.LANCZOS)
    big = big.filter(ImageFilter.UnsharpMask(radius=1.6, percent=55, threshold=2))
    base = np.asarray(big).astype(np.float32) / 255.0

    # Cork coaster (measured on the raw photo: centre ~(178,1322), r ~133) -> scale 1.25
    s = W / src.width
    cx, cy, rad = 177 * s, 1327 * s, 133 * s
    d = int(round(rad * 2 * 0.55))
    m, _ = icon_mask(d)
    # stamp-like edge: tiny blur so it sits "in" the cork, not on top of it
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.55))
    m = np.asarray(mi).astype(np.float32) / 255.0
    x0, y0 = int(round(cx - d / 2)), int(round(cy - d / 2))
    region = base[y0:y0 + d, x0:x0 + d]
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
    base[y0:y0 + d, x0:x0 + d] = region

    out = Image.fromarray(np.clip(base * 255, 0, 255).astype(np.uint8))
    out.save(p(ART, 'tavolo.webp'), 'WEBP', quality=82, method=6)
    out.save(p(ART, 'tavolo.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
    # coaster crop for quick visual check
    out.crop((int(cx - rad * 1.3), int(cy - rad * 1.3), int(cx + rad * 1.3), int(cy + rad * 1.3))).save('/tmp/coaster_check.png')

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
    build_table()
    build_portraits()
    build_logos()
    build_cards()
    print('ok')
