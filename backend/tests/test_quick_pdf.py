"""The quick reader must see the same letters as pypdf, or say that it can't tell."""
import io
import random
import time

import pytest
from pypdf import PdfReader

from pdf_fixture import SAMPLE_DRHP, make_pdf
from stocksense import quick_pdf, rhp
from stocksense.quick_pdf import Letters


def _page(content: bytes, more: str = "", extra: list[bytes] = ()):
    """One page with exactly these instructions. F1 is Helvetica, F2 has two bytes to a letter, as most prospectuses do."""
    cmap = (b"/CIDInit /ProcSet findresource begin 12 dict begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange\n"
            b"2 beginbfrange \n<0001> <0020> <0041>\n<0100> <0110> <05D0>\nendbfrange\n1 beginbfchar\n<0030> <00660069>\nendbfchar\nendcmap end end")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> {more} >> >>".encode(),
        b"<< /Length %d >>\nstream\n%b\nendstream" % (len(content), content),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /Font /Subtype /Type0 /BaseFont /A /Encoding /Identity-H /ToUnicode 7 0 R /DescendantFonts [8 0 R] >>",
        b"<< /Length %d >>\nstream\n%b\nendstream" % (len(cmap), cmap),
        b"<< /Type /Font /Subtype /CIDFontType2 /BaseFont /A /DW 1000 >>", *extra]
    out, places = b"%PDF-1.4\n", []
    for number, obj in enumerate(objects, start=1):
        places.append(len(out))
        out += b"%d 0 obj\n%b\nendobj\n" % (number, obj)
    end = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1) + b"".join(b"%010d 00000 n \n" % p for p in places)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, end)
    return PdfReader(io.BytesIO(out)).pages[0]


def _form(content: bytes) -> bytes:
    return b"<< /Type /XObject /Subtype /Form /BBox [0 0 9 9] /Resources << /Font << /F1 5 0 R >> /XObject << /X 9 0 R >> >> /Length %d >>\nstream\n%b\nendstream" % (len(content), content)


@pytest.mark.parametrize("content", [
    b"BT /F1 10 Tf 40 800 Td (Net worth) Tj 0 -12 Td (of our) Tj T* (Company) ' ET",
    b"BT /F1 10 Tf [(N) -20 (e) 3 (t) -400 (w) <6f727468>] TJ ET",
    b"BT/F1 10 Tf(a)Tj 5 0 Td(b)Tj 5 0 TD(c)Tj/F2 9 Tf<00010002>Tj 4 0 Td<0003>Tj(\x00\x04)Tj ET",
    b"BT /F2 9 Tf [<0001><0030>-3<00 02>] TJ ET",
    rb"BT /F1 10 Tf (a \(nested\) (one) \\ \101\60 b\
c) Tj 1 2 (x) "+b"\" ET",
    b"q /F1 10 Tf BT (one) Tj ET q /F2 9 Tf BT <0001> Tj ET Q BT (two) Tj ET Q",
    b"/P <</MCID 0 /ActualText (not shown) /X <</Y (nor this)>>>> BDC BT /F1 10 Tf (shown) Tj ET EMC [3 2] 0 d 1 0 0 RG 5 5 m 9 9 l S",
    b"0 0 9 9 re f",
])
def test_the_same_letters_as_pypdf(content):
    page = _page(content)
    letters = Letters().of(page)
    assert letters is not None and letters == "".join(page.extract_text().split())


def test_text_in_a_drawing_kept_elsewhere_is_read_too():
    page = _page(b"BT /F1 10 Tf (before) Tj ET /X Do BT (after) Tj ET", "/XObject << /X 9 0 R >>", [_form(b"BT /F1 9 Tf (inside) Tj ET")])
    assert Letters().of(page) == "beforeinsideafter" == "".join(page.extract_text().split())


@pytest.mark.parametrize("content", [
    b"BT /F1 10 Tf (never closed Tj ET",
    b"BT /F1 10 Tf (a (b (c) d) e) Tj ET",
    b"BT /F9 10 Tf (no such font) Tj ET",
    b"BT (no font at all) Tj ET",
    b"BT /F1 10 Tf (a) Tj % a remark (b) Tj\n ET",
    b"BI /W 1 /H 1 /BPC 8 /CS /G ID x EI BT /F1 10 Tf (a) Tj ET",
    b"BT /F2 9 Tf <01000101> Tj ET",  # right to left
    b"BT /F1 10 Tf (a\\qb) Tj ET",
    b"BT /F1 10 Tf (a) 5 Tj ET",
    b"/X Do",
])
def test_what_is_unusual_is_left_to_pypdf(content):
    assert Letters().of(_page(content)) is None


def test_a_drawing_that_holds_itself_ends():
    page = _page(b"/X Do", "/XObject << /X 9 0 R >>", [_form(b"/X Do " * 50)])
    began = time.perf_counter()
    assert Letters().of(page) is None and time.perf_counter() - began < 20


