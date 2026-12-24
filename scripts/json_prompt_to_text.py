"""Собирает текстовый промпт для генератора изображений из структурированного JSON-промпта.

Usage:  python json_prompt_to_text.py <project_root>
Читает brand/json-prompt.json, пишет brand/json-prompt.txt (то, что реально отправлено в генератор).
"""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
j = json.loads((root / "brand" / "json-prompt.json").read_text(encoding="utf-8"))
scale = j["color"]["thermal_scale"]
hx = lambda s: s.split(" ")[0]           # «#2F80ED (Прохладно)» → «#2F80ED»
parts = [
    # итерация v2: короче и с цветами в начале каждого предложения — так генератор реже их теряет
    "Flat vector illustration, square, top-down view: a huge paw print on dark navy asphalt " + hx(j["color"]["background"]) + " with fine grain.",
    "The paw is four round toes and one soft triangular pad, solid flat colors, no outlines.",
    "Left toes are blue " + hx(scale[0]) + " and green " + hx(scale[1]) + ", right toes are amber " + hx(scale[2]) + " and red " + hx(scale[3]) +
    ", the big central pad is cream " + hx(j["color"]["light"]) + ".",
    "Right edge: a tall vertical temperature scale bar, blue at the bottom, then green, amber, red at the top, with a small marker and a big red number " + j["typography"]["number_text"] + ".",
    "Top-left: a wide rounded geometric headline in cream: «" + j["typography"]["headline_text"] + "». Lower-left: a small rounded cream card with one short line.",
    "A tiny dog silhouette walks on the asphalt. Mood: " + j["style"]["mood"] + ". Generous dark negative space.",
    "No " + ", no ".join(j["style"]["avoid"]) + ".",
]
text = " ".join(parts)
(root / "brand" / "json-prompt.txt").write_text(text, encoding="utf-8")
print(len(text.split()), "words")
print(text)
