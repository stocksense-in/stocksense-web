"""A company's sector from its own filings: what the words say, who counts as a lender, and when it stays open."""

import json

import pytest

from stocksense import filed_sector, own_data, sector_words
from stocksense.sectors import SECTOR_LABELS


def said(**found) -> dict:
    return filed_sector.decide({"kind": "company", "name": None, "label": None, **found})


@pytest.mark.parametrize("words, code", [
    ("Manufacture of cotton yarn", "consumer"), ("Pharmaceuticals", "pharma"), ("Education Program Services", "consumer"),
    ("Manufacturing of Tractor and Automobile Parts", "auto"), ("Lubricants", "energy"), ("Edible Oils", "fmcg"),
    ("IT Networking", "electronics"), ("Sewing Machines and related accessories", "consumer"), ("Real estate", "realestate"),
    ("EPC Contracts - Solar Power Plants", "industrial"), ("Business Process Management Services", "it"),
    ("Electronic equipment and systems for the defence sector", "defence"),
])
def test_words_name_a_sector(words, code):
    assert sector_words.main(words)[:2] == (code, True)


def test_whoever_supplies_an_industry_is_not_in_it():
    assert sector_words.main("Textile machinery")[0] == "industrial"
    assert sector_words.main("Speciality chemicals used in the textile industry")[0] == "materials"


def test_vague_words_are_never_clear_and_silence_is_none():
    assert sector_words.main("Power")[1] is False and sector_words.main("Investments")[1] is False
    assert sector_words.main("Operating") is None and sector_words.main(None) is None and sector_words.of_name("Reliable Limited") is None


def test_construction_waits_for_another_word():
    assert said(only="Construction Activity")["code"] is None
    assert said(only="Construction Activity", name="Sunrise Realty Limited")["code"] == "realestate"


def test_the_form_settles_banks_and_insurers():
    assert said(kind="bank", only="Software")["code"] == "bank"
    assert said(kind="insurance", name="Star Health and Allied Insurance Company Limited")["code"] == "finance"


@pytest.mark.parametrize("found, code", [
    ({"loans": .8, "only": "Lending"}, "nbfc"),
    ({"loans": .05, "only": "Stock broking"}, "finance"),
    ({"interest": .9, "only": "Financing"}, "nbfc"),                  # no balance sheet yet: its income decides
    ({"loans": 0.0, "only": "Investment"}, "finance"),
    ({"loans": .4, "only": "Financing activity"}, None),              # says it lends, and mostly doesn't
    ({"loans": .04, "only": "Financing"}, None),
    ({"only": "Investment"}, None),
    ({"loans": .1, "only": "Quick Service Restaurants"}, None),
])
def test_a_finance_company_is_a_lender_only_when_loans_are_most_of_it(found, code):
    assert said(kind="finance", **found)["code"] == code


@pytest.mark.parametrize("found", [
    {"only": "Vehicle loans"}, {"only": "Finance & leasing"}, {"label": "Finance", "name": "Acme Finance Limited"}, {"only": "Non Banking Finance Company"},
    {"only": "The Company holds strategic investments in subsidiaries"},
])
def test_talk_of_finance_without_the_form_stays_open(found):
    assert said(**found)["code"] is None


def test_one_part_must_bring_most_of_the_sales():
    assert said(parts=[["Sugar", .8], ["Cement", .2]])["code"] == "fmcg"
    assert said(parts=[["Sugar", .51], ["Cement", .46]])["code"] is None


def test_an_old_label_gives_way_to_what_the_results_name():
    assert said(label="Sugar")["code"] == "fmcg"
    assert said(label="Sugar", parts=[["Nutrient and allied business", .8], ["Sugar", .1]])["code"] is None


def test_every_answer_keeps_its_reason_and_its_evidence():
    got = said(only="Pharmaceuticals", date="2026-11-05", link="https://example.org/a")
    assert got["why"] == "results"
    assert got["seen"] == [{"by": "results", "said": "Pharmaceuticals", "code": "pharma", "points": 3, "date": "2026-11-05", "link": "https://example.org/a"}]
    assert said()["why"] == "none of its filings we hold names its business"


