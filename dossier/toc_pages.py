#!/usr/bin/env python3
"""Номера страниц для оглавления досье — по PDF, отрендеренному из только что собранного файла.

Оглавление в досье — поле Word: без обновления в нём стоят заготовки. Чтобы заготовки показывали
настоящие номера (и чтобы PDF-копия досье была с правильным оглавлением), заголовки первых двух
уровней ищутся в тексте страниц PDF, и номер страницы выводится в формате аргумента --entries
скрипта add_toc_placeholders.py.

Использование: toc_pages.py <досье.docx> <досье.pdf> > entries.json
"""
import json
import re
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def norm(text):
    return re.sub(r"\s+", "", text)


def headings(docx_path):
    """Заголовки уровней 1–2 в порядке следования — до того, как в файл добавлены заготовки оглавления."""
    root = ET.fromstring(zipfile.ZipFile(docx_path).read("word/document.xml"))
    out = []
    for p in root.iter(W + "p"):
        style = p.find(f"{W}pPr/{W}pStyle")
        sid = style.get(W + "val") if style is not None else ""
        m = re.fullmatch(r"Heading([12])", sid)
        if m:
            text = "".join(t.text or "" for t in p.iter(W + "t"))
            if text.strip():
                out.append((int(m.group(1)), text.strip()))
    return out


def pages(pdf_path):
    text = subprocess.run(["pdftotext", "-layout", pdf_path, "-"], capture_output=True, check=True).stdout.decode("utf-8")
    return [[norm(l) for l in page.split("\n") if l.strip()] for page in text.split("\f")]


def find(lines_by_page, heading, start):
    """Ищем заголовок как отдельную строку (или пару соседних строк, если он перенёсся)."""
    target = norm(heading)
    for i in range(start, len(lines_by_page)):
        lines = lines_by_page[i]
        for j, line in enumerate(lines):
            if line == target or (j + 1 < len(lines) and line + lines[j + 1] == target):
                return i
    return None


def main():
    docx_path, pdf_path = sys.argv[1], sys.argv[2]
    hs = headings(docx_path)
    book = pages(pdf_path)
    entries, cursor, offset, missing = [], 0, None, 0
    for level, text in hs:
        idx = find(book, text, cursor)
        if idx is None:
            missing += 1
            page = ""
        else:
            cursor = idx
            if offset is None:
                offset = idx  # первый заголовок открывает основную часть: его страница в PDF = страница «1»
            page = str(idx - offset + 1)
        entries.append({"level": level, "text": text, "page": page})
    print(json.dumps(entries, ensure_ascii=False))
    print(f"заголовков {len(hs)}, страниц в PDF {len(book)}, не найдено {missing}", file=sys.stderr)
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
