#!/bin/sh
# Кодирование выпуска подкаста в MP3 после сборки (make_podcast.py): мягкая компрессия речи, пик не выше -1,5 dBTP.
# usage: build_podcast.sh <project_root>
set -eu
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
FF="${FFMPEG:-ffmpeg}"
B="$P/podcast/build"
"$FF" -y -hide_banner -loglevel error -i "$B/podcast.wav" \
  -af "acompressor=threshold=-18dB:ratio=2.5:attack=8:release=150:makeup=3dB,alimiter=limit=0.841:level=false" \
  -ar 44100 -ac 2 -c:a libmp3lame -b:a 192k "$P/podcast/lapogradus_podcast.mp3"
echo "audio: $P/podcast/lapogradus_podcast.mp3"
"$FF" -hide_banner -nostats -i "$P/podcast/lapogradus_podcast.mp3" -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +I:|^ +Peak:" | tail -n 2
