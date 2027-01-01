"""Who may be suggested at all (stocksense/ideas.py), and what the lists say about those who are."""
from dataclasses import replace
from datetime import date

import pytest
from conftest import PRICES, ROWS
from fastapi.testclient import TestClient

from stocksense import ideas
from stocksense.api.app import create_app
from stocksense.market import MarketData

TODAY = date(2027, 1, 1)
OWNERS = {"companies": {"TCS": {"quarters": [], "pledge": {"as_of": "2026-09-30", "pledged_pct_of_promoter": 0.0}}}}


def trades(symbol="TCS", **over):
    return {"companies": {symbol: {"first_day": None, "typical": 50_000_000, "fall": None, **over}}}


def tcs(market, **over):
    return replace(next(s for s in market.stocks() if s.symbol == "TCS"), **{"pe": 25.0, "pe_from": "filings", "pe_to": "2026-09-30", **over})


def test_an_ordinary_company_may_be_suggested(market):
    assert ideas.why_not(tcs(market), trades(), OWNERS, TODAY) is None


@pytest.mark.parametrize("stock, traded, pledged, why", [
    ({}, {"first_day": "2025-01-02"}, 0, "new"), ({}, {"first_day": "2025-01-01"}, 0, None),
    ({"pe": None, "pe_from": "loss"}, {}, 0, "profit"), ({"pe": None, "pe_from": "unclear"}, {}, 0, "profit"), ({"pe": -4.0}, {}, 0, "profit"),
    ({"pe_to": "2026-06-30"}, {}, 0, "results"), ({"pe_to": None, "pe_from": "yahoo"}, {}, 0, None),
    ({}, {}, 25, "pledged"), ({}, {}, 24.9, None),
    ({}, {"typical": 9_999_999}, 0, "quiet"), ({}, {"typical": 10_000_000}, 0, None),
])
def test_each_rule_at_its_line(market, stock, traded, pledged, why):
    owners = {"companies": {"TCS": {"quarters": [], "pledge": {"as_of": "2026-09-30", "pledged_pct_of_promoter": pledged}}}}
    assert ideas.why_not(tcs(market, **stock), trades(**traded), owners, TODAY) == why


def test_what_we_do_not_know_leaves_nobody_out(market):
    assert ideas.why_not(tcs(market, pe=None, pe_from="undated", pe_to=None), None, None, TODAY) is None  # 30-day-old prices, and only Yahoo has a P/E
    assert ideas.why_not(tcs(market), {"companies": {}}, {"companies": {}}, TODAY) is None
    assert ideas.facts("TCS", None, None) == {"traded": None, "fall": None, "pledged": None}


def test_results_are_overdue_only_after_the_law_gives_them_time(market):
    """September's quarter is the last one there can be until December's year or quarter is due."""
    assert ideas.why_not(tcs(market, pe_to="2026-12-31"), trades(), OWNERS, date(2027, 5, 31)) is None
    assert ideas.why_not(tcs(market, pe_to="2026-12-31"), trades(), OWNERS, date(2027, 6, 30)) == "results"


def test_only_lists_that_suggest_companies_go_by_these_rules():
    fall = {"pct": -61.5, "high_date": "2024-01-01", "low_date": "2025-03-01", "back_date": None}
    traded = {"companies": {**trades("INFY", typical=5)["companies"], **trades("TCS", fall=fall)["companies"]}}
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], extra_watch=lambda: None, insolvency=lambda: None,
                              trading=lambda: traded, holders=lambda: OWNERS))
    page = c.get("/stocks", params={"ideas": True, "page_size": 200}).json()
    found = {s["symbol"]: s for s in page["results"]}
    assert "INFY" not in found and page["total"] == len(found)
    assert found["TCS"]["idea"] == {"traded": 50_000_000, "fall": fall, "pledged": 0.0}
    every = {s["symbol"]: s for s in c.get("/stocks", params={"page_size": 200}).json()["results"]}
    assert "INFY" in every and every["TCS"]["idea"] is None
    assert "INFY" in [s["symbol"] for s in c.get("/stocks", params={"ideas": True, "symbols": "INFY"}).json()["results"]]


def test_a_least_size_is_asked_of_the_server():
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: []))
    caps = [s["market_cap"] for s in c.get("/stocks", params={"page_size": 200}).json()["results"] if s["market_cap"]]
    line = sorted(caps)[len(caps) // 2]
    got = c.get("/stocks", params={"min_cap": line, "page_size": 200}).json()
    assert got["total"] == sum(v >= line for v in caps) < len(caps) and all(s["market_cap"] >= line for s in got["results"])
