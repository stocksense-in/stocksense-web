"""Results that aren't what they say: another company's, or more than one quarter's. Figures are from the raw filings."""

from datetime import date

import pandas as pd

from stocksense import filing_faults, financials

ENDS = [date(y, m, d) for y in range(2021, 2025) for m, d in ((3, 31), (6, 30), (9, 30), (12, 31))]


def filings(symbol="ABC", **columns) -> pd.DataFrame:
    """A steady company: 10 crore shares of ₹10, sales a little over ₹200 crore a quarter."""
    rows = []
    for i, end in enumerate(ENDS):
        revenue = 200.0 + 3 * i
        rows.append({"symbol": symbol, "period_end": end, "consolidated": False, "kind": "company", "bank": False, "source": "nse_results",
                     "revenue": revenue, "net_revenue": revenue, "other_income": 2.0, "total_income": revenue + 2, "total_expenses": revenue - 18,
                     "depreciation": 5.0 + i / 10, "finance_cost": 1.0, "profit_before_tax": 20.0, "tax": 5.0, "net_profit": 15.0, "eps": 1.5,
                     "paid_up_capital": 100.0, "face_value": 10.0, "corrections": "", "doubtful": "", "suspect": False})
    return pd.DataFrame(rows).assign(**columns)


def put(df: pd.DataFrame, end: date, **values) -> pd.DataFrame:
    for field, value in values.items():
        df.loc[df["period_end"] == end, field] = value
    return df


JUNE = date(2022, 6, 30)
SEPTEMBER = date(2022, 9, 30)


def test_steady_company_is_left_alone():
    ok, left = filing_faults.readable(filings())
    assert len(ok) == len(ENDS) and not len(left)


def test_a_filing_without_the_capital_the_company_always_gives_is_another_companys():
    # Shree Cement, June 2022: sales of ₹11,058 crore and an EPS of ₹3.01
    df = put(filings(), JUNE, revenue=11057.58, total_expenses=10353.29, net_profit=807.98, eps=3.01, paid_up_capital=None, face_value=None)
    ok, left = filing_faults.readable(df)
    assert left["why"].tolist() == ["other_company"] and left["period_end"].tolist() == [JUNE] and len(ok) == len(ENDS) - 1


def test_also_when_its_size_looks_ordinary():
    # Dr Reddy's, June 2022: a quarter's usual sales, and a loss of ₹27 crore that isn't its own
    df = put(filings(), JUNE, net_profit=-2.7, eps=-14.84, paid_up_capital=None, face_value=None)
    assert filing_faults.readable(df)[1]["why"].tolist() == ["other_company"]


def test_a_company_that_never_files_its_capital_is_left_alone():
    assert not filing_faults.other_company(filings(paid_up_capital=None, face_value=None)).any()


def test_a_missing_capital_in_the_new_feed_or_an_empty_filing_says_nothing():
    df = put(filings(), JUNE, paid_up_capital=None, face_value=None, source="nse_integrated")
    assert not filing_faults.other_company(df).any()
    df = put(filings(), JUNE, paid_up_capital=None, face_value=None, eps=None, revenue=None, net_profit=None)
    assert not filing_faults.other_company(df).any()


def test_a_half_year_filed_as_a_quarter_is_found():
    # Maruti, September 2017: April to September where July to September was asked for
    df = put(filings(), SEPTEMBER, revenue=430.0, total_expenses=394.0, depreciation=11.0, net_profit=30.0, eps=3.0)
    assert filing_faults.readable(df)[1][["why", "period_end"]].values.tolist() == [["year_so_far", SEPTEMBER]]


def test_a_season_isnt_a_half_year():
    # Dhanuka sells most in July to September, every year
    df = filings()
    for year in (2021, 2022, 2023, 2024):
        put(df, date(year, 9, 30), revenue=430.0, total_expenses=394.0, depreciation=11.0)
    assert not filing_faults.year_so_far(df).any()


def test_a_big_quarter_with_ordinary_depreciation_isnt_a_half_year():
    assert not filing_faults.year_so_far(put(filings(), SEPTEMBER, revenue=430.0, total_expenses=394.0)).any()


def test_growth_that_stays_and_the_newest_quarter_arent_judged():
    df = filings()
    df.loc[df["period_end"] >= SEPTEMBER, ["revenue", "total_expenses", "depreciation"]] = [430.0, 394.0, 11.0]  # a merger
    assert not filing_faults.year_so_far(df).any()
    df = put(filings().iloc[:-1], date(2024, 9, 30), revenue=470.0, total_expenses=430.0, depreciation=13.0)
    assert not filing_faults.year_so_far(df).any()


def test_one_impossible_profit_is_blanked_and_the_rest_kept():
    # Kaynes, March 2023: the profit is ₹58 lakh crore, its EPS and its tax lines say about ₹60 crore
    ok, left = filing_faults.readable(put(filings(), JUNE, net_profit=5_814_249.6))
    assert not len(left) and ok.loc[ok["period_end"] == JUNE, "net_profit"].isna().all() and ok["net_profit"].notna().sum() == len(ENDS) - 1


def test_an_associates_profit_or_a_closed_business_isnt_impossible():
    small = dict(revenue=1.0, total_income=1.0, total_expenses=0.5, profit_before_tax=0.4, tax=0.1)
    assert not filing_faults.impossible_profit(put(filings(), JUNE, **small, net_profit=300.0, eps=30.0)).any()   # Bajaj Holdings: the EPS agrees
    assert not filing_faults.impossible_profit(put(filings(), JUNE, **small, net_profit=-300.0, eps=-0.05)).any()  # Reliance Communications


def test_no_year_is_added_up_with_one_and_the_page_says_why():
    df = put(filings(), JUNE, revenue=11057.58, eps=3.01, paid_up_capital=None, face_value=None)
    entry = financials.build(df)["companies"]["ABC"]
    assert [y["fiscal_year"] for y in entry["years"]] == [2022, 2024]
    assert entry["notes"]["years"] == ["The year to March 2023 isn’t shown: the exchange’s record of its June 2022 results holds another company’s figures."]
    assert "2022-06-30" not in [q["period_end"] for q in entry["quarters"]]
    assert entry["notes"]["quarters"] == ([] if entry["quarters"][0]["period_end"] > "2022-06-30" else
                                          ["June 2022 isn’t shown: the exchange’s record of its June 2022 results holds another company’s figures."])


def test_a_year_with_a_quarter_never_filed_says_so():
    entry = financials.build(filings().query("period_end != @JUNE"))["companies"]["ABC"]
    assert entry["notes"]["years"] == ["The year to March 2023 isn’t shown: we don’t have the results of all four quarters."]
