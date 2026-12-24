"""Звуковая дорожка рекламного ролика: озвучка (Silero TTS) + музыкальная подложка + звуковые акценты.

Всё считается локально numpy-синтезом (без облака и оплаты).
Если передан --jingle (WAV), вместо синтезированной подложки берётся он — так в ролик встаёт джингл из Suno.

Usage: python make_audio.py <project_root> [--jingle path.wav] [--dur 25.0]
Результат: <project_root>/video/build/mix.wav (48 кГц, стерео).
"""
import argparse
import json
import wave
from pathlib import Path

import numpy as np

SR = 48000
VO_START = [0.5, 5.0, 11.5, 18.7]      # на какие секунды ставятся реплики vo_1..vo_4


def read_wav(path):
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR, f"{path}: {w.getframerate()} Hz, ожидалось {SR}"
        ch, sw = w.getnchannels(), w.getsampwidth()
        raw = w.readframes(w.getnframes())
    if sw == 2:
        x = np.frombuffer(raw, np.int16).astype(np.float64) / 32768
    elif sw == 4:
        x = np.frombuffer(raw, np.int32).astype(np.float64) / 2147483648
    else:
        x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x.reshape(-1, ch).mean(axis=1)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def place(buf, x, t0, gain=1.0):
    i = int(round(t0 * SR))
    if i >= len(buf):
        return
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * gain


def pluck(f, dur=0.9, decay=5.0):
    """Мягкая «гитарная» струна: гармонический ряд с быстрым затуханием верхних."""
    t = np.arange(int(dur * SR)) / SR
    y = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(4 * np.pi * f * t) * np.exp(-3 * t) + 0.2 * np.sin(6 * np.pi * f * t) * np.exp(-6 * t)
    return y * (1 - np.exp(-t / 0.004)) * np.exp(-decay * t)


def lead(f, dur):
    """«Свистулька» мелодии: синус с вибрато, мягкая атака и релиз."""
    t = np.arange(int(dur * SR)) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t)
    y = np.sin(2 * np.pi * f * vib * t) + 0.18 * np.sin(4 * np.pi * f * t)
    e = (1 - np.exp(-t / 0.03)) * np.clip((dur - t) / 0.14, 0, 1)
    return y * e


def pad(freqs, dur):
    t = np.arange(int(dur * SR)) / SR
    y = sum(np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t) + 0.3 * np.sin(4 * np.pi * f * t) for f in freqs)
    e = (1 - np.exp(-t / 0.35)) * np.clip((dur - t) / 0.4, 0, 1)
    return y * e / (3 * len(freqs))


def kick():
    t = np.arange(int(0.3 * SR)) / SR
    ph = 2 * np.pi * np.cumsum(45 + 110 * np.exp(-t / 0.045)) / SR
    return np.sin(ph) * np.exp(-t / 0.11) * (1 - np.exp(-t / 0.002))


def hat(dur=0.04, decay=90):
    rng = np.random.default_rng(7)
    n = int(dur * SR)
    x = rng.standard_normal(n)
    hp = x - np.convolve(x, np.ones(6) / 6, mode="same")          # грубый high-pass
    return hp * np.exp(-decay * np.arange(n) / SR)


def whoosh(dur=0.55):
    rng = np.random.default_rng(11)
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    out = np.zeros(n)
    # «свист» — полосовой шум, чей центр подъезжает вверх
    for k in range(0, n, 480):
        width = int(24 - 16 * (k / n))                            # широкое окно = низкие частоты в начале
        seg = x[max(0, k - width):k + width]
        out[k:k + 480] = seg.mean() if len(seg) else 0
    hp = out - np.convolve(out, np.ones(40) / 40, mode="same")
    return hp * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5


def ding():
    t = np.arange(int(1.2 * SR)) / SR
    return (np.sin(2 * np.pi * 1046.5 * t) + 0.6 * np.sin(2 * np.pi * 1568 * t) + 0.25 * np.sin(2 * np.pi * 2093 * t)) * np.exp(-4.5 * t) * (1 - np.exp(-t / 0.003))


def pop():
    t = np.arange(int(0.12 * SR)) / SR
    ph = 2 * np.pi * np.cumsum(520 + 900 * t / 0.12) / SR
    return np.sin(ph) * np.exp(-28 * t)


