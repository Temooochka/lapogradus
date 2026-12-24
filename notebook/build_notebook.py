"""Build and execute the LapoGradus Colab notebook.

Usage:  python build_notebook.py            (from anywhere; project root is resolved from this file)
Writes notebook/Lapogradus_data_analysis.ipynb with saved outputs, charts to img/, tables to data/processed/.
"""
import sys
from pathlib import Path

import nbformat
from nbclient import NotebookClient

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "notebook" / "Lapogradus_data_analysis.ipynb"


def md(text):
    return nbformat.v4.new_markdown_cell(text.strip("\n"))


def code(text):
    return nbformat.v4.new_code_cell(text.strip("\n"))


FETCH_SRC = (ROOT / "notebook" / "weather_fetch.py").read_text(encoding="utf-8")
FETCH_SRC = FETCH_SRC.split('if __name__ == "__main__":')[0].rstrip() + "\n"

cells = [
    md(r"""
# ЛапоГрадус — анализ данных: когда асфальт опасен для лап?

**Автор:** Бределев Артём Денисович, БА-27-2 · экзамен по курсу «Цифровой интеллект» · 2026

Этот ноутбук — аналитическое ядро продукта **ЛапоГрадус** («погода под лапами»). Мы берём 30 лет почасовых метеоданных
(реанализ ERA5 через бесплатный API Open-Meteo), оцениваем температуру асфальта собственной моделью и проверяем гипотезу,
на которой строится продукт.

### Гипотеза
> В Москве опасный для лап нагрев асфальта (≥ 44 °C) случается не каждый летний день, а в жаркие дни — и почти всегда
> укладывается в окно **12:00–17:00**. Значит, в любой летний день есть безопасные окна для прогулки (утро и вечер),
> и продукт может их показывать.

Проверяем три утверждения:
- **H1 (частота).** Хотя бы один опасный час бывает на 5–30 % дней лета — это не «каждый день», но и не редкость.
- **H2 (время).** Не менее 90 % опасных часов приходится на 12:00–17:00; до 10:00 и после 20:00 их нет.
- **H3 (тренд).** Число опасных часов за лето за 30 лет растёт.

### План
1. Загрузка и обработка данных · 2. Модель температуры асфальта · 3. Анализ 1: климатология опасных часов ·
4. Анализ 2: проверка гипотезы (частота, время, тренд) · 5. Анализ 3: сравнение городов · 6. Анализ 4: зима и реагенты ·
7. Экспорт результатов для прототипа · 8. Выводы

> Как запустить в Colab: «Среда выполнения → Выполнить все». Нужен интернет: данные скачиваются напрямую из API, ключ не требуется.
"""),
    code(r"""
# 1. Настройки и библиотеки
import json, time, urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib as mpl
from matplotlib.colors import LinearSegmentedColormap
from scipy import stats

ROOT = Path.cwd()                      # в Colab это /content, локально — корень проекта
DATA_RAW, DATA_PROC, IMG = ROOT/"data"/"raw", ROOT/"data"/"processed", ROOT/"img"
for p in (DATA_RAW, DATA_PROC, IMG): p.mkdir(parents=True, exist_ok=True)

# --- фирменные цвета ЛапоГрадуса (brand/tokens.json) ---
C = {"asphalt": "#141A26", "concrete": "#2A3140", "cream": "#FFF6EA", "sand": "#F2E6D4",
     "cool": "#2F80ED", "comfort": "#27C281", "caution": "#FFB020", "danger": "#FF4D4D"}
THERMAL = LinearSegmentedColormap.from_list("thermal", [C["cool"], C["comfort"], C["caution"], C["danger"]])

# --- шрифты бренда: локально из brand/fonts, в Colab пробуем скачать из репозитория, иначе стандартный DejaVu Sans ---
def setup_fonts():
    import logging
    from matplotlib import font_manager
    logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)   # вариативный шрифт регистрируется только как regular
    for name in ("Onest.ttf", "Unbounded.ttf"):
        for candidate in (ROOT/"brand"/"fonts"/name, Path("/content")/name):
            if candidate.exists():
                font_manager.fontManager.addfont(str(candidate)); break
    fam = "Onest" if any("Onest" in f.name for f in font_manager.fontManager.ttflist) else "DejaVu Sans"
    mpl.rcParams.update({"font.family": fam, "axes.edgecolor": "#5b6373", "axes.labelcolor": C["asphalt"],
                         "text.color": C["asphalt"], "xtick.color": "#5b6373", "ytick.color": "#5b6373",
                         "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                         "savefig.bbox": "tight", "axes.titleweight": "bold"})
    return fam
FONT = setup_fonts(); print("Шрифт графиков:", FONT)
"""),
    md(r"""
## 2. Загрузка данных

**Источник:** Historical Weather API (Open-Meteo) — почасовой реанализ **ERA5** (ECMWF): сетка 0,25° (~25 км), с 1940 г.,
обновление раз в сутки с задержкой 5 дней; бесплатен для некоммерческого использования, ключ не нужен.
(https://open-meteo.com/en/docs/historical-weather-api). Для Москвы берём 1996–2025 гг. (30 полных лет, 262 992 строки).

**Что скачиваем (по часам, местное время Europe/Moscow):** температура и влажность воздуха, осадки и снег, облачность,
ветер на высоте 10 м, солнечная (коротковолновая) радиация. Данные кэшируются в CSV, поэтому повторный запуск мгновенный.
"""),
    code(FETCH_SRC + r"""
START_ALL, END = "1996-01-01", "2025-12-31"
t0 = time.time()
msk = fetch_city("Москва", START_ALL, END, cache_dir=DATA_RAW)
print(f"Москва: {len(msk):,} строк, {msk.time.min():%d.%m.%Y} — {msk.time.max():%d.%m.%Y}, загружено за {time.time()-t0:.1f} с")
msk.head(3)
"""),
    md(r"""
## 3. Обработка данных и модель температуры асфальта

Пропусков в ряду нет, поэтому очистка сводится к признакам времени. Дальше — главное: **модель «ЛапоГрадус»**.

Физика простая: тёмный асфальт поглощает солнце и нагревается сильнее воздуха, а ветер и тепловая инерция покрытия
сглаживают этот нагрев. Поэтому оценка температуры покрытия:

$$T_{\text{асф}}(t) = T_{\text{возд}}(t) + \frac{k \cdot S_{\text{эфф}}(t)}{1 + \beta \cdot \max(v_{\text{улица}} - 0{,}5;\,0)}$$

- $S_{\text{эфф}}$ — солнечная радиация, сглаженная экспоненциально с постоянной времени 2 ч (асфальт накапливает тепло и отдаёт его с задержкой);
- $v_{\text{улица}} = 0{,}6 \cdot v_{10}$ — ветер у земли примерно 60 % ветра на высоте 10 м (м/с);
- $k$ — калибруется по данным ветеринарной школы WSU: *в безветрие и на прямом солнце асфальт 52 °C при воздухе 25 °C* (ΔT = 27 °C);
- $\beta = 0{,}15$ на м/с — ослабление нагрева ветром.

**Это оценка, а не измерение.** Популярная таблица «воздух → асфальт» относится к человеческой коже в Аризоне; для собак в
российских городах прямых измерений нет. Поэтому мы честно показываем допущения и проверяем модель на чувствительность.
"""),
    code(r"""
TAU_H, BETA = 2.0, 0.15          # постоянная времени нагрева (ч) и коэффициент ветра (на м/с)

def calibrate_k(peak_radiation=950, delta_t=27.0):
    # подбираем k так, чтобы ясный безветренный день (пик радиации 950 Вт/м², 14 ч светового дня) дал ΔT = 27 °C
    h = np.arange(0, 48); swr = np.where((h >= 5) & (h < 19), peak_radiation*np.sin(np.pi*(h-5)/14), 0.0)
    s_eff = smooth_radiation(pd.Series(swr), TAU_H).max()
    return delta_t / s_eff

def smooth_radiation(swr, tau_h=TAU_H):
    # экспоненциальное сглаживание радиации: асфальт греется с задержкой
    return swr.ewm(alpha=1-np.exp(-1/tau_h), adjust=False).mean()

K = calibrate_k()

def asphalt_temperature(air, swr, wind10_kmh, k=K):
    # оценка температуры асфальта, °C
    s_eff = smooth_radiation(swr)
    v_street = 0.6 * wind10_kmh / 3.6
    return air + k * s_eff / (1 + BETA*np.clip(v_street - 0.5, 0, None))

def level(t, shift=0.0):
    # уровень лапошкалы: 1 Прохладно (<35) · 2 Тепло (35–44) · 3 Осторожно (44–49) · 4 Опасно (>=49)
    t = t - shift
    return pd.Series(np.select([t < 35, t < 44, t < 49], [1, 2, 3], default=4), index=pd.Series(t).index)

def prepare(df):
    df = df.copy()
    df["t_asphalt"] = asphalt_temperature(df.temperature_2m, df.shortwave_radiation, df.wind_speed_10m)
    df["level"] = level(df.t_asphalt)
    df["month"], df["hour"], df["year"] = df.time.dt.month, df.time.dt.hour, df.time.dt.year
    df["date"] = df.time.dt.normalize()
    return df

msk = prepare(msk)
print(f"k = {K:.5f} °C на Вт/м²")
# проверка на реальном ясном дне: 15 июля 2025 (логгер показывал пик радиации 687 Вт/м²)
day = msk[(msk.date == "2025-07-15") & (msk.hour.between(8, 20))][["time", "temperature_2m", "shortwave_radiation", "wind_speed_10m", "t_asphalt", "level"]]
day.assign(time=day.time.dt.hour.rename("час")).round({"t_asphalt": 1}).head(13)
"""),
    md(r"""
## 4. Анализ 1. Климатология: в каком месяце и в котором часу асфальт опасен

Считаем для каждого месяца и часа **долю случаев**, когда оценка температуры асфальта ≥ 44 °C («Осторожно») за 30 лет.
Карта сразу показывает, где «живёт» риск и откуда берутся безопасные окна.
"""),
    code(r"""
warm = msk[msk.month.between(4, 9)]
hours = list(range(4, 24))
share = warm.groupby(["month", "hour"]).t_asphalt.apply(lambda s: (s >= 44).mean()).unstack().reindex(columns=hours) * 100

fig, ax = plt.subplots(figsize=(12, 4.6))
im = ax.imshow(share.values, aspect="auto", cmap=THERMAL, vmin=0, vmax=25)
ax.set_yticks(range(share.index.size), ["апр", "май", "июн", "июл", "авг", "сен"])
ax.set_xticks(range(len(hours)), [f"{h:02d}" for h in hours]); ax.set_xlabel("час дня")
ax.set_title("Доля часов с асфальтом ≥ 44 °C, Москва, 1996–2025 (%)", loc="left", fontsize=13)
for i in range(share.shape[0]):
    for j in range(share.shape[1]):
        v = share.values[i, j]
        if v >= 0.5: ax.text(j, i, f"{v:.0f}", ha="center", va="center", color="white" if v > 12 else C["asphalt"], fontsize=8)
cb = fig.colorbar(im, ax=ax, pad=0.01, fraction=0.03); cb.set_label("% часов")
plt.show(); fig.savefig(IMG/"fig1_heatmap_month_hour.png")

safe = (share >= 1).any(axis=0)            # часы, где риск встречается хотя бы в 1 % случаев
risky_hours = [h for h, r in zip(hours, safe) if r]
print("Часы с риском (хотя бы 1 % случаев хотя бы в одном месяце):", risky_hours[0], "—", risky_hours[-1])
share.round(1)
"""),
    md(r"""
## 5. Анализ 2. Проверка гипотезы: частота (H1), время (H2), тренд (H3)
"""),
    code(r"""
summer = msk[msk.month.between(6, 8)].copy()
daily = summer.groupby("date").agg(t_max=("t_asphalt", "max"), air_max=("temperature_2m", "max")).reset_index()
daily["month"] = daily.date.dt.month

# H1 — частота: доля летних дней с опасным часом
h1 = daily.groupby("month").apply(lambda g: pd.Series({
    "дней": len(g),
    "доля дней ≥44 °C, %": round((g.t_max >= 44).mean()*100, 1),
    "доля дней ≥49 °C, %": round((g.t_max >= 49).mean()*100, 1)}), include_groups=False)
h1.index = ["июнь", "июль", "август"]
h1.loc["лето"] = h1.sum(numeric_only=True)
h1.loc["лето", ["доля дней ≥44 °C, %", "доля дней ≥49 °C, %"]] = [round((daily.t_max >= 44).mean()*100, 1), round((daily.t_max >= 49).mean()*100, 1)]
h1["дней"] = h1["дней"].astype(int)

# H2 — время: как опасные часы распределены по суткам
danger_hours = summer[summer.t_asphalt >= 44]
dist = danger_hours.groupby("hour").size() / len(danger_hours) * 100
in_window = dist.reindex(range(12, 18)).sum()
outside = {"до 10:00": dist.reindex(range(0, 10)).sum(), "10:00–11:59": dist.reindex([10, 11]).sum(),
           "18:00–19:59": dist.reindex([18, 19]).sum(), "после 20:00": dist.reindex(range(20, 24)).sum()}
print(f"H1. Доля летних дней с ≥44 °C: {(daily.t_max>=44).mean()*100:.1f} % (июль — максимум)")
print(f"H2. Опасных часов ≥44 °C всего: {len(danger_hours):,}; доля внутри окна 12:00–17:00: {in_window:.1f} %")
print("    Вне окна, %:", {k: round(float(v), 1) for k, v in outside.items()})

fig, axes = plt.subplots(1, 2, figsize=(13, 4.3), gridspec_kw={"width_ratios": [1, 1.25]})
ax = axes[0]
x = np.arange(3); w = 0.38
ax.bar(x-w/2, h1.loc[["июнь","июль","август"], "доля дней ≥44 °C, %"], w, color=C["caution"], label="≥ 44 °C (осторожно)")
ax.bar(x+w/2, h1.loc[["июнь","июль","август"], "доля дней ≥49 °C, %"], w, color=C["danger"], label="≥ 49 °C (опасно)")
for xi, (a, b) in enumerate(zip(h1.loc[["июнь","июль","август"], "доля дней ≥44 °C, %"], h1.loc[["июнь","июль","август"], "доля дней ≥49 °C, %"])):
    ax.text(xi-w/2, a+0.4, f"{a:.0f}%", ha="center", fontsize=9); ax.text(xi+w/2, b+0.4, f"{b:.0f}%", ha="center", fontsize=9)
ax.set_xticks(x, ["июнь", "июль", "август"]); ax.set_ylabel("% дней"); ax.set_ylim(0, 28)
ax.set_title("H1. Доля дней с опасным нагревом", loc="left", fontsize=12); ax.legend(frameon=False, fontsize=9)
ax = axes[1]
ax.bar(dist.index, dist.values, color=[C["danger"] if 12 <= h < 18 else C["caution"] for h in dist.index])
ax.set_xticks(range(0, 24, 2)); ax.set_xlim(-0.7, 23.7); ax.set_xlabel("час дня"); ax.set_ylabel("% опасных часов")
ax.set_title("H2. Опасные часы по времени суток", loc="left", fontsize=12)
ax.annotate(f"{in_window:.0f} % — внутри окна 12:00–17:00", xy=(14, dist.get(14, 0)), xytext=(3, dist.max()*0.92),
            arrowprops=dict(arrowstyle="->", color=C["asphalt"]), fontsize=9)
plt.tight_layout(); plt.show(); fig.savefig(IMG/"fig2_hypothesis.png")
h1
"""),
    code(r"""
# H3 — тренд: число опасных часов за каждое лето 1996–2025
yearly = summer.groupby("year").agg(
    часов_44=("t_asphalt", lambda s: int((s >= 44).sum())),
    часов_49=("t_asphalt", lambda s: int((s >= 49).sum())),
    макс_асфальт=("t_asphalt", "max"), макс_воздух=("temperature_2m", "max")).reset_index()

lr = stats.linregress(yearly.year, yearly.часов_44)
rho, p_rho = stats.spearmanr(yearly.year, yearly.часов_44)
first, last = yearly[yearly.year <= 2010].часов_44.mean(), yearly[yearly.year >= 2011].часов_44.mean()
print(f"Наклон тренда: {lr.slope:+.2f} ч/год, r Пирсона = {lr.rvalue:.2f} (p = {lr.pvalue:.3f}); Спирмен ρ = {rho:.2f} (p = {p_rho:.3f})")
print(f"Среднее число часов ≥44 °C за лето: 1996–2010 — {first:.0f}, 2011–2025 — {last:.0f}")

fig, ax = plt.subplots(figsize=(12, 4.3))
colors = [C["danger"] if v >= 120 else C["caution"] if v >= 60 else C["comfort"] for v in yearly.часов_44]
ax.bar(yearly.year, yearly.часов_44, color=colors)
ax.plot(yearly.year, lr.intercept + lr.slope*yearly.year, color=C["asphalt"], lw=1.6, ls="--", label=f"тренд {lr.slope:+.1f} ч/год")
for _, r in yearly.nlargest(3, "часов_44").iterrows():
    ax.annotate(f"{int(r.year)}: {int(r.часов_44)} ч", xy=(r.year, r.часов_44), xytext=(0, 4), textcoords="offset points", ha="center", fontsize=9)
ax.set_ylabel("часов с асфальтом ≥ 44 °C"); ax.set_xticks(yearly.year[::2]); ax.set_ylim(0, 300)
ax.set_title("H3. Опасные часы за лето по годам, Москва", loc="left", fontsize=13); ax.legend(frameon=False)
plt.show(); fig.savefig(IMG/"fig3_trend.png")
yearly.tail(8)
"""),
    md(r"""
### Проверка устойчивости: зависят ли выводы от коэффициентов модели?

Модель откалибрована по одному источнику, поэтому важно понять, какие выводы держатся на конкретных числах, а какие — нет.
Меняем коэффициент нагрева $k$ на ±20 %, постоянную времени нагрева от 1 до 3 ч и отключаем учет ветра.
"""),
    code(r"""
def metrics(air, swr, wind, k, tau, beta):
    # доля летних дней с ≥44 °C и доля опасных часов внутри окна 12:00–17:59
    s_eff = swr.ewm(alpha=1-np.exp(-1/tau), adjust=False).mean()
    t = air + k*s_eff/(1+beta*np.clip(0.6*wind/3.6-0.5, 0, None))
    by_day = t.groupby(summer.date).max()
    hot = (t >= 44)
    return round((by_day >= 44).mean()*100, 1), round(float(hot.groupby(summer.hour).sum().reindex(range(12, 18)).sum()/hot.sum()*100), 1)

rows = []
for name, k, tau, beta in [("базовая модель", K, TAU_H, BETA), ("k −20 %", K*0.8, TAU_H, BETA), ("k +20 %", K*1.2, TAU_H, BETA),
                           ("инерция 1 ч", K, 1.0, BETA), ("инерция 3 ч", K, 3.0, BETA), ("ветер не учитывается", K, TAU_H, 0.0)]:
    days, window = metrics(summer.temperature_2m, summer.shortwave_radiation, summer.wind_speed_10m, k, tau, beta)
    rows.append({"вариант": name, "дней ≥44 °C, %": days, "часов в окне 12–17, %": window})
sens = pd.DataFrame(rows)
print(f"Доля дней меняется от {sens['дней ≥44 °C, %'].min()} до {sens['дней ≥44 °C, %'].max()} %; доля часов в окне — от {sens['часов в окне 12–17, %'].min()} до {sens['часов в окне 12–17, %'].max()} %")
sens
"""),
    md(r"""
## 6. Анализ 3. Сравнение городов: где продукт нужнее всего

Для запуска важно понять, в каких городах проблема стоит острее. Берём 8 городов за последние 10 лет (2016–2025)
и считаем те же показатели за лето. Городам достаточно трёх величин (`CORE`: воздух, радиация, ветер) — так загрузка
в разы легче и укладывается в почасовой лимит бесплатного API (ошибка 429 в загрузчике обрабатывается: он ждёт и повторяет).
"""),
    code(r"""
CITY_RANGE = ("2016-01-01", "2025-12-31")
frames = {}
for city in CITIES:
    t0 = time.time()
    frames[city] = prepare(fetch_city(city, *CITY_RANGE, cache_dir=DATA_RAW, variables=CORE))
    time.sleep(0.5)

rows = []
for city, df in frames.items():
    s = df[df.month.isin([6, 7, 8])]
    d = s.groupby("date").t_asphalt.max()
    rows.append({"город": city, "часов ≥44 за лето (в среднем)": round((s.t_asphalt >= 44).sum()/10, 1),
                 "дней ≥44 за лето, %": round((d >= 44).mean()*100, 1), "дней ≥49 за лето, %": round((d >= 49).mean()*100, 1),
                 "макс. асфальт, °C": round(s.t_asphalt.max(), 1)})
cities = pd.DataFrame(rows).sort_values("часов ≥44 за лето (в среднем)", ascending=True).reset_index(drop=True)
print(f"Загружено городов: {len(frames)}")

fig, ax = plt.subplots(figsize=(10, 4.6))
ax.barh(cities["город"], cities["часов ≥44 за лето (в среднем)"],
        color=[THERMAL(v/cities["часов ≥44 за лето (в среднем)"].max()) for v in cities["часов ≥44 за лето (в среднем)"]])
for i, (v, d) in enumerate(zip(cities["часов ≥44 за лето (в среднем)"], cities["дней ≥49 за лето, %"])):
    ax.text(v+1, i, f"{v:.0f} ч · опасно {d:.1f}".replace(".", ",") + " % дней", va="center", fontsize=9)
ax.set_xlabel("часов с асфальтом ≥ 44 °C за лето (в среднем за 2016–2025)"); ax.set_xlim(0, cities["часов ≥44 за лето (в среднем)"].max()*1.32)
ax.set_title("Где асфальт опаснее: 8 городов России", loc="left", fontsize=13)
plt.show(); fig.savefig(IMG/"fig4_cities.png")
cities
"""),
    md(r"""
## 7. Анализ 4. Зима: сколько дней в сезон лапы в зоне риска из-за реагентов

Зимой угроза другая — противогололёдные реагенты. Московские дорожные службы обрабатывают покрытия, когда на дорогах
лёд или снег при температуре около нуля. Точной открытой статистики обработок нет, поэтому вводим **простой прокси-признак
«день реагентов»**: за сутки хотя бы один час с температурой воздуха от −12 до +2 °C и осадками ≥ 0,1 мм.
Это не измерение, а оценка частоты: она нужна, чтобы показать, что зимний режим продукта востребован не меньше летнего.
"""),
    code(r"""
WINTER_MONTHS = [11, 12, 1, 2, 3]
def winter_season(d):
    # сезон обозначаем годом начала: ноябрь 2024 — март 2025 = сезон 2024
    return d.year if d.month >= 7 else d.year - 1

w = msk[msk.month.isin(WINTER_MONTHS)].copy()
w["season"] = w.time.apply(winter_season)
wet = (w.temperature_2m.between(-12, 2) & (w.precipitation >= 0.1))
# день считается «днём реагентов», если в нём есть хотя бы один подходящий час
day_flag = wet.groupby(w.date).any()
season_of_day = pd.Series([winter_season(d) for d in day_flag.index], index=day_flag.index)
reagent_days = day_flag.groupby(season_of_day).sum().astype(int)
reagent_days = reagent_days[(reagent_days.index >= 1996) & (reagent_days.index <= 2024)]

fig, ax = plt.subplots(figsize=(12, 4.0))
ax.bar(reagent_days.index, reagent_days.values, color=C["cool"])
ax.axhline(reagent_days.mean(), color=C["danger"], ls="--", lw=1.5, label=f"среднее {reagent_days.mean():.0f} дней за сезон")
ax.set_ylabel("«дней реагентов» за сезон"); ax.set_xticks(reagent_days.index[::2]); ax.legend(frameon=False)
ax.set_title("Зимний режим: дни, когда обработка дорог вероятна (Москва, прокси-оценка)", loc="left", fontsize=13)
plt.show(); fig.savefig(IMG/"fig5_reagents.png")
print(f"В среднем за зимний сезон (ноябрь–март) — {reagent_days.mean():.0f} дней с вероятной обработкой, то есть примерно каждый третий день сезона.")
"""),
    md(r"""
## 8. Экспорт результатов для прототипа

Прототип использует те же данные: таблицу безопасных окон по месяцам, сводку по городам и по годам. Сохраняем в JSON/CSV —
именно эти файлы открывает веб-приложение (раздел «Климат»).
"""),
    code(r"""
month_names = {4: "апрель", 5: "май", 6: "июнь", 7: "июль", 8: "август", 9: "сентябрь"}
windows = {}
for m in share.index:
    risky = [int(h) for h, v in zip(hours, share.loc[m]) if v >= 1.0]
    windows[m] = {"month": month_names[m], "risk_from": min(risky) if risky else None, "risk_to": max(risky) if risky else None,
                  "peak_share": round(float(share.loc[m].max()), 1)}
summary = {
    "source": "ERA5 (Open-Meteo Historical Weather API), модель ЛапоГрадус v1",
    "city": "Москва", "period": "1996–2025", "k": round(float(K), 5),
    "hypothesis": {
        "H1_share_of_summer_days_ge44": round(float((daily.t_max >= 44).mean()*100), 1),
        "H1_share_of_summer_days_ge49": round(float((daily.t_max >= 49).mean()*100), 1),
        "H2_share_inside_12_17": round(float(in_window), 1),
        "H3_slope_hours_per_year": round(float(lr.slope), 2), "H3_pearson_r": round(float(lr.rvalue), 2), "H3_p_value": round(float(lr.pvalue), 3)},
    "reagent_days_per_season_avg": int(reagent_days.mean()),
    "monthly_windows": windows,
}
(DATA_PROC/"lapogradus_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
share.round(2).to_csv(DATA_PROC/"climatology_moscow.csv")
yearly.to_csv(DATA_PROC/"yearly_moscow.csv", index=False)
cities.to_csv(DATA_PROC/"city_summary.csv", index=False)
sens.to_csv(DATA_PROC/"sensitivity.csv", index=False)
# суточный профиль для слайда и сайта: средняя температура асфальта по часам в июле
profile = msk[msk.month == 7].groupby("hour")[["temperature_2m", "t_asphalt"]].mean().round(1)
profile.to_csv(DATA_PROC/"july_profile_moscow.csv")
print(json.dumps(summary["hypothesis"], ensure_ascii=False, indent=2))
windows
"""),
    md(r"""
## 9. Выводы для продукта

1. **Гипотеза подтвердилась частично — и это полезнее, чем полное подтверждение.** Опасный нагрев бывает не каждый день:
   доля летних дней с асфальтом ≥ 44 °C — 13,6 % (в июле — 21 %, каждый пятый день), а с ≥ 49 °C — 2,6 %.
   Значит, продукт нужен не «всегда», а в день накануне жары — как предупреждение, которое хозяин сам не предвидит.
2. **Риск компактный по времени.** 95 % опасных часов ложатся в окно 12:00–17:59, ещё 2,4 % — на часы 10–11;
   утром до 10:00 и вечером после 20:00 за 30 лет не было ни одного опасного часа. Отсюда главная функция продукта —
   показывать безопасное окно на сегодня, а не просто «температуру».
3. **Тренд есть, но статистически не значимый.** Наклон +1,3 ч/год (r Пирсона = 0,22; p = 0,24): в среднем за лето
   46 опасных часов в 1996–2010 гг. и 53 в 2011–2025 гг., но из-за резких всплесков (2010, 2021, 2025 гг.) отличие от нуля
   не доказано; для уверенного вывода нужны более длинные ряды или другие города.
4. **География запуска.** Южные города (Сочи, Краснодар, Ростов-на-Дону) дают в разы больше опасных часов, чем Москва и Санкт-Петербург,
   но в Москве и так живет наибольшая платёжеспособная аудитория — поэтому запускаться лучше в Москве, а расширение начинать с юга.
5. **Зимний режим — второй сезон спроса.** Прокси-оценка даёт в среднем 69 «дней реагентов» за сезон (примерно каждый третий день
   с ноября по март), поэтому переключение «лето/зима» в продукте — не украшение, а второй период востребованности.

**Ограничения.** ERA5 — это сетка 25 км и «среднее по клетке», а не улица; модель откалибрована по одному ветеринарному источнику
и не учитывает тень от домов, тип и цвет покрытия, влажность поверхности. В продукте оценку нужно калибровать по краудсорсинговым
данным «7-секундного теста» и термометру ИК-излучения; следующий шаг — сбор таких измерений.
"""),
]

nb = nbformat.v4.new_notebook(cells=cells, metadata={
    "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
    "language_info": {"name": "python"}, "colab": {"provenance": [], "toc_visible": True}})
nbformat.write(nb, OUT)
print("notebook written:", OUT)

if "--no-exec" not in sys.argv:
    client = NotebookClient(nb, timeout=1800, kernel_name="lapogradus-venv", resources={"metadata": {"path": str(ROOT)}}, allow_errors=False)
    client.execute()
    nbformat.write(nb, OUT)
    print("executed OK; cells:", len(nb.cells))
