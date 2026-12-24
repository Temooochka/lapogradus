"""Статические начертания фирменных шрифтов для PPTX/PDF (Unbounded и Onest распространяются как вариативные).

PowerPoint и LibreOffice выбирают начертание из вариативного шрифта по-разному, поэтому для офисных
документов создаются обычные TTF: Unbounded Black, Unbounded Medium, Onest (Regular + Bold), Onest Medium, Onest SemiBold.
Лицензия SIL OFL 1.1 допускает изменение шрифта; зарезервированных имён в лицензиях нет.

Usage: python make_static_fonts.py <project_root> [--install]
  --install — дополнительно положить файлы в ~/Library/Fonts (чтобы офисные программы видели начертания).
"""
import argparse
import shutil
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SPEC = [   # файл-источник, вес, семья, начертание
    ("Unbounded.ttf", 900, "Unbounded Black", "Regular"),
    ("Unbounded.ttf", 500, "Unbounded Medium", "Regular"),
    ("Onest.ttf", 400, "Onest", "Regular"),
    ("Onest.ttf", 700, "Onest", "Bold"),
    ("Onest.ttf", 500, "Onest Medium", "Regular"),
    ("Onest.ttf", 600, "Onest SemiBold", "Regular"),
]


def rename(font, family, style):
    full = family if style == "Regular" else f"{family} {style}"
    ps = full.replace(" ", "-")
    bold = style == "Bold"
    for rec in list(font["name"].names):
        if rec.nameID in (16, 17, 21, 22):                 # типографические имена убираем: каждая семья самостоятельна
            font["name"].names.remove(rec)
            continue
        text = {1: family, 2: style, 3: f"{full}; {font['OS/2'].usWeightClass}", 4: full, 6: ps, 16: family, 17: style}.get(rec.nameID)
        if text is not None:
            rec.string = text.encode(rec.getEncoding()) if rec.isUnicode() is False else text
    os2, head = font["OS/2"], font["head"]
    os2.usWeightClass = font["OS/2"].usWeightClass
    sel = os2.fsSelection
    os2.fsSelection = ((sel | 0b100000) & ~0b1000000) if bold else ((sel | 0b1000000) & ~0b100000)   # бит 5 — Bold, бит 6 — Regular (взаимоисключающие)
    os2.fsSelection &= ~0b1                                                          # не курсив
    head.macStyle = (head.macStyle | 0b1) if bold else (head.macStyle & ~0b1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--install", action="store_true")
    a = ap.parse_args()
    src = Path(a.root) / "brand" / "fonts"
    out = src / "static"
    out.mkdir(exist_ok=True)
    for old in out.glob("*.ttf"):
        old.unlink()
    for fname, wght, family, style in SPEC:
        f = TTFont(str(src / fname))
        inst = instancer.instantiateVariableFont(f, {"wght": wght}, inplace=False, updateFontNames=False)
        inst["OS/2"].usWeightClass = wght
        rename(inst, family, style)
        target = out / f"{family.replace(' ', '')}-{style}.ttf"
        inst.save(str(target))
        print(f"{target.name}: {family} / {style}, wght {wght}")
    if a.install:
        home = Path.home() / "Library" / "Fonts"
        for name in ("Unbounded.ttf", "Onest.ttf"):        # вариативные версии в системе не нужны — заменяем статикой
            (home / name).unlink(missing_ok=True)
        for f in out.glob("*.ttf"):
            shutil.copy(f, home / f.name)
        print("installed to", home)


if __name__ == "__main__":
    main()
