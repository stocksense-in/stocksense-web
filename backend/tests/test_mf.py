import math

import pandas as pd
import pytest

from stocksense import mf
from stocksense.lake import Lake


def series(values, dates):
    return pd.Series(values, index=pd.DatetimeIndex(dates), dtype=float)


def test_point_return_uses_the_nav_on_the_same_date_years_before():
    s = series([100, 105, 110, 121], ["2024-12-11", "2025-12-11", "2025-12-12", "2026-12-11"])
    assert mf.point_return(s, 1) == pytest.approx(121 / 105 - 1)
    # no NAV on 11 Dec 2023 (a holiday) or within a week before it: no 3-year figure
    assert mf.point_return(s, 3) is None
    # the start falls on a holiday: the last NAV before it counts, as factsheets do
    s2 = series([100, 121], ["2024-12-09", "2026-12-11"])
    assert mf.point_return(s2, 2) == pytest.approx(math.sqrt(1.21) - 1)  # annualised


def test_volatility_and_drawdown():
    weeks = pd.date_range("2023-01-06", periods=120, freq="W-FRI")
    steady = series([100 * 1.002 ** i for i in range(120)], weeks)
    assert mf.volatility(steady) == pytest.approx(0, abs=1e-9)
    assert mf.volatility(steady.iloc[:40]) is None  # under a year of weeks
    s = series([100, 120, 90, 110, 130], pd.date_range("2026-01-02", periods=5, freq="W-FRI"))
    assert mf.max_drawdown(s) == (pytest.approx(-0.25), "2026-01-09", "2026-01-16")


def _fund(code, category, rate, weeks, start=0, end=None, group="Equity"):
    """Weekly NAVs growing at `rate` a week from week `start` to `end`."""
    end = len(weeks) if end is None else end
    return [{"date": d, "code": code, "nav": 10 * (1 + rate) ** (i - start)} for i, d in enumerate(weeks) if start <= i < end]


@pytest.fixture
def lake_frames(monkeypatch):
    monkeypatch.setattr(mf, "MIN_ROLLING_PERIODS", 4)
    weeks = pd.date_range("2020-12-04", "2026-12-11", freq="W-FRI")
    rates = {101: 0.004, 102: 0.003, 103: 0.002, 104: 0.001, 105: 0.0025}
    rows = [r for code, rate in rates.items() for r in _fund(code, "Flexi Cap", rate, weeks)]
    for code in (106, 107):  # fast funds merged a year ago: peers in the past only
        rows += _fund(code, "Flexi Cap", 0.005, weeks, end=len(weeks) - 60)
    rows += _fund(201, "Liquid", 0.0012, weeks, start=len(weeks) - 30, group="Debt")  # 30 weeks old
    navs = pd.DataFrame(rows)
    codes = sorted(navs["code"].unique())
    schemes = pd.DataFrame({
        "code": codes, "fund": [f"Fund {c}" for c in codes], "name": [f"Fund {c}" for c in codes],
        "amc": "Some AMC", "group": ["Debt" if c == 201 else "Equity" for c in codes],
        "category": ["Liquid" if c == 201 else "Flexi Cap" for c in codes],
        "isin_growth": [f"INF000000{c}" for c in codes],
        "launched": [pd.Timestamp("2013-01-01") if c == 101 else pd.NaT for c in codes],
        "min_investment": [500.0 if c == 101 else None for c in codes],
    })
    return schemes, navs


