"""Озвучка рекламного ролика локальной Silero TTS (без облака, без оплаты).

Usage: python tts_vo.py <project_root> <task_dir_name>
Читает <task_dir>/vo_lines.json (список реплик), пишет WAV 48 кГц и timing.json с длительностями.
"""
import json
import sys
import time
import wave
from pathlib import Path

import numpy as np
import torch
from silero import silero_tts

root, task = Path(sys.argv[1]), sys.argv[2]
out = root / task / "build"
out.mkdir(parents=True, exist_ok=True)
lines = json.loads((root / task / "vo_lines.json").read_text(encoding="utf-8"))
torch.set_num_threads(4)
model, _ = silero_tts(language="ru", speaker="v4_ru")

timing, clips = [], []
for i, line in enumerate(lines, 1):
    audio = model.apply_tts(text=line["say"], speaker=line.get("speaker", "xenia"), sample_rate=48000)
    if isinstance(audio, (list, tuple)):
        audio = audio[0]
    pcm = (audio.detach().cpu().numpy() * 32767).astype(np.int16)
    # убираем тишину по краям, оставляя 60 мс
    env = np.abs(pcm.astype(np.float32))
    idx = np.nonzero(env > env.max() * 0.02)[0]
    pad = int(0.06 * 48000)
    a, b = max(0, idx[0] - pad), min(len(pcm), idx[-1] + pad)
    pcm = pcm[a:b]
    path = out / f"vo_{i}.wav"
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); w.writeframes(pcm.tobytes())
    dur = len(pcm) / 48000
    timing.append({"n": i, "speaker": line.get("speaker", "xenia"), "text": line["text"], "dur": round(dur, 3), "words": len(line["say"].split()), "file": path.name})
    print(f"{i}: {dur:.2f} s, {len(line['say'].split())} слов -> {path.name}", flush=True)
(out / "timing.json").write_text(json.dumps(timing, ensure_ascii=False, indent=2), encoding="utf-8")
print("total speech:", round(sum(t["dur"] for t in timing), 2), "s")
