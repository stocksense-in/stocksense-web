"""What a fund is compared with, the record it brings from another fund house, and gains that come once."""

import pandas as pd
import pytest

from stocksense import mf, mf_kinds, mf_peers

WEEKS = pd.date_range("2020-01-03", "2026-12-25", freq="W-FRI")


def frames(funds: dict[int, dict]):
    """Schemes and weekly NAVs for funds given as {code: {name, category, group, rate, and optionally jumps {week: gain}}}."""
    rows, schemes = [], []
    for code, f in funds.items():
        value = 10.0
        for i, day in enumerate(WEEKS):
            value *= 1 + f.get("jumps", {}).get(i, f["rate"])
            rows.append({"date": day, "code": code, "nav": value})
        schemes.append({"code": code, "fund": f["name"], "name": f["name"], "amc": "Some AMC", "group": f["group"], "category": f["category"],
                        "isin_growth": None, "launched": f.get("launched", pd.NaT), "min_investment": f.get("least")})
    return pd.DataFrame(schemes), pd.DataFrame(rows)


def listed(funds):
    doc = mf.build(*frames(funds))
    return doc, {f["code"]: f for f in doc["funds"]}


@pytest.mark.parametrize("name, category, kind", [
    ("ICICI Prudential Healthcare Fund", "Sectoral/Thematic", "Pharma and healthcare"),
    ("Bank of India Consumption Fund", "Sectoral/Thematic", "Consumption"),       # the house is a bank, the fund isn't
    ("quant BFSI Fund", "Sectoral/Thematic", "Banking and finance"),
    ("quant Commodities Fund", "Sectoral/Thematic", "Energy and commodities"),
    ("Nippon India US Equity Opportunities Fund", "Sectoral/Thematic", None),
    ("Franklin India Opportunities Fund", "Sectoral/Thematic", None),
    ("Kotak Nifty SDL Apr 2027 Top 12 Equal Weight Index Fund", "Index Fund (Debt)", "Bond index funds ending in 2027"),
    ("DSP Nifty SDL Plus G-Sec Sep 2027 50:50 Index Fund", "Index Fund (Hybrid)", "Bond index funds ending in 2027"),
    ("BHARAT Bond ETF FOF - April 2032", "FoF Domestic", "Bond index funds ending in 2032"),
    ("HDFC Nifty LargeMidcap250 Plus 8-13 yr G-sec 70:30 Index Fund", "Index Fund (Hybrid)", None),
    ("HDFC Multi-Asset Active FOF", "FoF Domestic", "Multi-asset funds of funds"),
    ("HDFC Income Plus Arbitrage Active FOF", "FoF Domestic", None),
    ("HDFC Retirement Fund - Equity Plan", "Retirement", None),
])
def test_the_narrower_kind_inside_a_mixed_category(name, category, kind):
    assert mf_kinds.narrower(name, category) == kind


def test_a_fund_in_a_mixed_category_is_compared_with_its_like_or_with_nothing():
    sector = {"category": "Sectoral/Thematic", "group": "Equity"}
    funds = {i: {"name": f"House {i} Healthcare Fund", "rate": 0.004 + i / 1e5, **sector} for i in range(1, 6)}
    funds |= {i: {"name": f"House {i} Technology Fund", "rate": 0.001 + i / 1e5, **sector} for i in range(11, 16)}
    funds |= {21: {"name": "House Ethical Fund", "rate": 0.002, **sector}, 31: {"name": "House Housing Fund", "rate": 0.002, **sector}}
    doc, got = listed(funds)
    # The slowest healthcare fund beat every technology fund. That says nothing about it: among its like it is last
    assert got[1]["kin"] == "Pharma and healthcare" and got[1]["rolling_3y_beat_pct"] == 0
    assert got[15]["kin"] == "Technology" and got[15]["rolling_3y_beat_pct"] == 100
    assert got[21]["kin"] is None and got[21]["rolling_3y_beat_pct"] is None and got[21]["similar_drawdown"] is None
    category = doc["categories"][0]
    assert category["mixed"] and set(category["median"].values()) == {None} and category["fall_through_2020"] is None

    one, alone = mf.fund_detail(doc, 1), mf.fund_detail(doc, 21)
    assert one["category_funds"] == 5 and one["category_median"]["return_3y"] == got[3]["return_3y"]
    assert one["average"]["by"] == "kind" and one["average"]["name"] == "Pharma and healthcare"
    assert alone["mixed"] and alone["average"] is None and alone["category_median"]["return_3y"] is None


