"""Weather data fetch for LapoGradus.

Downloads hourly ERA5 reanalysis (via the free Open-Meteo Historical Weather API)
and caches it as CSV. Used both by the Colab notebook and by the local prototype build.
"""
import hashlib
import time
from pathlib import Path

import pandas as pd

API = "https://archive-api.open-meteo.com/v1/archive"

HOURLY = [
    "temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature",
    "precipitation", "snowfall", "snow_depth", "weather_code", "cloud_cover",
    "wind_speed_10m", "wind_gusts_10m", "shortwave_radiation", "direct_radiation",
    "diffuse_radiation", "surface_pressure",
]
# минимум, который нужен модели температуры асфальта: воздух, солнечная радиация, ветер
CORE = ["temperature_2m", "shortwave_radiation", "wind_speed_10m"]

CITIES = {
    # name: (lat, lon)
    "Москва": (55.7522, 37.6156),
    "Санкт-Петербург": (59.9311, 30.3609),
    "Казань": (55.7961, 49.1064),
    "Екатеринбург": (56.8389, 60.6057),
    "Новосибирск": (55.0084, 82.9357),
    "Ростов-на-Дону": (47.2232, 39.7189),
    "Краснодар": (45.0355, 38.9753),
    "Сочи": (43.5806, 39.7147),
}


def cache_path(city, start, end, variables, cache_dir):
    # в имени кэша закодирован набор переменных, чтобы разные наборы не смешивались
    slug = city.lower().replace(" ", "_")
    tag = "" if variables == HOURLY else "_" + hashlib.md5(",".join(variables).encode()).hexdigest()[:6]
    return Path(cache_dir) / f"era5_hourly_{slug}_{start}_{end}{tag}.csv"


def fetch_city(city, start="1996-01-01", end="2025-12-31", chunk_years=5, cache_dir=None,
               variables=None, retries=5, pause=1.0):
    """Return a DataFrame with hourly weather for one city (Europe/Moscow time)."""
    import requests  # imported lazily so the module can be read without the dependency

    variables = list(variables or HOURLY)
    lat, lon = CITIES[city]
    if cache_dir is not None:
        cache = cache_path(city, start, end, variables, cache_dir)
        if cache.exists():
            df = pd.read_csv(cache)
            df["time"] = pd.to_datetime(df["time"])
            return df
    frames = []
    y0, y1 = int(start[:4]), int(end[:4])
    for ys in range(y0, y1 + 1, chunk_years):
        ye = min(ys + chunk_years - 1, y1)
        params = {
            "latitude": lat, "longitude": lon,
            "start_date": f"{ys}-01-01", "end_date": f"{ye}-12-31",
            "hourly": ",".join(variables), "timezone": "Europe/Moscow",
        }
        payload = None
        for attempt in range(retries):
            try:
                r = requests.get(API, params=params, timeout=120)
            except requests.RequestException:
                r = None
            if r is not None and r.status_code == 429:
                # бесплатный API ограничен числом запросов в час — ждём столько, сколько просит сервер
                wait = int(r.headers.get("Retry-After") or 60 * (attempt + 1))
                print(f"  лимит запросов Open-Meteo, ждём {wait} с и повторяем…", flush=True)
                time.sleep(wait)
                continue
            if r is not None and r.ok:
                payload = r.json()
                break
            time.sleep(pause * (attempt + 1) * 5)   # другие сбои сети: короткая пауза и повтор
        if payload is None:
            raise RuntimeError(f"Open-Meteo: не удалось загрузить {city} за {ys}–{ye}")
        frames.append(pd.DataFrame(payload["hourly"]))
        time.sleep(pause)
    df = pd.concat(frames, ignore_index=True)
    df["time"] = pd.to_datetime(df["time"])
    df = df.drop_duplicates("time").sort_values("time").reset_index(drop=True)
    if cache_dir is not None:
        Path(cache_dir).mkdir(parents=True, exist_ok=True)
        df.to_csv(cache_path(city, start, end, variables, cache_dir), index=False)
    return df


if __name__ == "__main__":
    import sys
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/raw")
    for city in (sys.argv[2:] or list(CITIES)):
        df = fetch_city(city, cache_dir=out)
        print(city, len(df), df["time"].min(), df["time"].max(),
              "Tmax", df["temperature_2m"].max(), "NaN", int(df["temperature_2m"].isna().sum()))
