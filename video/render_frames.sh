#!/bin/sh
# Рендер кадров рекламного ролика: scene.html?t=i/fps -> PNG (headless Chrome, несколько воркеров).
# usage: render_frames.sh <out_dir> [fps] [seconds] [workers]
# Переменная URL_EXTRA добавляется к URL сцены (например "&url=https://example.github.io/lapogradus").
set -eu
P="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-/tmp/lg_vid_frames}"; FPS="${2:-30}"; DUR="${3:-25}"; WORKERS="${4:-10}"
URL_EXTRA="${URL_EXTRA:-}"
CH="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
mkdir -p "$OUT"
N=$((FPS * DUR))
w=0
while [ "$w" -lt "$WORKERS" ]; do
  (
    i=$w
    while [ "$i" -lt "$N" ]; do
      t=$(awk -v i="$i" -v f="$FPS" 'BEGIN{printf "%.4f", i/f}')
      f=$(printf "%s/f_%04d.png" "$OUT" "$i")
      # существующие кадры не перерисовываются — прерванный рендер можно просто запустить снова
      if [ ! -s "$f" ]; then
        "$CH" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
          --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1920,1080 \
          --user-data-dir="$OUT/.prof_$w" --virtual-time-budget=1500 \
          --screenshot="$f" "file://$P/video/src/scene.html?t=$t$URL_EXTRA" >/dev/null 2>&1 || echo "FAIL frame $i"
      fi
      i=$((i + WORKERS))
    done
  ) &
  w=$((w + 1))
done
wait
echo "frames: $(ls "$OUT"/f_*.png | wc -l | tr -d ' ') of $N in $OUT"
