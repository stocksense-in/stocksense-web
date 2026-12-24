"""The list a page looks someone's own file up in, so that the file never has to leave the browser."""
import re

from fastapi.testclient import TestClient

from stocksense.api.app import BACKEND_DIR, create_app, load_isins

FUNDS = {"funds": [
    {"code": 101, "name": "Made Up Flexi Cap Fund", "isin": "INF000A01011", "regular": {"code": 201, "isin": "INF000A01029"}},
    {"code": 102, "name": "Made Up Direct Only Fund", "isin": None, "regular": None},
]}


def client(market, funds=FUNDS):
    return TestClient(create_app(market=market, headlines=lambda: [], mutual_funds=lambda: funds, isins=lambda: {"INFY": "INE009A01021"}))


def test_every_company_and_fund_with_what_identifies_it(market):
    doc = client(market).get("/directory").json()
    companies = {c["symbol"]: c for c in doc["companies"]}
    assert len(companies) == len(market.stocks())
    assert companies["INFY"] == {"symbol": "INFY", "name": "INFY Limited", "isin": "INE009A01021"}
    assert companies["TCS"]["isin"] is None  # not in our copy of NSE's list: said, not guessed
    assert doc["funds"] == [
        {"code": 101, "name": "Made Up Flexi Cap Fund", "isin": "INF000A01011", "regular": True, "regular_isin": "INF000A01029"},
        {"code": 102, "name": "Made Up Direct Only Fund", "isin": None, "regular": False, "regular_isin": None},
    ]
    assert client(market, None).get("/directory").json()["funds"] == []


def test_it_takes_nothing_from_whoever_asks(market):
    """No search words: the same answer for everybody is what keeps a file private."""
    operation = client(market).app.openapi()["paths"]["/directory"]["get"]
    assert not operation.get("parameters") and not operation.get("requestBody")


def test_our_copy_of_nses_list_has_isins_and_reaches_the_container():
    isins = load_isins()
    assert len(isins) > 2000 and isins["INFY"] == "INE009A01021"
    assert all(re.fullmatch(r"IN[A-Z0-9]{9}\d", i) for i in isins.values())
    assert "COPY _nse_symbols_cache.json" in (BACKEND_DIR / "Dockerfile").read_text(encoding="utf-8")
