"""Results that aren't what they say: another company's, or more than one quarter's. Figures are from the raw filings."""

from datetime import date

import pandas as pd

from stocksense import filing_faults, financials
from stocksense.jobs import ingest_results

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
    # Kaynes, March 2023: ₹58 lakh crore
    ok, left = filing_faults.readable(put(filings(), JUNE, net_profit=5_814_249.6))
    assert not len(left) and ok.loc[ok["period_end"] == JUNE, "net_profit"].isna().all() and ok["net_profit"].notna().sum() == len(ENDS) - 1


def test_an_associates_profit_or_a_closed_business_isnt_impossible():
    small = dict(revenue=1.0, total_income=1.0, total_expenses=0.5, profit_before_tax=0.4, tax=0.1)
    df = put(put(filings(), JUNE, **small, net_profit=300.0, eps=30.0), SEPTEMBER, **small, net_profit=-19_776.0, eps=-0.29)  # Reliance Communications
    assert not filing_faults.impossible_profit(df).any()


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


FIELDS = ["revenue", "other_income", "total_expenses", "depreciation", "profit_before_tax", "net_profit", "eps"]
# Standalone, ₹ crore, as filed: June 2019 to June 2021, and December 2024 to September 2026 without March 2025, which isn't in the feed
MARUTI = [("2019-06-30", 19719.8, 836.4, 18645.3, 918.6, 1910.9, 1435.5, 47.52), ("2019-09-30", 16985.3, 920.0, 16333.3, 926.1, 1572.0, 1358.6, 44.97),
          ("2019-12-31", 20706.8, 784.0, 19484.4, 858.0, 2006.4, 1564.8, 51.80), ("2020-03-31", 18198.7, 880.4, 17503.6, 823.0, 1575.5, 1291.7, 42.76),
          ("2020-06-30", 4106.5, 1318.3, 5770.5, 783.3, -345.7, -249.4, -8.26), ("2020-09-30", 18744.5, 602.5, 17599.2, 765.9, 1747.8, 1371.6, 45.41),
          ("2020-12-31", 23457.8, 993.7, 22001.7, 741.3, 2449.8, 1941.4, 64.27), ("2021-03-31", 24023.7, 89.8, 22806.0, 741.0, 1307.5, 1166.1, 38.60),
          ("2021-06-30", 17770.7, 507.8, 17715.0, 743.2, 563.5, 440.8, 14.59)]
SEJAL = [("2024-12-31", 15.1449, 0.8705, 15.9658, 0.2600, 0.0496, 0.0496, 0.05), ("2025-06-30", 21.8101, 2.4490, 24.1281, 0.9134, 0.1310, 0.1310, 0.13),
         ("2025-09-30", 29.7964, 4.0085, 34.4597, 2.0815, -0.6548, -0.6548, -0.65), ("2025-12-31", 79.4800, 9.6064, 91.3515, 5.0431, -2.2651, -2.2651, -2.23),
         ("2026-03-31", 31.1533, 5.0261, 35.8473, 2.0382, 0.3321, 0.3321, 0.29), ("2026-06-30", 36.4308, 4.7257, 40.7517, 2.0562, 0.4048, 0.4048, 0.36)]


def as_filed(symbol, rows, capital, face, **columns):
    return pd.DataFrame([{"symbol": symbol, "period_end": date.fromisoformat(end), "consolidated": False, "kind": "company", "bank": False, "source": "nse_results",
                          "paid_up_capital": capital, "face_value": face, "corrections": "", "doubtful": "", "unit_doubt": False, "finance_cost": 1.0, "tax": 0.0, "total_income": values[0] + values[1], **dict(zip(FIELDS, values))}
                         for end, *values in rows]).assign(**columns)


LOCKED = date(2020, 6, 30)


def test_marutis_lockdown_quarter_stands_and_its_year_is_added_up():
    df = as_filed("MARUTI", MARUTI, 151.0, 5.0)
    assert ingest_results.suspect(df).tolist() == [False] * 4 + [True] + [False] * 4  # a quarter of its usual sales
    assert filing_faults.borne_out(df, df["period_end"] == LOCKED).tolist() == [False] * 4 + [True] + [False] * 4
    done = ingest_results.clean(df)
    assert not done["suspect"].any()
    year = next(y for y in financials.build(done)["companies"]["MARUTI"]["years"] if y["fiscal_year"] == 2021)
    assert round(year["revenue"]) == 70332  # 4,106.5 + 18,744.5 + 23,457.8 + 24,023.7


