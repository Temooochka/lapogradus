// ЛапоГрадус — презентация для инвесторов, 7 слайдов 16:9.
// Текст, фигуры и графики — нативные объекты PowerPoint (редактируются); фирменные цвета и шрифты заданы явно.
// Макет считается в пикселях кадра 1920×1080 (X/FS переводят в дюймы и пункты); контент слайдов начинается от y = 334.
// Usage: node build_deck.js [out.pptx]   (SITE_URL в окружении подставляет адрес сайта на последнем слайде)
const pptxgen = require("pptxgenjs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const A = (f) => path.join(ROOT, "presentation", "assets", f);
const OUT = process.argv[2] || path.join(ROOT, "presentation", "lapogradus_investor_deck.pptx");
const SITE = (process.env.SITE_URL || "SITE_URL").replace(/^https?:\/\//, "").replace(/\/$/, "");
const hasSite = SITE !== "SITE_URL";

const BG = "141A26", SURFACE = "2A3140", SURFACE2 = "1B2233", TEXT = "FFF6EA", MUTED = "AEB5C2", LINE = "3A4152";
const ACCENT = "FFB020", COOL = "2F80ED", COMFORT = "27C281", DANGER = "FF4D4D";
const COOL_T = "6EA8FE", COMFORT_T = "4FD39A", DANGER_T = "FF7A7A";
const BLACK = "Unbounded Black", MED = "Unbounded Medium", BODY = "Onest", BODY_MED = "Onest Medium";
const X = (px) => px / 144, FS = (px) => px / 2;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Бределев Артём Денисович";
pres.title = "ЛапоГрадус — презентация для инвесторов";
pres.subject = "Экзамен по курсу «Цифровой интеллект», БА-27-2";

const text = (s, str, x, y, w, h, o = {}) => s.addText(str, {
  x: X(x), y: X(y), w: X(w), h: X(h), margin: 0, valign: o.valign || "top", align: o.align || "left",
  fontFace: o.font || BODY, fontSize: FS(o.size || 28), color: o.color || TEXT, bold: !!o.bold,
  lineSpacingMultiple: o.lh || 1.14, charSpacing: o.cs || 0,
});
const kicker = (s, str, y = 88, color = ACCENT) => text(s, str, 110, y, 1500, 34, { font: BODY_MED, size: 26, color, cs: 3 });
// заголовок из двух самостоятельных строк (в каждой — один run: так PowerPoint не путает оформление абзаца)
const title = (s, l1, l2, o = {}) => s.addText([
  { text: l1, options: { breakLine: true, color: o.c1 || TEXT } },
  { text: l2, options: { color: o.c2 || ACCENT } },
], { x: X(110), y: X(140), w: X(1700), h: X(180), margin: 0, valign: "top", fontFace: BLACK, fontSize: 36, lineSpacingMultiple: 1.04 });
const card = (s, x, y, w, h, fill = SURFACE, r = 32) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
  x: X(x), y: X(y), w: X(w), h: X(h), fill: { color: fill }, line: { color: fill, width: 0.25 }, rectRadius: X(r),
});
const pill = (s, str, x, y, w, h, fill, color, o = {}) => {
  card(s, x, y, w, h, fill, h / 2);
  text(s, str, x, y, w, h, { size: o.size || 25, bold: true, color, align: "center", valign: "middle", font: o.font || BODY });
};
const dot = (s, x, y, color, d = 14) => s.addShape(pres.shapes.OVAL, { x: X(x), y: X(y), w: X(d), h: X(d), fill: { color }, line: { color, width: 0.25 } });
const hair = (s, x, y, w) => s.addShape(pres.shapes.LINE, { x: X(x), y: X(y), w: X(w), h: 0, line: { color: LINE, width: 0.75 } });
const vhair = (s, x, y, h) => s.addShape(pres.shapes.LINE, { x: X(x), y: X(y), w: 0, h: X(h), line: { color: LINE, width: 0.75 } });
// строка списка: жирный тезис + пояснение (два абзаца — без смешанных run'ов в одном абзаце)
const row = (s, lead, desc, x, y, w, h, o = {}) => s.addText([
  { text: lead, options: { bold: true, breakLine: true, color: TEXT } },
  { text: desc, options: { color: o.muted === false ? TEXT : MUTED } },
], { x: X(x), y: X(y), w: X(w), h: X(h), margin: 0, valign: "top", fontFace: BODY, fontSize: FS(o.size || 27), lineSpacingMultiple: 1.16 });
// знак: лапа с четырьмя подушечками на термошкале (геометрия из assets/logo-mark.svg)
const paw = (s, x, y, size) => {
  const k = size / 100;
  [[23, 47, 8.4, 10.2, -24, COOL], [37.5, 31.5, 8.4, 10.4, -8, COMFORT], [62.5, 31.5, 8.4, 10.4, 8, ACCENT], [77, 47, 8.4, 10.2, 24, DANGER]]
    .forEach(([cx, cy, rx, ry, rot, c]) => s.addShape(pres.shapes.OVAL, { x: X(x + (cx - rx) * k), y: X(y + (cy - ry) * k), w: X(2 * rx * k), h: X(2 * ry * k), rotate: rot, fill: { color: c }, line: { color: c, width: 0.25 } }));
  [[42, 62, 13], [58, 62, 13], [50, 66.5, 14]].forEach(([cx, cy, r]) => s.addShape(pres.shapes.OVAL, { x: X(x + (cx - r) * k), y: X(y + (cy - r) * k), w: X(2 * r * k), h: X(2 * r * k), fill: { color: TEXT }, line: { color: TEXT, width: 0.25 } }));
};
const slide = (bg, n, notes) => {
  const s = pres.addSlide();
  s.background = { path: A(bg) };
  s.addImage({ path: A("logo_mark.png"), x: X(110), y: X(1000), w: X(40), h: X(40) });
  text(s, "ЛапоГрадус", 168, 1004, 300, 36, { font: MED, size: 24 });
  text(s, `0${n} / 07`, 1490, 1004, 220, 36, { size: 24, color: MUTED, align: "right", font: BODY_MED });
  // адрес прототипа дублируется в заметках докладчика (когда он задан), чтобы ссылку можно было прочитать и из заметок
  s.addNotes(hasSite ? notes + " Адрес прототипа: " + SITE + "." : notes);
  return s;
};

