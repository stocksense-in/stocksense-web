"""Margin, ROE, growth and promoter holding from filings: when each is used, and what stands in for it (filed.py)."""

from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import filed, financials
from stocksense.api.app import create_app
from stocksense.market import MarketData

TODAY = date(2026, 12, 25)


def row(**over):
    return {"symbol": "ACME", "name": "Acme", "sector": "it", "price": 200.0, "market_cap": 2000.0, "pe_ratio": 20.0, "pe_from": "filings",
            "net_margin": 10.0, "roe": 15.0, "revenue_cagr_3yr": 8.0, "promoter_holding": 20.0, "debt_equity": 0.3,
            "last_updated": "2026-12-24T18:00:00", **over}


def entry(**over):
    return {"to": "2026-09-30", "profit": 100.0, "shares": [10.0], "sound": True, "revenue": 1000.0, "equity": 600.0,
            "growth": {"pct": 12.0, "to": "2026-03-31"}, **over}


def pick(metric, r=None, e=None, promoters=None, today=TODAY):
    got = filed.choose(r or row(), e, promoters, today)
    return got[filed.COLUMNS[metric]], got["sources"].get(metric, [None])[0]


def test_filed_figures_are_used_when_the_two_are_close():
    e = entry(sound=False)
    assert pick("margin", row(net_margin=10.4), e) == (10.0, "filings")
    assert pick("roe", row(roe=15.0), e) == (16.67, "filings")


def test_far_apart_the_profit_needs_backing():
    r = row(net_margin=40.0, roe=60.0)
    assert pick("margin", r, entry()) == (10.0, "filings") and pick("roe", r, entry()) == (16.67, "filings")
    assert pick("margin", r, entry(sound=False)) == (None, "unclear") and pick("roe", r, entry(sound=False)) == (None, "unclear")


def test_a_profit_both_sources_agree_on_backs_the_roe():
    assert pick("roe", row(net_margin=10.0, roe=-1.0), entry(sound=False)) == (16.67, "filings")  # GREAVESCOT
    assert pick("roe", row(net_margin=10.0, roe=-1.0), entry(sound=False, demerged=True)) == (None, "unclear")  # VEDL


def test_the_parents_own_accounts_dont_stand_for_the_group():
    e = entry(own=True)
    r = row(net_margin=-1.0, roe=-4.3, revenue_cagr_3yr=30.0)
    assert [pick(m, r, e) for m in ("margin", "roe", "cagr")] == [(-1.0, "yahoo"), (-4.3, "yahoo"), (30.0, "yahoo")]  # TEGA
    assert pick("margin", row(net_margin=9.0), e) == (10.0, "filings")  # no subsidiary to speak of


def test_the_same_profit_stands_behind_the_pe_the_margin_and_the_roe():
    e = entry(continuing=70.0, sound=False)
    r = row(pe_from="continuing", net_margin=10.0, roe=11.7)
    assert pick("margin", r, e) == (7.0, "continuing") and pick("roe", r, e) == (11.67, "continuing")  # HINDUNILVR


def test_yahoos_zero_margin_is_a_blank():
    assert pick("margin", row(net_margin=0.0), entry(profit=-900.0)) == (-90.0, "filings")  # SAMMAANCAP
    assert pick("margin", row(net_margin=0.0), None) == (None, None)


def test_old_or_missing_filings_leave_yahoos_where_it_measures_the_same():
    for e in (None, entry(to="2026-03-31")):
        assert pick("margin", None, e) == (10.0, "yahoo") and pick("roe", None, e) == (15.0, "yahoo")
        assert pick("margin", row(sector="bank"), e) == (None, None)  # not measured on net interest
        assert pick("roe", row(sector="bank"), e) == (15.0, "yahoo")
    assert pick("roe", None, entry(equity=0.0)) == (None, "no_equity")
    assert pick("margin", None, {k: v for k, v in entry().items() if k != "revenue"}) == (10.0, "yahoo")  # a file from before


def test_growth_from_a_faulty_filing_needs_yahoo_to_agree():
    assert pick("cagr", None, entry()) == (12.0, "filings")
    bad = entry(growth={"pct": -5.1, "to": "2026-03-31", "fault": True})
    assert pick("cagr", row(revenue_cagr_3yr=5.5), bad) == (5.5, "yahoo")  # SHREECEM
    assert pick("cagr", row(revenue_cagr_3yr=-4.0), bad) == (-5.1, "filings")
    assert pick("cagr", None, entry(), today=date(2027, 7, 1)) == (8.0, "yahoo")  # the next year is overdue


