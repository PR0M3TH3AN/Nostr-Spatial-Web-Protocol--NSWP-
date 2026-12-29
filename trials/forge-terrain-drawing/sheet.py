import sys, re, weasyprint, pypdfium2
from weasyprint.text.fonts import FontConfiguration
src, out, w, h, scale = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
pdf = weasyprint.HTML(src).write_pdf()
doc = pypdfium2.PdfDocument(pdf)
doc[0].render(scale=scale*96/72).to_pil().convert("RGB").save(out)
print(out, len(doc))
