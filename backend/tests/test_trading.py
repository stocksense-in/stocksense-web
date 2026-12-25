from datetime import date

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import trading
from stocksense.api.app import create_app
from stocksense.market import MarketData

DAYS = pd.bdate_range("2020-01-01", "2022-06-30")


def _frame(**columns):
    return pd.DataFrame({k: np.broadcast_to(np.asarray(v, dtype=float), len(DAYS)) for k, v in columns.items()}, index=DAYS)


def _rows(close: pd.DataFrame, traded: pd.DataFrame, series="EQ") -> pd.DataFrame:
    parts = [pd.DataFrame({"date": close.index, "symbol": s, "close": close[s], "high": close[s] * 1.01, "low": close[s] * 0.99,
                           "series": series, "traded": traded[s]}).dropna(subset=["close"]) for s in close]
    return pd.concat(parts, ignore_index=True)


def _period(doc, horizon, group=0):
    return doc["groups"][group]["periods"][horizon]


def test_rises_are_counted_at_the_end_and_on_the_way():
    spike = np.full(len(DAYS), 100.0)
    spike[DAYS == DAYS[DAYS >= "2021-06-10"][0]] = 130.0  # one day at +30%, back the next
    doc = trading.study(_frame(FLAT=100, SPIKE=spike), _frame(FLAT=1e6, SPIKE=1e6), since=date(2020, 1, 1))
    month = _period(doc, "1m")
    at = doc["gains"].index(30)
    assert month["closed"][at] == 0
    assert month["touched"][at] == round(100 / month["cases"], 2)  # only the month that starts at the end of May sees it
    assert month["touched"][at + 1] == 0 and month["lower"] == 0


def test_a_delisted_share_stays_in_at_its_last_price():
    gone = np.linspace(100, 40, len(DAYS))
    gone[DAYS > "2021-03-15"] = np.nan
    doc = trading.study(_frame(KEPT=100, GONE=gone), _frame(KEPT=1e6, GONE=np.where(np.isnan(gone), 0, 1e6)), since=date(2020, 1, 1))
    year = _period(doc, "1y")
    assert year["stopped"] > 0 and year["lower"] > year["stopped"] - 0.01
    alone = _period(trading.study(_frame(KEPT=100), _frame(KEPT=1e6), since=date(2020, 1, 1)), "1y")
    assert year["cases"] > alone["cases"] and alone["stopped"] == 0


def test_a_jump_the_exchange_doesnt_allow_is_not_a_rise():
    consolidated = np.where(DAYS >= "2021-02-10", 1000.0, 100.0)  # 10 shares became 1 and nobody recorded it
    doc = trading.study(_frame(C=consolidated), _frame(C=1e6), since=date(2020, 1, 1))
    assert all(p["touched"][0] == 0 for p in doc["groups"][0]["periods"].values())
    # a share worth paise is left alone: 5 paise to 10 paise is one step
    assert not trading.breaks(_frame(P=np.where(DAYS >= "2021-02-10", 0.10, 0.05))).any()
    penny = trading.study(_frame(P=0.5, Q=100), _frame(P=1e6, Q=1e6), since=date(2020, 1, 1))
    assert _period(penny, "1w")["cases"] == _period(trading.study(_frame(Q=100), _frame(Q=1e6), since=date(2020, 1, 1)), "1w")["cases"]


def test_groups_go_by_what_was_traded_before_each_day():
    many = {f"S{i:03d}": 100 for i in range(120)}
    worth = {s: 1e9 - i * 1e6 for i, s in enumerate(many)}
    rising = np.linspace(100, 300, len(DAYS))
    close, traded = _frame(**many), _frame(**worth)
    close["S119"] = rising  # the least traded one
    doc = trading.study(close, traded, since=date(2020, 1, 1))
    assert max(_period(doc, "1y")["touched"]) == 0 and _period(doc, "1y", 1)["touched"][0] == 5.0  # 1 of 20
    assert [trading.group_of(r) for r in (1, 100, 101, 500, 1000, 1001, 2600)] == [0, 0, 1, 2, 3, 4, 4]


