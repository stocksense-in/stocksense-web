import json
from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import ipo, ipo_record as rec
from stocksense.api import create_app

T = pd.Timestamp


def issue(symbol="NEWCO", company="Newco Limited", board="mainboard", opens="2020-01-06", closes="2020-01-08",
          listing="2020-01-13", low=95.0, high=100.0, price=100.0):
    return {"symbol": symbol, "company": company, "board": board, "opens": T(opens), "closes": T(closes),
            "listing": T(listing) if listing else pd.NaT, "price_low": low, "price_high": high, "issue_price": price}


def span(traded, first, last="2026-01-01", symbol=None, isin=None, series="EQ"):
    return {"traded_symbol": traded, "symbol": symbol or traded, "isin": isin or f"I-{traded}", "first": T(first), "last": T(last), "series": series}


def found(issues, spans):
    rows, left = rec.first_trades(pd.DataFrame(issues), pd.DataFrame(spans))
    return rows.to_dict("records"), left


def test_an_issue_is_followed_from_its_first_trade_at_its_issue_price():
    rows, left = found([issue()], [span("NEWCO", "2020-01-13")])
    assert (rows[0]["symbol"], rows[0]["listed"], rows[0]["price"]) == ("NEWCO", T("2020-01-13"), 100) and left == {}


def test_a_move_to_the_main_board_does_not_become_the_listing():
    """NSE writes the day and price of the move over the IPO's own."""
    moved = issue(board="sme", listing="2023-06-01", price=640.0)
    rows, _ = found([moved], [span("NEWCO", "2020-01-13", series="SM")])
    assert (rows[0]["listed"], rows[0]["price"]) == (T("2020-01-13"), 100)


def test_a_price_outside_the_band_is_not_believed():
    rows, _ = found([issue(price=10.0)], [span("NEWCO", "2020-01-13")])
    assert rows[0]["price"] == 100


def test_a_later_partly_paid_line_leads_to_the_share_itself():
    spans = [span("NEWCOLTD", "2020-01-13"), span("NEWSML", "2020-01-14", series="SM"), span("NEWCOPP", "2024-05-01"), span("OTHER", "2020-01-14")]
    rows, _ = found([issue(symbol="NEWCOPP", listing="2024-05-01", price=11.0)], spans)
    assert (rows[0]["symbol"], rows[0]["listed_as"], rows[0]["price"]) == ("NEWCOLTD", "NEWCOPP", 100)


def test_what_is_not_a_new_listing_is_left_out_and_counted():
    issues = [issue("OLDCO"), issue("FPOCO", "Fpoco Limited - FPO"), issue("PULLED", "Pulled Limited-Issue Withdrawn"),
              issue("NEVER", "Never Listed Limited"), issue("SOON", opens="2025-12-22", closes="2025-12-24", listing=None)]
    rows, left = found(issues, [span("OLDCO", "2011-01-03")])
    assert rows == []
    assert left == {"not a new listing": 3, "never traded on NSE, or traded elsewhere first": 1, "not traded yet": 1}


def test_a_new_name_and_a_new_isin_are_the_same_share_but_a_reused_past_is_not():
    spans = pd.DataFrame([span("NEWCO", "2020-01-13", "2021-05-01", isin="A"), span("RENAMED", "2021-05-02", "2022-05-01", isin="A"),
                          span("RENAMED", "2022-05-02", isin="B"), span("NEWCO", "2012-01-01", "2014-01-01", isin="OLD"), span("OTHER", "2020-01-13")])
    lines = rec.lines_of("NEWCO", T("2020-01-13"), spans)
    assert sorted(zip(lines["traded_symbol"], lines["isin"])) == [("NEWCO", "A"), ("RENAMED", "A"), ("RENAMED", "B")]


def prices(rows):
    return pd.DataFrame([{"date": T(d), "symbol": s, "series": series, "close": c, "close_traded": t, "turnover": 1.0} for d, s, series, c, t in rows])


def test_a_change_of_symbol_carries_the_later_split_back():
    """The share traded at 200 when renamed and later split in two; only the new symbol's prices are adjusted for it."""
    got = rec.joined(prices([("2021-01-01", "OLD", "EQ", 100, 100), ("2021-01-02", "OLD", "EQ", 200, 200),
                             ("2021-01-03", "NEW", "EQ", 100, 200), ("2021-01-04", "NEW", "EQ", 110, 110)]))
    assert list(got) == [50, 100, 100, 110]


def test_an_sme_bonus_missing_from_the_feed_is_undone_and_a_real_fall_is_not():
    bonus = rec.joined(prices([("2021-01-01", "A", "SM", 100, 100), ("2021-01-02", "A", "SM", 52.5, 52.5)]))
    assert list(bonus) == [50, 52.5]
    limit_down = rec.joined(prices([("2021-01-01", "A", "SM", 100, 100), ("2021-01-02", "A", "SM", 80, 80)]))
    assert list(limit_down) == [100, 80]
    crash = rec.joined(prices([("2021-01-01", "A", "EQ", 100, 100), ("2021-01-02", "A", "EQ", 30, 30)]))
    assert list(crash) == [100, 30]


@pytest.mark.parametrize("drop,ratio", [(0.525, 2), (0.35, 3), (0.21, 5), (0.262, 4), (0.418, 2.5), (0.105, 10), (0.035, 30)])
def test_split_ratio(drop, ratio):
    assert rec.split_ratio(drop) == ratio