@pytest.mark.parametrize("piece", [b"(", b"[", b"<", b"<<", b"[(a)", b"(a)", b"((a)", b"<<(a)", b"(a) 1 1 Td", b"/a ", b"1 ", b"\\", b"q ", b"[[(", b"(a)Tj ", b"<41>Tj "])
def test_hostile_pages_take_time_by_their_length_only(piece):
    def seconds(size):
        page, best = _page(b"BT /F1 10 Tf " + piece * (size // len(piece))), 9e9
        for _ in range(3):
            began = time.process_time()
            Letters().of(page)
            best = min(best, time.process_time() - began)
        return best

    assert seconds(400_000) < 0.5 + 30 * seconds(50_000)  # eight times the length; were it squared, 64 times


def test_no_more_is_held_for_a_hostile_page_than_pypdf_would(monkeypatch):
    monkeypatch.setattr(quick_pdf, "MAX_ROW", 1000)
    assert Letters().of(_page(b"BT /F1 10 Tf " + b"(a)Tj " * 1000)) is None
    monkeypatch.setattr(quick_pdf, "MAX_STEPS", 100)
    assert Letters().of(_page(b"q " * 1000)) is None


def test_fonts_are_let_go_when_there_are_many(monkeypatch):
    monkeypatch.setattr(quick_pdf, "MAX_KEPT", 300)
    letters, page = Letters(), _page(b"BT /F1 10 Tf (a) Tj /F2 9 Tf <0001> Tj /F1 9 Tf (b) Tj ET")
    assert letters.of(page) == "aAb" and letters._kept <= 300


# ── the rules ──

def test_the_quick_way_finds_exactly_what_the_whole_text_does():
    filler = [["Our bakeries sell bread and biscuits in many towns of the south, and we intend to open more of them each year."] * 4]
    data = make_pdf(filler * 10 + SAMPLE_DRHP + filler * 5)
    pages = rhp.pdf_pages(data, wanted=rhp.may_matter)
    assert [bool(p) for p in pages] == [True] * 8 + [False] * 2 + [True] * 3 + [False] * 5  # the cover is always read
    whole = rhp.scan_pages(rhp.pdf_pages(data))
    assert rhp.scan_pdf(data) == whole and whole.pages == 18 and len(whole.findings) >= 5


SENTENCES = [
    "Our top ten customers contributed 62.4% of revenue", "top 5 suppliers account for 71% of purchases",
    "criminal proceedings filed against our Promoters", "There are outstanding legal proceedings", "pending tax proceedings",
    "claims against us aggregating to ₹ 1,42.5 crore", "Fresh Issue of up to Rs. 300 crore", "Offer for Sale of shares worth INR 1,200 million",
    "general corporate purposes of ₹ 75 crores", "₹ 75 lakhs for general corporate purposes", "we have in the past incurred net losses",
    "restated net loss for the year", "negative cash flows from operations", "our Promoter Group holds equity shares that have been pledged",
    "related-party transactions (net) as a percentage of our total revenue from oper ations was 13.34%, 11.07% and 12.14%",
    "related party transactions were 14% of our total revenue", "a qualified opinion", "auditors have included certain qualifications",
    "our company will not receive any proceeds from the offer", "related party transactions as a percentage of revenue from operations (%) 25.98 26.44 36.68",
    "emphasis of matters", "show-cause notices", "show cause notice", "penalties have been levied",
]


def test_no_page_a_rule_matches_is_passed_over():
    """However the words are broken across lines, and every pattern has a sentence here."""
    rng = random.Random(1)
    matched = set()
    for sentence in SENTENCES:
        for _ in range(20):
            text = "Xyz. " + "".join(rng.choice([" ", "\n", "\u00a0"]) if c == " " else c for c in sentence) + " abc."
            hits = [i for i, s in enumerate(rhp.Sought.every) if s.regex.search(text)]
            assert hits, sentence
            matched.update(hits)
            assert rhp.may_matter(400, "".join(text.split())), sentence
    assert matched == set(range(len(rhp.Sought.every)))


@pytest.mark.parametrize("words", ["claim aggregat ", "proceedings ", "Rs. 1,1", "promoter shares ", "related party transactions ", "top 1 customers ", "was 1%",
                                   "criminal cases ", "auditors included ", "fresh issue of ", "general corporate purposes Rs. "])
def test_words_that_nearly_match_cost_no_more_than_their_length(words):
    text = words * (60_000 // len(words))
    letters = "".join(text.split())
    for sought in rhp.Sought.every:
        for regex, on in ((sought.regex, text), (sought.loose, letters)):
            began = time.process_time()
            regex.search(on)
            assert time.process_time() - began < 5, sought.regex.pattern


def test_the_pages_of_the_summary_tables_are_laid_out():
    table = "Name Criminal proceedings Tax Aggregate amount involved Against our Company 1 2 3 Nil 4 5.6 "
    worth = "Summary of restated financial information Net Worth 3,449.79"
    for text in (table, worth):
        assert rhp.may_matter(20, "".join(text.split())) and not rhp.may_matter(20, "Ourcompanymakesbread.")


@pytest.mark.parametrize("pattern", [r"net worth", r"[\s,]+x", r"a(?=b)", r"a\S+b"])
def test_a_pattern_that_cannot_be_asked_of_letters_is_refused(pattern):
    before = len(rhp.Sought.every)
    with pytest.raises(ValueError):
        rhp.Sought(pattern)
    assert len(rhp.Sought.every) == before


def test_every_page_is_counted_and_a_scan_is_still_told_apart():
    seen = []
    rhp.pdf_pages(make_pdf(SAMPLE_DRHP), lambda done, pages: seen.append((done, pages)), rhp.may_matter)
    assert seen[:4] == [(0, 3), (1, 3), (2, 3), (0, 3)] and seen[-1] == (3, 3)  # two rounds
    with pytest.raises(rhp.ScanError, match="looks scanned"):
        rhp.scan_pdf(make_pdf([["short"]] * 3))


def test_a_page_with_far_too_many_letters_goes_the_long_way():
    assert rhp.may_matter(400, "a" * (rhp.MOST_LETTERS + 1)) and not rhp.may_matter(400, "a" * 100)
