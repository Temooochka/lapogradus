#!/bin/sh
# Сборка рекламного ролика: кадры PNG (render_frames.sh) + звук (make_audio.py) -> MP4 H.264 + AAC.
# Звук мастерится в два прохода: компрессия речи, затем нормализация к -15 LUFS / -1.5 dBTP (loudnorm, линейный режим).
# usage: assemble.sh <frames_dir> [out.mp4]
set -eu
P="$(cd "$(dirname "$0")/.." && pwd)"
FRAMES="${1:-/tmp/lg_vid_frames}"
OUT="${2:-$P/video/lapogradus_ad.mp4}"
FF="${FFMPEG:-ffmpeg}"
B="$P/video/build"
PRE="acompressor=threshold=-16dB:ratio=2.5:attack=8:release=150:makeup=3dB"

# 1) измерение (проход 1)
J=$("$FF" -hide_banner -nostats -i "$B/mix.wav" -af "$PRE,loudnorm=I=-15:TP=-1.5:LRA=9:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { printf '%s\n' "$J" | sed -n "s/.*\"$1\" *: *\"\{0,1\}\([^\",}]*\)\"\{0,1\}.*/\1/p"; }
LN="loudnorm=I=-15:TP=-1.5:LRA=9:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true"
# 2) мастеринг (проход 2) + ограничитель пиков
"$FF" -y -hide_banner -loglevel error -i "$B/mix.wav" -af "$PRE,$LN,alimiter=limit=0.841:level=false" -ar 48000 -ac 2 "$B/master.wav"
# 3) видео: 30 кадров/с, H.264, yuv420p (совместимо с любым плеером и соцсетями)
"$FF" -y -hide_banner -loglevel error -framerate 30 -i "$FRAMES/f_%04d.png" -i "$B/master.wav" \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -r 30 -g 60 \
  -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$OUT"
echo "video: $OUT"
"$FF" -hide_banner -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +I:|^ +Peak:" | tail -n 2
