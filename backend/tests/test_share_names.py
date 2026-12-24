from datetime import date

import pandas as pd
from fastapi.testclient import TestClient

from stocksense import share_names
from stocksense.api.app import create_app
from stocksense.market import MarketData

TRADED = pd.DataFrame([("ETERNAL", "EQ"), ("NEWCO", "BE"), ("SMALLONE", "SM"), ("SMALLTWO", "ST"), ("REUSED", "EQ"), ("BOTH", "SM"), ("BOTH", "EQ")], columns=["symbol", "series"])
RENAMED = pd.DataFrame([("ZOMATO", "ETERNAL"), ("OLDCO", "NEWCO"), ("ETERNAL", "ETERNAL"), ("REUSED", "NEWCO"), ("OLDFUND", "FUND")], columns=["traded_symbol", "current_symbol"])
ISSUES = pd.DataFrame([("SMALLONE", "Small One Limited")], columns=["symbol", "company"])


def _doc():
    return share_names.build(TRADED, RENAMED, ISSUES, date(2026, 12, 24))


def test_earlier_symbols_lead_to_shares_that_trade_now():
    assert _doc()["was"] == {"OLDCO": "NEWCO", "ZOMATO": "ETERNAL"}, "not a fund, and not a symbol another company has taken"


def test_sme_shares_are_those_not_on_the_main_board():
    assert _doc()["sme"] == [["SMALLONE", "Small One Limited"], ["SMALLTWO", None]]


def _row(symbol, name, cap):
    return {"symbol": symbol, "name": name, "sector": "it", "market_cap": cap, "price": 10.0}


def test_the_api_lists_every_name_once_and_the_same_for_everybody():
    rows = [_row("SMALLTWO", "Moved Up Limited", 5), _row("ETERNAL", "Eternal Limited", 900), _row("ZOMATO", "Zomato Ltd", None)]
    with TestClient(create_app(market=MarketData(rows=rows), share_names=_doc)) as client:
        answer = client.get("/stocks/names")
        got = answer.json()
        assert got["names"] == [["ETERNAL", "Eternal Limited"], ["SMALLTWO", "Moved Up Limited"]], "largest first, without the old entry"
        assert got["was"] == {"ZOMATO": "ETERNAL"}, "NEWCO isn't covered"
        assert got["sme"] == [["SMALLONE", "Small One Limited"]], "one that is covered isn't called SME"
        assert answer.headers["cache-control"].startswith("public")
    with TestClient(create_app(market=MarketData(rows=rows), share_names=lambda: None)) as client:
        assert len(client.get("/stocks/names").json()["names"]) == 3, "without the file the names are still there"