def test_build_figures_medians_and_weekly_series(lake_frames):
    doc = mf.build(*lake_frames)
    assert doc["as_of"] == "2026-12-11"
    funds = {f["code"]: f for f in doc["funds"]}
    assert set(funds) == {101, 102, 103, 104, 105, 201}  # the merged fund isn't listed

    best, worst = funds[101], funds[104]
    assert best["return_1y"] > best["return_3y"] - 1e-6 > 0  # steady growth: every horizon about the same
    assert best["rolling_3y_beat_pct"] == 100.0 and worst["rolling_3y_beat_pct"] == 0.0
    assert best["rolling_3y_periods"] > 100
    assert best["volatility"] == pytest.approx(0, abs=1e-6) and best["max_drawdown"] == 0.0
    assert best["launched"] == "2013-01-01" and best["age_years"] == pytest.approx(13.9, abs=0.1)
    assert best["min_investment"] == 500.0 and funds[102]["min_investment"] is None
    assert funds[102]["age_years"] == pytest.approx(6.0, abs=0.1)  # no launch date: since its first NAV

    young = funds[201]
    assert young["return_1y"] is None and young["rolling_3y_beat_pct"] is None and young["volatility"] is None
    assert young["w0"] == len(doc["weeks"]) - 30 and len(young["w"]) == 30

    flexi = next(c for c in doc["categories"] if c["category"] == "Flexi Cap")
    assert flexi["group"] == "Equity" and flexi["funds"] == 5
    assert flexi["median"]["return_3y"] == funds[105]["return_3y"]  # the middle of five
    assert [c["group"] for c in doc["categories"]] == ["Equity", "Debt"]


def test_the_merged_fund_still_counts_in_past_medians(lake_frames, monkeypatch):
    schemes, navs = lake_frames
    with_merged = mf.build(schemes, navs)
    survivors = ~schemes.code.isin([106, 107])
    without = mf.build(schemes[survivors], navs[~navs.code.isin([106, 107])])
    pick = {f["code"]: f["rolling_3y_beat_pct"] for f in with_merged["funds"]}
    alone = {f["code"]: f["rolling_3y_beat_pct"] for f in without["funds"]}
    # among survivors alone, 102 is always second of five; with the merged funds it was the median for years
    assert alone[102] == 100.0 and pick[102] < 50


def test_find_and_detail(lake_frames):
    doc = mf.build(*lake_frames)
    total, page = mf.find_funds(doc, category="flexi cap", sort="return_3y", limit=2)
    assert total == 5 and [f["code"] for f in page] == [101, 102] and "w" not in page[0]
    _, low_vol = mf.find_funds(doc, sort="return_1y")
    assert low_vol[-1]["code"] == 201  # no 1-year figure: last
    _, by_name = mf.find_funds(doc, q="fund 20", sort="name")
    assert [f["code"] for f in by_name] == [201]
    detail = mf.fund_detail(doc, 201)
    assert len(detail["weekly"]) == 30 and detail["weekly"][-1]["date"] == "2026-12-11"
    assert detail["category_funds"] == 1 and detail["category_median"]["return_1y"] is None
    assert mf.fund_detail(doc, 999) is None


def test_face_value_changes_are_undone_but_real_falls_kept():
    days = pd.date_range("2026-06-05", periods=4, freq="W-FRI")
    daily = pd.DataFrame({1: [4574.73, 4589.12, 459.37, 460.30],   # UTI Liquid, June 2026: face value cut tenfold
                          2: [7.38, 3.69, 3.70, 3.71]}, index=days)  # a credit fund writing off half its book
    fixed = mf.unrebase(daily)
    assert fixed[1].tolist() == pytest.approx([457.473, 458.912, 459.37, 460.30])
    assert fixed[2].tolist() == daily[2].tolist()


@pytest.mark.parametrize("name, category, expected", [
    ("UTI Nifty 50 Index Fund", "Index Fund (Equity)", "NIFTY 50"),
    ("HDFC NIFTY 50 Index Fund", "Index Fund (Equity)", "NIFTY 50"),
    ("ICICI Prudential Nifty Next 50 Index Fund", "Index Fund (Equity)", "NIFTY Next 50"),
    ("DSP Nifty 50 Equal Weight Index Fund", "Index Fund (Equity)", None),
    ("360 ONE ELSS Tax Saver Nifty 50 Index Fund", "Index Fund (Equity)", None),  # locked in for 3 years
    ("UTI Nifty200 Momentum 30 Index Fund", "Index Fund (Equity)", None),
    ("HDFC BSE Sensex Index Fund", "Index Fund (Equity)", "BSE Sensex"),
    ("Motilal Oswal Nifty Midcap 150 Index Fund", "Index Fund (Equity)", "NIFTY Midcap 150"),
    ("Nippon India Nifty Smallcap 250 Index Fund", "Index Fund (Equity)", "NIFTY Smallcap 250"),
    ("SBI Gold Fund", "FoF Domestic", "Gold"),
    ("Mirae Asset Gold ETF Fund of Fund", "FoF Domestic", "Gold"),  # "Asset" is the house, not what it holds
    ("Axis Gold and Silver Passive FOF", "FoF Domestic", None),
    ("Nippon India Silver ETF FoF", "FoF Domestic", "Silver"),
    ("ICICI Prudential Passive Multi-Asset Fund of Funds", "FoF Domestic", None),
    ("Parag Parikh Flexi Cap Fund", "Flexi Cap", None),
])
def test_what_a_passive_fund_tracks(name, category, expected):
    assert mf.tracks(name, category) == expected


