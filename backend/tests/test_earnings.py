"""The P/E worked out from filings: when it's used, when Yahoo's stands, and when there is none (earnings.py)."""

from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import earnings, financials
from stocksense import benchmarks as bm
from stocksense import blend
from stocksense.api.app import create_app
from stocksense.market import MarketData, stock_from_row

TODAY = date(2026, 12, 23)
QUARTERS = ["2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"]


def filed(profit=100.0, to="2026-09-30", shares=(10.0,), sound=True):
    return {"to": to, "profit": profit, "shares": list(shares), "sound": sound}


def row(symbol="ACME", pe=20.0, cap=2000.0, price=200.0, **over):
    return {"symbol": symbol, "sector": "it", "pe_ratio": pe, "market_cap": cap, "price": price, "roe": 15.0, "debt_equity": 0.3,
            "net_margin": 12.0, "promoter_holding": 50.0, "revenue_cagr_3yr": 10.0, "last_updated": "2026-12-22T18:00:00", **over}


def choose(r, f):
    got = earnings.choose(r, f, TODAY)
    return got["pe_ratio"], got["pe_from"]


# ── which P/E ───────────────────────────────────────────────────────────────

def test_filings_are_used_when_the_two_are_close():
    assert earnings.choose(row(pe=21.0), filed(sound=False), TODAY) == {"pe_ratio": 20.0, "pe_from": "filings", "pe_to": "2026-09-30"}


def test_far_apart_the_filing_needs_backing():
    assert choose(row(pe=70.0), filed()) == (20.0, "filings")  # VBL: profit and shares both check out
    assert choose(row(pe=70.0), filed(sound=False)) == (None, "unclear")
    assert choose(row(pe=70.0), filed(shares=[5.0])) == (None, "unclear")  # LICI: a market value from before the bonus
    assert choose(row(pe=70.0), filed(shares=[])) == (None, "unclear")
    assert choose(row(pe=70.0), filed(shares=[5.0, 10.0])) == (20.0, "filings")  # CHOICEIN: a bonus since the quarter


def test_the_parents_own_profit_doesnt_price_the_group():
    own = {**filed(), "own": True}
    assert choose(row(pe=21.0), own) == (20.0, "filings")
    assert choose(row(pe=70.0), own) == (70.0, "yahoo")
    assert choose(row(pe=None), own) == (None, "unclear")  # TEGA: the group made a loss


def test_a_gain_from_outside_the_business_is_left_out_when_yahoo_leaves_it_out():
    gain = {**filed(), "continuing": 70.0}
    assert choose(row(pe=28.0), gain) == (28.57, "continuing")  # HINDUNILVR: the ice cream business separated
    assert choose(row(pe=20.5), gain) == (20.0, "filings")  # DLF: a share of its associates' profit


def test_yahoo_without_a_figure_is_a_disagreement_too():
    assert choose(row(pe=None), filed()) == (20.0, "filings")
    assert choose(row(pe=None), filed(sound=False)) == (None, "unclear")


def test_a_loss_the_rest_of_the_filings_contradict_is_not_believed():
    odd = one(filings((0.3, 0.4, 2.4, -89.7), eps=0.2, profit_before_tax=1.0, tax=0.2))  # MAHAPEXLTD
    assert odd["sound"] is False and choose(row(pe=3.0), odd) == (None, "unclear")
    assert one(filings((5.0, 5.0, 5.0, -90.0)))["sound"] is True


def test_a_loss_has_no_pe_whatever_yahoo_says():
    assert choose(row(pe=54.8), filed(profit=-100.0)) == (None, "loss")
    assert choose(row(pe=None), filed(profit=0.0, sound=False)) == (None, "loss")


def test_yahoo_stands_without_recent_filings():
    for missing in (None, filed(to="2026-03-31")):
        assert choose(row(pe=54.8), missing) == (54.8, "yahoo")
    assert choose(row(pe=54.8, cap=None), filed()) == (54.8, "yahoo")
    assert choose(row(pe=None), None) == (None, None)


# ── the score ───────────────────────────────────────────────────────────────