def test_the_form_is_read_from_the_file_name():
    form = filed_sector.form_of
    assert form({"xbrl": "https://x/INTEGRATED_FILING_BANKING_1.xml"}) == "bank" and form({"xbrl": "https://x/INTEGRATED_FILING_NBFC_1.xml"}) == "finance"
    assert form({"xbrl": "https://x/IF_INS_COM_1.xml"}) == "insurance" and form({"xbrl": "https://x/INTEGRATED_FILING_INDAS_1.xml"}) == "company" == form({})


def test_a_filing_gives_shares_loans_and_interest():
    def fact(tag, ref, value):
        return f'<in:{tag} contextRef="{ref}">{value}</in:{tag}>'
    xml = "".join([fact("DescriptionOfReportableSegment", "FourReportable1D", "Sugar &amp; ethanol"), fact("SegmentRevenue", "FourReportable1D", "300"),
                   fact("DescriptionOfReportableSegment", "FourReportable2D", "Power"), fact("SegmentRevenue", "FourReportable2D", "100"),
                   fact("InterestEarned", "FourD", "30"), fact("RevenueFromOperations", "FourD", "400"), fact("Loans", "OneI", "50"), fact("Assets", "OneI", "200")])
    got = filed_sector.from_filing(xml)
    assert [share for _, share in got["parts"]] == [.75, .25] and got["interest"] == .075 and got["loans"] == .25
    assert filed_sector.from_filing("") == {}


def test_a_missing_or_broken_file_is_no_file(tmp_path):
    assert filed_sector.load(tmp_path / "none.json") is None
    (tmp_path / "bad.json").write_text("{", encoding="utf-8")
    assert filed_sector.load(tmp_path / "bad.json") is None


class Lake:
    def __init__(self, raw):
        self.raw = raw

    def datasets(self):
        return []


def test_the_switch_reads_the_file_and_does_without(tmp_path, monkeypatch):
    import pandas as pd

    from stocksense import symbols
    monkeypatch.setattr(symbols, "CACHE_FILE", tmp_path / "none.json")
    day = tmp_path / "nse_announcements" / "2024-01-01"
    day.mkdir(parents=True)
    (day / "announcements.json").write_text(json.dumps([{"symbol": "ACME", "sm_name": "Acme Pharma Limited", "smIndustry": "Pharmaceuticals"},
                                                        {"symbol": "ACME", "sm_name": "Acme Pharma Limited", "smIndustry": "Miscellaneous"}]), encoding="utf-8")
    results = pd.DataFrame({"symbol": ["BROK"], "period_end": ["2026-09-30"], "kind": ["finance"]})
    lake = Lake(tmp_path)
    assert own_data.listed(lake, results) == {"ACME": ["Acme Pharma Limited", "pharma"], "BROK": [None, "nbfc"]}
    assert own_data.listed(lake, results, {"BROK": {"code": "finance"}}) == {"ACME": ["Acme Pharma Limited", None], "BROK": [None, "finance"]}
    doc = filed_sector.write(lake, tmp_path / "sectors.json", tmp_path / "no-business.json")
    assert doc["companies"]["ACME"]["code"] == "pharma" and filed_sector.load(tmp_path / "sectors.json") == doc["companies"]


def test_the_file_we_ship():
    companies = filed_sector.load()
    codes = {c["code"] for c in companies.values()} - {None}
    assert codes <= SECTOR_LABELS.keys() and "general" not in codes
    assert {s: companies[s]["code"] for s in ("HDFCBANK", "BAJFINANCE", "LICI", "ANGELONE", "JARO", "ASHOKLEY", "SUNPHARMA")} == {
        "HDFCBANK": "bank", "BAJFINANCE": "nbfc", "LICI": "finance", "ANGELONE": "finance", "JARO": "consumer", "ASHOKLEY": "auto", "SUNPHARMA": "pharma"}
    # a lender's or a bank's label always rests on the form it files
    assert all(c["seen"][0]["by"] == "format" for c in companies.values() if c["code"] in ("bank", "nbfc"))
