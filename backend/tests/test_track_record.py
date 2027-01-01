import re

import numpy as np
import pandas as pd
import pytest

from stocksense import blend, track_record as tr
from stocksense import benchmarks as bm
from stocksense.config import REPO_DIR

DAY = pd.Timestamp("2018-06-30")


def filings(symbol: str, last_profit: float = 10.0, last_filed: str = "2018-05-20") -> pd.DataFrame:
    """Four years of quarters to March 2018, each filed 45 days on; the last one as given."""
    ends = pd.date_range("2014-06-30", "2018-03-31", freq="QE")
    df = pd.DataFrame({"symbol": symbol, "period_end": ends, "consolidated": False, "revenue": np.linspace(80, 120, len(ends)),
                       "net_profit": 10.0, "net_revenue": np.linspace(80, 120, len(ends)), "kind": "company", "bank": False,
                       "paid_up_capital": 10.0, "face_value": 10.0, "filed": ends + pd.Timedelta(days=45)})
    df.loc[df.index[-1], ["net_profit", "filed"]] = [last_profit, pd.Timestamp(last_filed)]
    return df


def inputs(results: pd.DataFrame, prices: dict[str, float], factors: dict | None = None) -> tr.Inputs:
    none = pd.DataFrame({"symbol": pd.Series(dtype=str), "quarter_end": pd.Series(dtype="datetime64[ns]"),
                         "submitted": pd.Series(dtype="datetime64[ns]"), "promoter_pct": pd.Series(dtype=float)})
    return tr.Inputs(results, none, factors or {}, {}, prices)


def test_a_filing_made_after_the_day_changes_nothing():
    on_time = tr.scores_on(DAY, inputs(filings("A", 50.0), {"A": 400.0})).iloc[0]
    late = tr.scores_on(DAY, inputs(filings("A", 50.0, "2018-07-01"), {"A": 400.0})).iloc[0]
    assert on_time["pe_ratio"] == pytest.approx(400 / 80) and str(on_time["as_of"]) == "2018-03-31"
    assert late["pe_ratio"] == pytest.approx(400 / 40) and str(late["as_of"]) == "2017-12-31"


def test_without_a_balance_sheet_there_is_a_stand_in_and_no_published_score():
    row = tr.scores_on(DAY, inputs(filings("A"), {"A": 400.0})).iloc[0]
    assert row["stand_in"] is not None and row["full"] is None


def test_a_loss_leaves_the_pe_out_as_the_site_does():
    row = tr.scores_on(DAY, inputs(filings("A", -100.0), {"A": 400.0})).iloc[0]
    assert np.isnan(row["pe_ratio"]) and row["stand_in"] is not None


def test_with_every_figure_the_average_is_the_published_score():
    rows = [{"sector": "it", "pe_ratio": 10.0 + i, "roe": 5.0 + i, "debt_equity": 0.1 * i, "net_margin": 8.0 + i,
             "promoter_holding": 40.0 + i, "revenue_cagr_3yr": 3.0 + i} for i in range(15)]
    stocks = [blend.as_stock(r) for r in rows]
    benches = bm.build(stocks)
    assert [tr.composite(s, benches) for s in stocks] == [r.composite for r in blend.rescore_rows(rows)]


def test_shares_follow_a_split_after_the_filing_and_skip_one_during_it():
    first = pd.Timestamp("1900-01-01")
    split = lambda ex: {"A": pd.DataFrame({"valid_from": [first], "valid_to": [pd.Timestamp(ex)], "volume_factor": [5.0]})}  # noqa: E731
    known = filings("A")
    assert tr.shares_known(known, {}, DAY)["A"] == 1.0
    assert tr.shares_known(known, split("2018-06-10"), DAY)["A"] == 5.0
    known.loc[known.index[-1], "face_value"] = 2.0  # filed after the split, already in new shares: which side is unclear
    assert tr.shares_known(known, split("2018-04-10"), DAY)["A"] == 5.0


def frame(closes: list[float], dividends: list[float] | None = None, factors: list[float] | None = None) -> pd.DataFrame:
    n = len(closes)
    return pd.DataFrame({"symbol": "A", "date": pd.bdate_range("2018-01-01", periods=n), "close": closes,
                         "dividend": dividends or [0.0] * n, "factor": factors or [1.0] * n})


def test_total_return_takes_out_splits_and_puts_dividends_back():
    assert tr.total_return(frame([100, 50, 55], factors=[2, 1, 1])).tolist() == pytest.approx([1, 1, 1.1])
    assert tr.total_return(frame([100, 90, 99], [0, 10, 0])).tolist() == pytest.approx([1, 1, 1.1])


def test_a_dividend_of_most_of_the_price_stays_as_cash():
    # ₹90 paid out, ₹10 left in the share, which then goes up tenfold: ₹100 became 90 + 100, not 1,000.
    assert tr.total_return(frame([100, 10, 100], [0, 90, 0])).tolist() == pytest.approx([1, 1, 1.9])


def prices(columns: dict[str, list[float]], traded_until: dict[str, int], series: dict[str, str]) -> tr.Prices:
    days = pd.bdate_range("2018-01-01", periods=300)
    total = pd.DataFrame(columns, index=days, dtype=float)
    return tr.Prices(total, total, total * 1e7, pd.Series({k: days[v] for k, v in traded_until.items()}), pd.Series(series),
                     pd.Series(1.0, index=days))


