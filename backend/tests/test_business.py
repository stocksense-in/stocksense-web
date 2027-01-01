"""What a company's filings say it does, and the look-alikes that must not be shown. Most sentences are real."""
import json
from datetime import date

import pytest
from fastapi.testclient import TestClient

from conftest import PRICES, ROWS
from stocksense import business as b
from stocksense.api import create_app
from stocksense.market import MarketData

TODAY = date(2026, 12, 25)


@pytest.mark.parametrize(("text", "shown"), [
    ("The Company is engaged in the business of production of ERW steel tubes.", "The Company is engaged in the business of production of ERW steel tubes."),
    ("The Company is engaged in the business of Fertilisers and pesticides which constitutes a single segment as per Ind AS 108.", "The Company is engaged in the business of Fertilisers and pesticides…"),
    ("The Group is primarily engaged in generation and distribution of electricity and the same is regularly reviewed.", "The Group is primarily engaged in generation and distribution of electricity…"),
])
def test_what_it_does_is_quoted_without_the_accounting(text, shown):
    assert b.about_sentence(text) == shown


@pytest.mark.parametrize("text", [
    "The Company is engaged in the wholesale trade and servicing of compressors and pumps, catering to industrial customers across Brazil.",  # a subsidiary's line
    "The Company is engaged in manufacturing of Chemicals & Other Businesses plants located at Alwar, Rajasthan.",
    "The Company is engaged in the following business segments.",
    "The Company is engaged in the business of India's largest range of cement and paint products.",  # praise
    "The Company is not engaged in the business of real estate or housing finance activities.",
    "Alpha Pumps, a subsidiary of the Company, is engaged in the business of pumps and electric motors.",
    "The Company is engaged in related business activities and other services in India.",  # says nothing
    "The Company is engaged in the business of processing of Nuts and dry fruits and.",
])
def test_sentences_that_mislead_or_say_nothing_are_left_out(text):
    assert b.about_sentence(text) is None


def test_a_parent_does_not_speak_for_its_group():
    table = {"group": True, "rows": [["Integrated Resources Management", 27.5], ["Airport", 15.8], ["Road", 6.2], ["Others", 50.5]]}
    alone = "The Company is in the business of integrated resources management, mining services and other trading activities."
    assert not b.covers(alone, table)
    assert b.covers(alone.replace("Company", "Group"), table) and b.covers(alone, {**table, "group": False}) and b.covers(alone, None)
    assert b.covers("The Company runs airports and integrated resources.", table)


def test_each_clean_line_of_the_products_table_is_kept_without_its_codes(monkeypatch):
    lines = [("Pistons and piston rings 2811", 62.0), ("Others", 20.0), ("Sanitary napkins ITC HS Code: 9619", 10.0), ("Sale to Example Limited", 8.0)]
    monkeypatch.setattr(b, "product_table", lambda page: lines)
    assert b.listed("") == [["Pistons and piston rings", 62.0], ["Sanitary napkins", 10.0]]
    monkeypatch.setattr(b, "product_table", lambda page: [("Others", 100.0)])
    assert b.listed("") is None


def test_the_products_table_is_not_kept_twice():
    table = {"rows": [["Pistons", 62.0]], "source": "Annual report", "date": None, "link": "x.pdf"}
    filed = {"rows": [["Pistons", 62.0], ["Rings", 38.0]], "by": "product", "internal": None, "group": False, "source": "Annual report", "date": None, "link": "x.pdf"}
    assert b.merge({"listed": table}, {}, {"only": {"name": "Auto parts", "source": "Results", "date": None, "link": "y"}}, TODAY)["listed"] == table
    assert "listed" not in b.merge({"listed": table, "products": filed}, {}, {}, TODAY)


def test_the_best_source_is_picked_and_the_rest_left_out():
    bit = {"source": "s", "date": "2026-08-01", "link": "l"}
    said = {"quote": "The Company is primarily engaged in growing business investments.", **bit}
    life = {"quote": "The Group is engaged in the business of life insurance and pensions.", **bit}
    results = {"only": {"name": "Life Insurance", **bit}}
    assert "about" not in b.merge({"abouts": [(0, said)]}, {}, results, TODAY, "Insurance - Life")
    assert b.merge({"abouts": [(0, said), (0, life)]}, {}, results, TODAY, "Insurance - Life")["about"] == life
    assert b.merge({}, {}, {}, TODAY) is None


def year(parts, sales, **whole):
    total = sum(v for _, v in parts)
    return {"parts": parts, "whole": {"SegmentRevenue": total, "SegmentRevenueFromOperations": total, "RevenueFromOperations": sales, **whole}}


def test_a_sales_table_is_shown_only_when_it_adds_up():
    got = b.shares(year([("(a) CEMENT", 600.0), ("Paints", 390.0), ("Unallocated", 10.0)], 1000.0))
    assert got == {"by": "business", "rows": [["Cement", 60.0], ["Paints", 39.0], ["Others", 1.0]], "internal": None}
    assert b.shares(year([("Cement", 600.0), ("Paints", 400.0)], 700.0)) is None                      # not the sales in its accounts
    assert b.shares(year([("Cement", 600.0), ("Paints", 400.0)], 1000.0, SegmentRevenue=1500.0)) is None  # parts missing
    assert b.shares(year([("Segment A", 600.0), ("Segment B", 400.0)], 1000.0)) is None               # no names
    assert b.shares(year([("India", 700.0), ("Rest of the world", 300.0)], 1000.0))["by"] == "region"
    inside = b.shares(year([("Power", 800.0), ("Steel", 400.0), ("Less: Inter segment", -200.0)], 1000.0))
    assert inside["rows"] == [["Power", 66.7], ["Steel", 33.3]] and inside["internal"] == 16.7


