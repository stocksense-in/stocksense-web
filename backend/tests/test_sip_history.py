from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import sip_history as sh
from stocksense.api import create_app


def growing(start: str, end: str, rate: float, base: float = 100.0, holidays: frozenset[str] = frozenset()) -> pd.DataFrame:
    """Weekday closes that grow at exactly `rate` a year, counted in actual days over 365."""
    days = [d for d in pd.bdate_range(start, end) if d.date().isoformat() not in holidays]
    first = days[0]
    return pd.DataFrame({"date": [d.date() for d in days],
                         "close": [base * (1 + rate) ** ((d - first).days / 365) for d in days],
                         "div_yield": [1.2] * len(days)})


# ── the XIRR solver ──────────────────────────────────────────────────────────

def test_xirr_matches_the_spreadsheet_example():
    # The worked example in Excel's and LibreOffice's XIRR documentation: 0.373362535
    days = [date(2008, 1, 1), date(2008, 3, 1), date(2008, 10, 30), date(2009, 2, 15), date(2009, 4, 1)]
    assert sh.xirr(days, [-10000, 2750, 4250, 3250, 2750]) == pytest.approx(0.373362535, abs=1e-8)


def test_xirr_of_one_year_and_of_no_gain():
    assert sh.xirr([date(2021, 1, 1), date(2022, 1, 1)], [-1000, 1100]) == pytest.approx(0.10, abs=1e-9)
    assert sh.xirr([date(2021, 1, 1), date(2021, 7, 1), date(2022, 1, 1)], [-500, -500, 1000]) == pytest.approx(0, abs=1e-9)
    assert sh.xirr([date(2021, 1, 1), date(2022, 1, 1)], [-1000, 250]) == pytest.approx(-0.75, abs=1e-9)


def test_xirr_of_a_big_gain_widens_its_search():
    assert sh.xirr([date(2021, 1, 1), date(2022, 1, 1)], [-100, 1000]) == pytest.approx(9.0, abs=1e-8)


def test_xirr_needs_money_in_and_out():
    with pytest.raises(ValueError):
        sh.xirr([date(2021, 1, 1), date(2022, 1, 1)], [-1000, -100])
    with pytest.raises(ValueError):
        sh.xirr([date(2021, 1, 1)], [-1000])


# ── months and one SIP ───────────────────────────────────────────────────────

def test_first_trading_day_of_each_month_and_the_first_month_is_dropped():
    closes = growing("2012-02-21", "2012-06-30", 0.0, holidays=frozenset({"2012-05-01"}))
    months = sh.first_days(closes)
    assert list(months["month"]) == ["2012-03", "2012-04", "2012-05", "2012-06"]  # Feb starts mid-month
    assert list(months["date"]) == [date(2012, 3, 1), date(2012, 4, 2), date(2012, 5, 2), date(2012, 6, 1)]


def test_a_sip_into_a_steady_10pc_market_returns_10pc():
    months = sh.first_days(growing("2011-12-01", "2016-01-31", 0.10))
    one = sh.simulate(months, 0, 36, amount=1000)
    assert one["start"] == "2012-01"
    assert one["xirr"] == pytest.approx(0.10, abs=1e-4)
    # each ₹1,000 grows at 10% a year from its own day to the valuation day (2015-01-01)
    expected = sum(1000 * 1.1 ** ((date(2015, 1, 1) - d).days / 365) for d in months["date"][:36])
    assert one["value"] == pytest.approx(expected, abs=1)


def test_a_flat_market_gives_back_what_went_in():
    months = sh.first_days(growing("2011-12-01", "2015-02-28", 0.0))
    one = sh.simulate(months, 0, 36, amount=1000)
    assert one["value"] == 36_000 and one["xirr"] == pytest.approx(0, abs=1e-6)


def test_fd_value_compounds_each_instalment_to_a_month_after_the_last():
    assert sh.fd_value(1, 1000, 0.12) == pytest.approx(1000 * 1.12 ** (1 / 12))
    assert sh.fd_value(12, 1000, 0.0) == pytest.approx(12_000)


