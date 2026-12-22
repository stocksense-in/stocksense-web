import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import mf, mf_regular
from stocksense.api.app import create_app
from stocksense.sources import amfi

WEEKS = pd.date_range("2020-12-04", "2026-12-11", freq="W-FRI")


def market(seed=1, swing=0.02):
    """What a fund's holdings did each week."""
    return np.random.default_rng(seed).normal(0.003, swing, len(WEEKS) - 1)


def nav(returns, cost, start=10.0, weeks=None):
    """A plan holding that, with `cost` % a year taken out of it."""
    steps = np.log1p(returns) + np.log(1 - cost / 100) * 7 / 365
    s = pd.Series(start * np.exp(np.concatenate([[0], np.cumsum(steps)])), index=WEEKS)
    return s if weeks is None else s.iloc[-weeks:]


def plan(code, fund="Alpha Flexi Cap Fund", **over):
    return {"code": code, "name": fund, "fund": fund, "amc": "Alpha", "category": "Flexi Cap", "group": "Equity",
            "option_raw": "Growth", "isin_growth": f"INF{code}", "isin_reinvest": None, "launched": pd.NaT,
            "min_investment": None, **over}


def run(direct, regular, navs, names=None):
    return mf_regular.match(pd.DataFrame(direct), pd.DataFrame(regular), pd.DataFrame(navs), names)


def test_the_gap_is_the_extra_cost_over_the_same_dates():
    r = market()
    twins, ended = run([plan(1)], [plan(2)], {1: nav(r, 0.6), 2: nav(r, 1.6, start=8)})
    t = twins[1]
    assert (t["code"], t["isin"], t["nav_date"]) == (2, "INF2", "2026-12-11") and ended["matched"] == 1
    d, g = nav(r, 0.6), nav(r, 1.6, start=8)
    start = WEEKS[WEEKS <= "2021-12-11"][-1]
    by_hand = ((d.iloc[-1] / d[start]) ** (1 / 5) - (g.iloc[-1] / g[start]) ** (1 / 5)) * 100
    assert t["gap_5y"] == pytest.approx(by_hand, abs=0.005) and 0.9 < t["gap_5y"] < 1.5


def test_a_young_fund_has_no_long_gap():
    r = market()
    twins, _ = run([plan(1)], [plan(2)], {1: nav(r, 0.6, weeks=70), 2: nav(r, 1.6, weeks=70)})
    assert twins[1]["gap_1y"] is not None and twins[1]["gap_3y"] is None and twins[1]["gap_5y"] is None
    twins, ended = run([plan(1)], [plan(2)], {1: nav(r, 0.6, weeks=5), 2: nav(r, 1.6, weeks=5)})
    assert twins == {} and ended["too new to check"] == 1


def test_other_holdings_or_a_regular_plan_that_did_better_are_not_a_twin():
    r = market()
    twins, ended = run([plan(1)], [plan(2)], {1: nav(r, 0.6), 2: nav(market(seed=2), 1.6)})
    assert twins == {} and ended["moves differently"] == 1
    twins, ended = run([plan(1)], [plan(2)], {1: nav(r, 1.6), 2: nav(r, 0.6)})
    assert twins == {} and ended["odd gap"] == 1


def test_no_extra_cost_is_a_gap_of_nothing():
    r = market()
    twins, _ = run([plan(1)], [plan(2)], {1: nav(r, 0.6), 2: nav(r, 0.602)})
    assert twins[1]["gap_5y"] == 0.0


