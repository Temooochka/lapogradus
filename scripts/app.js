/* ЛапоГрадус — логика прототипа (без сборки, без ключей API). */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const COLORS = { cool: "#2F80ED", comfort: "#27C281", caution: "#FFB020", danger: "#FF4D4D", asphalt: "#141A26", concrete: "#2A3140", cream: "#FFF6EA" };
  const STOPS = [[47, 128, 237], [39, 194, 129], [255, 176, 32], [255, 77, 77]];
  const CITIES = { "55.7522,37.6156": "Москва", "59.9311,30.3609": "Санкт-Петербург", "43.5806,39.7147": "Сочи", "45.0355,38.9753": "Краснодар",
    "47.2232,39.7189": "Ростов-на-Дону", "55.7961,49.1064": "Казань", "56.8389,60.6057": "Екатеринбург", "55.0084,82.9357": "Новосибирск" };
  const DEMOS = {
    summer: { file: "data/app/sample_summer.json", label: "жаркий день, 11.07.2025" },
    winter: { file: "data/app/sample_winter.json", label: "снег у нуля, 08.12.2024" }
  };

  const state = { lat: 55.7522, lon: 37.6156, place: "Москва", hours: [], nowIdx: 0, demo: "", hover: -1,
    profile: loadJSON("lg_profile", { name: "", size: "medium", coat: "normal", muzzle: "normal", age: "adult" }),
    reminders: loadJSON("lg_reminders", []), userPos: null };
  function loadJSON(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? (Array.isArray(d) ? v : Object.assign({}, d, v)) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* приватный режим — работаем без сохранения */ } }
  function thermal(t) { // t от 0 до 1 → цвет термошкалы
    const x = Math.max(0, Math.min(1, t)) * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = STOPS[i], b = STOPS[i + 1];
    return "rgb(" + a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(",") + ")";
  }
  // для положительных температур округляем вниз, чтобы «+43°» не оказывалось рядом с уровнем «Тепло» при пороге 44
  function fmt(t) { const r = t > 0 ? Math.floor(t) : Math.round(t); return r === 0 ? "0°" : (r > 0 ? "+" : "") + r + "°"; }
  const reagHigh = (h) => LG.reagentRisk(h.air, h.precip, h.snow, h.rh).level === "high";

  /* ---------- прогноз: живой (Open-Meteo) или демо-пример из реанализа ---------- */
  function mskNow() { // текущее московское время в формате API: "YYYY-MM-DDTHH:mm"
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    return g("year") + "-" + g("month") + "-" + g("day") + "T" + g("hour") + ":" + g("minute");
  }
  async function getJSON(url) { const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
  async function loadForecast() {
    state.demo = ""; setDemoButtons(""); $("modeBadge").hidden = true;
    const url = "https://api.open-meteo.com/v1/forecast?latitude=" + state.lat + "&longitude=" + state.lon +
      "&hourly=temperature_2m,shortwave_radiation,wind_speed_10m,relative_humidity_2m,precipitation,snowfall,weather_code&past_days=1&forecast_days=2&timezone=Europe%2FMoscow";
    try {
      const data = await getJSON(url);
      applyForecast(data.hourly, "", mskNow());
    } catch (e) {
      try { // сети нет — показываем пример, чтобы сценарий можно было показать офлайн
        const s = await getJSON(DEMOS.summer.file); applyForecast(s.hourly, "summer-offline", s.demo_now);
      } catch (e2) { $("advice").textContent = "Прогноз недоступен: проверьте подключение к интернету и обновите страницу."; }
    }
  }
  async function loadDemo(kind) {
    const s = await getJSON(DEMOS[kind].file);
    applyForecast(s.hourly, kind, s.demo_now);
  }
  function applyForecast(h, demo, now) {
    const asph = LG.asphaltSeries(h.temperature_2m, h.shortwave_radiation, h.wind_speed_10m);
    state.hours = h.time.map((t, i) => ({ time: t, air: h.temperature_2m[i], asph: asph[i], wind: h.wind_speed_10m[i], swr: h.shortwave_radiation[i],
      rh: h.relative_humidity_2m[i], precip: h.precipitation[i], snow: h.snowfall[i] }));
    state.demo = demo; setDemoButtons(demo.replace("-offline", ""));
    let idx = state.hours.findIndex((x, i) => i < state.hours.length - 1 && x.time <= now && state.hours[i + 1].time > now);
    state.nowIdx = idx < 0 ? 0 : Math.min(idx, state.hours.length - 25);
    $("modeBadge").hidden = !demo;
    if (demo) $("modeBadge").textContent = (demo.endsWith("-offline") ? "демо без сети: " : "демо: ") + (DEMOS[demo.replace("-offline", "")] || {}).label;
    render();
  }
  function setDemoButtons(kind) { document.querySelectorAll(".demo-btn").forEach((b) => b.classList.toggle("on", b.dataset.demo === kind)); }

  /* ---------- отрисовка ---------- */
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const hhmm = (t) => t.slice(11, 16);
  const dateLabel = (t) => Number(t.slice(8, 10)) + " " + MONTHS[Number(t.slice(5, 7)) - 1];
  function nextDate(d) { const t = new Date(d + "T00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); }
  // «завтра» — это сутки после текущего часа; если их нет в загруженных данных, показываем сегодня
  function tomorrowStart() { const next = nextDate(state.hours[state.nowIdx].time.slice(0, 10)); return state.hours.findIndex((h) => h.time.slice(0, 10) === next); }
  const isTomorrow = () => state.day === "tomorrow" && state.hours.length > 0 && tomorrowStart() >= 0;
  function viewStart() { return isTomorrow() ? tomorrowStart() : state.nowIdx; }
  function setDay(day) {
    state.day = day;
    const on = isTomorrow();
    document.querySelectorAll("#daySwitch button").forEach((b) => b.classList.toggle("on", on ? b.dataset.day === "tomorrow" : b.dataset.day === "today"));
    if (state.hours.length) $("tlNote").textContent = on ? "прогноз на завтра" : (day === "tomorrow" ? "прогноз на завтра пока недоступен" : "ближайшие 24 часа");
    state.hover = -1; render();
  }
  function tomorrowAdvice(day, shift, warmDay) {
    if (!warmDay) { // холодный день: нагрева нет, важнее реагенты и мороз
      if (day.some(reagHigh)) return "Возможны реагенты — ожидается снег при температуре около нуля. После прогулки вымойте лапы или наденьте ботинки.";
      return "Тёплого покрытия не ждите. Гуляйте в привычное время, в мороз — короткими выходами.";
    }
    const risk = day.filter((h) => LG.levelOf(h.asph, shift).level >= 3);
    if (!risk.length) return "Опасного нагрева не ожидается. Гуляйте в привычное время и проверьте асфальт 7-секундным тестом.";
    const after = state.hours[Math.min(state.hours.length - 1, state.hours.indexOf(risk[risk.length - 1]) + 1)];
    return "Асфальт будет опасен с " + hhmm(risk[0].time) + " до " + hhmm(after.time) + ". Планируйте прогулку на утро или вечер, днём — по траве и в тени.";
  }
  function render() {
    if (!state.hours.length) return;
    const start = viewStart(), tomorrow = isTomorrow(), shift = LG.profileShift(state.profile);
    const day = state.hours.filter((h) => h.time.slice(0, 10) === state.hours[start].time.slice(0, 10)), H = state.hours.slice(start, start + 25);
    // главный час: «сейчас», а в режиме «завтра» — пик нагрева (в холодный день — самый холодный час)
    const warmDay = Math.max(...day.map((h) => h.asph)) >= 15;
    const ext = day.reduce((a, b) => ((warmDay ? b.asph > a.asph : b.asph < a.asph) ? b : a), day[0]), cur = tomorrow ? ext : H[0], L = LG.levelOf(cur.asph, shift);
    $("place").textContent = state.place;
    $("kickerText").textContent = tomorrow ? "Завтра, " + dateLabel(cur.time) : "Сейчас под лапами";
    $("bigValue").textContent = fmt(cur.asph);
    $("bigTemp").className = "big l" + L.level;
    $("levelChip").className = "chip l" + L.level; $("levelChip").textContent = L.label;
    const name = state.profile.name ? state.profile.name + ": " : "", text = tomorrow ? tomorrowAdvice(day, shift, warmDay) : L.advice;
    $("advice").textContent = name + (name ? text[0].toLowerCase() + text.slice(1) : text);
    $("airLabel").textContent = tomorrow ? "Воздух в пик" : "Воздух"; $("windLabel").textContent = tomorrow ? "Ветер в пик" : "Ветер";
    $("airNow").textContent = fmt(cur.air); $("windNow").textContent = Math.round(cur.wind) + " км/ч";
    $("shiftNow").textContent = shift === 0 ? "базовый" : (shift > 0 ? "+" : "") + shift + "°";
    if (tomorrow) { // для планирования важен утренний час — можно ли гулять до работы
      const morning = day.find((h) => hhmm(h.time) === "08:00");
      $("peakLabel").textContent = "Утром в 08:00"; $("peakNow").textContent = morning ? fmt(morning.asph) : "—";
    } else {
      // в тёплый день показываем пик нагрева, в холодный — минимальную температуру (важнее для лап)
      $("peakLabel").textContent = warmDay ? "Пик сегодня" : "Мин. сегодня";
      $("peakNow").textContent = fmt(ext.asph) + " · " + hhmm(ext.time);
    }
    [...$("pawScale").children].forEach((el, i) => { el.className = i < L.level ? "on" + L.level : ""; });
    renderAlert(tomorrow ? ext : H[0], day, tomorrow ? "завтра" : "сегодня"); drawTimeline(); renderWindows();
  }
  function renderAlert(cur, day, word) {
    const box = $("winterAlert"), re = LG.reagentRisk(cur.air, cur.precip, cur.snow, cur.rh), cold = LG.coldRisk(cur.air, state.profile);
    const reagLater = !reagHigh(cur) && day.some(reagHigh);
    const pick = cold.level === "high" ? { ico: "🥶", title: "Сильный мороз", text: cold.text, level: "high" }
      : re.level !== "low" ? { ico: "❄️", title: "Зимний режим: реагенты", text: re.text, level: re.level === "high" ? "high" : "mid" }
      : reagLater ? { ico: "❄️", title: "Зимний режим: реагенты возможны " + word, text: "Ожидается снег при температуре около нуля — дороги, скорее всего, обработают. После прогулки вымойте лапы или наденьте ботинки.", level: "mid" }
      : cur.air < 5 ? { ico: "❄️", title: "Зимний режим", text: "Холодно, но условий для обработки дорог реагентами " + word + " нет.", level: "low" } : null;
    box.hidden = !pick;
    if (pick) { $("alertIco").textContent = pick.ico; $("alertTitle").textContent = pick.title; $("alertText").textContent = pick.text; box.className = "alert " + pick.level; }
  }
  function setupCanvas(c) { const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || c.width, r = c.height / c.width;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(w * r * dpr); }
    const x = c.getContext("2d"); x.setTransform(c.width / w, 0, 0, c.width / w, 0, 0); return [x, w, w * r]; }
  function drawTimeline() {
    const c = $("timeline"), [x, W, Hh] = setupCanvas(c), H = state.hours.slice(viewStart(), viewStart() + 24), shift = LG.profileShift(state.profile);
    const padL = 42, padR = 12, padT = 34, padB = 46, lo = Math.min(...H.map((h) => h.air), ...H.map((h) => h.asph)), hi0 = Math.max(...H.map((h) => h.asph));
    const hi = hi0 >= 25 ? Math.max(hi0 + 6, 56) : hi0 + 16, yMin = Math.max(-40, lo - 10), yMax = hi;
    const y = (v) => padT + (yMax - v) / (yMax - yMin) * (Hh - padT - padB), slot = (W - padL - padR) / H.length, bw = Math.max(10, slot - 6);
    x.clearRect(0, 0, W, Hh);
    x.font = "600 11px Onest, Helvetica"; x.fillStyle = "rgba(255,246,234,.55)"; x.textAlign = "right"; x.textBaseline = "middle";
    const step = (yMax - yMin) > 60 ? 20 : 10;
    for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) { x.fillText((v > 0 ? "+" : "") + v + "°", padL - 8, y(v)); x.strokeStyle = "rgba(255,246,234,.07)"; x.beginPath(); x.moveTo(padL, y(v)); x.lineTo(W - padR, y(v)); x.stroke(); }
    // пороги лапошкалы (с учётом профиля собаки)
    [[35, "comfort", "тепло"], [44, "caution", "осторожно"], [49, "danger", "опасно"]].forEach(([t, k, label]) => { const v = t + shift; if (v > yMin && v < yMax) {
      x.strokeStyle = COLORS[k]; x.setLineDash([4, 5]); x.beginPath(); x.moveTo(padL, y(v)); x.lineTo(W - padR, y(v)); x.stroke(); x.setLineDash([]);
      // подпись порога — на подложке, чтобы не сливаться со столбиками
      x.font = "700 10px Onest, Helvetica"; const tw = x.measureText(label).width;
      x.fillStyle = "rgba(20,26,38,.8)"; roundRect(x, W - padR - tw - 10, y(v) - 17, tw + 8, 15, 7); x.fill();
      x.fillStyle = COLORS[k]; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText(label, W - padR - tw - 6, y(v) - 9.5);
      x.font = "600 11px Onest, Helvetica"; x.textBaseline = "middle"; } });
    // столбики температуры под лапами
    H.forEach((h, i) => {
      const Lv = LG.levelOf(h.asph, shift), X = padL + i * slot + (slot - bw) / 2, cx = X + bw / 2;
      x.fillStyle = Lv.level <= 2 ? "rgba(39,194,129,.75)" : "rgba(255,77,77,.8)"; x.fillRect(padL + i * slot + 2, 10, slot - 4, 6);   // полоса окон
      x.fillStyle = COLORS[Lv.key]; roundRect(x, X, y(h.asph), bw, y(yMin) - y(h.asph) + 2, 5); x.fill();
      if (reagHigh(h)) { x.fillStyle = COLORS.cream; x.strokeStyle = COLORS.cool; x.lineWidth = 2; x.beginPath(); x.arc(cx, Math.max(padT, y(h.asph) - 10), 6, 0, Math.PI * 2); x.fill(); x.stroke(); x.lineWidth = 1; }
      x.fillStyle = "rgba(255,246,234," + (state.hover === i ? "1" : ".6") + ")"; x.textAlign = "center"; x.textBaseline = "top";
      if (i % 2 === 0 || state.hover === i) x.fillText(h.time.slice(11, 13), cx, Hh - padB + 8);
      if (i === 0 && !isTomorrow()) { x.fillStyle = COLORS.cream; x.font = "700 11px Onest"; x.fillText("сейчас", cx, Hh - padB + 22); x.font = "600 11px Onest, Helvetica"; }
    });
    // температура воздуха пунктиром
    x.strokeStyle = "rgba(255,246,234,.85)"; x.setLineDash([3, 4]); x.lineWidth = 1.6; x.beginPath();
    H.forEach((h, i) => { const X = padL + i * slot + slot / 2; if (i === 0) x.moveTo(X, y(h.air)); else x.lineTo(X, y(h.air)); }); x.stroke(); x.setLineDash([]); x.lineWidth = 1;
    // подпись при наведении
    if (state.hover >= 0 && H[state.hover]) { const h = H[state.hover], X = Math.min(W - 170, Math.max(170, padL + state.hover * slot + slot / 2));
      x.fillStyle = COLORS.cream; roundRect(x, X - 160, 30, 320, 22, 8); x.fill(); x.fillStyle = COLORS.asphalt; x.font = "700 12px Onest"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(h.time.slice(11, 16) + " · под лапами " + fmt(h.asph) + " · воздух " + fmt(h.air), X, 41); }
    // легенда
    x.fillStyle = "rgba(255,246,234,.6)"; x.font = "600 11px Onest, Helvetica"; x.textAlign = "right"; x.textBaseline = "alphabetic";
    x.fillText("пунктир — воздух · столбики — под лапами · ○ — снег у нуля (реагенты)", W - padR, Hh - 4);
  }
  function roundRect(x, a, b, w, h, r) { r = Math.min(r, w / 2, Math.abs(h) / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

  /* ---------- окна для прогулки ---------- */
  function runs() {
    const H = state.hours.slice(viewStart(), viewStart() + 24), shift = LG.profileShift(state.profile), out = [];
    H.forEach((h, i) => { const safe = LG.levelOf(h.asph, shift).level <= 2, last = out[out.length - 1];
      if (last && last.safe === safe) { last.n++; last.reag = last.reag || reagHigh(h); } else out.push({ safe, i0: i, n: 1, reag: reagHigh(h) }); });
    return out;
  }
  function renderWindows() {
    const wrap = $("windows"); wrap.innerHTML = "";
    const start0 = viewStart();
    runs().forEach((r) => {
      const start = state.hours[start0 + r.i0], end = state.hours[Math.min(state.hours.length - 1, start0 + r.i0 + r.n)];
      const endLabel = end.time.slice(11, 16) + (end.time.slice(11, 15) === start.time.slice(11, 15) && r.n > 12 ? " завтра" : "");
      const el = document.createElement("div"); el.className = "window" + (r.safe ? "" : " risk") + (r.reag ? " reag" : "");
      el.innerHTML = "<b>" + start.time.slice(11, 16) + "–" + endLabel + "</b><span>" +
        (r.safe ? "безопасно" : "лучше переждать") + (r.reag ? " · мойте лапы" : "") + "</span>";
      if (r.safe && r.n >= 2) { const b = document.createElement("button"); b.textContent = "Напомнить";
        b.addEventListener("click", () => addReminder({ start: start.time, end: end.time, place: state.place, dog: state.profile.name }, b)); el.appendChild(b); }
      wrap.appendChild(el);
    });
    if (!wrap.children.length) wrap.innerHTML = "<span class='empty'>Недостаточно данных о прогнозе.</span>";
  }

  /* ---------- напоминания ---------- */
  function addReminder(r, btn) {
    r.id = Date.now(); state.reminders.push(r); save("lg_reminders", state.reminders); renderReminders();
    if (btn) { const old = btn.textContent; btn.textContent = "Добавлено ✓"; btn.disabled = true; setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1500); }
  }
  function renderReminders() {
    const list = $("reminderList"); list.innerHTML = "";
    if (!state.reminders.length) { list.innerHTML = "<div class='empty'>Пока нет напоминаний. Нажмите «Напомнить» рядом с зелёным окном на графике.</div>"; return; }
    state.reminders.forEach((r) => {
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = "<div><b>" + r.start.slice(11, 16) + "–" + r.end.slice(11, 16) + "</b> · " + r.start.slice(8, 10) + "." + r.start.slice(5, 7) + " · " +
        (r.dog ? r.dog + " — прогулка" : "прогулка") + " <span class='muted'>(" + r.place + ")</span></div>";
      const dl = document.createElement("button"); dl.textContent = "В календарь"; dl.addEventListener("click", () => downloadICS(r));
      const rm = document.createElement("button"); rm.textContent = "Удалить"; rm.addEventListener("click", () => { state.reminders = state.reminders.filter((x) => x.id !== r.id); save("lg_reminders", state.reminders); renderReminders(); });
      const box = document.createElement("div"); box.style.display = "flex"; box.style.gap = "8px"; box.append(dl, rm); el.appendChild(box); list.appendChild(el);
    });
  }
  function toUTC(iso) { // московское время → UTC (Москва без перехода на летнее время, UTC+3)
    const d = new Date(iso + ":00"); d.setHours(d.getHours() - 3); return d;
  }
  const ics = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  function downloadICS(r) {
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LapoGradus//RU", "BEGIN:VEVENT", "UID:" + r.id + "@lapogradus", "DTSTAMP:" + ics(new Date()),
      "DTSTART:" + ics(toUTC(r.start)), "DTEND:" + ics(toUTC(r.end)), "SUMMARY:Прогулка с собакой — безопасное окно (ЛапоГрадус)",
      "DESCRIPTION:Окно по оценке температуры покрытия под лапами. Город: " + r.place + ". Проверьте асфальт 7-секундным тестом.", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" })); a.download = "lapogradus-walk.ics"; a.click(); URL.revokeObjectURL(a.href);
  }

  /* ---------- профиль собаки ---------- */
  function initProfile() {
    $("dogName").value = state.profile.name || "";
    document.querySelectorAll(".seg[data-key]").forEach((seg) => {   // только сегменты профиля собаки: переключатель дней тоже .seg, но без data-key
      [...seg.children].forEach((b) => { b.classList.toggle("on", b.dataset.v === state.profile[seg.dataset.key]);
        b.addEventListener("click", () => { [...seg.children].forEach((x) => x.classList.remove("on")); b.classList.add("on"); state.profile[seg.dataset.key] = b.dataset.v; save("lg_profile", state.profile); renderProfile(); render(); }); });
    });
    $("dogName").addEventListener("input", (e) => { state.profile.name = e.target.value.trim(); save("lg_profile", state.profile); renderProfile(); render(); });
    renderProfile();
  }
  function renderProfile() {
    const p = state.profile, s = LG.profileShift(p);
    const size = { small: "малая", medium: "средняя", large: "крупная" }[p.size], coat = { double: "густая двойная шерсть", normal: "обычная шерсть", short: "короткая шерсть" }[p.coat];
    $("dogSummary").innerHTML = (p.name ? "<b>" + p.name + "</b>: " : "") + size + " собака, " + coat + (p.muzzle === "brachy" ? ", короткая морда" : "") +
      (p.age !== "adult" ? ", " + (p.age === "puppy" ? "щенок" : "пожилой возраст") : "") + ".<br>Порог «осторожно» для неё: <b>" + (44 + s) + " °C</b>, «опасно»: <b>" + (49 + s) + " °C</b>" +
      (s === 0 ? " — базовые значения." : " (сдвиг " + (s > 0 ? "+" : "") + s + " °C).");
  }

  /* ---------- 7-секундный тест ---------- */
  function initTest() {
    const hold = $("hold"), sec = $("holdSec"), res = $("testResult"); let t0 = null, raf = null;
    const stop = (ok) => { cancelAnimationFrame(raf); hold.style.setProperty("--p", "0deg"); sec.textContent = "7"; t0 = null;
      res.textContent = ok ? "Выдержали 7 секунд — ладони терпимо. Помните: порог для собаки ниже, ориентируйтесь на индекс." : "Ладони горячо — значит, и лапам горячо. Лучше переждать или пойти по траве.";
      res.style.color = ok ? COLORS.comfort : COLORS.danger; };
    const tick = () => { const el = (performance.now() - t0) / 1000; hold.style.setProperty("--p", Math.min(360, el / 7 * 360) + "deg"); sec.textContent = Math.max(0, Math.ceil(7 - el)); if (el >= 7) stop(true); else raf = requestAnimationFrame(tick); };
    hold.addEventListener("pointerdown", (e) => { e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch (err) { /* захват указателя недоступен — считаем по событиям элемента */ } t0 = performance.now(); res.textContent = "Держите…"; res.style.color = ""; raf = requestAnimationFrame(tick); });
    hold.addEventListener("pointerup", () => { if (t0) stop(false); }); hold.addEventListener("pointercancel", () => { if (t0) stop(false); });
  }

  /* ---------- климат ---------- */
  async function initClimate() {
    try {
      const clim = await getJSON("data/app/climate_moscow.json"), cities = await getJSON("data/app/city_summary.json");
      drawClimate(clim); drawCities(cities);
      $("climateNote").textContent = "Источник: реанализ ERA5 (Open-Meteo), 1996–2025; расчёт модели ЛапоГрадус v1 в Colab-ноутбуке. Цвет — доля часов с асфальтом ≥ 44 °C.";
    } catch (e) { $("climateNote").textContent = "Данные климатической нормы не загрузились."; }
  }
  function drawClimate(clim) {
    const c = $("climateMap"), [x, W, Hh] = setupCanvas(c), padL = 64, padT = 26, padB = 30, cw = (W - padL - 10) / clim.hours.length, ch = (Hh - padT - padB) / clim.months.length;
    x.clearRect(0, 0, W, Hh); x.textBaseline = "middle";
    clim.months.forEach((m, i) => { x.fillStyle = "rgba(255,246,234,.75)"; x.font = "600 12px Onest, Helvetica"; x.textAlign = "right"; x.fillText(m.name, padL - 10, padT + i * ch + ch / 2);
      clim.hours.forEach((h, j) => { const v = m.share[j]; x.fillStyle = v <= 0 ? "rgba(255,246,234,.07)" : thermal(Math.min(1, v / 25));
        roundRect(x, padL + j * cw + 2, padT + i * ch + 2, cw - 4, ch - 4, 5); x.fill();
        if (v >= 1) { x.fillStyle = v > 12 ? COLORS.cream : COLORS.asphalt; x.textAlign = "center"; x.font = "700 11px Onest, Helvetica"; x.fillText(Math.round(v) + "%", padL + j * cw + cw / 2, padT + i * ch + ch / 2); } }); });
    x.fillStyle = "rgba(255,246,234,.6)"; x.textAlign = "center"; x.textBaseline = "top"; x.font = "600 12px Onest, Helvetica";
    clim.hours.forEach((h, j) => x.fillText(String(h).padStart(2, "0"), padL + j * cw + cw / 2, Hh - padB + 8));
    x.textAlign = "left"; x.fillText("час дня (Москва)", 6, Hh - padB + 8);
  }
  function drawCities(cities) {
    const c = $("cityRank"), [x, W, Hh] = setupCanvas(c), padL = 150, padT = 26, row = (Hh - padT - 10) / cities.length, max = Math.max(...cities.map((d) => d.hours44));
    x.clearRect(0, 0, W, Hh); x.textBaseline = "middle";
    cities.sort((a, b) => a.hours44 - b.hours44).forEach((d, i) => { const yy = padT + i * row, w = d.hours44 / max * (W - padL - 210);
      x.fillStyle = "rgba(255,246,234,.8)"; x.font = "600 12px Onest, Helvetica"; x.textAlign = "right"; x.fillText(d.city, padL - 10, yy + row / 2);
      x.fillStyle = thermal(d.hours44 / max); roundRect(x, padL, yy + 4, Math.max(4, w), row - 8, 6); x.fill();
      x.fillStyle = COLORS.cream; x.textAlign = "left"; x.font = "700 12px Onest, Helvetica"; x.fillText(d.hours44.toFixed(0) + " ч", padL + w + 10, yy + row / 2);
      x.font = "600 12px Onest, Helvetica"; x.fillStyle = "rgba(255,246,234,.6)"; x.fillText("за лето · " + d.days49.toFixed(0) + "% дней «опасно»", padL + w + 52, yy + row / 2); });
  }

  /* ---------- карта площадок ---------- */
  let map = null, markers = [], userMarker = null, grounds = [], mapInited = false, leafletWaits = 0;
  async function initMap() {
    if (mapInited) return;
    if (!window.L) { // скрипт Leaflet ещё грузится с CDN — подождём до 12 с
      if (++leafletWaits < 24) return setTimeout(initMap, 500);
      $("glist").insertAdjacentHTML("afterbegin", "<div class='empty'>Карта не загрузилась (нет доступа к CDN) — показан список площадок.</div>");
    }
    mapInited = true;
    try { grounds = await getJSON("data/app/grounds_moscow.json"); } catch (e) { $("glist").innerHTML = "<div class='empty'>Список площадок недоступен.</div>"; return; }
    if (window.L) {
      map = L.map("map", { scrollWheelZoom: false }).setView([55.7558, 37.6173], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors", maxZoom: 19 }).addTo(map);
      const layer = L.layerGroup().addTo(map);
      grounds.forEach((g) => { const m = L.circleMarker([g.lat, g.lon], { radius: 6, color: "#27C281", fillColor: "#27C281", fillOpacity: .85, weight: 1.5 });
        m.bindPopup((g.name ? "<b>" + g.name + "</b><br>" : "") + "Площадка для выгула собак" + (g.fenced ? "<br>Огорожена" : "")); m.addTo(layer); markers.push(m); });
      map.on("focus", () => map.scrollWheelZoom.enable()); map.on("blur", () => map.scrollWheelZoom.disable());
    }
    renderGrounds();
  }
  function renderGrounds() {
    const list = $("glist"); if (!grounds.length) return;
    // площадки размечены только в Москве: для других городов показываем ближайшие к центру Москвы
    const inMoscow = state.userPos ? (state.userPos[0] > 55.3 && state.userPos[0] < 56.1 && state.userPos[1] > 36.5 && state.userPos[1] < 39.3)
      : (state.lat > 55.3 && state.lat < 56.1 && state.lon > 36.5 && state.lon < 39.3);
    const origin = inMoscow ? (state.userPos || [state.lat, state.lon]) : [55.7558, 37.6173], rad = Math.PI / 180;
    const dist = (g) => 6371 * Math.acos(Math.min(1, Math.sin(g.lat * rad) * Math.sin(origin[0] * rad) + Math.cos(g.lat * rad) * Math.cos(origin[0] * rad) * Math.cos((g.lon - origin[1]) * rad)));
    list.innerHTML = "<div class='ghead'>" + (inMoscow ? "Ближайшие к точке «" + state.place + "»" : "Размеченные площадки пока есть только в Москве — показаны ближайшие к центру города") +
      " · показано 40 из " + grounds.length + "</div>";
    grounds.map((g, i) => Object.assign({}, g, { i, d: dist(g) })).sort((a, b) => a.d - b.d).slice(0, 40).forEach((g) => {
      const el = document.createElement("div"); el.className = "gitem";
      el.innerHTML = "<b>" + (g.name || "Площадка для выгула") + "</b><span>" + (g.d < 1 ? Math.round(g.d * 1000) + " м" : g.d.toFixed(1) + " км") + "</span>";
      el.addEventListener("click", () => { if (map && markers[g.i]) { map.flyTo([g.lat, g.lon], 15); markers[g.i].openPopup(); } });
      list.appendChild(el);
    });
  }
  function locate() {
    if (!navigator.geolocation) { alert("Геолокация не поддерживается этим браузером."); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      state.userPos = [p.coords.latitude, p.coords.longitude]; state.lat = p.coords.latitude; state.lon = p.coords.longitude; state.place = "Моё местоположение";
      if (map) { if (userMarker) map.removeLayer(userMarker); userMarker = L.circleMarker(state.userPos, { radius: 9, color: "#FFB020", fillColor: "#FFB020", fillOpacity: 1, weight: 2 }).addTo(map).bindPopup("Вы здесь"); map.flyTo(state.userPos, 13); }
      renderGrounds(); loadForecast();
    }, () => alert("Не удалось определить местоположение — разрешите доступ к геопозиции или выберите город из списка."), { timeout: 8000 });
  }

  /* ---------- запуск ---------- */
  function init() {
    $("city").addEventListener("change", (e) => { const [lat, lon] = e.target.value.split(",").map(Number); state.lat = lat; state.lon = lon; state.place = CITIES[e.target.value]; state.userPos = null; renderGrounds(); loadForecast(); });
    $("geo").addEventListener("click", locate);
    document.querySelectorAll("#daySwitch button").forEach((b) => b.addEventListener("click", () => setDay(b.dataset.day)));
    document.querySelectorAll(".demo-btn").forEach((b) => b.addEventListener("click", () => (b.dataset.demo ? loadDemo(b.dataset.demo) : loadForecast()).catch(() => { $("modeBadge").hidden = false; $("modeBadge").textContent = "не удалось загрузить пример"; })));
    const tl = $("timeline"), slotAt = (ev) => { const r = tl.getBoundingClientRect(); return Math.floor((ev.clientX - r.left - 42) / ((r.width - 54) / 24)); };
    tl.addEventListener("mousemove", (ev) => { const i = slotAt(ev); if (i !== state.hover) { state.hover = i >= 0 && i < 24 ? i : -1; drawTimeline(); } });
    tl.addEventListener("mouseleave", () => { state.hover = -1; drawTimeline(); });
    let rT; window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => { state.hover = -1; if (state.hours.length) drawTimeline(); initClimate(); }, 150); });
    initProfile(); initTest(); renderReminders(); initClimate();
    if (document.fonts) document.fonts.ready.then(() => { if (state.hours.length) drawTimeline(); initClimate(); });  // шрифты бренда подгружаются позже первого кадра
    if (window.L) initMap(); else setTimeout(initMap, 500);
    const params = new URLSearchParams(location.search), want = params.get("demo");
    const boot = want && DEMOS[want] ? loadDemo(want).catch(() => loadForecast()) : loadForecast();
    if (params.get("day") === "tomorrow") boot.then(() => setDay("tomorrow")).catch(() => {});  // ссылка на прогноз завтрашнего дня
  }
  window.LG_APP = { initMap, loadForecast, state };
  init();
})();
