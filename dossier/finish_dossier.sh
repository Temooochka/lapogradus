#!/bin/bash
# Сборка досье целиком: файл Word → оглавление с настоящими номерами страниц → поля номеров →
# самопроверка → PDF-копия (для просмотра без фирменных шрифтов).
# Запуск из любой папки: bash dossier/finish_dossier.sh
set -euo pipefail
cd "$(dirname "$0")/.."
TOOLS="${ZCODE_TOOLS_DIR:-$HOME/.zcode/workspace/7fa8678b-6b79-4473-adf2-58903e09acbb/tools}"
SCRIPTS="${DOCX_SCRIPTS:-$HOME/.zcode/cli/plugins/cache/zcode-plugins-official/documents/0.2.10/skills/docx/scripts}"
BIN="$HOME/.zcode/preinstalled-tools/production/bin"
PY="$(command -v zcode-python || command -v python3)"
NAME="ЛапоГрадус_досье_Bределев_БА-27-2"
OUT="dossier/$NAME.docx"
TMP="$(mktemp -d /tmp/lg_dossier.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
to_pdf() {  # $1 — docx, $2 — папка результата
  python3 "$HOME/.zcode/cli/plugins/cache/zcode-plugins-official/presentations/0.2.10/scripts/zcode_libreoffice.py" run -- \
    --convert-to pdf --outdir "$2" "$1" >/dev/null 2>&1
}

NODE_PATH="$TOOLS/node_modules" node dossier/build_dossier.js
# 1) промежуточный PDF нужен только для номеров страниц: основная часть нумеруется с 1 и от оглавления не зависит
to_pdf "$OUT" "$TMP"
ENTRIES="$(PATH="$BIN:$PATH" "$PY" dossier/toc_pages.py "$OUT" "$TMP/$NAME.pdf")"
# 2) заготовки оглавления — два уровня, с настоящими номерами; поля и настройки оглавления исправляет тот же скрипт
"$PY" "$SCRIPTS/add_toc_placeholders.py" "$OUT" --entries "$ENTRIES" | tail -1
python3 -I dossier/toc_fix.py "$OUT"
"$PY" "$SCRIPTS/fix_footer_fields.py" "$OUT" | tail -1
"$PY" "$SCRIPTS/postcheck.py" "$OUT"
# 3) итоговый PDF — рядом с Word-файлом
to_pdf "$OUT" "dossier"
ls -la dossier/"$NAME".* | awk '{print $5, $9}'