def music(dur):
    """Подложка: 96 BPM, бар 2,5 с, C — G — Am — F, финальный бар разрешается в тонику."""
    n = int(dur * SR)
    buf = np.zeros(n)
    beat, eighth = 0.625, 0.3125
    C, G, Am, F = [60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]
    root = {0: 36, 1: 43, 2: 45, 3: 41}
    bars = [C, G, Am, F, C, G, Am, F, F, C]
    melody = {   # (бар, восьмая, длина в восьмых, нота MIDI)
        2: [(0, 2, 76), (2, 2, 79), (4, 4, 81)], 3: [(0, 3, 79), (3, 1, 76), (4, 4, 74)],
        4: [(0, 2, 72), (2, 1, 74), (3, 5, 76)], 5: [(0, 4, 79), (4, 2, 76), (6, 2, 74)],
        6: [(0, 3, 72), (3, 1, 69), (4, 4, 72)], 7: [(0, 4, 74), (4, 4, 76)], 9: [(0, 8, 72)],
    }
    for b, bar in enumerate(bars):
        t0 = b * 4 * beat
        if t0 >= dur:
            break
        place(buf, pad([midi(m + 12) for m in bar], min(4 * beat, dur - t0)), t0, 0.5)
        for e8 in range(8):
            te = t0 + e8 * eighth
            if te >= dur:
                break
            chord_i = b % 4
            if e8 in (0, 4):
                place(buf, pluck(midi(root[chord_i] + 12), 0.8, 6), te, 0.5)
            if b < 8 and e8 in (0, 4):
                place(buf, kick(), te, 0.55)
            if b < 8 and e8 % 2 == 1:
                place(buf, hat(), te, 0.12)
            tone = bar[[0, 1, 2, 1, 0, 1, 2, 1][e8]] + 24
            place(buf, pluck(midi(tone), 0.7, 7), te, 0.16 if e8 % 2 else 0.24)
        for (e8, ln, note) in melody.get(b, []):
            place(buf, lead(midi(note), ln * eighth * 0.95), t0 + e8 * eighth, 0.11)
    return buf


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--jingle")
    ap.add_argument("--dur", type=float, default=25.0)
    a = ap.parse_args()
    build = Path(a.root) / "video" / "build"
    dur, n = a.dur, int(a.dur * SR)

    vo = np.zeros(n)
    timing = json.loads((build / "timing.json").read_text(encoding="utf-8"))
    for item, t0 in zip(timing, VO_START):
        x = read_wav(build / item["file"])
        item["start"] = t0
        item["end"] = round(t0 + len(x) / SR, 3)
        place(vo, x, t0)
    vo *= 0.9 / np.abs(vo).max()

    if a.jingle:
        bed = read_wav(a.jingle)
        if len(bed) < n:
            bed = np.pad(bed, (0, n - len(bed)))
        bed = bed[:n] * 0.22 / max(np.abs(bed).max(), 1e-9)
        kind = "jingle"
    else:
        bed = music(dur) * 0.3 / np.abs(music(dur)).max()
        kind = "synth"

    sfx = np.zeros(n)
    place(sfx, whoosh(), 4.25, 0.5); place(sfx, whoosh(), 10.95, 0.5); place(sfx, whoosh(), 18.15, 0.5)
    place(sfx, ding(), 7.6, 0.35)
    for t in (13.9, 14.3, 20.6):
        place(sfx, pop(), t, 0.3)
    for k, f in enumerate((1046.5, 1318.5, 1568, 2093)):
        place(sfx, pluck(f, 0.6, 6), 18.85 + 0.06 * k, 0.22)

    # ducking: подложка притихает под речью (атака 60 мс, релиз 450 мс)
    env = np.abs(vo)
    k = int(0.05 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    target = np.where(env > 0.02, 0.5, 1.0)
    duck = np.empty(n)
    acc = 1.0
    a_att, a_rel = 1 - np.exp(-1 / (0.06 * SR)), 1 - np.exp(-1 / (0.45 * SR))
    for i in range(n):
        tg = target[i]
        acc += (tg - acc) * (a_att if tg < acc else a_rel)
        duck[i] = acc

    mix = vo + bed * duck + sfx
    mix *= np.clip(np.arange(n) / (0.25 * SR), 0, 1)                       # появление
    mix *= np.clip((n - np.arange(n)) / (1.4 * SR), 0, 1)                  # уход в конце
    mix *= 0.89 / np.abs(mix).max()
    stereo = np.stack([mix, mix], axis=1)
    out = build / "mix.wav"
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((stereo * 32767).astype(np.int16).tobytes())
    (build / "audio_timing.json").write_text(json.dumps({"bed": kind, "dur": a.dur, "vo": timing}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"mix.wav {a.dur} s, подложка: {kind}; реплики на", [t["start"] for t in timing])


if __name__ == "__main__":
    main()
