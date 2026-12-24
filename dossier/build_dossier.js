"use strict";
/*
 * Сборка Word-досье проекта «ЛапоГрадус» (пункт 12 экзамена).
 *
 * Досье собирается из документов репозитория (Markdown) и скриншотов, чтобы цифры и формулировки
 * в нём не расходились с материалами. Из корня проекта:
 *   NODE_PATH=<папка tools>/node_modules node dossier/build_dossier.js
 * После сборки обязательны три шага (скрипты навыка docx):
 *   add_toc_placeholders.py --auto  →  fix_footer_fields.py  →  postcheck.py
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const sizeOf = require("image-size");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Header, Footer, Tab,
  PageNumber, NumberFormat, AlignmentType, HeadingLevel, WidthType, BorderStyle, ShadingType,
  TableLayoutType, ExternalHyperlink, LevelFormat, TableOfContents, TabStopType, SectionType,
  VerticalAlign, UnderlineType,
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const BUILD = path.join(__dirname, ".build");
const OUT = path.join(__dirname, "ЛапоГрадус_досье_Bределев_БА-27-2.docx");

// ── Ссылки и состояние работ ──────────────────────────────────────────────────────────────────
const SITE = "https://temooochka.github.io/lapogradus";
const REPO = "https://github.com/Temooochka/lapogradus";
const LINKS = {
  site: SITE + "/",
  repo: REPO,
  notebook: "https://colab.research.google.com/drive/1WSAwVaIs0CsEbxNWQ2gFwNY8nX7dOQKx",
  video: SITE + "/video/lapogradus_ad.mp4",
  podcast: SITE + "/podcast/lapogradus_podcast.mp3",
  deck: SITE + "/presentation/lapogradus_investor_deck.pdf",
};
// Пункты, которые закрываются в аккаунтах (Suno, Napkin.ai, Яндекс Диск), берут ссылки и списки скриншотов
// из dossier/local_data.json. Файл в репозиторий не попадает: по ссылкам видно имя аккаунта автора.
// Пока пункта нет в файле, он описан честным «выполняется».
const LOCAL_PATH = path.join(__dirname, "local_data.json");
const LOCAL = fs.existsSync(LOCAL_PATH) ? JSON.parse(fs.readFileSync(LOCAL_PATH, "utf8")) : {};
const pick = (defaults, key) => Object.assign({}, defaults, LOCAL[key] || {});
const SUNO = pick({ done: false, link: "", chosen: "", tracks: [], shots: [], captions: {} }, "SUNO");
const NAPKIN = pick({ done: false, link: "", exportFile: "", shots: [], captions: {} }, "NAPKIN");
const DISK = pick({ done: false, link: "", tree: [], shots: [], captions: {} }, "DISK");

// Тексты карточек для этих пунктов — здесь: они не содержат личных данных и видны в репозитории.
const SUNO_TEXT = {
  prompt: "Задание агенту: «Suno: жанр, настроение, ЦА; текст; создать композицию; выбрать версию и обосновать; сохранить ссылку».\nВ Suno (режим Custom): поле Lyrics — текст джингла; поле Style of Music — промпты стиля A и B; поле Title — «ЛапоГрадус — джингл, версия A» и «…версия B». Текст и промпты — в документе ниже.",
  result: "Сгенерированы две версии по одному тексту: четыре полных трека (модель V6-MINI) и четыре коротких превью по 33–49 секунд (модель V6.1; полная версия — только на платном плане, превью в выборе не участвовали). Выбран трек A-2 (2:24). Файл MP3 получить не удалось: на бесплатном плане лимит скачиваний — 0; композиция передана ссылкой, платный план и пакеты скачиваний не покупались.\nСсылки на страницы треков есть в этом разделе и в папке передачи; в репозиторий они не выкладывались — на странице трека видно имя аккаунта автора.",
  edits: "Текст, стили и выбор версии готовил агент по поручению автора; автор их не редактировал. Агент не слышит звук, поэтому выбор сделан по описаниям, которые Suno сам присвоил трекам, и по критериям задания (темп, характер вокала, настроение). Проверка на слух остаётся за автором — ссылки на все четыре трека переданы.",
  why: "Критерии взяты из задания (документ ниже, раздел 1): темп около 100 BPM, «тёплое, дружелюбное, немного юмора», укулеле, хлопки и свист, название в припеве. **Выбран трек A-2.** У него тот же темп и та же инструментовка, что у A-1, но вокал мягче («лёгкий, воздушный» против «грубого, напряжённого верхнего регистра»), а фраза припева с названием удвоена — для джингла это главное. Версия B вышла спокойнее и «взрослее»: 92 BPM, lo-fi, «расслабленный пульс» — как рекламный крючок она слабее. Сравнение всех четырёх треков по описаниям Suno — в таблице раздела 4 документа ниже.",
  limits: "В Suno на бесплатном плане не было ни одного скачивания: MP3-файл джингла получить нельзя, композиция передана ссылкой, а в ролике и подкасте осталась музыка, синтезированная кодом. Версию джингла агент выбрал по описаниям Suno, без прослушивания.",
};
const NAPKIN_TEXT = {
  prompt: "Задание агенту: «Инфографика или схема в айдентике проекта: конкретная мысль, корректно». В Napkin выбран режим «Visuals → By pasting my text» и вставлен текст из `docs/napkin_brief.md` (пять шагов: данные → модель «под лапами» → индекс для лап → профиль собаки → окно для прогулки). Промпт — это и есть вставленный текст, отдельных запросов генератору не было. Затем вручную: тип схемы из предложенных Napkin, цвета фона и элементов (шестнадцатеричные коды бренда), цвет столбиков, шрифты.",
  result: "Схема «Как работает ЛапоГрадус» в виде пяти дорожных знаков: у каждого шага — знак с пиктограммой, название и пояснение. Цвета — фирменные: фон «асфальт» #141A26, знаки «подушечка» #FFF6EA, текст «бетон» #2A3140, столбики «янтарь» #FFB020. Шрифты — тоже фирменные: заголовок Unbounded (500), названия шагов Onest SemiBold (600), пояснения Onest Regular; оба добавлены в Napkin из Google Fonts. Экспорт — файл `img/napkin_infographic.png` (3382×1912 px; в папке передачи и в репозитории). Страница схемы открывается без входа в аккаунт — проверено в отдельном чистом профиле браузера.",
  edits: "Текст, выбор типа схемы, цвета и шрифты — агент по поручению автора; автор не редактировал. Правки по ходу работы: (1) первый автоматический вариант (абстрактные столбики без подписей) заменён на «дорожные знаки» из подсказок Napkin; (2) после смены фона на «асфальт» знаки остались чёрными и заголовок пропал — перекрашены все три цвета элементов; (3) готовых фирменных цветов в палитре Napkin нет, каждый цвет введён кодом через «Custom colors»; (4) шрифты Unbounded и Onest добавлены в панели Fonts из Google Fonts и применены к заголовку, названиям и пояснениям.",
  limits: "Пиктограммы на знаках Napkin придумал сам — они условные (на знаке «Пороги собаки» — цифра с отпечатком лапы); заменить их фирменным знаком не получилось: способа вставить своё изображение агент в редакторе не нашёл. В углу экспорта осталась небольшая подпись «Made with Napkin» — переключатель «Napkin logo» переводили в Off, подпись не исчезла. Сам документ в Napkin остался с названием «Untitled»: переименовать в интерфейсе не удалось. В файл встроена техническая метка происхождения (C2PA) о том, что изображение создано в Napkin AI.",
};

const DISK_TEXT = {
  result: "На Диске автора в корне создана папка «Бределев Артём Денисович» с десятью разделами и файлом-описанием — структура в таблице ниже. Загружены все итоговые материалы (64 файла), включая это досье. Доступ включён в режиме «Просмотр»: папку можно открыть по ссылке, изменять её нельзя.",
  edits: "Структуру папки, имена файлов и загрузку делал агент по поручению автора; автор не редактировал. Окно загрузки Диска принимает только файлы, поэтому вложенных папок нет: внутри разделов файлы различаются понятными префиксами (logotip_, znak_, shrift_, skrinshot_, grafik_). Имена, важные для запуска, оставлены как в проекте (сайт, ноутбук, презентация, ролик, подкаст).",
  note: "**Что проверено (24.12.2026, вечер).**\n1. Режим ссылки — «Просмотр»: «просматривать смогут все, у кого есть ссылка» (скриншот ниже).\n2. Без входа в аккаунт. Ссылка открыта в окне инкогнито (в этом окне выполнен вход только в Google, к Диску он отношения не имеет) и в отдельном чистом профиле браузера. В обоих случаях Диск показывает форму входа Яндекс ID вместо содержимого папки; прямой запрос без cookies перенаправляется на страницу авторизации.\n3. Публичный API Яндекс Диска. Запрос без cookies и без токена возвращает папку, её имя и список из девяти разделов и файла-описания — папка опубликована, ссылка публичная.\n\n**Вывод.** Ссылка настроена верно, но веб-интерфейс Диска на момент проверки пускает на страницу папки только после входа в любой аккаунт Яндекс. Преподавателю нужно открыть ссылку, войдя в свой аккаунт. Запасной путь без входа — сайт проекта на GitHub Pages (ссылки в начале досье): там в открытом доступе лежат ролик, презентация (PDF), подкаст, ноутбук, материалы айдентики и документация.",
};

// ── Палитра и шрифты бренда (brand/tokens.json) ─────────────────────────────────────────────
const C = {
  asphalt: "141A26", concrete: "2A3140", cream: "FFF6EA", sand: "F2E6D4",
  cool: "2F80ED", comfort: "27C281", caution: "FFB020", danger: "FF4D4D",
  body: "1C2230", muted: "5F6875", line: "D6DBE3", soft: "FAF4EC", code: "F3F5F8",
  coverSub: "C9D0DA", coverMeta: "AEB6C2", coverFoot: "8C949F", white: "FFFFFF",
};
const F = { body: "Onest", semi: "Onest SemiBold", head: "Unbounded Medium", black: "Unbounded Black", mono: "Consolas" };

const PAGE = { width: 11906, height: 16838 };            // A4
const MARGIN = { top: 1417, bottom: 1417, left: 1701, right: 1417 };
const TEXT_W = PAGE.width - MARGIN.left - MARGIN.right;  // ширина полосы набора, twips
const MAX_IMG_W = Math.floor(TEXT_W / 15) - 6;           // предел рисунка по ширине, px (96 dpi)
const MAX_IMG_H = 560;                                   // и по высоте — остаётся место подписи и заголовку

// ── Обложка: расчёт по рецепту R1 ────────────────────────────────────────────────────────────
const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const charsPerLine = (pt) => Math.floor(maxWidthTwips / (pt * 20));
  let titlePt = preferredPt, lines;
  while (titlePt >= minPt) {
    const cpl = charsPerLine(titlePt);
    if (cpl < 2) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) { lines = splitTitleLines(title, charsPerLine(minPt)); titlePt = minPt; }
  return { titlePt, titleLines: lines };
}

function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([..."，。、；：！？", ..."的与和及之在于为", ..."-_—–·/", ..." \t"]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) lines[lines.length - 2] += lines.pop();
  return lines;
}

function calcCoverSpacing(p) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false,
    metaLineCount = 0, fixedHeight = 800, pageHeight = PAGE.height, marginTop = 0, marginBottom = 0 } = p;
  const usable = pageHeight - marginTop - marginBottom - 1200; // 1200 — запас на разницу двигателей
  const content = titleLineCount * (titlePt * 23 + 200) + (hasSubtitle ? 12 * 23 + 600 : 0) +
    (hasEnglishLabel ? 9 * 23 + 600 : 0) + metaLineCount * (10 * 23 + 100) + fixedHeight + 3 * 300;
  const safe = Math.max(usable - content, 400);
  const rawTop = Math.floor(safe * 0.45), rawBottom = Math.floor(safe * 0.45);
  const bottomSpacing = Math.max(rawBottom, 800);
  const topSpacing = Math.max(rawTop - Math.max(0, 800 - rawBottom), 400);
  return { topSpacing, midSpacing: Math.max(safe - topSpacing - bottomSpacing, 0), bottomSpacing };
}

// ── Текст, ссылки, формулы ───────────────────────────────────────────────────────────────────
let ctx = { base: ROOT, baseRel: "" }; // контекст текущего документа: откуда брать картинки и как раскрывать ссылки

const run = (text, o = {}) => new TextRun({
  text, size: o.size ?? 22, color: o.color ?? C.body, font: o.font ?? F.body,
  bold: o.bold ?? false, italics: o.italics ?? false,
  ...(o.sub ? { subScript: true } : {}), ...(o.sup ? { superScript: true } : {}),
  ...(o.underline ? { underline: { type: UnderlineType.SINGLE } } : {}),
  ...(o.fill ? { shading: { type: ShadingType.CLEAR, fill: o.fill } } : {}),
  ...(o.spacing ? { characterSpacing: o.spacing } : {}),
});

function resolveLink(url) {
  // относительные ссылки внутри репозитория ведём на публикацию на GitHub, якоря — простым текстом
  if (/^(https?:|mailto:)/.test(url)) return url;
  if (url.startsWith("#")) return null;
  const rel = path.posix.normalize(path.posix.join(ctx.baseRel, url.split("#")[0]));
  return `${REPO}/blob/main/${rel}`;
}

const link = (url, text, st = {}) => new ExternalHyperlink({
  link: url, children: [run(text, { ...st, color: C.cool, underline: true })],
});

const GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", zeta: "ζ", eta: "η",
  theta: "θ", lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω" };
const CMD = { cdot: "·", times: "×", pm: "±", le: "≤", leq: "≤", ge: "≥", geq: "≥", neq: "≠", approx: "≈",
  max: "max", min: "min", ln: "ln", exp: "exp", ";": " ", ",": " ", quad: " ", left: "", right: "" };

// мини-разбор формулы LaTeX: команды → текст, _ и ^ → нижние и верхние индексы
function latexSegs(src, script = {}) {
  const segs = [];
  let buf = "", i = 0;
  const flush = () => { if (buf) { segs.push({ t: buf, ...script }); buf = ""; } };
  const group = () => {
    while (src[i] === " ") i++;
    if (src[i] === "{") {
      let d = 0, j = i;
      for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; }
      const inner = src.slice(i + 1, j); i = j + 1; return inner;
    }
    if (src[i] === "\\") { const m = /^\\[a-zA-Z]+|\\./.exec(src.slice(i)); i += m[0].length; return m[0]; }
    return src[i++];
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\\") {
      flush();
      const m = /^\\([a-zA-Z]+|.)/.exec(src.slice(i));
      let name = m[1], tail = ""; i += m[0].length;
      // команда слеплена с текстом (\DeltaT): берём известную часть, остаток — обычные буквы
      if (!(name in GREEK) && !(name in CMD)) {
        for (let k = name.length - 1; k > 0; k--) {
          if (name.slice(0, k) in GREEK || name.slice(0, k) in CMD) { tail = name.slice(k); name = name.slice(0, k); break; }
        }
      }
      if (name === "text" || name === "mathrm" || name === "operatorname") buf += group();
      else if (name === "frac") {
        const a = group(), b = group();
        const plain = (t) => /^[\w\s.,+−-]+$/.test(t.trim());
        if (/^[\w.]+$/.test(a.trim())) segs.push({ t: a.trim(), ...script }); else segs.push(...latexSegs(a, script));
        segs.push({ t: " / ", ...script });
        if (!plain(b)) segs.push({ t: "(", ...script });
        segs.push(...latexSegs(b, script));
        if (!plain(b)) segs.push({ t: ")", ...script });
      } else if (name in GREEK) buf += GREEK[name];
      else if (name in CMD) buf += CMD[name];
      buf += tail;
      continue;
    }
    if (ch === "_" || ch === "^") {
      flush();
      i++;
      const g = group();
      segs.push(...latexSegs(g, { ...script, [ch === "_" ? "sub" : "sup"]: true }));
      continue;
    }
    if (ch === "{" || ch === "}") { i++; continue; }
    buf += ch === "-" ? "−" : ch;
    i++;
  }
  flush();
  return segs;
}

const RE = {
  code: /`([^`\n]+)`/,
  bold: /\*\*([^*\n]+?)\*\*/,
  ital: /\*([^*\s][^*\n]*?)\*(?!\*)/,
  link: /\[([^\]\n]+)\]\(([^)\s]+)\)/,
  math: /\$([^$\n]+)\$/,
  url: /https?:\/\/[^\s<>()«»"]+/,
};

