import importlib
import re
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd

from stocksense import charts, trading

api = importlib.import_module("stocksense.api.app")  # the module (stocksense.api.app is also the app)


def rows(symbol: str, days: pd.DatetimeIndex, start: float, skip: set[str] = frozenset()) -> list[dict]:
    return [{"date": d, "symbol": symbol, "close": start + i} for i, d in enumerate(days)
            if d.date().isoformat() not in skip]


def sessions(end: str, n: int) -> pd.DatetimeIndex:
    return pd.bdate_range(end=end, periods=n)


def test_build_shares_calendars_and_keeps_gaps():
    days = sessions("2026-11-27", 300)
    closes = pd.DataFrame(rows("ACME", days, 100.0, skip={"2026-11-26"}) + rows("NIFTY50", days, 20000.0))
    doc = charts.build(closes)
    assert doc["as_of"] == "2026-11-27" and len(doc["days"]) == charts.DAILY_SESSIONS
    acme = doc["symbols"]["ACME"]
    assert len(acme["d"]) == len(doc["days"]) and len(acme["w"]) == len(doc["weeks"])
    assert acme["d"][doc["days"].index("2026-11-26")] is None  # didn't trade: no made-up price
    assert doc["weeks"][-1] == "2026-11-27" and acme["w"][-1] == acme["d"][-1]


def test_a_week_ending_on_a_holiday_keeps_thursdays_close():
    days = sessions("2026-11-27", 20)
    closes = pd.DataFrame(rows("ACME", days, 100.0, skip={"2026-11-20"}))
    doc = charts.build(closes)
    week = doc["weeks"].index("2026-11-19")  # the Friday was a holiday
    assert doc["symbols"]["ACME"]["w"][week] == doc["symbols"]["ACME"]["d"][doc["days"].index("2026-11-19")]


def test_a_years_rise_is_the_one_the_trading_page_gives():
    made = rows("ACME", sessions("2026-11-27", 300), 100.0, skip={"2025-11-26", "2025-11-27"})  # no trade a year ago to the day
    pts = [c for _, c in charts.points(charts.build(pd.DataFrame(made)), "ACME", "1y")]
    closes = pd.Series([r["close"] for r in made], index=pd.DatetimeIndex([r["date"] for r in made]))
    assert round((pts[-1] / pts[0] - 1) * 100, 1) == trading.moves(closes, closes)["1y"]["pct"]


def test_points_by_range():
    days = sessions("2026-11-27", 300)
    doc = charts.build(pd.DataFrame(rows("ACME", days, 100.0)))
    when = lambda t: datetime.fromtimestamp(t, timezone.utc)  # noqa: E731
    five = charts.points(doc, "acme", "5d")
    assert len(five) == 5 and when(five[-1][0]) == datetime(2026, 11, 27, 10, 0, tzinfo=timezone.utc)  # 15:30 IST
    month = charts.points(doc, "ACME", "1mo")
    assert when(month[0][0]).date() == date(2026, 10, 27) and len(month) == 24  # from that day's close
    assert when(charts.points(doc, "ACME", "1y")[0][0]).date() == date(2025, 11, 27)
    assert len(charts.points(doc, "ACME", "5y")) == len(doc["weeks"])
    assert charts.points(doc, "ACME", "1d") is None  # intraday: not in the file
    assert charts.points(doc, "NOPE", "1y") is None and charts.points(None, "ACME", "1y") is None


def test_the_api_reads_the_file_and_falls_back_to_yahoo(monkeypatch):
    doc = charts.build(pd.DataFrame(rows("ACME", sessions("2026-11-27", 30), 100.0)))
    yahoo = []
    monkeypatch.setattr(api, "load_charts", lambda: doc)
    monkeypatch.setattr(api.chart, "history", lambda s, r: yahoo.append((s, r)) or [(1, 2.0)])
    assert api.eod_history("ACME", "1mo")[-1][1] == 129.0 and yahoo == []
    assert api.eod_history("ACME", "1d") == [(1, 2.0)] and api.eod_history("SENSEX", "1y") == [(1, 2.0)]
    assert yahoo == [("ACME", "1d"), ("SENSEX", "1y")]


def test_write_reads_stocks_and_indices_from_the_lake(tmp_path):
    from stocksense.lake import Lake

    lake = Lake(tmp_path).ensure()
    days = sessions("2026-11-27", 40)
    eod = pd.DataFrame([{"date": d.date(), "symbol": s, "series": series, "close": 100.0 + i, "volume": 1000.0}
                        for i, d in enumerate(days) for s, series in (("ACME", "EQ"), ("SMEX", "SM"))])
    lake.write_table(eod, "eod_adjusted")
    idx = pd.DataFrame([{"date": d.date(), "index": name, "close": 20000.0 + i}
                        for i, d in enumerate(days) for name in ("NIFTY_50", "NIFTY_IT", "NIFTY_FINANCIAL_SERVICES", "SOMETHING_ELSE")])
    lake.write_table(idx, "index_prices")
    doc = charts.write(lake, tmp_path / "charts.json", today=date(2026, 11, 30))
    assert sorted(doc["symbols"]) == ["ACME", "NIFTY50", "NIFTYFINANCIALSERVICES", "NIFTYIT"]  # SME series and other indices left out
    assert (tmp_path / "charts.json").exists() and not (tmp_path / "charts.tmp").exists()


def test_a_kind_of_company_is_named_as_the_site_asks_for_it():
    site = (Path(__file__).parents[2] / "frontend/lib/sell.ts").read_text(encoding="utf-8").split("SECTOR_INDEX:")[1].split("};")[0]
    asked = set(re.findall(r"symbol: '([A-Z]+)'", site))
    assert asked == {*charts.SECTOR_INDICES, "BANKNIFTY"}


def test_a_chart_starts_at_a_fall_nothing_explains():
    days = sessions("2026-11-27", 300)
    doc = charts.build(pd.DataFrame(rows("DTIL", days, 100.0) + rows("ACME", days, 100.0)), {"DTIL": [days[250]], "GONE": [days[3]]})
    assert doc["starts"] == {"DTIL": days[250].date().isoformat()}
    assert len(charts.points(doc, "DTIL", "1y")) == 50 and len(charts.points(doc, "ACME", "1y")) > 250
    assert charts.start_of(doc, "DTIL", "1y") == days[250].date().isoformat()
    assert charts.start_of(doc, "DTIL", "1mo") is None and charts.start_of(doc, "ACME", "5y") is None
