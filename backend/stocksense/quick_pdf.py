"""
The letters of a PDF page, in the order the page prints them and without spaces: enough to tell whether a page
can hold a certain sentence, in a tenth of the time pypdf takes to lay its words out.

Where a word ends and a line begins isn't written in most PDFs. pypdf works it out from the position of every
piece of text, and that, with reading each number of each drawing, is where its time goes. Here one regular
expression picks the text out of the page's instructions. pypdf still opens the file, unpacks the page and says
which letter each code of a font means, so the letters are the same.

`Letters.of(page)` gives None whenever anything on the page is unusual. Then the page has to be read in full.
"""

from __future__ import annotations

import re

_W = rb"[\x00\t\n\x0c\r ]"  # what a PDF calls white space
_END = rb"(?![^\x00\t\n\x0c\r ()<>\[\]{}/%])"  # an instruction ends here
_NUMBER = rb"[-+.\d]++"
_NAME = rb"/([^\x00\t\n\x0c\r ()<>\[\]{}/%]*+)"
_INNER = rb"\((?:[^()\\]++|\\.)*+\)"
_STRING = rb"\((?:[^()\\]++|\\.|" + _INNER + rb")*+\)"
_HEX = rb"<[0-9A-Fa-f\x00\t\n\x0c\r ]*+>"
_PLAIN_DICT = rb"<<(?:[^<>()%]++|" + _STRING + rb"|" + _HEX + rb")*+>>"
_DICT = rb"<<(?:[^<>()%]++|" + _STRING + rb"|" + _HEX + rb"|" + _PLAIN_DICT + rb")*+>>"

# Each repeat gives nothing back (++, *+), and what fits none of the first four ends the page: the time grows with the page's length only.
_TOKEN = re.compile(
    rb"\[((?:[-+.\d\x00\t\n\x0c\r ]++|" + _STRING + rb"|" + _HEX + rb")*+)\](?:" + _W + rb"*+(TJ)" + _END + rb")?"  # 1 2: pieces of text with their gaps
    rb"|((?:" + _STRING + rb"|" + _HEX + rb")" + _W + rb"*+(?:Tj" + _END + rb"|['\"])"  # 3: one piece, or a row of them with a step before each
    rb"(?:(?:" + _W + rb"*+" + _NUMBER + _W + rb"++" + _NUMBER + _W + rb"*+T[dD])?+" + _W + rb"*+(?:" + _STRING + rb"|" + _HEX + rb")" + _W + rb"*+Tj" + _END + rb")*+)"
    rb"|" + _DICT +
    rb"|" + _NAME + rb"(?:" + _W + rb"++" + _NUMBER + _W + rb"*+(Tf)" + _END + rb"|" + _W + rb"*+(Do)" + _END + rb")?"  # 4 5 6: a font, or a drawing kept elsewhere
    rb"|(?<![^\x00\t\n\x0c\r \])>])(q|Q|BI|T[jJf]|Do)" + _END +  # 7
    rb"|([(<\[%])",  # 8
    re.DOTALL)
_PIECE = re.compile(_STRING + rb"|" + _HEX, re.DOTALL)
_ESCAPE = re.compile(rb"\\([0-7]{1,3}|\r\n|.)", re.DOTALL)
_ESCAPED = {**{bytes([c]): bytes([c]) for c in b"()/\\ %<>[]#_&$"}, b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"\b", b"f": b"\f",
            b"\r\n": b"", b"\n": b"", b"\r": b""}
_RIGHT_TO_LEFT = re.compile("[\u0590-\u08ff\u200f\u202a-\u202e\u2066-\u2069\ufb1d-\ufdff\ufe70-\ufeff]")  # pypdf turns these round

_HALVES = re.compile("[\ud800-\udfff\U00010000-\U0010ffff]")  # a letter in two halves, which may come from two strings

MAX_KEPT = 200_000  # letters of fonts kept from page to page
# A page with more of these is left to pypdf, which has limits of its own.
MAX_DEPTH = 3  # drawings inside drawings
MAX_DRAWINGS = 200  # with text or lines, on one page
MAX_STEPS = 2_000_000  # that pypdf, too, reads of one stream
MAX_ROW = 4_000_000  # bytes in one go: its pieces of text are all in memory at once


class _Unusual(Exception):
    """Leave this page to pypdf."""


def _unescape(m: re.Match) -> bytes:
    code = m[1]
    if code[0] in b"01234567":
        number = int(code, 8)
        if number > 255:
            raise _Unusual
        return bytes([number])
    if code not in _ESCAPED:
        raise _Unusual
    return _ESCAPED[code]


