"""One-off gains: found in the filings, taken out of the words and the score, never out of the figure, and never to a company's advantage."""

from datetime import date
from types import SimpleNamespace

import pandas as pd
import pytest

from stocksense import analytics, benchmarks, blend, earnings, filed, one_offs
from stocksense.market import stock_from_row

TODAY = date(2026, 12, 26)
ENDS = [d.date() for d in pd.date_range("2022-12-31", "2026-09-30", freq="QE")]  # sixteen quarters


def quarters(profit=10.0, items=None, left=None, income=None, tax=None, others=0.0, kind="company") -> pd.DataFrame:
    """`profit` a quarter before one-offs, taxed at a quarter; `items` and the rest by place, -1 being the last quarter."""
    n = len(ENDS)
    fill = lambda given, usual: [(given or {}).get(i - n, usual) for i in range(n)]  # noqa: E731
    items, left, income, tax = fill(items, 0.0), fill(left, 0.0), fill(income, 1.0), fill(tax, profit / 3)
    return pd.DataFrame([{"symbol": "ACME", "period_end": end, "kind": kind, "consolidated": True, "source": "nse_integrated", "other_income": o,
                          "profit_before_tax": profit * 4 / 3 + i, "exceptional_items": i, "tax": t, "net_profit": profit * 4 / 3 + i - t + d,
                          "left": d, "others": others} for end, i, d, o, t in zip(ENDS, items, left, income, tax)])


def stock(found=None, of=None, **values):
    base = {"symbol": "ACME", "name": "Acme", "sector": "industrials", "pe_ratio": 10.0, "roe": 20.0, "net_margin": 14.0, "debt_equity": 0.5,
            "promoter_holding": 55.0, "revenue_cagr_3yr": 12.0, "pe_from": "filings", "pe_to": "2026-09-30", "market_cap": 1000.0, "price": 100.0,
            "sources": {m: ["filings", "2026-09-30"] for m in ("roe", "margin")}}
    row = {**base, **values}
    row["one_offs"] = {**found, "of": of} if of else one_offs.lasting(found, row, None, TODAY, {"before": 1e6})  # it always earned this much; test_partial.py has the others
    return stock_from_row(row)


def land(gain=60.0, profit=100.0, keep=0.0, **more):
    return {"to": "2026-09-30", "profit": profit, "gain": gain, "keep": keep, "by": [["2026-06-30", "exceptional", gain]], **more}


# ── what is found ───────────────────────────────────────────────────────────

def test_ordinary_profits_are_left_alone():
    assert one_offs.entry(quarters()) is None
    assert one_offs.entry(quarters(items={-2: 3.0})) is None  # under a tenth of the rest


def test_a_gain_in_the_exceptional_line_and_the_most_tax_it_can_have_borne():
    got = one_offs.entry(quarters(items={-2: 100.0}, tax={-2: 25.0}))
    assert (got["gain"], got["by"]) == (100.0, [["2026-06-30", "exceptional", 100.0]])
    assert got["keep"] == pytest.approx(35.0)  # 35% of it, and all the tax filed in the year is exactly as much
    assert one_offs.entry(quarters(items={-2: 100.0}, tax={k: 0.0 for k in (-1, -2, -3, -4)}))["keep"] == 0.0  # it paid none


def test_other_owners_share_widens_what_may_be_left():
    assert one_offs.entry(quarters(items={-2: 100.0}, others=5.0))["keep"] == pytest.approx(20.0 / 1.5 + 20.0, abs=0.001)


def test_a_business_sold_is_a_gain_and_was_taxed_before_it_was_filed():
    got = one_offs.entry(quarters(left={-3: 40.0}))
    assert (got["gain"], got["keep"], got["by"]) == (40.0, 0.0, [["2026-03-31", "left", 40.0]])