// ---------- 1. Титул ----------
{
  const s = slide("bg_tr.jpg", 1, "Приветствие: «ЛапоГрадус — погода под лапами». Сервис для владельцев собак считает температуру покрытия под лапами и называет безопасное окно для прогулки. Прототип работает, гипотезы проверены на 30 годах метеоданных.");
  kicker(s, "ИНВЕСТОРСКАЯ ПРЕЗЕНТАЦИЯ · ДЕКАБРЬ 2026", 96);
  text(s, "Погода под", 110, 214, 1250, 150, { font: BLACK, size: 150, lh: 1.0 });
  text(s, "лапами", 110, 352, 1250, 150, { font: BLACK, size: 150, color: ACCENT, lh: 1.0 });
  s.addImage({ path: A("thermal_bar.png"), x: X(110), y: X(552), w: X(640), h: X(16) });
  text(s, "ЛапоГрадус — сервис для владельцев собак: считает температуру покрытия под лапами и называет безопасное окно для прогулки.", 110, 622, 960, 170, { size: 40, lh: 1.3 });
  text(s, "Бределев Артём Денисович, БА-27-2 · прототип работает · гипотезы проверены на 30 годах метеоданных", 110, 872, 1000, 60, { size: 27, color: MUTED });
  paw(s, 1230, 300, 560);
}

// ---------- 2. Проблема ----------
{
  const s = slide("bg_tl.jpg", 2, "Проблема: хозяин смотрит на прогноз воздуха, а собака ступает по покрытию. При воздухе 25 °C асфальт на солнце — 52 °C (ветеринарная школа WSU, 2017): кожа повреждается за минуту. Зимой к этому добавляются реагенты. Существующие сервисы — только для США.");
  kicker(s, "ПРОБЛЕМА");
  title(s, "В прогнозе +25°.", "Под лапами — +52°.", { c1: COOL_T, c2: DANGER_T });
  card(s, 110, 334, 820, 590, SURFACE2, 36);
  text(s, "воздух", 190, 484, 200, 36, { size: 28, color: MUTED });
  text(s, "асфальт", 600, 484, 200, 36, { size: 28, color: MUTED });
  text(s, "+25°", 190, 522, 330, 120, { font: BLACK, size: 108, color: COOL_T, lh: 1.0 });
  text(s, "+52°", 600, 522, 330, 120, { font: BLACK, size: 108, color: DANGER_T, lh: 1.0 });
  text(s, "→", 500, 534, 90, 100, { size: 80, color: MUTED, align: "center", font: BODY_MED });
  pill(s, "на 27° горячее воздуха", 270, 664, 400, 52, DANGER, BG, { size: 32 });
  text(s, "Источник: ветеринарная школа Университета штата Вашингтон (WSU), 2017 — при воздухе 25 °C асфальт на солнце и в безветрие достигает 52 °C; при 30 °C — 57 °C.", 180, 754, 680, 140, { size: 24, color: MUTED, align: "center", lh: 1.3 });
  const lx = 986, lw = 814; let y = 336;
  [[DANGER, "Ожог подушечек — типичная летняя травма.", "При 52 °C кожа повреждается за 60 секунд — быстрее, чем заканчивается прогулка."],
   [ACCENT, "Хозяин решает «идти или подождать» по прогнозу воздуха.", "А собака ступает по покрытию, и оно на 20–30 °C горячее."],
   [COOL, "Зимой второй враг — реагенты.", "В Москве в среднем 69 дней за сезон возможна обработка дорог (наша оценка по 30-летнему ряду)."],
   ["6EA8FE", "Существующие сервисы — только для США:", "по ZIP-коду, только на английском, без зимнего режима. В России аналога нет."]].forEach(([c, lead, desc]) => {
    dot(s, lx, y + 8, c); row(s, lead, desc, lx + 34, y, lw - 34, 150, { size: 27 }); y += 150;
  });
}