def test_promoters_come_from_the_pattern_or_not_at_all():
    p = {"ACME": [75.0, "2026-09-30"]}
    assert pick("promoter", None, None, p) == (75.0, "filings")
    assert pick("promoter", None, None, {"ACME": [0.0, "2026-09-30"]}) == (None, "no_group")
    assert pick("promoter", None, None, {"ACME": [75.0, "2026-03-31"]}) == (None, None)
    assert pick("promoter", None, None, {"OTHER": [1.0, "2026-09-30"]}) == (None, None)
    assert "promoter_holding" not in filed.choose(row(), None, None, TODAY)  # no file at all: everyone keeps Yahoo's


def debt(yahoo, sheet=None, sector="it", **over):
    value, (source, _) = filed.debt(sector, yahoo, {"to": "2026-09-30", "debt": 40.0, "lease": 20.0, "equity": 100.0, "owners": 90.0, **(sheet or {}), **over}, TODAY)
    return value, source


def test_debt_to_equity_comes_from_the_filed_sheet():
    assert debt(0.62) == (0.6, "filings") == debt(None) == debt(65.0)  # ANTGRAPHIC: far from Yahoo's, and nothing speaks against it
    assert debt(0.0, debt=0.0, lease=0.0) == (0.0, "filings")
    assert filed.debt("it", 0.4, None, TODAY) == (0.4, ["yahoo", None])
    assert debt(0.4, to="2026-03-31")[1] == "yahoo"  # too old


def test_a_doubtful_sheet_needs_yahoo_to_agree():
    for flaw in ({"doubts": ["leases"]}, {"own": True}):
        assert debt(0.65, flaw) == (0.6, "filings") and debt(2.0, flaw) == (2.0, "yahoo") and debt(None, flaw) == (None, "unclear")


def test_no_debt_to_equity_without_equity_or_for_banks():
    assert debt(19197.6, equity=-75.5) == (None, "no_equity") and debt(9.0, used_up=True) == (None, "no_equity")
    assert debt(5.0, sector="bank") == (None, "not_used") and filed.debt("finance", 1.0, {"to": "2026-09-30", "kind": "insurance"}, TODAY) == (None, ["not_used", None])


# ── the export ──────────────────────────────────────────────────────────────

def quarters(sales):
    ends = pd.date_range("2022-06-30", periods=len(sales), freq="QE")
    return pd.DataFrame({"period_end": ends, "revenue": [float(s) for s in sales]})


def test_growth_covers_three_fiscal_years():
    q = quarters([25] * 4 + [27] * 4 + [30] * 4 + [33.275] * 4 + [90, 90])  # two later quarters don't count
    assert filed.growth(q) == {"pct": 10.0, "to": "2026-03-31"}
    assert filed.growth(q.iloc[1:]) is None  # the first year is incomplete


def test_growth_sees_the_faults():
    ok = [25] * 4 + [27] * 4 + [30] * 4 + [33] * 4
    assert filed.growth(quarters([110, *ok[1:]]))["fault"]  # one quarter holding four quarters' sales
    assert filed.growth(quarters([100] * 8 + [30] * 8))["fault"]  # ASTERDM: a business left
    assert filed.growth(quarters(ok), excise_moved=True)["fault"]
    acts = pd.DataFrame({"kind": ["restructuring"], "ex_date": ["2024-08-01"]})
    assert filed.growth(quarters(ok), acts)["fault"] and "fault" not in filed.growth(quarters(ok))


def results(consolidated=True, **over):
    base = pd.DataFrame({"symbol": "ACME", "period_end": [date(2025, 9, 30), date(2025, 12, 31), date(2026, 3, 31), date(2026, 6, 30), date(2026, 9, 30)],
                         "consolidated": consolidated, "revenue": 250.0, "net_revenue": 250.0, "net_profit": 25.0, "eps": 2.5, "face_value": 10.0,
                         "paid_up_capital": 100.0, "profit_before_tax": 33.0, "tax": 8.0, "equity": [500.0, None, 560.0, None, 700.0], "borrowings": 10.0,
                         "suspect": False})
    return base.assign(**over)


