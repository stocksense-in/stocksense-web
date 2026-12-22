from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import crash_replay as cr
from stocksense.api import create_app

MONTHLY = pd.DateOffset(months=1)


def weekdays(start: str, closes: list[float]) -> pd.Series:
    return pd.Series(closes, index=pd.bdate_range(start, periods=len(closes)), dtype=float)


def level(start: str, end: str, value: float = 100.0) -> pd.Series:
    days = pd.bdate_range(start, end)
    return pd.Series([value] * len(days), index=days, dtype=float)


NO_VIX = pd.Series(dtype=float, index=pd.DatetimeIndex([]))


def test_steps_fall_on_the_first_trading_day_on_or_after_each_date():
    closes = level("2015-01-01", "2015-06-30").drop(pd.Timestamp("2015-04-01"))
    days = cr.on_or_after(closes, date(2015, 1, 1), date(2015, 5, 1), MONTHLY)
    assert [d.date().isoformat() for d in days] == ["2015-01-01", "2015-02-02", "2015-03-02", "2015-04-02", "2015-05-01"]


def test_a_month_end_start_keeps_its_day_after_february():
    closes = level("2019-12-30", "2020-04-30")
    days = cr.on_or_after(closes, date(2019, 12, 30), date(2020, 3, 30), MONTHLY)
    assert [d.date().isoformat() for d in days] == ["2019-12-30", "2020-01-30", "2020-03-02", "2020-03-30"]


def test_a_step_counts_what_happened_since_the_last_one():
    closes = weekdays("2020-01-06", [100, 90, 99, 98, 49, 60])  # the 60 comes after the step
    s = cr.step(closes, closes.index[1], closes.index[4], NO_VIX)
    assert (s["close"], s["days"], s["down_days"]) == (49, 3, 2)
    assert s["worst_day"] == -0.5 and s["best_day"] == 0.1
    assert s["low_days"] is None              # never this low before
    assert s["worst_day_record"] is None      # four closes are not enough to call it a record
    assert s["vix"] is None and s["vix_usual"] is None


def test_how_long_since_it_was_this_low():
    closes = weekdays("2020-01-06", [80, 100, 100, 100, 100, 85, 79])
    assert cr.step(closes, closes.index[3], closes.index[5], NO_VIX)["low_days"] == 7
    assert cr.step(closes, closes.index[5], closes.index[6], NO_VIX)["low_days"] is None


def test_a_record_day_needs_years_of_calmer_days_before_it():
    calm = [100 + (i % 2) for i in range(1000)]
    closes = weekdays("2012-01-02", [*calm, 90, 90])
    s = cr.step(closes, closes.index[-3], closes.index[-1], NO_VIX)
    assert s["worst_day_record"] == 3  # 1,000 weekdays are 3.8 years
    small = weekdays("2012-01-02", [*calm, 100.5, 100.5])
    assert cr.step(small, small.index[-3], small.index[-1], NO_VIX)["worst_day_record"] is None


def test_the_usual_vix_is_from_earlier_readings_only():
    closes = level("2018-01-01", "2019-12-31")
    day = closes.index[300]
    vix = pd.Series(15.0, index=closes.index)
    vix[day:] = 70.0
    s = cr.step(closes, closes.index[290], day, vix)
    assert (s["vix"], s["vix_usual"]) == (70.0, 15.0)
    assert cr.step(closes, closes.index[90], closes.index[100], vix)["vix_usual"] is None  # under a year of readings


def test_the_biggest_fall_and_when_its_high_was_passed():
    closes = weekdays("2020-01-06", [100, 120, 90, 110, 60, 80, 119, 120, 130])
    fall = cr.biggest_fall(closes, closes.index[0], closes.index[5])
    assert fall == {"high_date": "2020-01-07", "high": 120, "low_date": "2020-01-10", "low": 60, "pct": -0.5, "back_date": "2020-01-15"}
    assert cr.biggest_fall(closes[:7], closes.index[0], closes.index[5])["back_date"] is None


def dipping() -> pd.Series:
    closes = level("2015-01-01", "2018-12-31")
    closes["2015-05-15":"2016-02-15"] = 60.0
    return closes


EPISODE = cr.Episode("x", "NIFTY_50", "NIFTY 50", date(2015, 3, 2), date(2016, 6, 2), MONTHLY, "1 month")


def test_an_episode_runs_on_past_its_end_and_buys_monthly_until_then():
    closes = dipping()
    doc = cr.build_episode(EPISODE, closes, NO_VIX, pd.Series(1.3, index=closes.index))
    assert doc["start"] == doc["steps"][0]["date"] == "2015-03-02"
    assert doc["end"] == doc["steps"][-1]["date"] == "2016-06-02" and len(doc["steps"]) == 16
    assert len(doc["monthly"]) == 15 and doc["monthly"][-1][0] == "2016-05-02"  # none on the last day
    assert doc["path"][0][0] == doc["start"] and doc["path"][-1][0] == "2017-06-02"
    assert {s["date"] for s in doc["steps"]} <= {d for d, _ in doc["path"]}
    assert doc["fall"]["pct"] == -0.4 and doc["dividend_yield"] == 0.013


def test_an_episode_the_history_does_not_cover_is_left_out():
    assert cr.build_episode(EPISODE, dipping()["2015-04-01":], NO_VIX) is None
    assert cr.build_episode(EPISODE, dipping()[:"2016-01-01"], NO_VIX) is None


def lake_with(tmp_path, closes: pd.Series):
    from stocksense.lake import Lake

    lake = Lake(tmp_path).ensure()
    df = pd.DataFrame({"date": closes.index.date, "close": closes.values, "div_yield": 1.2})
    lake.write_table(pd.concat([df.assign(index="NIFTY_50"), df.assign(index="INDIA_VIX", close=15.0)]), "index_prices")
    return lake


def test_write_reads_the_lake_and_keeps_the_last_file_when_nothing_is_covered(tmp_path):
    out = tmp_path / "crash_replay.json"
    doc = cr.write(lake_with(tmp_path, dipping()), out)
    assert [e["id"] for e in doc["episodes"]] == ["a"]  # the only episode these dates cover
    assert doc["as_of"] == "2018-12-31" and out.exists()
    before = out.read_text()
    with pytest.raises(RuntimeError):
        cr.write(lake_with(tmp_path / "short", dipping()["2017-01-01":]), out)
    assert out.read_text() == before


def test_episodes_have_their_own_ids_and_end_on_a_step():
    assert len({e.id for e in cr.EPISODES}) == len(cr.EPISODES)
    for e in cr.EPISODES:
        closes = level("2012-01-02", "2026-12-01")
        last = cr.on_or_after(closes, e.start, e.end, e.every)[-1]
        assert (pd.Timestamp(e.end) - last).days <= 4, e.id


def test_endpoint_serves_the_file_and_an_empty_one_without_it(market):
    doc = {"as_of": "2018-12-31", "includes_dividends": False,
           "episodes": [cr.build_episode(EPISODE, dipping(), NO_VIX)]}
    body = TestClient(create_app(market=market, headlines=lambda: [], crash_replay=lambda: doc)).get("/learn/crashes").json()
    assert body["episodes"][0]["steps"][3]["close"] == 60 and body["episodes"][0]["monthly"][0] == ["2015-03-02", 100]
    empty = TestClient(create_app(market=market, headlines=lambda: [], crash_replay=lambda: None)).get("/learn/crashes").json()
    assert empty == {"as_of": None, "includes_dividends": False, "episodes": []}
