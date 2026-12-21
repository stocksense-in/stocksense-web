from fastapi.testclient import TestClient

from stocksense import mf
from stocksense.api.app import create_app
from test_mf import EXPENSES, lake_frames  # noqa: F401  (lake_frames: fixture)


def test_mf_endpoints(market, lake_frames):  # noqa: F811 (the fixture imported above)
    doc = mf.build(*lake_frames)
    c = TestClient(create_app(market=market, headlines=lambda: [], mutual_funds=lambda: doc))
    cats = c.get("/mf/categories").json()
    assert cats["as_of"] == "2026-12-11" and [x["category"] for x in cats["categories"]] == ["Flexi Cap", "Liquid"]
    assert "rolling_3y_beat_pct" in cats["notes"]
    funds = c.get("/mf/funds", params={"category": "Flexi Cap", "sort": "volatility", "limit": 3}).json()
    assert funds["total"] == 5 and len(funds["funds"]) == 3
    assert c.get("/mf/funds", params={"sort": "price"}).status_code == 422
    one = c.get("/mf/funds/101").json()
    assert one["name"] == "Fund 101" and one["category_median"]["return_3y"] is not None and len(one["weekly"]) > 300
    assert c.get("/mf/funds/999").status_code == 404

    empty = TestClient(create_app(market=market, headlines=lambda: [], mutual_funds=lambda: None))
    assert empty.get("/mf/categories").json()["categories"] == []
    assert empty.get("/mf/funds").json() == {"as_of": None, "total": 0, "funds": []}


def test_filter_by_what_a_fund_tracks(market):
    doc = {"as_of": "2026-12-11", "weeks": [], "categories": [], "funds": [
        {"code": c, "name": n, "amc": "A", "group": "Index Fund", "category": "Index Fund (Equity)", "tracks": t,
         "isin": None, "nav": 10.0, "nav_date": "2026-12-11", "launched": None, "history_from": "2020-01-03",
         "age_years": 7.0, "min_investment": None, "return_1y": r, "return_3y": r, "return_5y": None,
         "rolling_3y_beat_pct": None, "rolling_3y_periods": 0, "volatility": None, "max_drawdown": None,
         "drawdown_peak": None, "drawdown_trough": None, "w0": 0, "w": []}
        for c, n, t, r in [(1, "A Nifty 50 Index Fund", "NIFTY 50", 9.0), (2, "B Nifty Next 50 Index Fund", "NIFTY Next 50", 11.0),
                           (3, "C Nifty 50 Index Fund", "NIFTY 50", 9.1)]]}
    c = TestClient(create_app(market=market, headlines=lambda: [], mutual_funds=lambda: doc))
    got = c.get("/mf/funds", params={"tracks": "nifty 50"}).json()
    assert got["total"] == 2 and [f["code"] for f in got["funds"]] == [3, 1]


def test_expense_ratio_in_the_api(market, lake_frames):  # noqa: F811
    def client(doc):
        return TestClient(create_app(market=market, headlines=lambda: [], mutual_funds=lambda: doc))

    c = client(mf.build(*lake_frames, EXPENSES))
    funds = c.get("/mf/funds", params={"category": "Flexi Cap", "sort": "expense_ratio"}).json()["funds"]
    assert [(f["code"], f["expense_ratio"], f["expense_ratio_date"]) for f in funds[:3]] == [
        (102, 0.35, "2026-11-30"), (101, 0.62, "2026-11-30"), (103, None, None)]
    assert c.get("/mf/funds/101").json()["expense_ratio"] == 0.62
    assert "expense_ratio" in c.get("/mf/categories").json()["notes"]

    # A file written before the field existed (today's data/mf.json) is served with nulls.
    old = mf.build(*lake_frames)
    for f in old["funds"]:
        del f["expense_ratio"], f["expense_ratio_date"]
    r = client(old).get("/mf/funds", params={"sort": "expense_ratio"})
    assert r.status_code == 200 and {(f["expense_ratio"], f["expense_ratio_date"]) for f in r.json()["funds"]} == {(None, None)}
