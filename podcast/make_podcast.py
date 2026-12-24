"""Сборка выпуска подкаста: реплики двух голосов (Silero TTS) + музыкальная вступительная тема.

Usage: python make_podcast.py <project_root> [--jingle path.wav]
На входе: podcast/build/vo_N.wav и timing.json (делает video/tts_vo.py . podcast).
На выходе: podcast/build/podcast.wav (48 кГц, стерео) — дальше ffmpeg кодирует в MP3.
"""
import argparse
import json
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "video"))
from make_audio import SR, music, read_wav   # noqa: E402  (общие синтезаторы подложки)

PAUSE_SAME, PAUSE_TURN, INTRO, OUTRO = 0.28, 0.46, 3.2, 3.6


def fade(x, a, r):
    n = len(x)
    return x * np.clip(np.arange(n) / (a * SR), 0, 1) * np.clip((n - np.arange(n)) / (r * SR), 0, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--jingle")
    a = ap.parse_args()
    b = Path(a.root) / "podcast" / "build"
    timing = json.loads((b / "timing.json").read_text(encoding="utf-8"))
    src = json.loads((b.parent / "vo_lines.json").read_text(encoding="utf-8"))   # кто говорит
    lines = [{**t, "speaker": x.get("speaker", "xenia"), "role": x.get("role", "")} for t, x in zip(timing, src)]
    clips = [read_wav(b / l["file"]) for l in lines]
    for c in clips:                                     # выравнивание громкости голосов
        c *= 0.8 / np.abs(c).max()

    total = INTRO + sum(len(c) for c in clips) / SR + OUTRO
    for i in range(1, len(clips)):
        total += PAUSE_TURN if lines[i]["speaker"] != lines[i - 1]["speaker"] else PAUSE_SAME
    n = int(total * SR) + SR
    vo = np.zeros(n)
    t = INTRO
    marks = []
    for i, (l, c) in enumerate(zip(lines, clips)):
        if i:
            t += PAUSE_TURN if l["speaker"] != lines[i - 1]["speaker"] else PAUSE_SAME
        k = int(t * SR)
        vo[k:k + len(c)] += c
        marks.append({"n": i + 1, "role": l.get("role", l["speaker"]), "speaker": l["speaker"], "start": round(t, 2), "end": round(t + len(c) / SR, 2), "text": l["text"]})
        t += len(c) / SR
    n = int((t + OUTRO) * SR)
    vo = vo[:n]

    if a.jingle:
        bed = read_wav(a.jingle)
        if len(bed) < n:
            bed = np.pad(bed, (0, n - len(bed)))
        bed = bed[:n]
        kind = "jingle"
    else:
        bed = music(n / SR + 2.5)[:n]
        kind = "synth"
    bed = bed / np.abs(bed).max()
    # тема громко в начале и в конце, под речью — тихо
    env = np.ones(n)
    s0, s1 = int(INTRO * SR), int((t + 0.2) * SR)
    env[s0:s1] = 0.16
    ramp = int(0.6 * SR)
    env[s0 - ramp:s0] = np.linspace(1, 0.16, ramp)
    m = min(ramp, n - s1)
    env[s1:s1 + m] = np.linspace(0.16, 1, m)
    bed = bed * 0.2 * env
    bed = fade(bed, 0.3, 1.6)

    mix = vo + bed
    mix = fade(mix, 0.05, 1.2)
    mix *= 0.89 / np.abs(mix).max()
    with wave.open(str(b / "podcast.wav"), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.stack([mix, mix], 1) * 32767).astype(np.int16).tobytes())
    (b / "podcast_timing.json").write_text(json.dumps({"dur": round(n / SR, 2), "bed": kind, "lines": marks}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"podcast.wav: {n / SR:.1f} s, реплик: {len(clips)}, слов: {sum(len(l['text'].split()) for l in lines)}, тема: {kind}")


if __name__ == "__main__":
    main()