def market_rows():
    return [row(f"P{i}", pe=10.0 * i, cap=1000.0 * i, price=100.0 * i, roe=float(i)) for i in range(1, 13)]


def settled(target, f):
    rows = [*market_rows(), target]
    doc = {"companies": {**{f"P{i}": filed(100.0) for i in range(1, 13)}, "ACME": f}}
    return earnings.settle(rows, doc, TODAY)[-1]


def test_the_score_uses_the_pe_shown():
    out = settled(row(pe=70.0), filed())
    same = settled(row(pe=20.0), filed())
    assert out["pe_ratio"] == 20.0 and out["composite_score"] == same["composite_score"]


def test_a_loss_never_scores_better_than_the_pe_it_replaces():
    loss = settled(row(pe=500.0), filed(profit=-50.0))
    was = blend.rescore_rows([*market_rows(), row(pe=500.0)])[-1]
    assert loss["composite_score"] <= was.composite
    assert loss["score_coverage"] == 6  # known, and scored 0: not a gap the other measures fill
    gap = blend.rescore_rows([*market_rows(), row(pe=None)])[-1]
    assert loss["composite_score"] < gap.composite


def test_new_age_losses_stay_out_of_the_score():
    s = stock_from_row({**row(pe=None, sector="newage"), "pe_from": "loss"})
    assert "pe" not in blend.metric_parts(s, bm.build([s]))


def test_nothing_else_in_the_row_changes_and_the_input_is_left_alone():
    before = row(pe=70.0)
    out = settled(before, filed())
    assert before["pe_ratio"] == 70.0 and "pe_from" not in before
    kept = set(before) - {"pe_ratio"}
    assert {k: out[k] for k in kept} == {k: before[k] for k in kept}


def test_a_market_value_that_missed_a_bonus_is_put_right():
    lic = {**filed(profit=62_096.0, shares=(1265.0,), sound=False), "changes": [2.0]}
    shown = row("LICI", pe=8.0, cap=259_641.0, price=410.5)
    got = earnings.settle([shown], {"companies": {"LICI": lic}}, TODAY, rescore=False)[0]
    assert got["market_cap"] == round(410.5 * 1265) and got["pe_from"] == "filings" and got["pe_ratio"] == pytest.approx(8.36, abs=0.01)
    assert shown["market_cap"] == 259_641.0


def test_a_market_value_is_left_alone_without_a_change_of_exactly_that_size():
    r = row(cap=2000.0, price=200.0)  # 10 crore shares
    assert earnings.true_value(r, {**filed(shares=(10.0,)), "changes": [2.0]}) is None          # already right
    assert earnings.true_value(r, {**filed(shares=(10.0, 20.0)), "changes": [2.0]}) is None     # one of the two counts makes it
    assert earnings.true_value(r, {**filed(shares=(30.0,)), "changes": [2.0]}) is None          # some other gap: a slip in the filing?
    assert earnings.true_value(r, filed(shares=(20.0,))) is None                                # no split or bonus
    assert earnings.true_value(r, {**filed(shares=(100.0,)), "changes": [2.0, 10.0]}) == 20000  # it missed the last two


def test_a_part_of_the_market_keeps_its_scores_and_settled_rows_stay_settled():
    rows = [row(pe=70.0, composite_score=61)]
    once = earnings.settle(rows, {"companies": {"ACME": filed()}}, TODAY, rescore=False)
    assert (once[0]["pe_ratio"], once[0]["composite_score"]) == (20.0, 61)
    assert earnings.settle(once, {"companies": {"ACME": filed(profit=1.0)}}, TODAY, rescore=False) == once
    assert earnings.settle(rows, None) is rows


# ── the export ──────────────────────────────────────────────────────────────

def filings(profits=(20.0, 25.0, 25.0, 30.0), **over):
    df = pd.DataFrame([{"symbol": "ACME", "period_end": d, "consolidated": True, "revenue": 200.0, "net_profit": p, "eps": p / 10,
                        "paid_up_capital": 20.0, "face_value": 2.0, "profit_before_tax": p * 1.25, "tax": p * 0.25}
                       for d, p in zip(QUARTERS, profits)])
    return df.assign(**over)