# ── summaries and the document ───────────────────────────────────────────────

def test_summary_spreads_and_shares():
    windows = [{"start": f"2015-{m:02d}", "xirr": r, "value": v} for m, r, v in
               [(1, -0.05, 30_000), (2, 0.02, 37_000), (3, 0.08, 41_000), (4, 0.12, 44_000), (5, 0.20, 50_000)]]
    s = sh.summarise(windows, 3, amount=1000)
    assert s["invested"] == 36_000 and s["months"] == 36 and s["count"] == 5
    assert s["median_xirr"] == 0.08 and s["median_value"] == 41_000
    assert s["p10_xirr"] == pytest.approx(-0.022) and s["p90_xirr"] == pytest.approx(0.168)
    assert s["worst"]["start"] == "2015-01" and s["best"]["start"] == "2015-05"
    assert s["beat_fd"] == 0.6   # 8%, 12% and 20% beat 7%
    assert s["lost"] == 0.2      # only the first ended below the ₹36,000 put in
    assert s["fd_value"] == round(sh.fd_value(36, 1000))


def test_build_covers_every_start_month_that_has_a_full_period():
    closes = growing("2012-02-21", "2018-03-31", 0.10)
    doc = sh.build(closes, periods=(3, 5, 7), amount=1000)
    assert doc["first_month"] == "2012-03" and doc["valued_to"] == "2018-03-01"
    assert doc["includes_dividends"] is False and doc["dividend_yield"] == 0.012
    assert [p["years"] for p in doc["periods"]] == [3, 5]  # not enough history for 7 years
    three, five = doc["periods"]
    assert three["count"] == 73 - 36 and five["count"] == 73 - 60  # 73 months, Mar 2012 to Mar 2018
    assert three["windows"][-1]["start"] == "2015-03"  # last instalment Feb 2018, valued 1 Mar 2018
    assert all(w["xirr"] == pytest.approx(0.10, abs=1e-4) for w in three["windows"])
    assert three["beat_fd"] == 1 and three["lost"] == 0


def test_build_with_no_data():
    doc = sh.build(pd.DataFrame({"date": [], "close": []}))
    assert doc["as_of"] is None and doc["periods"] == []


def test_write_reads_nifty_from_the_lake(tmp_path):
    from stocksense.lake import Lake

    lake = Lake(tmp_path).ensure()
    closes = growing("2015-11-02", "2019-02-28", 0.08)
    other = closes.assign(close=closes["close"] * 3, index="NIFTY_BANK")
    lake.write_table(pd.concat([closes.assign(index="NIFTY_50"), other]), "index_prices")
    doc = sh.write(lake, tmp_path / "sip_history.json")
    assert (tmp_path / "sip_history.json").exists() and not (tmp_path / "sip_history.tmp").exists()
    assert [p["years"] for p in doc["periods"]] == [3]
    assert doc["periods"][0]["median_xirr"] == pytest.approx(0.08, abs=1e-4)  # NIFTY 50 only


# ── the API ──────────────────────────────────────────────────────────────────

def test_endpoint_serves_the_file(market):
    doc = sh.build(growing("2012-02-21", "2016-03-31", 0.10), periods=(3,), amount=1000)
    client = TestClient(create_app(market=market, headlines=lambda: [], sip_history=lambda: doc))
    body = client.get("/learn/sip-history").json()
    assert body["index"] == "NIFTY 50" and body["fd_rate"] == 0.07
    period = body["periods"][0]
    assert period["years"] == 3 and period["count"] == len(period["windows"]) == 13
    assert set(period["worst"]) == {"start", "xirr", "value"}


def test_endpoint_without_a_file(market):
    client = TestClient(create_app(market=market, headlines=lambda: [], sip_history=lambda: None))
    body = client.get("/learn/sip-history").json()
    assert body["as_of"] is None and body["periods"] == []
