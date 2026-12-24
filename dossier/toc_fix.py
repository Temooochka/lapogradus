#!/usr/bin/env python3
"""Чистит оглавление после add_toc_placeholders.py (навык docx).

Скрипт навыка заполняет поле оглавления записями, но: первую запись оставляет и в абзасе с началом
поля (она повторяется), помечает записи стилем «Гиперссылка» (в Word оглавление получается синим
и подчёркнутым) и ставит выноску на 9026 twips — шире полосы набора. Здесь:
  • убирается повтор первой строки;
  • записи оглавления выглядят как обычный текст, разделы — полужирным;
  • точечные выноски выравниваются по правому краю полосы (8788 twips).

Использование: toc_fix.py <досье.docx>
"""
import re
import sys
import zipfile

TEXT_W = 8788  # ширина полосы набора, twips


def fix(xml):
    start = xml.rindex("<w:sdt>", 0, xml.index("TOC \\h"))  # блок оглавления — первый <w:sdt> перед командой TOC
    end = xml.index("</w:sdt>", start) + len("</w:sdt>")
    block = xml[start:end]

    def patch(m):
        p = m.group(0)
        if "TOC \\h" in p:  # абзац с началом поля: остаётся только начало поля, без повторной записи
            return re.sub(r"<w:hyperlink\b.*?</w:hyperlink>", "", p, flags=re.S)
        p = p.replace('w:pos="9026"', f'w:pos="{TEXT_W}"')
        # стиль «Гиперссылка» сидит внутри <w:rPr> записи — заменяем целиком, вложенных <w:rPr> быть не должно
        if 'w:val="TOC1"' in p:
            return p.replace('<w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>', "<w:rPr><w:b /><w:bCs /></w:rPr>")
        return p.replace('<w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>', "<w:rPr />")

    block = re.sub(r"<w:p>.*?</w:p>", patch, block, flags=re.S)
    return xml[:start] + block + xml[end:]


def main():
    path = sys.argv[1]
    src = zipfile.ZipFile(path)
    items = [(info, src.read(info.filename)) for info in src.infolist()]
    src.close()
    tmp = path + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as out:
        for info, data in items:
            if info.filename == "word/document.xml":
                data = fix(data.decode("utf-8")).encode("utf-8")
            out.writestr(info, data)
    import os
    os.replace(tmp, path)
    print(f"Оглавление приведено в порядок: {path}")


if __name__ == "__main__":
    main()
