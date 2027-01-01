"""Builds a tiny text PDF in memory, so scanner tests don't need a binary fixture."""

from __future__ import annotations

import random
import zlib


def make_pdf(pages: list[list[str]]) -> bytes:
    objects: list[str] = []

    def add(obj: str) -> int:
        objects.append(obj)
        return len(objects)

    font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    contents = []
    for lines in pages:
        text = " ".join("(%s) Tj T*" % line.replace("(", r"\(").replace(")", r"\)") for line in lines)
        stream = f"BT /F1 10 Tf 40 800 Td 13 TL {text} ET"
        contents.append(add(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream"))
    pages_id = len(objects) + len(pages) + 1
    page_ids = [
        add(f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 595 842] /Contents {c} 0 R "
            f"/Resources << /Font << /F1 {font} 0 R >> >> >>")
        for c in contents
    ]
    add("<< /Type /Pages /Kids [%s] /Count %d >>" % (" ".join(f"{p} 0 R" for p in page_ids), len(page_ids)))
    catalog = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>")

    out = b"%PDF-1.4\n"
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n{obj}\nendobj\n".encode("latin-1")
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


SAMPLE_DRHP = [
    ["RISK FACTORS", "Our top 10 customers contributed 62.4% of our revenue from operations in Fiscal 2025,",
     "and the loss of any of them could adversely affect us.", "We have incurred losses in the past and may continue to do so."],
    ["OUTSTANDING LITIGATION", "There are outstanding litigation proceedings involving our Company. Claims",
     "against us aggregating to Rs. 142.5 crore are pending before various courts.",
     "Certain criminal proceedings are pending against our Promoters in Mumbai."],
    ["THE OFFER", "The Offer comprises a Fresh Issue of Rs. 300 crore and an Offer for Sale of",
     "Rs. 1,200 crore by the Selling Shareholders. We intend to use Rs. 75 crore",
     "towards general corporate purposes. Additional text so the page has enough characters to read."],
]


# ── a prospectus of the size real ones have, all of it made up ──

_WORDS = ("the our company offer equity shares may fiscal board directors promoters revenue from operations business which certain under "
          "act regulations period ended stated total assets and of in to for with has been is are a by or as on any other further").split()
_RUN = "q 0.000009 0 595.56 842.04 re\nW* n\nBT\n0 g 0 G /F%d 8.04 Tf 0 Tc 0 Tw 1 0 0 1 0 0 Tm %.3f %.2f TD[%s]TJ\nET\nQ\n"


def make_prospectus(pages: int = 600, megabytes: float = 25, seed: int = 7) -> bytes:
    """Words in pieces with a gap after each, tables of figures with their lines, and pictures: as costly to read as the real ones
    (40 KB of instructions and 4,000 letters a page). SAMPLE_DRHP's sentences are in it, on pages 21, 41 and 61."""
    dice, objects = random.Random(seed), []

    def add(head: str, stream: bytes | None = None) -> int:
        objects.append(head.encode() if stream is None else f"<< {head} /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")
        return len(objects)

    def pieces(text: str) -> str:
        cut, out = 0, []
        while cut < len(text):
            step = dice.randint(1, 4)
            out.append("(%s)%d" % (text[cut:cut + step].replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)"), dice.randint(-9, 16)))
            cut += step
        return "".join(out)

    widths = " ".join(["500"] * 224)
    fonts = [add(f"<< /Type /Font /Subtype /TrueType /BaseFont /{name} /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [{widths}] >>")
             for name in ("TimesNewRomanPSMT", "TimesNewRomanPS-BoldMT", "ArialMT")]
    resources = "/Font << " + " ".join(f"/F{i} {f} 0 R" for i, f in enumerate(fonts)) + " >>"
    picture_bytes = int(megabytes * 1e6) // (pages // 6)
    made = []  # the list of all pages is written last; its number is put in for the @ then
    for number in range(pages):
        said = SAMPLE_DRHP[number // 20 - 1] if number in (20, 40, 60) else []
        runs = [(42.0, 800.0 - 13 * i, line) for i, line in enumerate(said)]
        for row in range(len(said), 58):
            y = 800 - 13 * row
            if number % 3 == 2:  # a table
                runs.append((42.0, y, " ".join(dice.choices(_WORDS, k=4))))
                runs += [(x, y, f"{dice.randint(1, 99999):,}.{dice.randint(0, 99):02d}") for x in (250.0, 330.0, 410.0, 490.0)]
            else:
                runs += [(x, y, " ".join(dice.choices(_WORDS, k=5)) + " ") for x in (42.0, 215.0, 390.0)]
        text = "".join(_RUN % (dice.randint(0, 2), x, y, pieces(t)) for x, y, t in runs)
        lines = "".join("%.2f %.2f %.2f 0.48 re f*\n" % (40, 798 - 13 * i, 515) for i in range(58)) if number % 3 == 2 else ""
        picture = ""
        if number % 6 == 5:
            image = add("/Type /XObject /Subtype /Image /Width 1200 /Height 800 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", dice.randbytes(picture_bytes))
            picture, text = f"/XObject << /I0 {image} 0 R >>", text + "q 500 0 0 300 40 40 cm /I0 Do Q\n"
        content = add("/Filter /FlateDecode", zlib.compress((text + lines).encode("latin-1"), 6))
        made.append(add(f"<< /Type /Page /Parent @ 0 R /MediaBox [0 0 595 842] /Contents {content} 0 R /Resources << {resources} {picture} >> >>"))
    parent = add("<< /Type /Pages /Kids [%s] /Count %d >>" % (" ".join(f"{p} 0 R" for p in made), pages))
    for page in made:
        objects[page - 1] = objects[page - 1].replace(b"@", str(parent).encode(), 1)
    catalog = add(f"<< /Type /Catalog /Pages {parent} 0 R >>")

    out, offsets = [b"%PDF-1.6\n"], []
    size = len(out[0])
    for number, body in enumerate(objects, start=1):
        offsets.append(size)
        out.append(b"%d 0 obj\n" % number + body + b"\nendobj\n")
        size += len(out[-1])
    out.append(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode() + b"".join(b"%010d 00000 n \n" % o for o in offsets))
    out.append(f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R >>\nstartxref\n{size}\n%%EOF\n".encode())
    return b"".join(out)
