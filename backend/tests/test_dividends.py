from datetime import date

import pandas as pd
from fastapi.testclient import TestClient

from conftest import ROWS
from stocksense import dividends
from stocksense.api import create_app

TODAY = date(2026, 11, 26)


def actions(symbol="TCS"):
    rows = [(date(2021, 7, 16), "dividend", 7.0, "Interim Dividend Rs 7"),
            (date(2022, 7, 15), "dividend", 8.0, "Interim Dividend Rs 8"),
            (date(2023, 7, 14), "dividend", 9.0, "Interim Dividend Rs 9"),
            (date(2024, 7, 16), "dividend", 10.0, "Interim Dividend Rs 10"),
            (date(2025, 7, 16), "dividend", 11.0, "Interim Dividend Rs 11"),
            (date(2026, 1, 16), "dividend", 57.0, "Interim Dividend Rs 11 / Special Dividend Rs 46"),
            (date(2026, 7, 15), "dividend", 12.0, "Interim Dividend Rs 12"),
            (date(2027, 1, 15), "dividend", 13.0, "Interim Dividend Rs 13"),  # announced, not yet ex
            (date(2018, 5, 31), "bonus", None, "Bonus 1:1")]
    return pd.DataFrame([{"symbol": symbol, "ex_date": d, "kind": k, "dividend": v, "subject": s} for d, k, v, s in rows])


def test_years_streak_ttm_and_actions():
    tcs = dividends.build(actions(), today=TODAY)["companies"]["TCS"]
    assert [y["fiscal_year"] for y in tcs["years"]] == [2022, 2023, 2024, 2025, 2026]
    assert tcs["years"][-1]["per_share"] == 68.0  # FY26: Jul 2025 11 + Jan 2026 57
    assert tcs["ttm_per_share"] == 69.0  # Jan 2026 57 + Jul 2026 12; the Jan 2027 one isn't paid yet
    assert tcs["paid_years_in_a_row"] == 5 and tcs["last_dividend"] == {"ex_date": "2026-07-15", "per_share": 12.0}
    assert not tcs["streak_since_data_start"]  # the data starts in 2018, FY2019-21 had no dividend
    assert tcs["capital_actions"][0]["kind"] == "bonus"


def test_note():
    tcs = dividends.build(actions(), today=TODAY)["companies"]["TCS"]
    assert dividends.note(tcs, 3450.0) == ("Paid a dividend every year for the last 5 years. "
                                           "₹69 per share over the past 12 months, a 2.0% yield at ₹3,450.")
    assert "kept in the business" in dividends.note({"paid_years_in_a_row": 0, "ttm_per_share": 0})


def test_api(market):
    symbol = ROWS[0]["symbol"]
    doc = dividends.build(actions(symbol), today=TODAY)
    client = TestClient(create_app(market=market, headlines=lambda: [], history=lambda s, r: [], dividends=lambda: doc))
    body = client.get(f"/stocks/{symbol}/dividends").json()
    assert body["ttm_per_share"] == 69.0 and "every year" in body["note"]
    assert client.get("/stocks/NOPE/dividends").status_code == 404
    assert client.get(f"/stocks/{symbol}").json()["available"]["dividends"] is True


def test_streak_back_to_the_start_of_the_data():
    rows = pd.DataFrame([{"symbol": "X", "ex_date": date(y, 8, 1), "kind": "dividend", "dividend": 1.0, "subject": "Div"}
                         for y in range(2010, 2026)])
    x = dividends.build(rows, today=TODAY)["companies"]["X"]
    assert x["streak_since_data_start"] and x["data_from_fiscal_year"] == 2012
    assert dividends.note(x).startswith("Paid a dividend every year since FY2012 (as far back as this data goes).")


def paid(symbol, day, amount):
    return {"symbol": symbol, "series": "EQ", "ex_date": day, "kind": "dividend", "dividend": amount, "subject": f"Dividend Rs {amount}"}