// ---------- 3. Решение ----------
{
  const s = slide("bg_br.jpg", 3, "Решение: четыре вещи в одном окне — температура под лапами сейчас, окна для прогулки на сутки, персональные пороги под собаку и зимний режим с картой площадок. Бесплатно, без установки, для городов России.");
  kicker(s, "РЕШЕНИЕ");
  title(s, "Индекс для лап,", "а не для людей");
  s.addImage({ path: A("shot_rounded.png"), x: X(110), y: X(334), w: X(820), h: X(575), altText: "Главная страница прототипа ЛапоГрадус" });
  const lx = 986, lw = 814; let y = 336;
  [["Температура под лапами сейчас.", "Собственная модель: солнечная радиация и ветер → нагрев покрытия, живой прогноз."],
   ["Окна для прогулки на 24 часа.", "Зелёные интервалы безопасны, красные — «лучше переждать»; напоминание в календарь."],
   ["Под вашу собаку.", "Пороги сдвигаются по размеру, шерсти, морде и возрасту — от −8 до +2 °C."],
   ["Зимний режим и карта площадок.", "Предупреждение о реагентах; 756 площадок для выгула в Москве."]].forEach(([lead, desc]) => {
    [COOL, COMFORT, ACCENT, COOL].forEach((c, j) => s.addShape(pres.shapes.OVAL, { x: X(lx + j * 26), y: X(y + 4 + [8, -4, -4, 8][j]), w: X(18), h: X(26), fill: { color: c }, line: { color: c, width: 0.25 } }));
    row(s, lead, desc, lx + 130, y, lw - 130, 130, { size: 27 }); y += 134;
  });
  pill(s, "Бесплатно", 110, 918, 170, 50, TEXT, BG);
  pill(s, "Без установки — открывается ссылкой", 294, 918, 490, 50, SURFACE, TEXT);
  pill(s, "Города России", 802, 918, 250, 50, SURFACE, TEXT);
  pill(s, "Круглый год: жара и реагенты", 1068, 918, 400, 50, SURFACE, TEXT);
}

