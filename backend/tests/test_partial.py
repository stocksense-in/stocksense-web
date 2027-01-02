"""Figures from Yahoo that only the quarter we don't have could bear out, and a profit far above what a company ever earned."""

from datetime import date

import pandas as pd
import pytest

from stocksense import one_offs, partial

TODAY = date(2027, 1, 2)
ENDS = pd.date_range("2022-12-31", "2026-09-30", freq="QE")


def quarters(profit=10.0, sales=100.0, missing=(), **changed) -> pd.DataFrame:
    rows = [{"symbol": "ACME", "consolidated": True, "period_end": end, "revenue": sales, "net_profit": profit} for end in ENDS]
    for k, (s, p) in changed.get("at", {}).items():
        rows[k] |= {"revenue": s, "net_profit": p}
    return pd.DataFrame([r for i, r in enumerate(rows) if i - len(rows) not in missing])


def test_only_a_company_with_a_gap_in_its_last_year_has_an_entry():
    assert partial.entry(quarters()) is None
    assert partial.entry(quarters(missing=(-3,))) == {"to": "2026-09-30", "have": 3, "sales": 300.0, "rest": 100.0, "profit": 30.0, "best": 10.0}
    assert partial.entry(quarters(missing=(-2, -3, -4))) is None  # one quarter says nothing of a year


def test_a_figure_no_quarter_of_its_own_bears_out():
    losses = partial.entry(quarters(profit=-20.0, missing=(-3,)))
    assert partial.rests_on_the_missing(losses, 85.0, TODAY)
    assert not partial.rests_on_the_missing(partial.entry(quarters(missing=(-3,))), 12.0, TODAY)
    assert not partial.rests_on_the_missing(losses, None, TODAY) and not partial.rests_on_the_missing(losses, -15.0, TODAY)
    assert not partial.rests_on_the_missing(losses, 85.0, date(2027, 12, 1))  # too long ago to say
    assert not partial.rests_on_the_missing(None, 85.0, TODAY) and not partial.rests_on_the_missing({"before": 4.0}, 85.0, TODAY)


def test_a_company_that_sells_most_in_one_quarter_isnt_doubted_for_it():
    # Schoolbooks: the March quarter is most of the year's sales and all of its profit
    books = quarters(profit=-10.0, sales=50.0, missing=(-3,), at={-7: (400.0, 120.0), -11: (400.0, 120.0)})
    assert partial.entry(books)["rest"] == 400.0
    assert not partial.rests_on_the_missing(partial.entry(books), 8.0, TODAY)


def test_the_best_year_before_leaves_out_the_last():
    assert partial.best_before(quarters(at={-1: (100.0, 500.0)})) == 40.0
    assert partial.best_before(quarters(missing=tuple(range(-16, -4)))) is None


def test_export_follows_the_results_of_the_group():
    both = pd.concat([quarters(missing=(-3,)), quarters(profit=1.0, missing=(-3,)).assign(consolidated=False)])
    assert partial.export(both)["ACME"] == partial.export(both[::-1])["ACME"] == {**partial.entry(quarters(missing=(-3,))), "before": 40.0}


def row(**values):
    return {"symbol": "ACME", "sector": "industrials", "pe_ratio": 2.0, "roe": 60.0, "net_margin": 50.0, "market_cap": 400.0,
            "pe_from": "filings", "pe_to": "2026-09-30", "sources": {m: ["filings", "2026-09-30"] for m in ("roe", "margin")}, **values}


def test_a_very_low_pe_takes_the_word_from_every_figure_of_the_same_profit():
    got = one_offs.lasting(None, row(), None, TODAY, {"before": 30.0})
    assert got["of"] == {"margin": None, "roe": None, "pe": None}


@pytest.mark.parametrize("values, before", [({}, 150.0), ({"pe_ratio": 9.0}, 30.0), ({"sector": "newage"}, 30.0), ({"market_cap": None}, 30.0)])
def test_but_not_from_a_company_that_earns_this_every_year(values, before):
    assert one_offs.lasting(None, row(**values), None, TODAY, {"before": before}) is None


def test_the_reason_is_in_words():
    from stocksense.market import stock_from_row

    low = row()
    low["one_offs"] = one_offs.lasting(None, low, None, TODAY, {"before": 30.0})
    note = one_offs.note(stock_from_row(low), "roe")
    assert note.startswith("In one year it earned more than a quarter of what the whole company is worth, and far more than in any year before") and note.endswith("so this is marked unclear.")
    theirs = row(pe_ratio=8.0, sources={"margin": ["yahoo", None], "roe": ["yahoo", None]}, pe_from="yahoo")
    theirs["one_offs"] = one_offs.lasting(None, theirs, None, TODAY, partial.entry(quarters(profit=-20.0, missing=(-3,))))
    stock = stock_from_row(theirs)
    assert "The three quarters we have of the last four, to September 2026, add up to a loss of ₹60 crore" in one_offs.note(stock, "margin")
    assert one_offs.summary(stock)["figures"]["margin"] == {"without": None, "word": None}


def test_a_small_known_gain_doesnt_explain_a_profit_far_larger():
    found = {"profit": 200.0, "gain": 20.0, "keep": 0.0, "to": "2026-09-30", "by": [["2026-09-30", "exceptional", 20.0]]}
    assert one_offs.lasting(found, row(), None, TODAY, {"before": 30.0}).get("low_pe") == 2.0
    assert "low_pe" not in one_offs.lasting({**found, "gain": 180.0}, row(), None, TODAY, {"before": 30.0})  # without this one the P/E is 20


def test_a_years_profit_from_one_quarter():
    once = quarters(profit=-5.0, at={-2: (200.0, 80.0)})
    assert partial.only_quarter(once) == {"to": "2026-09-30", "day": "2026-06-30", "profit": 80.0, "others": -15.0}
    assert partial.only_quarter(quarters()) is None and partial.only_quarter(quarters(profit=-5.0)) is None
    assert partial.only_quarter(quarters(profit=-5.0, at={-2: (200.0, 80.0), -6: (150.0, 45.0)})) is None  # last June too: its season
    assert partial.only_quarter(quarters(profit=-5.0, at={-2: (200.0, 80.0)}, missing=(-3,))) is None
    assert partial.only_quarter(once.tail(4)) is None  # nothing to compare it with


def test_one_quarter_earns_no_strong_word_and_keeps_a_weak_one():
    from stocksense.market import stock_from_row

    only = partial.only_quarter(quarters(profit=-5.0, at={-2: (200.0, 80.0)}))
    good = row(pe_ratio=40.0, roe=39.0, net_margin=2.0)
    good["one_offs"] = one_offs.lasting(None, good, None, TODAY, {"before": 300.0, "only": only})
    assert good["one_offs"]["of"] == {"roe": None}
    assert one_offs.note(stock_from_row(good), "roe") == (
        "All of the profit in its last four quarters came from one, ₹80 crore in June 2026. The other three together lost ₹15 crore, "
        "and the same quarter of the years before earned far less. It may not come again, so this is marked unclear.")
    assert one_offs.lasting(None, row(pe_ratio=40.0, roe=2.0, net_margin=2.0), None, TODAY, {"only": only}) is None
    assert one_offs.lasting(None, row(pe_ratio=40.0, roe=39.0, sources={"roe": ["filings", "2026-06-30"]}), None, TODAY, {"only": only}) is None  # of another year