def test_costs_of_the_same_kind_are_set_against_it():
    assert one_offs.entry(quarters(items={-2: 100.0, -1: -70.0}))["gain"] == 30.0
    assert one_offs.entry(quarters(items={-2: 100.0, -1: -98.0})) is None


def test_a_cost_or_a_loss_is_never_an_entry():
    assert one_offs.entry(quarters(items={-2: -20.0})) is None
    assert one_offs.entry(quarters(profit=-30.0, items={-2: 50.0})) is None


def test_a_gain_every_year_is_not_a_one_off():
    every = {-2: 20.0, -6: 20.0, -10: 25.0, -14: 22.0}
    assert one_offs.entry(quarters(items=every)) is None
    more = one_offs.entry(quarters(items={**every, -2: 50.0}))
    assert (more["gain"], more["usual"]) == (30.0, 20.0)
    assert one_offs.entry(quarters(items={-2: 20.0, -6: 20.0, -10: 25.0}))["gain"] == 20.0  # not in the third year before


def test_other_income_that_stands_out():
    got = one_offs.entry(quarters(income={-3: 30.0, -9: 4.0}))
    assert got["above"] == [["2026-03-31", "other_income", 30.0, 4.0]] and "gain" not in got
    assert one_offs.entry(quarters(income={-3: 30.0, -9: 16.0})) is None  # it had half as much before
    assert one_offs.entry(quarters(income={-2: 30.0, -1: 31.0})) is None  # the last two may be a new level
    assert one_offs.entry(quarters(income={-3: 30.0}).tail(8)) is None    # two years don't tell what is usual
    assert one_offs.entry(quarters(income={-3: 30.0}, kind="bank")) is None


def test_tax_given_back_unless_the_lines_after_tax_take_it_away():
    q = quarters(tax={-2: -40.0})
    assert one_offs.entry(q)["above"] == [["2026-06-30", "tax", 40.0, 0.0]]
    q.loc[q.index[-2], "net_profit"] -= 40.0  # NTPC: it goes on to its customers
    assert "tax" not in [a[1] for a in (one_offs.entry(q) or {}).get("above", [])]


# ── what a stock carries ────────────────────────────────────────────────────

def test_the_part_that_is_left_of_each_figure():
    s = stock(land(keep=20.0))
    assert s.one_offs["of"] == {m: [0.4, 0.4, 0.6] for m in ("margin", "roe", "pe")}
    assert stock(None).one_offs is None


def test_figures_from_another_date_or_source_are_not_changed():
    assert stock(land(), pe_to="2025-06-30", sources={}).one_offs is None
    late = stock(land(), pe_to="2026-06-30")  # prices are 30 days late: four other quarters that hold it too
    assert late.one_offs["of"]["pe"] is None and one_offs.judged(late, "pe").word is None
    assert "in the quarter to June 2026" in one_offs.note(late, "pe")


def test_yahoos_figure_may_hold_it():
    s = stock(land(), pe_from="yahoo", pe_to=None, sources={})
    assert s.one_offs["of"] == {"pe": [0.4, 1.0, 1.0]}
    assert one_offs.judged(s, "pe").word is None and one_offs.note(s, "pe").startswith("Yahoo Finance’s figure may hold ₹60 crore")
    old = {**land(), "by": [["2025-03-31", "exceptional", 60.0]]}
    assert stock(old, pe_from="yahoo", pe_to=None, sources={}).one_offs is None


def test_more_profit_than_sales_and_no_filing():
    s = stock(None, net_margin=100.07, pe_from="yahoo", pe_to=None, sources={"margin": ["yahoo", None], "roe": ["yahoo", None]})
    assert [one_offs.judged(s, m).word for m in one_offs.OF_PROFIT] == [None] * 3
    assert "at least as large as all of its sales" in one_offs.note(s, "margin")
    assert stock(None, net_margin=99.0, sources={"margin": ["yahoo", None]}).one_offs is None
    assert stock(None, net_margin=140.0).one_offs is None  # its filings say where it comes from


