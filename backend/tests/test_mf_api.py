from fastapi.testclient import TestClient

from stocksense import mf
from stocksense.api.app import create_app
from test_mf import lake_frames  # noqa: F401  (fixture)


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
