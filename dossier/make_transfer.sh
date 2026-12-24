#!/bin/bash
# Собирает папку передачи для Яндекс Диска: копирует итоговые материалы проекта в понятную структуру.
# Вложенных папок нет: окно загрузки Яндекс Диска принимает только файлы, поэтому внутри разделов
# файлы различаются префиксами (logotip_, znak_, shrift_, skrinshot_, grafik_).
# Запуск из любой папки: bash dossier/make_transfer.sh "<папка назначения>"
# Ссылки на Suno и Napkin берутся из dossier/local_data.json (в репозитории его нет — по ссылкам видно имя аккаунта).
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:?укажите папку назначения}"
mkdir -p "$DEST"
[ -z "$(ls -A "$DEST")" ] || { echo "Папка назначения не пуста: $DEST"; exit 1; }
SITE="https://temooochka.github.io/lapogradus"
REPO="https://github.com/Temooochka/lapogradus"
COLAB="https://colab.research.google.com/drive/1WSAwVaIs0CsEbxNWQ2gFwNY8nX7dOQKx"
cp_() { mkdir -p "$DEST/$(dirname "$1")"; cp "$2" "$DEST/$1"; }

# 01–04: досье, презентация, ролик, айдентика
for f in dossier/ЛапоГрадус_досье_Bределев_БА-27-2.docx dossier/ЛапоГрадус_досье_Bределев_БА-27-2.pdf; do
  [ -f "$f" ] && cp_ "01_Досье/$(basename "$f")" "$f"
done
cp_ "02_Презентация/lapogradus_investor_deck.pptx" presentation/lapogradus_investor_deck.pptx
cp_ "02_Презентация/lapogradus_investor_deck.pdf" presentation/lapogradus_investor_deck.pdf
cp_ "03_Рекламный_ролик/lapogradus_ad.mp4" video/lapogradus_ad.mp4
cp_ "03_Рекламный_ролик/scenariy_rolika.md" video/script.md
for f in logo-horizontal-light logo-horizontal-dark logo-horizontal-mono-light logo-horizontal-mono-dark; do
  cp_ "04_Айдентика/logotip_$f.png" "brand/$f.png"
