"""Unit errors in companies' filings: what is put right, and what is left alone."""

from datetime import date

import pandas as pd
import pytest

from stocksense import filing_metrics, filing_units, financials
from stocksense.jobs import ingest_results

ENDS = [date(y, m, d) for y in range(2015, 2025) for m, d in ((3, 31), (6, 30), (9, 30), (12, 31))]


def filings(n=12, symbol="ABC", **columns) -> pd.DataFrame:
    """A steady company: 10 crore shares of ₹10, sales near ₹200 crore, profit near ₹15 crore."""
    rows = []
    for i, end in enumerate(ENDS[:n]):
        revenue, profit = 200.0 + 3 * i, 15.0 + (i % 3)
        rows.append({"symbol": symbol, "period_end": end, "consolidated": False, "kind": "company", "bank": False,
                     "revenue": revenue, "other_income": 2.0, "total_income": revenue + 2,
                     "total_expenses": revenue + 2 - profit * 1.25, "depreciation": 5.0, "finance_cost": 1.0,
                     "profit_before_tax": profit * 1.25, "tax": profit * 0.25, "net_profit": profit,
                     "eps": round(profit / 10, 2), "paid_up_capital": 100.0, "face_value": 10.0})
    return pd.DataFrame(rows).assign(**columns)


STATEMENT = [f for f in filing_units.FLOWS if f not in ("excise_duty", "exceptional_items")]


def fixes(df: pd.DataFrame, i: int) -> dict[str, int]:
    text = df["corrections"].iloc[i]
    return {f: int(k) for f, k in (item.split(":") for item in text.split(";"))} if text else {}


def test_steady_company_is_left_alone():
    out = filing_units.correct(filings())
    assert (out["corrections"] == "").all() and (out["doubtful"] == "").all() and not out["unit_doubt"].any()


@pytest.mark.parametrize("power", [3, 2, 1, -1, -2])
def test_whole_filing_in_the_wrong_unit(power):
    good = filings()
    bad = good.copy()
    bad.loc[5, STATEMENT + ["paid_up_capital"]] *= 10.0 ** power
    out = filing_units.correct(bad)
    assert set(fixes(out, 5).values()) == {power} and "eps" not in fixes(out, 5)
    assert out["net_profit"].tolist() == pytest.approx(good["net_profit"].tolist())
    assert out["paid_up_capital"].tolist() == pytest.approx(good["paid_up_capital"].tolist())
    assert (out["corrections"] != "").sum() == 1


def test_long_spell_at_a_thousand_times_like_tntele():
    good = filings(32)
    bad = good.copy()
    bad.loc[7:17, STATEMENT + ["paid_up_capital"]] *= 1000
    bad.loc[12, "eps"] = 0.0  # one filing with no EPS to go by
    out = filing_units.correct(bad)
    assert out["net_profit"].tolist() == pytest.approx(good["net_profit"].tolist())
    assert not out["unit_doubt"].any()


def test_two_levels_equally_common_are_not_guessed_at():
    bad = filings(20)
    bad.loc[7:17, STATEMENT + ["paid_up_capital"]] *= 1000
    out = ingest_results.clean(bad)
    assert not out["corrections"].str.contains("net_profit").any() and out["suspect"].sum() >= 9


def test_statement_alone_in_the_wrong_unit():
    bad = filings()
    bad.loc[5, STATEMENT] /= 100
    out = filing_units.correct(bad)
    assert fixes(out, 5)["net_profit"] == -2 and "paid_up_capital" not in fixes(out, 5)


def test_capital_alone_even_when_mistyped_most_of_the_time():
    bad = filings()
    bad.loc[[2, 3, 4, 6, 7, 9, 11], "paid_up_capital"] *= 1e5
    out = filing_units.correct(bad)
    assert out["paid_up_capital"].tolist() == pytest.approx([100.0] * 12)
    assert out["net_profit"].tolist() == bad["net_profit"].tolist()


