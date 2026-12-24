"""Warm the notebook cache without network: cut 2016–2025 CORE slices for every city
from the full 30-year files. The notebook then reads them from cache.

Usage:  python warm_cache.py <project_root>
"""
import sys
from pathlib import Path

import pandas as pd

root = Path(sys.argv[1])
sys.path.insert(0, str(root / "notebook"))
from weather_fetch import CITIES, CORE, HOURLY, cache_path  # noqa: E402

raw = root / "data" / "raw"
START, END = "2016-01-01", "2025-12-31"
for city in CITIES:
    full = cache_path(city, "1996-01-01", "2025-12-31", HOURLY, raw)
    out = cache_path(city, START, END, CORE, raw)
    if out.exists():
        print("already:", out.name)
        continue
    if not full.exists():
        print("no full file yet:", full.name)
        continue
    df = pd.read_csv(full, usecols=["time"] + CORE)
    df["time"] = pd.to_datetime(df["time"])
    df = df[df["time"].between(START, END + " 23:00")].reset_index(drop=True)
    df.to_csv(out, index=False)
    print(out.name, len(df))
