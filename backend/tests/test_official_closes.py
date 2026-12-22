"""Prices must be the latest session's, and say which day they belong to."""

from datetime import date, datetime, timezone

import pandas as pd

from stocksense.jobs.prices import priced_at
from stocksense.market import MarketData, official_closes
from stocksense.sources import yahoo

CHARTS = {  # Friday and Monday; NEWCO last traded on Friday
    "as_of": "2026-12-21", "days": ["2026-12-17", "2026-12-18", "2026-12-21"],
    "symbols": {"INFY": {"d": [1095.2, 1098.9, 1115.0]}, "NEWCO": {"d": [None, 50.0, None]}, "GONE": {"d": [None, None, None]}},
}


def _row(symbol="INFY", price=1098.9, at="2026-12-20T10:18:08"):
    return {"symbol": symbol, "name": symbol, "sector": "it", "price": price, "price_change_pct": 0.34, "last_updated": at}


def _market(stamp, price=1098.9, **row):
    quotes = [{"symbol": "INFY", "price": price, "change_pct": 0.34, "updated_at": stamp}]
    return MarketData(rows=[_row(**row)], price_rows=quotes, charts=CHARTS)


def test_the_exchange_close_replaces_an_older_price_saved_later():
    # What happened on 21 Dec 2026: at 01:54 IST Yahoo still gave Friday's close.
    s = _market("2026-12-21T20:24:40").stock("INFY")
    assert (s.price, s.change_pct, s.price_at) == (1115.0, 1.47, "2026-12-21T10:00:00+00:00")
    assert s.updated_at == "2026-12-20T10:18:08"


def test_a_price_from_the_next_session_wins():
    s = _market("2026-12-22T04:30:00", price=1120.5).stock("INFY")
    assert (s.price, s.price_at) == (1120.5, "2026-12-22T04:30:00")


def test_fundamentals_saved_after_the_close_do_not_bring_the_old_price_back():
    assert _market("2026-12-21T20:24:40", at="2026-12-21T21:00:00").stock("INFY").price == 1115.0


def test_a_close_stands_over_the_weekend_and_missing_days_are_skipped():
    closes = official_closes({**CHARTS, "days": ["2026-12-16", "2026-12-17", "2026-12-18"]})
    monday_open = datetime(2026, 12, 21, 3, 45, tzinfo=timezone.utc).timestamp()
    assert closes["INFY"].holds_until == monday_open
    assert (closes["NEWCO"].updated_at, closes["NEWCO"].change_pct) == ("2026-12-17T10:00:00+00:00", None)
    assert "GONE" not in closes


def test_without_the_file_saved_prices_stand():
    assert official_closes(None) == {}
    assert MarketData(rows=[_row()], price_rows=[]).stock("INFY").price == 1098.9


def test_a_bar_is_stamped_with_its_own_day():
    night = datetime(2026, 12, 21, 20, 24, tzinfo=timezone.utc)
    assert priced_at(date(2026, 12, 18), night) == "2026-12-18T10:00:00+00:00"
    during = datetime(2026, 12, 21, 6, 0, tzinfo=timezone.utc)
    assert priced_at(date(2026, 12, 21), during) == "2026-12-21T06:00:00+00:00"


def test_yahoo_prices_come_with_their_day(monkeypatch):
    days = pd.to_datetime(["2026-12-17", "2026-12-18", "2026-12-21"])
    frame = pd.DataFrame({("INFY.NS", "Close"): [1095.2, 1098.9, None], ("INFY.NS", "Volume"): [10, 10, None]}, index=days)
    monkeypatch.setattr(yahoo.yf, "download", lambda **_: pd.concat([frame, frame.rename(columns={"INFY.NS": "B.NS"})], axis=1))
    assert yahoo.latest_prices(["INFY.NS", "B.NS"])["INFY.NS"] == (1098.9, 0.34, date(2026, 12, 18))