def test_the_pe_that_leaves_it_out_says_what_it_would_be():
    row = {"pe_from": "continuing", "pe_to": "2026-09-30", "pe_ratio": 25.0}
    got = one_offs.lasting(land(), row, {"to": "2026-09-30", "continuing": 40.0}, TODAY)
    s = SimpleNamespace(one_offs=got, one_off=None, pe=25.0, sector="fmcg", sources=None, **row)
    assert got["of"] == {} and one_offs.judged(s, "pe") is None
    assert earnings.note(s).endswith("leaving out ₹60 crore of gains the company files as exceptional, in the quarter to June 2026. With it the P/E would be 10.0.")


# ── the word ────────────────────────────────────────────────────────────────

def test_the_same_word_at_both_ends_stands_and_the_score_takes_the_lower():
    j = one_offs.judged(stock(land(gain=93.0, keep=5.0)), "margin")
    assert (j.before, j.word, j.value, j.ends) == ("strong", "weak", 0.98, (0.98, 1.68))


def test_two_words_are_none():
    j = one_offs.judged(stock(land(gain=80.0, keep=70.0)), "roe")
    assert (j.word, j.value) == (None, None)


def test_a_loss_without_the_gain_has_no_pe():
    s = stock(land(gain=120.0))
    assert one_offs.judged(s, "pe").word == "weak" and one_offs.careful(s, "pe") is None
    assert "there would be no P/E, because the rest is a loss" in one_offs.note(s, "pe")


def test_a_pe_too_low_to_trust_is_not_strong_without_the_gain():
    assert one_offs.judged(stock(land(), pe_ratio=3.0), "pe").word is None


def test_a_guess_never_gives_a_word_or_a_figure_to_the_score():
    above = {"to": "2026-09-30", "profit": 100.0, "above": [["2026-06-30", "other_income", 95.0, 5.0]]}
    s = stock(above)
    assert s.one_offs["of"]["margin"] == [0.1, 1.0, 1.0] and one_offs.judged(s, "margin").word is None
    assert "doesn’t say whether that will come again" in one_offs.note(s, "margin")
    assert one_offs.note(stock(above, net_margin=300.0), "margin") is None  # strong either way: nothing to say


# ── the sentence ────────────────────────────────────────────────────────────

def test_one_sentence_with_the_amount_and_the_quarter():
    assert one_offs.note(stock(land(gain=93.0, keep=5.0)), "margin") == (
        "Without ₹93 crore of gains the company files as exceptional, in the quarter to June 2026, the net margin would be between 1.0% and 1.7%. "
        "The word and the score go by the lower, not by the figure shown.")
    several = land(gain=60.0, by=[["2026-03-31", "exceptional", 50.0], ["2026-06-30", "left", 20.0], ["2026-09-30", "exceptional", -10.0]], usual=5.0)
    assert ("₹60 crore of gains, exceptional or from a business it sold or separated, beyond the ₹5.0 crore or more it had in each of the three "
            "years before, most of it in the quarter to March 2026") in one_offs.note(stock(several), "margin")


def test_the_source_note_does_not_repeat_it():
    s = stock(land(), one_off=[60.0, 70.0])
    assert "exceptional" not in earnings.note(s) and "exceptional" not in filed.note("margin", s)


def test_for_lists():
    got = one_offs.summary(stock(land(keep=20.0)))
    assert got["filed"] and got["text"].startswith("Its profit over four quarters holds ₹60 crore of gains") and got["figures"]["pe"] == {"without": [25.0, 16.67], "word": "fair"}
    assert one_offs.summary(stock(None)) is None


# ── the score ───────────────────────────────────────────────────────────────

@pytest.fixture
def benches():
    return benchmarks.build([stock(pe_ratio=5.0 * i, roe=2.0 * i, net_margin=1.5 * i, debt_equity=0.1 * i, revenue_cagr_3yr=2.0 * i) for i in range(1, 21)])


