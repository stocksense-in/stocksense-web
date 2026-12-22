from datetime import date

import pandas as pd
from fastapi.testclient import TestClient

from stocksense import share_actions
from stocksense.api.app import create_app
from stocksense.market import MarketData

TODAY = date(2026, 12, 22)
ROWS = [  # symbol, series, ex_date, kind, multiplier, dividend, subject
    ("CHOICEIN", "EQ", "2026-12-18", "bonus", 2.0, None, "Bonus 1:1"),
    ("GAIL", "EQ", "2026-12-22", "dividend", None, 5.0, "Interim Dividend - Rs 5 Per Share"),
    ("GAIL", "EQ", "2026-12-22", "dividend", None, 1.5, "Special Dividend - Rs 1.50 Per Share"),
    ("GAIL", "EQ", "2026-12-23", "dividend", None, 9.0, "Dividend tomorrow"),
    ("SPLIT", "BE", "2026-06-01", "split", 10.0, None, "Face Value Split From Rs 10 To Re 1"),
    ("SPLIT", "BE", "2026-06-01", "bonus", 1.5, None, "Bonus 1:2"),
    ("DEMERGE", "EQ", "2026-07-01", "restructuring", None, None, "Demerger"),
    ("NORATIO", "EQ", "2026-07-02", "bonus", None, None, "Bonus"),
    ("MEET", "EQ", "2026-07-03", "other", None, None, "Annual General Meeting"),
    ("BOND", "N1", "2026-07-04", "dividend", None, 4.0, "Interest"),
    ("OLD", "EQ", "2024-01-01", "bonus", 2.0, None, "Bonus 1:1"),
]


def _doc():
    return share_actions.build(pd.DataFrame(ROWS, columns=["symbol", "series", "ex_date", "kind", "multiplier", "dividend", "subject"]), TODAY)


def test_each_ex_date_says_what_a_share_became_or_received():
    s = _doc()["symbols"]
    assert set(s) == {"CHOICEIN", "GAIL", "SPLIT", "DEMERGE", "NORATIO"}  # no meetings, bonds, old or future dates
    assert s["CHOICEIN"] == [{"ex_date": "2026-12-18", "shares": 2.0, "dividend": None, "other": None, "subject": "Bonus 1:1"}]
    assert [(a["ex_date"], a["dividend"], a["shares"]) for a in s["GAIL"]] == [("2026-12-22", 6.5, None)]
    assert s["SPLIT"][0]["shares"] == 15.0
    assert (s["DEMERGE"][0]["other"], s["NORATIO"][0]["other"], s["NORATIO"][0]["shares"]) == ("restructuring", "bonus", None)


def test_the_api_answers_for_every_symbol_asked_for():
    app = create_app(market=MarketData(rows=[]), share_actions=_doc)
    with TestClient(app) as client:
        got = client.get("/stocks/actions", params={"symbols": "choicein, GAIL,INFY", "since": "2026-12-20"}).json()
        assert got["symbols"]["CHOICEIN"] == [] and got["symbols"]["INFY"] == []
        assert got["symbols"]["GAIL"][0]["dividend"] == 6.5
        assert client.get("/stocks/actions").status_code == 422
    with TestClient(create_app(market=MarketData(rows=[]), share_actions=lambda: None)) as client:
        assert client.get("/stocks/actions", params={"symbols": "INFY"}).status_code == 503
