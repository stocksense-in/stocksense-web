import gzip
import json
from datetime import date

import pandas as pd
import pytest

from stocksense import concall_summary as cs
from stocksense import concalls
from stocksense.config import get_settings
from stocksense.lake import Lake
from stocksense.llm import LlmError, Reply

FILLER = [f"We opened branch number {n} in the quarter and it is doing what we planned." for n in range(101, 125)]
PAGES = [
    "Anil Mehta: Good evening and thank you all for joining us on this call today.\n"
    "Revenue grew 12% to Rs. 1,250 crore in Q2 FY27, and the margin was 18.5%.\n"
    "We expect revenue growth of 14% to 15% in FY28.\n" + "\n".join(FILLER),
    "Anil Mehta: We have closed the Pune plant and moved its lines to Nashik.\n"
    "Copper prices are a concern for us because they raise our costs.\n"
    "Moderator: The first question is from the line of Ravi Shah from Alpha Capital.\n"
    "Ravi Shah: I think margins could reach 25% next year if you try.\n",
]
SENTS = concalls.sentences(PAGES)
TEAM = concalls.management(SENTS)
ALL = " ".join(s.text for s in SENTS)


def line(words):
    return next(i for i, s in enumerate(SENTS, 1) if words in s.text)


def sentence(kind, text, *words):
    return {"kind": kind, "text": text, "lines": [line(w) for w in words]}


GOOD = [sentence("risk", "Management said higher copper prices raise its costs.", "Copper prices"),
        sentence("results", "Revenue grew 12% to ₹1,250 crore in Q2 FY27.", "Revenue grew"),
        sentence("guidance", "Management expects revenue to grow 14% to 15% in FY28.", "We expect revenue")]


class FakeLlm:
    """Gives each set of sentences in turn; the second look agrees unless told which claims to refuse."""
    model = "fake"

    def __init__(self, *tries, refuse=(), missing=None):
        self.tries, self.refuse, self.missing, self.asked = list(tries), refuse, missing or {}, []

    def name(self):
        return "fake@1"

    def ask(self, system, user, schema, max_tokens=0):
        if "supported" in schema["properties"]:
            no = any(r in user for r in self.refuse)
            return Reply({"problem": "not said" if no else "", "supported": not no}, "fake@1", 0.1)
        if "missing" in schema["properties"]:
            found = next((v for k, v in self.missing.items() if f"Sentence: {k}" in user), None)
            return Reply({"missing": "nothing" if found is None else "which part", "sentence": found or ""}, "fake@1", 0.1)
        self.asked.append(user)
        return Reply({"sentences": self.tries.pop(0)}, "fake@1", 0.1)


def test_a_summary_quotes_its_source_lines_in_reading_order():
    doc = cs.summarise(FakeLlm(GOOD), PAGES)
    assert [s["kind"] for s in doc["sentences"]] == ["results", "guidance", "risk"]
    assert doc["sentences"][0]["quotes"] == [
        {"page": 1, "text": "Revenue grew 12% to Rs. 1,250 crore in Q2 FY27, and the margin was 18.5%."}]
    assert doc["sentences"][2]["quotes"][0]["page"] == 2


@pytest.mark.parametrize("kind,text,words,why", [
    ("results", "Revenue grew 21% to ₹1,250 crore.", "Revenue grew", "21 % isn't in the lines cited"),
    ("results", "Revenue was ₹1,250 million.", "Revenue grew", "not million"),
    ("results", "The margin was 18.5 basis points.", "Revenue grew", "not points"),
    ("guidance", "Management expects 14% growth in FY31.", "We expect revenue", "fy31"),
    ("results", "The company had a strong quarter.", "Revenue grew", "opinion"),
    ("guidance", "Margins could reach 25% next year.", "margins could reach", "didn't say"),
    ("mood", "Revenue grew 12%.", "Revenue grew", "unknown kind"),
])
def test_a_sentence_its_lines_do_not_back_is_refused(kind, text, words, why):
    assert why in cs.problem(cs.Draft(kind, text, (line(words),)), SENTS, TEAM, ALL)


def test_figures_need_the_same_unit_but_periods_are_not_figures():
    assert cs.figures("Up 4.0% to ₹1,250 crore in Q2 FY27") == [("4", "%"), ("1250", "crore")]
    assert cs.figure_problem("Revenue was ₹1,250", "Revenue of Rs 1,250 crore") == ""
    assert "don't say 40 is in crore" in cs.figure_problem("a loss of ₹40 crore", "a loss of 40")


def test_too_few_good_sentences_gets_one_more_try_and_is_told_why():
    bad = [sentence("results", "Revenue grew 99%.", "Revenue grew"), *GOOD[:1]]
    llm = FakeLlm(bad, GOOD)
    doc = cs.summarise(llm, PAGES)
    assert len(doc["sentences"]) == 3 and "99 %" in llm.asked[1]
    assert doc["dropped"][0]["text"] == "Revenue grew 99%."
    # ...and only one more: then there is no summary
    doc = cs.summarise(FakeLlm(bad, bad), PAGES)
    assert doc["sentences"] == [] and "only 1" in doc["why"]


def test_the_second_look_can_refuse_a_sentence():
    doc = cs.summarise(FakeLlm(GOOD, GOOD, refuse=["copper prices"]), PAGES)
    assert doc["sentences"] == [] and {d["why"] for d in doc["dropped"]} == {"not said"}


def lake_with_a_call(tmp_path):
    lake = Lake(tmp_path).ensure()
    folder = lake.raw_dir("nse_transcripts", date(2026, 10, 20))
    (folder / "ACME_1.pages.json.gz").write_bytes(gzip.compress(json.dumps(PAGES).encode()))
    lake.write_table(pd.DataFrame([{"symbol": "ACME", "filed": date(2026, 10, 20), "is_call": True, "words": 9000,
                                    "file": "2026-10-20/ACME_1.pages.json.gz", "attachment": "https://x/1.pdf"}]), "transcripts")
    return lake