def test_the_full_name_tells_share_classes_and_dividend_options_apart():
    r = market()
    navs = {c: nav(r, cost) for c, cost in ((1, 0.6), (2, 1.6), (3, 1.6), (4, 1.6), (5, 1.6))}
    names = {1: "Alpha Flexi Cap Fund - Direct - Growth", 2: "Alpha Flexi Cap Fund - Growth", 3: "Alpha Flexi Cap Fund - IDCW Plan",
             4: "Alpha Flexi Cap Fund - Institutional - Growth", 5: "Alpha Flexi Cap Fund - Discontinued Growth"}
    others = [plan(c) for c in (2, 3, 4, 5)]
    assert run([plan(1)], others, navs, names)[0][1]["code"] == 2
    # two that can't be told apart: no guess
    twins, ended = run([plan(1)], [plan(2), plan(3)], navs, {1: names[1], 2: names[2], 3: names[2]})
    assert twins == {} and ended["more than one"] == 1
    # the same class on both sides is a pair
    old = {1: "Alpha Fund - Direct - PF Plan - Growth", 4: "Alpha Fund - PF Plan - Growth", 2: names[2]}
    assert run([plan(1)], [plan(2), plan(4)], navs, old)[0][1]["code"] == 4
    # a direct plan that is really a dividend option gets none
    assert run([plan(1)], [plan(2)], navs, {1: "Alpha Flexi Cap Fund - Direct - IDCW", 2: names[2]})[0] == {}


def test_growth_option():
    row = pd.DataFrame([plan(1)]).itertuples().__next__()
    assert mf_regular.is_growth(row, None) and mf_regular.is_growth(row, "Alpha Dividend Yield Fund - Direct - Growth")
    assert not mf_regular.is_growth(row, "Alpha Liquid Fund - Unclaimed Redemption Plan")
    payout = next(pd.DataFrame([plan(1, isin_reinvest="INF9")]).itertuples())
    assert not mf_regular.is_growth(payout, None) and mf_regular.is_growth(payout, "Alpha Fund - Growth")


def test_another_fund_house_or_category_never_matches():
    r = market()
    navs = {1: nav(r, 0.6), 2: nav(r, 1.6)}
    assert run([plan(1)], [plan(2, amc="Beta")], navs)[1]["no regular plan"] == 1
    assert run([plan(1)], [plan(2, category="ELSS")], navs)[1]["no regular plan"] == 1


def test_full_names():
    text = "AMC,Code,Scheme Name,Scheme NAV Name\nAlpha,101084,Alpha Gilt,Alpha Gilt Fund - IDCW Plan\nAlpha,x,,\n"
    assert amfi.parse_full_names(text) == {101084: "Alpha Gilt Fund - IDCW Plan"}


def test_the_document_and_the_api_carry_the_twin():
    r = market()

    def long(navs):
        return pd.concat([pd.DataFrame({"date": s.index, "code": c, "nav": s.values}) for c, s in navs.items()])

    closed = nav(r, 1.6).iloc[:-20]  # a regular plan that stopped being priced isn't offered
    doc = mf.build(pd.DataFrame([plan(1), plan(3, "Beta Fund")]), long({1: nav(r, 0.6), 3: nav(r, 0.5)}), None,
                   (pd.DataFrame([plan(2), plan(4, "Beta Fund")]), long({2: nav(r, 1.6, start=200), 4: closed}), {}))
    funds = {f["code"]: f for f in doc["funds"]}
    assert set(funds) == {1, 3} and funds[3]["regular"] is None
    twin = funds[1]["regular"]
    assert twin["code"] == 2 and twin["nav"] == round(twin["nav"], 2)
    # a document written before regular plans were added still answers
    old = {**doc, "funds": [{k: v for k, v in funds[3].items() if k != "regular"}, funds[1]]}
    c = TestClient(create_app(headlines=lambda: [], mutual_funds=lambda: old))
    assert c.get("/mf/funds/1").json()["regular"] == twin
    assert c.get("/mf/funds/3").json()["regular"] is None
    listed = c.get("/mf/funds", params={"sort": "name", "regular": True}).json()["funds"]
    assert listed[0]["regular"] == twin and not listed[1].get("regular")
    assert all(f["regular"] is None for f in c.get("/mf/funds").json()["funds"])  # lists stay small unless asked
