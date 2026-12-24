"""Build static data files for the web prototype (data/app/*.json).

Usage:  python build_app_data.py <project_root>

Sources
- data/processed/*.csv|json          — export of the Colab notebook (climate, cities)
- data/raw/*.csv                     — ERA5 cache (for the offline demo samples)
- data/app/grounds_moscow_raw.json   — dog grounds from OpenStreetMap (Overpass)

The formula for asphalt temperature below is the same as in the notebook and in scripts/model.js;
the coefficient k is checked against the notebook export so the three copies cannot drift apart.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

root = Path(sys.argv[1])
APP, PROC, RAW = root / "data" / "app", root / "data" / "processed", root / "data" / "raw"
sys.path.insert(0, str(root / "notebook"))
from weather_fetch import HOURLY, cache_path  # noqa: E402

TAU_H, BETA = 2.0, 0.15
FORECAST_VARS = ["temperature_2m", "shortwave_radiation", "wind_speed_10m", "relative_humidity_2m",
                 "precipitation", "snowfall", "weather_code"]


def calibrate_k(peak_radiation=950, delta_t=27.0):
    h = np.arange(0, 48)
    swr = pd.Series(np.where((h >= 5) & (h < 19), peak_radiation * np.sin(np.pi * (h - 5) / 14), 0.0))
    s_eff = swr.ewm(alpha=1 - np.exp(-1 / TAU_H), adjust=False).mean().max()
    return delta_t / s_eff


def asphalt_temperature(air, swr, wind10_kmh, k):
    s_eff = swr.ewm(alpha=1 - np.exp(-1 / TAU_H), adjust=False).mean()
    v_street = 0.6 * wind10_kmh / 3.6
    return air + k * s_eff / (1 + BETA * np.clip(v_street - 0.5, 0, None))


K = calibrate_k()
summary_path = PROC / "lapogradus_summary.json"
if summary_path.exists():   # контроль согласованности: k в ноутбуке и здесь должен совпадать
    k_nb = json.loads(summary_path.read_text(encoding="utf-8"))["k"]
    assert abs(k_nb - K) < 1e-4, f"k mismatch: notebook {k_nb} vs {K:.5f}"
    print(f"k = {K:.5f} (совпадает с ноутбуком)")

# ---------- 1. климатическая норма и города (экспорт ноутбука) ----------
month_names = {4: "апрель", 5: "май", 6: "июнь", 7: "июль", 8: "август", 9: "сентябрь"}
clim_path = PROC / "climatology_moscow.csv"
if clim_path.exists() and summary_path.exists():
    clim = pd.read_csv(clim_path, index_col=0)
    hours = [int(h) for h in clim.columns]
    payload = {"city": "Москва", "period": "1996–2025", "threshold": 44, "k": round(K, 5), "hours": hours,
               "months": [{"name": month_names[int(m)], "share": [round(float(v), 1) for v in clim.loc[m]]} for m in clim.index]}
    (APP / "climate_moscow.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print("climate_moscow.json:", len(payload["months"]), "months ×", len(hours), "hours")
else:
    print("skip climate: run the notebook first (no", clim_path.name, ")")

city_path = PROC / "city_summary.csv"
if city_path.exists():
    c = pd.read_csv(city_path)
    payload = [{"city": r["город"], "hours44": float(r["часов ≥44 за лето (в среднем)"]), "days44": float(r["дней ≥44 за лето, %"]),
                "days49": float(r["дней ≥49 за лето, %"]), "maxAsphalt": float(r["макс. асфальт, °C"])} for _, r in c.iterrows()]
    (APP / "city_summary.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print("city_summary.json:", len(payload), "cities")
else:
    print("skip cities: run the notebook first")

# ---------- 2. демо-сэмплы: 72 часа из реанализа, форма как у прогнозного API ----------
msk_path = cache_path("Москва", "1996-01-01", "2025-12-31", HOURLY, RAW)
msk = pd.read_csv(msk_path)
msk["time"] = pd.to_datetime(msk["time"])
msk["t_asphalt"] = asphalt_temperature(msk.temperature_2m, msk.shortwave_radiation, msk.wind_speed_10m, K)


def sample(day, now_hour, note, fname):
    w = msk[msk.time.between(f"{day - pd.Timedelta(days=1):%Y-%m-%d}", f"{day + pd.Timedelta(days=1):%Y-%m-%d} 23:00")]
    hourly = {"time": [t.strftime("%Y-%m-%dT%H:%M") for t in w.time]}
    for v in FORECAST_VARS:
        hourly[v] = [None if pd.isna(x) else round(float(x), 1) for x in w[v]]
    payload = {"place": "Москва", "note": note, "demo_now": f"{day:%Y-%m-%d}T{now_hour:02d}:00", "hourly": hourly}
    (APP / fname).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(fname, len(hourly["time"]), "h; now", payload["demo_now"], "| asphalt max", round(w.t_asphalt.max(), 1))


sum25 = msk[(msk.time.dt.year == 2025) & (msk.time.dt.month.isin([6, 7, 8]))]
hot_day = sum25.loc[sum25.t_asphalt.idxmax(), "time"].normalize()
sample(hot_day, 11, "Жаркий летний день в Москве по данным реанализа ERA5 (Open-Meteo).", "sample_summer.json")

win = msk[(msk.time >= "2024-11-01") & (msk.time < "2025-03-31")].copy()
wet = (win.temperature_2m.between(-6, 2) & (win.precipitation >= 0.1))
snow_day = win.loc[wet, "time"].dt.normalize().value_counts().idxmax()
sample(snow_day, 9, "Зимний день со снегом около нуля в Москве по данным реанализа ERA5 (Open-Meteo).", "sample_winter.json")

# ---------- 3. площадки для выгула (OpenStreetMap) ----------
raw_grounds = APP / "grounds_moscow_raw.json"
if raw_grounds.exists():
    items = json.loads(raw_grounds.read_text(encoding="utf-8"))
    clean = []
    for g in items:
        clean.append({"lat": round(float(g["lat"]), 5), "lon": round(float(g["lon"]), 5),
                      "name": (g.get("name") or "").strip(), "surface": g.get("surface") or "", "fenced": bool(g.get("fenced"))})
    clean.sort(key=lambda g: (not g["name"], g["name"]))
    (APP / "grounds_moscow.json").write_text(json.dumps(clean, ensure_ascii=False), encoding="utf-8")
    print("grounds_moscow.json:", len(clean), "grounds,", sum(1 for g in clean if g["name"]), "named")
else:
    print("skip grounds: no raw file")