def test_a_jump_that_comes_once_is_told_apart_from_what_a_bond_fund_earns():
    funds = {i: {"name": f"Fund {i}", "category": "Credit Risk", "group": "Debt", "rate": 0.0015} for i in range(1, 7)}
    funds[1]["jumps"] = {len(WEEKS) - 200: 1.2}                # within 5 years, before the last 3
    funds[2]["jumps"] = {20: 0.5}                              # longer ago than any return shown
    funds[3]["jumps"] = {len(WEEKS) - 30: -0.3}                # a loss isn't a gain
    _, got = listed(funds)
    once = got[1]["one_off"]
    assert once["count"] == 1 and once["pct"] == 120.0 and once["return_3y"] is None and once["return_1y"] is None
    assert got[1]["return_5y"] > 20 and once["return_5y"] == pytest.approx(got[4]["return_5y"], abs=0.01)
    assert [got[c]["one_off"] for c in (2, 3, 4)] == [None] * 3
    shares = {i: {**f, "category": "Small Cap", "group": "Equity"} for i, f in funds.items()}
    assert {f["one_off"] for f in listed(shares)[1].values()} == {None}


def test_placeholders_in_amfis_list_are_not_taken_for_facts():
    liquid = {"category": "Liquid", "group": "Debt", "rate": 0.001}
    _, got = listed({1: {"name": "A", "launched": pd.Timestamp("1900-01-01"), "least": 5e7, **liquid}, 2: {"name": "B", "launched": pd.Timestamp("1995-05-01"), "least": 0.0, **liquid},
                     3: {"name": "C", "least": 25_000.0, **liquid}})
    assert got[1]["launched"] is None and got[1]["age_years"] == pytest.approx(7, abs=0.1) and got[2]["launched"] == "1995-05-01"
    assert [got[c]["min_investment"] for c in (1, 2, 3)] == [None, None, 25_000.0]


# ── a fund another house took over ───────────────────────────────────────────

CUT = 150  # the week the new house's code begins


def taken_over(**change):
    """An old house's Small Cap fund that ends the week before code 1 begins, among five open ones."""
    market = [1 + (0.02 if i % 2 else -0.015) for i in range(len(WEEKS))]
    level = pd.Series(market).cumprod().to_numpy() * 10
    navs = [{"date": d, "code": c, "nav": level[i] * (c if c < 9 else 3)} for c in (2, 3, 4, 5, 6) for i, d in enumerate(WEEKS)]
    navs += [{"date": d, "code": 1, "nav": level[i] * change.get("step", 1)} for i, d in enumerate(WEEKS) if i >= CUT]
    old = [{"date": d, "code": 90, "nav": level[i]} for i, d in enumerate(WEEKS) if i < CUT - change.get("gap", 0)]
    base = {"category": "Small Cap", "group": "Equity"}
    known = pd.DataFrame([{**base, "code": c, "fund": f"New Fund {c}", "amc": "New AMC", "launched": pd.Timestamp("2014-04-22") if c == 1 else pd.NaT} for c in range(1, 7)])
    closed = pd.DataFrame([{**base, "code": 90, "fund": "Old Small Cap", "amc": change.get("amc", "Old AMC"), "category": change.get("category", "Small Cap")}])
    return mf_peers.moved(closed, pd.DataFrame(old), known, pd.DataFrame(navs))


def test_a_fund_keeps_its_record_when_another_house_takes_it_over():
    found = taken_over()
    assert found.to_dict("records") == [{"code": 1, "old": 90, "was": "Old Small Cap", "was_amc": "Old AMC", "on": WEEKS[CUT].date()}]


@pytest.mark.parametrize("change", [
    {"step": 1.03},              # its value doesn't go on where the other stopped
    {"gap": 5},                  # a month between them
    {"amc": "New AMC"},          # the house is still there: its fund closed or merged
    {"category": "Mid Cap"},
])
def test_a_fund_that_only_looks_alike_is_not_its_past(change):
    assert taken_over(**change).empty