# ── expense ratios (made-up figures: no source is cleared yet) ───────────────

EXPENSES = pd.DataFrame({
    "code": [101, 101, 102, 103],
    "date": ["2026-11-30", "2026-10-31", "2026-11-30", "2026-11-30"],
    "expense_ratio": [0.62, 0.70, 0.35, None],
})


def test_without_a_cleared_source_every_expense_ratio_is_null(lake_frames):
    doc = mf.build(*lake_frames)
    assert {(f["expense_ratio"], f["expense_ratio_date"]) for f in doc["funds"]} == {(None, None)}


def test_expense_ratio_is_the_latest_published_with_its_date(lake_frames):
    funds = {f["code"]: f for f in mf.build(*lake_frames, EXPENSES)["funds"]}
    assert (funds[101]["expense_ratio"], funds[101]["expense_ratio_date"]) == (0.62, "2026-11-30")
    assert (funds[102]["expense_ratio"], funds[102]["expense_ratio_date"]) == (0.35, "2026-11-30")
    for code in (103, 104):  # published without a figure; not in the source at all: never filled in
        assert funds[code]["expense_ratio"] is None and funds[code]["expense_ratio_date"] is None


def test_costs_change_no_other_figure(lake_frames):
    drop = ("expense_ratio", "expense_ratio_date")
    without, with_costs = mf.build(*lake_frames), mf.build(*lake_frames, EXPENSES)
    assert with_costs["categories"] == without["categories"]
    assert [{k: v for k, v in f.items() if k not in drop} for f in with_costs["funds"]] \
        == [{k: v for k, v in f.items() if k not in drop} for f in without["funds"]]


def test_sorting_by_expense_ratio_puts_the_cheapest_first_and_unknown_last(lake_frames):
    doc = mf.build(*lake_frames, EXPENSES)
    _, funds = mf.find_funds(doc, category="Flexi Cap", sort="expense_ratio")
    assert [f["code"] for f in funds][:2] == [102, 101] and {f["code"] for f in funds[2:]} == {103, 104, 105}
    _, dearest = mf.find_funds(doc, category="Flexi Cap", sort="expense_ratio", order="desc")
    assert [f["code"] for f in dearest][:2] == [101, 102]


def test_expense_ratios_load_from_the_lake_once_a_source_fills_the_dataset(tmp_path):
    lake = Lake(tmp_path)
    lake.write_table(pd.DataFrame({"code": [1]}), "mf_schemes")
    assert mf.load_expenses(lake).empty  # no dataset yet: nothing known, no error
    for day, ter in (("2026-10-31", 0.70), ("2026-11-30", 0.62)):
        lake.write_parquet(pd.DataFrame({"code": [101], "expense_ratio": [ter]}), mf.EXPENSES_DATASET, day=day)
    assert sorted(mf.load_expenses(lake)["expense_ratio"]) == [0.62, 0.70]


def test_a_dividend_plan_called_growth_is_left_out_when_the_real_one_is_there():
    def plan(code, fund, growth, reinvest):
        return {"code": code, "amc": "A", "fund": fund, "category": "Small Cap", "isin_growth": growth, "isin_reinvest": reinvest}
    schemes = pd.DataFrame([plan(1, "Small", "INF1", "INF2"), plan(2, "Small", "INF3", None), plan(3, "Small", None, None),
                            plan(4, "Lone", "INF4", "INF5"), plan(5, "No ISIN", None, None)])
    assert list(mf.without_mislabelled(schemes)["code"]) == [2, 4, 5]
