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
    """Rewrites every question to the phrases given, then reads as told: one reading for every try, or a
    list to go through. `agrees` is what the second look says."""

    def __init__(self, reading, phrases=("Net worth", "Restated financial information", "Summary table"), agrees=True):
        self.readings = reading if isinstance(reading, list) else [reading]
        self.phrases, self.agrees, self.prompts, self.looks = list(phrases), agrees, [], []

    def ask(self, system, user, schema, max_tokens=0):
        if "gives" in schema["properties"]:
            self.looks.append(user)
            return Reply({"gives": fa.ASKED if self.agrees else "another entity"}, "fake@1", 0.1)
        self.prompts.append((user, schema))
        if "phrases" in schema["properties"]:
            return Reply({"phrases": self.phrases}, "fake@1", 0.1)
        return Reply(self.readings.pop(0) if len(self.readings) > 1 else self.readings[0], "fake@1", 0.1)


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
    assert fa.answer(FakeLlm(reading("", "", 0, found=False), phrases=["zzz"] * 3), Source(PageIndex(PAGES)), "qqq?").why_not == "no page mentions it"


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


NET_WORTH = reading("Net worth was ₹1,011.67 million.", "Net worth 1,011.67 as at March 31, 2023", 3)


def test_the_second_look_can_turn_an_answer_down():
    llm = FakeLlm(NET_WORTH, agrees=False)
    a = ask(llm)
    assert not a.found and "another entity" in a.why_not and a.page is None
    assert "Net worth 1,011.67" in llm.looks[0] and "criminal" not in llm.looks[0]  # only the passage


def test_a_failed_check_gets_one_more_try_told_what_was_wrong():
    llm = FakeLlm([reading("Net worth was ₹1,101.67 million.", "Net worth 1,011.67 as at March 31, 2023", 3), NET_WORTH])
    a = ask(llm)
    assert a.found and a.page == 3 and "1101.67" in llm.prompts[2][0]


def test_saying_the_document_does_not_say_is_not_an_answer():
    a = ask(FakeLlm(reading("The document does not explicitly name the registrar.", "REGISTRAR TO THE OFFER", 1)))
    assert not a.found and a.why_not == "not in the document"
    assert not fa.NOT_SAID.search("There are no criminal proceedings against the Company.")


def test_the_covers_are_read_when_the_first_pages_do_not_answer():
    llm = FakeLlm([reading("", "", 0, found=False),
                   reading("Link Intime India Private Limited is the registrar.", "REGISTRAR TO THE OFFER Link Intime India Private Limited", 1)])
    a = ask(llm, k=1)
    assert a.found and a.page == 1 and a.pages_read[0] == 3 and 1 in a.pages_read[1:]


def test_hidden_pages_are_never_read():
    a = ask(FakeLlm(NET_WORTH), hide={2})
    assert not a.found and 2 not in a.positions


def test_a_firm_s_full_name_has_to_be_on_the_page():
    page = "The managers to the Offer, namely, Kotak and IIFL"
    assert fa.missing_names("The managers are Kotak Mahindra Capital Limited and IIFL.", page) == ["Mahindra", "Capital"]
    assert fa.missing_names("The managers of Acme Foods Limited are Kotak and IIFL.", page, "Who manages Acme Foods' IPO?") == []


def test_written_answers_are_off_unless_switched_on(monkeypatch, tmp_path):
    import sys

    from stocksense import __main__ as cli
    from stocksense.config import get_settings

    asked = []
    monkeypatch.setattr(cli, "_answer", lambda lake, args: asked.append(args.question))
    monkeypatch.setattr(sys, "argv", ["stocksense", "ask", "ACME", "Who is the auditor?", "--answer"])
    monkeypatch.setenv("STOCKSENSE_LAKE_DIR", str(tmp_path))
    monkeypatch.setenv("STOCKSENSE_FILINGS_ANSWERS", "")  # as when it isn't set
    get_settings.cache_clear()
    with pytest.raises(SystemExit, match="switched off"):
        cli.main()
    monkeypatch.setenv("STOCKSENSE_FILINGS_ANSWERS", "on")
    get_settings.cache_clear()
    cli.main()
    get_settings.cache_clear()
    assert asked == ["Who is the auditor?"]
