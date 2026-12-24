"""Анализ визуальных референсов кодом (задание «Айдентика», шаг 2).

Для каждого референса: доминирующая палитра (k-means в пространстве RGB), доля тёплых оттенков,
средняя светлота и насыщенность, плотность краёв (насколько изображение «детальное»).
Результат: references/analysis.json и лист img/refs_analysis.png.

Usage:  python analyze_references.py <project_root>
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from matplotlib.colors import rgb_to_hsv
from matplotlib import font_manager
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans

root = Path(sys.argv[1])
REF, IMG, BRAND = root / "references", root / "img", root / "brand"
REFS = [
    ("R1", "R1_cat_thermogram.jpg", "Тепловизионный снимок кота\n(тепловая палитра, шкала справа)"),
    ("R2", "R2_nws_heat_safety.jpg", "Инфографика NOAA/NWS о жаре\n(градиент, скруглённые карточки)"),
    ("R3", "R3_material_pets.png", "Значок «pets», Material Icons\n(минимальная форма лапы)"),
]
for name in ("Onest.ttf", "Unbounded.ttf"):
    font_manager.fontManager.addfont(str(BRAND / "fonts" / name))
plt.rcParams.update({"font.family": "Onest", "axes.edgecolor": "#5b6373", "text.color": "#141A26", "xtick.color": "#5b6373", "ytick.color": "#5b6373"})


def hexc(c):
    return "#%02X%02X%02X" % tuple(int(round(v)) for v in c)


def analyze(path, k=6):
    im = Image.open(path).convert("RGB")
    small = np.asarray(im.resize((160, 160)), dtype=float) / 255.0
    flat = small.reshape(-1, 3)
    km = KMeans(n_clusters=k, n_init=4, random_state=0).fit(flat)
    counts = np.bincount(km.labels_, minlength=k)
    order = np.argsort(-counts)
    hsv = rgb_to_hsv(flat)                                                 # h, s, v в диапазоне 0..1
    warm = float(((hsv[:, 0] < 0.17) | (hsv[:, 0] > 0.88))[hsv[:, 1] > 0.25].sum() / max(1, (hsv[:, 1] > 0.25).sum()))
    gray = np.asarray(im.convert("L").filter(ImageFilter.FIND_EDGES), dtype=float) / 255.0
    return {
        "size": list(im.size),
        "palette": [{"hex": hexc(km.cluster_centers_[i] * 255), "share": round(float(counts[i]) / len(flat), 3)} for i in order],
        "mean_lightness": round(float(hsv[:, 2].mean()), 3),
        "mean_saturation": round(float(hsv[:, 1].mean()), 3),
        "warm_hue_share": round(warm, 3),
        "edge_density": round(float((gray > 0.15).mean()), 3),
    }


result = {rid: {"file": fname, **analyze(REF / fname)} for rid, fname, _ in REFS}
(REF / "analysis.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(result, ensure_ascii=False, indent=1))

# ---------- лист анализа ----------
C = {"asphalt": "#141A26", "cream": "#FFF6EA", "cool": "#2F80ED", "comfort": "#27C281", "caution": "#FFB020", "danger": "#FF4D4D"}
fig, axes = plt.subplots(3, 1, figsize=(12, 9.2), gridspec_kw={"height_ratios": [1, 1, 1]})
for ax, (rid, fname, title) in zip(axes, REFS):
    r = result[rid]
    im = Image.open(REF / fname).convert("RGB")
    ax.imshow(np.asarray(im), extent=[0, 3.2, 0, 2.4], aspect="auto", zorder=2)
    ax.set_xlim(0, 12); ax.set_ylim(0, 2.4); ax.axis("off")
    ax.text(3.45, 2.22, f"{rid}. {title}", va="top", ha="left", fontsize=10.5, color=C["asphalt"], weight="bold")
    x = 3.45
    for sw in r["palette"]:
        w = 1.45 * sw["share"] + 0.5          # минимальная ширина — чтобы подписи не слипались
        ax.add_patch(plt.Rectangle((x, 1.02), w, 0.42, color=sw["hex"], ec="#ccc", lw=0.6, zorder=3))
        ax.text(x + w / 2, 0.88, sw["hex"], ha="center", va="top", fontsize=7.6, color=C["asphalt"])
        ax.text(x + w / 2, 0.70, f"{sw['share']*100:.0f}%", ha="center", va="top", fontsize=7.6, color="#5b6373")
        x += w + 0.06
    ax.text(3.45, 0.40, f"светлота {r['mean_lightness']:.2f} · насыщенность {r['mean_saturation']:.2f} · доля тёплых оттенков {r['warm_hue_share']*100:.0f}% · плотность краёв {r['edge_density']*100:.0f}%",
            fontsize=9, color="#5b6373", va="top")
fig.suptitle("Анализ референсов кодом (k-means, HSV, детектор краёв): что забираем в айдентику «ЛапоГрадус»",
             x=0.01, ha="left", fontsize=13, weight="bold", color=C["asphalt"])
fig.patch.set_facecolor(C["cream"])
fig.tight_layout(rect=(0, 0, 1, 0.97))
fig.savefig(IMG / "refs_analysis.png", dpi=130, facecolor=C["cream"])
print("saved", IMG / "refs_analysis.png")