def _doc():
    close = _frame(BIG=np.linspace(100, 200, len(DAYS)), QUIET=50, NEW=80, GONE=70)
    close.loc[DAYS < "2022-06-20", "NEW"] = np.nan
    close.loc[DAYS > "2022-01-31", "GONE"] = np.nan
    close.loc["2022-03-01":"2022-03-10", "BIG"] = 130
    traded = _frame(BIG=5e8, QUIET=2e4, NEW=1e8, GONE=1e6).where(close.notna(), 0.0)
    quiet = DAYS[-60::3]  # trades two days in three
    close.loc[quiet, "QUIET"], traded.loc[quiet, "QUIET"] = np.nan, 0.0
    traded.loc[DAYS[-5:], "BIG"] = 2e9
    market = pd.Series(np.linspace(1000, 1100, len(DAYS)), index=DAYS)
    return trading.build(_rows(close, traded), market, {}, since=date(2020, 1, 1))


def test_one_companys_figures():
    c = _doc()["companies"]
    assert set(c) == {"BIG", "QUIET", "NEW"}  # nothing for a share that stopped trading
    big = c["BIG"]
    assert (big["typical"], big["recent"], big["days_traded"], big["one_price_days"]) == (500_000_000, 2_000_000_000, 60, 0)
    assert big["first_day"] is None  # there on the first day of the files
    year = DAYS[DAYS <= DAYS[-1] - pd.DateOffset(years=1)][-1]
    was = np.linspace(100, 200, len(DAYS))[DAYS.get_loc(year)]
    assert big["moves"]["1y"]["pct"] == pytest.approx((200 / was - 1) * 100, abs=0.06)
    assert big["fall"]["low_date"] == "2022-03-01" and big["fall"]["back_date"] == "2022-03-11"
    assert (c["QUIET"]["days_traded"], c["QUIET"]["sessions"], c["QUIET"]["fall"]) == (40, 60, None)
    assert c["NEW"]["first_day"] == "2022-06-20" and c["NEW"]["sessions"] == 9 and c["NEW"]["moves"]["1m"] is None


def test_the_api_gives_the_figures_with_the_shares_alike():
    app = create_app(market=MarketData(rows=[{"symbol": "BIG", "name": "Big Ltd", "sector": "it"}]), trading=_doc)
    with TestClient(app) as client:
        got = client.get("/stocks/big/trading").json()
        assert (got["symbol"], got["alike"]["from"], got["alike"]["to"]) == ("BIG", 1, 100)
        assert len(got["alike"]["periods"]["1y"]["closed"]) == len(got["alike"]["gains"])
        assert client.get("/stocks/NEW/trading").json()["alike"] is None  # too new to say which shares are like it
        assert client.get("/stocks/GONE/trading").status_code == 404
        assert client.get("/stocks/BIG").json()["available"]["trading"] is True
    with TestClient(create_app(market=MarketData(rows=[{"symbol": "BIG", "name": "Big Ltd", "sector": "it"}]), trading=lambda: None)) as client:
        assert client.get("/stocks/BIG").json()["available"]["trading"] is False


def test_moves_stop_at_a_fall_nothing_explains():
    fell = np.where(DAYS >= "2022-03-10", 66.0, 100.0)  # DTIL, Aug 2021: a third gone in a day, too small for the 60% rule
    close, traded = _frame(DTIL=fell), _frame(DTIL=1e6)
    market = pd.Series(100.0, index=DAYS)
    first = {"DTIL": DAYS[0]}
    plain = trading.build(_rows(close, traded), market, first, since=date(2020, 1, 1))["companies"]["DTIL"]
    known = trading.build(_rows(close, traded), market, first, since=date(2020, 1, 1), known={"DTIL": [pd.Timestamp("2022-03-10")]})["companies"]["DTIL"]
    assert plain["moves"]["1y"]["pct"] == -34.0 and plain["fall"]["pct"] == -34.0
    assert known["moves"]["1y"] is None and known["moves"]["1m"]["pct"] == 0 and known["fall"] is None
