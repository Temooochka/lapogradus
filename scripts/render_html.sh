#!/bin/sh
# Render an HTML file to PNG with headless Chrome.
# usage: render_html.sh <html> <out.png> <width> <height> [scale] [selectorless]
set -eu
HTML="$1"; OUT="$2"; W="${3:-1200}"; H="${4:-1600}"; S="${5:-2}"
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$(dirname "$OUT")"
"$CH" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
  --allow-file-access-from-files --force-device-scale-factor="$S" --window-size="$W,$H" \
  --virtual-time-budget=4000 --screenshot="$OUT" "file://$HTML" >/dev/null 2>&1
echo "rendered $OUT ($(stat -f%z "$OUT") bytes)"