def one(df, actions=None):
    return financials.build_earnings(df, actions).get("ACME")


def test_export_adds_up_four_quarters_and_checks_them():
    assert {k: v for k, v in one(filings()).items() if k != "revenue"} == {"to": "2026-09-30", "profit": 100.0, "shares": [10.0], "sound": True}
    assert one(filings((0.02, 0.01, 0.01, 0.01)))["profit"] == pytest.approx(0.05)  # not rounded away


def test_a_profit_its_own_eps_or_tax_contradicts_is_not_sound():
    assert one(filings(eps=0.5))["sound"] is False
    assert one(filings(profit_before_tax=-10.0, tax=0.0))["sound"] is False  # PROZONER
    assert one(filings(eps=None))["sound"] is False


def test_export_notes_a_profit_that_isnt_all_from_the_business():
    assert one(filings(profit_before_tax=25.0, tax=5.0))["continuing"] == pytest.approx(80.0)
    assert "continuing" not in one(filings())


def test_three_quarters_a_gap_or_a_suspect_filing_give_nothing():
    df = filings()
    assert one(df.iloc[1:]) is None
    assert one(df.assign(period_end=["2025-09-30", *QUARTERS[1:]])) is None
    assert one(df.assign(suspect=[False, True, False, False])) is None


def test_shares_follow_a_split_or_bonus_after_the_quarter():
    acts = pd.DataFrame({"symbol": "ACME", "ex_date": ["2026-08-01", "2026-12-18"], "kind": ["split", "bonus"], "multiplier": [5.0, 2.0]})
    assert one(filings(), acts)["shares"] == [10.0, 20.0]


def test_a_demerger_within_the_four_quarters_leaves_the_profit_unbacked():
    def after(day):
        return one(filings(), pd.DataFrame({"symbol": ["ACME"], "ex_date": [day], "kind": ["restructuring"], "multiplier": [None]}))
    assert after("2026-04-30")["sound"] is False  # VEDL
    assert after("2025-06-30")["sound"] is True


# ── the API ─────────────────────────────────────────────────────────────────

@pytest.fixture
def client():
    recent = date.today().isoformat()
    doc = {"companies": {"ACME": filed(-50.0, to=recent), "P1": filed(50.0, to=recent), "P2": filed(1.0, to=recent, sound=False)}}
    market = MarketData(rows=[*market_rows(), row(pe=30.0)], filed=doc)
    return TestClient(create_app(market=market, financials=lambda: None, valuation=lambda: None))


def test_api_says_where_the_pe_came_from(client):
    p1 = client.get("/stocks/P1").json()
    assert (p1["stock"]["pe"], p1["stock"]["pe_from"]) == (20.0, "filings") and "own filings" in p1["pe_note"]
    p3 = client.get("/stocks/P3").json()
    assert (p3["stock"]["pe"], p3["stock"]["pe_from"], p3["stock"]["pe_to"]) == (30.0, "yahoo", None)
    p2 = client.get("/stocks/P2").json()
    assert p2["stock"]["pe"] is None and p2["stock"]["pe_from"] == "unclear" and "P/E ratio" in p2["score"]["missing"]


def test_api_shows_a_loss_as_a_part_that_scores_nothing(client):
    d = client.get("/stocks/ACME").json()
    part = next(p for p in d["score"]["breakdown"] if p["metric"] == "pe")
    assert part["value"] is None and part["points"] == 0 and part["verdict"] == "weak"
    assert d["score"]["coverage"] == 6 and d["score"]["missing"] == [] and d["score"]["stage"] == "loss-making"
    assert sum(p["points"] for p in d["score"]["breakdown"]) == pytest.approx(d["stock"]["score"], abs=1)


def test_screener_leaves_companies_without_a_pe_out_of_the_filter_and_last(client):
    rows = client.get("/stocks?sort=pe&page_size=100").json()["results"]
    assert {r["symbol"] for r in rows[-2:]} == {"ACME", "P2"}
    under = client.get("/stocks?max_pe=25&page_size=100").json()["results"]
    assert {r["symbol"] for r in under} == {"P1"}