function inlineRuns(src, st = {}) {
  const out = [];
  let s = String(src);
  for (let guard = 0; s.length && guard < 5000; guard++) {
    let best = null;
    for (const [kind, re] of Object.entries(RE)) {
      const m = re.exec(s);
      if (m && (best === null || m.index < best.m.index || (m.index === best.m.index && kind === "bold"))) best = { kind, m };
    }
    if (!best) { out.push(run(s, st)); break; }
    if (best.m.index > 0) out.push(run(s.slice(0, best.m.index), st));
    const m = best.m;
    s = s.slice(m.index + m[0].length);
    switch (best.kind) {
      case "code": out.push(run(m[1], { ...st, font: F.mono, size: (st.size ?? 22) - 2, color: C.asphalt, fill: C.sand })); break;
      case "bold": out.push(...inlineRuns(m[1], { ...st, bold: true })); break;
      case "ital": out.push(...inlineRuns(m[1], { ...st, italics: true })); break;
      case "link": {
        const url = resolveLink(m[2]);
        if (url) out.push(link(url, m[1], st)); else out.push(run(m[1], st));
        break;
      }
      case "math": out.push(...latexSegs(m[1]).map(g => run(g.t, { ...st, sub: g.sub, sup: g.sup }))); break;
      default: {
        let u = m[0], tail = "";
        const tm = /[.,;:]$/.exec(u);
        if (tm) { tail = tm[0]; u = u.slice(0, -1); }
        out.push(link(u, u, st));
        if (tail) out.push(run(tail, st));
      }
    }
  }
  return out;
}

// ── Блоки: абзацы, заголовки, таблицы, списки, код, рисунки ────────────────────────────────
const P = (children, o = {}) => new Paragraph({
  alignment: o.align ?? AlignmentType.LEFT,
  spacing: { before: o.before ?? 0, after: o.after ?? 140, line: o.line ?? 312 },
  ...(o.indent ? { indent: o.indent } : {}),
  keepNext: o.keepNext ?? false, keepLines: true,
  ...(o.border ? { border: o.border } : {}),
  ...(o.shading ? { shading: { type: ShadingType.CLEAR, fill: o.shading } } : {}),
  ...(o.pageBreak ? { pageBreakBefore: true } : {}),
  children: Array.isArray(children) ? children : [children],
});
const mdP = (text, o = {}) => { const p = P(inlineRuns(text, o.run), o); p.__md = text; return p; };
const spacer = () => new Paragraph({ spacing: { before: 0, after: 0, line: 200 }, children: [] });

function heading(text, level, o = {}) {
  const map = {
    1: { h: HeadingLevel.HEADING_1, size: 30, font: F.head, color: C.asphalt, before: 0, after: 260, line: 380,
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: C.caution, space: 6 } } },
    2: { h: HeadingLevel.HEADING_2, size: 26, font: F.semi, color: C.asphalt, before: 360, after: 120, line: 340 },
    3: { h: HeadingLevel.HEADING_3, size: 23, font: F.semi, color: C.concrete, before: 260, after: 80, line: 320 },
    4: { h: HeadingLevel.HEADING_4, size: 22, font: F.semi, color: C.body, before: 220, after: 60, line: 320 },
  }[level];
  return new Paragraph({
    heading: map.h, keepNext: true, keepLines: true, ...(o.pageBreak ? { pageBreakBefore: true } : {}),
    ...(map.border ? { border: map.border } : {}),
    spacing: { before: map.before, after: map.after, line: map.line },
    children: inlineRuns(text, { size: map.size, font: map.font, color: map.color, bold: true }),
  });
}
const h1 = (text, first = false) => heading(text, 1, { pageBreak: !first });
const h2 = (text) => heading(text, 2);
const h3 = (text) => heading(text, 3);

const numbering = {
  config: [{
    reference: "bul",
    levels: [
      { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } },
      { level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 283 } } } },
    ],
  }],
};
let olCount = 0;
function olRef() { // у каждого нумерованного списка своя нумерация — начинается с 1
  const reference = `ol-${++olCount}`;
  numbering.config.push({
    reference,
    levels: [
      { level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } },
      { level: 1, format: LevelFormat.DECIMAL, text: "%2)", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 340 } } } },
    ],
  });
  return reference;
}
const listItem = (text, reference, level) => new Paragraph({
  numbering: { reference, level }, spacing: { after: 60, line: 312 }, keepLines: true, children: inlineRuns(text),
});

function codeBlock(text) {
  const lines = text.split("\n");
  return lines.map((l, i) => new Paragraph({
    spacing: { before: i === 0 ? 120 : 0, after: i === lines.length - 1 ? 220 : 0, line: 250 },
    indent: { left: 160, right: 160 },
    shading: { type: ShadingType.CLEAR, fill: C.code },
    border: { left: { style: BorderStyle.SINGLE, size: 12, color: C.concrete, space: 6 } },
    children: [run(l.length ? l : " ", { font: F.mono, size: 17, color: C.asphalt })],
  }));
}

const TBORD = {
  top: { style: BorderStyle.SINGLE, size: 4, color: C.line }, bottom: { style: BorderStyle.SINGLE, size: 4, color: C.line },
  left: { style: BorderStyle.SINGLE, size: 4, color: C.line }, right: { style: BorderStyle.SINGLE, size: 4, color: C.line },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: C.line },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: C.line },
};

