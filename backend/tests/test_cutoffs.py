"""The lines for P/E and margin, worked out from past years' figures."""

import pandas as pd

from stocksense import cutoffs, scoring


def years(kind: str, values: dict[int, list[float]], column: str = "net_margin") -> pd.DataFrame:
    return pd.DataFrame([{"year": y, "sector": kind, "symbol": f"{kind}{i}", column: v} for y, vs in values.items() for i, v in enumerate(vs)])


def test_every_year_counts_the_same():
    few, many = [10.0] * 20, [30.0] * 200
    df = years("it", {2020: few, 2021: many})
    assert cutoffs.quantile(df, "net_margin", 0.25) == 10 and cutoffs.quantile(df, "net_margin", 0.75) == 30


def test_a_kind_with_too_few_companies_has_no_lines_of_its_own():
    df = pd.concat([years("it", {2020: [float(i) for i in range(1, 41)]}), years("defence", {y: [15.0] * 19 for y in range(2017, 2027)})])
    found = cutoffs.lines(df, "margin")
    assert set(found) == {"general", "it"} and found["it"] == (10, 30)


def test_the_floors_hold_for_a_poor_kind():
    thin = years("telecom", {2020: [i / 10 - 2 for i in range(80)]})
    assert cutoffs.lines(thin, "margin")["telecom"][0] == cutoffs.FLOOR_MARGIN
    dear = years("electronics", {2020: [float(i) for i in range(20, 100)]}, "pe_ratio")
    assert cutoffs.lines(dear, "pe")["electronics"][0] == cutoffs.CAP_PE
    assert "newage" not in cutoffs.lines(years("newage", {2020: [float(i) for i in range(20, 60)]}, "pe_ratio"), "pe")


def test_the_lines_in_use_keep_to_the_floors_and_to_known_kinds():
    for weak, strong in scoring.MARGIN_LINES.values():
        assert cutoffs.FLOOR_MARGIN <= weak < strong
    for weak, strong in scoring.PE_LINES.values():
        assert scoring.SUSPICIOUS_PE < strong < weak <= cutoffs.CAP_PE
    assert (scoring.MARGIN_LINES.keys() | scoring.PE_LINES.keys()) <= scoring.SECTOR_LABELS.keys()


def test_the_report_marks_what_differs():
    text = cutoffs.report(years("it", {2020: [float(i) for i in range(1, 41)]}).assign(pe_ratio=20.0))
    assert "<-- differs" in text and "it " in text