@pytest.mark.parametrize(("filed", "name"), [
    ("PHARMACEUTICALS", "Pharmaceuticals"),
    ("The Company is engaged in business of Rubber Chemicals", "Rubber Chemicals"),
    ("Solar segment", "Solar"),
    ("The entire operations of the company relate to one segment only.", None),
    ("The Company has discontinued its operations", None),
    ("Compay is operating in single", None),
    ("Operating", None), ("Revenue from operations", None), ("Not applicable", None), ("Hfc-SI", None), ("", None),
])
def test_the_one_business_has_a_name_or_is_left_out(filed, name):
    assert b.single_part(filed) == name


@pytest.mark.parametrize(("filed", "shown"), [
    ("(i) (a) In India - E&P - Offshore", "In India - E&P - Offshore"), (". wind power", "Wind power"), ("BFSI segment", "BFSI"), ("IRON & STEEL", "Iron & steel"), ("FMCG", "FMCG")])
def test_names_are_as_filed_but_not_shouted(filed, shown):
    assert b.label(filed) == shown


@pytest.mark.parametrize(("sentence", "topic"), [
    ("Volatility in the prices of steel and other raw materials could adversely affect our margins.", "Cost of materials"),
    ("Delays in project execution may lead to cost overruns and affect our financial condition.", "Delays in projects"),
    ("Any further delays in payment of statutory dues may have an adverse impact on our cash flows.", None),
    ("Our business is well placed for growth.", None),
])
def test_a_risk_is_filed_under_what_it_is_about(sentence, topic):
    found = b.risk_topic(sentence)
    assert (found[0] if found else None) == topic


def test_words_broken_by_the_pdf_are_not_shown():
    assert b.broken("The Company provides ser vices to hotels")
    assert b.broken("The Company is engaged in manufact uring of tyres", b.vocabulary(["manufacturing of tyres", "of tyres"]))
    assert not b.broken("The Company is engaged in manufacturing of tyres")


DOC = {"source": "Filed", "companies": {"INFY": {
    "about": {"quote": "We provide software services.", "source": "Prospectus, page 9", "date": "2026-01-02", "link": "a.pdf"},
    "sales": {"by": "business", "rows": [["Software", 90.0], ["Others", 10.0]], "internal": None, "to": "2026-03-31", "group": True, "source": "Results", "date": "2026-05-01", "link": "b.html"},
    "risks": [{"topic": "Demand", "quote": "q", "source": "s", "date": None, "link": "https://x.test/c.pdf"}],
    "report": {"years": "2025-26", "link": "d.pdf"}}}}


def client(doc):
    return TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], business=lambda: doc))


def test_api_gives_whole_links_and_named_parts():
    c = client(DOC)
    got = c.get("/stocks/infy/business").json()
    assert got["sales"]["parts"] == [{"name": "Software", "share": 90.0}, {"name": "Others", "share": 10.0}]
    assert all(got[k]["link"].startswith("https://nsearchives.nseindia.com/") for k in ("about", "sales", "report")) and got["risks"][0]["link"] == "https://x.test/c.pdf"
    assert got["only"] is None and got["customers"] is None
    assert c.get("/stocks/INFY").json()["available"]["business"] is True and c.get("/stocks/TCS").json()["available"]["business"] is False
    assert c.get("/stocks/TCS/business").status_code == 404
    assert client(None).get("/stocks/INFY/business").status_code == 404


def test_the_published_file():
    """backend/data/business.json: small, and nothing without its filing, date and link."""
    doc = json.loads(b.OUTPUT.read_text(encoding="utf-8"))
    assert b.OUTPUT.stat().st_size < 1_500_000 and len(doc["companies"]) > 1500
    for symbol, c in doc["companies"].items():
        bits = [c[k] for k in ("about", "sales", "only", "listed", "exports", "customers") if k in c] + c.get("risks", [])
        assert all(x["source"] and x["link"] for x in bits), symbol
        assert not b.PRAISE.search(c.get("about", {}).get("quote", "")), symbol
        assert not b.PRAISE.search(b._LEADING_BUYERS.sub("", c.get("customers", {}).get("quote", ""))), symbol  # praise of its buyers is fine
        if "sales" in c:
            shares = [v for _, v in c["sales"]["rows"]]
            assert 2 <= len(shares) <= b.MAX_PARTS + 1 and abs(sum(shares) - 100) < .6 and min(shares) >= 0, symbol
        if "listed" in c:
            assert all(0 < v <= 100 and 4 <= len(n) <= 170 for n, v in c["listed"]["rows"]) and c.get("sales", {}).get("by") != "product", symbol
        assert len(c.get("risks", [])) <= 2 and all(len(x["quote"]) <= b.QUOTE_CHARS + 2 for x in bits if "quote" in x), symbol


def test_a_contract_term_isnt_filed_as_leaning_on_a_few_customers():
    few = dict(b.TOPICS)["A few customers"]
    assert not few.search("Certain contracts with our customers include provisions for liquidated damages.")
    assert few.search("We depend on our top ten customers for most of our revenue.")
