"""Фоны слайдов и мелкие ассеты презентации (кодом, в айдентике): асфальт + зерно + тёплое свечение, термошкала, скриншот со скруглением.
Usage: python make_assets.py <project_root>  -> presentation/assets/
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

A = Path(sys.argv[1]) / "presentation" / "assets"
A.mkdir(parents=True, exist_ok=True)
W, H = 1920, 1080
rng = np.random.default_rng(3)
# зерно «асфальта»: низкочастотный шум + мелкое зерно (аналог SVG-фильтра feTurbulence в веб-материалах)
coarse = np.asarray(Image.fromarray((rng.random((H // 3 + 2, W // 3 + 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
grain = (rng.random((H, W)).astype(np.float32) * 0.55 + coarse * 0.45 - 0.5) * 9
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
base = np.array([20, 26, 38], np.float32)


def bg(name, cx, cy):
    """Свет: 22 % янтарного в центре, 7 % на 45 % радиуса, 0 на 72 % — как radial-gradient на сайте."""
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / 1500
    a = np.where(d < 0.72, 0.22 * (1 - d / 0.72) ** 2, 0)
    img = base * (1 - a[..., None]) + np.array([255, 176, 32], np.float32) * a[..., None] + grain[..., None]
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(A / f"{name}.jpg", quality=92, optimize=True)


for name, (cx, cy) in {"bg_tr": (1690, 130), "bg_tl": (160, 110), "bg_br": (1690, 950), "bg_top": (960, -230)}.items():
    bg(name, cx, cy)

# термошкала со скруглёнными концами
w, h, rad = 1280, 32, 16
stops = [(0.0, (47, 128, 237)), (0.34, (39, 194, 129)), (0.67, (255, 176, 32)), (1.0, (255, 77, 77))]
x = np.linspace(0, 1, w)
col = np.zeros((w, 3), np.float32)
for (p0, c0), (p1, c1) in zip(stops[:-1], stops[1:]):
    m = (x >= p0) & (x <= p1)
    col[m] = np.array(c0) + (np.array(c1) - np.array(c0)) * ((x[m] - p0) / (p1 - p0))[:, None]
bar = Image.fromarray(np.repeat(col[None, :, :], h, axis=0).astype(np.uint8))
mask = Image.new("L", (w, h), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), rad, fill=255)
bar.putalpha(mask)
bar.save(A / "thermal_bar.png")

# верх главной страницы прототипа (скриншот 2x) со скруглёнными углами
src = Image.open(Path(sys.argv[1]) / "dossier" / "screenshots" / "proto_hero_summer.png").convert("RGB")
cw, ch = 1640, 1150
shot = src.crop((0, 0, cw, ch))
mask = Image.new("L", (cw, ch), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, cw - 1, ch - 1), 56, fill=255)
shot.putalpha(mask)
shot.save(A / "shot_rounded.png", optimize=True)
print(sorted((p.name, p.stat().st_size // 1024) for p in A.iterdir()))