def test_an_insurers_shares_use_the_face_value_given_with_its_bonus():
    q = pd.DataFrame({"face_value": [None, None], "paid_up_capital": [6325.0, 12650.0]})
    acts = pd.DataFrame({"kind": ["bonus"], "when": [date(2026, 5, 29)], "face_value": [10.0], "multiplier": [2.0]})
    assert list(earnings._shares(q, acts)) == [632.5, 1265.0]
    assert earnings._shares(q).isna().all()


# ── the number of shares ────────────────────────────────────────────────────

def quarters(capital=100.0, face=10.0, profit=15.0, eps=1.5):
    ends = [date(2025, 12, 31), date(2026, 3, 31), date(2026, 6, 30), date(2026, 9, 30)]
    return pd.DataFrame([{"symbol": "ACME", "period_end": e, "consolidated": False, "net_profit": profit, "eps": eps, "face_value": face,
                          "paid_up_capital": capital, "profit_before_tax": 20.0, "tax": 5.0} for e in ends])


def count(q, pattern=None):
    latest = {"ttm_net_profit": 60.0, "consolidated": False, "as_of": date(2026, 9, 30)}
    got = earnings.entry(q, latest, None, pattern and (date(2026, 9, 30), pattern))
    return got["shares"], got.get("counted", False)


def test_two_filings_with_the_same_number_of_shares():
    assert count(quarters()) == ([10.0], False)
    assert count(quarters(), 10.01) == ([10.0], True)
    assert count(quarters(), 13.8) == ([10.0], False)  # new shares since: neither is confirmed


def test_a_face_value_that_cant_be_one_is_passed_over():
    q = quarters()
    q.loc[3, "face_value"] = 0.72  # Gujarat Themis: its EPS typed there
    assert count(q)[0] == [10.0]


def test_the_number_of_shares_filed_as_the_capital():
    assert count(quarters(capital=11.8, face=2.0, profit=14.6, eps=1.24)) == ([11.8], False)  # Radhika Jeweltech
    assert count(quarters(capital=0.01, face=1.0), 10.0) == ([10.0], True)  # Birla Money: the pattern has it
    assert count(quarters(capital=50.0))[0] == [5.0]  # out, but nothing says what is right


def test_yahoos_market_value_gives_way_only_to_two_filings():
    mspl = {**filed(shares=[56.68]), "counted": True}
    assert earnings.true_value(row(cap=1037.0, price=29.17), mspl) == pytest.approx(1653, abs=1)
    assert earnings.true_value(row(cap=1037.0, price=29.17), filed(shares=[56.68])) is None
    assert earnings.true_value(row(cap=1600.0, price=29.17), mspl) is None  # near enough


def test_a_pattern_counts_only_if_it_is_the_latest():
    pledges = pd.DataFrame([("ACME", date(2026, 11, 26), date(2026, 9, 30), 50.0, 5e7), ("LATE", date(2026, 11, 26), date(2026, 9, 30), 50.0, 5e7),
                            ("FEW", date(2026, 11, 26), date(2026, 9, 30), 1.0, 1e6)],
                           columns=["symbol", "fetched", "shp_quarter_end", "promoter_pct", "promoter_shares"])
    holdings = pd.DataFrame([("ACME", date(2026, 9, 30)), ("LATE", date(2026, 9, 30)), ("LATE", date(2026, 12, 2)), ("FEW", date(2026, 9, 30))],
                            columns=["symbol", "quarter_end"])
    assert earnings.patterns(pledges, holdings) == {"ACME": (date(2026, 9, 30), 10.0)}
    assert earnings.patterns(None, holdings) == {}


def test_a_loss_note_says_what_the_score_really_does():
    from types import SimpleNamespace

    stock = SimpleNamespace(pe_from="loss", pe_to="2026-09-30", sector="newage", one_offs=None, one_off=None, how=None, pe=None)
    assert earnings.note(stock).endswith("The score leaves it out.")
    stock.sector = "auto"
    assert earnings.note(stock).endswith("The score gives it no points here.")