function dataTable(rowsIn, opts = {}) {
  const rows = rowsIn.map(r => r.map(c => String(c ?? "")));
  const n = Math.max(...rows.map(r => r.length));
  const hasHead = opts.head !== false;
  const size = n >= 5 ? 17 : n === 4 ? 18 : n === 3 ? 19 : 20;
  // ширины колонок — по медианной длине текста, но не уже заголовка: короткие колонки узкие, длинные — широкие
  const med = Array.from({ length: n }, (_, c) => {
    const a = rows.slice(hasHead ? 1 : 0).map(r => r[c].replace(/[`*#]/g, "").length).sort((x, y) => x - y);
    return a.length ? a[Math.floor((a.length - 1) / 2)] : 1;
  });
  // колонка не уже заголовка и не уже самого длинного короткого значения — чтобы «Выполняется» не рвалось
  const minPct = Array.from({ length: n }, (_, c) => Math.ceil((Math.max(hasHead ? rows[0][c].length : 2, ...rows.map(r => Math.min(r[c].length, 14))) * 100 + 300) / TEXT_W * 100));
  const w = med.map(x => Math.min(Math.max(x, 6), 46));
  const sum = w.reduce((a, b) => a + b, 0);
  const pct = w.map((x, c) => Math.max(Math.round(x / sum * 100), minPct[c]));
  let diff = pct.reduce((a, b) => a + b, 0) - 100;
  while (diff !== 0) { // сумму приводим к 100 % за счёт самой широкой колонки
    const i = pct.indexOf(Math.max(...pct));
    pct[i] -= diff; diff = 0;
  }
  const cell = (text, c, isHead, ri) => new TableCell({
    width: { size: pct[c], type: WidthType.PERCENTAGE },
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    verticalAlign: VerticalAlign.TOP,
    shading: { type: ShadingType.CLEAR, fill: isHead ? C.sand : ri % 2 ? C.cream : C.white },
    children: text.split("\n").map(t => new Paragraph({
      spacing: { after: 0, line: 262 }, children: inlineRuns(t, { size, bold: isHead, color: isHead ? C.asphalt : C.body }),
    })),
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: TBORD,
    rows: rows.map((r, ri) => {
      const isHead = hasHead && ri === 0;
      return new TableRow({
        tableHeader: isHead, cantSplit: !r.some(t => t.length > 420),
        children: Array.from({ length: n }, (_, c) => cell(r[c] ?? "", c, isHead, ri)),
      });
    }),
  });
}

function parseRows(lines) {
  const rows = lines.map(l => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim()));
  if (rows.length > 1 && rows[1].every(c => /^:?-{2,}:?$/.test(c))) rows.splice(1, 1);
  return rows;
}

// карточка инструмента: «название | промпты | результат | правки автора»
function card(rows) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: TBORD,
    rows: rows.map(([label, text]) => new TableRow({
      cantSplit: text.length < 900,
      children: [
        new TableCell({
          width: { size: 23, type: WidthType.PERCENTAGE }, margins: { top: 90, bottom: 90, left: 120, right: 120 },
          verticalAlign: VerticalAlign.TOP, shading: { type: ShadingType.CLEAR, fill: C.sand },
          children: [new Paragraph({ spacing: { after: 0, line: 270 }, children: [run(label, { size: 20, bold: true, color: C.asphalt })] })],
        }),
        new TableCell({
          width: { size: 77, type: WidthType.PERCENTAGE }, margins: { top: 90, bottom: 90, left: 130, right: 130 },
          verticalAlign: VerticalAlign.TOP,
          children: text.split("\n").map(t => new Paragraph({ spacing: { after: 80, line: 276 }, children: inlineRuns(t, { size: 20 }) })),
        }),
      ],
    })),
  });
}

// ── Рисунки ──────────────────────────────────────────────────────────────────────────────────
let figNo = 0;
function prepImage(file) {
  const src = fs.statSync(file);
  const dim = sizeOf(fs.readFileSync(file));
  const photo = /\/screenshots\/(video|proto|zcode)\//.test(file) || /brand\/(poster|key-visual|identity-sheet)/.test(file);
  const big = dim.width > 1500 || dim.height > 1500 || src.size > 700_000;
  if (!big) return { buf: fs.readFileSync(file), width: dim.width, height: dim.height, ext: path.extname(file).slice(1) === "jpg" ? "jpg" : "png" };
  // большие картинки пересоздаём в уменьшенном виде во временной папке, чтобы файл досье не раздувался
  const dir = path.join(BUILD, "img");
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, path.basename(file, path.extname(file)) + (photo ? ".jpg" : ".png"));
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < src.mtimeMs) {
    const args = ["-Z", "1600", ...(photo ? ["-s", "format", "jpeg", "-s", "formatOptions", "86"] : []), file, "--out", out];
    execFileSync("sips", args, { stdio: "ignore" });
  }
  const d2 = sizeOf(fs.readFileSync(out));
  return { buf: fs.readFileSync(out), width: d2.width, height: d2.height, ext: photo ? "jpg" : "png" };
}

function figure(file, caption, opts = {}) {
  const p = prepImage(path.resolve(file));
  const scale = Math.min(1, (opts.maxW ?? MAX_IMG_W) / p.width, (opts.maxH ?? MAX_IMG_H) / p.height);
  const w = Math.round(p.width * scale), h = Math.round(p.height * scale);
  figNo += 1;
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 },
      children: [new ImageRun({ data: p.buf, transformation: { width: w, height: h }, type: p.ext })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 240 },
      children: [run(`Рис. ${figNo}. ${caption}`, { size: 18, italics: true, color: C.muted })],
    }),
  ];
}
const figs = (files, caption) => files.flatMap(f => figure(f, typeof caption === "function" ? caption(f) : caption));
const shot = (dir, name) => path.join(ROOT, "dossier", "screenshots", dir, name);

function prepMark() { // знак (лапа) для обложки — вырезаем из горизонтального логотипа
  const src = path.join(ROOT, "brand", "logo-horizontal-light.png");
  fs.mkdirSync(BUILD, { recursive: true });
  const out = path.join(BUILD, "mark.png");
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
    execFileSync("sips", ["-c", "270", "270", "--cropOffset", "126", "257", src, "--out", out], { stdio: "ignore" });
  }
  const d = sizeOf(fs.readFileSync(out));
  return { buf: fs.readFileSync(out), width: d.width, height: d.height };
}

// ── Markdown → блоки документа ───────────────────────────────────────────────────────────────
function mdToBlocks(md, c = {}) {
  ctx = { base: c.base ?? ROOT, baseRel: c.baseRel ?? "" };
  const L = String(md).replace(/\r/g, "").split("\n");
  const out = [];
  let para = [], list = null, item = null;
  const flush = () => { if (para.length) { out.push(mdP(para.join(" "))); para = []; } };
  const endList = () => { list = null; item = null; };
  const isItem = (s) => /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(s);

  for (let i = 0; i < L.length; i++) {
    const line = L[i];
    if (/^```/.test(line)) {
      flush(); endList();
      const buf = [];
      while (i + 1 < L.length && !/^```/.test(L[i + 1])) buf.push(L[++i]);
      i++;
      out.push(...codeBlock(buf.join("\n")));
      continue;
    }
    if (!line.trim()) { flush(); endList(); continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*?)\s*$/.exec(line))) {
      flush(); endList();
      const lvl = m[1].length;
      let text = m[2].replace(/\s+#+$/, "");
      if (lvl === 1) { if (c.h1 === "h1") out.push(heading(text, 1)); continue; } // заголовок самого документа не переносим
      if (c.stripNumbers && lvl >= 2) text = text.replace(/^\d+[a-z]?\s*[.)·:–—-]+\s*/, "");
      out.push(heading(text, Math.min(lvl + 1, 4)));
      continue;
    }
    if ((m = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line.trim()))) {
      flush(); endList();
      const file = path.resolve(c.base ?? ROOT, m[2]);
      if (fs.existsSync(file)) out.push(...figure(file, m[1] || path.basename(file)));
      continue;
    }
    if (line.trim().startsWith("|")) {
      flush(); endList();
      const rows = [];
      while (i < L.length && L[i].trim().startsWith("|")) rows.push(L[i++].trim());
      i--;
      const prev = out[out.length - 1]; // короткий абзац перед таблицей — её подзаголовок, не отрываем
      if (prev && prev.__md !== undefined && prev.__md.length < 180 && !/[.!?]$/.test(prev.__md)) {
        out[out.length - 1] = mdP(prev.__md, { keepNext: true, after: 80 });
      }
      out.push(dataTable(parseRows(rows)), spacer());
      continue;
    }
    if (/^>/.test(line)) {
      flush(); endList();
      const buf = [];
      while (i < L.length && /^>/.test(L[i])) buf.push(L[i++].replace(/^>\s?/, ""));
      i--;
      out.push(P(inlineRuns(buf.join(" ")), {
        indent: { left: 420, right: 300 }, before: 120, after: 220, shading: C.soft,
        border: { left: { style: BorderStyle.SINGLE, size: 18, color: C.caution, space: 10 } },
      }));
      continue;
    }
    if ((m = isItem(line))) {
      flush();
      const ordered = /^\d/.test(m[2]);
      const level = m[1].length >= 2 ? 1 : 0;
      if (!list) list = { ordered, reference: ordered ? olRef() : "bul" };
      const reference = ordered ? list.reference : "bul";
      out.push(listItem(m[3], reference, level));
      item = { idx: out.length - 1, text: m[3], reference, level };
      continue;
    }
    if (list && item && /^\s{2,}\S/.test(line)) { // перенос пункта списка на следующей строке
      item.text += " " + line.trim();
      out[item.idx] = listItem(item.text, item.reference, item.level);
      continue;
    }
    endList();
    para.push(line.trim());
  }
  flush();
  ctx = { base: ROOT, baseRel: "" };
  return out;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");
const embed = (rel, o = {}) => mdToBlocks(read(rel), { base: path.dirname(path.join(ROOT, rel)), baseRel: path.dirname(rel), stripNumbers: true, ...o });

// ── Обложка (R1: тёмный фон, выключка влево, одна таблица-обёртка на всю страницу) ──────────
function coverChildren() {
  const padL = 1200, padR = 800;
  const title = "ЛапоГрадус";
  const subtitle = "Досье проекта: от идеи и исследования данных — до прототипа, айдентики и материалов для инвестора";
  const metaLines = [
    "Автор: Бределев Артём Денисович, группа БА-27-2",
    "Экзамен по курсу «Цифровой интеллект» · 24 декабря 2026 г.",
    "Сайт: temooochka.github.io/lapogradus",
    "Код: github.com/Temooochka/lapogradus",
  ];
  const { titlePt, titleLines } = calcTitleLayout(title, PAGE.width - padL - padR - 300, 40, 24);
  const titleSize = titlePt * 2;
  const mark = prepMark();
  const markW = 120, markH = Math.round(markW * mark.height / mark.width);
  const sp = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt, hasSubtitle: true, hasEnglishLabel: true,
    metaLineCount: metaLines.length, fixedHeight: 400 + markH * 15 + 300,
  });
  const ch = [];
  ch.push(new Paragraph({ spacing: { before: sp.topSpacing } }));
  ch.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 460 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: C.caution, space: 8 } },
    children: [run("PROJECT DOSSIER", { size: 18, color: C.caution, font: F.head, spacing: 60 })],
  }));
  ch.push(new Paragraph({
    indent: { left: padL }, spacing: { after: 320 },
    children: [new ImageRun({ data: mark.buf, transformation: { width: markW, height: markH }, type: "png" })],
  }));
  titleLines.forEach((line, i) => {
    // в названии слово «Градус» — янтарным, как в логотипе
    const parts = titleLines.length === 1 ? [["Лапо", C.cream], ["Градус", C.caution]] : [[line, C.cream]];
    ch.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 320, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: parts.map(([t, c]) => run(t, { size: titleSize, color: c, font: F.black })),
    }));
  });
  ch.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 900, line: 340 },
    children: [run(subtitle, { size: 24, color: C.coverSub })],
  }));
  for (const line of metaLines) {
    ch.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 120 },
      border: { left: { style: BorderStyle.SINGLE, size: 8, color: C.caution, space: 12 } },
      children: [run(line, { size: 22, color: C.coverMeta })],
    }));
  }
  ch.push(new Paragraph({ spacing: { before: sp.bottomSpacing } }));
  ch.push(new Paragraph({
    indent: { left: padL, right: padR }, tabStops: [{ type: TabStopType.RIGHT, position: PAGE.width - padL - padR }],
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: C.caution, space: 8 } }, spacing: { before: 200 },
    children: [run("Экзаменационная работа", { size: 16, color: C.coverFoot }), new TextRun({ children: [new Tab()] }),
      run("2026", { size: 16, color: C.coverFoot })],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: allNoBorders,
    rows: [new TableRow({
      height: { value: PAGE.height, rule: "exact" },
      children: [new TableCell({ shading: { type: ShadingType.CLEAR, fill: C.asphalt }, borders: noBorders, children: ch })],
    })],
  })];
}

// ── Колонтитулы ──────────────────────────────────────────────────────────────────────────────
const pageFooter = () => new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: C.muted, font: F.body })],
  })],
});
const pageHeader = () => new Header({
  children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }], spacing: { after: 0 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.line, space: 4 } },
    children: [run("ЛапоГрадус · Досье проекта", { size: 16, color: C.muted }), new TextRun({ children: [new Tab()] }),
      run("Бределев А. Д. · БА-27-2", { size: 16, color: C.muted })],
  })],
});

// ── Разделы досье ────────────────────────────────────────────────────────────────────────────
const linkLine = (label, url) => P([run(label + ": ", { bold: true }), link(url, url)], { after: 80 });

function secIntro() {
  const b = [h1("1. О работе", true)];
  b.push(mdP("Это досье — итог экзамена по курсу «Цифровой интеллект». Задача экзамена — с помощью генеративного ИИ разработать концепцию и прототип нового цифрового продукта и собрать для него единую айдентику, визуальные и мультимедийные материалы, интерактивный прототип и презентацию для инвесторов. Продукт работы — «ЛапоГрадус», веб-сервис «погода под лапами» для владельцев собак."));
  b.push(mdP("Досье устроено по пунктам экзамена. В начале каждого раздела — карточка инструмента: название, промпты (что просили), результат и правки автора. Затем — сами материалы: документы проекта перенесены без сокращений, чтобы цифры в досье не расходились с ними."));
  b.push(h2("Кто что делал"));
  b.push(mdP("Автор работы — Бределев Артём Денисович, группа БА-27-2. Автор выбрал продукт, задал рамки работы (бюджет, доступ, порядок отчёта) и передал выполнение агенту. Агент ZCode писал код, тексты и промпты, запускал сервисы, проверял результат и исправлял ошибки. Там, где решение принял агент по поручению автора, в тексте так и написано; главное такое решение — вход в аккаунты (раздел 13, случай 1)."));
  b.push(h2("Решения автора"));
  b.push(mdP("Что в работе решено автором, а не ИИ:"), dataTable([
    ["№", "Решение", "Формулировка автора", "Где действует"],
    ["1", "Идея продукта", "Из предложенных вариантов выбран «ЛапоГрадус»", "Все материалы"],
    ["2", "Где вести проект", "«ZCode (это приложение)» — раздел «Проекты»", "Раздел 2"],
    ["3", "Аккаунты сервисов", "«Через браузер агента»", "Colab, GitHub, Suno, Napkin.ai, Диск"],
    ["4", "Бюджет", "«Ничего не тратить»", "Везде: без платных генераций"],
    ["5", "Доступ", "«Сделать так, чтобы тебе был просто полный доступ к моему компьютеру»", "Папка проекта и браузер"],
    ["6", "Вход в аккаунты", "«Ты сам. … Заходи сам в браузеры … и сам всё вводи потихоньку сам»", "Раздел 13, случай 1"],
    ["7", "Улучшение после теста", "Из четырёх вариантов не выбирал — «Ты сам»", "Раздел 13, случай 3"],
  ]), spacer());
  b.push(h2("Пункты экзамена и состояние работ"));
  const st = (ok) => ok ? "Выполнено" : "Выполняется";
  b.push(dataTable([
    ["Пункт экзамена", "Что требовалось", "Раздел досье", "Состояние"],
    ["1. Ограничения", "Новый продукт с практической ценностью и бизнес-моделью; интерактивный, не информационный сайт", "2, 3, 7", "Выполнено"],
    ["2. Работа в «Проектах»", "Проект с названием, инструкциями, материалами; контекст используется дальше", "2", st(true)],
    ["3. Концепция и исследование", "Идея, проблема, аудитория, USP, бизнес-модель; ≥ 3 источника и конкурентов; проверка; гипотеза", "3", "Выполнено"],
    ["4. Google Colab", "Данные, ≥ 2 аналитических операций, графики, выводы; ноутбук сохранён; объяснение кода", "4", "Выполнено"],
    ["5. Napkin.ai", "Инфографика или схема в айдентике проекта", "5", st(NAPKIN.done)],
    ["6. Айдентика", "Логотип, палитра, типографика, элементы, постер; JSON-промпт по референсам", "6", "Выполнено"],
    ["7. Вайбкодинг и GitHub", "Главная страница, ≥ 2 интерактивные функции, сценарий; тест и исправления; репозиторий с README", "7", "Выполнено"],
    ["8. Suno", "Жанр, настроение, аудитория; текст; композиция; выбор версии и обоснование; ссылка", "8", st(SUNO.done)],
    ["9. Рекламный ролик", "15–30 с: идея, сюжет из трёх частей, айдентика, картинка, музыка, озвучка, CTA", "9", "Выполнено"],
    ["10. Презентация", "5–7 слайдов для инвесторов в айдентике", "10", "Выполнено"],
    ["11. Подкаст", "1–2 минуты для продвижения и где продвигать", "11", "Выполнено"],
    ["12. Word-досье", "Все этапы, промпты, результаты, правки, скриншоты, ссылки; три случая; рефлексия", "Этот документ", "Вы собран"],
    ["13. Передача проекта", "Папка на Яндекс Диске с ФИО, структура, доступ по ссылке, проверка на доступность", "14", st(DISK.done)],
  ]), spacer());
  b.push(h2("Ссылки на результаты"));
  b.push(linkLine("Прототип (сайт)", LINKS.site));
  b.push(linkLine("Репозиторий с исходным кодом", LINKS.repo));
  b.push(linkLine("Ноутбук Google Colab", LINKS.notebook));
  b.push(linkLine("Рекламный ролик", LINKS.video));
  b.push(linkLine("Презентация (PDF)", LINKS.deck));
  b.push(linkLine("Подкаст", LINKS.podcast));
  if (SUNO.done) b.push(linkLine("Композиция в Suno", SUNO.link));
  if (NAPKIN.done) b.push(linkLine("Инфографика в Napkin.ai", NAPKIN.link));
  if (DISK.done) b.push(linkLine("Папка проекта на Яндекс Диске", DISK.link));
  return b;
}

function secProject() {
  const b = [h1("2. Работа в «Проектах» (пункт 2)")];
  b.push(card([
    ["Инструмент", "ZCode, раздел «Проекты» (Projects): проект «ЛапоГрадус»; рабочая папка проекта — ZCodeProjects/lapogradus."],
    ["Промпты", "1) «Это задание моего экзамена по цифровому интеллекту. Изучи все задания и начни выполнять. То есть все задания должны быть грамотно выполнены. … делай это всё на своих мощностях, выполняя работу и отчитываясь за каждое выполненное задание передо мной.» — с файлом задания.\n2) Ответы на уточняющие вопросы: идея — «ЛапоГрадус»; «Проекты» — «ZCode (это приложение)»; аккаунты — «через браузер агента»; бюджет — «Ничего не тратить».\n3) «Сделать так, чтобы тебе был просто полный доступ к моему компьютерту. Бределев Артём Денисович БА-27-2»"],
    ["Результат", "Проект создан 24.12.2026 в разделе «Projects» приложения ZCode. Название — «ЛапоГрадус» (папка lapogradus). Инструкции проекта — файл AGENTS.md в корне папки: описание продукта, аудитория, цели, ограничения, айдентика, структура папки, правила работы (приведён ниже). Исходные материалы — текст задания экзамена (exam_input/exam.txt). Референсы — три изображения в папке references/ (раздел 6)."],
    ["Правки автора", "Автор выбрал ZCode как раздел «Проекты», открыл доступ к папке проекта и передал ФИО и группу для подписи материалов. Текст инструкций писал агент, автор его не редактировал."],
  ]), spacer());
  b.push(h2("Инструкции проекта (файл AGENTS.md)"));
  b.push(mdP("Инструкции лежат в корне папки проекта — в той же папке, где агент работает, поэтому они доступны ему в любой задаче. Первая строка файла требует прочитать контекст до начала любой задачи. Текст файла:"));
  b.push(...embed("AGENTS.md"));
  b.push(h2("Как накопленный контекст используется дальше"));
  b.push(mdP("Три примера из этой работы, где инструкция из AGENTS.md напрямую изменила результат:"));
  b.push(...listBlock([
    "**«Все цифры о нагреве асфальта берите из результатов ноутбука, а не из памяти».** На постере, в презентации, в ролике и на сайте стоят одни и те же числа — 13,6 % летних дней и 95 % опасных часов в окне 12:00–17:59 — взятые из экспорта ноутбука (`data/app/`), а не приблизительные.",
    "**«Перед созданием любого материала сверяйтесь с brand/tokens.json».** Цвета и шрифты в постере, презентации, ролике, обложке подкаста и в этом досье заданы токенами бренда; когда на постере менялся адрес сайта, его поменяли и пересобрали затронутые материалы.",
    "**«Не выдумывайте источники: каждую внешнюю цифру сопровождайте ссылкой, проверенной лично».** Из-за этого правила таблица «воздух → асфальт» была сверена с оригиналом и переформулирована (раздел 13, случай 2).",
  ]));
  b.push(h2("Скриншоты проекта"));
  if (fs.existsSync(shot("zcode", "01_project_overview.png"))) {
    b.push(...figs(["01_project_overview.png", "02_instructions.png", "03_context_use.png"].map(n => shot("zcode", n)), (f) => ({
      "01_project_overview.png": "Окно ZCode, раздел «Projects»: проект «ЛапоГрадус» и его текущая задача. Посторонние проекты, задачи и имя аккаунта в боковой панели закрыты серым",
      "02_instructions.png": "Инструкции проекта — файл AGENTS.md из корня папки проекта (открыт в стандартном редакторе TextEdit; текст целиком — выше)",
      "03_context_use.png": "Контекст в задаче: агент работает с файлами папки проекта (строки «Explored … items», «Changed 4 files»); сверху — вкладки с открытыми страницами проекта и готовым роликом. Боковая панель закрыта так же",
    }[path.basename(f)])));
  } else {
    b.push(mdP("Скриншоты окна ZCode добавляются в этом разделе перед сдачей."));
  }
  return b;
}

function listBlock(items, ordered = false) {
  const reference = ordered ? olRef() : "bul";
  return items.map(t => listItem(t, reference, 0));
}

function secConcept() {
  const b = [h1("3. Концепция и исследование (пункт 3)")];
  b.push(card([
    ["Инструмент", "Агент ZCode: выработка концепции и поиск источников; оригиналы источников открывались и читались в браузере."],
    ["Промпты", "Экзамен: «Определите название и идею продукта; проблему; целевую аудиторию; USP; возможную бизнес-модель. С помощью ИИ проведите небольшое исследование рынка. Найдите не менее трёх источников и конкурентов и проверьте достоверность ключевых сведений. Сформулируйте гипотезу, которую можно проверить с помощью данных.»\nПравило проекта: «Не выдумывайте источники: каждую внешнюю цифру сопровождайте ссылкой, проверенной лично» (AGENTS.md)."],
    ["Результат", "Документ `docs/01_concept_and_research.md` (ниже, полностью): идея, проблема, аудитория с размером, USP, бизнес-модель, таблица из 6 проверенных источников, 5 конкурентов, гипотеза и итог её проверки."],
    ["Правки автора", "Автор выбрал идею из предложенных вариантов и задал ограничение бюджета («Ничего не тратить») — поэтому все источники открытые и бесплатные. Текст концепции писал агент; автор его не редактировал."],
  ]), spacer());
  b.push(h2("Документ «Концепция и исследование»"));
  b.push(...embed("docs/01_concept_and_research.md"));
  return b;
}

function secColab() {
  const b = [h1("4. Работа с данными: Google Colab (пункт 4)")];
  b.push(card([
    ["Инструмент", "Google Colab (ноутбук на Google Диске) + агент ZCode: код написал агент по заданию."],
    ["Промпты", "Экзамен: «загрузите и обработайте данные; выполните не менее двух аналитических операций; создайте графики и диаграммы; сформулируйте выводы, связанные с проектом. Сохраните Notebook.»\nЗадания агенту: «Скачай 30 лет почасовых данных ERA5 по Москве и 10 лет по 8 городам, с кэшем и паузами при лимитах API»; «Собери ноутбук Colab: минимум две аналитические операции, графики, выводы»."],
    ["Результат", "Ноутбук `Lapogradus_data_analysis.ipynb` — 20 ячеек, из них 10 кодовых; сохранён на Google Диске, все ячейки выполнены в Colab без ошибок. Сделано четыре аналитических операции (климатология, проверка гипотезы, сравнение городов, зима) и проверка устойчивости. Ссылка — в разделе 1.\nИсполненный файл скачан из Colab после финального «Выполнить все» (номера выполнения [33]–[42], ошибок нет) и лежит в папке передачи (`07_Colab`) и в репозитории (`notebook/executed/`). Код в нём сверён с версией в репозитории — совпадает."],
    ["Правки автора", "Код и формулировки гипотез писал агент, автор их не правил. От автора — ограничение бюджета (только бесплатные данные) и требование отчитываться по каждому заданию."],
  ]), spacer());
  b.push(h2("Из чего состоит ноутбук"));
  b.push(mdP("Ноутбук открывается в Colab по ссылке из раздела 1 и запускается командой «Выполнить все». Данные скачиваются напрямую из API Open-Meteo — ключ не нужен. Каждая ячейка поясняет, что считает и зачем; таблица ниже — краткое объяснение кода."));
  b.push(dataTable([
    ["Ячейка", "Что делает код", "Что получилось"],
    ["1. Настройки", "Подключает библиотеки (pandas, numpy, matplotlib, scipy), задаёт палитру бренда для графиков, пути к папкам, шрифты Onest и Unbounded", "Импорты прошли; графики — в фирменных цветах"],
    ["2. Загрузка данных", "Запрашивает почасовой реанализ ERA5 у Open-Meteo (15 переменных), режет запрос на годовые части, при лимите API (ошибка 429) ждёт и повторяет, сохраняет CSV-кэш; при повторном запуске читает кэш", "Москва: 262 992 строк, 01.01.1996–31.12.2025; первый запуск — около минуты, повторный — 0,5 с"],
    ["3. Модель асфальта", "Сглаживает солнечную радиацию экспоненциально (инерция 2 ч), пересчитывает ветер на высоту улицы (0,6 × ветер на 10 м), калибрует коэффициент k по ясному безветренному дню (ΔT = 27 °C), считает температуру асфальта и уровень лапошкалы", "k = 0,03105 °C на Вт/м²"],
    ["4. Анализ 1. Климатология", "Группирует тёплые месяцы по паре «месяц × час» и считает долю часов с температурой покрытия ≥ 44 °C; рисует тепловую карту", "Риск — только в мае–августе; пик — июль, 11–18 ч (19,0 % часов)"],
    ["5. Анализ 2. Гипотеза H1 и H2", "Считает по каждому летнему дню максимум температуры покрытия (H1 — доля дней ≥ 44 и ≥ 49 °C) и распределяет все опасные часы по суткам (H2)", "H1: 13,6 % и 2,6 % дней; H2: 1 484 опасных часов, 95,1 % — в окне 12:00–17:59"],
    ["6. Анализ 2. Тренд H3", "Считает опасные часы за каждое лето и оценивает связь с годом: коэффициент наклона, корреляция Пирсона и ранговая корреляция Спирмена", "+1,33 ч/год, r = 0,22 (p = 0,24) — статистически не подтверждено"],
    ["7. Проверка устойчивости", "Пересчитывает модель с другими k, другой инерцией и без ветра — зависят ли выводы от коэффициентов", "Доля опасных дней 4–26 %, окно 91–98 %"],
    ["8. Анализ 3. Города", "Загружает 10 лет по 8 городам (3 переменные) и сравнивает часы и дни с опасным нагревом", "От 398 ч в Краснодаре до 24 ч в Санкт-Петербурге"],
    ["9. Анализ 4. Зима", "Считает «дни реагентов» (часы с температурой от −12 до +2 °C и осадками ≥ 0,1 мм) и группирует по сезонам ноябрь–март", "69 дней за сезон в среднем"],
    ["10. Экспорт", "Сохраняет окна по месяцам, сравнение городов и итоги гипотез в JSON — эти файлы читает прототип", "Файлы в data/processed и data/app"],
  ]), spacer());
  b.push(h2("Ключевой фрагмент кода: модель температуры покрытия"));
  b.push(mdP("Главная формула ноутбука — та же, что работает в прототипе на JavaScript. Функция `asphalt_temperature` прибавляет к температуре воздуха нагрев от сглаженной солнечной радиации и ослабляет его ветром; функция `level` относит результат к одному из четырёх уровней лапошкалы."));
  b.push(...codeBlock([
    "def smooth_radiation(swr, tau_h=TAU_H):",
    "    # экспоненциальное сглаживание радиации: асфальт греется с задержкой",
    "    return swr.ewm(alpha=1-np.exp(-1/tau_h), adjust=False).mean()",
    "",
    "def asphalt_temperature(air, swr, wind10_kmh, k=K):",
    "    # оценка температуры асфальта, °C",
    "    s_eff = smooth_radiation(swr)",
    "    v_street = 0.6 * wind10_kmh / 3.6          # ветер у земли — 60 % от ветра на 10 м, м/с",
    "    return air + k * s_eff / (1 + BETA*np.clip(v_street - 0.5, 0, None))",
    "",
    "def level(t, shift=0.0):",
    "    # уровень лапошкалы: 1 Прохладно (<35) · 2 Тепло (35–44) · 3 Осторожно (44–49) · 4 Опасно (>=49)",
    "    t = t - shift",
    "    return pd.Series(np.select([t < 35, t < 44, t < 49], [1, 2, 3], default=4), index=pd.Series(t).index)",
  ].join("\n")));
  b.push(h2("Данные, результаты и выводы"));
  b.push(mdP("Полный разбор — из документа `docs/02_model_and_data.md`:"));
  b.push(...embed("docs/02_model_and_data.md"));
  b.push(h2("Графики из ноутбука"));
  b.push(...figure("img/fig1_heatmap_month_hour.png", "Анализ 1. Доля часов с опасным нагревом покрытия: месяц × час (Москва, 1996–2025)"));
  b.push(...figure("img/fig2_hypothesis.png", "Анализ 2. Слева — доля летних дней с опасным нагревом (H1), справа — распределение опасных часов по суткам (H2)"));
  b.push(...figure("img/fig3_trend.png", "Анализ 2. Число опасных часов за каждое лето и линия тренда (H3)"));
  b.push(...figure("img/fig4_cities.png", "Анализ 3. Опасные часы за лето в восьми городах России, среднее за 2016–2025"));
  b.push(...figure("img/fig5_reagents.png", "Анализ 4. «Дни реагентов» по зимним сезонам"));
  b.push(h2("Скриншоты работы в Colab"));
  b.push(mdP("Скриншоты сняты в браузере во время выполнения ноутбука в Google Colab."));
  const shots = [
    ["01_notebook_opened.png", "Ноутбук открыт в Colab с Google Диска"],
    ["02_cell1_setup_executed.png", "Ячейка 1 выполнена: настройки и библиотеки"],
    ["03_data_cell_output.png", "Ячейка 2: загрузка данных — «Москва: 262 992 строк, загружено за 0.5 с» (данные взяты из кэша)"],
    ["04_hypotheses_h1_h2.png", "Формулировка гипотез в ноутбуке"],
    ["04a_heatmap_month_hour.png", "Анализ 1: в ноутбуке построена карта «месяц × час» (доля часов с асфальтом ≥ 44 °C) — тот же график, что на рис. fig1"],
    ["05_h1_table.png", "Анализ 2, H1: доля дней с опасным нагревом по месяцам"],
    ["05b_h2_code.png", "Анализ 2, H2: код распределения опасных часов по суткам"],
    ["06_trend_h3.png", "Анализ 2, H3: график тренда"],
    ["06b_yearly_table.png", "Анализ 2, H3: опасные часы по годам"],
    ["07_sensitivity.png", "Проверка устойчивости: доля дней и доля часов в окне при других коэффициентах"],
    ["08_cities_loaded.png", "Анализ 3: данные по 8 городам загружены"],
    ["09_cities_chart.png", "Анализ 3: график сравнения городов"],
    ["09b_cities_table_winter_code.png", "Анализ 3: таблица городов и код анализа зимы"],
    ["10_winter_reagents.png", "Анализ 4: число «дней реагентов» за сезон"],
    ["11_export_code.png", "Экспорт результатов в JSON"],
    ["12_export_json_conclusions.png", "Экспорт: итоги гипотез в JSON"],
    ["13_conclusions.png", "Выводы для продукта"],
  ];
  b.push(...figs(shots.map(([n]) => shot("colab", n)), (f) => shots.find(([n]) => shot("colab", n) === f)[1]));
  return b;
}

function secNapkin() {
  const b = [h1("5. Инфографика в Napkin.ai (пункт 5)")];
  if (!NAPKIN.done) {
    b.push(mdP("Задание подготовлено (`docs/napkin_brief.md` ниже), выполнение в Napkin.ai — в работе; карточка и скриншоты будут добавлены в этом разделе."));
    b.push(h2("Подготовленное задание"));
    b.push(...embed("docs/napkin_brief.md"));
    return b;
  }
  b.push(card([
    ["Инструмент", "Napkin.ai — инфографика по текстовому описанию (аккаунт автора, бесплатный план)."],
    ["Промпты", NAPKIN_TEXT.prompt],
    ["Результат", NAPKIN_TEXT.result],
    ["Правки автора", NAPKIN_TEXT.edits],
  ]), spacer());
  if (NAPKIN.link) b.push(linkLine("Схема в Napkin.ai", NAPKIN.link));
  b.push(h2("Готовая инфографика"));
  if (NAPKIN.exportFile && fs.existsSync(path.join(ROOT, NAPKIN.exportFile))) {
    b.push(...figure(NAPKIN.exportFile, "Инфографика «Как работает ЛапоГрадус» — экспорт из Napkin.ai", { maxH: 420 }));
  }
  b.push(h2("Как делалась схема"));
  b.push(mdP("Скриншоты сняты в браузере во время работы в Napkin.ai."));
  b.push(...figs(NAPKIN.shots.map(n => shot("napkin", n)), (f) => NAPKIN.captions[path.basename(f)]));
  b.push(h2("Подготовленное задание"));
  b.push(...embed("docs/napkin_brief.md"));
  return b;
}

function secIdentity() {
  const b = [h1("6. Айдентика и JSON-промпт (пункт 6)")];
  b.push(card([
    ["Инструмент", "Агент ZCode: анализ референсов кодом (Python), знак и логотип (SVG), постер и лист стиля (HTML + headless Chrome); генерация по JSON-промпту — бесплатный сервис Pollinations (без аккаунта, модель sana)."],
    ["Промпты", "Задание агенту: «Айдентика: знак, палитра, шрифты, постер — и обязательный JSON-промпт».\nЭкзамен: «Обязательно используйте JSON-промпт для объединения визуальных характеристик разных референсов. Покажите исходные изображения, анализ их особенностей, JSON-промпт и итоговый результат.»"],
    ["Результат", "Знак, 4 варианта логотипа, палитра из 8 цветов, пара шрифтов, лист стиля, ключевой визуал и постер — в папке brand/. JSON-промпт собран по разбору трёх референсов и сохранён (brand/json-prompt.json). Генератор изображений промпт не удержал — итоговый визуал отрисован кодом по тому же заданию."],
    ["Правки автора", "Автор материалы не редактировал. После неудачи генератора решение принял агент: не тратить бюджет на платные генерации (условие автора — «Ничего не тратить») и отрисовать ключевой визуал кодом."],
  ]), spacer());
  b.push(h2("Исходные референсы"));
  b.push(mdP("Три референса подобраны так, чтобы взять у каждого одно качество: тепловизионную палитру, плакатную композицию и чистые плоские формы. Источники и лицензии — в `references/SOURCES.md`."));
  b.push(...figure("references/R1_cat_thermogram.jpg", "Референс 1. Тепловизионный снимок кошки: тёмно-синий фон и «горячие» ядра палитры", { maxH: 300 }));
  b.push(...figure("references/R2_nws_heat_safety.jpg", "Референс 2. Плакат NWS о жаре: крупные цифры и плакатная композиция", { maxH: 260 }));
  b.push(...figure("references/R3_material_pets.png", "Референс 3. Материальные иконки животных: чистые плоские формы", { maxH: 260 }));
  b.push(h2("Анализ особенностей референсов"));
  b.push(mdP("Референсы разобраны кодом (`scripts/analyze_references.py`): доминирующие цвета, светлота, насыщенность, доля тёплых оттенков и плотность краёв. Результат — в `references/analysis.json`."));
  b.push(dataTable([
    ["Референс", "Доминирующие цвета (доля пикселей)", "Светлота / насыщенность", "Доля тёплых", "Что взято в айдентику"],
    ["R1. Тепловизор", "#021F69 — 52 %, #0A76AB — 16 %, #BFC213 — 13 %, #50A258 — 12 %", "0,57 / 0,89", "14 %", "Тёмный сине-ночной фон и идея «шкала тепловизора сбоку»: холодное — синее, опасно горячее — красное"],
    ["R2. Плакат NWS", "#D76F2B — 24 %, #F6EFE4 — 23 %, #EBCA24 — 20 %, #CD2C26 — 13 %", "0,84 / 0,57", "88 %", "Светлые скруглённые карточки; тёплый жёлто-красный — только для опасности"],
    ["R3. Иконка «pets»", "#FFFFFF — 63 %, #000000 — 35 %", "0,64 / 0,00", "0 %", "Минимальная форма лапы: четыре овала-пальца и одна подушечка, без обводок"],
  ]), spacer());
  b.push(...figure("img/refs_analysis.png", "Разбор референсов кодом: палитры и показатели трёх изображений"));
  b.push(h2("Источники референсов и лицензии"));
  b.push(...embed("references/SOURCES.md"));
  b.push(h2("JSON-промпт"));
  b.push(mdP("Структурированный промпт хранится в `brand/json-prompt.json`; ниже — его текстовая версия (`brand/json-prompt.txt`, 145 слов), которую получают генераторы изображений:"));
  b.push(...codeBlock(read("brand/json-prompt.txt").trim()));
  b.push(h2("Результат генерации по промпту — неудачный"));
  b.push(mdP("Бесплатный сервис без аккаунта дал только модель sana: одно изображение в 45 секунд и с водяным знаком. Две попытки не удержали ни текст, ни композицию: макет «плаката» рассыпался, подписи превратились в случайные знаки."));
  b.push(...figure("brand/generated/keyvisual_pollinations_seed7.png", "Попытка 1 (seed 7): текст и знак не удержаны", { maxH: 420 }));
  b.push(...figure("brand/generated/keyvisual_pollinations_v2_seed11.png", "Попытка 2 (seed 11): композиция рассыпалась", { maxH: 420 }));
  b.push(h2("Итоговый результат: ключевой визуал и постер"));
  b.push(mdP("Ключевой визуал и весь фирменный стиль отрисованы кодом (SVG и HTML) по тому же промпту — так текст, знак и цвета получаются точными."));
  b.push(...figure("brand/key-visual.png", "Ключевой визуал: лапа на термошкале (отрисован кодом по JSON-промпту)", { maxH: 480 }));
  b.push(...figure("brand/poster.png", "Постер проекта с адресом сайта", { maxH: 620 }));
  b.push(h2("Фирменный стиль"));
  b.push(...embed("brand/brand-guide.md", { baseRel: "brand" }));
  b.push(h2("Лист стиля"));
  b.push(...figure("brand/identity-sheet.png", "Лист стиля «ЛапоГрадус» v1.0: знак, цвета, типографика, графические элементы", { maxH: 760 }));
  return b;
}

function secVibe() {
  const b = [h1("7. Вайбкодинг и GitHub (пункт 7)")];
  b.push(card([
    ["Инструмент", "Агент ZCode (вайбкодинг): прототип на HTML, CSS и JavaScript без фреймворков; проверка — в браузере (скриншоты, клики, ввод, консоль ошибок)."],
    ["Техническое задание", "Экзамен: «прототип сайта, веб-сервиса, приложения или другого цифрового инструмента; главная страница; минимум две работающие интерактивные функции; понятный пользовательский сценарий; соответствие айдентике проекта. Проверьте работу продукта и исправьте обнаруженные ошибки. … Создайте отдельный репозиторий и загрузите туда исходный код. Добавьте файл README.md».\nИз инструкций проекта: отвечать на вопрос «можно ли сейчас гулять?» за 3 секунды; три режима (лето, зима, климатическая норма); палитра и шрифты — по brand/tokens.json."],
    ["Промпты", "«Сделай прототип: главная страница и минимум две рабочие интерактивные функции»; «Проверь прототип в браузере и исправь ошибки»; «Улучши прототип по результатам теста» (поручение «Ты сам»)."],
    ["Результат", "Прототип с 10 функциями (таблица ниже), сценарий из 5 шагов; протокол проверки из 23 пунктов, найдено и исправлено 17 ошибок; репозиторий на GitHub с README и опубликованный сайт."],
    ["Правки автора", "Код автор не правил. По результатам теста агент предложил четыре улучшения и попросил выбрать; автор ответил «Ты сам» — выбор и внедрение сделал агент (переключатель «Сегодня / Завтра»)."],
  ]), spacer());
  b.push(h2("Что получилось: README проекта"));
  b.push(mdP("Файл README.md лежит в корне репозитория и показывается на его главной странице."));
  b.push(...embed("README.md"));
  b.push(h2("Проверка и исправление ошибок"));
  b.push(mdP("Протокол тестирования и все найденные ошибки — из документа `docs/testing.md`:"));
  b.push(...embed("docs/testing.md"));
  b.push(h2("Скриншоты прототипа"));
  b.push(...figure(shot("", "proto_hero_live.png"), "Главная страница: живой прогноз для Москвы"));
  b.push(...figure(shot("", "proto_hero_summer.png"), "Демо-режим «Жаркий день»: индекс +43°, окна на 24 часа"));
  b.push(...figure(shot("", "proto_hero_winter.png"), "Демо-режим «Снег и реагенты»: зимнее предупреждение"));
  b.push(...figure(shot("", "proto_tomorrow_summer.png"), "Улучшение после теста — «Завтра»: пик дня, часы риска и окна на завтрашний день"));
  b.push(...figure(shot("", "proto_profile.png"), "Профиль собаки: пороги сдвигаются по размеру, шерсти, морде и возрасту"));
  b.push(...figure(shot("", "proto_reminders.png"), "Напоминания о безопасном окне и выгрузка в календарь"));
  b.push(...figure(shot("", "proto_test.png"), "7-секундный тест: цифровой аналог «приложи ладонь к асфальту»"));
  b.push(...figure(shot("", "proto_climate.png"), "Климатическая норма: карта «месяц × час» и рейтинг городов — данные из ноутбука"));
  b.push(...figure(shot("", "proto_grounds.png"), "Площадки для выгула на карте"));
  b.push(...figure(shot("", "proto_mobile_summer.png"), "Вид на узком экране телефона", { maxH: 640 }));
  b.push(h2("GitHub: репозиторий и публикация"));
  b.push(card([
    ["Инструмент", "GitHub (репозиторий Temooochka/lapogradus) и GitHub Pages — публикация прототипа; интерфейс командной строки gh для загрузки."],
    ["Промпты", "Экзамен: «GitHub — обязательный этап. Создайте отдельный репозиторий и загрузите туда исходный код. Добавьте файл README.md с описанием проекта и инструкцией по использованию.» Поручение автора: «Заходи сам в браузеры … и сам всё вводи потихоньку сам»."],
    ["Результат", "Публичный репозиторий с исходным кодом и README; сайт прототипа опубликован через GitHub Pages и проверен в браузере без входа в аккаунт (пункт 23 протокола тестов)."],
    ["Правки автора", "Вход в GitHub выполнен агентом по поручению автора (раздел 13, случай 1). После первой публикации агент нашёл у себя ошибку — в материалах остался адрес-заглушка — и исправил её."],
  ]), spacer());
  b.push(linkLine("Репозиторий", LINKS.repo));
  b.push(linkLine("Сайт прототипа", LINKS.site));
  b.push(h3("Скриншоты"));
  b.push(...figure(shot("github", "github_device_verification.png"), "При входе GitHub попросил подтвердить устройство: код из письма на почту аккаунта введён в поле"));
  b.push(...figure(shot("github", "github_signed_in_cropped.png"), "Вход выполнен: панель аккаунта Temooochka"));
  b.push(...figure(shot("github", "repo_main.png"), "Репозиторий на GitHub: список файлов"));
  b.push(...figure(shot("github", "repo_readme.png"), "README на главной странице репозитория"));
  b.push(...figure(shot("github", "pages_settings.png"), "Настройки GitHub Pages: источник — ветка main"));
  b.push(...figure(shot("github", "pages_settings_build.png"), "Сборка сайта завершена"));
  b.push(...figure(shot("github", "pages_site_live.png"), "Сайт открыт по адресу temooochka.github.io/lapogradus"));
  b.push(...figure(shot("github", "github_device_flow.png"), "Связывание программы gh с аккаунтом: код устройства введён на странице GitHub"));
  b.push(...figure(shot("github", "github_authorized.png"), "Доступ gh разрешён"));
  return b;
}

function secSuno() {
  const b = [h1("8. Музыкальная композиция: Suno (пункт 8)")];
  if (!SUNO.done) {
    b.push(mdP("Жанр, настроение, аудитория и текст подготовлены (`music/suno_prompt.md` ниже); генерация в Suno — в работе, ссылка и обоснование выбора будут добавлены в этот раздел."));
    b.push(h2("Подготовленное задание"));
    b.push(...embed("music/suno_prompt.md"));
    return b;
  }
  b.push(card([
    ["Инструмент", "Suno — генерация музыки по описанию стиля и тексту (режим Custom, модель V6-MINI, бесплатный план)."],
    ["Промпты", SUNO_TEXT.prompt],
    ["Результат", SUNO_TEXT.result],
    ["Правки автора", SUNO_TEXT.edits],
  ]), spacer());
  if (SUNO.link) b.push(linkLine("Выбранная композиция (" + SUNO.chosen + ")", SUNO.link));
  b.push(h2("Задание: аудитория, жанр, настроение и текст"));
  b.push(...embed("music/suno_prompt.md"));
  b.push(h2("Полученные треки"));
  if (SUNO.tracks.length) {
    b.push(dataTable([
      ["Трек", "Модель", "Длительность", "Страница в Suno"],
      ...SUNO.tracks.map(t => [`${t.v}-${t.n}${t.v === "A" && t.n === 2 ? " — выбран" : ""}`, t.model, t.dur, t.url]),
    ]), spacer());
  }
  b.push(h2("Выбор версии и обоснование"));
  b.push(mdP(SUNO_TEXT.why));
  b.push(h2("Скриншоты работы в Suno"));
  b.push(mdP("Скриншоты сняты в браузере во время работы в Suno; на них видно имя аккаунта автора, поэтому в репозиторий они не выкладывались."));
  b.push(...figs(SUNO.shots.map(n => shot("suno", n)), (f) => SUNO.captions[path.basename(f)]));
  return b;
}

function secVideo() {
  const b = [h1("9. Рекламный ролик (пункт 9)")];
  b.push(card([
    ["Инструмент", "Агент ZCode: сцена ролика — HTML/CSS, кадры рендерит headless Chrome, собирает ffmpeg; озвучка — локальная нейросеть Silero TTS (голос «Ксения»); музыка — синтез кодом (ffmpeg)."],
    ["Промпты", "Экзамен: «Создайте рекламный ролик продолжительностью 15–30 секунд: оригинальная рекламная идея; понятный сюжет с началом, развитием и завершением; узнаваемая айдентика; визуальный ряд, музыка и озвучка; призыв к действию. Не принимается случайная последовательность красивых AI-изображений без сюжета».\nЗадание агенту: «Ролик 15–30 с с началом, развитием и концом, в айдентике»."],
    ["Результат", "Ролик 25 секунд, 1920×1080, с озвучкой, музыкой, субтитрами и финальной карточкой с адресом сайта. Сценарий и разбор — ниже, из `video/script.md`."],
    ["Правки автора", "Автор ролик не редактировал. После публикации сайта агент заменил в финальной карточке адрес-заглушку на настоящий и пересобрал последние кадры."],
  ]), spacer());
  b.push(linkLine("Ролик (MP4, 25 с)", LINKS.video));
  b.push(h2("Идея, сценарий и разбор"));
  b.push(...embed("video/script.md", { baseRel: "video" }));
  b.push(h2("Кадры из ролика"));
  b.push(...figure(shot("video", "storyboard.png"), "Раскадровка: начало, развитие, завершение"));
  const frames = ["1.5", "3.6", "6.6", "8.2", "9.3", "12.6", "14.6", "17.0", "19.6", "22.6", "24.4"];
  b.push(...figs(frames.map(t => shot("video", `frame_${t}.png`)), (f) => `Кадр на ${path.basename(f, ".png").replace("frame_", "").replace(".", ",")} с`));
  return b;
}

function secDeck() {
  const b = [h1("10. Презентация для инвесторов (пункт 10)")];
  b.push(card([
    ["Инструмент", "Агент ZCode: слайды собирает скрипт `presentation/build_deck.js` (библиотека pptxgenjs) — текст, фигуры и диаграммы остаются редактируемыми объектами PowerPoint; фоновые изображения рисует `make_assets.py`."],
    ["Промпты", "Экзамен: «Подготовьте презентацию на 5–7 слайдов в единой айдентике проекта: проблема и её актуальность; решение и USP; целевая аудитория и рынок; принцип работы с демонстрацией прототипа; результаты анализа данных; бизнес-модель и конкурентное преимущество; перспективы развития. … а не набор отдельных слайдов с общими фразами».\nЗадание агенту: «Презентация для инвесторов 5–7 слайдов»."],
    ["Результат", "7 слайдов 16:9 с заметками докладчика, файлы PPTX и PDF; все цифры — из документов концепции и анализа данных, прогнозы помечены как оценки."],
    ["Правки автора", "Автор презентацию не редактировал. Ошибку нашёл и исправил агент: после публикации сайта адрес на последнем слайде не помещался в плашку — плашку расширили."],
  ]), spacer());
  b.push(linkLine("Презентация (PDF)", LINKS.deck));
  b.push(h2("Состав презентации и как она собрана"));
  b.push(...embed("presentation/README.md", { baseRel: "presentation" }));
  b.push(h2("Слайды"));
  const titles = [
    "Титул: «Погода под лапами»", "Проблема: в прогнозе +25°, под лапами — +52°", "Решение: индекс для лап",
    "Данные: 30 лет наблюдений, 95 % опасных часов — с 12:00 до 17:59", "Аудитория и рынок", "Бизнес-модель",
    "Статус и запрос: адрес прототипа",
  ];
  b.push(...figs([1, 2, 3, 4, 5, 6, 7].map(n => shot("deck", `slide_${n}.png`)), (f) => `Слайд ${path.basename(f, ".png").split("_")[1]}. ${titles[Number(path.basename(f, ".png").split("_")[1]) - 1]}`));
  return b;
}

function secPodcast() {
  const b = [h1("11. Подкаст (пункт 11)")];
  b.push(card([
    ["Инструмент", "Агент ZCode: сценарий, озвучка локальной нейросетью Silero TTS (два голоса: ведущая и разработчик), сборка и музыка — кодом (`podcast/make_podcast.py`); обложка — HTML и headless Chrome."],
    ["Промпты", "Экзамен: «Для продвижения проекта на 1–2 минуты. Объяснить, где будете продвигать.»\nЗадание агенту: «Подкаст 1–2 минуты и где продвигать». Промпт для синтеза речи — текст реплики и выбор голоса."],
    ["Результат", "Выпуск 1 минута 31 секунда, два синтетических голоса, обложка 3000×3000 и план продвижения с проверенными требованиями площадок."],
    ["Правки автора", "Автор не редактировал; текст и голоса выбрал агент. Для устойчивого произношения названия в тексте для синтеза написано «Лапаградус»."],
  ]), spacer());
  b.push(linkLine("Подкаст (MP3, 1:31)", LINKS.podcast));
  b.push(h2("Сценарий и план продвижения"));
  b.push(...embed("podcast/script.md", { baseRel: "podcast" }));
  b.push(h2("Обложка"));
  b.push(...figure("podcast/cover.png", "Обложка подкаста «Погода под лапами»", { maxH: 460 }));
  return b;
}

function secPrompts() {
  const b = [h1("12. Журнал промптов")];
  b.push(mdP("Журнал вёлся по ходу работы 24.12.2026: что просили у ИИ и что получилось, включая неудачные попытки (`docs/prompts_log.md`)."));
  b.push(h2("Записи журнала"));
  b.push(...embed("docs/prompts_log.md"));
  return b;
}

function secCases() {
  const b = [h1("13. Три случая: вопреки ИИ, ошибка, улучшение")];
  b.push(mdP("Экзамен просит отдельно показать три момента работы с ИИ. Здесь только то, что было на самом деле; где решение принял агент по поручению автора — так и написано (`docs/decisions.md`)."));
  b.push(h2("Как это было"));
  b.push(...embed("docs/decisions.md"));
  b.push(h2("Скриншоты к случаям 2 и 3"));
  b.push(...figure(shot("github", "github_device_verification.png"), "Случай 2. Страница, которую агент поспешно принял за блокировку аккаунта: это было подтверждение устройства при входе"));
  b.push(...figure(shot("", "proto_today_switch.png"), "Переключатель «Сегодня / Завтра» над графиком"));
  b.push(...figure(shot("", "proto_tomorrow_winter.png"), "«Завтра» для зимнего дня: совет про реагенты"));
  return b;
}

function secTransfer() {
  const b = [h1("14. Передача проекта: Яндекс Диск (пункт 13)")];
  if (!DISK.done) {
    b.push(mdP("Папка на Яндекс Диске готовится к передаче; ссылка и результат проверки доступа будут добавлены в этот раздел."));
    return b;
  }
  b.push(card([
    ["Инструмент", "Яндекс Диск: папка «Бределев Артём Денисович» с итоговыми материалами."],
    ["Промпты", "Экзамен: «Создайте папку на Яндекс Диске с ФИО. Разместите в ней: Word-досье; презентацию; рекламный ролик; логотип и постер; материалы Napkin.ai; ссылку или файл с композицией Suno; Google Colab Notebook; ссылку на GitHub; остальные итоговые материалы. Организуйте файлы в понятную структуру. Настройте доступ по ссылке … проверьте ссылку в режиме инкогнито или из другого аккаунта.»"],
    ["Результат", DISK_TEXT.result],
    ["Правки автора", DISK_TEXT.edits],
  ]), spacer());
  b.push(linkLine("Папка проекта", DISK.link));
  b.push(h2("Структура папки"));
  if (DISK.tree.length) b.push(dataTable(DISK.tree), spacer());
  b.push(h2("Проверка доступа"));
  b.push(...mdToBlocks(DISK_TEXT.note));
  b.push(...figs(DISK.shots.map(n => shot("disk", n)), (f) => DISK.captions[path.basename(f)] || path.basename(f)));
  return b;
}

function secReflection() {
  const b = [h1("15. Рефлексия")];
  b.push(mdP("Этот текст агент написал по фактам работы — как итог для автора. Личные впечатления автор может добавить своими словами перед сдачей."));
  b.push(h2("Что получилось"));
  b.push(mdP("За один день собран целый пакет на одну идею: концепция с проверенными источниками, 30 лет данных и ноутбук, айдентика, работающий прототип с протоколом из 23 шагов, репозиторий и сайт, ролик, презентация и подкаст. Затраты — 0 ₽: графика, звук и музыка сделаны кодом и бесплатными инструментами."));
  b.push(h2("Что дала проверка"));
  b.push(mdP("Почти каждый материал после проверки изменился. Сверка с первоисточником переформулировала утверждение про асфальт; собственные данные опровергли первую гипотезу — и продукт из «запрета гулять» стал «окном для прогулки»; тесты прототипа дали 17 исправлений; просмотр готового слайда и финального кадра ролика выявил ошибку с адресом сайта. Ни один материал не остался таким, каким был сделан с первого раза."));
  b.push(h2("Что не получилось или осталось ограничением"));
  b.push(...listBlock([
    "Генератор изображений не удержал JSON-промпт: ключевой визуал отрисован кодом.",
    "Модель температуры асфальта — оценка, откалиброванная по одному источнику; для точной шкалы нужны реальные измерения.",
    "Прототип не проверен на настоящих телефонах и в браузерах Safari и Firefox.",
    "Вкладка Colab несколько раз падала при работе с 30-летним рядом; ноутбук не пострадал, но время на перезапуски потрачено.",
    ...(SUNO.done ? [SUNO_TEXT.limits] : []),
    ...(NAPKIN.done ? [NAPKIN_TEXT.limits] : []),
  ]));
  b.push(h2("Три наблюдения о работе с ИИ"));
  b.push(...listBlock([
    "**ИИ уверенно склеивает правдоподобное.** Таблица «воздух → асфальт» для кожи человека в Аризоне превратилась в закон для собак в России. Помог только поход к первоисточнику.",
    "**ИИ так же уверенно описывает состояние, не дождавшись его.** «Аккаунт заблокирован» — сказано, когда страница ещё грузилась. Помогла повторная проверка через минуту.",
    "**Качество зависит от проверки, а не от промпта.** Правки получил каждый материал, который кто-то посмотрел глазами (скриншот, рендер слайда, кадр ролика).",
  ], true));
  b.push(h2("О роли автора"));
  b.push(mdP("Автор держал рамки: выбрал идею, запретил траты, потребовал отчёт после каждого задания, а затем поручил агенту вход в аккаунты и выбор улучшений. Это сработало, потому что вход оказался возможен без пароля, а агент ограничил себя правилами. Цена — агент действовал от имени автора, и на защите каждое решение придётся объяснять самому. Все решения собраны в разделе 1, причины — в разделе 13."));
  b.push(h2("К чему быть готовым на защите"));
  b.push(dataTable([
    ["Вопрос", "Короткий ответ"],
    ["Почему в модели именно k = 0,03105?", "Коэффициент подобран так, чтобы ясный безветренный день дал нагрев +27 °C (по данным ветеринарной школы WSU). Это оценка: при k на 20 % больше или меньше доля опасных дней меняется от 4 % до 26 %, а окно 12:00–17:59 остаётся устойчивым (91–98 %)."],
    ["Почему продукт про «окно», а не про запрет?", "Данные показали: опасный нагрев бывает на 13,6 % летних дней, и 95 % опасных часов — с 12:00 до 17:59. Значит, гулять можно почти каждый день — просто в другое время."],
    ["Почему запуск в Москве, а не на юге?", "На юге проблема острее (в Краснодаре — 398 опасных часов за лето против 57 в Москве), но платёжеспособная аудитория и площадки для выгула — в Москве."],
    ["Как проверяли цифры источников?", "Каждый источник открывали в оригинале; в концепции для каждого указано, как именно проверен и что уточнено."],
    ["Что исправили после тестирования?", "17 ошибок прототипа (например, «+44°» при уровне «Тепло», карта с надписью «API KEY REQUIRED»); затем добавлен переключатель «Сегодня / Завтра» — улучшение выбрано агентом по поручению автора."],
    ["Почему джингл и визуал такие?", "Тон бренда — заботливый и короткий, без паники: тёплый инди-поп с укулеле и свистом, плоские формы и термошкала из четырёх цветов."],
    ...(SUNO.done ? [["Почему в Suno выбран трек A-2?", "Задание требовало около 100 BPM, укулеле, хлопки, свист и название в припеве. A-2 единственный совпадает по темпу и инструментовке, с мягким вокалом и удвоенной фразой припева; A-1 — с напряжённым вокалом, B — спокойный lo-fi на 92 BPM. Выбор сделан по описаниям Suno: агент не слышит звук."]] : []),
    ...(NAPKIN.done ? [["Почему инфографика — дорожные знаки?", "Napkin предложил несколько типов схемы по одному тексту. Знаки подошли продукту, который предупреждает о жаре на прогулке: у каждого шага есть пиктограмма, название и пояснение. Готовых тем в цветах бренда в Napkin нет, поэтому фон, знаки, текст и столбики перекрашены вручную по кодам из brand/tokens.json, а шрифты Unbounded и Onest добавлены из Google Fonts."]] : []),
  ]), spacer());
  return b;
}

// ── Сборка документа ─────────────────────────────────────────────────────────────────────────
function build() {
  const toc = [
    new Paragraph({ spacing: { before: 240, after: 360 }, children: [run("Содержание", { font: F.head, size: 36, color: C.asphalt })] }),
    new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-2" }),
    new Paragraph({
      spacing: { before: 240 },
      children: [run("Оглавление собрано по заголовкам разделов. Если после правок номера страниц сдвинулись, обновите их в Word: правой кнопкой по оглавлению → «Обновить поле» → «Обновить целиком».", { italics: true, size: 18, color: "888888" })],
    }),
  ];
  const body = [
    ...secIntro(), ...secProject(), ...secConcept(), ...secColab(), ...secNapkin(), ...secIdentity(),
    ...secVibe(), ...secSuno(), ...secVideo(), ...secDeck(), ...secPodcast(), ...secPrompts(),
    ...secCases(), ...secTransfer(), ...secReflection(),
  ];
  const doc = new Document({
    creator: "Бределев Артём Денисович",
    title: "Досье проекта «ЛапоГрадус»",
    description: "Экзамен по курсу «Цифровой интеллект», БА-27-2",
    styles: {
      default: {
        document: {
          run: { font: { ascii: F.body, hAnsi: F.body, eastAsia: F.body, cs: F.body }, size: 22, color: C.body },
          paragraph: { spacing: { line: 312, after: 140 } },
        },
        heading1: {
          run: { font: { ascii: F.head, hAnsi: F.head, eastAsia: F.head }, size: 30, bold: true, color: C.asphalt },
          paragraph: { spacing: { before: 0, after: 260, line: 380 }, keepNext: true, keepLines: true, outlineLevel: 0 },
        },
        heading2: {
          run: { font: { ascii: F.semi, hAnsi: F.semi, eastAsia: F.semi }, size: 26, bold: true, color: C.asphalt },
          paragraph: { spacing: { before: 360, after: 120, line: 340 }, keepNext: true, keepLines: true, outlineLevel: 1 },
        },
        heading3: {
          run: { font: { ascii: F.semi, hAnsi: F.semi, eastAsia: F.semi }, size: 23, bold: true, color: C.concrete },
          paragraph: { spacing: { before: 260, after: 80, line: 320 }, keepNext: true, keepLines: true, outlineLevel: 2 },
        },
        heading4: {
          run: { font: { ascii: F.semi, hAnsi: F.semi, eastAsia: F.semi }, size: 22, bold: true, color: C.body },
          paragraph: { spacing: { before: 220, after: 60, line: 320 }, keepNext: true, keepLines: true, outlineLevel: 3 },
        },
      },
    },
    numbering,
    sections: [
      { properties: { page: { size: PAGE, margin: { top: 0, bottom: 0, left: 0, right: 0 } } }, children: coverChildren() },
      {
        properties: { type: SectionType.NEXT_PAGE, page: { size: PAGE, margin: MARGIN, pageNumbers: { start: 1, formatType: NumberFormat.UPPER_ROMAN } } },
        headers: { default: pageHeader() }, footers: { default: pageFooter() }, children: toc,
      },
      {
        properties: { type: SectionType.NEXT_PAGE, page: { size: PAGE, margin: MARGIN, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
        headers: { default: pageHeader() }, footers: { default: pageFooter() }, children: body,
      },
    ],
  });
  return Packer.toBuffer(doc).then(buf => {
    fs.writeFileSync(OUT, buf);
    const tables = body.filter(e => e instanceof Table).length;
    console.log(`OK ${path.basename(OUT)}: ${(buf.length / 1048576).toFixed(1)} МБ, блоков ${body.length}, таблиц ${tables}, рисунков ${figNo}`);
  });
}

build().catch(e => { console.error(e); process.exit(1); });