class Row:
    price, listed, closes = 100.0, T("2020-01-13"), T("2020-01-08")


def test_both_buyers_are_followed_beside_the_index_over_their_own_dates():
    index = pd.Series([100.0, 110.0, 121.0], index=[T("2020-01-08"), T("2020-01-13"), T("2020-07-10")])
    close = pd.Series([150.0, 120.0], index=[T("2020-01-13"), T("2020-07-13")])
    got = rec.outcome(Row, close, 150.0, index, T("2020-12-31"))
    assert got["day_one"] == 0.5 and not {"1y", "3y"} & set(got)
    half = got["6m"]
    assert half["bought"] == pytest.approx(-0.2) and half["allotted"] == pytest.approx(0.2)
    assert half["bought_index"] == pytest.approx(0.1) and half["allotted_index"] == pytest.approx(0.21)
    assert half["stopped"] is False


def test_a_share_that_stopped_trading_is_kept_at_its_last_price():
    index = pd.Series(100.0, index=pd.date_range("2020-01-01", "2022-01-01"))
    got = rec.outcome(Row, pd.Series([100.0, 5.0], index=[T("2020-01-13"), T("2020-03-02")]), 100.0, index, T("2022-01-01"))
    assert got["gone"] and got["1y"]["stopped"] and got["1y"]["allotted"] == pytest.approx(-0.95)


def test_spread_counts_the_losers_and_every_issue_once():
    s = rec.spread([-0.6, -0.2, -0.01, 0.0, 0.2, 0.4, 3.0])
    assert s["below"] == 3 and s["bands"] == [1, 0, 2, 1, 1, 1, 1] and sum(s["bands"]) == s["n"] == 7


def test_board_record_shows_a_horizon_only_with_enough_issues():
    after = {"bought": 0.1, "allotted": -0.1, "bought_index": 0.2, "allotted_index": 0.2, "stopped": False}
    rows = [{"day_one": 0.5 if i else -0.1, "gone": i == 0, "listed": T("2020-01-13"), "6m": after, **({"1y": after} if i < 3 else {})} for i in range(12)]
    got = rec.board_record(rows)
    assert list(got["after"]) == ["6m"] and got["gone"] == 1
    assert (got["after"]["6m"]["bought"]["behind"], got["after"]["6m"]["bought"]["below"]) == (12, 0)
    assert got["years"] == [{"year": 2020, "n": 12, "p50": 0.5, "below": 1, "over40": 11}]


def test_the_published_file_adds_up():
    doc = json.loads(rec.OUTPUT.read_text(encoding="utf-8"))
    for board in doc["boards"].values():
        spreads = [board["day_one"]] + [a[w] for a in board["after"].values() for w in ("allotted", "bought")]
        for s in spreads:
            assert sum(s["bands"]) == s["n"] and sum(s["bands"][:3]) == s["below"]
            assert s["p10"] <= s["p25"] <= s["p50"] <= s["p75"] <= s["p90"]
        assert sum(y["n"] for y in board["years"]) <= board["issues"] == board["day_one"]["n"]


# ── what the page's own list makes of the same feed ──


def test_a_move_to_the_main_board_is_not_a_recent_ipo():
    past = [{"symbol": "NEW", "company": "New", "securityType": "Equity", "ipoEndDate": "05-OCT-2026", "listingDate": "08-OCT-2026", "issuePrice": "100"},
            {"symbol": "MOVED", "company": "Moved", "securityType": "SME", "ipoEndDate": "21-JUN-2019", "listingDate": "07-OCT-2026", "issuePrice": "640"}]
    assert [r["symbol"] for r in ipo.recent_listings(past, {}, today=date(2026, 10, 14))] == ["NEW"]


@pytest.mark.parametrize("text,seller", [("Offer for Sale + Fresh Issue", "both"), ("Fresh + Offer for sale", "both"), ("Offer for Sale", "owners"),
                                         ("Fresh Issue", "company"), (None, None), ("Issue Withdrawn", None)])
def test_who_gets_the_money(text, seller):
    assert ipo.who_sells(text) == seller
    assert ipo.build_issue({"issueType": text}, today=date(2026, 10, 14)).seller == seller


def test_api(monkeypatch):
    class Nse:
        @staticmethod
        def past_issues():
            today = f"{ipo.today_ist():%d-%b-%Y}"
            return [{"symbol": "NEW", "company": "New", "securityType": "SME", "ipoEndDate": today, "listingDate": today, "issuePrice": "100"}]

    class Market:
        def stocks(self):
            return []

    doc = json.loads(rec.OUTPUT.read_text(encoding="utf-8")) | {"recent": {"NEW": ["2026-12-01", 12.5, 90.0, "2026-12-24"]}}
    with TestClient(create_app(market=Market(), headlines=lambda: [], nse=Nse, ipo_record=lambda: doc)) as client:
        body = client.get("/ipos/record").json()
        assert set(body["boards"]) == {"mainboard", "sme"} and "recent" not in body
        row = client.get("/ipos/listings").json()[0]
        assert (row["day_one_pct"], row["close"], row["close_date"], row["price"]) == (12.5, 90.0, "2026-12-24", None)
    with TestClient(create_app(market=Market(), headlines=lambda: [], nse=Nse, ipo_record=lambda: None)) as client:
        assert client.get("/ipos/record").json()["boards"] == {}
        assert client.get("/ipos/listings").json()[0]["day_one_pct"] is None
