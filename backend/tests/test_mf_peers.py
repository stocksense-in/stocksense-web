import numpy as np
import pandas as pd
import pytest

from stocksense import mf, mf_peers
from stocksense.lake import Lake

WEEKS = pd.date_range("2018-06-01", "2026-12-18", freq="W-FRI")


def nav(rate, start=0, end=None, first=10.0):
    """Weekly NAVs growing at `rate` a week from week `start` up to `end`, NaN outside."""
    i = np.arange(len(WEEKS), dtype=float)
    out = first * (1 + rate) ** (i - start)
    out[(i < start) | (i >= (len(WEEKS) if end is None else end))] = np.nan
    return out


def plans(rows):
    return pd.DataFrame([{"amc": "Old AMC", "fund": "Old Fund", "category": "Large Cap", "group": "Equity", **r} for r in rows])


FAMILY = plans([{"code": 1, "isin_reinvest": None},    # regular, growth
                {"code": 2, "isin_reinvest": None},    # direct, growth
                {"code": 3, "isin_reinvest": None},    # direct, dividends paid out
                {"code": 4, "isin_reinvest": "INF1"}])  # dividends reinvested


def family_weeks():
    paid = nav(0.003, end=200)
    paid[100:] *= 0.9  # a payout leaves the NAV
    return pd.DataFrame({1: nav(0.0028, end=200), 2: nav(0.003, end=200), 3: paid, 4: nav(0.0031, end=200)}, index=WEEKS)


def test_a_closed_funds_direct_growth_plan_is_the_one_that_grew_most():
    assert mf_peers.direct_growth(FAMILY, family_weeks()) == 2


def test_no_plan_is_picked_when_the_navs_cannot_tell():
    weeks = family_weeks()
    assert mf_peers.direct_growth(FAMILY[FAMILY["code"] == 1], weeks) is None  # one plan: it could be the regular one
    assert mf_peers.direct_growth(FAMILY[FAMILY["code"] == 4], weeks) is None  # dividends only
    assert mf_peers.direct_growth(FAMILY, weeks.iloc[:20]) is None             # under half a year together


def test_an_old_share_class_of_a_fund_still_listed_is_not_a_closed_fund():
    known = pd.DataFrame([{"amc": "Old AMC", "fund": "OLD FUND"}])
    assert mf_peers.closed_funds(FAMILY, family_weeks(), known).empty
    found = mf_peers.closed_funds(FAMILY, family_weeks(), known.assign(fund="Another Fund"))
    assert found.to_dict("records") == [{"code": 2, "amc": "Old AMC", "fund": "Old Fund", "category": "Large Cap", "group": "Equity"}]


def test_the_average_counts_a_closed_fund_until_it_closed():
    good = {c: nav(0.002) for c in range(1, 6)}
    weeks = pd.DataFrame({**good, 9: nav(-0.01, end=100)}, index=WEEKS)
    survivors, everyone = mf_peers.average(weeks, [1, 2, 3, 4, 5]), mf_peers.average(weeks, [1, 2, 3, 4, 5, 9])
    assert everyone.index[0] == pd.Timestamp("2018-07-06") and everyone.iloc[0] == 100  # not before categories exist
    assert everyone.iloc[-1] < survivors.iloc[-1]
    # while it was open the average moved by the mean of all six; after it closed, by the rest
    assert everyone.iloc[1] / 100 - 1 == pytest.approx((5 * 0.002 - 0.01) / 6)
    assert everyone.iloc[-1] / everyone.iloc[-2] - 1 == pytest.approx(0.002)


def test_the_average_of_one_index_starts_with_the_data():
    weeks = pd.DataFrame({c: nav(0.002) for c in range(1, 7)}, index=WEEKS)
    assert mf_peers.average(weeks, list(range(1, 7)), WEEKS[0]).index[0] == WEEKS[0]


def test_no_average_for_a_few_funds_or_a_short_time():
    weeks = pd.DataFrame({c: nav(0.002) for c in range(1, 5)}, index=WEEKS)
    assert mf_peers.average(weeks, [1, 2, 3, 4]).empty
    late = pd.DataFrame({c: nav(0.002, start=len(WEEKS) - 30) for c in range(1, 7)}, index=WEEKS)
    assert mf_peers.average(late, list(range(1, 7))).empty


def crash(depth, start=0):
    out = nav(0.0, start=start)
    out[80:] *= 1 - depth
    return out


def test_falls_are_compared_only_with_funds_open_for_the_same_weeks():
    old = {c: crash(d) for c, d in zip(range(1, 6), (0.30, 0.35, 0.40, 0.45, 0.50))}
    young = {c: crash(0.6, start=120) for c in range(11, 14)}  # opened after the crash
    falls = mf_peers.similar_falls(pd.DataFrame({**old, **young}, index=WEEKS), [*old, *young])
    assert falls[1] == pytest.approx(-0.40) and falls[5] == pytest.approx(-0.40)
    assert falls[11] == 0.0  # nobody has fallen in the weeks a young fund has lived through