def test_dividends_large_enough_to_look_like_a_fall():
    acts = pd.DataFrame([paid("TVTODAY", date(2023, 2, 22), 67.0), paid("TVTODAY", date(2024, 9, 13), 1.0), paid("ACME", date(2024, 6, 3), 2.0),
                         {**paid("ACME", date(2024, 6, 3), 3.0), "subject": "Special Dividend Rs 3"}, paid("WRONG", date(2024, 6, 3), 90.0)])
    prices = pd.DataFrame([("TVTODAY", date(2023, 2, 22), 307.65), ("TVTODAY", date(2024, 9, 13), 230.0), ("ACME", date(2024, 6, 3), 100.0),
                           ("WRONG", date(2024, 6, 3), 100.0)], columns=["symbol", "date", "prev_close"])
    big = dividends.large(acts, prices, TODAY)
    assert big == {"TVTODAY": [{"ex_date": "2023-02-22", "per_share": 67.0, "pct": 21.8}],
                   "ACME": [{"ex_date": "2024-06-03", "per_share": 5.0, "pct": 5.0}]}  # two on one day count together
    assert dividends.large(acts, prices, date(2029, 1, 1)).keys() == {"ACME"}  # five years back


def at(day):
    return int(pd.Timestamp(day, tz="UTC").timestamp())


def test_the_chart_marks_them_and_counts_the_cash():
    entry = {"large": [{"ex_date": "2023-02-22", "per_share": 60.0, "pct": 20.0}]}
    points = [(at("2023-02-20"), 250.0), (at("2023-02-21"), 300.0), (at("2023-02-22"), 240.0), (at("2023-02-23"), 245.0)]
    marks, total = dividends.on_chart(points, entry)
    assert marks == [{"t": at("2023-02-22"), "ex_date": "2023-02-22", "per_share": 60.0, "pct": 20.0}]
    assert total == 22.0  # 245 + 60 over 250, where the price alone is down 2%
    halved = [(t, c / 2) for t, c in points]
    assert dividends.on_chart(halved, entry)[1] == 22.0  # prices adjusted for a later split
    assert dividends.on_chart(points[2:], entry) == dividends.on_chart(points[:2], entry) == dividends.on_chart(points, None) == ([], None)


def test_history_carries_them(market):
    symbol = ROWS[0]["symbol"]
    doc = {"companies": {symbol: {"years": [], "large": [{"ex_date": "2023-02-22", "per_share": 60.0, "pct": 20.0}]}}}
    points = [(at("2023-02-21"), 300.0), (at("2023-02-22"), 240.0)]
    client = TestClient(create_app(market=market, headlines=lambda: [], history=lambda s, r: points, dividends=lambda: doc))
    body = client.get(f"/stocks/{symbol}/history?range=1y").json()
    assert body["with_dividends_pct"] == 0.0 and body["dividends"][0]["per_share"] == 60.0
    assert client.get(f"/stocks/{symbol}/history?range=1d").json()["dividends"] == []


def test_a_split_since_then_shrinks_what_was_paid_before_it():
    a = actions().assign(multiplier=None)
    split = {"symbol": "TCS", "ex_date": date(2026, 2, 26), "kind": "split", "dividend": None, "subject": "Rs 10 to Re 1", "multiplier": 10.0}
    tcs = dividends.build(pd.concat([a, pd.DataFrame([split])], ignore_index=True), today=TODAY)["companies"]["TCS"]
    assert tcs["ttm_per_share"] == 17.7  # ₹57 before it is ₹5.70 a share now, and ₹12 after it (ANGELONE, 2026)
    assert tcs["years"][-1] == {"fiscal_year": 2026, "per_share": 6.8}  # so the years before it can be set beside that
    both = {**split, "kind": "bonus_split"}
    assert dividends.build(pd.concat([a, pd.DataFrame([both])], ignore_index=True), today=TODAY)["companies"]["TCS"]["years"][-1]["per_share"] == 6.8


def test_no_yield_for_a_company_that_just_split_up():
    said = dividends.note({"paid_years_in_a_row": 5, "ttm_per_share": 23.0}, 330.0, split_up="2026-04-30")
    assert "yield at" not in said and "before a part of the company left, so no yield is given." in said


def test_a_yield_that_cannot_last_is_said_to_be_one():
    years = [{"fiscal_year": y, "per_share": 0.0} for y in range(2022, 2027)]
    once = dividends.note({"years": years, "ttm_per_share": 13.0, "paid_years_in_a_row": 0}, 15.21)
    assert "an 85.5% yield" in once and "don't expect it again" in once
    usual = dividends.note({"years": [{**y, "per_share": 12.0} for y in years], "ttm_per_share": 13.0, "paid_years_in_a_row": 5}, 100.0)
    assert "a 13.0% yield" in usual and "expect" not in usual
    assert "expect" not in dividends.note({"years": years, "ttm_per_share": 1.0, "paid_years_in_a_row": 0}, 100.0)