def test_the_engine_writes_what_the_figures_need():
    e = financials.build_earnings(results())["ACME"]
    assert (e["revenue"], e["equity"], e["profit"]) == (1000.0, 600.0, 100.0) and "own" not in e and "growth" not in e
    assert financials.build_earnings(results(equity=-5.0))["ACME"]["equity"] == 0.0
    group = results(suspect=[False, False, False, True, False])
    assert financials.build_earnings(pd.concat([group, results(False)]))["ACME"]["own"] is True


def test_promoters_file_takes_the_latest_pattern(tmp_path):
    sh = pd.DataFrame({"symbol": ["A", "A", "B"], "quarter_end": ["2026-06-30", "2026-09-30", "2026-09-30"], "promoter_pct": [50.0, 51.234, 0.0]})
    doc = filed.write_promoters(sh, TODAY, tmp_path / "promoters.json")
    assert doc["companies"] == {"A": [51.23, "2026-09-30"], "B": [0.0, "2026-09-30"]}


# ── the API ─────────────────────────────────────────────────────────────────

@pytest.fixture
def client():
    recent = date.today().isoformat()
    doc = {"companies": {"ACME": entry(to=recent, growth={"pct": 12.0, "to": recent})}}
    fin = {"source": "NSE", "unit": "₹ crore", "companies": {"ACME": {
        "basis": "consolidated", "kind": "company", "revenue_means": "revenue from operations", "quarters": [], "years": [], "margin_history": None,
        "metrics": {"as_of": recent, "net_margin": 1.0, "revenue_cagr_3yr": 2.0, "roe": 3.0, "debt_equity": 4.0}}}}
    market = MarketData(rows=[{k: v for k, v in row(symbol=s).items() if k != "pe_from"} for s in ("ACME", "BARE")], filed=doc, promoters={"companies": {"ACME": [75.0, recent]}})
    return TestClient(create_app(market=market, financials=lambda: fin, holders=lambda: None, valuation=lambda: None))


def test_every_page_gets_the_same_figure_and_where_it_came_from(client):
    d = client.get("/stocks/ACME").json()
    parts = {p["metric"]: p for p in d["score"]["breakdown"]}
    assert (d["stock"]["margin"], d["stock"]["roe"], d["stock"]["cagr"], d["stock"]["promoter"]) == (10.0, 16.67, 12.0, 75.0)
    assert {k: parts[k]["value"] for k in ("margin", "roe", "cagr", "promoter", "de")} == {"margin": 10.0, "roe": 16.67, "cagr": 12.0, "promoter": 75.0, "de": 0.3}
    assert all("own" in parts[k]["source_note"] or "filed" in parts[k]["source_note"] for k in ("margin", "roe", "cagr", "promoter"))
    assert "leases" in parts["de"]["source_note"] and "Yahoo" in parts["de"]["source_note"]
    m = client.get("/stocks/ACME/financials").json()["metrics"]
    assert (m["net_margin"], m["revenue_cagr_3yr"], m["roe"], m["debt_equity"]) == (10.0, 12.0, 16.67, 0.3)


def test_a_missing_figure_says_why(client):
    d = client.get("/stocks/BARE").json()
    assert d["stock"]["promoter"] is None and "shareholding filing" in d["score"]["missing_notes"]["Promoter holding"]


# ── profit that didn't come from selling ─────────────────────────────────────

def _settled(**over):
    from stocksense import one_offs
    r = {**row(net_margin=None), "one_offs": None, "sources": {"margin": ["filings", "2026-09-30"], "roe": ["filings", "2026-09-30"]}, **over}
    return filed.without_odd_margin({**r, "one_offs": one_offs.lasting(r["one_offs"], r, None, TODAY)})


def test_a_profit_larger_than_all_the_sales_gives_no_margin():
    r = _settled(net_margin=949.0)  # Bajaj Holdings: its share in Bajaj Auto's profit
    assert (r["net_margin"], r["sources"]["margin"]) == (None, ["not_from_sales", "2026-09-30"]) and r["roe"] == 15.0
    from types import SimpleNamespace
    said = filed.note("margin", SimpleNamespace(sources=r["sources"], one_offs=r["one_offs"], one_off=None, how=None, sector="nbfc"))
    assert "September 2026" in said and "something other than selling" in said
    assert _settled(net_margin=99.9)["net_margin"] == 99.9
    assert _settled(net_margin=-7675.0)["net_margin"] == -7675.0, "a loss stays: it is weak by any measure"