// ---------- 4. Данные ----------
{
  const s = slide("bg_top.jpg", 4, "Проверили на 30 годах почасовых данных ERA5 (Москва, лето 1996–2025). Опасный нагрев бывает на 13,6 % летних дней, 95 % опасных часов — с 12:00 до 17:59, до 10:00 и после 20:00 за 30 лет не было ни одного. Поэтому продукт показывает не запрет, а окно для прогулки.");
  kicker(s, "ПРОВЕРЕНО ДАННЫМИ");
  title(s, "Опасно не «всё лето»,", "а в определённые часы");
  const cw = (1700 - 48) / 3;
  [["13,6 %", TEXT, "летних дней с опасным нагревом (в июле — 21 %)"], ["95 %", DANGER_T, "опасных часов приходятся на 12:00–17:59"], ["0", COMFORT_T, "опасных часов до 10:00 и после 20:00 за 30 лет"]].forEach(([num, c, d], i) => {
    const x = 110 + i * (cw + 24);
    card(s, x, 334, cw, 194, SURFACE, 28);
    text(s, num, x + 34, 356, cw - 68, 80, { font: BLACK, size: 80, color: c, lh: 1.0 });
    text(s, d, x + 34, 442, cw - 68, 70, { size: 26, lh: 1.16 });
  });
  text(s, "Дни с опасным нагревом, % дней месяца", 110, 546, 760, 36, { size: 28, bold: true });
  s.addChart(pres.charts.BAR, [{ name: "% дней", labels: ["май", "июнь", "июль", "август"], values: [3.5, 10.7, 19.0, 6.6] }], {
    x: X(110), y: X(582), w: X(760), h: X(360), barDir: "col", barGapWidthPct: 55,
    varyColors: true, chartColors: [COMFORT, ACCENT, DANGER, ACCENT],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontFace: BLACK, dataLabelFontSize: 15, dataLabelColor: TEXT, dataLabelFormatCode: "0.0",
    catAxisLabelFontFace: BODY_MED, catAxisLabelFontSize: 14, catAxisLabelColor: TEXT, catAxisLineShow: true, catAxisLineColor: LINE,
    valAxisHidden: true, valAxisMaxVal: 23, valGridLine: { style: "none" }, showLegend: false, chartArea: { fill: { color: BG }, border: { pt: 0, color: BG } },
  });
  text(s, "Где живут опасные часы в сутках", 910, 546, 790, 36, { size: 28, bold: true });
  const bx = 910, bw = 790, segs = [[2.4, ACCENT], [95.1, DANGER], [2.5, ACCENT]]; let sx = bx;
  segs.forEach(([v, c], i) => {
    const w = bw * v / 100; s.addShape(pres.shapes.RECTANGLE, { x: X(sx), y: X(612), w: X(w), h: X(80), fill: { color: c }, line: { color: c, width: 0.25 } });
    if (i === 1) text(s, "12:00 – 17:59 · 95,1 %", sx, 612, w, 80, { size: 34, bold: true, color: BG, align: "center", valign: "middle", font: BLACK });
    sx += w;
  });
  text(s, "10:00 · 2,4 %", bx, 702, 300, 30, { size: 24, color: MUTED });
  text(s, "18:00 – 19:59 · 2,5 %", bx + 490, 702, 300, 30, { size: 24, color: MUTED, align: "right" });
  card(s, bx, 752, bw, 150, SURFACE, 28);
  row(s, "Вывод для продукта:", "ценность не в запрете, а в окне для прогулки — и в предупреждении накануне жаркого дня.", bx + 32, 774, bw - 64, 110, { size: 27, muted: false });
  text(s, "Реанализ ERA5 (Open-Meteo), Москва, лето 1996–2025: 262 992 значений. Расчёт и графики — в ноутбуке Colab.", 910, 914, 790, 30, { size: 22, color: MUTED });
}

