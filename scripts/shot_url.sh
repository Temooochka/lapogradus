#!/bin/sh
# Screenshot a URL (or an HTML file) with headless Chrome.
# usage: shot_url.sh <url> <out.png> <width> <height> [scale] [wait_ms]
set -eu
URL="$1"; OUT="$2"; W="${3:-1280}"; H="${4:-900}"; S="${5:-1}"; WAIT="${6:-6000}"
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$(dirname "$OUT")"
"$CH" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
  --allow-file-access-from-files --force-device-scale-factor="$S" --window-size="$W,$H" \
  --virtual-time-budget="$WAIT" --screenshot="$OUT" "$URL" >/dev/null 2>&1
echo "rendered $OUT ($(stat -f%z "$OUT") bytes)"