def test_yahoos_margin_over_100_leaves_the_other_figures_unclear_as_before():
    r = _settled(net_margin=15_474_338.0, pe_from="yahoo", sources={"margin": ["yahoo", None], "roe": ["yahoo", None]})
    assert r["net_margin"] is None and r["sources"]["margin"] == ["not_from_sales", None]
    assert r["one_offs"] == {"unfiled": True, "of": {"roe": None, "pe": None}}
    from stocksense import one_offs  # and again for prices 30 days late, from the row without the margin
    assert set(one_offs.lasting(None, r, None, TODAY)["of"]) == {"roe", "pe"}


# ── Yahoo's figures that nothing confirms ────────────────────────────────────

def test_sales_eight_times_as_large_need_a_filing():
    assert pick("cagr", row(revenue_cagr_3yr=92885.7)) == (None, "unconfirmed")
    assert pick("cagr", row(revenue_cagr_3yr=99.0)) == (99.0, "yahoo")
    grown = entry(growth={"pct": 374.0, "to": "2026-03-31"})
    assert pick("cagr", row(revenue_cagr_3yr=373.0), grown) == (374.0, "filings")


def test_price_to_book_and_yield_are_checked_against_filings():
    sheet = {"to": "2026-09-30", "owners": 400.0}
    paid = {"generated": "2026-12-24", "companies": {"ACME": {"ttm_per_share": 8.0}, "NONE": {"ttm_per_share": 0.0}}}
    of = lambda r, s=sheet, d=paid, n=10.0: filed.of_price(r, {"shares": [n]}, s, d, TODAY)  # noqa: E731
    assert of(row(pb_ratio=0.5, dividend_yield=10.7)) == {"pb_ratio": 5.0, "dividend_yield": 4.0}
    assert "pb_ratio" not in of(row(pb_ratio=4.0)), "near: Yahoo's stands"
    assert "pb_ratio" not in of(row(pb_ratio=0.5), {**sheet, "doubts": ["x"]}) and "pb_ratio" not in of(row(pb_ratio=0.5), None)
    assert of(row(pb_ratio=0.5), n=1.0)["pb_ratio"] == 5.0, "a ten for one split since"
    assert "pb_ratio" not in of(row(pb_ratio=0.5), n=6.4), "new shares were sold since"
    assert of(row(symbol="NONE", pb_ratio=5.0, dividend_yield=3.0)) == {"dividend_yield": 0.0}
    assert of(row(symbol="OTHER", pb_ratio=5.0)) == {} == of(row(pb_ratio=5.0), d={**paid, "generated": "2026-10-01"})


def test_what_a_demerger_makes_incomparable():
    paid = {"capital_actions": [{"ex_date": "2026-04-30", "kind": "restructuring", "subject": "Demerger"}, {"ex_date": "2026-06-30", "kind": "rights", "subject": "Rights 1:4"}]}
    today = date(2027, 1, 2)
    day = filed.split_up(paid, today)
    assert day == "2026-04-30" and filed.split_up(None, today) is None
    assert filed.split_up({"capital_actions": [{"ex_date": "2026-08-21", "kind": "restructuring", "subject": "Scheme Of Arrangement - Bonus Ncrps 4:1"}]}, today) is None
    row = {"week52_high": 795.0, "week52_low": 216.0, "dividend_yield": 7.0, "revenue_cagr_3yr": -18.6, "sources": {"cagr": ["yahoo", None], "roe": ["filings", "2026-09-30"]}}
    out = filed.of_one_business(row, None, day, today)
    assert (out["week52_high"], out["week52_low"], out["dividend_yield"], out["revenue_cagr_3yr"]) == (None,) * 4
    assert out["sources"]["cagr"] == ["split_up", day] and out["sources"]["roe"] == row["sources"]["roe"] and out["split_up"] == day
    # Sales that grew across it did so without the part that left, and a year later the range is its own again
    grew = filed.of_one_business({**row, "revenue_cagr_3yr": 9.0}, None, "2024-07-10", today)
    assert grew["revenue_cagr_3yr"] == 9.0 and grew["week52_high"] == 795.0 and grew["dividend_yield"] == 7.0
    assert filed.of_one_business(row, None, None, today) is row