def test_the_score_goes_by_what_is_left(benches):
    was, now = (blend.blended_score(stock(f), benches) for f in (None, land(gain=90.0)))
    assert now.composite < was.composite and now.coverage == 6
    assert blend.blended_score(stock(None, net_margin=1.4, roe=2.0, pe_ratio=100.0), benches).composite == now.composite


def test_a_figure_without_a_word_is_out_and_too_few_make_no_score(benches):
    s = stock(land(gain=80.0, keep=80.0), debt_equity=0.1)
    parts = blend.metric_parts(s, benches)
    open_ = {m for m in one_offs.OF_PROFIT if one_offs.judged(s, m).word is None}
    assert open_ and {m for m, p in parts.items() if not p["counted"]} == open_
    assert blend.blended_score(s, benches).composite is None or len(open_) < 3


@pytest.mark.parametrize("gain,keep", [(20.0, 0.0), (60.0, 20.0), (80.0, 80.0), (99.0, 1.0), (140.0, 60.0)])
@pytest.mark.parametrize("pe", [3.0, 12.0, 60.0])
@pytest.mark.parametrize("roe,margin", [(6.0, 2.0), (12.0, 5.0), (30.0, 20.0)])
def test_a_one_off_never_raises_a_score(benches, gain, keep, pe, roe, margin):
    values = {"pe_ratio": pe, "roe": roe, "net_margin": margin}
    was, now = (blend.blended_score(stock(f, **values), benches).composite for f in (None, land(gain=gain, keep=keep)))
    assert now is None or now <= was


def test_the_breakdown_shows_the_filed_figure_and_adds_up_to_the_score(benches):
    s = stock(land(gain=60.0, keep=20.0))
    parts = {p["metric"]: p for p in analytics.score_breakdown(s, benches)}
    assert parts["margin"]["value"] == 14.0 and parts["margin"]["without_one_off"] == [5.6, 8.4]
    score = blend.blended_score(s, benches).composite
    assert score is None or sum(p["points"] for p in parts.values()) == pytest.approx(score, abs=0.8)
    for p in parts.values():
        assert p["counted"] or (p["weight"], p["points"], p["verdict"]) == (0.0, 0.0, "unclear")


# ── lists ───────────────────────────────────────────────────────────────────

def test_filters_and_order_go_by_what_is_left():
    plain, sold = stock(None, symbol="PLAIN"), stock(land(), symbol="SOLD", roe=30.0, pe_ratio=9.0)
    ask = lambda **f: [s.symbol for s in analytics.screen([plain, sold], analytics.ScreenFilters(**f))]  # noqa: E731
    assert ask(min_roe=15.0) == ["PLAIN"] and ask(max_pe=15.0) == ["PLAIN"]
    assert ask(sort="roe", descending=True) == ["PLAIN", "SOLD"] and ask(sort="pe", descending=False) == ["PLAIN", "SOLD"]
    assert sorted(ask(min_roe=10.0)) == ["PLAIN", "SOLD"]


def test_a_company_without_one_offs_scores_as_before_beside_one_with(benches):
    rows = [{"symbol": f"P{i}", "sector": "industrials", "pe_ratio": 5.0 * i, "roe": 2.0 * i, "net_margin": 1.5 * i, "debt_equity": 0.1 * i,
             "promoter_holding": 50.0, "revenue_cagr_3yr": 5.0, "pe_from": "filings", "pe_to": "2026-09-30",
             "sources": {m: ["filings", "2026-09-30"] for m in ("roe", "margin")}} for i in range(1, 15)]
    was = blend.rescore_rows(rows)
    rows[3]["one_offs"] = one_offs.lasting(land(), rows[3], None, TODAY)
    now = blend.rescore_rows(rows)
    assert [a.composite for i, a in enumerate(was) if i != 3] == [b.composite for i, b in enumerate(now) if i != 3]
    assert now[3].composite is None or now[3].composite < was[3].composite