def test_the_file_and_one_funds_answer_carry_the_averages():
    good = {c: nav(0.002 + c / 100_000) for c in range(1, 6)}
    weeks = pd.DataFrame({**good, 9: nav(-0.01, end=100), **{c: nav(0.001) for c in range(21, 26)}, 6: nav(0.002, start=len(WEEKS) - 10)}, index=WEEKS)
    navs = weeks.rename_axis("date").reset_index().melt("date", var_name="code", value_name="nav").dropna()
    index_fund = navs["code"].drop_duplicates().map(lambda c: 21 <= c <= 25).tolist()
    codes = navs["code"].drop_duplicates().tolist()
    schemes = pd.DataFrame({"code": codes, "amc": "Some AMC", "fund": [f"Fund {c} Nifty 50 Index" if i else f"Fund {c}" for c, i in zip(codes, index_fund)],
                            "group": ["Index Fund" if i else "Equity" for i in index_fund],
                            "category": ["Index Fund (Equity)" if i else "Large Cap" for i in index_fund],
                            "isin_growth": None, "launched": pd.NaT, "min_investment": None})
    schemes["name"] = schemes["fund"]
    doc = mf.build(schemes, navs)
    assert [(a["by"], a["name"], a["funds"], a["closed"]) for a in doc["averages"]] == [("category", "Large Cap", 6, 1), ("tracks", "NIFTY 50", 5, 0)]
    assert 9 not in {f["code"] for f in doc["funds"]}

    one = mf.fund_detail(doc, 1)
    assert one["average"]["name"] == "Large Cap" and one["nifty"]["name"] == "NIFTY 50"
    assert len(one["average"]["values"]) == len(one["weekly"])
    assert one["average"]["values"][:5] == [None] * 5 and one["average"]["values"][5] == 100.0  # from July 2018
    young = mf.fund_detail(doc, 6)
    assert len(young["average"]["values"]) == 10 and None not in young["average"]["values"]
    tracker = mf.fund_detail(doc, 21)
    assert tracker["average"]["by"] == "tracks" and tracker["nifty"] is None  # it is one of them already
    # A file written before the averages existed still answers.
    del doc["averages"]
    assert mf.fund_detail(doc, 1)["average"] is None


FUND = {"code": 122639, "name": "Parag Parikh Flexi Cap Fund", "amc": "PPFAS Mutual Fund", "isin": "INF879O01027",
        "regular": {"code": 122640, "isin": "INF879O01019"}}


@pytest.mark.parametrize("q, found", [
    ("Parag Parikh Flexi Cap Fund - Direct Plan - Growth", True), ("parag parikh flexi cap regular growth", True), ("ppfas flexicap", True),
    ("INF879O01027", True), ("inf879o01019", True), ("122640", True), ("119551", False), ("INF879O01099", False),
    ("direct growth", False), ("parag small cap", False), ("PARAG", True),
])
def test_a_fund_is_found_by_the_name_an_app_shows(q, found):
    assert mf.matches(FUND, q) is found


def test_closed_funds_come_out_of_the_lake_beside_the_open_ones(tmp_path):
    lake = Lake(tmp_path)
    base = {"amc": "Old AMC", "structure": "open", "category": "Large Cap", "group": "Equity", "special": False, "isin_growth": None}
    lake.write_table(pd.DataFrame([
        {**base, "code": 1, "fund": "Old Fund", "plan": None, "option": None, "isin_reinvest": None},
        {**base, "code": 2, "fund": "Old Fund", "plan": None, "option": None, "isin_reinvest": None},
        {**base, "code": 7, "fund": "Open Fund", "plan": "direct", "option": "growth", "isin_reinvest": None},
        {**base, "code": 8, "fund": "Unlabelled Fund", "plan": None, "option": None, "isin_reinvest": None},  # still priced: not closed
        {**base, "code": 10, "fund": "Unlabelled Fund", "plan": None, "option": None, "isin_reinvest": None},
    ]), "mf_schemes")
    weeks = pd.DataFrame({1: nav(0.0028, end=300), 2: nav(0.003, end=300), 7: nav(0.002), 8: nav(0.002), 10: nav(0.0021)}, index=WEEKS)
    navs = weeks.rename_axis("date").reset_index().melt("date", var_name="code", value_name="nav").dropna()
    lake.write_parquet(navs[navs["date"] >= "2022-01-07"].astype({"code": int}), "mf_nav", date_col="date")
    schemes, got = mf.load(lake)
    assert sorted(schemes["code"]) == [2, 7] and sorted(got["code"].unique()) == [2, 7]