// ---------- 5. Аудитория и рынок ----------
{
  const s = slide("bg_tr.jpg", 5, "Аудитория: в Москве 1,2 млн домохозяйств с собаками (mos.ru); у 48 % владельцев питомцев собака, 24 % — малые породы (ВЦИОМ, 2025), они же самые чувствительные к жаре и холоду. География риска: на юге опасных часов в 5–7 раз больше, чем в Москве. Конкуренты — западные и без зимнего режима.");
  kicker(s, "АУДИТОРИЯ И РЫНОК");
  title(s, "Ядро аудитории", "совпадает с ядром проблемы");
  const lx = 110;
  [["1,2 млн", "домохозяйств с собаками в Москве"], ["48 %", "владельцев питомцев держат собаку"]].forEach(([num, d], i) => {
    const y = 336 + i * 150;
    text(s, num, lx, y, 420, 80, { font: BLACK, size: 76, lh: 1.0 });
    text(s, d, lx + 440, y + 14, 270, 90, { size: 25, color: MUTED, lh: 1.16 });
    hair(s, lx, y + 128, 700);
  });
  text(s, "24 %", lx, 636, 420, 80, { font: BLACK, size: 76, color: ACCENT, lh: 1.0 });
  text(s, "самые уязвимые — малые породы", lx + 440, 640, 270, 90, { size: 25, color: MUTED, lh: 1.16 });
  text(s, "Основной сегмент — горожане 25–45 лет в городах-миллионниках. Источники: mos.ru (1,2 млн домохозяйств, более 700 площадок для выгула); ВЦИОМ, 26.11.2025.", lx, 746, 700, 100, { size: 24, color: MUTED, lh: 1.26 });
  pill(s, "Старт: Москва", lx, 872, 220, 50, TEXT, BG);
  pill(s, "затем юг: там в 5–7 раз чаще", lx + 238, 872, 420, 50, SURFACE, TEXT);
  text(s, "Часов с опасным нагревом за лето (в среднем, 2016–2025)", 866, 336, 834, 36, { size: 28, bold: true });
  s.addChart(pres.charts.BAR, [{ name: "ч", labels: ["Краснодар", "Ростов-на-Дону", "Сочи", "Новосибирск", "Казань", "Екатеринбург", "Москва", "Санкт-Петербург"], values: [398, 345, 250, 78, 77, 62, 57, 24] }], {
    x: X(866), y: X(370), w: X(834), h: X(310), barDir: "bar", barGapWidthPct: 40,
    varyColors: true, chartColors: [DANGER, DANGER, DANGER, ACCENT, ACCENT, ACCENT, ACCENT, COMFORT],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontFace: BLACK, dataLabelFontSize: 12, dataLabelColor: TEXT, dataLabelFormatCode: "0",
    catAxisLabelFontFace: BODY_MED, catAxisLabelFontSize: 12, catAxisLabelColor: TEXT, catAxisLineShow: false,
    valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, chartArea: { fill: { color: BG }, border: { pt: 0, color: BG } },
  });
  text(s, "Конкуренты", 866, 696, 400, 34, { size: 28, bold: true });
  const cell = (t, o = {}) => ({ text: t, options: { fontFace: o.f || BODY, fontSize: o.s || 12.5, bold: !!o.b, color: o.c || TEXT, fill: { color: BG }, valign: "middle", margin: [3, 6, 3, 6] } });
  const none = { type: "none" }, bottom = { type: "solid", color: LINE, pt: 0.75 };
  s.addTable([
    [cell("КТО", { f: BODY_MED, s: 12, c: ACCENT }), cell("ГДЕ", { f: BODY_MED, s: 12, c: ACCENT }), cell("ЧЕГО НЕТ", { f: BODY_MED, s: 12, c: ACCENT })],
    [cell("Pawcast (weather.pet)"), cell("США"), cell("России и зимнего режима")],
    [cell("PawStomp, PawWalk"), cell("США, iOS"), cell("профиля собаки, зимы")],
    [cell("«Лапка», «АйЛапки»"), cell("Россия"), cell("не про выгул и погоду")],
    [cell("ЛапоГрадус", { b: true, c: ACCENT }), cell("Россия, веб", { b: true, c: ACCENT }), cell("— ниша свободна", { b: true, c: ACCENT })],
  ], { x: X(866), y: X(730), w: X(834), colW: [X(290), X(200), X(344)], border: [none, none, bottom, none] });
}

// ---------- 6. Бизнес-модель ----------
{
  const s = slide("bg_br.jpg", 6, "Бизнес-модель: владелец платит за удобство (149 ₽ в месяц), бизнес — за виджет и контакт с владельцем в момент заботы. К третьему году оценка — около 9,1 млн ₽ в год. Это оценка по размеру аудитории, не фактические продажи. Масштабирование дешёвое: открытые данные, статический сайт, без магазинов приложений.");
  kicker(s, "БИЗНЕС-МОДЕЛЬ");
  title(s, "Платит не владелец,", "а тот, кто рядом в момент заботы");
  const cols = [
    [COMFORT_T, "FREEMIUM", "«ЛапоГрадус Плюс»", "149 ₽", "/ мес", 250, "Несколько профилей собак, напоминания в нужное окно, история прогулок.", "3-й год (оценка): 60 тыс. активных в месяц · 4 % платящих · ≈ 4,3 млн ₽/год"],
    [COOL_T, "B2B-ВИДЖЕТ", "Ветклиники, зоомагазины, приюты", "4 990 ₽", "/ мес", 345, "Индекс «под лапами» на своём сайте с брендированием — полезный повод для коммуникации.", "3-й год (оценка): 60 клиентов · ≈ 3,6 млн ₽/год"],
    [ACCENT, "ПАРТНЁРСТВА", "Рекомендации в момент риска", "CPA", "", 0, "Обувь и воск для лап, защитные средства — когда хозяин уже думает о лапах.", "3-й год (оценка): ≈ 1,2 млн ₽/год"],
  ];
  cols.forEach(([c, kick, name, price, unit, ux, desc, est], i) => {
    const x = 110 + i * 580, w = 540;
    text(s, kick, x, 336, w, 30, { font: BODY_MED, size: 23, color: c, cs: 3 });
    text(s, name, x, 378, w, 80, { size: 32, bold: true, lh: 1.2 });
    text(s, price, x, 468, w, 70, { font: BLACK, size: 62, lh: 1.0, valign: "middle" });
    if (unit) text(s, unit, x + ux, 478, 120, 50, { font: MED, size: 30, color: MUTED, valign: "middle" });
    text(s, desc, x, 546, w, 120, { size: 26, color: MUTED, lh: 1.2 });
    text(s, est, x, 676, w, 110, { size: 26, lh: 1.2 });
    if (i) vhair(s, x - 20, 336, 450);
  });
  text(s, "≈ 9,1", 110, 800, 300, 100, { font: BLACK, size: 84, color: ACCENT, lh: 1.0 });
  text(s, "млн ₽ выручки к 3-му году", 110, 902, 560, 40, { size: 32, bold: true });
  text(s, "оценка, не реальные продажи", 110, 946, 560, 34, { size: 22, color: MUTED });
  card(s, 700, 790, 1000, 186, SURFACE, 28);
  row(s, "Почему дёшево масштабировать", "Открытые данные (Open-Meteo, OpenStreetMap) · статический сайт без серверов и ключей · не нужны магазины приложений. Основная затратная статья — калибровка модели и продвижение.", 732, 812, 936, 146, { size: 27 });
}