done
cp_ "04_Айдентика/znak_logo-mark.svg" assets/logo-mark.svg
for f in logo-mark-mono-light logo-mark-mono-dark; do cp_ "04_Айдентика/znak_$f.svg" "assets/$f.svg"; done
for f in poster key-visual identity-sheet; do cp_ "04_Айдентика/$f.png" "brand/$f.png"; done
for f in brand-guide.md json-prompt.json json-prompt.txt tokens.json; do cp_ "04_Айдентика/$f" "brand/$f"; done
for f in brand/generated/*.png; do cp_ "04_Айдентика/generaciya_$(basename "$f")" "$f"; done
for f in brand/fonts/*.ttf brand/fonts/OFL-*.txt; do cp_ "04_Айдентика/shrift_$(basename "$f")" "$f"; done

# 05–09: Napkin, Suno, Colab, GitHub, подкаст
cp_ "05_Napkin_ai/napkin_infographic.png" img/napkin_infographic.png
cp_ "05_Napkin_ai/zadanie_dlya_napkin.md" docs/napkin_brief.md
cp_ "07_Google_Colab/Lapogradus_data_analysis.ipynb" notebook/executed/Lapogradus_data_analysis.ipynb
cp_ "09_Подкаст/lapogradus_podcast.mp3" podcast/lapogradus_podcast.mp3
cp_ "09_Подкаст/oblozhka.png" podcast/cover.png
cp_ "09_Подкаст/scenariy_i_plan_prodvizheniya.md" podcast/script.md
for f in img/fig*.png; do cp_ "07_Google_Colab/grafik_$(basename "$f")" "$f"; done
for f in docs/*.md; do cp_ "10_Документация/$(basename "$f")" "$f"; done
for f in AGENTS.md README.md; do cp_ "10_Документация/$f" "$f"; done
cp_ "10_Документация/istochniki_SOURCES.md" references/SOURCES.md

# файлы-ссылки
mkdir -p "$DEST/08_GitHub" "$DEST/07_Google_Colab" "$DEST/06_Suno" "$DEST/05_Napkin_ai"
printf 'Ссылки на проект «ЛапоГрадус»\n\nСайт-прототип: %s/\nРепозиторий GitHub: %s\nСайт-прототип и материалы проекта (ролик, презентация, подкаст, ноутбук, айдентика, документация): %s/\n' "$SITE" "$REPO" "$SITE" > "$DEST/08_GitHub/ssylki.txt"
printf 'Ноутбук Google Colab (сохранён на Google Диске, все ячейки выполнены):\n%s\n\nИсполненная копия — рядом: 07_Google_Colab/Lapogradus_data_analysis.ipynb\n' "$COLAB" > "$DEST/07_Google_Colab/ssylka.txt"
python3 - "$DEST" <<'EOF'
import json, os, sys
dest = sys.argv[1]
d = json.load(open("dossier/local_data.json", encoding="utf-8"))
s = d.get("SUNO", {})
lines = ["Композиция «ЛапоГрадус — джингл» в Suno (бесплатный план).", ""]
if s.get("link"):
    lines.append("Выбранная версия — %s:" % s.get("chosen", ""))
    lines.append(s["link"])
    lines.append("")
    lines.append("Все четыре полных трека:")
    for t in s.get("tracks", []):
        lines.append("  %s-%d  %s  %s  %s" % (t["v"], t["n"], t["dur"], t["model"], t["url"]))
    lines.append("")
    lines.append("MP3-файл получить не удалось: на бесплатном плане 0 скачиваний, платный план не покупался.")
else:
    lines.append("Ссылки не записаны в dossier/local_data.json.")
open(os.path.join(dest, "06_Suno", "ssylki_na_kompozicii.txt"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
n = d.get("NAPKIN", {})
open(os.path.join(dest, "05_Napkin_ai", "ssylka.txt"), "w", encoding="utf-8").write(
    ("Схема «Как работает ЛапоГрадус» в Napkin.ai (доступ по ссылке, без входа):\n%s\n" % n["link"] if n.get("link") else "Ссылка не записана.\n"))
EOF
for n in 00_suno_sign_in_google.png 03_version_A_generated.png 05_downloads_unavailable_free_plan.png 10_song_page_A2.png 11_song_page_A2_styles.png; do
  [ -f "dossier/screenshots/suno/$n" ] && cp_ "06_Suno/skrinshot_$n" "dossier/screenshots/suno/$n"
done
for n in 19_brand_fonts_applied.png 20_share_anyone_link.png 21_export_dialog.png 22_link_opens_without_login.png; do
  [ -f "dossier/screenshots/napkin/$n" ] && cp_ "05_Napkin_ai/skrinshot_$n" "dossier/screenshots/napkin/$n"
done
for n in 01_project_overview.png 02_instructions.png 03_context_use.png; do
  [ -f "dossier/screenshots/zcode/$n" ] && cp_ "10_Документация/skrinshot_proekta_$n" "dossier/screenshots/zcode/$n"
done

# исходники без тяжёлых данных (их скачивает ноутбук) и без сборочных папок
ZIP="$DEST/10_Документация/lapogradus_isxodniki.zip"
git ls-files -co --exclude-standard | grep -v -E '^(data/raw/|dossier/screenshots/(colab|github|suno|napkin|disk)/|dossier/local_data\.json$|dossier/\.build/|video/build/|podcast/build/)' \
  | grep -v -E '\.(pyc|docx)$' | grep -v -E '/__pycache__/' > /tmp/lg_transfer_list.txt
rm -f "$ZIP"; zip -q -X "$ZIP" -@ < /tmp/lg_transfer_list.txt; rm -f /tmp/lg_transfer_list.txt

# описание папки
cat > "$DEST/00_Chto_zdes.txt" <<TXT
Проект «ЛапоГрадус» — погода под лапами
Автор: Бределев Артём Денисович, группа БА-27-2
Экзамен по курсу «Цифровой интеллект», 24.12.2026

01_Досье                  Word-досье (и PDF-копия): все задания, промпты, результаты, правки, скриншоты, рефлексия
02_Презентация            презентация для инвесторов, 7 слайдов (PowerPoint и PDF)
03_Рекламный_ролик        ролик 25 с (MP4) и его сценарий
04_Айдентика              знак, варианты логотипа, постер, лист стиля, ключевой визуал, JSON-промпт, шрифты
05_Napkin_ai              инфографика (PNG), задание, ссылка, скриншоты
06_Suno                   ссылки на композицию и все версии, задание, скриншоты
07_Google_Colab           исполненный ноутбук, ссылка на него в Colab, графики
08_GitHub                 ссылки на репозиторий и сайт-прототип
09_Подкаст                выпуск (MP3), обложка, сценарий и план продвижения
10_Дokumentaciya          концепция, модель и данные, журнал промптов, решения, протокол тестов, скриншоты проекта, исходники

Главные ссылки
  Сайт-прототип:   $SITE/
  Репозиторий:     $REPO
TXT
du -sh "$DEST" | cut -f1; find "$DEST" -type f | wc -l | tr -d ' '
