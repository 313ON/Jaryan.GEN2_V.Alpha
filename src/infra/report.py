import io
import json
import re
import sys
from datetime import datetime
from pathlib import Path

skill = Path(sys.argv[1])
sys.path.insert(0, str(skill / "scripts"))
from fa_pdf import draw_rtl_line, jalali_date, persian_digits, register_persian_fonts, rtl_paragraph, shape
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import HRFlowable, KeepTogether, SimpleDocTemplate, Spacer, Table, TableStyle

register_persian_fonts(skill / "assets" / "fonts")
report = json.load(sys.stdin.buffer)
stream = io.BytesIO()
margin = 18 * mm
page_width, page_height = A4
doc = SimpleDocTemplate(stream, pagesize=A4, leftMargin=margin, rightMargin=margin,
                        topMargin=36 * mm, bottomMargin=26 * mm, invariant=1,
                        title=report["title"], author="Jaryan SuperAdobe", pageCompression=1)
width = doc.width - 12
accent = HexColor("#105D55")
ink = HexColor("#193431")
muted = HexColor("#475F5D")
line = HexColor("#CBDEDA")
shade = HexColor("#EAF3F0")
coverage = pdfmetrics.getFont("Vazirmatn").face.charWidths
symbols = str.maketrans({"π": "pi", "Σ": "sum", "Δ": "delta ", "ᵢ": "_i", "ₒ": "_o",
                         "∑": "sum", "λ": "lambda", "ρ": "rho", "·": "·", "₁": "_1", "₂": "_2"})
controls = re.compile(r"[\x00-\x09\x0b-\x1f\u200e\u200f\u202a-\u202e\u2066-\u2069]")
latin = re.compile(r"[A-Za-z0-9]")
persian = re.compile(r"[\u0600-\u06ff]")
numeric = re.compile(r"(?<![\w\-.:@])[-+]?\d+(?:\.\d+)?(?![\w\-.@:/])", re.ASCII)


def style(name, size, color, bold=False):
    return ParagraphStyle(name, fontName="Vazirmatn-Bold" if bold else "Vazirmatn", fontSize=size,
                          alignment=2, leading=size * 1.82, textColor=color, allowWidows=0, allowOrphans=0)


title_style = style("title", 17, ink, True)
heading = style("section", 12, accent, True)
body = style("body", 10.5, ink)
status = style("status", 9.5, accent, True)
technical = style("technical", 8.25, muted)
technical.leading = 14.1
label = style("label", 9, muted, True)


def isolate(value):
    return "\u202a" + value + "\u202c"


def wrap_word(word, font, limit):
    def length(value):
        return pdfmetrics.stringWidth(shape(value), font.fontName, font.fontSize)
    while word:
        part = word[:128]
        while length(part) > limit - 10:
            part = part[:-1]
        yield isolate(part) if latin.search(part) and not persian.search(part) else part
        word = word[len(part):]


def paragraph(value, font=body, available=width):
    cleaned = controls.sub(" ", str(value)).translate(symbols)
    cleaned = "".join(char if ord(char) in coverage or char in "\n\u200c\u200d"
                      else f"[U+{ord(char):04X}]" for char in cleaned)
    rendered = []
    for text in cleaned.splitlines() or [""]:
        if persian.search(text):
            text = numeric.sub(lambda match: persian_digits(match[0]), text).replace(" · ", " ؛ ")
        if latin.search(text) and not persian.search(text) and pdfmetrics.stringWidth(
                text, font.fontName, font.fontSize) < available - 10:
            rendered.append(isolate(text))
        else:
            rendered.append(" ".join(chunk for word in text.split() for chunk in wrap_word(word, font, available)))
    return rtl_paragraph("\n".join(rendered), font, available)


def furniture(canvas, document):
    canvas.saveState()
    canvas.setFillColor(accent)
    canvas.roundRect(margin, page_height - margin - 38, doc.width, 38, 7, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Vazirmatn-Bold", 13)
    draw_rtl_line(canvas, page_width - margin - 14, page_height - margin - 24, "جریان  |  " + report["format"])
    identity = report["code"] + "  /  v" + str(report["version"])
    canvas.setFont("Vazirmatn", min(9, 230 / pdfmetrics.stringWidth(identity, "Vazirmatn", 1)))
    canvas.drawString(margin + 14, page_height - margin - 23, identity)
    canvas.setStrokeColor(line)
    canvas.line(margin, margin + 14, page_width - margin, margin + 14)
    canvas.setFont("Vazirmatn", 8.5)
    canvas.setFillColor(muted)
    draw_rtl_line(canvas, page_width - margin, margin, "پیش‌نویس برای بررسی  |  بدون تصویب و گواهی فنی")
    draw_rtl_line(canvas, margin + 48, margin, "صفحهٔ " + persian_digits(document.page))
    canvas.restoreState()


def metadata():
    issued = datetime.fromisoformat(report["at"].replace("Z", "+00:00"))
    year, month, day = jalali_date(issued.date())
    date = persian_digits(f"{year:04d}/{month:02d}/{day:02d}")
    rows = [
        ("پروژه", [paragraph(report["projectName"], body, width - 110), paragraph(report["projectId"], technical, width - 110)]),
        ("شناسهٔ سند", [paragraph(report["id"], technical, width - 110)]),
        ("زمان ثبت", [paragraph(date + "   ·   " + report["at"], technical, width - 110)]),
        ("تنظیم‌کننده", [paragraph(report["actor"], body, width - 110)]),
    ]
    table = Table([[cells, paragraph(name, label, 68)] for name, cells in rows], colWidths=[width - 86, 86])
    table.setStyle(TableStyle([
        ("ROWBACKGROUNDS", (0, 0), (-1, -1), [shade, HexColor("#F5F8F7")]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]))
    return table


def divider():
    return HRFlowable(width="100%", thickness=0.65, color=line, spaceBefore=10, spaceAfter=9)


story = [paragraph(report["title"], title_style), Spacer(1, 10), metadata(), Spacer(1, 6)]
for index, section in enumerate(report["sections"], start=1):
    lines = section["lines"]
    first = [divider(), paragraph(persian_digits(index) + "  |  " + section["header"], heading),
             paragraph(lines[0], status)]
    details = []
    tracing = False
    for item in lines[1:]:
        if item.startswith("مرجع: "):
            tracing = True
            details.append(Spacer(1, 5))
        details.append(paragraph(item, technical if tracing else body))
    if len(lines) <= 13 and sum(map(len, lines)) <= 1100:
        story.append(KeepTogether(first + details))
    else:
        story.extend([KeepTogether(first), *details])
notes = [divider(), paragraph("یادداشت مسئول گزارش", heading), paragraph(report["notes"] or "ندارد")]
fingerprint = [Spacer(1, 7), paragraph("اثر انگشت محتوای ثبت‌شده", label),
               paragraph("SHA-256: " + report["contentHash"], technical), paragraph(report["generator"], technical)]
if len(report["notes"]) <= 400:
    story.append(KeepTogether(notes + fingerprint))
else:
    story.extend([KeepTogether(notes[:2]), notes[2], KeepTogether(fingerprint)])
doc.build(story, onFirstPage=furniture, onLaterPages=furniture)
sys.stdout.buffer.write(stream.getvalue())