def test_a_share_that_left_keeps_its_last_price_unless_it_went_under():
    flat = [100.0] * 300
    p = prices({"BOUGHT": flat, "BROKE": flat, "BZ": flat, "HERE": flat}, {"BOUGHT": 100, "BROKE": 100, "BZ": 100, "HERE": 299},
               {"BOUGHT": "EQ", "BROKE": "BE", "BZ": "BZ", "HERE": "EQ"})
    end = tr.path(p, list(p.total), pd.Timestamp("2018-01-10"), 1, {"BROKE"}).iloc[-1]
    assert end.to_dict() == {"BOUGHT": 1.0, "BROKE": 0.0, "BZ": 0.0, "HERE": 1.0}
    assert tr.path(p, list(p.total), pd.Timestamp("2018-01-10"), 1, set(), all_lost=True).iloc[-1].sum() == 1.0


def test_shares_are_bought_the_day_after():
    p = prices({"A": [1.0] * 10 + [2.0] * 290}, {"A": 299}, {"A": "EQ"})
    before_the_jump, on_it = p.total.index[8], p.total.index[9]
    assert tr.path(p, ["A"], before_the_jump, 1, set())["A"].iloc[-1] == 2.0
    assert tr.path(p, ["A"], on_it, 1, set())["A"].iloc[-1] == 1.0


def test_an_interval_from_runs_of_dates_is_wider_than_from_single_ones():
    v = np.repeat([0.2, -0.1, 0.25, -0.15, 0.1], 6)
    one, six = tr.interval(v, 1), tr.interval(v, 6)
    assert six[1] - six[0] > one[1] - one[0] and six == tr.interval(v, 6)


def test_the_words_need_a_clear_interval_and_most_dates():
    assert tr.verdict(np.full(20, 0.05), 2) == "helped"
    assert tr.verdict(np.full(20, -0.05), 2) == "hurt"
    assert tr.verdict(np.tile([0.1, -0.1], 10), 2) == "no clear difference"


def test_bounds_count_departed_shares_as_strong_then_as_weak():
    shares = pd.DataFrame({"date": DAY, "band": ["Strong", "Weak", "gone"], "return": [0.2, 0.1, -0.6]})
    assert tr.bounds(shares) == pytest.approx({"as Strong": -0.3, "as Weak": 0.45})
    # The one that left lost over half: a half of Strong, or a half of Weak, and none of the other
    assert tr.bounds(shares, "lost half") == pytest.approx({"as Strong": 0.5, "as Weak": -0.5})


def test_the_list_takes_turns_across_sectors():
    passing = pd.DataFrame({"symbol": ["A", "B", "C", "D"], "sector": ["it", "it", "it", "auto"], "market_cap": 200_000.0, "stand_in": [90, 80, 70, 60]})
    assert tr.shown(passing, "conservative") == ["A", "D", "B", "C"]


def test_the_screens_are_the_ones_on_the_site():
    ts = (REPO_DIR / "frontend" / "lib" / "profileRules.ts").read_text(encoding="utf-8")
    found = re.findall(r"(\w+): \{\s*minCap: ([\d_]+), caps: \[([^\]]*)\], minScore: (\d+)", ts)
    assert {n: (int(cap), int(score)) for n, cap, _, score in found} == tr.SCREENS
    assert {n: tuple(re.findall(r"\w+", caps)) for n, _, caps, _ in found} == tr.CAPS


def test_a_result_filed_again_counts_from_its_first_filing():
    end = pd.Timestamp("2016-06-30")
    results = pd.DataFrame({"symbol": ["A", "A", "B", "C"], "period_end": end, "consolidated": [False, True, False, False],
                            "filed": pd.to_datetime(["2017-08-04", "2017-08-04", "2016-08-01", "2016-08-02"])}, index=[3, 4, 5, 6])
    first = pd.DataFrame({"symbol": ["A", "B", "C"], "period_end": end, "consolidated": False,
                          "first_filed": pd.to_datetime(["2016-08-06 18:42", "2016-09-01 10:00", "2016-05-01 09:00"])})
    known = tr.first_filed(results, first)
    # A's group figures were first filed in 2017; B's first filing isn't earlier; C's is dated before the quarter ended
    assert [str(d.date()) for d in known] == ["2016-08-06", "2017-08-04", "2016-08-01", "2016-08-02"]


def test_departed_companies_bring_their_results_patterns_and_a_sector(tmp_path):
    from stocksense.lake import Lake
    rows = pd.concat([filings("GONEBANK").assign(kind="bank"), filings("GONE"), filings("STAYS")])
    Lake(tmp_path).write_table(rows, "financial_results")
    (tmp_path / "raw_shareholding").mkdir()
    (tmp_path / "raw_shareholding" / "STAYS.json").write_text("not even read", encoding="utf-8")
    results, holdings, sectors = tr.departed(tmp_path, {"STAYS"})
    assert set(results["symbol"]) == {"GONE", "GONEBANK"} and holdings.empty
    assert sectors == {"GONE": "general", "GONEBANK": "bank"}