def _bytes(piece: bytes) -> bytes:
    if piece[0] == 0x28:  # (
        return _ESCAPE.sub(_unescape, piece[1:-1]) if b"\\" in piece else piece[1:-1]
    digits = piece[1:-1].translate(None, b"\x00\t\n\x0c\r ")
    return bytes.fromhex((digits + b"0" * (len(digits) % 2)).decode("ascii"))


class _Font:
    """What the codes of one font stand for, the way pypdf's own extraction applies it."""

    def __init__(self, resource):
        from pypdf._cmap import get_encoding

        encoding, letters = get_encoding(resource)
        letters = {ord(k): v for k, v in letters.items() if isinstance(k, str) and len(k) == 1}
        if any(not isinstance(v, str) for v in letters.values()):
            raise _Unusual
        if isinstance(encoding, str):
            # some fonts list all 65,536 codes, each standing for itself
            self.codec, self.table = encoding, {k: v for k, v in letters.items() if v != chr(k)}
        else:
            self.codec = None
            self.table = {code: encoding.get(code, chr(code)).translate(letters) for code in range(256)}

    def text(self, pieces: list[bytes]) -> str:
        """The letters of these strings, given as they stand in the page: `(...)` or `<...>`."""
        parts = [p[1:-1] if p[0] == 0x28 and b"\\" not in p else _bytes(p) for p in pieces]
        if self.codec == "utf-16-be" and not any([len(p) & 1 for p in parts]):  # all at once: often each letter is a string
            text = b"".join(parts).decode(self.codec, "surrogatepass")
            if not _HALVES.search(text):
                return text.translate(self.table)
        if self.codec is None:
            return b"".join(parts).decode("latin-1").translate(self.table)
        try:
            return "".join([p.decode(self.codec, "surrogatepass") for p in parts]).translate(self.table)
        except (UnicodeDecodeError, LookupError) as exc:
            raise _Unusual from exc


class Letters:
    """One for each file: fonts are the same on most of its pages, and are worked out once."""

    def __init__(self) -> None:
        self._fonts: dict[int, tuple[object, _Font]] = {}
        self._kept = 0

    def of(self, page) -> str | None:
        """The page's letters without white space, or None when only pypdf can tell."""
        self._drawings = 0
        try:
            text = self._read(page, page.get("/Contents"), page.pdf, 0)
        except MemoryError:
            raise
        except Exception:  # noqa: BLE001 — whatever is wrong with the page, reading it in full will say
            return None
        return None if _RIGHT_TO_LEFT.search(text) else "".join(text.split())

    def _font(self, resource) -> _Font:
        found = self._fonts.get(id(resource))
        if found is None:
            font = _Font(resource)
            self._kept += len(font.table)
            if self._kept > MAX_KEPT:
                self._fonts.clear()
                self._kept = len(font.table)
            found = self._fonts[id(resource)] = (resource, font)  # holding the resource keeps its id its own
        return found[1]

    def _read(self, holder, content, pdf, depth: int) -> str:
        from pypdf.generic import ContentStream

        resources = holder.get_inherited("/Resources")
        content = content.get_object() if content is not None else None
        if not resources or content is None:
            return ""
        data = ContentStream(content, pdf, "bytes").get_data()
        out: list[str] = []
        font, before, pieces = None, [], []

        def flush() -> None:
            if pieces:
                if font is None:
                    raise _Unusual
                out.append(font.text(pieces))
                pieces.clear()

        for step, m in enumerate(_TOKEN.finditer(data)):
            kind = m.lastindex
            if step > MAX_STEPS or len(pieces) > MAX_STEPS or m.end() - m.start() > MAX_ROW:
                raise _Unusual
            if kind == 2 or kind == 3:
                pieces += _PIECE.findall(m[1] if kind == 2 else m[3])
            elif kind == 5:
                flush()
                font = self._font(resources["/Font"]["/" + m[4].decode("ascii")].get_object())
            elif kind == 6:
                flush()
                form = resources["/XObject"]["/" + m[4].decode("ascii")]
                if form["/Subtype"] != "/Image":
                    self._drawings += 1
                    if depth == MAX_DEPTH or self._drawings > MAX_DRAWINGS:
                        raise _Unusual
                    out.append(self._read(form, form, pdf, depth + 1))
            elif kind == 7:
                if m[7] == b"q":
                    before.append(font)
                elif m[7] == b"Q":
                    flush()
                    font = before.pop() if before else font
                else:
                    raise _Unusual
            elif kind == 8:
                raise _Unusual
        flush()
        return "".join(out)