def test_one_figure_alone():
    bad = filings()
    bad.loc[4, "eps"] *= 10
    bad.loc[8, "net_profit"] /= 10
    out = filing_units.correct(bad)
    assert fixes(out, 4) == {"eps": 1} and fixes(out, 8) == {"net_profit": -1}


def test_real_changes_are_not_errors():
    split = filings()
    split.loc[6:, "face_value"] = 1.0
    split.loc[6:, "eps"] /= 10
    bonus = filings()
    bonus.loc[6:, "paid_up_capital"] *= 10
    bonus.loc[6:, "eps"] = (bonus.loc[6:, "net_profit"] / 100).round(3)
    merger = filings()
    merger.loc[6:, STATEMENT + ["paid_up_capital"]] *= 10
    for df in (split, bonus, merger):
        out = filing_units.correct(df)
        assert not out["corrections"].str.contains("net_profit|revenue|paid_up").any()
        assert not out["unit_doubt"].any()


def test_near_zero_eps_says_nothing():
    df = filings()
    df.loc[5, ["net_profit", "eps"]] = [0.02, 0.01]
    df.loc[5, ["profit_before_tax", "tax"]] = [0.02, 0.0]
    assert fixes(filing_units.correct(df), 5) == {}


def test_a_sliver_of_a_profit_is_left_blank_and_the_rest_kept():
    df = filings()
    df.loc[5, "net_profit"] = 0.4  # EPS and the sums both say about 17
    out = ingest_results.clean(df)
    assert out["corrections"].iloc[5] == "" and out["doubtful"].iloc[5] == "net_profit" and not out["suspect"].any()
    assert filing_units.usable(out)["net_profit"].isna().tolist() == [i == 5 for i in range(12)]
    ttm = filing_metrics.trailing_twelve_months(out)
    assert ttm["revenue"].notna().sum() == 9 and ttm["net_profit"].notna().sum() == 5


def test_a_whole_filing_no_single_power_explains_is_suspect():
    df = filings()
    df.loc[5, STATEMENT] *= 40
    out = ingest_results.clean(df)
    assert out["corrections"].iloc[5] == "" and out["suspect"].tolist() == [i == 5 for i in range(12)]


def test_standalone_and_consolidated_are_measured_apart():
    big = filings()
    big[STATEMENT] *= 8
    big["eps"] = (big["net_profit"] / 10).round(2)
    out = filing_units.correct(pd.concat([filings(), big.assign(consolidated=True)], ignore_index=True))
    assert (out["corrections"] == "").all()


def test_what_was_filed_can_be_recovered():
    bad = filings()
    bad.loc[5, STATEMENT + ["paid_up_capital"]] *= 1000
    bad.loc[9, "eps"] *= 100
    back = filing_units.as_filed(filing_units.correct(bad))
    for c in STATEMENT + ["paid_up_capital", "eps"]:
        assert back[c].tolist() == pytest.approx(bad[c].tolist())


def test_balance_sheet_a_hundred_times_too_small():
    df = filings(8).assign(equity=500.0, borrowings=50.0, total_assets=900.0)
    df.loc[3, ["equity", "borrowings", "total_assets"]] /= 100
    df.loc[7, ["equity", "total_assets"]] *= 10  # ten times can be real: left alone
    out = filing_units.correct(df)
    assert out["equity"].iloc[3] == pytest.approx(500) and out["borrowings"].iloc[3] == pytest.approx(50)
    assert out["equity"].iloc[7] == pytest.approx(5000)


def test_the_export_leaves_out_an_eps_that_does_not_fit():
    df = filings()
    df.loc[10, "eps"] = 5.1  # three times out
    out = filing_units.correct(df)
    out.loc[10, "doubtful"] = "eps"
    doc = financials.build(ingest_results.clean(df).assign(doubtful=out["doubtful"]))
    shown = {q["period_end"]: q["eps"] for q in doc["companies"]["ABC"]["quarters"]}
    assert shown[ENDS[10].isoformat()] is None and shown[ENDS[11].isoformat()] == 1.7