@pytest.fixture
def switched_on(monkeypatch):
    monkeypatch.setenv("STOCKSENSE_CALL_SUMMARIES", "on")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_run_writes_once_resumes_and_the_export_carries_the_summary(tmp_path, switched_on):
    lake = lake_with_a_call(tmp_path)
    assert "summary" not in concalls.build(lake)["companies"]["ACME"]
    assert cs.run(lake, FakeLlm(GOOD), today=date(2026, 12, 22))["written"] == 1
    assert cs.run(lake, FakeLlm())["kept"] == 1  # nothing asked again
    summary = concalls.build(lake)["companies"]["ACME"]["summary"]
    assert summary["model"] == "fake@1" and summary["written"] == "2026-12-22" and len(summary["sentences"]) == 3
    assert set(summary) == {"note", "written", "model", "sentences"}  # what was dropped stays in the lake
    assert "Written by a computer" in summary["note"]


def test_the_export_leaves_out_summaries_by_an_older_version_and_all_when_switched_off(tmp_path, switched_on, monkeypatch):
    lake = lake_with_a_call(tmp_path)
    cs.run(lake, FakeLlm(GOOD))
    monkeypatch.setattr(cs, "VERSION", cs.VERSION + 1)
    assert "summary" not in concalls.build(lake)["companies"]["ACME"]
    monkeypatch.undo()
    monkeypatch.setenv("STOCKSENSE_CALL_SUMMARIES", "off")
    get_settings.cache_clear()
    assert "summary" not in concalls.build(lake)["companies"]["ACME"]


def test_a_call_the_model_could_not_do_is_left_for_the_next_run(tmp_path):
    class Down(FakeLlm):
        def ask(self, *a, **k):
            raise LlmError("no answer")

    lake = lake_with_a_call(tmp_path)
    assert cs.run(lake, Down())["failed"] == 1
    assert cs.run(lake, FakeLlm(GOOD))["written"] == 1


def test_only_the_company_s_own_lines_have_a_number_to_cite():
    text = cs.transcript_text(SENTS, TEAM)
    assert f"[{line('Copper prices')}] Copper prices" in text
    assert "- I think margins could reach 25%" in text


def test_at_most_five_are_kept_with_every_kind_represented():
    drafts = [cs.Draft("results", f"r{n}", (n,)) for n in range(1, 6)] + [cs.Draft("risk", "x", (9,)), cs.Draft("guidance", "g", (8,))]
    assert [d.text for d in cs._best(drafts)] == ["r1", "r2", "r3", "g", "x"]


def test_the_legal_notice_is_not_a_risk():
    sents = [concalls.Line(1, "Anil Mehta", "Forward-looking statements involve risks and actual results could differ.")]
    assert "legal notice" in cs.problem(cs.Draft("risk", "Management said there are risks.", (1,)), sents, None, "")


def test_a_line_backs_one_sentence_only():
    twice = [*GOOD, sentence("change", "The margin was 18.5% in the quarter.", "Revenue grew")]
    assert len(cs.summarise(FakeLlm(twice), PAGES)["sentences"]) == 3


def test_a_sentence_that_leaves_the_reader_guessing_is_written_again_or_dropped():
    vague = sentence("change", "The company closed the plant.", "closed the Pune plant")
    fixed = cs.summarise(FakeLlm(GOOD + [vague], missing={vague["text"]: "The company closed its Pune plant."}), PAGES)
    assert "The company closed its Pune plant." in [s["text"] for s in fixed["sentences"]]
    dropped = cs.summarise(FakeLlm(GOOD + [vague], missing={vague["text"]: ""}), PAGES)
    assert dropped["dropped"][0]["why"] == "a reader can't tell: which part"
    # what the model writes in goes through the same checks
    made_up = cs.summarise(FakeLlm(GOOD + [vague], missing={vague["text"]: "The company closed 3 plants."}), PAGES)
    assert "3 isn't in the lines cited" in made_up["dropped"][0]["why"]


@pytest.mark.parametrize("text,bad", [
    ("Revenue increased to 12,824 up to Q2.", True), ("Order inflow will be 50,000 plus.", True), ("Profit was 3,467.", True),
    ("Revenue was ₹12,824 crore.", False), ("Revenue was INR12,824 crores.", False), ("Revenue was Rs. 12,824 crore.", False),
    ("It has 1,200 stores and 4,000 employees.", False), ("Revenue was $3,442 million.", False)])
def test_a_large_figure_says_what_it_counts(text, bad):
    assert bool(cs.NO_UNIT.search(text)) == bad


def test_a_profit_ten_times_off_the_filed_one_is_refused():
    filed = {"net profit": [19_509.96, 20_700.03], "revenue": [83_426.6]}
    assert "19.5 billion" in cs.slip("Quarterly PAT was Rs 19.5 billion.", filed)
    assert cs.slip("Quarterly PAT was Rs 195 billion.", filed) == ""
    assert cs.slip("Net profit was ₹19,510 crore, up 12.7%.", filed) == ""
    assert cs.slip("PAT for the half year was ₹38,755 crore.", filed) == ""
    assert cs.slip("Quarterly PAT was Rs 19.5 billion.", {}) == ""


def test_a_transcript_without_its_small_words_has_no_summary():
    lost = ["Infusion first tranche investment around Bank Limited subject statutory approvals further bolster base sheet. "] * 30
    doc = cs.summarise(FakeLlm(), ["\n".join(lost)])
    assert doc["sentences"] == [] and "words missing" in doc["why"]
