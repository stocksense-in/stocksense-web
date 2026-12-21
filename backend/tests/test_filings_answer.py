import pytest

from stocksense import filings_answer as fa
from stocksense.filings_qa import PageIndex, Source
from stocksense.llm import Reply

PAGES = [
    "RED HERRING PROSPECTUS. Our Company was incorporated on January 19, 2015. REGISTRAR TO THE OFFER Link Intime India Private Limited.",
    "Our plants are in Gujarat. We sell crop protection products to farmers across India and export to 25 countries.",
    "Summary of restated financial information (Rs million): Net worth 1,011.67 as at March 31, 2023; 845.20 as at March 31, 2022.",
    "Outstanding litigation against our Company: criminal proceedings Nil; tax proceedings 3.",
]


class FakeLlm:
    """Rewrites every question to the phrases given, then reads as told."""

    def __init__(self, reading, phrases=("Net worth", "Restated financial information", "Summary table")):
        self.reading, self.phrases, self.prompts = reading, list(phrases), []

    def ask(self, system, user, schema, max_tokens=0):
        self.prompts.append((user, schema))
        return Reply({"phrases": self.phrases} if "phrases" in schema["properties"] else self.reading, "fake@1", 0.1)


def reading(answer, quote, page, found=True):
    return {"found": found, "quote": quote, "page": page, "answer": answer}


def ask(llm, question="What is the net worth?", **kwargs):
    return fa.answer(llm, Source(PageIndex(PAGES)), question, **kwargs)


def test_an_answer_carries_its_page_quote_and_model():
    llm = FakeLlm(reading("Net worth was ₹1,011.67 million at 31 March 2023.", "Net worth 1,011.67 as at March 31, 2023", 3))
    a = ask(llm)
    assert a.found and a.page == 3 and a.model == "fake@1" and 3 in a.pages_read
    # the model may only cite a page it was given
    assert set(llm.prompts[1][1]["properties"]["page"]["enum"]) == {0, *a.pages_read}


def test_a_figure_the_page_does_not_print_drops_the_answer():
    a = ask(FakeLlm(reading("Net worth was ₹1,101.67 million.", "Net worth 1,011.67 as at March 31, 2023", 3)))
    assert not a.found and a.page is None and "1101.67" in a.why_not


def test_the_right_page_is_cited_when_the_model_names_another_one_it_read():
    a = ask(FakeLlm(reading("Net worth was ₹1,011.67 million.", "Net worth 1,011.67 as at March 31, 2023", 1)))
    assert a.found and a.page == 3


def test_a_made_up_quote_or_no_answer_is_not_an_answer():
    a = ask(FakeLlm(reading("Net worth is high.", "Shareholders' equity has improved considerably", 3)))
    assert not a.found and a.why_not == "quote not on the page"
    a = ask(FakeLlm(reading("", "", 0, found=False)))
    assert not a.found and a.why_not == "not in the document"
    assert fa.answer(FakeLlm({}, phrases=["zzz"] * 3), Source(PageIndex(PAGES)), "qqq?").why_not == "no page mentions it"


@pytest.mark.parametrize("answer,page,missing", [
    ("₹1,714.27 million", "Net worth 1714.270", []),          # commas and trailing zeros don't matter
    ("₹1,714.27 million", "Net worth 1,7 14.2 7", []),        # broken up by the PDF
    ("₹714.27 million", "Net worth 1,714.27", ["714.27"]),    # part of a figure isn't the figure
    ("0 criminal cases", "criminal proceedings: Nil", []),
    ("2 criminal cases", "two criminal proceedings", []),
    ("4 criminal cases", "criminal proceedings 14", ["4"]),
])
def test_missing_figures(answer, page, missing):
    assert fa.missing_figures(answer, page) == missing


def test_rankings_are_merged_so_the_rewording_finds_the_page():
    source = Source(PageIndex(PAGES))
    assert fa.retrieve(source, "Is anyone suing it?", ["criminal proceedings", "Outstanding litigation"], 1) == [3]
    assert fa.retrieve(source, "Who is the registrar?", [], 1) == [0]


def test_a_long_page_is_cut_to_its_relevant_stretches():
    page = "cover text " * 900 + "Registrar to the Offer: Link Intime" + " more text" * 900
    short = fa.condense(page, {"registrar", "offer"}, 2000)
    assert "Registrar to the Offer: Link Intime" in short and len(short) <= 2100
    assert fa.condense("short", {"x"}) == "short"


def test_documents_searched_together_keep_their_own_page_numbers():
    source = Source(PageIndex(["Welcome.", "Loan growth will be 12%."]), (("2026-10-20", 7, "a.pdf"), ("2026-10-20", 8, "a.pdf")))
    a = fa.answer(FakeLlm(reading("Loans should grow 12%.", "Loan growth will be 12%.", 2), ["loan growth"] * 3), source,
                  "How fast will loans grow?", "call")
    assert (a.document, a.page, a.link, a.pages_read) == ("2026-10-20", 8, "a.pdf", (8,))