def test_a_lockdown_quarter_its_own_filing_doesnt_bear_out_stays_out():
    def stands(**values):
        df = put(as_filed("MARUTI", MARUTI, 151.0, 5.0), LOCKED, **values)
        return bool(filing_faults.borne_out(df, df["period_end"] == LOCKED).any())

    assert stands()
    assert not stands(depreciation=7.8)       # an amount in the wrong unit takes the depreciation with it
    assert not stands(eps=-3.01)              # another company's: the EPS isn't its profit over its shares
    assert not stands(revenue=1106.5)         # a digit wrong in the sales alone: the lines don't add up
    assert not stands(depreciation=None) and not stands(eps=None)
    assert stands(eps=8.26)                   # a loss per share without its minus sign, as PVR's


def test_the_same_fall_stands_in_any_other_quarter_too():
    df = as_filed("MARUTI", MARUTI, 151.0, 5.0)
    df["period_end"] = [date(d.year + 2, d.month, d.day) for d in df["period_end"]]
    assert not ingest_results.clean(df)["suspect"].any()
    assert ingest_results.clean(put(df, date(2022, 6, 30), revenue=1106.5))["suspect"].sum() == 1


# Consolidated, ₹ crore: seed is sold in June
SEED = [("2025-06-30", 280.2, 0.1, 241.9, 1.4, 38.4, 38.2, 20.06), ("2025-09-30", 39.8, 0.1, 35.6, 1.5, 4.3, 4.2, 2.16), ("2025-12-31", 66.0, 0.1, 58.7, 1.5, 7.4, 7.2, 3.80),
        ("2026-03-31", 45.7, 0.1, 41.9, 1.5, 3.9, 3.8, 2.17), ("2026-06-30", 322.8, 0.2, 290.2, 2.6, 32.8, 32.7, 17.18), ("2026-09-30", 37.3, 0.1, 35.0, 1.5, 2.4, 2.3, 1.20)]


def stands(rows, end, capital=19.0, face=10.0, **values):
    df = as_filed("SEED", rows, capital, face)
    return bool(filing_faults.borne_out(put(df, end, **values), df["period_end"] == end).any())


def test_a_season_stands():
    df = as_filed("SEED", SEED, 19.0, 10.0)
    assert ingest_results.suspect(df).sum() == 2 and not ingest_results.clean(df)["suspect"].any()
    assert stands(SEED, date(2026, 6, 30))                       # depreciation is up by more than a steady quarter's
    assert not stands(SEED[1:], date(2026, 6, 30))               # and without last June nothing says it is the season
    assert stands(SEED, date(2026, 6, 30), depreciation=0.1)     # a holding company's


def test_a_year_filed_as_a_quarter_is_no_season():
    both = [(end, *(values if not end.endswith("06-30") else [v * 4 if k == 3 else v for k, v in enumerate(values)])) for end, *values in SEED]
    assert not stands(both, date(2026, 6, 30), depreciation=6.0)


def test_capital_and_face_value_the_wrong_way_round_in_one_quarter():
    df = as_filed("SEED", SEED, 19.0, 10.0)
    june = df["period_end"] == date(2026, 6, 30)
    df = put(df, date(2026, 9, 30), paid_up_capital=10.0, face_value=19.0)
    assert filing_faults.borne_out(df, june).any()


def test_nine_months_are_found_with_a_quarter_missing_from_the_year_before():
    # Sejal Glass, December 2025: four rows back is no longer the same quarter a year before
    df = as_filed("SEJALLTD", SEJAL, 11.4, 10.0, source="nse_integrated")
    assert filing_faults.readable(df)[1][["why", "period_end"]].values.tolist() == [["year_so_far", date(2025, 12, 31)]]
    assert not filing_faults.year_so_far(df[df["period_end"] != date(2024, 12, 31)]).any()  # nothing a year away: it could be the season