// ---------- 7. Статус и запрос ----------
{
  const s = slide("bg_tl.jpg", 7, "Статус и запрос: прототип, модель и анализ данных, айдентика и материалы уже есть. На год нужно 1,5 млн ₽: калибровка модели измерениями, PWA с push-напоминаниями, 20 городов и пилот с ветклиниками. Цель через год — 25 тыс. активных пользователей в месяц и ошибка модели меньше 3 °C.");
  kicker(s, "СТАТУС И ПЛАН");
  title(s, "Что уже есть —", "и что будет через год");
  text(s, "ГОТОВО", 110, 336, 400, 30, { font: BODY_MED, size: 23, color: COMFORT_T, cs: 3 });
  text(s, "ПЛАН НА 12 МЕСЯЦЕВ", 670, 336, 500, 30, { font: BODY_MED, size: 23, color: ACCENT, cs: 3 });
  let y = 380;
  [["Прототип:", "9 функций, проверен в браузере"], ["Модель и данные:", "анализ 30 лет в Colab"], ["Айдентика:", "ролик, подкаст, сайт"], ["Открытый код:", "GitHub, сайт на GitHub Pages"]].forEach(([lead, desc]) => { dot(s, 110, y + 7, COMFORT_T); row(s, lead, desc, 144, y, 486, 108, { size: 27 }); y += 108; });
  y = 380;
  [["Калибровка модели:", "измерения ИК-пирометром в 8 городах"], ["PWA и push-напоминания:", "«завтра жарко — гуляйте утром»"], ["Пилот B2B-виджета:", "с 5 ветклиниками"], ["20 городов:", "Москва, миллионники, юг"]].forEach(([lead, desc]) => { dot(s, 670, y + 7, ACCENT); row(s, lead, desc, 704, y, 486, 108, { size: 27 }); y += 108; });
  vhair(s, 630, 380, 430);
  card(s, 1210, 332, 490, 552, SURFACE2, 32);
  text(s, "ЗАПРОС", 1246, 360, 400, 30, { font: BODY_MED, size: 23, color: DANGER_T, cs: 3 });
  text(s, "1,5 млн ₽", 1246, 402, 420, 80, { font: BLACK, size: 56, lh: 1.0 });
  text(s, "на 12 месяцев (оценка бюджета)", 1246, 486, 420, 34, { size: 24, color: MUTED });
  text(s, "Калибровка — 0,4 млн ₽\nРазработка PWA — 0,7 млн ₽\nПродвижение — 0,3 млн ₽\nРезерв — 0,1 млн ₽", 1246, 544, 420, 180, { size: 26, lh: 1.15 });
  row(s, "Через год:", "25 тыс. активных в месяц в Москве · 5 B2B-клиентов · ошибка модели меньше 3 °C", 1246, 736, 420, 140, { size: 25 });
  text(s, "Проверь градус перед прогулкой", 110, 912, 1100, 70, { font: BLACK, size: 44, lh: 1.0 });
  // адрес на GitHub Pages длиннее бывшей заглушки — плашка шире, кегль меньше, чтобы строка не переносилась
  pill(s, SITE, 1160, 908, 540, 56, TEXT, BG, { size: 20, font: BLACK });
}

pres.writeFile({ fileName: OUT }).then((f) => console.log("saved", f));
